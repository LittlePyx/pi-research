import {publicationBlocked} from '../../../lib/verified-abstract-claims';
import { ensureSchema,getApiUser,getDatabase } from '../../../db/repository';
import {lookupParameters} from "../../../lib/workspace-lookup";
import { catalogWhere,routeCatalogTerms,type LibraryPaper } from '../../../lib/library-catalog';
import {routeReviewCurrentSql} from '../../../lib/research-maintenance-policy';
import {comparisonEligibility} from '../../../lib/comparison-eligibility';
import {automaticRouteWorkSql,openRouteCandidateSql,reconcileResearchMapEvidenceStatements} from '../../../lib/research-map-evidence';
export async function GET(request:Request){return readCatalog(request)}
async function readCatalog(request:Request){
  const user=getApiUser(request);if(!user)return Response.json({error:'Authentication required'},{status:401});
  const params=await lookupParameters(request);
  if(!params)return Response.json({error:"Invalid lookup"},{status:400});
  const spaceId=params.get('spaceId')||'',trackId=params.get('trackId')||'',q=(params.get('q')||'').trim().slice(0,160),offset=Number(params.get('offset')||0);
  if(!Number.isSafeInteger(offset)||offset<0||offset>100000)return Response.json({error:'Invalid offset'},{status:400});
  const db=getDatabase();await ensureSchema(db);
  if(!await db.prepare('SELECT id FROM research_spaces WHERE id=? AND owner_user_id=?').bind(spaceId,user.userId).first())return Response.json({error:'Space not found'},{status:404});
 if (params.get("origins")==="1") {
   const paperId=params.get("paperId")?.trim();
   if (!paperId || paperId.length>128) return Response.json({error:"A paper ID is required"},{status:400});
   const paper=await db.prepare(
     "SELECT id, canonical_id AS canonicalId, source, horizon, discovered_at AS discoveredAt, relevance_score AS discoveryScore, citation_count AS citationCount FROM monitored_papers WHERE space_id=? AND id=?"
   ).bind(spaceId,paperId).first();
   if (!paper) return Response.json({error:"Paper not found in this space"},{status:404});
   const [observations,coverage]=await db.batch([
     db.prepare(`SELECT source_key AS sourceKey, channel, query_key AS queryKey, appearances,
       first_seen_at AS firstSeenAt, last_seen_at AS lastSeenAt FROM monitor_candidate_sources
       WHERE space_id=? AND paper_id=? ORDER BY first_seen_at,source_key,query_key`).bind(spaceId,paperId),
     db.prepare(`SELECT c.source_key AS sourceKey, c.query_key AS queryKey, c.horizon, c.query_text AS queryText,
       c.attempt_count AS attempts, c.first_scanned_at AS firstScannedAt, c.last_scanned_at AS lastScannedAt
       FROM monitor_candidate_sources cs JOIN monitor_discovery_coverage c
         ON c.space_id=cs.space_id AND c.source_key=cs.source_key AND c.query_key=cs.query_key
       WHERE cs.space_id=? AND cs.paper_id=? ORDER BY c.source_key,c.query_key,c.horizon`).bind(spaceId,paperId),
   ]);
   return Response.json({paper,observations:observations.results,coverage:coverage.results},{headers:{"Cache-Control":"private, no-store"}});
 }
  const track=trackId?await db.prepare('SELECT title_en FROM research_tracks WHERE id=? AND space_id=?').bind(trackId,spaceId).first<{title_en:string}>():null;
  if(trackId&&!track)return Response.json({error:'Route not found'},{status:404});
  const routeMaterials=Boolean(trackId)&&params.get('view')==='route-materials';
  const group=routeMaterials?params.get('group'):null;
  const pendingGroup=group==='pending';
  const terms=routeCatalogTerms(track?.title_en||'');
  const where=catalogWhere(spaceId,q,terms,trackId,routeMaterials?group==='library'||pendingGroup:params.get('scope')==='all');
  const backbone=`EXISTS(SELECT 1 FROM research_track_papers tp WHERE tp.space_id=p.space_id AND tp.canonical_id=p.canonical_id AND tp.curation_status='active' AND (?='' OR tp.track_id=?))`;
  const outsideCandidates=`NOT EXISTS(SELECT 1 FROM research_map_evidence_proposals ep
    WHERE ep.space_id=p.space_id AND ep.track_id=t.id AND ep.paper_id=p.id AND ${openRouteCandidateSql})`;
  const matchesGroup=group==='backbone'?backbone:group==='supplement'?`NOT ${backbone} AND ${outsideCandidates}`:
    routeMaterials&&!pendingGroup&&group!=='library'?`(${backbone} OR ${outsideCandidates})`:'';
  const includeRouteOnly=routeMaterials&&!pendingGroup;
  const table=includeRouteOnly?`(
    SELECT id,space_id,canonical_id,title,authors,venue,url,doi,published_at,discovered_at,0 AS route_only
    FROM monitored_papers WHERE space_id=?
    UNION ALL
    SELECT rp.id,rp.space_id,rp.canonical_id,rp.title,rp.authors,rp.venue,rp.url,rp.doi,rp.published_at,rp.created_at,1
    FROM research_track_papers rp WHERE rp.space_id=? AND rp.track_id=? AND rp.curation_status='active'
      AND NOT EXISTS(SELECT 1 FROM monitored_papers p WHERE p.space_id=rp.space_id AND p.canonical_id=rp.canonical_id)
  )`:'monitored_papers';
  const pendingJoin=pendingGroup?` JOIN research_map_evidence_proposals ep ON ep.space_id=p.space_id AND ep.track_id=t.id AND ep.paper_id=p.id AND ${openRouteCandidateSql}`:'';
  const pendingFields=pendingGroup?`,ep.rationale_zh AS proposalRationaleZh,ep.rationale_en AS proposalRationaleEn,(${automaticRouteWorkSql}) AS automaticReviewPending`:'';
  const from=`FROM ${table} p LEFT JOIN paper_publication_versions v ON v.space_id=p.space_id AND v.paper_id=p.id LEFT JOIN paper_insights i ON i.paper_id=p.id AND i.space_id=p.space_id LEFT JOIN research_tracks t ON t.id=? AND t.space_id=p.space_id LEFT JOIN research_route_library m ON m.paper_id=p.id AND m.space_id=p.space_id AND m.track_id=t.id LEFT JOIN research_route_library_reviews rr ON rr.paper_id=p.id AND rr.track_id=t.id AND (${routeReviewCurrentSql}) LEFT JOIN library_graph_checks g ON g.paper_id=p.id AND g.space_id=p.space_id${pendingJoin} WHERE ${where.sql}${matchesGroup?' AND '+matchesGroup:''}`;
  const args=[...(includeRouteOnly?[spaceId,spaceId,trackId]:[]),trackId,...where.bindings,...(matchesGroup?[trackId,trackId]:[])];
  const [count,rows,coverage]=await Promise.all([
    db.prepare(`SELECT COUNT(*) AS total ${from}`).bind(...args).first<{total:number}>(),
    db.prepare(`SELECT EXISTS(SELECT 1 FROM paper_feedback f WHERE f.space_id=p.space_id AND f.paper_id=p.id AND f.feedback='not_relevant') AS excluded,rr.relevance,rr.assessment_json AS assessmentJson,rr.checked_at AS reviewedAt,p.id,p.canonical_id AS canonicalId,p.title,p.authors,p.venue,p.url,p.doi,COALESCE(v.journal_published_online,p.published_at) AS publishedAt,v.journal_doi AS journalDoi,v.journal_published_online AS journalPublishedOnline,v.preprint_url AS preprintUrl,v.preprint_published_at AS preprintPublishedAt,COALESCE(i.abstract_text,'') AS abstractText,i.verification_json AS report,COALESCE(i.ever_recommended,0) AS recommended,CASE WHEN i.verification_status IN ('verified','revised') THEN 1 ELSE 0 END AS verified,m.status AS membership,m.category,g.status AS graphStatus,g.checked_at AS checkedAt,${backbone} AS inRoute${includeRouteOnly?',p.route_only AS routeOnly':''}${pendingFields} ${from} ORDER BY ${pendingGroup?'automaticReviewPending DESC,ep.confidence DESC,ep.updated_at DESC,':routeMaterials?'inRoute DESC,':''} COALESCE(i.ever_recommended,0) DESC,p.discovered_at DESC,p.id LIMIT 24 OFFSET ?`).bind(trackId,trackId,...args,offset).all<LibraryPaper & {excluded:number;report:string}>(),
    db.prepare(`SELECT COUNT(*) AS total,SUM(CASE WHEN g.status IN ('ready','partial','empty') THEN 1 ELSE 0 END) AS checked,SUM(CASE WHEN g.status='empty' THEN 1 ELSE 0 END) AS noLinks,SUM(CASE WHEN g.status IN ('error','missing_id') THEN 1 ELSE 0 END) AS blocked FROM monitored_papers p LEFT JOIN library_graph_checks g ON g.paper_id=p.id AND g.space_id=p.space_id WHERE p.space_id=?`).bind(spaceId).first(),
  ]);
  const items=rows.results.map(({report,...paper})=>{
    const p=publicationBlocked(paper.title,paper.abstractText,report) ? {...paper,verified:0,recommended:0} : paper;
    return {...p,comparisonEligibility:comparisonEligibility(p.routeOnly?null:p),matchTerms:terms.filter(t=>(p.title+' '+p.abstractText).toLowerCase().includes(t))};
  });
  return Response.json({items,total:count?.total||0,nextOffset:offset+rows.results.length<(count?.total||0)?offset+rows.results.length:null,coverage,terms},{headers:{'Cache-Control':'private, no-store'}});
}
export async function POST(request:Request) {
  if(request.headers.get('origin')&&request.headers.get('origin')!==new URL(request.url).origin)return Response.json({error:'Origin mismatch'},{status:403});
  if(new URL(request.url).searchParams.has("lookup"))return readCatalog(request);
  const user=getApiUser(request);if(!user)return Response.json({error:'Authentication required'},{status:401});
  const raw=(await request.json().catch(()=>null)||{}) as Record<string,unknown>;
  const b={spaceId:String(raw.spaceId||''),trackId:String(raw.trackId||''),paperId:String(raw.paperId||''),
    status:String(raw.status||''),category:String(raw.category||''),decision:String(raw.decision||'')};
  const candidateDecision=Boolean(b.decision);
  if(candidateDecision?!['backbone','supplement','exclude'].includes(b.decision):
    !['included','excluded'].includes(b.status)||!['related','method','background','evidence'].includes(b.category)){
    return Response.json({error:'Invalid selection'},{status:400});
  }
  const db=getDatabase();await ensureSchema(db);
  const exists=await db.prepare(`SELECT p.id FROM monitored_papers p JOIN research_spaces s ON s.id=p.space_id JOIN research_tracks t ON t.space_id=s.id WHERE p.id=? AND s.id=? AND s.owner_user_id=? AND t.id=?`).bind(b.paperId,b.spaceId,user.userId,b.trackId).first();
  if(!exists)return Response.json({error:'Paper or route not found'},{status:404});
  const stale=()=>Response.json({error:'Candidate already processed'},{status:409});
  if(b.decision==='backbone'){
    const [material]=await db.batch(reconcileResearchMapEvidenceStatements(db,b.spaceId,b.paperId,false,b.trackId));
    return material.meta.changes?Response.json({saved:true}):stale();
  }
  const status=candidateDecision?(b.decision==='supplement'?'included':'excluded'):b.status;
  const category=candidateDecision?'related':b.category;
  const identity=[b.spaceId,b.trackId,b.paperId];
  const pending=`SELECT 1 FROM research_map_evidence_proposals ep WHERE ep.space_id=? AND ep.track_id=? AND ep.paper_id=? AND ${openRouteCandidateSql}`;
  const [membership]=await db.batch([
    db.prepare(`INSERT INTO research_route_library (id,space_id,track_id,paper_id,status,category)
      SELECT ?,?,?,?,?,? WHERE ${candidateDecision?`EXISTS (${pending})`:'1'}
      ON CONFLICT(track_id,paper_id) DO UPDATE SET status=excluded.status,category=excluded.category,updated_at=CURRENT_TIMESTAMP`)
      .bind(crypto.randomUUID(),...identity,status,category,...(candidateDecision?identity:[])),
    db.prepare(`UPDATE research_map_evidence_proposals SET status='dismissed',decided_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP
      WHERE space_id=? AND track_id=? AND paper_id=? AND status='pending'
        AND EXISTS (SELECT 1 FROM research_route_library m
          WHERE m.space_id=? AND m.track_id=? AND m.paper_id=? AND m.status IN ('included','excluded'))`).bind(...identity,...identity),
  ]);
  if(!membership.meta.changes)return stale();
  return Response.json({saved:true,formal:false});
}

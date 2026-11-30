import {ensureSchema,getApiUser,getDatabase} from '../../../db/repository';
import {cachedDiscoveryPaper,discoverExternalPapers,discoveryOrigin,externalCitationMap} from '../../../lib/external-paper-discovery';
import {enqueueMonitorCandidates} from '../../../lib/monitor-candidate-queue';
import {nominateGraphCandidate} from '../../../lib/graph-candidate-nomination';
import {savedLibrarySimilarity} from '../../../lib/library-similarity-projection';
import {researchEvidenceHorizon} from '../../../lib/research-map-evidence';

const reply=(value:unknown,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'private, no-store'}});

export async function POST(request:Request){
  if(request.headers.get('origin')&&request.headers.get('origin')!==new URL(request.url).origin)return reply({error:'Origin mismatch'},403);
  const user=getApiUser(request);
  if(!user)return reply({error:'Authentication required'},401);
  const body=await request.json().catch(()=>null) as Record<string,unknown>|null;
  if(!body||!['discover','candidate','evidence','library-candidate'].includes(String(body.action)))return reply({error:'Unknown action'},400);
  const spaceId=String(body.spaceId||''),paperId=String(body.paperId||''),externalId=String(body.externalId||'');
  const db=getDatabase();await ensureSchema(db);
  if(!await db.prepare('SELECT id FROM research_spaces WHERE id=? AND owner_user_id=?').bind(spaceId,user.userId).first())return reply({error:'Space not found'},404);
  const trackId=String(body.trackId||'');
  if(body.action==='candidate'||body.action==='library-candidate'){
    if(!await db.prepare('SELECT id FROM research_tracks WHERE space_id=? AND id=?').bind(spaceId,trackId).first())return reply({error:'Route not found'},404);
  }
  if(body.action==='library-candidate'){
    const seed=await db.prepare('SELECT id,canonical_id,doi,title,authors,url,published_at FROM monitored_papers WHERE id=? AND space_id=?')
      .bind(paperId,spaceId).first<{id:string;canonical_id:string;doi:string|null;title:string;authors:string;url:string;published_at:string|null}>();
    if(!seed)return reply({error:'Origin not found'},404);
    const id=String(body.id||''),isOrigin=id===paperId;
    let zh='用户在图谱中将起点论文选为路线候选。',en='Selected the graph origin as a route candidate.';
    if(!isOrigin){
      const {map}=await savedLibrarySimilarity(db,spaceId,seed);
      const edge=map.edges.find(e=>e.from===paperId&&e.to===id||e.to===paperId&&e.from===id);
      if(!edge)return reply({error:'The selected paper is no longer in this similarity graph'},409);
      zh=`与起点共享 ${edge.references||0} 篇参考文献，共同被 ${edge.citing||0} 篇论文引用。用户选为路线候选。`;
      en=`Selected as a route candidate with ${edge.references||0} shared references and ${edge.citing||0} shared citing papers.`;
    }
    return reply(await nominateGraphCandidate(db,spaceId,trackId,id,{
      zh:`图谱起点《${seed.title}》（${seed.canonical_id}）。${zh}`,en:`Graph origin: “${seed.title}” (${seed.canonical_id}). ${en}`,
    }));
  }
  const origin=await discoveryOrigin(db,spaceId,paperId,externalId);
  if(!origin)return reply({error:'Paper not found'},404);
  if(body.action==='discover'){
    const [result,tracks]=await Promise.all([discoverExternalPapers(db,spaceId,origin),
      db.prepare('SELECT id,title_zh AS zh,title_en AS en FROM research_tracks WHERE space_id=? ORDER BY position,id').bind(spaceId).all<{id:string;zh:string;en:string}>()]);
    return reply({...result,originTitle:origin.title,tracks:tracks.results});
  }
  const record=await cachedDiscoveryPaper(db,spaceId,origin.key,String(body.id||''));
  if(!record)return reply({error:'Verified provider result not found'},404);
  if(body.action==='evidence')return reply(await externalCitationMap(db,spaceId,record));
  const lookup=(canonical:string)=>db.prepare(`SELECT id FROM monitored_papers WHERE space_id=? AND
    (canonical_id=? OR (?<>'' AND lower(doi)=?)) ORDER BY (canonical_id=?) DESC,id LIMIT 1`)
    .bind(spaceId,canonical,record.doi||'',record.doi||'',canonical).first<{id:string}>();
  let local=await lookup(record.canonicalId);
  if(!local){
    const added=await enqueueMonitorCandidates(db,spaceId,[{
      canonicalId:record.canonicalId,doi:record.doi,title:record.title,authors:record.authors,venue:record.venue,url:record.url,
      publishedAt:record.publishedAt,abstractText:record.abstract,citationCount:record.citations,horizon:researchEvidenceHorizon(record.publishedAt),
      source:'research-network',qualityScore:0,relevanceScore:0,priorityVenue:false,
      provenance:[{channel:'semantic',sourceKey:'semantic-scholar:recommendations',routeId:trackId,queryKey:origin.key,queryText:origin.title}],
    }],{recordDiscoveryCoverage:true});
    local=await lookup(added.canonicalIds[0]||record.canonicalId);
  }
  if(!local)return reply({error:'Could not queue paper'},503);
  return reply(await nominateGraphCandidate(db,spaceId,trackId,local.id,{
    zh:`在《${origin.title}》（${origin.key}）的相似论文中，由 Semantic Scholar 推荐，用户选为路线候选。`,
    en:`Selected from Semantic Scholar recommendations for “${origin.title}” (${origin.key}).`,
  }));
}

import { ensureSchema, getApiUser, getDatabase } from '../../../db/repository';
import { resolveDeepSeekCredential } from '../../../lib/model-credentials';
import { GraphReviewError, reviewGraphEvidence, type GraphReviewSource } from '../../../lib/graph-relevance-review';

async function sources(database: D1Database, spaceId: string, ids: string[]) {
  const rows = await database.prepare(`SELECT p.canonical_id AS canonicalId,p.title,i.abstract_text AS abstractText FROM monitored_papers p
    JOIN paper_insights i ON i.paper_id=p.id AND i.space_id=p.space_id WHERE p.space_id=? AND lower(p.canonical_id) IN (${ids.map(()=>'?').join(',')})
    AND NOT EXISTS(SELECT 1 FROM paper_feedback f WHERE f.space_id=p.space_id AND f.paper_id=p.id AND f.feedback='not_relevant')
    UNION ALL SELECT canonical_id AS canonicalId,title,abstract_text AS abstractText FROM research_network_candidates WHERE space_id=? AND status!='dismissed' AND lower(canonical_id) IN (${ids.map(()=>'?').join(',')})`)
    .bind(spaceId,...ids,spaceId,...ids).all<GraphReviewSource>();
  return ids.flatMap(id => { const matching = rows.results.filter(r=>r.canonicalId.toLowerCase()===id).sort((a,b)=>b.abstractText.length-a.abstractText.length); return matching[0] ? [{...matching[0],abstractText:matching[0].abstractText.slice(0,5000)}] : []; });
}
export async function POST(request: Request) {
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(request.url).origin) return Response.json({error:'Origin mismatch'},{status:403});
  const user = getApiUser(request); if (!user) return Response.json({error:'Authentication required'},{status:401});
  const body = await request.json().catch(()=>({})) as {spaceId?:string;question?:string;canonicalIds?:unknown};
  const spaceId = String(body.spaceId || '').slice(0,100); const question=String(body.question || '').trim().slice(0,1000);
  const ids = Array.isArray(body.canonicalIds) ? [...new Set(body.canonicalIds.filter((v):v is string=>typeof v==='string').map(v=>v.trim().toLowerCase()))].slice(0,12) : [];
  if (question.length<6 || !ids.length) return Response.json({error:'A specific question and papers are required'},{status:400});
  const database=getDatabase(); await ensureSchema(database);
  const space=await database.prepare('SELECT id FROM research_spaces WHERE id=? AND owner_user_id=?').bind(spaceId,user.userId).first();
  if (!space) return Response.json({error:'Space not found'},{status:404});
  const papers=await sources(database,spaceId,ids);
  try {
    const checked=await reviewGraphEvidence(database,spaceId,question,papers,resolveDeepSeekCredential(request).apiKey);
    if(JSON.stringify(await sources(database,spaceId,ids))!==JSON.stringify(papers)) return Response.json({error:'Sources changed. Retry.'},{status:409});
    return Response.json({assessments:checked,missing:ids.filter(id=>!papers.some(p=>p.canonicalId.toLowerCase()===id))},{headers:{'Cache-Control':'no-store'}});
  } catch (error) {
    if(error instanceof GraphReviewError&&error.code==='model_unconfigured')return Response.json({error:'Connect the model first'},{status:428});
    return Response.json({error:'Relevance review did not finish. Existing results are preserved.'},{status:503});
  }
}

import {ensureRouteMaintenanceSchema} from '../../../db/research-maintenance-schema';
import {ensureSchema,getApiUser,getDatabase} from '../../../db/repository';
import {routeReviewCurrentSql,routeReviewEligibleSql} from '../../../lib/research-maintenance-policy';
import {autoConfirmReviewedRouteEvidence} from '../../../lib/research-map-evidence';
import {runResearchMaintenance} from '../../../lib/research-maintenance';
import {POST as reviewRelevance} from '../graph-relevance/route';
import type {GraphRelevance} from '../../../lib/graph-task';

export async function POST(request:Request) {
  const origin=request.headers.get('origin');
  if(origin&&origin!==new URL(request.url).origin)return Response.json({error:'Origin mismatch'},{status:403});
  const user=getApiUser(request);if(!user)return Response.json({error:'Authentication required'},{status:401});
  const body=await request.json().catch(()=>null) as {spaceId?:unknown}|null;
  const spaceId=typeof body?.spaceId==='string'?body.spaceId.trim():'';
  if(!spaceId||spaceId.length>100)return Response.json({error:'spaceId is required'},{status:400});
  const db=getDatabase();await ensureSchema(db);
  if(!await db.prepare('SELECT id FROM research_spaces WHERE id=? AND owner_user_id=?').bind(spaceId,user.userId).first())
    return Response.json({error:'Space not found'},{status:404});
  await ensureRouteMaintenanceSchema(db);
  const result=await runResearchMaintenance(db,async ({question,canonicalIds})=>{
    const headers=new Headers(request.headers);
    headers.delete('content-length');
    headers.set('Content-Type','application/json');
    const response=await reviewRelevance(new Request(new URL('/api/graph-relevance',request.url),{
      method:'POST',headers,body:JSON.stringify({spaceId,question,canonicalIds}),
    }));
    if(!response.ok)throw new Error(`relevance_unavailable:${response.status}`);
    return ((await response.json()) as {assessments:GraphRelevance[]}).assessments;
  },Date.now(),undefined,undefined,id=>autoConfirmReviewedRouteEvidence(db,id),{spaceId,ownerId:user.userId});
  const scheduling=await db.prepare('SELECT next_at AS nextAt,lease_until AS leaseUntil FROM research_maintenance WHERE space_id=?')
    .bind(spaceId).first<{nextAt:number;leaseUntil:number}>();
  return Response.json({...result,nextAt:Math.max(scheduling?.nextAt||0,scheduling?.leaseUntil||0)},
    {headers:{'Cache-Control':'private, no-store'}});
}

export async function GET(request:Request) {
  const user=getApiUser(request);if(!user)return Response.json({error:'Authentication required'},{status:401});
  const url=new URL(request.url),spaceId=url.searchParams.get('spaceId')||'',trackId=url.searchParams.get('trackId')||'';
  const db=getDatabase();await ensureSchema(db);
  if(!await db.prepare('SELECT id FROM research_spaces WHERE id=? AND owner_user_id=?').bind(spaceId,user.userId).first())return Response.json({error:'Space not found'},{status:404});
  if(trackId&&!await db.prepare('SELECT id FROM research_tracks WHERE id=? AND space_id=?').bind(trackId,spaceId).first())return Response.json({error:'Route not found'},{status:404});
  await ensureRouteMaintenanceSchema(db);
  const hasGraph=await db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='library_graph_checks'").first();
  const graphSql=hasGraph?`SELECT COUNT(*) AS total,SUM(CASE WHEN g.status IN ('ready','empty') THEN 1 ELSE 0 END) AS complete,
      SUM(CASE WHEN g.status='partial' THEN 1 ELSE 0 END) AS partial,SUM(CASE WHEN g.status IN ('error','missing_id') THEN 1 ELSE 0 END) AS blocked,
      SUM(CASE WHEN g.paper_id IS NULL OR g.status='pending' THEN 1 ELSE 0 END) AS pending
      FROM monitored_papers p LEFT JOIN library_graph_checks g ON g.paper_id=p.id AND g.space_id=p.space_id WHERE p.space_id=?`
    :"SELECT COUNT(*) AS total, COUNT(*) AS pending, 0 AS complete, 0 AS partial, 0 AS blocked FROM monitored_papers WHERE space_id=?";
  const [state,monitor,graph,routes]=await Promise.all([
    db.prepare('SELECT status,lane,last_attempt_at AS lastAttemptAt,last_success_at AS lastSuccessAt,next_at AS nextAt,lease_until AS leaseUntil,result_json AS resultJson FROM research_maintenance WHERE space_id=?').bind(spaceId).first(),
    db.prepare("SELECT automation_paused_at AS pausedAt,CASE WHEN datetime(last_user_activity_at)>datetime('now','-7 days') THEN 1 ELSE 0 END AS active FROM monitor_runs WHERE space_id=?").bind(spaceId).first(),
    db.prepare(graphSql).bind(spaceId).first(),
    db.prepare(`SELECT COUNT(*) AS total,SUM(CASE WHEN rr.id IS NOT NULL AND (${routeReviewCurrentSql}) THEN 1 ELSE 0 END) AS checked,
      SUM(CASE WHEN (${routeReviewCurrentSql}) AND rr.relevance IN ('direct','partial') THEN 1 ELSE 0 END) AS related,
      SUM(CASE WHEN (${routeReviewCurrentSql}) AND rr.relevance='insufficient' THEN 1 ELSE 0 END) AS insufficient
      FROM research_tracks t JOIN monitored_papers p ON p.space_id=t.space_id LEFT JOIN paper_insights i ON i.paper_id=p.id AND i.space_id=p.space_id
      LEFT JOIN research_route_library_reviews rr ON rr.track_id=t.id AND rr.paper_id=p.id WHERE t.space_id=? AND (?='' OR t.id=?) AND ${routeReviewEligibleSql}`)
      .bind(spaceId,trackId,trackId).first(),
  ]);
  return Response.json({state,monitor,graph,routes},{headers:{'Cache-Control':'private, no-store'}});
}

import { workspaceOverloadResponse } from '../../../lib/workspace-overload';
import { readRouteChoice } from "../../../lib/route-design";
import { ensureSchema, getApiUser, getDatabase } from '../../../db/repository';
import { REVIEW_SOURCES_SQL, type ReviewSource } from '../../../lib/current-problem-evidence';
import { currentQuestionCriteria, prepareQuestion } from '../../../lib/scope-citations';
import { problemBinding, VERIFIED_PROBLEM_SQL } from '../../../lib/problem-evidence';
import { researchStartDigest, START_ELIGIBLE } from '../../../lib/research-start';

async function owned(request: Request, spaceId: string) {
  const user = getApiUser(request);
  if (!user) return null;
  const db = getDatabase(); await ensureSchema(db);
  return await db.prepare('SELECT id FROM research_spaces WHERE id=? AND owner_user_id=?').bind(spaceId, user.userId).first() ? db : null;
}

async function read(db: D1Database, spaceId: string, goalId = '') {
  // The route editor can change model provenance. Entry IDs stay stable across
  // edits, so provenance alone must not make a saved user question disappear.
  const saved = await db.prepare(`SELECT p.id, p.track_id AS trackId, p.question, p.scope, p.confirmed_at IS NOT NULL AS confirmed,
    p.status, t.monitoring_status AS monitoringStatus FROM research_problems p
    JOIN research_tracks t ON t.id=p.track_id AND t.space_id=p.space_id
    WHERE p.space_id=? AND (p.model='user-entry-v1' OR (length(t.id)=70 AND t.id LIKE 'entry-%' AND p.id='question-' || substr(t.id,7)))
    AND (?='' OR p.id=?) ORDER BY p.created_at DESC, p.rowid DESC LIMIT 1`)
    .bind(spaceId,goalId,goalId).first<{ id: string; trackId: string; question: string; scope: string; status: string; monitoringStatus: string; confirmed:number }>();
  // Keep the latest removed entry as a tombstone: never resurrect an older question.
  if (!saved) return {goal:null,papers:[]};
  const {confirmed,...goal}=saved;
  if (await db.prepare('SELECT 1 FROM research_entry_removals WHERE space_id=? AND problem_id=?').bind(spaceId,goal.id).first()) return {goal:null,papers:[]};
  if (!confirmed || goal.status!=='active' || goal.monitoringStatus!=='active') return {goal,papers:[]};
  const binding=await problemBinding(goal);
  const request=prepareQuestion(goal.question);
  type EntryPaper={id:string;title:string;whyZh:string;whyEn:string;focusZh:string;focusEn:string;
    checkZh:string;checkEn:string;contributionZh:string;contributionEn:string};
  type Candidate=EntryPaper & ReviewSource & {score:number};
  const papers:EntryPaper[]=[];
  // Most questions need one read. If old citations no longer hold, continue
  // in the same score / id order instead of losing valid lower-ranked papers.
  let after:Pick<Candidate,"score"|"id">|undefined;
  while (papers.length<5) {
    const size=after?20:5;
    const rows:Candidate[]=(await db.prepare(`SELECT p.id,p.title,i.quality_score AS score,p.doi,p.url,
      p.canonical_id AS canonicalId,v.preprint_url AS preprintUrl,i.abstract_text AS abstractText,
      i.verification_status AS verificationStatus,i.verification_json AS verificationJson,
      ${REVIEW_SOURCES_SQL} AS reviewSources,i.why_read_zh AS whyZh,i.why_read_en AS whyEn,
      i.reading_focus_zh AS focusZh,i.reading_focus_en AS focusEn,
      i.limitations_zh AS checkZh,i.limitations_en AS checkEn,
      i.contribution_zh AS contributionZh,i.contribution_en AS contributionEn
      FROM monitored_papers p JOIN paper_insights i ON i.paper_id=p.id AND i.space_id=p.space_id
      LEFT JOIN paper_publication_versions v ON v.paper_id=p.id AND v.space_id=p.space_id
      WHERE p.space_id=? AND i.research_problem_id=? AND ${START_ELIGIBLE}
      AND ${VERIFIED_PROBLEM_SQL}
      AND NOT EXISTS(SELECT 1 FROM paper_reading_progress r WHERE r.paper_id=p.id AND r.space_id=p.space_id AND r.status IN ('read','mastered','cited'))
      ${after?'AND (i.quality_score<? OR (i.quality_score=? AND p.id>?))':''}
      ORDER BY i.quality_score DESC,p.id LIMIT ?`)
      .bind(spaceId,goal.id,...binding,...(after?[after.score,after.score,after.id]:[]),size+1).all<Candidate>()).results;
    for (const row of rows.slice(0,size)) {
      if (!currentQuestionCriteria(row,request,binding[1]) || papers.some(x=>x.id===row.id)) continue;
      const {id,title,whyZh,whyEn,focusZh,focusEn,checkZh,checkEn,contributionZh,contributionEn}=row;
      papers.push({id,title,whyZh,whyEn,focusZh,focusEn,checkZh,checkEn,contributionZh,contributionEn});
      if (papers.length===5) break;
    }
    if (rows.length<=size) break;
    after=rows[size-1];
  }
  return { goal, papers };
}

export async function GET(request: Request) {
  try {
    const spaceId = new URL(request.url).searchParams.get('spaceId') || '';
    const db = await owned(request, spaceId);
    if (!db) return Response.json({error:'Space not found'}, {status:404});
    const goalId = new URL(request.url).searchParams.get('goalId') || '';
    const result = await read(db, spaceId, goalId);
    if (goalId && !result.goal) {
      const removed = await db.prepare('SELECT 1 FROM research_entry_removals WHERE space_id=? AND problem_id=?').bind(spaceId,goalId).first();
      if (removed) return Response.json({removedGoalId:goalId}, {status:410,headers:{'Cache-Control':'private, no-store'}});
      return Response.json({error:'Saved question could not be found in this space'}, {status:404,headers:{'Cache-Control':'private, no-store'}});
    }
    return Response.json(result, {headers:{'Cache-Control':'private, no-store'}});
  } catch (error) {
    const busy = workspaceOverloadResponse(error);
    if (busy) return busy;
    throw error;
  }
}

export async function POST(request: Request) {
  if (request.headers.get('origin') && request.headers.get('origin') !== new URL(request.url).origin) return Response.json({error:'Origin mismatch'}, {status:403});
  const parsed = await request.json().catch(() => null);
  const body = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string,unknown> : {};
  const question = typeof body.question === 'string' ? body.question.trim().replace(/\s+/g,' ') : '';
  const seed = typeof body.seed === 'string' ? body.seed.trim().replace(/\s+/g,' ') : '';
  if (question.length < 10 || question.length > 520 || seed.length > 300) return Response.json({error:'Invalid question or seed'}, {status:400});
  const spaceId = typeof body.spaceId === 'string' ? body.spaceId : '';
  const db = await owned(request, spaceId);
  if (!db) return Response.json({error:'Space not found'}, {status:404});
  const design = readRouteChoice(body.design);
  if (body.design !== undefined && (!design || design.question !== question)) return Response.json({error:"Invalid route choice"},{status:400});
  const digest = await researchStartDigest([spaceId, question.toLowerCase(), seed.toLowerCase(), ...(design ? [design.title.toLowerCase()] : [])]);
  const trackId = 'entry-' + digest, id = 'question-' + digest;
  const existing = await db.prepare(`SELECT p.status,t.monitoring_status AS monitoringStatus FROM research_problems p
    JOIN research_tracks t ON t.id=p.track_id AND t.space_id=p.space_id WHERE p.id=? AND p.space_id=?`).bind(id,spaceId).first<{status:string;monitoringStatus:string}>();
  const removed = await db.prepare('SELECT 1 FROM research_entry_removals WHERE space_id=? AND problem_id=?').bind(spaceId,id).first();
  if (existing && !removed && (existing.status !== 'active' || existing.monitoringStatus !== 'active')) return Response.json({error:'This question is paused or resolved. Manage it in Research.'},{status:409});
  // Atomic and idempotent. A seed is user-provided context, never verified evidence.
  await db.batch([
    // Invalidate only for a new or restored question. Check inside the batch
    // so a retried submission cannot erase a plan made after the first save.
    db.prepare(`DELETE FROM monitor_query_plans WHERE space_id=?1 AND plan_date=date('now','+8 hours')
      AND (NOT EXISTS (SELECT 1 FROM research_problems WHERE space_id=?1 AND id=?2)
        OR EXISTS (SELECT 1 FROM research_entry_removals WHERE space_id=?1 AND problem_id=?2))`).bind(spaceId,id),
    db.prepare(`INSERT OR IGNORE INTO research_tracks(id,space_id,title_zh,title_en,summary_zh,summary_en,search_queries,position,expansion_count,build_status,user_role)
      VALUES(?,?,?,?,?,?,?,COALESCE((SELECT MAX(position)+1 FROM research_tracks WHERE space_id=?),0),-1,'queued','core')`)
      .bind(trackId,spaceId,design?.title || question,design?.title || question,design?.question || '用户确认的研究问题，材料待检索核对。',design?.question || 'User-confirmed question; materials need discovery and verification.',JSON.stringify(design?.queries || [question.slice(0,200)]),spaceId),
    db.prepare(`INSERT OR IGNORE INTO research_problems(id,space_id,track_id,status,working_language,question,objective,scope,success_criteria,stage,model,confirmed_at,created_at)
      VALUES(?,?,?,'active',?,?,?, ?,?,'literature','user-entry-v1',CURRENT_TIMESTAMP,strftime('%Y-%m-%d %H:%M:%f','now'))`)
      .bind(id,spaceId,trackId,body.locale === 'en' ? 'en' : 'zh',question,
        design?.firstStep || 'Find and check literature relevant to the confirmed question.',
        (design && typeof body.understanding==='string' ? body.understanding.trim().slice(0,700) || question : question) + (seed ? '\nUser-provided starting paper (unverified): ' + seed : ''),
        body.locale === 'en' ? 'Identify relevant findings, the conditions they apply to, and what remains open.' : '记录相关研究进展、适用条件，以及仍待解答的问题。'),
    ...(removed ? [
      db.prepare("UPDATE research_problems SET created_at=strftime('%Y-%m-%d %H:%M:%f','now') WHERE id=? AND space_id=?").bind(id,spaceId),
      db.prepare("UPDATE research_problems SET status='active',updated_at=CURRENT_TIMESTAMP WHERE id=? AND space_id=?").bind(id,spaceId),
      db.prepare("UPDATE research_tracks SET monitoring_status='active',updated_at=CURRENT_TIMESTAMP WHERE id=? AND space_id=?").bind(trackId,spaceId),
      db.prepare('DELETE FROM research_entry_removals WHERE space_id=? AND problem_id=?').bind(spaceId,id),
    ] : []),
  ]);
  // Return the requested goal, including on retries of an older saved question.
  const result = await read(db, spaceId,id);
  if (!result.goal) return Response.json({error:'Could not verify the saved question'}, {status:503});
  return Response.json({...result, confirmed:{id,trackId,question}, created:!existing}, {headers:{'Cache-Control':'private, no-store'}});
}

export async function DELETE(request: Request) {
  if (request.headers.get('origin') && request.headers.get('origin') !== new URL(request.url).origin) return Response.json({error:'Origin mismatch'}, {status:403});
  const parsed = await request.json().catch(()=>null);
  const body = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string,unknown> : {};
  const spaceId = typeof body?.spaceId === 'string' ? body.spaceId : '';
  const goalId = typeof body?.goalId === 'string' ? body.goalId : '';
  if (!goalId) return Response.json({error:'Question required'}, {status:400});
  const db = await owned(request,spaceId);
  if (!db) return Response.json({error:'Space not found'}, {status:404});
  const goal = await db.prepare(`SELECT p.track_id FROM research_problems p JOIN research_tracks t ON t.id=p.track_id AND t.space_id=p.space_id
    WHERE p.id=? AND p.space_id=? AND (p.model='user-entry-v1' OR (length(t.id)=70 AND t.id LIKE 'entry-%' AND p.id='question-' || substr(t.id,7)))`).bind(goalId,spaceId).first<{track_id:string}>();
  if (!goal) return Response.json({error:'Question not found'}, {status:404});
  await db.batch([
    db.prepare('INSERT OR IGNORE INTO research_entry_removals(space_id,problem_id) VALUES(?,?)').bind(spaceId,goalId),
    db.prepare("UPDATE research_problems SET status='paused',updated_at=CURRENT_TIMESTAMP WHERE id=? AND space_id=? AND status='active'").bind(goalId,spaceId),
    db.prepare("UPDATE research_tracks SET monitoring_status='paused',updated_at=CURRENT_TIMESTAMP WHERE id=? AND space_id=? AND monitoring_status='active'").bind(goal.track_id,spaceId),
    db.prepare("DELETE FROM monitor_query_plans WHERE space_id=? AND plan_date>=date('now','+8 hours')").bind(spaceId),
  ]);
  return Response.json({removed:true,goal:null,papers:[]},{headers:{'Cache-Control':'private, no-store'}});
}

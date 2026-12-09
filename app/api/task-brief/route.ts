import {ensureSchema,getApiUser,getDatabase} from '../../../db/repository';
import {readLiveRecommendations} from '../../../lib/live-recommendations';
import {readTaskBrief,readTodayArchive} from '../../../lib/task-brief';
export async function GET(request:Request){
 const user=getApiUser(request);if(!user)return Response.json({error:'Authentication required'},{status:401});
 const params=new URL(request.url).searchParams,spaceId=params.get('spaceId')||'';
 const db=getDatabase();await ensureSchema(db);
 if(!await db.prepare('SELECT id FROM research_spaces WHERE id=? AND owner_user_id=?').bind(spaceId,user.userId).first())return Response.json({error:'Space not found'},{status:404});
 if (params.has('auditPaperId') && params.get('evidence')==='1') {
  const jobId=params.get('jobId'), paperId=params.get('auditPaperId');
  if (!jobId || !paperId) return Response.json({error:'A scan and paper are required'},{status:400});
  const record=await db.prepare(`SELECT a.decision,a.verification_status AS status,a.reviewed_at AS reviewedAt,
      a.verification_json AS verificationJson FROM recommendation_audit_events a
      JOIN monitor_scan_jobs j ON j.id=a.scan_job_id AND j.space_id=a.space_id
      JOIN monitored_papers p ON p.id=a.paper_id AND p.space_id=a.space_id
      WHERE a.space_id=? AND a.scan_job_id=? AND a.paper_id=?`).bind(spaceId,jobId,paperId)
      .first<{decision:string;status:string;reviewedAt:string;verificationJson:string}>();
  if (!record) return Response.json({error:'Audit not found'},{status:404});
  const {verificationJson,...result}=record;
  let verification=null;
  try { verification=JSON.parse(verificationJson); } catch { /* Older entries may lack a structured report. */ }
  return Response.json({audit:{...result,verification}},{headers:{'Cache-Control':'private, no-store'}});
 }
 if(params.get('live')==='1' && !params.has('archive') && !params.has('editionId')){
  return Response.json(await readLiveRecommendations(db,spaceId),{headers:{'Cache-Control':'private, no-store'}});
 }
 if(params.has('archive')){
  const {issue,...archive}=await readTodayArchive(db,spaceId,params.get('editionId')||'');
  return Response.json({brief:issue&&{...issue,records:issue.records.map(r=>({...r,abstractText:''}))},archive},{headers:{'Cache-Control':'private, no-store'}});
 }
 const brief=await readTaskBrief(db,spaceId,params.get('jobId')||'',params.get('snapshotId')||'',params.get('paperId')||'');
 return Response.json({brief:brief&&params.get('evidence')!=='1'?{...brief,records:brief.records.map(r=>({...r,abstractText:''}))}:brief},{headers:{'Cache-Control':'private, no-store'}});
}

import {ensureSchema,getApiUser,getDatabase} from '../../../db/repository';
import {readTaskBrief,readTodayArchive} from '../../../lib/task-brief';
import {readSavedPaperCovers} from '../../../lib/paper-thumbnail';
export async function GET(request:Request){
 const user=getApiUser(request);if(!user)return Response.json({error:'Authentication required'},{status:401});
 const params=new URL(request.url).searchParams,spaceId=params.get('spaceId')||'';
 const db=getDatabase();await ensureSchema(db);
 if(!await db.prepare('SELECT id FROM research_spaces WHERE id=? AND owner_user_id=?').bind(spaceId,user.userId).first())return Response.json({error:'Space not found'},{status:404});
 if(params.has('archive')){
  const {issue,...archive}=await readTodayArchive(db,spaceId,params.get('editionId')||'');
  const selected=issue?.records.flatMap(({selected,paperId,doi,url,canonicalId})=>selected&&paperId?[{id:paperId,doi,url,canonicalId}]:[])||[];
  const covers=await readSavedPaperCovers(db,spaceId,selected).catch(()=>undefined);
  return Response.json({brief:issue&&{...issue,covers,records:issue.records.map(r=>({...r,abstractText:''}))},archive},{headers:{'Cache-Control':'private, no-store'}});
 }
 const brief=await readTaskBrief(db,spaceId,params.get('jobId')||'',params.get('snapshotId')||'',params.get('paperId')||'');
 return Response.json({brief:brief&&params.get('evidence')!=='1'?{...brief,records:brief.records.map(r=>({...r,abstractText:''}))}:brief},{headers:{'Cache-Control':'private, no-store'}});
}

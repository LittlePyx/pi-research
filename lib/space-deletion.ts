import {accountCookie,anonymousWorkspaceId,platformUser} from './workspace-identity.ts';
// A legacy binding still rechecks the schema on every request. In that
// case only the choice to check it first is remembered, never a decision.
const availability=new WeakMap<D1Database,boolean>();
export async function spaceDeletionAvailable(db:D1Database){
 if(availability.get(db))return true;
 const found=await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='research_space_deletions'").first();
 availability.set(db,Boolean(found));
 return Boolean(found);
}
/** The same owner boundary applies to HTTP and internally dispatched scheduler requests. */
export async function deletedSpaceRequest(request:Request,db:D1Database){
 const url=new URL(request.url);
 if(!url.pathname.startsWith('/api/')||['/api/spaces','/api/workspace-session'].includes(url.pathname))return false;
 const bound=accountCookie(request),id=anonymousWorkspaceId(request);
 if(!id||(bound&&platformUser(request)?.id!==bound))return false;
 const ids=new Set([...url.searchParams.getAll('spaceId'),...url.searchParams.getAll('space')].map(value=>value.trim()));
 if(!['GET','HEAD'].includes(request.method)){
  const body=await request.clone().json().catch(()=>null) as {spaceId?:unknown}|null;
  if(typeof body?.spaceId==='string')ids.add(body.spaceId.trim());
 }
 if(!ids.size)return false;
 // On a single read the owner-scoped lookup itself proves that the table
 // exists. Keep the original availability check for writes and mixed IDs.
 const firstRead=request.method==='GET'&&ids.size===1&&!availability.has(db);
 if(!firstRead&&!await spaceDeletionAvailable(db))return false;
 for(const spaceId of ids){
  try{
   const row=await db.prepare('SELECT s.id FROM research_spaces s JOIN research_space_deletions d ON d.space_id=s.id WHERE s.id=? AND s.owner_user_id=?').bind(spaceId,'anonymous:'+id).first();
   availability.set(db,true);
   if(row)return true;
  }catch(error){
   // Confirm a legacy installation independently. Never convert a failed
   // read, a missing unrelated table, or a vanished known table into access.
   if(firstRead && error instanceof Error &&
      /\bno such table: (?:main\.)?(?:research_space_deletions|research_spaces)\b/i.test(error.message) &&
      !await spaceDeletionAvailable(db))return false;
   throw error;
  }
 }
 return false;
}

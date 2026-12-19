import {changedDraft,guardDraft} from "../../../lib/workspace-draft";
import {withEntryTime} from "../../../lib/entry-timing";
import {ensureSchema, getDatabase, getApiUser} from '../../../db/repository';
import {anonymousWorkspaceId, accountCookie, platformUser, workspaceCookies, workspaceSignedOut} from '../../../lib/workspace-identity';
import type {WorkspaceSession} from '../../../lib/workspace-identity';

import {workspaceLocked} from '../../../lib/workspace-binding';
import {guestDirectory,workspaceDirectory,workspaceUnavailable} from '../../../lib/workspace-directory';

import {checkGuestSpaces, takeGuestSpaces} from "../../../lib/guest-spaces";
import {spaceListFor} from "../../../lib/space-list-response";
import {clearModelProfileCookies} from '../../../lib/model-credentials';

const privateHeaders = {'Cache-Control': 'private, no-store'};
async function context(request: Request) {
  const db = getDatabase();
  const account = platformUser(request);
  const {accounts:available}=await workspaceDirectory(db,ensureSchema);
  const linked = available && account ? await db.prepare('SELECT owner_user_id FROM workspace_accounts WHERE account_id=?').bind(account.id).first<{owner_user_id:string}>() : null;
  return {db, account, available, linked};
}
async function state(request: Request, ctx: Awaited<ReturnType<typeof context>>, id: string | null, restored=false): Promise<WorkspaceSession> {
  const locked = !restored && await workspaceLocked(request,ctx.db,id);
  const owner = id ? 'anonymous:' + id : '';
  const count = !locked && owner ? await ctx.db.prepare('SELECT COUNT(*) AS n FROM research_spaces WHERE owner_user_id=?').bind(owner).first<{n:number}>() : null;
  return {mode: locked ? 'locked' : ctx.linked?.owner_user_id === owner ? 'account' : 'browser', signedIn: Boolean(ctx.account), accountLabel: ctx.account?.label || null, linked: Boolean(ctx.linked), differentWorkspace: Boolean(!locked && ctx.linked && ctx.linked.owner_user_id !== owner), spaceCount: count?.n || 0, accountAvailable: ctx.available};
}
const signedOutState: WorkspaceSession = {mode:'locked',signedOut:true,signedIn:false,accountLabel:null,linked:false,differentWorkspace:false,spaceCount:0,accountAvailable:false};

function rotateBrowserView(headers:Headers,request:Request) {
  // This non-secret generation lets other tabs discard the old rendered identity.
  const secure=new URL(request.url).protocol==='https:'?'; Secure':'';
  headers.append('Set-Cookie','pi_workspace_view='+crypto.randomUUID()+'; Path=/; SameSite=Lax; Max-Age=31536000'+secure);
}

function navigateSession(request:Request, action:string) {
  const url = new URL(request.url);
  if (request.headers.get('origin') !== url.origin || request.headers.get('sec-fetch-site') === 'cross-site')
    return Response.json({error:'Same-origin navigation required'},{status:403,headers:privateHeaders});
  const secure = url.protocol === 'https:' ? '; Secure' : '';
  const attrs = '; Path=/; SameSite=Strict'+secure;
  const headers = new Headers(privateHeaders);
  const logout = action === 'logout';
  const lang = url.searchParams.get('lang') === 'en' ? '?lang=en' : '';
  const landing = '/signed-out'+lang;
  if (!logout && !workspaceSignedOut(request)) return Response.redirect(url.origin+'/',303);
  headers.append('Set-Cookie','pi_workspace_signed_out='+(logout?'1':'')+'; Path=/; SameSite=Lax'+secure+'; Max-Age='+(logout?'31536000':'0'));
  headers.append('Set-Cookie','pi_anonymous_workspace='+(logout?'':crypto.randomUUID())+attrs+'; HttpOnly; Max-Age='+(logout?'0':'31536000'));
  headers.append('Set-Cookie','pi_workspace_account='+attrs+'; HttpOnly; Max-Age=0');
  rotateBrowserView(headers,request);
  if (logout) {
    for(const cookie of clearModelProfileCookies(request))headers.append('Set-Cookie',cookie);
    headers.set('Clear-Site-Data','"cache", "storage"');
  }
  // Signing out clears browser storage. A fresh workspace can still
  // use the language chosen on the signed-out page without any prior state.
  const preferred = url.searchParams.get("lang");
  const home = action==="guest" && (preferred==="en" || preferred==="zh") ? "/?lang="+preferred : "/";
  const signout = '/signout-with-chatgpt?return_to='+encodeURIComponent(logout ? landing : home);
  const destination = logout ? (platformUser(request) ? signout : landing)
    : action === 'signin' ? '/signin-with-chatgpt?return_to='+encodeURIComponent('/?workspace-access=1')
    : platformUser(request) ? signout : home;
  headers.set('Location',destination);
  return new Response(null,{status:303,headers});
}

async function switchLockedAccount(request:Request) {
  if(request.headers.get('origin')!==new URL(request.url).origin || request.headers.get('sec-fetch-site')==='cross-site')
    return Response.json({error:'Same-origin navigation required'},{status:403,headers:privateHeaders});
  const ctx=await context(request);
  if(!ctx.account || workspaceSignedOut(request))return Response.json({error:'Sign in first'},{status:401,headers:privateHeaders});
  if(!ctx.available)return Response.json({error:'Account connection unavailable'},{status:503,headers:privateHeaders});
  if(!await workspaceLocked(request,ctx.db,anonymousWorkspaceId(request)))return Response.json({error:'Workspace already available'},{status:409,headers:privateHeaders});
  // Start from the authenticated account binding only. Never bind it to the previous owner's browser ID.
  let owner=ctx.linked?.owner_user_id;
  if(!owner){
    await ctx.db.prepare('INSERT INTO workspace_accounts(account_id,owner_user_id) VALUES(?,?) ON CONFLICT DO NOTHING')
      .bind(ctx.account.id,'anonymous:'+crypto.randomUUID()).run();
    owner=(await ctx.db.prepare('SELECT owner_user_id FROM workspace_accounts WHERE account_id=?').bind(ctx.account.id).first<{owner_user_id:string}>())?.owner_user_id;
  }
  if(!owner?.startsWith('anonymous:'))return Response.json({error:'Account workspace unavailable'},{status:503,headers:privateHeaders});
  const headers=workspaceCookies(request,owner.slice('anonymous:'.length),ctx.account.id);
  rotateBrowserView(headers,request);
  for(const cookie of clearModelProfileCookies(request))headers.append('Set-Cookie',cookie);
  headers.set('Clear-Site-Data','"cache", "storage"');
  headers.set('Location','/');
  return new Response(null,{status:303,headers});
}

export async function GET(request: Request) {
  if(workspaceSignedOut(request))return Response.json(signedOutState,{headers:privateHeaders});
  try { const ctx = await context(request); return Response.json(await state(request,ctx,anonymousWorkspaceId(request)),{headers:privateHeaders}); }
  catch (error) { return workspaceUnavailable("session",error); }
}
async function browserAccess(ctx:Awaited<ReturnType<typeof context>>,legacy:string|null,current:string,next:WorkspaceSession) {
  if(!legacy||legacy===current)return next;
  const owner='anonymous:'+legacy;
  const row=ctx.available?await ctx.db.prepare('SELECT account_id FROM workspace_accounts WHERE owner_user_id=?').bind(owner).first<{account_id:string}>():null;
  const exists=await ctx.db.prepare('SELECT id FROM research_spaces WHERE owner_user_id=? LIMIT 1').bind(owner).first();
  return {...next,canReturnToBrowser:Boolean(exists&&(!row||row.account_id===ctx.account?.id))};
}
export async function POST(request: Request) {
  const started = performance.now();
  const navigation=new URL(request.url).searchParams.get('action');
  if (navigation==='switch-account') {
    try { return await switchLockedAccount(request); }
    catch (error) { return workspaceUnavailable("account",error); }
  }
  if(navigation && ['logout','signin','guest'].includes(navigation))return navigateSession(request,navigation);
  // JSON + same-origin prevents a third-party form from linking or switching an identity.
  const origin = request.headers.get('origin');
  if (request.headers.get('sec-fetch-site') === 'cross-site' || origin && origin !== new URL(request.url).origin || !request.headers.get('content-type')?.startsWith('application/json')) return Response.json({error:'Same-origin JSON required'},{status:403,headers:privateHeaders});
  const body = await request.json().catch(()=>null) as {action?:string;legacyWorkspaceId?:string;includeSpaces?:boolean}|null;
  if (!body || !['initialize','connect','restore','browser'].includes(body.action || '')) return Response.json({error:'Unknown action'},{status:400,headers:privateHeaders});
  try {
    if(workspaceSignedOut(request))return Response.json(signedOutState,{status:body.action==='initialize'?200:401,headers:privateHeaders});
    const current = anonymousWorkspaceId(request);
    const legacy = typeof body.legacyWorkspaceId === 'string' && /^[a-zA-Z0-9-]{20,64}$/.test(body.legacyWorkspaceId) ? body.legacyWorkspaceId : null;
    if (body.action==="initialize" && request.headers.has("x-pi-draft-check")) {
      const changed=await changedDraft(request,getApiUser(request)?.userId ?? null);
      if (changed) return changed;
    }
    // Only guests without an account or account cookie qualify. Active
    // accounts and browsers with an account hint still need full recovery.
    if (body.action==='initialize' && !accountCookie(request) && !platformUser(request)) {
      const id=current || legacy || crypto.randomUUID();
      const db=getDatabase();
      let list,guest;
      const url=new URL(request.url);
      // A prior, still valid HttpOnly cookie is required. Never deliver
      // space names based on a browser ID submitted during initialization.
      if (body.includeSpaces===true && current && current===legacy && !url.search &&
          url.pathname==="/api/workspace-session" && request.headers.get("sec-fetch-site")==="same-origin" &&
          origin===url.origin) {
        const user=getApiUser(request);
        if (user?.userId==="anonymous:"+current) {
          const locked=await checkGuestSpaces(db,current);
          if (locked===true) guest={locked:true,spaceCount:0};
          else if (locked===false) {
            const rows=takeGuestSpaces(db,user.userId);
            if (!rows) throw Error("No directory for this visitor");
            list=spaceListFor(request,rows,true,user.displayName);
            guest={locked:false,spaceCount:rows.length};
          }
        }
      }
      guest??=await guestDirectory(db,id);
      if (guest) {
        const next:WorkspaceSession = {
          mode:guest.locked?'locked':'browser',spaceCount:guest.spaceCount,accountAvailable:true,
          signedIn:false,accountLabel:null,linked:false,differentWorkspace:false,
        };
        const session=await guardDraft(request,next,id,legacy);
        const response=Response.json(list?{...session,initialSpaces:list}:session,{headers:guest.locked?privateHeaders:workspaceCookies(request,id)});
        return guest.locked || new URL(request.url).search ? response : withEntryTime(response,started);
      }
    }
    const ctx = await context(request);
    if (body.action === 'initialize') {
      if (accountCookie(request) && accountCookie(request) !== ctx.account?.id) return Response.json(await browserAccess(ctx,legacy,current||'',await state(request,ctx,current)),{headers:privateHeaders});
      let id = current || legacy || crypto.randomUUID();
      let next = await state(request,ctx,id);
      // A fresh browser can recover a previously connected workspace. Existing local spaces never switch silently.
      if (next.mode === 'locked') return Response.json(next,{headers:privateHeaders});
      if (ctx.linked && (!next.spaceCount || ctx.linked.owner_user_id === 'anonymous:' + id)) {
        id = ctx.linked.owner_user_id.slice('anonymous:'.length);
        next = {...await state(request,ctx,id),mode:'account'};
        return Response.json(await guardDraft(request,await browserAccess(ctx,legacy,id,next),id,legacy),{headers:workspaceCookies(request,id,ctx.account!.id)});
      }
      // A fresh database or a deployment without linking tables can use
      // the full directory path even for an empty guest.
      const guest=next.mode==='browser' && !ctx.account && !ctx.linked &&
        !accountCookie(request) && !platformUser(request) && !new URL(request.url).search;
      const response=Response.json(await guardDraft(request,next,id,legacy),{headers:workspaceCookies(request,id)});
      return guest ? withEntryTime(response,started) : response;
    }
    if(body.action==='browser'){
      if(!legacy)return Response.json({error:'Original browser identity unavailable'},{status:404,headers:privateHeaders});
      const owner='anonymous:'+legacy;
      const bound=ctx.available?await ctx.db.prepare('SELECT account_id FROM workspace_accounts WHERE owner_user_id=?').bind(owner).first<{account_id:string}>():null;
      if(bound&&bound.account_id!==ctx.account?.id)return Response.json({error:'Sign in with the original connected account'},{status:401,headers:privateHeaders});
      if(!await ctx.db.prepare('SELECT id FROM research_spaces WHERE owner_user_id=? LIMIT 1').bind(owner).first())return Response.json({error:'Original browser workspace not found'},{status:404,headers:privateHeaders});
      return Response.json(await state(request,ctx,legacy,true),{headers:workspaceCookies(request,legacy,bound?.account_id,true)});
    }
    if (!ctx.account) return Response.json({error:'Sign in with ChatGPT first'},{status:401,headers:privateHeaders});
    if (!ctx.available) return Response.json({error:'Account connection unavailable'},{status:503,headers:privateHeaders});
    if (body.action === 'connect') {
      const user = getApiUser(request);
      if (!user || !current) return Response.json({error:'Current workspace unavailable'},{status:401,headers:privateHeaders});
      // No data transfer, overwrite or merge: a stable account points at the existing owner namespace.
      await ctx.db.prepare('INSERT INTO workspace_accounts(account_id,owner_user_id) VALUES(?,?) ON CONFLICT DO NOTHING').bind(ctx.account.id,user.userId).run();
      const row = await ctx.db.prepare('SELECT owner_user_id FROM workspace_accounts WHERE account_id=?').bind(ctx.account.id).first<{owner_user_id:string}>();
      if (row?.owner_user_id !== user.userId) return Response.json({error:'This account or workspace is already connected elsewhere'},{status:409,headers:privateHeaders});
      ctx.linked = row;
      return Response.json({...await state(request,ctx,current),mode:'account'},{headers:workspaceCookies(request,current,ctx.account.id)});
    }
    if (!ctx.linked) return Response.json({error:'No connected workspace found. Connect from the original browser first.'},{status:404,headers:privateHeaders});
    const id = ctx.linked.owner_user_id.slice('anonymous:'.length);
    return Response.json({...await state(request,ctx,id,true),mode:'account'},{headers:workspaceCookies(request,id,ctx.account.id)});
  } catch (error) { return workspaceUnavailable(body.action==="initialize"?"initialize":"account",error); }
}

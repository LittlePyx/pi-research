import {accountCookie,platformUser, type WorkspaceSession} from "./workspace-identity.ts";

// A per-page comparison for the welcome form. The value is never used to
// identify or authorize a user. Independently authenticate every request.
async function fingerprint(request:Request, owner:string, nonce=crypto.randomUUID().replaceAll("-","")) {
  const bytes=new TextEncoder().encode(JSON.stringify([nonce,owner,platformUser(request)?.id || ""]));
  const hash=await crypto.subtle.digest("SHA-256",bytes);
  return nonce+"."+Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,"0")).join("");
}

export async function guardDraft(request:Request,session:WorkspaceSession,id:string,legacy:string|null) {
  if (session.mode==="locked" || session.spaceCount!==0) return session;
  const scope=request.headers.get("x-pi-local-draft");
  if (scope!=="1" && scope!=="empty") return session;
  const url=new URL(request.url);
  if (url.pathname!=="/api/workspace-session" || request.headers.get("origin")!==url.origin ||
      request.headers.get("sec-fetch-site")!=="same-origin") return session;
  // A draft shown before access was checked must belong to precisely
  // the newly initialized empty guest, with no account or recovery path.
  if (scope==="1" && (url.search || accountCookie(request) || request.headers.has("authorization") || id!==legacy ||
      session.mode!=="browser" || session.signedIn || session.linked || session.differentWorkspace ||
      session.canReturnToBrowser || platformUser(request))) return session;
  return {...session,draftCheck:await fingerprint(request,"anonymous:"+id)};
}

export async function changedDraft(request:Request,owner:string|null) {
  const check=request.headers.get("x-pi-draft-check");
  if (check===null) return;
  if (owner && /^[a-f0-9]{32}\.[a-f0-9]{64}$/.test(check) &&
      check===await fingerprint(request,owner,check.slice(0,32))) return;
  return Response.json({error:"Workspace changed"},{status:412,headers:{"Cache-Control":"private, no-store"}});
}

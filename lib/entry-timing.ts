import {accountCookie, platformUser, workspaceSignedOut} from "./workspace-identity.ts";

// For an ordinary visit the browser can compare time in the app with its
// own request timing. No reporting request, identifier or work breakdown.
export function startEntryRead(request:Request,url:URL) {
  if(request.method!=="GET" || url.search || (url.pathname!=="/" && url.pathname!=="/api/spaces") ||
     request.headers.has("rsc") || request.headers.has("authorization") ||
     accountCookie(request) || platformUser(request) || workspaceSignedOut(request))return;
  return performance.now();
}

export function withEntryTime(response:Response,started:number|undefined) {
  if(started===undefined || response.status!==200)return response;
  const ms=Math.round((performance.now()-started)/10)*10;
  if(!Number.isSafeInteger(ms) || ms<0)return response;
  // Do not clone, read or buffer a stream, rewrite cookies, or change an
  // immutable response just to attach an optional diagnostic.
  try { response.headers.append("Server-Timing","pi;dur="+ms); } catch { /* immutable */ }
  return response;
}

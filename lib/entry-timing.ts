import {accountCookie, platformUser, workspaceSignedOut} from "./workspace-identity.ts";

// For an ordinary visit the browser can compare time in the app with its
// own request timing. No reporting request, identifier or work breakdown.
export function startEntryRead(request:Request,url:URL) {
  if(request.method!=="GET" || url.search || (url.pathname!=="/" && url.pathname!=="/api/spaces") ||
     request.headers.has("rsc") || request.headers.has("authorization") ||
     accountCookie(request) || platformUser(request) || workspaceSignedOut(request))return;
  return performance.now();
}

export function withEntryTime(response:Response,started:number|undefined,request?:Request) {
  if(started===undefined || response.status!==200)return response;
  const ms=Math.round((performance.now()-started)/10)*10;
  if(!Number.isSafeInteger(ms) || ms<0)return response;
  // Do not clone, read or buffer a stream, rewrite cookies, or change an
  // immutable response just to attach an optional diagnostic.
  try { response.headers.append("Server-Timing","pi;dur="+ms); } catch { /* immutable */ }
  // A same-origin hint for the two local-only fields. It does not
  // establish a guest identity or authorize any workspace operation.
  if (request && new URL(request.url).pathname==="/" && !request.headers.has("cookie") &&
      request.headers.get("sec-fetch-dest")==="document" && request.headers.get("sec-fetch-mode")==="navigate" &&
      !request.headers.has("purpose") && !request.headers.has("sec-purpose") && !response.headers.has("set-cookie")) {
    try {
      response.headers.set("Cache-Control","private, no-store");
      response.headers.append("Server-Timing","pi-new");
    } catch { /* No optional hint on immutable responses. */ }
  }
  return response;
}

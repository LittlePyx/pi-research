// A rollout can briefly serve HTML and its static requests from different
// builds. Retry only the identical, content-addressed script. Another miss
// keeps its real 404 and falls back to the page's normal boot recovery.
const entryFile = /^\/_next\/static\/chunks\/(?:index|rolldown-runtime|recovery|route-primitives|framework|workspace-shell)-[A-Za-z0-9_-]{8}\.js$/;

export function retryMissingEntry(request:Request,response:Response):Response {
  if(response.status!==404 || request.method!=="GET" || request.headers.has("range") || response.headers.has("set-cookie") ||
    request.headers.get("sec-fetch-site")!=="same-origin" ||
    request.headers.get("sec-fetch-mode")!=="cors" ||
    request.headers.get("sec-fetch-dest")!=="script")return response;
  const url=new URL(request.url);
  if(url.search || url.hash || !entryFile.test(url.pathname))return response;
  return new Response(null,{status:307,headers:{
    Location:url.pathname+"?pi-retry=1",
    "Cache-Control":"no-store"
  }});
}

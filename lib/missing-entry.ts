// A rollout can briefly serve HTML and its static requests from different
// builds. Only retry the same public script. Entries that import the
// deployment ID can change on every release, even a server-only update.
// Let those recover from two consecutive misses, then keep the real 404.
const entryFile = /^\/_next\/static\/chunks\/(index|rolldown-runtime|recovery|route-primitives|framework|workspace-shell)-[A-Za-z0-9_-]{8}\.js$/;

const releaseEntries = new Set(["index","recovery","workspace-shell"]);

export function retryMissingEntry(request:Request,response:Response):Response {
  if(response.status!==404 || request.method!=="GET" || request.headers.has("range") || response.headers.has("set-cookie") ||
    request.headers.get("sec-fetch-site")!=="same-origin" ||
    request.headers.get("sec-fetch-mode")!=="cors" ||
    request.headers.get("sec-fetch-dest")!=="script")return response;
  const url=new URL(request.url);
  const entry = entryFile.exec(url.pathname);
  if(!entry || url.hash)return response;
  if(url.search && (url.search!=="?pi-retry=1" || !releaseEntries.has(entry[1])))return response;
  return new Response(null,{status:307,headers:{
    Location:url.pathname+(url.search?"?pi-retry=2":"?pi-retry=1"),
    "Cache-Control":"no-store"
  }});
}

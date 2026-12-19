// A rollout can briefly serve HTML and its static requests from different
// builds. Retry only a known public startup script at its original path.
// A returning visitor also needs the first workspace modules. Give those
// a single retry before invoking full-page recovery. Keep the two-retry
// limit for the three initial bundles involved in older deployments.
const entryFile = /^\/_next\/static\/chunks\/(index|rolldown-runtime|recovery|route-primitives|framework|workspace-shell|workspace-text|today-figures|research-map|research-entry|research-app|publication-versions)-[A-Za-z0-9_-]{8}\.js$/;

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

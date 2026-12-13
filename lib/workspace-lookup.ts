// A library query or return location may include a private note, question or
// a deeply nested reader bookmark. The UI can keep its local cache key while
// sending those parameters in the body of a read-only request.
const fields={
  "/api/library/search":"spaceId q filter stage inbox sort tag offset collection purpose",
  "/api/research-memory":"spaceId q offset kind trackId",
  "/api/library-catalog":"spaceId q trackId view group offset origins paperId scope",
  "/api/workspace-continuation":"spaceId location",
} as const;
type Endpoint=keyof typeof fields;

export function workspaceLookup(input:RequestInfo|URL,init?:RequestInit):[RequestInfo|URL,RequestInit?] {
  if(typeof input!=="string"||init?.body!=null||(init?.method||"GET").toUpperCase()!=="GET")return [input,init];
  const split=input.indexOf("?");
  if(split<0)return [input,init];
  const path=input.slice(0,split);
  if(!Object.hasOwn(fields,path))return [input,init];
  const params=new URLSearchParams(input.slice(split+1));
  if(!params.get("q")&&!params.get("location"))return [input,init];
  const headers=new Headers(init?.headers);
  headers.set("Content-Type","application/json");
  return [path+"?lookup=1",{...init,method:"POST",headers,cache:"no-store",
    body:JSON.stringify({action:"lookup",fields:Object.fromEntries(params)})}];
}

/** Used only after the route's authentication check. Reading an earlier
 * client GET and a body lookup must use exactly the same ownership filter. */
export async function lookupParameters(request:Request) {
  const url=new URL(request.url);
  if(request.method==="GET")return url.searchParams;
  const key=url.pathname;
  if(request.method!=="POST"||url.search!=="?lookup=1"||!Object.hasOwn(fields,key)||
     !/^application\/json(?:\s*;|$)/i.test(request.headers.get("content-type")||""))return null;
  const body:unknown=await request.json().catch(()=>null);
  if(!body||typeof body!=="object"||!("action" in body)||body.action!=="lookup"||!("fields" in body)||
     !body.fields||typeof body.fields!=="object"||Array.isArray(body.fields))return null;
  const allowed=fields[key as Endpoint].split(" ");
  const params=new URLSearchParams();
  for(const [field,value] of Object.entries(body.fields)){
    if(!allowed.includes(field)||typeof value!=="string"||value.length>8192)return null;
    params.set(field,value);
  }
  return params.get("spaceId")?params:null;
}

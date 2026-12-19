import {ensureSchema,getApiUser,getDatabase} from "../../../../db/repository";
import {addLibraryPaper} from "../../../../lib/library-add";
import {LibraryLookupError} from "../../../../lib/library-record";
import {libraryReference,type LibraryLookupResult} from "../../../../lib/library-reference";

const reply=(value:LibraryLookupResult,status=200)=>Response.json(value,{
  status,headers:{"Cache-Control":"private, no-store"},
});
const failure=(code:string,status:number)=>reply({kind:"error",code},status);

// A pasted identifier fits even when the request arrives without a size.
const maxRequestBytes=4096;
async function readInput(request:Request) {
  const size=request.headers.get("Content-Length");
  if(size!==null && (!/^\d+$/.test(size)||Number(size)>maxRequestBytes))return null;
  const input=request.body?.getReader();
  if(!input)return null;
  try{
    const content=new Uint8Array(maxRequestBytes);
    let count=0;
    for(;;){
      const {value,done}=await input.read();
      if(done)break;
      if(count+value.byteLength>maxRequestBytes){
        void input.cancel().catch(()=>{});
        return null;
      }
      content.set(value,count);
      count+=value.byteLength;
    }
    const text=new TextDecoder("utf-8",{fatal:true}).decode(content.subarray(0,count));
    return JSON.parse(text) as Record<string,unknown>|null;
  }catch{return null;}
  finally{input.releaseLock();}
}

export async function POST(request:Request){
  const origin=request.headers.get("Origin");
  if(origin && origin!==new URL(request.url).origin)return failure("space",403);
  const user=getApiUser(request);
  if(!user)return failure("space",401);
  if(!/^application\/json(?:;|$)/i.test(request.headers.get("Content-Type")||""))return failure("invalid",400);
  const body=await readInput(request);
  if(!body || (body.action!=="preview" && body.action!=="save"))return failure("invalid",400);
  const {spaceId,reference,fingerprint}=body;
  const ref=libraryReference(reference);
  if(!ref || typeof spaceId!=="string" || !spaceId || spaceId.length>160)return failure("invalid",400);
  if(body.action==="save" && (typeof fingerprint!=="string" || !/^[0-9a-f]{64}$/.test(fingerprint)))
    return failure("invalid",400);
  try{
    const db=getDatabase();
    await ensureSchema(db);
    const result=await addLibraryPaper(db,{owner:user.userId,spaceId},ref,
      body.action==="save"?String(fingerprint):undefined);
    if(result.kind==="error")return reply(result,404);
    return reply(result,result.kind==="preview"&&result.changed?409:200);
  }catch(error){
    const code=error instanceof LibraryLookupError?error.message:"unavailable";
    if(code==="unavailable")console.warn("library_lookup_unavailable",{
      phase:body.action,kind:ref.kind,error:error instanceof Error?error.name:"unknown",
    });
    return failure(code,code==="not_found"?404:code==="unavailable"?503:422);
  }
}

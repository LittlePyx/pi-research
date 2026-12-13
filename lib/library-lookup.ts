import {fetchExternalSource} from "./external-source-throttle.ts";
import {registeredJournal} from "./discovery/registered-editions.ts";
import {libraryReference,type LibraryReference} from "./library-reference.ts";
import {crossrefRecord,preprintRecord,LibraryLookupError,type LibraryRecord} from "./library-record.ts";

// Public bibliographic data only. A worker may be cold between preview
// and save, so confirmation also checks the content of the returned record.
const cache=new Map<string,{record:LibraryRecord; expires:number}>();
type Provider=LibraryRecord["provider"];
type Read=(provider:Provider,url:string)=>Promise<unknown>;

export async function lookupRecord(ref:LibraryReference,read:Read):Promise<LibraryRecord> {
  if(ref.kind==="doi"){
    const payload=await read("Crossref","https://api.crossref.org/works/"+encodeURIComponent(ref.id));
    if(payload===null)throw new LibraryLookupError("not_found");
    const original=crossrefRecord(ref,payload);
    const peer=libraryReference(original.version.crossrefPeer);
    if(peer?.kind!=="doi")return original;
    // One bounded look-up, never follow URLs or a chain from the deposit.
    // An absent or unverified companion cannot supply this paper's metadata.
    try {
      const other=await read("Crossref","https://api.crossref.org/works/"+encodeURIComponent(peer.id));
      if(!other)return original;
      const record=crossrefRecord(peer,other);
      return (original.version.journalDoi
        ? registeredJournal(original,record) : registeredJournal(record,original)) || original;
    } catch(error) {
      if(error instanceof LibraryLookupError && error.message==="notice" && !original.version.journalDoi)throw error;
      return original;
    }
  }
  let missing=false;
  let metadata:LibraryRecord|undefined;
  try{
    const deposit=await read("DataCite","https://api.datacite.org/dois/"+encodeURIComponent("10.48550/arxiv."+ref.id));
    missing=deposit===null;
    if(!missing){
      metadata=preprintRecord(ref,"DataCite",deposit);
      if(!metadata.incompleteAbstract)return metadata;
    }
  }catch(error){
    if(error instanceof LibraryLookupError && !["unavailable","incomplete"].includes(error.message))throw error;
  }
  try{
    const xml=await read("arXiv","https://export.arxiv.org/api/query?id_list="+encodeURIComponent(ref.id));
    if(xml===null || (typeof xml==="string" && /^\s*(?:<\?xml\b[^?]*\?>\s*)?<feed\b/i.test(xml) && /<\/feed>\s*$/i.test(xml) && !/<entry\b/i.test(xml)))
      throw new LibraryLookupError(missing?"not_found":"unavailable");
    const original=preprintRecord(ref,"arXiv",xml);
    if(metadata?.doi && original.doi && metadata.doi!==original.doi)
      throw new LibraryLookupError("mismatch");
    return original;
  }catch(error){
    // An unavailable original permits a metadata-only preview. Mismatched IDs,
    // ambiguity or a withdrawal still block the import.
    if(metadata && (!(error instanceof LibraryLookupError) || ["unavailable","incomplete","not_found"].includes(error.message)))
      return metadata;
    throw error;
  }
}

async function readBody(response:Response) {
  const input=response.body?.getReader();
  if(!input)throw new LibraryLookupError("incomplete");
  const decoder=new TextDecoder();
  let body="",bytes=0;
  for(;;){
    const {value,done}=await input.read();
    if(done)return body+decoder.decode();
    bytes+=value.byteLength;
    if(bytes>2_000_000){
      await input.cancel().catch(()=>{});
      throw new LibraryLookupError("incomplete");
    }
    body+=decoder.decode(value,{stream:true});
  }
}

export async function lookupPublicRecord(db:D1Database,ref:LibraryReference){
  const cached=cache.get(ref.url);
  if(cached&&cached.expires>Date.now())return cached.record;
  const deadline=Date.now()+11500;
  const record=await lookupRecord(ref,async(provider,url)=>{
    const atom=provider==="arXiv";
    const remaining=deadline-Date.now();
    if(remaining<300)throw new LibraryLookupError("unavailable");
    const response=await fetchExternalSource(url,{
      headers:{Accept:atom?"application/atom+xml":"application/json","User-Agent":"PiResearch/1.0"},
      redirect:"manual",signal:AbortSignal.timeout(Math.min(provider==="DataCite"?5000:8500,remaining)),
    },{database:db,sourceKey:provider.toLowerCase()+"-version",maxRetries:1,maxInlineWaitMs:atom?3100:1200,successSpacingMs:atom?3000:500});
    if(!response.ok){
      await response.body?.cancel().catch(()=>{});
      if(response.status===404)return null;
      throw new LibraryLookupError("unavailable");
    }
    const text=await readBody(response);
    return atom?text:JSON.parse(text);
  });
  for(const [key,value] of cache)if(value.expires<=Date.now())cache.delete(key);
  if(cache.size>=48) cache.delete(cache.keys().next().value!);
  cache.set(ref.url,{record,expires:Date.now()+90_000});
  return record;
}

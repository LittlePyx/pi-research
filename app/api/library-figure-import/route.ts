import {paperFigureIdentity} from '../../../lib/paper-figure-lookup';
import {getApiUser,getDatabase,ensureSchema} from '../../../db/repository';
import {workspaceFigureKey} from '../../../lib/paper-thumbnail';

const maximumOriginal=1_350_000;
const maximumPreview=64_000;

async function readItem(request:Request){
  const reader=request.body?.getReader();
  if(!reader)return;
  const limit=2_000_000,decoder=new TextDecoder();
  let body='',size=0;
  try{
    for(;;){
      const {done,value}=await reader.read();
      if(done)break;
      size+=value.byteLength;
      if(size>limit){await reader.cancel();return}
      body+=decoder.decode(value,{stream:true});
    }
    return JSON.parse(body+decoder.decode());
  }catch{return}finally{reader.releaseLock()}
}

function webp(encoded:unknown,maximum:number,maxDimension:number){
  if(typeof encoded!=='string'||encoded.length>4*Math.ceil(maximum/3))return;
  let raw:string;
  try{raw=atob(encoded)}catch{return}
  if(raw.length<30||raw.length>maximum||raw.slice(0,4)!=='RIFF'||raw.slice(8,12)!=='WEBP')return;
  const bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));
  const data=new DataView(bytes.buffer),kind=raw.slice(12,16);
  if(data.getUint32(4,true)!==bytes.length-8)return;
  let w=0,h=0;
  if(kind==='VP8L'&&bytes[20]===47){
    const bits=data.getUint32(21,true);
    w=(bits&16383)+1;h=((bits>>>14)&16383)+1;
  }else if(kind==='VP8 '&&bytes[23]===157&&bytes[24]===1&&bytes[25]===42){
    w=data.getUint16(26,true)&16383;h=data.getUint16(28,true)&16383;
  }else if(kind==='VP8X'&&!(bytes[20]&2)){
    w=1+bytes[24]+256*bytes[25]+65536*bytes[26];h=1+bytes[27]+256*bytes[28]+65536*bytes[29];
  }
  if(w&&h&&Math.max(w,h)<=maxDimension)return {bytes,w,h};
}
const text=(v:unknown,max:number):v is string=>typeof v==='string'&&v.length>0&&v.length<=max;
const hash=async(bytes:Uint8Array<ArrayBuffer>)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');

export async function POST(request:Request){
  const user=getApiUser(request);
  if(!user)return new Response(null,{status:401});
  if(request.headers.get('origin')!==new URL(request.url).origin)return new Response(null,{status:403});
  if(request.headers.get('content-type')?.split(';')[0]!=='application/json')return new Response(null,{status:415});
  const args=new URL(request.url).searchParams,space=args.get('spaceId'),id=args.get('paperId');
  if(!space||!id)return new Response(null,{status:400});
  const db=getDatabase();await ensureSchema(db);
  const paper=await db.prepare('SELECT p.title,p.doi,p.url,p.canonical_id AS canonicalId FROM monitored_papers p JOIN research_spaces s ON s.id=p.space_id WHERE p.id=? AND p.space_id=? AND s.owner_user_id=?')
    .bind(id,space,user.userId).first<{title:string;doi:string|null;url:string;canonicalId:string}>();
  if(!paper)return new Response(null,{status:404});
  const item=await readItem(request);
  if(!item||item.title!==paper.title||(paperFigureIdentity(paper).doi||'').toLowerCase()!==(item.doi||'').toString().toLowerCase()||
    !text(item.sourceUrl,1600)||!URL.canParse(item.sourceUrl)||new URL(item.sourceUrl).protocol!=='https:'||
    new URL(item.sourceUrl).username||new URL(item.sourceUrl).password||
    !text(item.label,20)||!text(item.caption,1200)||!text(item.credit,1200)||
    !['preprint','accepted','published'].includes(item.version))return new Response(null,{status:422});
  const preview=webp(item.thumbnail,maximumPreview,420),original=webp(item.original,maximumOriginal,5000);
  if(!preview||!original||preview.w>original.w+1||preview.h>original.h+1)return new Response(null,{status:415});
  const [fullHash,thumbHash]=await Promise.all([hash(original.bytes),hash(preview.bytes)]);
  if(item.sha256!==fullHash||item.thumbnailSha256!==thumbHash)return new Response(null,{status:422});
  const meta=JSON.stringify({sourceUrl:item.sourceUrl,label:item.label,caption:item.caption,credit:item.credit,version:item.version,
    ...(item.method==='pdf_crop'?{method:'pdf_crop'}:{}),...(['by/4.0','cc0/1.0'].includes(item.license)?{license:item.license}:{}),
    sha256:fullHash,thumbnailSha256:thumbHash});
  // This pair belongs only to the owner of this space. Preserve a previously imported different figure.
  const key=workspaceFigureKey(space,id,true),thumb=workspaceFigureKey(space,id);
  const insert=(k:string,bytes:Uint8Array)=>db.prepare(`INSERT INTO paper_thumbnails(paper_key,state,image,metadata_json)
    SELECT ?,'ready',?,? WHERE NOT EXISTS (SELECT 1 FROM paper_thumbnails WHERE paper_key IN (?,?) AND length(image)>0 AND COALESCE(json_extract(metadata_json,'$.sha256'),'')<>?)
    ON CONFLICT(paper_key) DO UPDATE SET state='ready',image=excluded.image,metadata_json=excluded.metadata_json WHERE COALESCE(length(image),0)=0`)
    .bind(k,bytes,meta,key,thumb,fullHash);
  await db.batch([insert(key,original.bytes),insert(thumb,preview.bytes)]);
  const pair=await db.prepare("SELECT COUNT(*) AS n FROM paper_thumbnails WHERE paper_key IN (?,?) AND length(image)>0 AND json_extract(metadata_json,'$.sha256')=? AND json_extract(metadata_json,'$.thumbnailSha256')=?")
    .bind(key,thumb,fullHash,thumbHash).first<{n:number}>();
  return new Response(null,{status:pair?.n===2?204:409});
}


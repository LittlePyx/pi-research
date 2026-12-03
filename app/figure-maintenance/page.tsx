'use client';
import {useEffect,useState} from 'react';
import {localFigureThumbnailUrl,type PaperFigureResult} from '../../lib/paper-figure';

type Entry={paperId:string;title:string;doi:string|null;outcome:string;sourceUrl:string};
type Check={paperId:string;state:string;detail?:string;original?:string;thumbnail?:string;sourceUrl?:string;label?:string};
type Item={paperId:string;title:string;doi:string|null;sha256:string;thumbnailSha256:string};
const sha=async(bytes:ArrayBuffer)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
const message=(e:unknown)=>e instanceof Error?e.message:String(e);
const fileUrl=(path:string,space:string,id:string)=>path+'?'+new URLSearchParams({spaceId:space,paperId:id});

async function checkedFetch(url:string,init:RequestInit={}) {
 const res=await fetch(url,{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(45000),...init});
 if(!res.ok)throw new Error('HTTP '+res.status+' '+new URL(url,location.origin).pathname);
 return res;
}
async function readImage(url:string){
 const local=new URL(url,location.origin);
 if(local.origin!==location.origin)throw new Error('来源仍是外链');
 const response=await checkedFetch(local.href);
 const blob=await response.blob();
 if(!blob.type.startsWith('image/'))throw new Error('响应不是图片');
 const bitmap=await createImageBitmap(blob);
 try{if(!bitmap.width||!bitmap.height)throw new Error('图片无法解码');return sha(await blob.arrayBuffer())}
 finally{bitmap.close()}
}
async function verify(space:string,paper:Entry):Promise<Check>{
 const endpoint=fileUrl('/api/paper-figure',space,paper.paperId);
 const result:PaperFigureResult=await (await checkedFetch(endpoint+'&saved=1')).json();
 const figure=result.figure;
 if(!figure)return {paperId:paper.paperId,state:'没有已存图片',detail:paper.outcome};
 const full=figure.originalUrl||figure.url,preview=localFigureThumbnailUrl(full)||figure.url;
 const [original,thumbnail]=await Promise.all([readImage(full),readImage(preview)]);
 return {paperId:paper.paperId,state:'已回读',original,thumbnail,sourceUrl:figure.sourceUrl,label:figure.label};
}
async function scan(space:string,paper:Entry):Promise<Check>{
 if(['bundled_image','saved_image','saved_pdf_crop','saved_workspace_figure'].includes(paper.outcome))return verify(space,paper);
 const endpoint=fileUrl('/api/paper-figure',space,paper.paperId);
 const result:PaperFigureResult=await (await checkedFetch(endpoint+'&gallery=1')).json();
 if(result.figure){
  if(!result.figure.url.startsWith('/'))await fetch(fileUrl('/api/library-thumbnail',space,paper.paperId)+'&variant=cached-source',{cache:'no-store',redirect:'manual',signal:AbortSignal.timeout(30000)});
  try{const checked=await verify(space,paper);if(checked.original)return checked}catch{/* try the verified PDF next */}
 }
 const pdfs=[...(result.pdf?[result.pdf]:[]),...(result.alternatePdfs||[])];
 let detail='';
 for(const pdf of pdfs){
  const {cropPaperPdf,persistPaperPdfCrop}=await import('../../lib/paper-pdf-crop');
  const url=endpoint+'&gallery=1&pdf=1&pdfSource='+encodeURIComponent(pdf.url);
  try{
   const signal=AbortSignal.timeout(45000),fig=await cropPaperPdf(url,pdf,signal);
   if(!fig){detail='未能从 PDF 定位完整编号图';continue}
   if(await persistPaperPdfCrop(url,pdf,fig,signal))return verify(space,paper);
   detail='裁图写入失败';
  }catch(error){detail=message(error)}
 }
 return {paperId:paper.paperId,state:detail||(result.figure?'原图仍在来源站':result.linkedFigures?.length?'已定位原文图号':result.status==='no_figure'?'所查版本无配图':result.retryAfterMs?'来源暂时不可用':'未匹配到可用图源'),sourceUrl:pdfs[0]?.url||result.linkedFigures?.[0]?.sourceUrl||result.sourceUrl||paper.sourceUrl};
}
function download(space:string,mode:string,results:Check[]){
 const link=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify({space,mode,at:new Date().toISOString(),results})],{type:'application/json'}));
 link.href=url;link.download='PiResearch-'+mode+'-'+space+'.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),5000);
}
async function importPack(space:string,fragment:string,rows:Entry[],update:(n:number,total:number)=>void){
 const [digest,encoded]=fragment.replace(/^#pack=/,'').split('.');
 if(!/^[a-f0-9]{64}$/.test(digest)||!/^[-_a-zA-Z0-9]{43}$/.test(encoded))throw new Error('导入链接不完整');
 const data=await (await checkedFetch('/figure-packs/'+digest+'.bin')).arrayBuffer();
 if(await sha(data)!==digest)throw new Error('图包摘要不匹配');
 const key=await crypto.subtle.importKey('raw',Uint8Array.from(atob(encoded.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0)),'AES-GCM',false,['decrypt']);
 const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:data.slice(0,12),additionalData:new TextEncoder().encode('pi-figure-import:v1:'+space)},key,data.slice(12));
 const pack=await new Response(new Blob([plain]).stream().pipeThrough(new DecompressionStream('gzip'))).json() as {space:string;items:Item[]};
 if(pack.space!==space)throw new Error('图包空间不匹配');
 const library=new Map(rows.map(row=>[row.paperId,row]));
 return pool(pack.items,async item=>{
  const row=library.get(item.paperId);
  if(!row||row.title!==item.title)throw new Error('论文条目不匹配');
  const url=fileUrl('/api/library-figure-import',space,item.paperId);
  await checkedFetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(item)});
  const check=await verify(space,row);
  if(check.original!==item.sha256||check.thumbnail!==item.thumbnailSha256)throw new Error('保存后回读摘要不匹配');
  return check;
 },update);
}
async function pool<T extends {paperId:string}>(rows:T[],task:(item:T)=>Promise<Check>,update:(n:number,total:number)=>void,checkpoint?:(r:Check[])=>void){
 const results:Check[]=[];let cursor=0;
 async function worker(){
  while(cursor<rows.length){
   const row=rows[cursor++];
   try{results.push(await task(row))}catch(e){results.push({paperId:row.paperId,state:'处理失败',detail:message(e)})}
   update(results.length,rows.length);if(checkpoint&&results.length%10===0)checkpoint(results);
  }
 }
 await Promise.all([worker(),worker()]);checkpoint?.(results);return results;
}
let active:Promise<void>|undefined;
export default function FigureMaintenance(){
 const [status,setStatus]=useState('正在读取空间'),[report,setReport]=useState<(()=>void)|null>(null);
 useEffect(()=>{
  const params=new URLSearchParams(location.search),space=params.get('space')||'',mode=params.get('run')||'verify',fragment=location.hash;
  if(!space)return;
  if(active)return;
  if(fragment)history.replaceState(null,'',location.pathname+location.search);
  active=(async()=>{
   const inventory=await (await checkedFetch('/api/library?'+new URLSearchParams({spaceId:space,format:'figure-audit',scope:'all'}))).json() as {space:{id:string};papers:Entry[]};
   if(inventory.space?.id!==space||!Array.isArray(inventory.papers))throw new Error('无法读取指定研究空间');
   const rows=inventory.papers as Entry[],key='pi-figure-scan-v1:'+space;
   const update=(n:number,total:number)=>setStatus('已处理 '+n+' / '+total+' 篇');
   let results:Check[];
   if(mode==='import')results=await importPack(space,fragment,rows,update);
   else if(mode==='scan'){
    const previous:Check[]=JSON.parse(localStorage.getItem(key)||'[]');
    const completed=new Set(previous.filter(r=>r.state!=='处理失败').map(r=>r.paperId));
    const kept=previous.filter(r=>completed.has(r.paperId));
    results=[...kept,...await pool(rows.filter(r=>!completed.has(r.paperId)),r=>scan(space,r),update,r=>localStorage.setItem(key,JSON.stringify([...kept,...r])))];
   }else if(mode==='progress')results=JSON.parse(localStorage.getItem(key)||'[]');
   else results=await pool(rows.filter(r=>['saved_workspace_figure','saved_image','saved_pdf_crop','bundled_image'].includes(r.outcome)),r=>verify(space,r),update);
   const save=()=>download(space,mode,results);
   setReport(()=>save);setStatus('处理完成 · '+results.length+' 篇，'+results.filter(r=>r.original).length+' 篇已回读');
   save();
  })().catch(e=>setStatus(message(e)));
 },[]);
 return <main style={{maxWidth:720,margin:'12vh auto',padding:24}}><h1>论文配图检查</h1><p role="status">{status}</p>{report&&<button onClick={report}>下载逐篇结果</button>}</main>;
}


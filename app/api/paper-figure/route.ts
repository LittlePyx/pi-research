import {ensureSchema,getApiUser,getDatabase} from '../../../db/repository';
import {fetchExternalSource} from '../../../lib/external-source-throttle';
import {figureArxivId,selectPaperFigures} from '../../../lib/paper-figure';
import {lookupFigures,paperFigureIdentity,unavailableFigure} from '../../../lib/paper-figure-lookup';
import {libraryThumbnailUrl,paperThumbnailKey,readPaperThumbnailMetadata} from '../../../lib/paper-thumbnail';

async function serveFigurePdf(db:D1Database,url:string) {
 const source=new URL(url);
 const aps=source.hostname==='harvest.aps.org'&&/^\/v2\/journals\/articles\/10\.1103\/[\w.-]+$/i.test(source.pathname);
 const preprint=source.hostname==='arxiv.org'&&source.pathname.startsWith('/pdf/')&&Boolean(figureArxivId(url,null));
 const archive=source.hostname==='pmc.ncbi.nlm.nih.gov'&&/^\/articles\/PMC\d+\/pdf\/[\w.-]+\.pdf$/.test(source.pathname);
 if(source.protocol!=='https:'||source.port||source.username||source.password||source.search||source.hash||!(aps||preprint||archive))
  return Response.json({error:'PDF source unavailable'},{status:404});
 const response=await fetchExternalSource(url,{redirect:'manual',headers:{Accept:'application/pdf'},signal:AbortSignal.timeout(9000)},
  {database:db,sourceKey:aps?'aps-figure-pdf':preprint?'arxiv-figure-pdf':'pmc-figure-pdf',maxRetries:0,maxInlineWaitMs:500});
 const limit=12_000_000;
 if(!response.ok||!response.headers.get('content-type')?.startsWith('application/pdf')||!response.body||Number(response.headers.get('content-length'))>limit)
  return Response.json({error:'PDF source unavailable'},{status:502});
 const reader=response.body.getReader(),chunks:Uint8Array[]=[];
 let size=0;
 try {
  while(true){
   const {done,value}=await reader.read();
   if(done)break;
   size+=value.length;
   if(size>limit){await reader.cancel();return Response.json({error:'PDF exceeds limits'},{status:413})}
   chunks.push(value);
  }
 }finally{reader.releaseLock()}
 const data=new Uint8Array(size);
 let offset=0;
 for(const chunk of chunks){data.set(chunk,offset);offset+=chunk.length}
 if(new TextDecoder().decode(data.subarray(0,5))!=='%PDF-')return Response.json({error:'PDF source unavailable'},{status:502});
 return new Response(data,{headers:{'Content-Type':'application/pdf','Content-Disposition':'attachment','X-Content-Type-Options':'nosniff','Cache-Control':'private, no-store'}});
}

export async function GET(request:Request) {
 const user=getApiUser(request);if(!user)return Response.json({error:'Authentication required'},{status:401});
 const params=new URL(request.url).searchParams,spaceId=params.get('spaceId'),paperId=params.get('paperId');
 if(!spaceId||!paperId)return Response.json({error:'Missing paper identity'},{status:400});
 const db=getDatabase();await ensureSchema(db);
 const paper=await db.prepare('SELECT p.url,p.doi,p.title,p.authors,p.canonical_id FROM monitored_papers p JOIN research_spaces s ON s.id=p.space_id WHERE p.id=? AND p.space_id=? AND s.owner_user_id=?').bind(paperId,spaceId,user.userId).first<{url:string;doi:string|null;title:string;authors:string;canonical_id:string}>();
 if(!paper)return Response.json({error:'Paper not found'},{status:404});
 const identity={...paper,id:paperId,canonicalId:paper.canonical_id};
 const {doi,knownPreprint,editorial}=paperFigureIdentity(identity);
 const gallery=params.has('gallery'),open=params.get('tier')==='open',pdfRequest=params.get('pdf')==='1';
 if(params.has('thumbnail')&&!gallery&&!open&&!pdfRequest&&!params.has('retry')&&!editorial?.figure){
  const stored=await readPaperThumbnailMetadata(db,spaceId,[identity]).catch(()=>null);
  const figure=stored?.get(paperThumbnailKey(spaceId,identity));
  if(figure)return Response.json({status:'available',figure:{...figure,caption:figure.caption||'',url:libraryThumbnailUrl(spaceId,paperId)}},
   {headers:{'Cache-Control':'private, max-age=300'}});
 }
 const editorialCrop=editorial?.figure?.method==='pdf_crop'&&!editorial.moreFigures?.length;
 if(!pdfRequest&&!open&&editorial?.figure&&!editorialCrop&&(!gallery||editorial.moreFigures?.length))
  return Response.json(editorial,{headers:{'Cache-Control':'private, max-age=300'}});
 let result=knownPreprint||doi?await lookupFigures(db,doi,knownPreprint,paper.title,paper.authors,paper.url,gallery,params.get('retry')==='1',open):unavailableFigure;
 if(pdfRequest){
  if(!result.pdf)return Response.json({error:'No verified reusable PDF'},{status:404});
  try{return await serveFigurePdf(db,result.pdf.url)}catch{return Response.json({error:'PDF source unavailable'},{status:502})}
 }
 if(!result.figure&&!result.pdf&&editorial&&(editorialCrop||editorial.status==='source_only'))result={...editorial,retryAfterMs:result.retryAfterMs};
 if(editorial?.figure&&!editorialCrop){
  if(!result.figure)return Response.json(editorial,{headers:{'Cache-Control':'private, no-cache'}});
  const links=[...editorial.linkedFigures||[],...result.linkedFigures||[]];
  result={...selectPaperFigures([editorial.figure,result.figure,...(result.moreFigures||[])],true),
   linkedFigures:links.filter((link,index)=>links.findIndex(item=>item.label===link.label)===index)};
 }
 return Response.json({...result,...(editorial?.sourceUrl?{sourceUrl:editorial.sourceUrl}:{})},
  {headers:{'Cache-Control':result.retryAfterMs||!(result.figure||result.pdf||result.status==='no_figure')?'private, no-cache':'private, max-age=300'}});
}

import {extractOpenReviewPdf,extractBioRxivPdf} from "../../../lib/open-preprint-extractors";
import {publisherPdfHost} from '../../../lib/registered-publication-pdf';
import {archivePdfHost} from '../../../lib/alternate-figure-sources';
import {ensureSchema,getApiUser,getDatabase} from '../../../db/repository';
import {ExternalSourceCooldownError,fetchExternalSource,retryAfterMilliseconds} from '../../../lib/external-source-throttle';
import {MAX_FIGURE_PDF_PAGES,figurePdfRevision,pdfFigureLabel,hasThirdPartyFigureCredit,figureArxivId,selectPaperFigures} from '../../../lib/paper-figure';
import {guideOriginals} from '../../../lib/route-guide-figures';
import {lookupFigures,paperFigureIdentity,readCachedPaperFigureCatalog} from '../../../lib/paper-figure-lookup';
import {PDF_CROP_BYTES,PDF_THUMBNAIL_BYTES,pdfCropKey,readPaperThumbnailMetadata,savedPaperCover} from '../../../lib/paper-thumbnail';

function ownedPaper(db:D1Database,spaceId:string,paperId:string,userId:string) {
 return db.prepare('SELECT p.id,p.url,p.doi,p.title,p.authors,p.canonical_id AS canonicalId FROM monitored_papers p JOIN research_spaces s ON s.id=p.space_id WHERE p.id=? AND p.space_id=? AND s.owner_user_id=?')
  .bind(paperId,spaceId,userId).first<{id:string;url:string;doi:string|null;title:string;authors:string;canonicalId:string}>();
}

function pdfError(status:number,code:string,retrySeconds?:number) {
 const headers:Record<string,string>={'Cache-Control':'private, no-store'};
 if(retrySeconds)headers['Retry-After']=String(Math.ceil(retrySeconds));
 return Response.json({error:status===413?'PDF exceeds limits':'PDF source unavailable',code},{status,headers});
}

async function serveFigurePdf(db:D1Database,url:string) {
 const source=new URL(url);
 const optica=/^https:\/\/opg\.optica\.org\/viewmedia\.cfm\?URI=[a-z][a-z0-9]*-\d+-\d+-[a-z0-9]+&seq=0$/.test(url);
 const cloud=/^https:\/\/pmc-oa-opendata\.s3\.amazonaws\.com\/(PMC\d+\.[1-9]\d*)\/\1\.pdf$/.test(url);
 const publisher=publisherPdfHost(url)||archivePdfHost(url);
 const aps=source.hostname==='harvest.aps.org'&&/^\/v2\/journals\/articles\/10\.1103\/[\w.-]+$/i.test(source.pathname);
 const extraPreprint=(extractOpenReviewPdf(url)??extractBioRxivPdf(null,url))?.pdf?.url===url;
 const preprint=source.hostname==='arxiv.org'&&source.pathname.startsWith('/pdf/')&&Boolean(figureArxivId(url,null));
 const archive=source.hostname==='pmc.ncbi.nlm.nih.gov'&&/^\/articles\/PMC\d+\/pdf\/[\w.-]+\.pdf$/.test(source.pathname);
 if(source.protocol!=='https:'||source.port||source.username||source.password||(source.search&&!optica&&!publisher&&!extraPreprint)||source.hash||!(optica||aps||preprint||extraPreprint||archive||cloud||publisher))
  return pdfError(404,'unverified_source');
 // arxiv.org also occurs in the archive host list. A publisher's busy lease
 // must never prevent a separately verified copy on a different host.
 const sourceKey=source.hostname==='arxiv.org'?'arxiv-figure-pdf':cloud?'pmc-figure-archive-pdf':
  optica?'optica-figure-pdf':aps?'aps-figure-pdf':archive?'pmc-figure-pdf':'figure-pdf-'+source.hostname.replaceAll('.','-');
 const response=await fetchExternalSource(url,{redirect:'manual',headers:{Accept:'application/pdf'},signal:AbortSignal.timeout(9000)},
  {database:db,sourceKey,maxRetries:0,maxInlineWaitMs:500,requestLeaseMs:12000});
 const limit=12_000_000;
 const type=response.headers.get('content-type')?.toLowerCase().split(';')[0].trim();
 const oversized=Number(response.headers.get('content-length'))>limit;
 if(!response.ok||!(type==='application/pdf'||(cloud||publisher)&&type?.endsWith('/octet-stream'))||!response.body||oversized){
  await response.body?.cancel().catch(()=>{});
  if(response.status>=500||[408,425,429].includes(response.status)){
   const wait=response.headers.has('Retry-After')?retryAfterMilliseconds(response,0,Date.now())/1000:2;
   return pdfError(502,'download_failed',wait);
  }
  if(!response.ok)return pdfError(404,'no_download');
  return oversized?pdfError(413,'oversized'):pdfError(422,'not_pdf');
 }
 const reader=response.body.getReader(),chunks:Uint8Array[]=[];
 let size=0;
 try {
  while(true){
   const {done,value}=await reader.read();
   if(done)break;
   size+=value.length;
   if(size>limit){await reader.cancel();return pdfError(413,'oversized')}
   chunks.push(value);
  }
 }finally{reader.releaseLock()}
 const data=new Uint8Array(size);
 let offset=0;
 for(const chunk of chunks){data.set(chunk,offset);offset+=chunk.length}
 if(new TextDecoder().decode(data.subarray(0,5))!=='%PDF-')return pdfError(422,'not_pdf');
 return new Response(data,{headers:{'Content-Type':'application/pdf','Content-Disposition':'attachment','X-Content-Type-Options':'nosniff','Cache-Control':'private, no-store'}});
}

export async function GET(request:Request) {
 const user=getApiUser(request);if(!user)return Response.json({error:'Authentication required'},{status:401});
 const params=new URL(request.url).searchParams,spaceId=params.get('spaceId'),paperId=params.get('paperId');
 if(!spaceId||!paperId)return Response.json({error:'Missing paper identity'},{status:400});
 const db=getDatabase();await ensureSchema(db);
 const paper=await ownedPaper(db,spaceId,paperId,user.userId);
 if(!paper)return Response.json({error:'Paper not found'},{status:404});
 const {doi,knownPreprint,editorial}=paperFigureIdentity(paper);
 const gallery=params.has('gallery'),open=params.get('tier')==='open',pdfRequest=params.get('pdf')==='1';
 if(params.get('saved')==='1'){
  const [stored,cached]=await Promise.all([
   readPaperThumbnailMetadata(db,spaceId,[paper]).catch(()=>null),
   readCachedPaperFigureCatalog(db,paper).catch(()=>[]),
  ]);
  const cover=stored&&savedPaperCover(stored,spaceId,paper);
  const known=[...guideOriginals(editorial),...cached.flatMap(guideOriginals)];
  const matching=cover&&known.find(item=>item.sourceUrl===cover.sourceUrl&&item.label===cover.label&&item.version===cover.version);
  const saved=cover&&{...matching,...cover,caption:cover.caption||matching?.caption||'',captionEn:cover.captionEn||matching?.captionEn,
   originalUrl:cover.originalUrl||matching?.originalUrl||matching?.url};
  const candidates=saved?[saved,...known]:known;
  const [figure,...moreFigures]=candidates.filter((item,index)=>candidates.findIndex(other=>
   other.sourceUrl===item.sourceUrl&&other.label===item.label&&other.version===item.version)===index);
  const linkedFigures=[...(editorial?.linkedFigures||[]),...cached.flatMap(result=>result.linkedFigures||[])];
  return Response.json({status:figure?'available':linkedFigures.length?'source_only':'unavailable',figure:figure||null,moreFigures,linkedFigures},
   {headers:{'Cache-Control':figure||linkedFigures.length?'private, max-age=300':'private, no-cache'}});
 }
 if(!open&&!pdfRequest&&!params.has('retry')&&!editorial?.figure?.url.startsWith('/brief-demo/')){
  const stored=await readPaperThumbnailMetadata(db,spaceId,[paper]).catch(()=>null);
  const figure=stored&&savedPaperCover(stored,spaceId,paper,gallery||!params.has('thumbnail'));
  if(figure){
   const cached=gallery?await readCachedPaperFigureCatalog(db,paper).catch(()=>[]):[];
   const moreFigures=[...guideOriginals(editorial),...cached.flatMap(guideOriginals)].filter(item=>item.sourceUrl!==figure.sourceUrl||item.label!==figure.label);
   const links=cached.flatMap(result=>result.linkedFigures||[]);
   return Response.json({...selectPaperFigures([figure,...moreFigures],true),linkedFigures:[...editorial?.linkedFigures||[],...links]},
    {headers:{'Cache-Control':'private, max-age=300'}});
  }
 }
 if(!pdfRequest&&editorial?.status==='no_figure')return Response.json(editorial,{headers:{'Cache-Control':'private, max-age=300'}});
 const editorialCrop=editorial?.figure?.method==='pdf_crop'&&!editorial.moreFigures?.length;
 if(!pdfRequest&&!open&&editorial?.figure&&!editorialCrop&&(!gallery||editorial.moreFigures?.length))
  return Response.json(editorial,{headers:{'Cache-Control':'private, max-age=300'}});
 let result=await lookupFigures(db,doi,knownPreprint,paper.title,paper.authors,paper.url,gallery,params.get('retry')==='1',open);
 if(pdfRequest){
  const requested=params.get('pdfSource');
  const pdf=requested?[result.pdf,...result.alternatePdfs||[]].find(item=>item?.url===requested):result.pdf;
  if(!pdf||params.has('pdfRevision')&&params.get('pdfRevision')!==await figurePdfRevision(pdf)){
   // Never serve a different edition under the requested label. Offer
   // the current verified catalogue entry for a separate, explicit GET.
   const replacement=pdf||result.pdf;
   if(requested&&replacement)return Response.json({code:'source_changed',pdf:replacement},
    {status:404,headers:{'Cache-Control':'private, no-store'}});
   return pdfError(404,'unverified_source');
  }
  try{return await serveFigurePdf(db,pdf.url)}catch(error){
   if(error instanceof ExternalSourceCooldownError)return pdfError(429,'source_busy',error.retryAfterSeconds);
   return pdfError(502,'download_failed',2);
  }
 }
 if(!result.figure&&editorialCrop&&editorial)result={...result,...editorial};
 else if(!result.figure&&!result.pdf&&editorial?.status==='source_only')result={...editorial,retryAfterMs:result.retryAfterMs};
 if(result.figure&&editorial?.status==='source_only'&&editorial.linkedFigures?.length){
  const links=[...editorial.linkedFigures,...result.linkedFigures||[]];
  result={...result,linkedFigures:links.filter((link,index)=>links.findIndex(item=>item.label===link.label&&item.sourceUrl===link.sourceUrl)===index)};
 }
 if(editorial?.figure&&!editorialCrop){
  if(!result.figure)return Response.json(editorial,{headers:{'Cache-Control':'private, no-cache'}});
  const links=[...editorial.linkedFigures||[],...result.linkedFigures||[]];
  result={...selectPaperFigures([editorial.figure,result.figure,...(result.moreFigures||[])],true),
   linkedFigures:links.filter((link,index)=>links.findIndex(item=>item.label===link.label)===index)};
 }
 return Response.json({...result,...(editorial?.sourceUrl?{sourceUrl:editorial.sourceUrl}:{})},
  {headers:{'Cache-Control':result.retryAfterMs||!(result.figure||result.pdf||result.status==='no_figure')?'private, no-cache':'private, max-age=300'}});
}

export async function POST(request:Request) {
 const user=getApiUser(request);
 if(!user)return new Response(null,{status:401});
 const url=new URL(request.url), params=url.searchParams, origin=request.headers.get('origin');
 if(origin&&origin!==url.origin)return new Response(null,{status:403});
 const spaceId=params.get('spaceId'),paperId=params.get('paperId'),label=params.get('label')||'';
 const page=Number(params.get('page')),thumbLength=Number(params.get('thumbBytes'));
 if(!spaceId||!paperId||!pdfFigureLabel.test(label)||!Number.isInteger(page)||page<1||page>MAX_FIGURE_PDF_PAGES||
  !Number.isInteger(thumbLength)||thumbLength<13||thumbLength>PDF_THUMBNAIL_BYTES)
  return new Response(null,{status:400});
 const db=getDatabase();await ensureSchema(db);
 const paper=await ownedPaper(db,spaceId,paperId,user.userId);
 if(!paper)return new Response(null,{status:404});
 const originalKey=pdfCropKey(spaceId,paper,true), thumbKey=pdfCropKey(spaceId,paper);
 const saved=await db.prepare("SELECT COUNT(*) AS count FROM paper_thumbnails WHERE paper_key IN (?,?) AND state='ready' AND length(image)>0")
  .bind(originalKey,thumbKey).first<{count:number}>();
 if(saved?.count===2)
  return new Response(null,{status:204});
 const reader=request.body?.getReader();
 if(!reader||request.headers.get('content-type')!=='application/octet-stream')return new Response(null,{status:415});
 const bytes=new Uint8Array(thumbLength+PDF_CROP_BYTES);
 let length=0;
 try{
  while(true){
   const {value,done}=await reader.read();
   if(done)break;
   if(length+value.length>bytes.length){await reader.cancel();return new Response(null,{status:413})}
   bytes.set(value,length);
   length+=value.length;
  }
 }finally{reader.releaseLock()}
 const thumb=bytes.slice(0,thumbLength),original=bytes.slice(thumbLength,length);
 const ascii=new TextDecoder();
 if(ascii.decode(thumb.subarray(0,4))!=='RIFF'||ascii.decode(thumb.subarray(8,12))!=='WEBP'||
  original.length<33||!original.subarray(0,8).every((value,index)=>value===[137,80,78,71,13,10,26,10][index])||
  ascii.decode(original.subarray(12,16))!=='IHDR')return new Response(null,{status:415});
 const header=new DataView(original.buffer);
 const width=header.getUint32(16),height=header.getUint32(20);
 if(!width||!height||width>1800||height>2300)return new Response(null,{status:415});
 const {doi,knownPreprint}=paperFigureIdentity(paper);
 const result=await lookupFigures(db,doi,knownPreprint,paper.title,paper.authors,paper.url,params.has('gallery'),false,params.get('tier')==='open');
 const pdf=[result.pdf,...result.alternatePdfs||[]].find(item=>item?.url===params.get('pdfSource'));
 if(!pdf||params.has('pdfRevision')&&params.get('pdfRevision')!==await figurePdfRevision(pdf))
  return Response.json({code:'source_changed'},{status:409,headers:{'Cache-Control':'private, no-store'}});
 let extracted='';
 try{extracted=decodeURIComponent(request.headers.get('X-Figure-Caption')||'').trim().slice(0,800)}catch{return new Response(null,{status:400})}
 if(hasThirdPartyFigureCredit(extracted))return new Response(null,{status:409});
 const catalogCaption=pdf?.figures.find(item=>item.label===label)?.caption;
 const caption=catalogCaption||(!pdf?.figures.length?extracted:'');
 if(!caption&&(pdf.figures.length||label!=='1'))return new Response(null,{status:409});
 const metadata=JSON.stringify({label,caption:caption||'',credit:pdf.credit,version:pdf.version,method:'pdf_crop',license:pdf.license,
  sourceUrl:(pdf.sourceUrl||pdf.url)+'#page='+page});
 const insert=(key:string,image:Uint8Array)=>db.prepare(`INSERT INTO paper_thumbnails(paper_key,state,metadata_json,image) VALUES(?,'ready',?,?)
  ON CONFLICT(paper_key) DO UPDATE SET state='ready',metadata_json=excluded.metadata_json,image=excluded.image,updated_at=CURRENT_TIMESTAMP
  WHERE state<>'ready' OR COALESCE(length(image),0)=0`)
  .bind(key,metadata,image);
 await db.batch([insert(originalKey,original),insert(thumbKey,thumb)]);
 return new Response(null,{status:204});
}

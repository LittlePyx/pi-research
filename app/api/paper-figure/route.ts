import {ensureSchema,getApiUser,getDatabase} from '../../../db/repository';
import {arxivFigureResult,arxivPdfSource,boundedFigureHtml,dataCiteFigurePreprint,dataCiteFigureSearch,figureArxivId,selectPaperFigures,type PaperFigureResult} from '../../../lib/paper-figure';
import {ExternalSourceCooldownError,fetchExternalSource} from '../../../lib/external-source-throttle';
import {editorialPaperFigure,figureDoi,verifiedPreprintFigures} from '../../../lib/editorial-paper-figure';
import {publisherPaperFigure} from '../../../lib/paper-publisher-figure';
import {apsPaperFigures} from '../../../lib/aps-paper-figure';
const figures=new Map<string,{until:number;result:PaperFigureResult;gallery:boolean;retried:boolean}>();
const inFlight=new Map<string,{result:Promise<PaperFigureResult>;gallery:boolean}>();
const unavailable:PaperFigureResult={status:'unavailable',figure:null};
type FigureDatabase=ReturnType<typeof getDatabase>;
type FigurePreprint={id:string;confirmed:boolean};
const firstFigureAuthor=(authors:string)=>authors.split(/[,;]|\bet al\./i,1)[0];

function lookupFailure(error:unknown):PaperFigureResult {
 if(error instanceof ExternalSourceCooldownError)return {...unavailable,retryAfterMs:error.retryAfterSeconds*1000};
 if(error instanceof TypeError||error instanceof Error&&/timeout|abort/i.test(error.name))return {...unavailable,retryAfterMs:3000};
 return unavailable;
}

function temporaryFigureStatus(status:number){
 return status===408||status===425||status===429||status>=500;
}

async function relatedPreprint(db:FigureDatabase,doi:string,title:string,authors:string,signal:AbortSignal) {
 const response=await fetchExternalSource('https://api.crossref.org/works/'+encodeURIComponent(doi),
  {redirect:'manual',signal:AbortSignal.any([signal,AbortSignal.timeout(2300)]),headers:{Accept:'application/json'}},{database:db,sourceKey:'crossref',maxRetries:0,maxInlineWaitMs:500})
  .catch(()=>null);
 const data=JSON.parse(response?await boundedFigureHtml(response,'application/json')||'{}':'{}') as {
  message?:{DOI?:string;author?:{given?:string;family?:string}[];relation?:{'has-preprint'?:{id?:string;'id-type'?:string;'asserted-by'?:string}[]}};
 };
 const relations=data.message?.DOI?.toLowerCase()===doi?data.message.relation?.['has-preprint']:undefined;
 const ids=Array.isArray(relations)?[...new Set(relations.filter(item=>item?.['id-type']==='doi'&&typeof item.id==='string').map(item=>figureArxivId('',item.id!)).filter(Boolean))]:[];
 if(ids.length===1)return {id:ids[0],confirmed:Boolean(relations?.some(row=>row?.['asserted-by']==='subject'&&row.id&&figureArxivId('',row.id)===ids[0]))};
 const publisherAuthor=data.message?.DOI?.toLowerCase()===doi?data.message.author?.[0]:undefined;
 const name=publisherAuthor?.given&&publisherAuthor.family?publisherAuthor.given+' '+publisherAuthor.family:firstFigureAuthor(authors);
 const indexedPreprint=await openAlexPreprint(db,doi,signal).catch(()=>null);
 if(indexedPreprint||!name.trim())return indexedPreprint;
 const datacite=await fetchExternalSource(dataCiteFigureSearch(title,doi),
  {redirect:'manual',signal:AbortSignal.any([signal,AbortSignal.timeout(2500)]),headers:{Accept:'application/vnd.api+json'}},
  {database:db,sourceKey:'datacite-figure-match',maxRetries:0,maxInlineWaitMs:500});
 return dataCiteFigurePreprint(JSON.parse(await boundedFigureHtml(datacite,'json')||'{}'),doi,title,name);
}

async function openAlexPreprint(db:FigureDatabase,doi:string,signal:AbortSignal) {
 const openAlex=await fetchExternalSource('https://api.openalex.org/works/https://doi.org/'+encodeURIComponent(doi)+'?select=doi,locations',
  {redirect:'manual',signal:AbortSignal.any([signal,AbortSignal.timeout(1500)]),headers:{Accept:'application/json'}},{database:db,sourceKey:'openalex',maxRetries:0,maxInlineWaitMs:700});
 const work=JSON.parse(await boundedFigureHtml(openAlex,'application/json')||'{}') as {
  doi?:string;locations?:{landing_page_url?:string;pdf_url?:string}[];
 };
 if(work.doi?.toLowerCase()!=='https://doi.org/'+doi||!Array.isArray(work.locations))return null;
 const preprints=[...new Set(work.locations.flatMap(item=>[item?.landing_page_url,item?.pdf_url])
  .filter((url):url is string=>typeof url==='string')
  .map(url=>figureArxivId(url.replace(/^http:\/\/arxiv\.org\//,'https://arxiv.org/'),null).replace(/v\d+$/,'')).filter(Boolean))];
 return preprints.length===1?{id:preprints[0],confirmed:false}:null;
}

async function findFigures(db:FigureDatabase,doi:string|null,knownPreprint:FigurePreprint|null,title:string,authors:string,paperUrl:string,open:boolean):Promise<PaperFigureResult> {
 const signal=AbortSignal.timeout(8500);
 const journalDoi=doi&&!doi.startsWith('10.48550/arxiv.')?doi:null;
 const directAps=journalDoi?.startsWith('10.1103/')?await apsPaperFigures(journalDoi,paperUrl,
  url=>fetchExternalSource(url,{redirect:'manual',signal:AbortSignal.any([signal,AbortSignal.timeout(2000)])},
   {database:db,sourceKey:'aps-figure-'+(url.startsWith('https://link.')?'doi':'article'),maxRetries:0,maxInlineWaitMs:500})).catch(lookupFailure):unavailable;
 if(directAps.figure&&!open)return directAps;
 const openPublisher=journalDoi
  ? publisherPaperFigure(journalDoi,url=>fetchExternalSource(url,{redirect:'manual',signal:AbortSignal.any([signal,AbortSignal.timeout(3500)])},
    {database:db,sourceKey:url.startsWith('https://pmc-oa-opendata.s3.amazonaws.com/')?'pmc-figure-open-archive':
     url.includes('fullTextXML')?'europe-pmc-figure-fulltext':'europe-pmc-figure-search',maxRetries:0,maxInlineWaitMs:500}))
    .catch(lookupFailure)
  : unavailable;
 const openPreprint=(async()=>{
  const verified=verifiedPreprintFigures(journalDoi);
  if(verified)return verified;
  const related=knownPreprint||(journalDoi?await relatedPreprint(db,journalDoi,title,authors,signal):null);
  return related?findPreprint(db,related.id,title,signal,related.confirmed,firstFigureAuthor(authors)):unavailable;
 })().catch(lookupFailure);
 const [published,preprint]=await Promise.all([openPublisher,openPreprint]);
 if(published.figure&&(!open||published.figure.url.startsWith('https://cdn.ncbi.nlm.nih.gov/')))return published;
 if(preprint.figure)return {...preprint,pdf:directAps.pdf||published.pdf||preprint.pdf};
 const pdf=directAps.pdf||published.pdf||preprint.pdf;
 if(pdf)return {status:'source_only',figure:null,sourceNote:'public_pdf',sourceUrl:pdf.url,linkedFigures:directAps.linkedFigures,pdf};
 const retryAfterMs=Math.max(directAps.retryAfterMs||0,published.retryAfterMs||0,preprint.retryAfterMs||0)||undefined;
 const fallback=directAps.status==='source_only'?directAps:
  preprint.status==='unavailable'||published.status==='source_only'?published:preprint;
 return {...(retryAfterMs&&fallback.status==='no_figure'?unavailable:fallback),retryAfterMs};
}

async function findPreprint(db:FigureDatabase,id:string,title:string,signal:AbortSignal,confirmed=false,firstAuthor=''):Promise<PaperFigureResult> {
 const fetchPage=(kind:'html'|'abs',sourceId:string)=>fetchExternalSource('https://arxiv.org/'+kind+'/'+sourceId,
  {redirect:'manual',headers:{Accept:'text/html'},signal:AbortSignal.any([signal,AbortSignal.timeout(3000)])},
  {database:db,sourceKey:kind==='html'?'arxiv-figure-html':'arxiv-figure-abstract',maxRetries:0,maxInlineWaitMs:700}).catch(lookupFailure);
 let resolvedId=id,response=await fetchPage('html',id);
 if(response instanceof Response&&response.status>=300&&response.status<400){
  const location=new URL(response.headers.get('location')||'', 'https://arxiv.org/html/'+id);
  const nextId=figureArxivId(location.href,null);
  if(location.protocol!=='https:'||location.hostname!=='arxiv.org'||location.port||location.username||location.password||!location.pathname.startsWith('/html/')||!nextId||nextId.replace(/v\d+$/,'')!==id.replace(/v\d+$/,''))throw Error('Unexpected figure redirect');
  resolvedId=nextId;response=await fetchPage('html',resolvedId);
 }
 const result=response instanceof Response?(temporaryFigureStatus(response.status)?{...unavailable,retryAfterMs:3000}:
  arxivFigureResult(await boundedFigureHtml(response),resolvedId,title,confirmed,firstAuthor)):response;
 if(result.pdf||result.status==='no_figure'||result.figure)return result;
 const abstract=await fetchPage('abs',resolvedId);
 const pdf=abstract instanceof Response?arxivPdfSource(await boundedFigureHtml(abstract),resolvedId,title):undefined;
 if(pdf)return {...result,status:'source_only',pdf,sourceUrl:pdf.url,sourceNote:'public_pdf'};
 const abstractDelay=abstract instanceof Response?(temporaryFigureStatus(abstract.status)?3000:0):abstract.retryAfterMs||0;
 return {...result,retryAfterMs:Math.max(result.retryAfterMs||0,abstractDelay)||undefined};
}

function lookupFigures(db:FigureDatabase,doi:string|null,knownPreprint:FigurePreprint|null,title:string,authors:string,paperUrl:string,gallery:boolean,retry:boolean,open:boolean) {
 const key=JSON.stringify([doi,knownPreprint,title,authors,open]);
 const entry=figures.get(key);
 const cached=entry&&entry.until>Date.now()?entry:undefined;
 const pending=inFlight.get(key);
 if(pending){pending.gallery||=gallery;return pending.result}
 const canRetry=retry&&!cached?.retried;
 // Give the gallery and a deliberate retry one chance each during a short failure cooldown.
 const retryable=cached&&(cached.result.status==='unavailable'||cached.result.status==='source_only'&&!cached.result.pdf);
 if(cached&&(!retryable||(!canRetry&&(!gallery||cached.gallery))))return cached.result;
 const lookup={gallery,result:findFigures(db,doi,knownPreprint,title,authors,paperUrl,open)};
 lookup.result=lookup.result.then(result=>{
  if(figures.size>=128)figures.delete(figures.keys().next().value!);
  const ttl=result.retryAfterMs||(result.figure||result.pdf||result.status==='no_figure'?3_600_000:20_000);
  figures.set(key,{result,gallery:lookup.gallery||Boolean(cached?.gallery),retried:retry||Boolean(cached?.retried),until:Date.now()+ttl});
  return result;
 }).finally(()=>inFlight.delete(key));
 inFlight.set(key,lookup);
 return lookup.result;
}

async function serveFigurePdf(db:FigureDatabase,url:string) {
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
 const canonical=paper.canonical_id.toLowerCase();
 const doi=figureDoi(paper.doi,paper.url)||(canonical.startsWith('doi:')?canonical.slice(4):null);
 const id=figureArxivId(paper.url,doi)||
  (canonical.startsWith('arxiv:')?figureArxivId('','10.48550/arxiv.'+canonical.slice(6)):'');
 const editorial=editorialPaperFigure(doi,paper.url)||
  (id?editorialPaperFigure('10.48550/arxiv.'+id):null);
 // A curated source is matched by publication identity and can point to a differently titled preprint.
 const curatedId=figureArxivId(editorial?.sourceUrl||'',null);
 const knownPreprint=curatedId?{id:curatedId,confirmed:true}:id?{id,confirmed:false}:null;
 const gallery=params.has('gallery'),open=params.get('tier')==='open',pdfRequest=params.get('pdf')==='1';
 const editorialCrop=editorial?.figure?.method==='pdf_crop'&&!editorial.moreFigures?.length;
 if(!pdfRequest&&!open&&editorial?.figure&&!editorialCrop&&(!gallery||editorial.moreFigures?.length))
  return Response.json(editorial,{headers:{'Cache-Control':'private, max-age=300'}});
 let result=knownPreprint||doi?await lookupFigures(db,doi,knownPreprint,paper.title,paper.authors,paper.url,gallery,params.get('retry')==='1',open):unavailable;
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

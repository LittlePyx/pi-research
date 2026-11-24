import {ensureSchema,getApiUser,getDatabase} from '../../../db/repository';
import {arxivFigureResult,boundedFigureHtml,figureArxivId,selectPaperFigures,type PaperFigureResult} from '../../../lib/paper-figure';
import {ExternalSourceCooldownError,fetchExternalSource} from '../../../lib/external-source-throttle';
import {editorialPaperFigure,figureDoi} from '../../../lib/editorial-paper-figure';
import {publisherPaperFigure} from '../../../lib/paper-publisher-figure';
const figures=new Map<string,{until:number;result:PaperFigureResult;gallery:boolean;retried:boolean}>();
const inFlight=new Map<string,{result:Promise<PaperFigureResult>;gallery:boolean}>();
const unavailable:PaperFigureResult={status:'unavailable',figure:null};
type FigureDatabase=ReturnType<typeof getDatabase>;

function lookupFailure(error:unknown):PaperFigureResult {
 if(error instanceof ExternalSourceCooldownError)return {...unavailable,retryAfterMs:error.retryAfterSeconds*1000};
 if(error instanceof Error&&/timeout|abort/i.test(error.name))return {...unavailable,retryAfterMs:3000};
 return unavailable;
}

async function relatedPreprint(db:FigureDatabase,doi:string,signal:AbortSignal) {
 const response=await fetchExternalSource('https://api.crossref.org/works/'+encodeURIComponent(doi),
  {redirect:'manual',signal:AbortSignal.any([signal,AbortSignal.timeout(2300)]),headers:{Accept:'application/json'}},{database:db,sourceKey:'crossref',maxRetries:0,maxInlineWaitMs:500})
  .catch(()=>null);
 const data=JSON.parse(response?await boundedFigureHtml(response,'application/json')||'{}':'{}') as {
  message?:{DOI?:string;relation?:{'has-preprint'?:{id?:string;'id-type'?:string}[]}};
 };
 const relations=data.message?.DOI?.toLowerCase()===doi?data.message.relation?.['has-preprint']:undefined;
 const ids=Array.isArray(relations)?[...new Set(relations.filter(item=>item?.['id-type']==='doi'&&typeof item.id==='string').map(item=>figureArxivId('',item.id!)).filter(Boolean))]:[];
 if(ids.length===1)return ids[0];
 const openAlex=await fetchExternalSource('https://api.openalex.org/works/https://doi.org/'+encodeURIComponent(doi)+'?select=doi,locations',
  {redirect:'manual',signal,headers:{Accept:'application/json'}},{database:db,sourceKey:'openalex',maxRetries:0,maxInlineWaitMs:700});
 const work=JSON.parse(await boundedFigureHtml(openAlex,'application/json')||'{}') as {
  doi?:string;locations?:{landing_page_url?:string;pdf_url?:string}[];
 };
 if(work.doi?.toLowerCase()!=='https://doi.org/'+doi||!Array.isArray(work.locations))return '';
 const preprints=[...new Set(work.locations.flatMap(item=>[item?.landing_page_url,item?.pdf_url])
  .filter((url):url is string=>typeof url==='string')
  .map(url=>figureArxivId(url.replace(/^http:\/\/arxiv\.org\//,'https://arxiv.org/'),null).replace(/v\d+$/,'')).filter(Boolean))];
 return preprints.length===1?preprints[0]:'';
}

async function findFigures(db:FigureDatabase,doi:string|null,id:string,title:string) {
 const signal=AbortSignal.timeout(8500);
 const journalDoi=doi&&!doi.startsWith('10.48550/arxiv.')?doi:null;
 const openPublisher=journalDoi
  ? publisherPaperFigure(journalDoi,url=>fetchExternalSource(url,{redirect:'manual',signal:AbortSignal.any([signal,AbortSignal.timeout(3500)])},
    {database:db,sourceKey:url.includes('fullTextXML')?'europe-pmc-figure-fulltext':'europe-pmc-figure-search',maxRetries:0,maxInlineWaitMs:500}))
    .catch(lookupFailure)
  : unavailable;
 const openPreprint=(async()=>{
  const preprintId=id||(journalDoi?await relatedPreprint(db,journalDoi,signal):'');
  return preprintId?findPreprint(db,preprintId,title,signal):unavailable;
 })().catch(lookupFailure);
 const [published,preprint]=await Promise.all([openPublisher,openPreprint]);
 if(published.figure)return published;
 if(preprint.status==='unavailable'){
  if(published.status!=='unavailable')return published;
  return preprint.retryAfterMs?preprint:published;
 }
 if(!preprint.figure&&published.status==='source_only')return published;
 return preprint;
}

async function findPreprint(db:FigureDatabase,id:string,title:string,signal:AbortSignal) {
 const fetchHtml=(url:string)=>fetchExternalSource(url,{redirect:'manual',headers:{Accept:'text/html'},signal},
  {database:db,sourceKey:'arxiv-figure-html',maxRetries:0,maxInlineWaitMs:2500});
 let resolvedId=id,response=await fetchHtml('https://arxiv.org/html/'+id);
 if(response.status>=300&&response.status<400){
  const location=new URL(response.headers.get('location')||'', 'https://arxiv.org/html/'+id);
  const nextId=figureArxivId(location.href,null);
  if(location.protocol!=='https:'||location.hostname!=='arxiv.org'||location.port||location.username||location.password||!location.pathname.startsWith('/html/')||!nextId||nextId.replace(/v\d+$/,'')!==id.replace(/v\d+$/,''))throw Error('Unexpected figure redirect');
  resolvedId=nextId;response=await fetchHtml('https://arxiv.org/html/'+resolvedId);
 }
 if(response.status===408||response.status>=500)return {...unavailable,retryAfterMs:3000};
 return arxivFigureResult(await boundedFigureHtml(response),resolvedId,title);
}

function lookupFigures(db:FigureDatabase,doi:string|null,id:string,title:string,gallery:boolean,retry:boolean) {
 const key=JSON.stringify([doi,id,title]);
 const entry=figures.get(key);
 const cached=entry&&entry.until>Date.now()?entry:undefined;
 const pending=inFlight.get(key);
 if(pending){pending.gallery||=gallery;return pending.result}
 const canRetry=retry&&!cached?.retried;
 // Give the gallery and a deliberate retry one chance each during a short failure cooldown.
 if(cached&&(cached.result.status!=='unavailable'||(!canRetry&&(!gallery||cached.gallery))))return cached.result;
 const lookup={gallery,result:findFigures(db,doi,id,title)};
 lookup.result=lookup.result.then(result=>{
  if(figures.size>=128)figures.delete(figures.keys().next().value!);
  figures.set(key,{result,gallery:lookup.gallery||Boolean(cached?.gallery),retried:retry||Boolean(cached?.retried),
   until:Date.now()+(result.status==='unavailable'?(result.retryAfterMs||20_000):3_600_000)});
  return result;
 }).finally(()=>inFlight.delete(key));
 inFlight.set(key,lookup);
 return lookup.result;
}

export async function GET(request:Request) {
 const user=getApiUser(request);if(!user)return Response.json({error:'Authentication required'},{status:401});
 const params=new URL(request.url).searchParams,spaceId=params.get('spaceId'),paperId=params.get('paperId');
 if(!spaceId||!paperId)return Response.json({error:'Missing paper identity'},{status:400});
 const db=getDatabase();await ensureSchema(db);
 const paper=await db.prepare('SELECT p.url,p.doi,p.title,p.canonical_id FROM monitored_papers p JOIN research_spaces s ON s.id=p.space_id WHERE p.id=? AND p.space_id=? AND s.owner_user_id=?').bind(paperId,spaceId,user.userId).first<{url:string;doi:string|null;title:string;canonical_id:string}>();
 if(!paper)return Response.json({error:'Paper not found'},{status:404});
 const editorial=editorialPaperFigure(paper.doi,paper.url);
 const gallery=params.has('gallery');
 if(editorial?.status==='source_only'||(editorial?.figure&&(!gallery||editorial.moreFigures?.length)))
  return Response.json(editorial,{headers:{'Cache-Control':'private, max-age=300'}});
 const doi=figureDoi(paper.doi,paper.url),id=figureArxivId(paper.url,doi)||
  (paper.canonical_id.startsWith('arxiv:')?figureArxivId('','10.48550/arxiv.'+paper.canonical_id.slice(6)):'');
 let result=id||doi?await lookupFigures(db,doi,id,paper.title,gallery,params.get('retry')==='1'):unavailable;
 if(editorial?.figure){
  if(!result.figure)return Response.json(editorial,{headers:{'Cache-Control':'private, no-cache'}});
  const links=[...editorial.linkedFigures||[],...result.linkedFigures||[]];
  result={...selectPaperFigures([editorial.figure,result.figure,...(result.moreFigures||[])],true),
   linkedFigures:links.filter((link,index)=>links.findIndex(item=>item.label===link.label)===index)};
 }
 return Response.json({...result,...(editorial?.sourceUrl?{sourceUrl:editorial.sourceUrl}:{})},
  {headers:{'Cache-Control':result.status==='unavailable'?'private, no-cache':'private, max-age=300'}});
}

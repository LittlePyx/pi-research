import {ensureSchema,getApiUser,getDatabase} from '../../../db/repository';
import {arxivFigureResult,boundedFigureHtml,figureArxivId,selectPaperFigures,type PaperFigureResult} from '../../../lib/paper-figure';
import {fetchExternalSource} from '../../../lib/external-source-throttle';
import {editorialPaperFigure,figureDoi} from '../../../lib/editorial-paper-figure';
import {publisherPaperFigure} from '../../../lib/paper-publisher-figure';
const figures=new Map<string,{until:number;result:PaperFigureResult;gallery:boolean;retried:boolean}>();
const inFlight=new Map<string,{result:Promise<PaperFigureResult>;gallery:boolean}>();
const unavailable:PaperFigureResult={status:'unavailable',figure:null};
type FigureDatabase=ReturnType<typeof getDatabase>;

async function findFigures(db:FigureDatabase,doi:string|null,id:string,title:string) {
 const signal=AbortSignal.timeout(8500);
 const openPublisher=doi&&!doi.startsWith('10.48550/arxiv.')
  ? publisherPaperFigure(doi,url=>fetchExternalSource(url,{redirect:'error',signal},
    {database:db,sourceKey:url.includes('fullTextXML')?'europe-pmc-figure-fulltext':'europe-pmc-figure-search',maxRetries:0,maxInlineWaitMs:500}))
    .catch(()=>unavailable)
  : unavailable;
 const [published,preprint]=await Promise.all([openPublisher,id?findPreprint(db,id,title,signal).catch(()=>unavailable):unavailable]);
 if(published.figure||preprint.status==='unavailable')return published;
 if(!preprint.figure&&published.status==='source_only')return published;
 return preprint;
}

async function findPreprint(db:FigureDatabase,id:string,title:string,signal:AbortSignal) {
 const fetchHtml=(url:string)=>fetchExternalSource(url,{redirect:'manual',headers:{Accept:'text/html'},signal},
  {database:db,sourceKey:'arxiv',maxRetries:0,maxInlineWaitMs:2500});
 let resolvedId=id,response=await fetchHtml('https://arxiv.org/html/'+id);
 if(response.status>=300&&response.status<400){
  const location=new URL(response.headers.get('location')||'', 'https://arxiv.org/html/'+id);
  const nextId=figureArxivId(location.href,null);
  if(location.protocol!=='https:'||location.hostname!=='arxiv.org'||location.port||location.username||location.password||!location.pathname.startsWith('/html/')||!nextId||nextId.replace(/v\d+$/,'')!==id.replace(/v\d+$/,''))throw Error('Unexpected figure redirect');
  resolvedId=nextId;response=await fetchHtml('https://arxiv.org/html/'+resolvedId);
 }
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
   until:Date.now()+(result.status==='unavailable'?20_000:3_600_000)});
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
 const paper=await db.prepare('SELECT p.url,p.doi,p.title FROM monitored_papers p JOIN research_spaces s ON s.id=p.space_id WHERE p.id=? AND p.space_id=? AND s.owner_user_id=?').bind(paperId,spaceId,user.userId).first<{url:string;doi:string|null;title:string}>();
 if(!paper)return Response.json({error:'Paper not found'},{status:404});
 const editorial=editorialPaperFigure(paper.doi,paper.url);
 const gallery=params.has('gallery');
 if(editorial?.status==='source_only'||(editorial?.figure&&(!gallery||editorial.moreFigures?.length)))
  return Response.json(editorial,{headers:{'Cache-Control':'private, max-age=300'}});
 const doi=figureDoi(paper.doi,paper.url),id=figureArxivId(paper.url,doi);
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

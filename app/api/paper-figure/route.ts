import {ensureSchema,getApiUser,getDatabase} from '../../../db/repository';
import {arxivFigureResult,boundedFigureHtml,figureArxivId,selectPaperFigures,type PaperFigureResult} from '../../../lib/paper-figure';
import {fetchExternalSource} from '../../../lib/external-source-throttle';
import {editorialPaperFigure} from '../../../lib/editorial-paper-figure';
import {publisherPaperFigure} from '../../../lib/paper-publisher-figure';
const figures=new Map<string,{until:number;result:PaperFigureResult}>();
const unavailable:PaperFigureResult={status:'unavailable',figure:null};
export async function GET(request:Request) {
 const user=getApiUser(request);if(!user)return Response.json({error:'Authentication required'},{status:401});
 const params=new URL(request.url).searchParams,spaceId=params.get('spaceId'),paperId=params.get('paperId');
 if(!spaceId||!paperId)return Response.json({error:'Missing paper identity'},{status:400});
 const db=getDatabase();await ensureSchema(db);
 const paper=await db.prepare('SELECT p.url,p.doi,p.title FROM monitored_papers p JOIN research_spaces s ON s.id=p.space_id WHERE p.id=? AND p.space_id=? AND s.owner_user_id=?').bind(paperId,spaceId,user.userId).first<{url:string;doi:string|null;title:string}>();
 if(!paper)return Response.json({error:'Paper not found'},{status:404});
 const editorial=editorialPaperFigure(paper.doi,paper.url);
 if(editorial?.status==='source_only'||(editorial?.figure&&(!params.has('gallery')||editorial.moreFigures?.length)))
  return Response.json(editorial,{headers:{'Cache-Control':'private, max-age=300'}});
 const id=figureArxivId(paper.url,paper.doi),doi=paper.doi?.trim().toLowerCase()||null;
 const key=JSON.stringify([doi,id,paper.title]);
 let result=unavailable;
 if(id||doi){const cached=figures.get(key);if(cached&&cached.until>Date.now())result=cached.result;
 else {
  const signal=AbortSignal.timeout(8500);
  try {
   result=await publisherPaperFigure(doi,url=>fetchExternalSource(url,{redirect:'error',signal},
    {database:db,sourceKey:url.includes('fullTextXML')?'europe-pmc-figure-fulltext':'europe-pmc-figure-search',maxRetries:0,maxInlineWaitMs:500}));
  } catch { /* A blocked publisher read can still fall through to a known preprint. */ }
  if(result.status==='unavailable'&&id) {
  try {
   const fetchHtml=(url:string)=>fetchExternalSource(url,{redirect:'manual',headers:{Accept:'text/html'},signal},{database:db,sourceKey:'arxiv',maxRetries:0,maxInlineWaitMs:0});
   let resolvedId=id,response=await fetchHtml('https://arxiv.org/html/'+id);
   if(response.status>=300&&response.status<400){
    const location=new URL(response.headers.get('location')||'', 'https://arxiv.org/html/'+id);
    const nextId=figureArxivId(location.href,null);
    if(location.protocol!=='https:'||location.hostname!=='arxiv.org'||location.port||location.username||location.password||!location.pathname.startsWith('/html/')||!nextId||nextId.replace(/v\d+$/,'')!==id.replace(/v\d+$/,''))throw Error('Unexpected figure redirect');
    resolvedId=nextId;response=await fetchHtml('https://arxiv.org/html/'+resolvedId);
   }
   result=arxivFigureResult(await boundedFigureHtml(response),resolvedId,paper.title);
  }catch{ /* Retain the original source link when the preprint cannot be accessed. */ }
  }
  if(figures.size>=128)figures.delete(figures.keys().next().value!);
  figures.set(key,{result,until:Date.now()+(result.status==='unavailable'?20_000:3_600_000)});
 }}
 if(editorial?.figure){
  if(!result.figure)return Response.json(editorial,{headers:{'Cache-Control':'private, no-cache'}});
  result=selectPaperFigures([editorial.figure,result.figure,...(result.moreFigures||[])]);
 }
 return Response.json({...result,...(editorial?.sourceUrl?{sourceUrl:editorial.sourceUrl}:{})},
  {headers:{'Cache-Control':result.status==='unavailable'?'private, no-cache':'private, max-age=300'}});
}

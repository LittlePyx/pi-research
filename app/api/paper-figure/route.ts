import {ensureSchema,getApiUser,getDatabase} from '../../../db/repository';
import {arxivFigureResult,boundedFigureHtml,figureArxivId,type PaperFigureResult} from '../../../lib/paper-figure';
import {fetchExternalSource} from '../../../lib/external-source-throttle';
import {quantumEditorial} from '../../../lib/quantum-experiment-preview.mjs';
const figures=new Map<string,{until:number;result:PaperFigureResult}>();
const unavailable:PaperFigureResult={status:'unavailable',figure:null};
export async function GET(request:Request) {
 const user=getApiUser(request);if(!user)return Response.json({error:'Authentication required'},{status:401});
 const params=new URL(request.url).searchParams,spaceId=params.get('spaceId'),paperId=params.get('paperId');
 if(!spaceId||!paperId)return Response.json({error:'Missing paper identity'},{status:400});
 const db=getDatabase();await ensureSchema(db);
 const paper=await db.prepare('SELECT p.url,p.doi,p.title FROM monitored_papers p JOIN research_spaces s ON s.id=p.space_id WHERE p.id=? AND p.space_id=? AND s.owner_user_id=?').bind(paperId,spaceId,user.userId).first<{url:string;doi:string|null;title:string}>();
 if(!paper)return Response.json({error:'Paper not found'},{status:404});
 const editorial=quantumEditorial(paper.doi),image=editorial?.image;
 if(image)return Response.json({status:'available',figure:{
  url:'/brief-demo/'+image.file,caption:image.alt,captionEn:image.altEn,sourceUrl:image.source,label:image.label,credit:image.credit,
  version:'version' in image?image.version:undefined,
 }},{headers:{'Cache-Control':'private, max-age=300'}});
 if(editorial?.figureGuide)return Response.json({...unavailable,guide:editorial.figureGuide},{headers:{'Cache-Control':'private, max-age=300'}});
 const id=figureArxivId(paper.url,paper.doi),key=id+':'+paper.title;
 let result=unavailable;
 if(id){const cached=figures.get(key);if(cached&&cached.until>Date.now())result=cached.result;
 else {
  try {
   const signal=AbortSignal.timeout(7000);
   const fetchHtml=(url:string)=>fetchExternalSource(url,{redirect:'manual',headers:{Accept:'text/html'},signal},{database:db,sourceKey:'arxiv',maxRetries:0,maxInlineWaitMs:0});
   let resolvedId=id,response=await fetchHtml('https://arxiv.org/html/'+id);
   if(response.status>=300&&response.status<400){
    const location=new URL(response.headers.get('location')||'', 'https://arxiv.org/html/'+id);
    const nextId=figureArxivId(location.href,null);
    if(location.protocol!=='https:'||location.hostname!=='arxiv.org'||location.port||location.username||location.password||!location.pathname.startsWith('/html/')||!nextId||nextId.replace(/v\d+$/,'')!==id.replace(/v\d+$/,''))throw Error('Unexpected figure redirect');
    resolvedId=nextId;response=await fetchHtml('https://arxiv.org/html/'+resolvedId);
   }
   result=arxivFigureResult(await boundedFigureHtml(response),resolvedId,paper.title);
  }catch{ /* A missing or unavailable figure leaves the text recommendation usable. */ }
  if(figures.size>=128)figures.delete(figures.keys().next().value!);
  figures.set(key,{result,until:Date.now()+(result.status==='unavailable'?300_000:3_600_000)});
 }}
 return Response.json(result,{headers:{'Cache-Control':'private, max-age=300'}});
}

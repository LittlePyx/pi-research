import {ensureSchema,getApiUser,getDatabase} from '../../../../db/repository';
import {lookupParameters} from "../../../../lib/workspace-lookup";
import {readLibraryPage} from '../../monitor/route';
import {searchGraphOrigins} from '../../../../lib/search-graph-origins';
import {librarySearchOptions} from '../../../../lib/library-search.mjs';
import {attachPaperThumbnails,libraryThumbnailUrl,reusableThumbnailUrl,thumbnailMetadata} from '../../../../lib/paper-thumbnail';
import {readCachedPaperFigureReferences} from '../../../../lib/paper-figure-lookup';
export async function GET(request:Request){return readLibrarySearch(request)}
export async function POST(request:Request){return readLibrarySearch(request)}
async function readLibrarySearch(request:Request){
 const user=getApiUser(request);if(!user)return Response.json({error:'Authentication required'},{status:401});
  const params=await lookupParameters(request);
  if(!params)return Response.json({error:"Invalid lookup"},{status:400});
  const spaceId=params.get('spaceId')||'';
 let options;try{options=librarySearchOptions(params)}catch{return Response.json({error:'Invalid offset'},{status:400})}
 const db=getDatabase();await ensureSchema(db);
 if(!await db.prepare('SELECT id FROM research_spaces WHERE id=? AND owner_user_id=?').bind(spaceId,user.userId).first())return Response.json({error:'Space not found'},{status:404});
 if(params.get('purpose')==='graph-origin')return Response.json({papers:await searchGraphOrigins(db,spaceId,options.q)},{headers:{'Cache-Control':'private, no-store'}});
 const loaded=await readLibraryPage(db,spaceId,options);
 const saved=await attachPaperThumbnails(db,spaceId,loaded.papers).catch(()=>loaded.papers);
 const references=await readCachedPaperFigureReferences(db,saved.filter(paper=>!('thumbnail' in paper))).catch(()=>null);
 const papers=saved.map(paper=>{
  const reference=references?.get(paper.id);
  if(!reference)return paper;
  const url=reusableThumbnailUrl(reference)?libraryThumbnailUrl(spaceId,paper.id,"cached-source"):reference.url;
  return {...paper,thumbnail:thumbnailMetadata(reference,url)};
 });
 const page={...loaded,papers};
 const trackId=params.get('collection')||'';
 if(!trackId||!page.papers.length)return Response.json(page,{headers:{'Cache-Control':'private, no-store'}});
 const ids=page.papers.map(paper=>paper.id);
 const {results}=await db.prepare(`SELECT paper_id,status,category FROM research_route_library
   WHERE space_id=? AND track_id=? AND paper_id IN (${ids.map(()=>'?').join(',')})`)
   .bind(spaceId,trackId,...ids).all<{paper_id:string;status:'included'|'excluded';category:string}>();
 const membership=new Map(results.map(row=>[row.paper_id,row]));
 return Response.json({...page,papers:page.papers.map(paper=>({...paper,routeMembership:membership.get(paper.id)}))},{headers:{'Cache-Control':'private, no-store'}});
}

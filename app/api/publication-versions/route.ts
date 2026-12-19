import {ensureSchema,getApiUser,getDatabase} from "../../../db/repository";
import {repairPublicationVersions} from "../../../lib/publication-version-repair";

const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function POST(request:Request) {
  const user=getApiUser(request);
  if(!user)return reply({error:"Authentication required"},401);
  if(request.headers.get("sec-fetch-site")==="cross-site"||(request.headers.get("origin")&&request.headers.get("origin")!==new URL(request.url).origin))
    return reply({error:"Invalid origin"},403);
  const body=await request.json().catch(()=>null) as {spaceId?:unknown;paperIds?:unknown}|null;
  if(!body||typeof body.spaceId!=="string"||!body.spaceId||body.spaceId.length>128||!Array.isArray(body.paperIds)
    ||!body.paperIds.length||body.paperIds.length>6||body.paperIds.some((id:unknown)=>typeof id!=="string"||!id||id.length>128))
    return reply({error:"Supply a space and one to six paper IDs"},400);
  const ids=[...new Set<string>(body.paperIds)],db=getDatabase();
  await ensureSchema(db);
  const papers=await db.prepare(`SELECT p.id,p.canonical_id,p.title,p.venue,p.url,p.doi,p.published_at FROM monitored_papers p
    JOIN research_spaces s ON s.id=p.space_id WHERE s.owner_user_id=? AND p.space_id=? AND p.id IN (${ids.map(()=>"?").join(",")})`)
    .bind(user.userId,body.spaceId,...ids).all<{id:string;canonical_id:string;title:string;venue:string;url:string;doi:string|null;published_at:string|null}>();
  if(papers.results.length!==ids.length)return reply({error:"Paper not found in this space"},404);
  return reply({results:await repairPublicationVersions(db,body.spaceId,papers.results)});
}

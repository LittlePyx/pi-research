import { getApiUser, getDatabase, getRuntimeEnv } from "../../../db/repository";
import { readCachedPaperFigureReferences } from "../../../lib/paper-figure-lookup";
import { preparePaperThumbnail, type ThumbnailPaper } from "../../../lib/prepare-paper-thumbnail";
import { paperThumbnailKey, pdfCropKey, rasterImageContentType, reusableThumbnailUrl } from "../../../lib/paper-thumbnail";

export async function GET(request: Request) {
  const user = getApiUser(request);
  if (!user) return new Response(null, { status: 401 });
  const params = new URL(request.url).searchParams;
  const spaceId = params.get("spaceId") || "", paperId = params.get("paperId") || "";
  const db = getDatabase();
  const paper = await db.prepare(`SELECT p.id,p.doi,p.url,p.title,p.authors,p.canonical_id AS canonicalId FROM monitored_papers p
    JOIN research_spaces s ON s.id=p.space_id WHERE p.id=? AND p.space_id=? AND s.owner_user_id=?`)
    .bind(paperId, spaceId, user.userId).first<ThumbnailPaper&{title:string;authors:string}>();
  if (!paper) return new Response(null, { status: 404 });
  const original = params.get("variant") === "pdf";
  const primary = original ? pdfCropKey(spaceId, paper, true) : paperThumbnailKey(spaceId, paper);
  const fallback = original ? primary : pdfCropKey(spaceId, paper);
  const row = await db.prepare(`SELECT image FROM paper_thumbnails WHERE paper_key IN (?,?) AND state='ready' AND length(image)>0
    ORDER BY paper_key<>? LIMIT 1`).bind(primary, fallback, primary).first<{ image: ArrayBuffer | number[] }>();
  let bytes = row?.image instanceof ArrayBuffer ? new Uint8Array(row.image) : row?.image&&Uint8Array.from(row.image);
  if(!bytes&&params.get("variant")==="cached-source"){
    const figure=(await readCachedPaperFigureReferences(db,[paper]).catch(()=>null))?.get(paper.id);
    const source=reusableThumbnailUrl(figure);
    if(figure&&source){
      bytes=await preparePaperThumbnail(db,spaceId,paper,async()=>({status:"available",figure}),getRuntimeEnv().IMAGES,true).catch(()=>undefined);
      if(!bytes)return new Response(null,{status:302,headers:{Location:source,"Cache-Control":"private, no-store"}});
    }
  }
  const type=bytes&&rasterImageContentType(bytes);
  if(!type)return new Response(null,{status:404});
  return new Response(bytes, { headers: {
    "Content-Type": type, "X-Content-Type-Options": "nosniff", "Cache-Control": "private, max-age=3600",
  }});
}

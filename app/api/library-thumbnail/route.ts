import { getApiUser, getDatabase, getRuntimeEnv } from "../../../db/repository";
import { readCachedPaperFigureReferences } from "../../../lib/paper-figure-lookup";
import { preparePaperThumbnail, type ThumbnailPaper } from "../../../lib/prepare-paper-thumbnail";
import { workspaceFigureKey,directOriginalKey, paperThumbnailKey, pdfCropKey, rasterImageContentType, readSavedPaperCovers, reusableThumbnailUrl } from "../../../lib/paper-thumbnail";

export async function GET(request: Request) {
  try {
    return await readThumbnail(request);
  } catch (error) {
    // A cache read must never run schema migrations on the reading path.
    // Expose a retryable status for storage failures without masking bugs.
    if (!(error instanceof Error) || !/D1_|SQLITE_|no such table|database is locked|storage temporarily unavailable/i.test(error.message)) throw error;
    return Response.json({error:"thumbnail_cache_unavailable"},{status:503,
      headers:{"Retry-After":"5","Cache-Control":"private, no-store"}});
  }
}

async function readThumbnail(request: Request) {
  const user = getApiUser(request);
  if (!user) return new Response(null, { status: 401 });
  const params = new URL(request.url).searchParams;
  const spaceId = params.get("spaceId") || "", paperId = params.get("paperId") || "";
  const db = getDatabase();
  const coverIds = params.getAll("coverId");
  if (coverIds.length) {
    if (!spaceId || coverIds.length > 40 || coverIds.some(id => !id || id.length > 256)) {
      return Response.json({ error: "Invalid cover list" }, { status: 400 });
    }
    const { results } = await db.prepare(`SELECT p.id,p.url,p.doi,p.canonical_id AS canonicalId
      FROM monitored_papers p JOIN research_spaces s ON s.id=p.space_id
      WHERE p.space_id=? AND s.owner_user_id=? AND p.id IN (SELECT value FROM json_each(?))`)
      .bind(spaceId, user.userId, JSON.stringify(coverIds)).all<ThumbnailPaper>();
    const covers = await readSavedPaperCovers(db, spaceId, results);
    return Response.json({ covers }, { headers: { "Cache-Control": "private, no-store" } });
  }
  const paper = await db.prepare(`SELECT p.id,p.doi,p.url,p.title,p.authors,p.canonical_id AS canonicalId FROM monitored_papers p
    JOIN research_spaces s ON s.id=p.space_id WHERE p.id=? AND p.space_id=? AND s.owner_user_id=?`)
    .bind(paperId, spaceId, user.userId).first<ThumbnailPaper&{title:string;authors:string}>();
  if (!paper) return new Response(null, { status: 404 });
  const original = params.get("variant") === "pdf";
  const direct = params.get("variant") === "original";
  const variant=params.get('variant');
  const personal=variant==='workspace-preview'||variant==='workspace-original';
  const primary = personal ? workspaceFigureKey(spaceId,paper.id,variant==='workspace-original') : direct ? directOriginalKey(spaceId,paper) : original ? pdfCropKey(spaceId, paper, true) : paperThumbnailKey(spaceId, paper);
  const fallback = original || direct || personal ? primary : pdfCropKey(spaceId, paper);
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
    "Content-Type": type, "X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store",
  }});
}

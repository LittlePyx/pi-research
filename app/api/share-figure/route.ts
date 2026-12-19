import { getDatabase } from "../../../db/repository";
import { getShareSnapshot } from "../../../db/share-snapshots";
import { paperThumbnailKey, rasterImageContentType } from "../../../lib/paper-thumbnail";
import { resolveSharePaperFigure } from "../../../lib/share-paper-figures";

export async function GET(request: Request) {
  try {
    return await readFigure(request);
  } catch {
    return busy(3000);
  }
}

function busy(delayMs: number) {
  return new Response(null, { status: 503, headers: {
    "Retry-After": String(Math.max(1, Math.ceil(delayMs / 1000))),
    "Cache-Control": "private, no-store",
  } });
}

async function readFigure(request: Request) {
  const params = new URL(request.url).searchParams;
  const snapshot = await getShareSnapshot(params.get("token") || "");
  const paper = snapshot?.payload.papers.find(item => item.id === params.get("paperId"));
  if (!snapshot || !paper) return new Response(null, { status: 404 });
  const db = getDatabase();
  if (params.get("resolve") === "1") {
    const { image, retryAfterMs } = await resolveSharePaperFigure(db, paper);
    if (!image && retryAfterMs > 0) return busy(retryAfterMs);
    return Response.json(image, { headers: { "Cache-Control": "private, no-store" } });
  }
  const row = await db.prepare(`SELECT image FROM paper_thumbnails WHERE paper_key=? AND state='ready'
    AND CASE WHEN json_valid(metadata_json)
      THEN json_extract(metadata_json,'$.license')='by/4.0' AND length(json_extract(metadata_json,'$.credit'))>0 ELSE 0 END`)
    .bind(paperThumbnailKey(snapshot.spaceId, paper)).first<{ image: ArrayBuffer | number[] }>();
  if (!row?.image) return new Response(null, { status: 404 });
  const bytes = row.image instanceof ArrayBuffer ? new Uint8Array(row.image) : Uint8Array.from(row.image);
  const type=rasterImageContentType(bytes);
  if(!type)return new Response(null,{status:404});
  return new Response(bytes, { headers: {
    "Content-Type": type, "X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store",
  } });
}

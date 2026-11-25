import { getDatabase } from "../../../db/repository";
import { getShareSnapshot } from "../../../db/share-snapshots";
import { paperThumbnailKey } from "../../../lib/paper-thumbnail";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const snapshot = await getShareSnapshot(params.get("token") || "");
  const paper = snapshot?.payload.papers.find(item => item.id === params.get("paperId"));
  if (!snapshot || !paper) return new Response(null, { status: 404 });
  const row = await getDatabase().prepare(`SELECT image FROM paper_thumbnails WHERE paper_key=? AND state='ready'
    AND json_extract(metadata_json,'$.license')='by/4.0' AND length(json_extract(metadata_json,'$.credit'))>0`)
    .bind(paperThumbnailKey(snapshot.spaceId, paper)).first<{ image: ArrayBuffer | number[] }>();
  if (!row?.image) return new Response(null, { status: 404 });
  const bytes = row.image instanceof ArrayBuffer ? new Uint8Array(row.image) : Uint8Array.from(row.image);
  return new Response(bytes, { headers: {
    "Content-Type": "image/webp", "X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store",
  } });
}

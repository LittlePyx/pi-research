import { getApiUser, getDatabase } from "../../../db/repository";
import { paperThumbnailKey } from "../../../lib/paper-thumbnail";

export async function GET(request: Request) {
  const user = getApiUser(request);
  if (!user) return new Response(null, { status: 401 });
  const params = new URL(request.url).searchParams;
  const spaceId = params.get("spaceId") || "", paperId = params.get("paperId") || "";
  const db = getDatabase();
  const paper = await db.prepare(`SELECT p.id,p.doi,p.url,p.canonical_id AS canonicalId FROM monitored_papers p
    JOIN research_spaces s ON s.id=p.space_id WHERE p.id=? AND p.space_id=? AND s.owner_user_id=?`)
    .bind(paperId, spaceId, user.userId).first<{ id: string; doi: string | null; url: string; canonicalId: string }>();
  if (!paper) return new Response(null, { status: 404 });
  const row = await db.prepare("SELECT image FROM paper_thumbnails WHERE paper_key=? AND state='ready'")
    .bind(paperThumbnailKey(spaceId, paper)).first<{ image: ArrayBuffer | number[] }>();
  if (!row?.image) return new Response(null, { status: 404 });
  const bytes = row.image instanceof ArrayBuffer ? new Uint8Array(row.image) : Uint8Array.from(row.image);
  return new Response(bytes, { headers: {
    "Content-Type": "image/webp", "X-Content-Type-Options": "nosniff", "Cache-Control": "private, max-age=3600",
  }});
}

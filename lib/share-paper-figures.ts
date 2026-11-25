import type { ShareSnapshot } from "../db/share-snapshots";
import { editorialPaperFigure } from "./editorial-paper-figure";
import { paperThumbnailKey, readPaperThumbnailMetadata, thumbnailMetadata, type PaperThumbnail } from "./paper-thumbnail";

export async function readSharePaperFigures(db: D1Database, snapshot: ShareSnapshot) {
  const figures = new Map<string, PaperThumbnail>();
  const missing = snapshot.payload.papers.filter((paper, index) => {
    const original = editorialPaperFigure(paper.doi, paper.url)?.figure;
    if (!original || !/^\/brief-demo\/[\w.-]+\.(?:png|jpe?g|webp|svg)$/i.test(original.url)) return true;
    const thumbUrl = original.url.replace("/brief-demo/", "/brief-demo/thumbs/").replace(/\.[^.]+$/, ".webp");
    const url = index === 0 || original.url.endsWith(".svg") ? original.url : thumbUrl;
    figures.set(paper.id, thumbnailMetadata(original, url));
    return false;
  });
  const stored = await readPaperThumbnailMetadata(db, snapshot.spaceId, missing).catch(() => null);
  if (!stored) return figures;
  for (const paper of missing) {
    const meta = stored.get(paperThumbnailKey(snapshot.spaceId, paper));
    if (meta?.license !== "by/4.0" || !meta.credit) continue;
    const query = new URLSearchParams({ token: snapshot.token, paperId: paper.id });
    figures.set(paper.id, { ...meta, url: "/api/share-figure?" + query });
  }
  return figures;
}

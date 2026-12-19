import type { SharePaper, ShareSnapshot } from "../db/share-snapshots";
import { lookupFigures, paperFigureIdentity } from "./paper-figure-lookup";
import type { PaperFigure } from "./paper-figure";
import { paperThumbnailKey, readPaperThumbnailMetadata, thumbnailMetadata, type PaperThumbnail } from "./paper-thumbnail";

export type ShareFigure = PaperThumbnail & Pick<PaperFigure, "additionalUrls">;

const localFigure = /^\/brief-demo\/[\w.-]+\.(?:png|jpe?g|webp|svg)$/i;

function shareFigure(original: PaperFigure, lead: boolean): ShareFigure {
  const thumb = (url: string) => !lead && localFigure.test(url) && !url.endsWith(".svg")
    ? url.replace("/brief-demo/", "/brief-demo/thumbs/").replace(/\.[^.]+$/, ".webp") : url;
  return { ...thumbnailMetadata(original, thumb(original.url)), additionalUrls: original.additionalUrls?.map(thumb) };
}

export function shareFigureLookupUrl(token: string, paper: SharePaper) {
  const { doi, knownPreprint } = paperFigureIdentity(paper);
  return doi || knownPreprint
    ? "/api/share-figure?" + new URLSearchParams({ token, paperId: paper.id, resolve: "1" })
    : undefined;
}

export async function resolveSharePaperFigure(db: D1Database, paper: SharePaper) {
  const { doi, knownPreprint, editorial } = paperFigureIdentity(paper);
  if (editorial?.figure) return { image: shareFigure(editorial.figure, true), retryAfterMs: 0 };
  if (!doi && !knownPreprint) return { image: null, retryAfterMs: 0 };
  const result = await lookupFigures(db, doi, knownPreprint, paper.title, paper.authors, paper.url, false, false, false);
  return {
    image: result.figure ? shareFigure(result.figure, true) : null,
    retryAfterMs: result.figure || result.pdf ? 0 : result.retryAfterMs || 0,
  };
}

export async function readSharePaperFigures(db: D1Database, snapshot: ShareSnapshot) {
  const figures = new Map<string, ShareFigure>();
  const { papers } = snapshot.payload;
  const originals = papers.map(paper => paperFigureIdentity(paper).editorial?.figure);
  const stored = await readPaperThumbnailMetadata(db, snapshot.spaceId, papers.filter((_, index) => !originals[index])).catch(() => null);
  for (const [index, paper] of papers.entries()) {
    const original = originals[index];
    if (original) {
      figures.set(paper.id, shareFigure(original, index === 0));
      continue;
    }
    const meta = stored?.get(paperThumbnailKey(snapshot.spaceId, paper));
    if (meta?.license !== "by/4.0" || !meta.credit) continue;
    const query = new URLSearchParams({ token: snapshot.token, paperId: paper.id });
    figures.set(paper.id, { ...meta, url: "/api/share-figure?" + query });
  }
  return figures;
}

import { editorialPaperFigure, figureDoi } from "./editorial-paper-figure";
import { figureArxivId, localFigureThumbnailUrl, type PaperFigure } from "./paper-figure";

type PaperIdentity = { id: string; canonicalId?: string; doi?: string | null; url?: string };
export type PaperThumbnail = Pick<PaperFigure, "label" | "sourceUrl" | "credit" | "version" | "license" | "method"> & { url: string };
type StoredThumbnailMetadata = Omit<PaperThumbnail, "url"> & Partial<Pick<PaperFigure, "caption" | "captionEn" | "originalUrl">>;

const imageHosts = new Set(["journals.aps.org", "content.cld.iop.org", "media.springernature.com", "cdn.ncbi.nlm.nih.gov", "pmc-oa-opendata.s3.amazonaws.com", "arxiv.org"]);

export function paperThumbnailKey(spaceId: string, paper: PaperIdentity) {
  const doi = figureDoi(paper.doi, paper.url) || (paper.canonicalId?.startsWith("doi:") ? paper.canonicalId.slice(4) : null);
  if (doi && !doi.startsWith("10.48550/arxiv.")) return `doi:${doi.toLowerCase()}`;
  const arxiv = figureArxivId(paper.url || "", doi) || (paper.canonicalId?.startsWith("arxiv:") ? paper.canonicalId.slice(6) : "");
  return arxiv ? `arxiv:${arxiv.toLowerCase().replace(/v\d+$/, "")}` : `space:${spaceId}:${paper.id}`;
}

export function reusableThumbnailUrl(figure: PaperFigure | null | undefined) {
  if (!figure || figure.license !== "by/4.0" || !figure.credit || localFigureThumbnailUrl(figure.url)) return null;
  try {
    const url = new URL(figure.url);
    return url.protocol === "https:" && !url.username && !url.password && !url.port && imageHosts.has(url.hostname) ? url.href : null;
  } catch {
    return null;
  }
}

export function thumbnailMetadata(figure: PaperFigure, url: string): PaperThumbnail {
  const { label, sourceUrl, credit, version, license, method } = figure;
  return { url, label, sourceUrl, credit, version, license, method };
}

export function curatedPaperThumbnail(paper: PaperIdentity): PaperThumbnail | null {
  const image = editorialPaperFigure(paper.doi, paper.url)?.figure;
  const url = image && localFigureThumbnailUrl(image.url);
  return image && url ? thumbnailMetadata(image, url) : null;
}

export async function readPaperThumbnailMetadata(db: D1Database, spaceId: string, papers: PaperIdentity[]) {
  const keys = [...new Set(papers.map(paper => paperThumbnailKey(spaceId, paper)))];
  if (!keys.length) return new Map<string, StoredThumbnailMetadata>();
  const { results } = await db.prepare(`SELECT paper_key,metadata_json FROM paper_thumbnails
    WHERE state='ready' AND json_valid(metadata_json) AND paper_key IN (${keys.map(() => "?").join(",")})`)
    .bind(...keys).all<{ paper_key: string; metadata_json: string }>();
  const metadata = new Map<string, StoredThumbnailMetadata>();
  for (const row of results) {
    const image = JSON.parse(row.metadata_json) as StoredThumbnailMetadata | null;
    if (typeof image?.sourceUrl === "string") metadata.set(row.paper_key, image);
  }
  return metadata;
}

export function libraryThumbnailUrl(spaceId: string, paperId: string) {
  return "/api/library-thumbnail?" + new URLSearchParams({ spaceId, paperId });
}

export async function readSavedPaperCovers(db: D1Database, spaceId: string, papers: PaperIdentity[]) {
  const candidates = papers.filter(paper => !curatedPaperThumbnail(paper));
  const stored = await readPaperThumbnailMetadata(db, spaceId, candidates);
  const covers: Record<string, PaperFigure> = Object.create(null);
  for (const paper of candidates) {
    const metadata = stored.get(paperThumbnailKey(spaceId, paper));
    if (metadata) covers[paper.id] = { ...metadata, caption: metadata.caption || "", url: libraryThumbnailUrl(spaceId, paper.id) };
  }
  return covers;
}

export async function attachPaperThumbnails<T extends PaperIdentity>(db: D1Database, spaceId: string, papers: T[]) {
  const stored = await readPaperThumbnailMetadata(db, spaceId, papers);
  return papers.map(paper => {
    const metadata = stored.get(paperThumbnailKey(spaceId, paper));
    const thumbnail = curatedPaperThumbnail(paper) || (metadata && {
      ...metadata, url: libraryThumbnailUrl(spaceId, paper.id),
    });
    return thumbnail ? { ...paper, thumbnail } : paper;
  });
}

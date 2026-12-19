import { editorialPaperFigure, figureDoi } from "./editorial-paper-figure";
import { figureArxivId, localFigureThumbnailUrl } from "./paper-source-identity";
import type { PaperFigure } from "./paper-figure";

type PaperIdentity = { id: string; canonicalId?: string; doi?: string | null; url?: string };
export type PaperThumbnail = Pick<PaperFigure, "label" | "sourceUrl" | "credit" | "creditUrl" | "version" | "license" | "method"> & { url: string };
type StoredThumbnailMetadata = { storedOriginal?: "preview" | "separate" } & Omit<PaperThumbnail, "url"> & Partial<Pick<PaperFigure, "caption" | "captionEn" | "originalUrl">>;
export const PDF_CROP_BYTES = 740_000;
export const PDF_THUMBNAIL_BYTES = 48_000;

const imageHosts = new Set(["journals.aps.org", "content.cld.iop.org", "media.springernature.com", "cdn.ncbi.nlm.nih.gov", "pmc-oa-opendata.s3.amazonaws.com", "arxiv.org"]);

export function rasterImageContentType(bytes: Uint8Array) {
  if ([137,80,78,71,13,10,26,10].every((value,index)=>bytes[index]===value)) return "image/png";
  if (bytes[0]===255&&bytes[1]===216&&bytes[2]===255) return "image/jpeg";
  const header = new TextDecoder().decode(bytes.subarray(0,12));
  if (bytes.length>=12&&header.startsWith("RIFF")&&header.endsWith("WEBP")) return "image/webp";
}

export function paperThumbnailKey(spaceId: string, paper: PaperIdentity) {
  const doi = figureDoi(paper.doi, paper.url) || (paper.canonicalId?.startsWith("doi:") ? paper.canonicalId.slice(4) : null);
  if (doi && !doi.startsWith("10.48550/arxiv.")) return `doi:${doi.toLowerCase()}`;
  const arxiv = figureArxivId(paper.url || "", doi) || (paper.canonicalId?.startsWith("arxiv:") ? paper.canonicalId.slice(6) : "");
  return arxiv ? `arxiv:${arxiv.toLowerCase().replace(/v\d+$/, "")}` : `space:${spaceId}:${paper.id}`;
}

export function directOriginalKey(spaceId: string, paper: PaperIdentity) {
  return JSON.stringify(["source-original", paperThumbnailKey(spaceId, paper)]);
}

export function workspaceFigureKey(spaceId:string,paperId:string,original=false) {
  return JSON.stringify([original?'workspace-figure-original':'workspace-figure-preview',spaceId,paperId]);
}

export function pdfCropKey(spaceId: string, paper: PaperIdentity, original = false) {
  return JSON.stringify([original ? "pdf-original" : "pdf-thumbnail", spaceId, paperThumbnailKey(spaceId, paper)]);
}

export function reusableThumbnailUrl(figure: PaperFigure | null | undefined) {
  if (!figure || figure.license !== "by/4.0" || !figure.credit || localFigureThumbnailUrl(figure.url)) return null;
  try {
    const url = new URL(figure.url);
    return url.protocol === "https:" && !url.username && !url.password && !url.port && (imageHosts.has(url.hostname) ||
      /^https:\/\/ndownloader\.figshare\.com\/files\/[1-9]\d*$/.test(url.href) ||
      /^https:\/\/journals\.plos\.org\/plosone\/article\/figure\/image\?size=large&id=10\.1371\/journal\.pone\.\d+\.g\d{3}$/.test(url.href)) ? url.href : null;
  } catch {
    return null;
  }
}

export function thumbnailMetadata(figure: PaperFigure, url: string): PaperThumbnail {
  const { label, sourceUrl, credit, creditUrl, version, license, method } = figure;
  return { url, label, sourceUrl, credit, ...(creditUrl?{creditUrl}:{}), version, license, method };
}

export function curatedPaperThumbnail(paper: PaperIdentity): PaperThumbnail | null {
  const image = editorialPaperFigure(paper.doi, paper.url)?.figure;
  const url = image && localFigureThumbnailUrl(image.url);
  return image && url ? thumbnailMetadata(image, url) : null;
}

export async function readPaperThumbnailMetadata(db: D1Database, spaceId: string, papers: PaperIdentity[]) {
  const keys = [...new Set(papers.flatMap(paper => [paperThumbnailKey(spaceId, paper), pdfCropKey(spaceId, paper), workspaceFigureKey(spaceId,paper.id)]))];
  if (!keys.length) return new Map<string, StoredThumbnailMetadata>();
  const { results } = await db.prepare(`SELECT paper_key,metadata_json FROM paper_thumbnails
    WHERE state='ready' AND length(image)>0 AND json_valid(metadata_json) AND paper_key IN (SELECT value FROM json_each(?))`)
    .bind(JSON.stringify(keys)).all<{ paper_key: string; metadata_json: string }>();
  const metadata = new Map<string, StoredThumbnailMetadata>();
  for (const row of results) {
    const image = JSON.parse(row.metadata_json) as StoredThumbnailMetadata | null;
    if (typeof image?.sourceUrl === "string") metadata.set(row.paper_key, image);
  }
  return metadata;
}

export function libraryThumbnailUrl(spaceId: string, paperId: string, variant?: "pdf"|"original"|"cached-source"|"workspace-preview"|"workspace-original") {
  return "/api/library-thumbnail?" + new URLSearchParams({ spaceId, paperId, ...(variant ? { variant } : {}) });
}

export function savedPaperCover(stored: Map<string, StoredThumbnailMetadata>, spaceId: string, paper: PaperIdentity, detail = false): PaperFigure | undefined {
  const personal=stored.get(workspaceFigureKey(spaceId,paper.id));
  if(personal){
    const originalUrl=libraryThumbnailUrl(spaceId,paper.id,'workspace-original');
    return {...personal,caption:personal.caption||'',url:detail?originalUrl:libraryThumbnailUrl(spaceId,paper.id,'workspace-preview'),originalUrl};
  }
  const crop = stored.get(pdfCropKey(spaceId, paper));
  const direct = stored.get(paperThumbnailKey(spaceId, paper));
  const metadata = detail ? (direct?.storedOriginal ? direct : crop) : direct || crop;
  if (!metadata) return undefined;
  const recovered = metadata === crop;
  const originalUrl = recovered ? libraryThumbnailUrl(spaceId, paper.id, "pdf")
    : metadata.storedOriginal ? libraryThumbnailUrl(spaceId, paper.id, metadata.storedOriginal === "separate" ? "original" : undefined) : metadata.originalUrl;
  return {
    ...metadata, caption: metadata.caption || "", url: detail && originalUrl ? originalUrl : libraryThumbnailUrl(spaceId, paper.id),
    originalUrl,
  };
}

export async function readSavedPaperCovers(db: D1Database, spaceId: string, papers: PaperIdentity[]) {
  const candidates = papers.filter(paper => !curatedPaperThumbnail(paper));
  const stored = await readPaperThumbnailMetadata(db, spaceId, candidates);
  const covers: Record<string, PaperFigure> = Object.create(null);
  for (const paper of candidates) {
    const figure = savedPaperCover(stored, spaceId, paper);
    if (figure) covers[paper.id] = figure;
  }
  return covers;
}

export async function attachPaperThumbnails<T extends PaperIdentity>(db: D1Database, spaceId: string, papers: T[]) {
  // A temporary miss in storage must not hide a public editorial cover.
  const stored = await readPaperThumbnailMetadata(db, spaceId, papers).catch(() => new Map<string, StoredThumbnailMetadata>());
  return papers.map(paper => {
    const thumbnail = curatedPaperThumbnail(paper) || savedPaperCover(stored, spaceId, paper);
    return thumbnail ? { ...paper, thumbnail } : paper;
  });
}

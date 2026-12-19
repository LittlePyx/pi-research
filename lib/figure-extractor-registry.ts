import type { PaperFigureResult } from "./paper-figure.ts";

export type FigureExtractorTier = "direct" | "published" | "preprint";

export type FigurePreprintRef = {
  id: string;
  confirmed: boolean;
};

export type FigureExtractorContext = {
  db: D1Database;
  journalDoi: string | null;
  knownPreprint: FigurePreprintRef | null;
  title: string;
  authors: string;
  paperUrl: string;
  open: boolean;
  signal: AbortSignal;
};

export type FigureExtractor = {
  id: string;
  tier: FigureExtractorTier;
  priority: number;
  match: (ctx: FigureExtractorContext) => boolean;
  extract: (ctx: FigureExtractorContext) => Promise<PaperFigureResult>;
};

export const UNAVAILABLE_FIGURE: PaperFigureResult = { status: "unavailable", figure: null };

export type FigureExtractorRegistry = {
  register: (extractor: FigureExtractor) => FigureExtractorRegistry;
  list: (tier?: FigureExtractorTier) => readonly FigureExtractor[];
  resolveTier: (tier: FigureExtractorTier, ctx: FigureExtractorContext) => Promise<PaperFigureResult>;
  resolve: (ctx: FigureExtractorContext) => Promise<PaperFigureResult>;
};

export function createFigureExtractorRegistry(
  initial: readonly FigureExtractor[] = [],
  onError?: (error: unknown) => PaperFigureResult,
): FigureExtractorRegistry {
  const entries: FigureExtractor[] = [];
  const handleError = onError ?? (() => UNAVAILABLE_FIGURE);

  const register = (extractor: FigureExtractor): FigureExtractorRegistry => {
    const existing = entries.findIndex((item) => item.id === extractor.id);
    if (existing >= 0) entries[existing] = extractor;
    else entries.push(extractor);
    entries.sort((a, b) => a.priority - b.priority || a.id.localeCompare(b.id));
    return registry;
  };

  const list = (tier?: FigureExtractorTier): readonly FigureExtractor[] =>
    tier ? entries.filter((item) => item.tier === tier) : [...entries];

  const resolveTier = async (tier: FigureExtractorTier, ctx: FigureExtractorContext): Promise<PaperFigureResult> => {
    const matched = entries.filter((item) => item.tier === tier && item.match(ctx));
    if (!matched.length) return UNAVAILABLE_FIGURE;
    let maxRetry = 0;
    let fallback: PaperFigureResult = UNAVAILABLE_FIGURE;
    for (const extractor of matched) {
      const result = await Promise.resolve()
        .then(() => extractor.extract(ctx))
        .catch(handleError);
      if (result.figure) return result;
      maxRetry = Math.max(maxRetry, result.retryAfterMs || 0);
      if (fallback.status === "unavailable" && result.status !== "unavailable") {
        fallback = result;
      } else if (!fallback.pdf && result.pdf) {
        fallback = { ...fallback, pdf: result.pdf };
      }
    }
    return maxRetry ? { ...fallback, retryAfterMs: maxRetry } : fallback;
  };

  const resolve = async (ctx: FigureExtractorContext): Promise<PaperFigureResult> => {
    const direct = await resolveTier("direct", ctx);
    if (direct.figure && !ctx.open) return direct;

    const [published, preprint] = await Promise.all([
      resolveTier("published", ctx),
      resolveTier("preprint", ctx),
    ]);

    if (published.figure && (!ctx.open || published.figure.url.startsWith("https://cdn.ncbi.nlm.nih.gov/"))) {
      return published;
    }
    if (preprint.figure) {
      return { ...preprint, pdf: direct.pdf || published.pdf || preprint.pdf };
    }
    const pdf = direct.pdf || published.pdf || preprint.pdf;
    if (pdf) {
      return {
        status: "source_only",
        figure: null,
        sourceNote: "public_pdf",
        sourceUrl: pdf.url,
        linkedFigures: direct.linkedFigures,
        pdf,
      };
    }
    const retryAfterMs = Math.max(direct.retryAfterMs || 0, published.retryAfterMs || 0, preprint.retryAfterMs || 0) || undefined;
    const fallback = preprint.status === "source_only"
      ? preprint
      : direct.status === "source_only"
        ? direct
        : preprint.status === "unavailable" || published.status === "source_only"
          ? published
          : preprint;
    return { ...fallback, retryAfterMs };
  };

  const registry: FigureExtractorRegistry = { register, list, resolveTier, resolve };
  for (const item of initial) register(item);
  return registry;
}

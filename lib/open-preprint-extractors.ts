import type { PaperFigureResult } from "./paper-figure.ts";

const OPENREVIEW_ID = /^[A-Za-z0-9_-]{6,32}$/;
const BIORXIV_DOI = /^10\.1101\/(?:\d{4}\.\d{2}\.\d{2}\.\d{5,9}|\d{5,9})$/i;

export function extractOpenReviewPdf(paperUrl: string): PaperFigureResult | null {
  if (!paperUrl) return null;
  let parsed: URL;
  try {
    parsed = new URL(paperUrl);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:" || parsed.hostname !== "openreview.net") return null;
  if (parsed.pathname !== "/forum" && parsed.pathname !== "/pdf") return null;
  const id = parsed.searchParams.get("id")?.trim() || "";
  if (!OPENREVIEW_ID.test(id)) return null;
  const pdfUrl = `https://openreview.net/pdf?id=${encodeURIComponent(id)}`;
  return {
    status: "source_only",
    figure: null,
    sourceNote: "public_pdf",
    sourceUrl: pdfUrl,
    pdf: {
      url: pdfUrl,
      sourceUrl: `https://openreview.net/forum?id=${encodeURIComponent(id)}`,
      version: "preprint",
      credit: "OpenReview",
      figures: [],
    },
  };
}

export function extractBioRxivPdf(journalDoi: string | null, paperUrl: string): PaperFigureResult | null {
  const normalizedDoi = (journalDoi || "").trim();
  let matchedDoi = BIORXIV_DOI.test(normalizedDoi) ? normalizedDoi : "";
  let host: "www.biorxiv.org" | "www.medrxiv.org" = "www.biorxiv.org";

  if (paperUrl) {
    try {
      const parsed = new URL(paperUrl);
      if (parsed.protocol === "https:" && (parsed.hostname === "www.biorxiv.org" || parsed.hostname === "biorxiv.org" || parsed.hostname === "www.medrxiv.org" || parsed.hostname === "medrxiv.org")) {
        if (parsed.hostname.includes("medrxiv")) host = "www.medrxiv.org";
        const match = parsed.pathname.match(/^\/content\/(10\.1101\/(?:\d{4}\.\d{2}\.\d{2}\.\d{5,9}|\d{5,9}))(?:v\d+)?(?:\.full(?:\.pdf)?)?\/?$/i);
        if (match && !matchedDoi) matchedDoi = match[1];
      }
    } catch {
      // Ignore malformed URLs; fall back to validated DOI only.
    }
  }

  if (!matchedDoi) return null;
  const sourceUrl = `https://${host}/content/${matchedDoi}`;
  const pdfUrl = `${sourceUrl}.full.pdf`;
  return {
    status: "source_only",
    figure: null,
    sourceNote: "public_pdf",
    sourceUrl: pdfUrl,
    pdf: {
      url: pdfUrl,
      sourceUrl,
      version: "preprint",
      credit: host === "www.medrxiv.org" ? "medRxiv" : "bioRxiv",
      figures: [],
    },
  };
}

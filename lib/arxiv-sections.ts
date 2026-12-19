export type ArxivSectionKey = "introduction" | "method" | "experiments" | "limitations";

export type ArxivSectionExcerpt = {
  key: ArxivSectionKey;
  heading: string;
  anchor: string;
  excerpt: string;
};

export type ArxivFullTextSections = {
  source: "arxiv_html";
  arxivId: string;
  htmlUrl: string;
  sections: ArxivSectionExcerpt[];
  totalChars: number;
  persisted: false;
};

export type ArxivPaperIdentifierInput = {
  url?: string | null;
  doi?: string | null;
  canonicalId?: string | null;
};

export type ExtractArxivSectionsOptions = {
  maxSectionChars?: number;
  maxTotalChars?: number;
};

export type FetchArxivSectionsOptions = ExtractArxivSectionsOptions & {
  timeoutMs?: number;
  maxBytes?: number;
  fetchImpl?: typeof fetch;
};

const STRICT_ARXIV_ID_RE = /^(?:\d{4}\.\d{4,5}(?:v\d+)?|[a-z-]+(?:\.[A-Z]{2})?\/\d{7}(?:v\d+)?)$/;
const ARXIV_DOI_RE = /^10\.48550\/arxiv\.(.+)$/i;
const ARXIV_CANONICAL_RE = /^arxiv:(.+)$/i;
const ALLOWED_ARXIV_HOSTS = new Set(["arxiv.org", "www.arxiv.org", "ar5iv.labs.arxiv.org", "export.arxiv.org"]);

const DEFAULT_MAX_SECTION_CHARS = 1100;
const DEFAULT_MAX_TOTAL_CHARS = 4200;
const DEFAULT_TIMEOUT_MS = 4200;
const DEFAULT_MAX_BYTES = 2 * 1024 * 1024;
const MIN_SECTION_EXCERPT_CHARS = 40;

function sanitizeCandidateId(raw: string): string | null {
  const cleaned = raw.trim().replace(/\.pdf$/i, "").replace(/\/+$/, "");
  if (!cleaned || cleaned.includes("..") || cleaned.includes("?") || cleaned.includes("#")) return null;
  return STRICT_ARXIV_ID_RE.test(cleaned) ? cleaned : null;
}

function arxivIdFromUrl(rawUrl: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
  if (!ALLOWED_ARXIV_HOSTS.has(parsed.hostname.toLowerCase())) return null;
  const match = /^\/(?:abs|pdf|html|e-print)\/(.+?)(?:\.pdf)?\/?$/i.exec(parsed.pathname);
  if (!match) return null;
  return sanitizeCandidateId(match[1]);
}

export function extractArxivId(input: ArxivPaperIdentifierInput): string | null {
  if (input.url) {
    const fromUrl = arxivIdFromUrl(input.url);
    if (fromUrl) return fromUrl;
  }
  if (input.doi) {
    const doiMatch = ARXIV_DOI_RE.exec(input.doi.trim());
    if (doiMatch) {
      const fromDoi = sanitizeCandidateId(doiMatch[1]);
      if (fromDoi) return fromDoi;
    }
  }
  if (input.canonicalId) {
    const trimmed = input.canonicalId.trim();
    const prefMatch = ARXIV_CANONICAL_RE.exec(trimmed);
    const fromCanonical = sanitizeCandidateId(prefMatch ? prefMatch[1] : trimmed);
    if (fromCanonical) return fromCanonical;
  }
  return null;
}

export function resolveArxivHtmlUrl(input: ArxivPaperIdentifierInput): { arxivId: string; htmlUrl: string } | null {
  const arxivId = extractArxivId(input);
  if (!arxivId) return null;
  return { arxivId, htmlUrl: `https://arxiv.org/html/${arxivId}` };
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code >= 32 && code <= 0x10ffff ? String.fromCodePoint(code) : " ";
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) && code >= 32 && code <= 0x10ffff ? String.fromCodePoint(code) : " ";
    });
}

function htmlFragmentToCleanText(fragment: string): string {
  let text = fragment;
  // Remove non-body / noisy blocks before stripping tags.
  text = text.replace(/<(script|style|nav|header|footer|noscript|svg|figcaption|figure)\b[\s\S]*?<\/\1>/gi, " ");
  text = text.replace(/<table\b[\s\S]*?<\/table>/gi, " ");
  // Preserve LaTeX math annotations inside MathML without duplicating raw MathML tokens.
  text = text.replace(/<math\b[\s\S]*?<\/math>/gi, (mathBlock) => {
    const texMatch = /<annotation\b[^>]*encoding=["']application\/x-tex["'][^>]*>([\s\S]*?)<\/annotation>/i.exec(mathBlock);
    if (!texMatch) return " ";
    const tex = decodeHtmlEntities(texMatch[1]).replace(/\s+/g, " ").trim();
    return tex ? ` $${tex}$ ` : " ";
  });
  // Insert spacing around block boundaries so adjacent paragraphs do not fuse.
  text = text.replace(/<\/?(?:p|div|li|br|h[1-6]|section|article|blockquote)\b[^>]*>/gi, " ");
  text = text.replace(/<[^>]+>/g, " ");
  return decodeHtmlEntities(text).replace(/\s+/g, " ").trim();
}

function truncateCleanly(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  const sliced = text.slice(0, Math.max(0, maxChars - 3));
  const sentenceEnd = Math.max(sliced.lastIndexOf(". "), sliced.lastIndexOf("; "));
  if (sentenceEnd >= Math.floor(maxChars * 0.55)) {
    return `${sliced.slice(0, sentenceEnd + 1)}...`;
  }
  const wordEnd = sliced.lastIndexOf(" ");
  if (wordEnd >= Math.floor(maxChars * 0.6)) {
    return `${sliced.slice(0, wordEnd)}...`;
  }
  return `${sliced}...`;
}

type SectionClassification = {
  key: ArxivSectionKey;
  priority: number;
};

function classifySectionHeading(heading: string): SectionClassification | null {
  const normalized = heading.toLowerCase();
  if (/\b(references|bibliography|acknowledg(?:e)?ments?|appendix|supplementary|related\s+work)\b/.test(normalized)) {
    return null;
  }
  if (/\b(limitation|limitations|caveat|caveats|threats?\s+to\s+validity)\b/.test(normalized)) {
    return { key: "limitations", priority: 3 };
  }
  if (/\b(discussion|conclusion|conclusions|future\s+work|broader\s+impact|open\s+problem)\b/.test(normalized)) {
    return { key: "limitations", priority: 2 };
  }
  if (/\b(experiment|experiments|experimental|evaluation|empirical|benchmark|ablation|numerical)\b/.test(normalized)) {
    return { key: "experiments", priority: 3 };
  }
  if (/\b(results?|validation|case\s+stud(?:y|ies))\b/.test(normalized)) {
    return { key: "experiments", priority: 2 };
  }
  if (/\b(method|methods|methodology|approach|algorithm|architecture|framework|formulation|proof|main\s+result|theorem|construction)\b/.test(normalized)) {
    return { key: "method", priority: 3 };
  }
  if (/\b(model|setup|problem\s+formulation|analysis|theory|design)\b/.test(normalized)) {
    return { key: "method", priority: 2 };
  }
  if (/\b(introduction|motivation)\b/.test(normalized)) {
    return { key: "introduction", priority: 3 };
  }
  if (/\b(overview|background|preliminar(?:y|ies))\b/.test(normalized)) {
    return { key: "introduction", priority: 2 };
  }
  return null;
}

type RawSectionBlock = {
  heading: string;
  bodyHtml: string;
};

function splitLatexmlSections(html: string): RawSectionBlock[] {
  // Remove bibliography sections upfront.
  const withoutBib = html.replace(/<section\b[^>]*class=["'][^"']*\bltx_bibliography\b[^"']*["'][^>]*>[\s\S]*?<\/section>/gi, "");

  // Locate top-level <section ... class="... ltx_section ..."> starts and slice between them.
  const startRegex = /<section\b[^>]*class=["'][^"']*\bltx_section\b[^"']*["'][^>]*>/gi;
  const starts: number[] = [];
  let match: RegExpExecArray | null;
  while ((match = startRegex.exec(withoutBib)) !== null) {
    starts.push(match.index);
  }

  const blocks: RawSectionBlock[] = [];
  if (starts.length > 0) {
    for (let i = 0; i < starts.length; i += 1) {
      const sliceEnd = i + 1 < starts.length ? starts[i + 1] : withoutBib.length;
      const chunk = withoutBib.slice(starts[i], sliceEnd);
      const headingMatch = /<h[23]\b[^>]*>([\s\S]*?)<\/h[23]>/i.exec(chunk);
      if (!headingMatch) continue;
      const heading = htmlFragmentToCleanText(headingMatch[1]).slice(0, 120);
      if (!heading) continue;
      const bodyHtml = chunk.slice(headingMatch.index + headingMatch[0].length);
      blocks.push({ heading, bodyHtml });
    }
    return blocks;
  }

  // Fallback for plain HTML documents with <h2> headings.
  const h2Regex = /<h2\b[^>]*>([\s\S]*?)<\/h2>/gi;
  const h2Matches: Array<{ index: number; end: number; headingHtml: string }> = [];
  while ((match = h2Regex.exec(withoutBib)) !== null) {
    h2Matches.push({ index: match.index, end: match.index + match[0].length, headingHtml: match[1] });
  }
  for (let i = 0; i < h2Matches.length; i += 1) {
    const current = h2Matches[i];
    const nextStart = i + 1 < h2Matches.length ? h2Matches[i + 1].index : withoutBib.length;
    const heading = htmlFragmentToCleanText(current.headingHtml).slice(0, 120);
    if (!heading) continue;
    blocks.push({ heading, bodyHtml: withoutBib.slice(current.end, nextStart) });
  }
  return blocks;
}

const CANONICAL_SECTION_ORDER: readonly ArxivSectionKey[] = [
  "introduction",
  "method",
  "experiments",
  "limitations",
];

/**
 * Pure deterministic parser that extracts bounded, anchor-labeled excerpts
 * for Introduction / Method / Experiments / Limitations from arXiv LaTeXML HTML.
 */
export function extractBoundedArxivSections(
  html: string,
  arxivId: string,
  options: ExtractArxivSectionsOptions = {},
): ArxivFullTextSections | null {
  if (!html || !arxivId) return null;
  const maxSectionChars = Math.max(200, Math.min(2000, options.maxSectionChars ?? DEFAULT_MAX_SECTION_CHARS));
  const maxTotalChars = Math.max(maxSectionChars, Math.min(8000, options.maxTotalChars ?? DEFAULT_MAX_TOTAL_CHARS));

  const rawBlocks = splitLatexmlSections(html);
  if (!rawBlocks.length) return null;

  const selected = new Map<ArxivSectionKey, { priority: number; heading: string; excerpt: string }>();

  for (const block of rawBlocks) {
    const classification = classifySectionHeading(block.heading);
    if (!classification) continue;
    const text = htmlFragmentToCleanText(block.bodyHtml);
    if (text.length < MIN_SECTION_EXCERPT_CHARS) continue;

    const existing = selected.get(classification.key);
    if (!existing || classification.priority > existing.priority) {
      selected.set(classification.key, {
        priority: classification.priority,
        heading: block.heading,
        excerpt: truncateCleanly(text, maxSectionChars),
      });
    }
  }

  if (!selected.size) return null;

  const sections: ArxivSectionExcerpt[] = [];
  let totalChars = 0;

  for (const key of CANONICAL_SECTION_ORDER) {
    const item = selected.get(key);
    if (!item) continue;
    const remaining = maxTotalChars - totalChars;
    if (remaining < MIN_SECTION_EXCERPT_CHARS) break;
    const boundedExcerpt = truncateCleanly(item.excerpt, Math.min(maxSectionChars, remaining));
    sections.push({
      key,
      heading: item.heading,
      anchor: `[arXiv HTML §${item.heading}]`,
      excerpt: boundedExcerpt,
    });
    totalChars += boundedExcerpt.length;
  }

  if (!sections.length) return null;

  return {
    source: "arxiv_html",
    arxivId,
    htmlUrl: `https://arxiv.org/html/${arxivId}`,
    sections,
    totalChars,
    persisted: false,
  };
}

async function readBoundedText(response: Response, maxBytes: number): Promise<string | null> {
  const contentLength = Number(response.headers.get("content-length") || "0");
  if (Number.isFinite(contentLength) && contentLength > maxBytes * 3) {
    // Extremely large HTML document: read up to maxBytes prefix cleanly instead of OOMing.
  }
  if (!response.body) {
    const text = await response.text();
    return text.slice(0, maxBytes);
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: false });
  let receivedBytes = 0;
  let result = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      if (receivedBytes + value.byteLength > maxBytes) {
        const slice = value.subarray(0, Math.max(0, maxBytes - receivedBytes));
        result += decoder.decode(slice, { stream: false });
        await reader.cancel().catch(() => {});
        return result;
      }
      receivedBytes += value.byteLength;
      result += decoder.decode(value, { stream: true });
    }
    result += decoder.decode();
    return result;
  } catch {
    return null;
  }
}

/**
 * Fetches bounded structured section excerpts live from `https://arxiv.org/html/<id>`.
 * Fail-closed (returns `null` on non-arXiv, non-HTML, timeout, SSRF redirect, or network failure).
 * Never persists raw full text to storage.
 */
export async function fetchBoundedArxivSections(
  input: ArxivPaperIdentifierInput,
  options: FetchArxivSectionsOptions = {},
): Promise<ArxivFullTextSections | null> {
  const resolved = resolveArxivHtmlUrl(input);
  if (!resolved) return null;

  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = Math.max(500, Math.min(12_000, options.timeoutMs ?? DEFAULT_TIMEOUT_MS));
  const maxBytes = Math.max(64 * 1024, Math.min(4 * 1024 * 1024, options.maxBytes ?? DEFAULT_MAX_BYTES));

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    let targetUrl = resolved.htmlUrl;
    let response = await fetchImpl(targetUrl, {
      method: "GET",
      redirect: "manual",
      headers: {
        Accept: "text/html,application/xhtml+xml;q=0.9",
        "User-Agent": "PiResearch/1.0 (+https://piresearch.org)",
      },
      signal: controller.signal,
    });

    // Allow at most 1 strictly same-origin redirect under https://arxiv.org/html/...
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) return null;
      let nextUrl: URL;
      try {
        nextUrl = new URL(location, targetUrl);
      } catch {
        return null;
      }
      const targetId=arxivIdFromUrl(nextUrl.href);
      if (nextUrl.origin!=="https://arxiv.org" || nextUrl.username || nextUrl.password || !nextUrl.pathname.startsWith("/html/") ||
          !targetId || (targetId!==resolved.arxivId && targetId.replace(/v\d+$/i,"")!==resolved.arxivId)) {
        return null;
      }
      targetUrl = nextUrl.toString();
      response = await fetchImpl(targetUrl, {
        method: "GET",
        redirect: "manual",
        headers: {
          Accept: "text/html,application/xhtml+xml;q=0.9",
          "User-Agent": "PiResearch/1.0 (+https://piresearch.org)",
        },
        signal: controller.signal,
      });
    }

    if (!response.ok) return null;
    const contentType = (response.headers.get("content-type") || "").toLowerCase();
    if (contentType && !contentType.includes("text/html") && !contentType.includes("application/xhtml+xml")) {
      return null;
    }

    const html = await readBoundedText(response, maxBytes);
    if (!html) return null;
    return extractBoundedArxivSections(html, resolved.arxivId, options);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

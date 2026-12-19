import { renderToString } from "katex";
import { decodePublicationEntities, hasPublicationMath, publicationText } from "./publication-text.ts";

export type MathTextPart = { source: string; html?: string; display?: boolean };
const escaped = (text: string, at: number) => {
  let slashes = 0;
  while (at > 0 && text[--at] === "\\") slashes++;
  return slashes % 2 === 1;
};

/** Presentation only: preserve source, isolate macros, and never enable trusted HTML/URLs. */
export function renderMathText(text: string, options: { inline?: boolean } = {}): MathTextPart[] {
  if (text.length > 100_000) return [{ source: text }];
  const parts: MathTextPart[] = [];
  const openings = /\$\$|\$|\\\(|\\\[|\\begin\{(?:equation|align|alignat|gather|multline)\*?\}|`+/g;
  let cursor = 0;
  let match: RegExpExecArray | null;
  let count = 0;
  while ((match = openings.exec(text)) && count < 64) {
    const start = match.index;
    const open = match[0];
    if (escaped(text, start)) continue;
    if (open.startsWith("`")) {
      const end = text.indexOf(open, start + open.length);
      // A lone inline backtick can be an apostrophe in a citation year.
      // Only a paired code span or an open fence hides subsequent math.
      if (end >= 0) openings.lastIndex = end + open.length;
      else if (open.length >= 3) break;
      continue;
    }
    const environment = open.startsWith("\\begin");
    const close = environment ? open.replace("begin", "end") : open === "\\(" ? "\\)" : open === "\\[" ? "\\]" : open;
    let end = text.indexOf(close, start + open.length);
    while (end >= 0 && escaped(text, end)) end = text.indexOf(close, end + close.length);
    if (end < 0) continue;
    const value = environment ? text.slice(start, end + close.length) : text.slice(start + open.length, end);
    // Avoid interpreting ordinary currency prose as inline math.
    if (!value.trim() || (open === "$" && (/^\s|\s$/.test(value) || value.includes("\n")))) continue;
    const source = text.slice(start, end + close.length);
    parts.push({ source: text.slice(cursor, start) });
    const display = !options.inline && (environment || open === "$$" || open === "\\[");
    try {
      if (value.length > 4096) throw new Error("formula_too_large");
      parts.push({ source, display, html: renderToString(value, {
        displayMode: display, throwOnError: true, trust: false, strict: "error",
        output: "htmlAndMathml", maxExpand: 200, maxSize: 10, macros: {},
      }) });
    } catch { parts.push({ source }); }
    cursor = end + close.length;
    openings.lastIndex = cursor;
    count++;
  }
  parts.push({ source: text.slice(cursor) });
  return parts;
}

const subscripts = "₀₁₂₃₄₅₆₇₈₉₊₋";
const superscripts = "⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻";
const scriptTokens = "0123456789+-";

function mathLabel(markup: string, fallback: string) {
  const semantics = markup.match(/<semantics>([\s\S]*?)<annotation\b/)?.[1];
  if (!semantics) return fallback;
  const text = (value: string) => decodePublicationEntities(value.replace(/<[^>]*>/g, ""));
  const tokens = "(<(?:mi|mn|mo)(?:\\s[^>]*)?>[^<]*<\\/(?:mi|mn|mo)>)";
  const scripts = new RegExp("<(msub|msup)>" + tokens + "(<mrow>(?:<[^>]+>[^<]*)+?<\\/mrow>|" + tokens + ")<\\/\\1>", "g");
  const readable = semantics.replace(scripts, (_match, kind: string, base: string, raw: string) => {
    const script = text(raw);
    const digits = kind === "msub" ? subscripts : superscripts;
    const unicode = /^[0-9+-]+$/.test(script) ? [...script].map(char => digits[scriptTokens.indexOf(char)]).join("") : "";
    return text(base) + (unicode || (kind === "msub" ? "_(" : "^(") + script + ")");
  });
  if (/<m(?:subsup|frac|root|sqrt|table|over|under|sub|sup)\b/.test(readable)) return fallback;
  return text(readable) || fallback;
}

/** Native dropdowns, SVG text and share metadata are text-only. Use readable math there. */
export function plainMathText(value: string | null | undefined) {
  if (!value) return "";
  const text = hasPublicationMath(value) ? publicationText(value) : value;
  return renderMathText(text, { inline: true }).map(part => part.html ? mathLabel(part.html, part.source) : part.source).join("");
}

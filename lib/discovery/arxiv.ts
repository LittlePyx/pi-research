import {publicationNotice, repositoryNotice, type PublicationNotice} from "./publication-notice.ts";
import { publicationText } from "../publication-text.ts";

export type ArxivRecord = {
  preprintNotice?: PublicationNotice;
  arxivId: string;
  doi: string | null;
  title: string;
  abstract: string;
  authors: string[];
  publishedAt: string | null;
  updatedAt: string | null;
  url: string;
  primaryCategory: string;
};

export function normalizeWorkTitle(value: string) {
  return value
    .normalize("NFKC")
    .toLocaleLowerCase()
    .replace(/\b(?:preprint|accepted manuscript|author version)\b/g, " ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function arxivIdFromUrl(value: string) {
  const match = value.match(/^https?:\/\/(?:(?:www|export)\.)?arxiv\.org\/(?:abs|pdf)\/((?:[a-z][a-z.-]*\/\d{7}|[^?#/]+?)(?:v\d+)?)(?:\.pdf)?\/?(?:[?#].*)?$/i);
  return match?.[1]?.replace(/v\d+$/i, "") || "";
}

function decodeXml(value: string) {
  return publicationText(value.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1"));
}

function tagText(fragment: string, tag: string) {
  const match = fragment.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, "i"));
  return match ? decodeXml(match[1]) : "";
}

function isoDay(value: string) {
  const time = Date.parse(value);
  return Number.isFinite(time) ? new Date(time).toISOString().slice(0, 10) : null;
}

export function parseArxivAtom(xml: string,requireFeed=false,options?:{includeNotices?:boolean}): ArxivRecord[] {
  const entries = xml.match(/<entry(?:\s[^>]*)?>[\s\S]*?<\/entry>/gi) || [];
  // Some callers parse a single entry from a saved edition. Only a live
  // discovery request requires an intact feed, including a genuine empty page.
  if (requireFeed) {
    const page=xml.replace(/^\s*<\?xml\b[^?]*\?>/i,"").trim();
    if (!/^<feed(?:\s[^>]*)?(?:\/>|>[\s\S]*<\/feed\s*>)$/i.test(page) ||
        /<id>\s*https?:\/\/(?:www\.)?arxiv\.org\/api\/errors?\b/i.test(page) ||
        (page.match(/<entry\b/gi)?.length || 0)!==entries.length)
      throw Error("Incomplete arXiv results");
  }
  const records=entries.map((entry) => {
    const idUrl = tagText(entry, "id");
    const arxivId = arxivIdFromUrl(idUrl);
    const authorBlocks = entry.match(/<author(?:\s[^>]*)?>[\s\S]*?<\/author>/gi) || [];
    const doi = tagText(entry, "arxiv:doi").toLocaleLowerCase() || null;
    const categoryMatch = entry.match(/<arxiv:primary_category[^>]*term=["']([^"']+)["'][^>]*\/?\s*>/i);
    const title=tagText(entry,"title"),abstract=tagText(entry,"summary");
    const preprintNotice=publicationNotice(title,abstract)||repositoryNotice(tagText(entry,"arxiv:comment"));
    return {
      arxivId,
      doi,
      title,abstract,
      ...(preprintNotice?{preprintNotice}:{}),
      authors: authorBlocks.map((author) => tagText(author, "name")).filter(Boolean),
      publishedAt: isoDay(tagText(entry, "published")),
      updatedAt: isoDay(tagText(entry, "updated")),
      url: idUrl,
      primaryCategory: categoryMatch?.[1] || "",
    };
  }).filter((record) => Boolean(record.arxivId && record.title));
  if(requireFeed&&entries.length&&!records.length)throw Error("Invalid arXiv results");
  return options?.includeNotices ? records : records.filter(item=>!item.preprintNotice);
}

function arxivTimestamp(date: Date, endOfDay = false) {
  const year = String(date.getUTCFullYear()).padStart(4, "0");
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}${month}${day}${endOfDay ? "2359" : "0000"}`;
}

const SEARCH_STOP_WORDS = new Set("a an and are as at by for from in into is of on or the to with using research study".split(" "));

export function discoverySearchTerms(focus: string) {
  // Separate script boundaries so acronyms embedded in a non-English brief survive.
  const words = focus.normalize("NFKC").match(/[A-Za-z][A-Za-z0-9-]*/g) || [];
  return [...new Set(words.filter(word => (word.length >= 3 || /^[A-Z]{2}$/.test(word)) &&
    !SEARCH_STOP_WORDS.has(word.toLowerCase())).map(word => word.toLowerCase()))].slice(0, 8);
}

export function buildArxivSearchQuery(focus: string, from: Date, until: Date) {
  const terms = discoverySearchTerms(focus).map(term => `all:"${term}"`);
  const topic = terms.length > 1 ? `(${terms[0]} AND (${terms.slice(1).join(" OR ")}))` : terms[0] || "all:research";
  return `${topic} AND submittedDate:[${arxivTimestamp(from)} TO ${arxivTimestamp(until, true)}]`;
}

// A mandatory leading word can omit another name for the same research
// object. Use a second, bounded page only when the first one filled up.
// This query must preserve the concept groups of a single planned rule.
export function alternativeArxivQuery(focus:string,from:Date,until:Date,
  rules:{subject:string[];focus:string[];context?:string[]}[]) {
  const lead=discoverySearchTerms(focus)[0];
  if(!lead)return "";
  const aliases=(terms:string[])=>[...new Set(terms.filter(t=>t.length>=3&&t.length<=45&&
    /^[a-z][a-z0-9]*(?: [a-z0-9]+){0,4}$/.test(t)&&!/\d{5}/.test(t)&&!SEARCH_STOP_WORDS.has(t)&&!/\b(?:password|token|api key|email|secret)\b/i.test(t)))].slice(0,3);
  const group=(terms:string[])=>"("+terms.map(t=>'all:"'+t+'"').join(" OR ")+")";
  for(const rule of rules){
    const subjects=aliases(rule.subject), targets=aliases(rule.focus), context=aliases(rule.context||[]);
    if(!subjects.includes(lead)||!subjects.some(t=>!t.split(" ").includes(lead))||
       !targets.length||targets.some(t=>t.split(" ").includes(lead)||subjects.includes(t))||
       rule.context?.length&&!context.length)continue;
    const topic=[subjects,targets,context].filter(g=>g.length).map(group).join(" AND ");
    return "("+topic+") AND submittedDate:["+arxivTimestamp(from)+" TO "+arxivTimestamp(until,true)+"]";
  }
  return "";
}

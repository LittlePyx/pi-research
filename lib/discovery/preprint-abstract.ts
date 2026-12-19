import { arxivPublicationUrl } from "../publication-versions.ts";
import { normalizePublicationDoi } from "../registry-doi.ts";
import { normalizeWorkTitle } from "./arxiv.ts";
import { creatorName, parseDataCiteArxivRecords } from "./datacite.ts";
import { compatibleBylines } from "./work-byline.ts";

export type AbstractIdentity = { doi: string | null; title: string; authors: string; url: string };
type Manuscript = {
  doi?: string | null;
  title: string;
  authors: string[];
  url?: string;
  preprintNotice?: string;
  conflictingJournalDois?: string[];
};

// The index ignores punctuation. For evidence, losing '<' versus '>' or
// '+' versus '−' can change the claim despite identical search tokens.
function signs(title:string) {
  return title.normalize("NFKC").replace(/\\(?:lt|gt|leq?|geq?|neq?|pm)\b/g,
    code=>({lt:"<",gt:">",le:"≤",leq:"≤",ge:"≥",geq:"≥",ne:"≠",neq:"≠",pm:"±"} as Record<string,string>)[code.slice(1)])
    .replace(/<=/g,"≤").replace(/>=/g,"≥").replace(/!=/g,"≠")
    .replace(/(?<!\p{L})-(?=\d)|\s-\s/gu,"−").match(/\p{Sm}/gu)?.join("") || "";
}

export function compatibleManuscriptMetadata(left:Pick<AbstractIdentity,"title"|"authors">,
  right:Pick<AbstractIdentity,"title"|"authors">) {
  // A registered relation can explain a leading article, initials or
  // transliterated names. It cannot override a different result or byline.
  const key=(text:string)=>normalizeWorkTitle(text).replace(/^the /,"");
  const title=key(left.title);
  if(!title || title!==key(right.title) || signs(left.title)!==signs(right.title))return false;
  const spelling=(s:string)=>s.normalize("NFC").toLowerCase().replace(/ä/g,"ae").replace(/ö/g,"oe").replace(/ü/g,"ue");
  return compatibleBylines(left.authors,right.authors) || compatibleBylines(spelling(left.authors),spelling(right.authors));
}

export function matchesAbstractIdentity(paper: AbstractIdentity, record: Manuscript) {
  const expected = arxivPublicationUrl(paper.url) || arxivPublicationUrl(paper.doi);
  if (expected && record.url && arxivPublicationUrl(record.url) !== expected) return false;
  if (record.conflictingJournalDois?.length) return false;
  const names=record.authors.map(name=>creatorName({name})).filter(Boolean);
  if (paper.doi && record.doi && !arxivPublicationUrl(paper.doi)) {
    const doi=normalizePublicationDoi(paper.doi);
    return Boolean(doi && doi===normalizePublicationDoi(record.doi) &&
      compatibleManuscriptMetadata(paper,{title:record.title,authors:names.join("; ")}));
  }
  const title = normalizeWorkTitle(paper.title);
  if (!title || title !== normalizeWorkTitle(record.title) || signs(paper.title)!==signs(record.title)) return false;
  const known = new Set(paper.authors.split(/[,;；、]/u).map(normalizeWorkTitle).filter(Boolean));
  const incoming = new Set(names.map(normalizeWorkTitle).filter(Boolean));
  const matches = [...incoming].filter(name => known.has(name) &&
    name.split(" ").filter(part => part.length >= 2).length >= 2);
  return matches.length >= (known.size > 1 && incoming.size > 1 ? 2 : 1);
}

export function registeredManuscripts(payload: {meta?:{total?:number}; data?:unknown[]}) {
  if(!Array.isArray(payload?.data))throw Error("Incomplete registration response");
  const total=payload.meta?.total;
  const records=parseDataCiteArxivRecords(payload,true,{includeNotices:true,bibliographyOnly:true})
    .map(record=>({...record,doi:record.publishedDoi}));
  return {records,partial:total!==undefined&&Number(total)!==payload.data.length};
}

// Inspect bibliography-only rows and notices before selecting evidence.
// A stale hit must not win by being the only copy with a long abstract.
export function selectManuscript<T extends Manuscript>(paper:AbstractIdentity, records:T[], partial=false) {
  const archive=arxivPublicationUrl(paper.url)||arxivPublicationUrl(paper.doi);
  const doi=!arxivPublicationUrl(paper.doi)&&normalizePublicationDoi(paper.doi);
  const title=normalizeWorkTitle(paper.title);
  const related=records.filter(row=>normalizeWorkTitle(row.title)===title ||
    (archive&&arxivPublicationUrl(row.url)===archive) ||
    (doi&&(normalizePublicationDoi(row.doi)===doi||row.conflictingJournalDois?.includes(doi))));
  const matches=related.filter(row=>matchesAbstractIdentity(paper,row));
  const links=new Set(matches.map(row=>arxivPublicationUrl(row.url)).filter(Boolean));
  if(records.some(row=>row.preprintNotice&&((archive&&arxivPublicationUrl(row.url)===archive)||
    (doi&&normalizePublicationDoi(row.doi)===doi)||links.has(arxivPublicationUrl(row.url)))))
    return {outcome:"publication_notice"} as const;
  if(partial||matches.length>1||related.some(row=>row.conflictingJournalDois?.length))
    return {outcome:"ambiguous"} as const;
  if(!matches.length||related.some(row=>!matches.includes(row)&&
    ((archive&&arxivPublicationUrl(row.url)===archive)||(doi&&normalizePublicationDoi(row.doi)===doi))))
    return {outcome:related.length?"identity_mismatch":"not_found"} as const;
  return {outcome:"matched",row:matches[0]} as const;
}

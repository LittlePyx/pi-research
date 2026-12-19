import {normalizePublicationDoi} from "../registry-doi.ts";
import type {PublicationVersion} from "../publication-versions.ts";
import {compatibleBylines} from "./work-byline.ts";

type Deposit = {
  DOI?: string;
  type?: string;
  relation?: Record<string, {id?:string; "id-type"?:string}[]>;
};

// Each deposit nominates at most one counterpart. Never use review,
// supplement or general version links to collapse independent articles.
export function crossrefEditionPeer(item: Deposit) {
  const key = item.type === "journal-article" ? "has-preprint"
    : item.type === "posted-content" ? "is-preprint-of" : null;
  const links = key && item.relation?.[key];
  if (!Array.isArray(links) || !links.length) return;
  const own = typeof item.DOI==="string" ? normalizePublicationDoi(item.DOI) : null;
  if (!own) return;
  let peer: string | undefined;
  for (const link of links) {
    if (typeof link?.id !== "string" || typeof link["id-type"] !== "string" ||
        link["id-type"].toLowerCase() !== "doi") return;
    const id=normalizePublicationDoi(link.id);
    if (!id || id===own || (peer && peer!==id)) return;
    peer=id;
  }
  return peer;
}

type Edition = {doi:string|null; title:string; authors:string; version:PublicationVersion};

function closeTitles(left:string, right:string) {
  const tokens=(text:string):string[]=>text.normalize("NFKC").toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
  const a=tokens(left), b=tokens(right);
  if (!a.length || !b.length) return false;
  if (a.join(" ")===b.join(" ")) return true;
  // A revision can add or omit a qualifier. Do not infer a relationship
  // from fuzzy text alone, and do not accept conflicting numerical terms.
  const numbers=(terms:string[])=>terms.filter(t=>/\p{N}/u.test(t)).join(" ");
  if (Math.min(a.length,b.length)<5 || numbers(a)!==numbers(b)) return false;
  const target=new Set(b);
  const common=new Set(a.filter(word=>target.has(word)));
  return common.size >= 0.8*Math.max(new Set(a).size,target.size);
}

export function registeredJournal<T extends Edition>(journal:T, preprint:Edition):T|undefined {
  const j=journal.version,p=preprint.version;
  if (!journal.doi || !preprint.doi || j.journalDoi!==journal.doi || p.journalDoi ||
      j.crossrefPeer!==preprint.doi || p.crossrefPeer!==journal.doi ||
      !p.preprintUrl || (j.preprintUrl && j.preprintUrl!==p.preprintUrl) ||
      !compatibleBylines(journal.authors,preprint.authors) || !closeTitles(journal.title,preprint.title)) return;
  // Keep title, byline, abstract and publication date from the SAME edition.
  return {...journal,version:{...j,preprintUrl:p.preprintUrl,preprintPublishedAt:p.preprintPublishedAt}};
}

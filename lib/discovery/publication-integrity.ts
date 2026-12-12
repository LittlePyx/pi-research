import {journalSourceDoi} from "./scope-passages.ts";

export type PublicationHold={
  source:"record"|"pmc"|"crossref"|"openalex";
  reason:"retraction"|"withdrawal"|"notice";
  doi?:string;
};

type Update = {type?:string;updated?:{timestamp?:number}};
type StatusEntry={doi?:string;DOI?:string;title?:string|string[];is_retracted?:boolean;"updated-by"?:Update[];"update-to"?:Update[]};
const status=(x:Update)=>typeof x?.type==="string"?x.type.toLowerCase().trim():"";
const changes=(value:unknown):Update[]=>Array.isArray(value)?value:[];
const withdrawn=(v:string)=>/^(?:retraction|withdrawal|withdrawn)$/.test(v);

export function publicationNotice(title:string,abstract=""):PublicationHold["reason"]|undefined {
  const t=typeof title==="string"?title.trim():"";
  if (/^(?:(?:publisher'?s? )?(?:retraction|withdrawal) (?:note|notice)\b|(?:retraction|withdrawal)(?: (?:of|to|for))?\s*[:：]|notice of (?:retraction|withdrawal)[:：]|撤稿(?:声明|启事|通知|公告))/iu.test(t))return "notice";
  if (/^(?:\[(?:retracted|撤稿)\]|【(?:已)?撤稿】|retracted(?: article| paper)?\s*[:：-])/iu.test(t))return "retraction";
  if (/^(?:\[withdrawn\]|withdrawn(?: article| paper)?\s*[:：-])/iu.test(t))return "withdrawal";
  const text=typeof abstract==="string"?abstract.trim().replace(/^abstract\s*[:：-]?\s*/i,""):"";
  const message=text.match(/^this (?:paper|article|preprint|manuscript|submission) (?:has been|was|is(?: hereby)?) (retracted|withdrawn)\b/iu)
    || text.match(/^(?:we|the authors) (?:have |hereby )?(retract(?:ed)?|withdraw(?:n)?) (?:this|our) (?:paper|article|preprint|manuscript|submission)\b/iu);
  if (message) return /^retract/i.test(message[1])?"retraction":"withdrawal";
  if (/^本(?:文|论文|稿件)已(?:被)?(?:撤稿|撤回)/u.test(text))return "withdrawal";
}

// A notice points to the affected DOI in update-to. The original article has
// the reverse entry in updated-by. Do not turn a correction, missing field or
// transport error into a retraction. Honor a later dated reinstatement.
export function publicationAlerts(items:unknown,expected:string[],source:"crossref"|"openalex") {
  const found=new Map<string,PublicationHold>();
  if (!Array.isArray(items)) return found;
  const allowed=new Set(expected.filter(Boolean));
  for (const row of items as StatusEntry[]) {
    const raw=source==="crossref"?row?.DOI:row?.doi;
    if (typeof raw!=="string") continue;
    const doi=journalSourceDoi(raw.replace(/^https?:\/\/(?:dx\.)?doi\.org\//i,""));
    if (!doi || !allowed.has(doi)) continue;
    const title=Array.isArray(row.title)?row.title[0]:row.title;
    let reason=publicationNotice(typeof title==="string"?title:"");
    if (source==="crossref") {
      const updates=changes(row["updated-by"]);
      const conflicting=updates.filter(u=>withdrawn(status(u)));
      const restored=updates.filter(u=>status(u)==="reinstatement");
      const dates=(records:Update[])=>records.map(r=>Number(r.updated?.timestamp)).filter(n=>Number.isSafeInteger(n)&&n>0);
      if (conflicting.length && dates(conflicting).length===conflicting.length &&
        Math.max(...dates(restored))>Math.max(...dates(conflicting))) continue;
      if (conflicting.length)reason=conflicting.some(r=>status(r)==="retraction")?"retraction":"withdrawal";
      if (changes(row["update-to"]).some(u=>withdrawn(status(u))))reason="notice";
    } else if (row.is_retracted===true)reason="retraction";
    if(reason)found.set(doi,{source,reason,doi});
  }
  return found;
}

import { publicationNotice } from "./publication-notice.ts";
export { publicationNotice };
import {journalSourceDoi} from "./scope-passages.ts";

export type PublicationHold={
  source:"record"|"pmc"|"crossref"|"openalex"|"datacite";
  reason:"retraction"|"withdrawal"|"notice";
  doi?:string;
};

type Update = {type?:string;updated?:{timestamp?:number}};
type StatusEntry={doi?:string;DOI?:string;title?:string|string[];is_retracted?:boolean;"updated-by"?:Update[];"update-to"?:Update[]};
const status=(x:Update)=>typeof x?.type==="string"?x.type.toLowerCase().trim():"";
const changes=(value:unknown):Update[]=>Array.isArray(value)?value:[];
const withdrawn=(v:string)=>/^(?:retraction|withdrawal|withdrawn)$/.test(v);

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

import {primaryTechRxivDoi} from "./registry-doi.ts";
import { shanghaiDateKey } from "./monitor-automation.mjs";

// D1 CURRENT_TIMESTAMP is UTC without an offset. Browser-local parsing of
// that text silently changes the day and elapsed time on another device.
export function activityTimestamp(value:string | null | undefined) {
  if (typeof value!=="string") return Number.NaN;
  const input=value.trim().replace(" ","T");
  if (!/^\d{4}-\d\d-\d\d(?:T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-]\d\d:\d\d)?)?$/.test(input)) return Number.NaN;
  const date=input.slice(0,10);
  const midnight=Date.parse(date);
  if (!Number.isFinite(midnight)||new Date(midnight).toISOString().slice(0,10)!==date) return Number.NaN;
  if (input.length===10) return midnight;
  return Date.parse(/(?:Z|[+-]\d\d:\d\d)$/.test(input)?input:input+"Z");
}

export function activityDay(value:string | null | undefined) {
  const timestamp=activityTimestamp(value);
  return Number.isFinite(timestamp) ? shanghaiDateKey(new Date(timestamp)) : "";
}

export function activityDateTime(value:string | null | undefined,locale:"zh"|"en") {
  const timestamp=activityTimestamp(value);
  if (!Number.isFinite(timestamp)) return locale==="zh"?"时间未提供":"Time unavailable";
  return new Intl.DateTimeFormat(locale==="zh"?"zh-CN":"en",{
    timeZone:"Asia/Shanghai",month:"short",day:"numeric",hour:"2-digit",minute:"2-digit",hourCycle:"h23",
  }).format(timestamp);
}

// A publication date is a day in a bibliography, not a UTC instant.
export function publicationDateLabel(value:string | null,locale:"zh"|"en") {
  if (value && /^[1-9]\d{3}$/.test(value)) return locale==="zh" ? value+"年" : value;
  if (value && /^[1-9]\d{3}-(?:0[1-9]|1[0-2])$/.test(value)) {
    return new Intl.DateTimeFormat(locale==="zh"?"zh-CN":"en",{
      timeZone:"UTC",year:"numeric",month:"short",
    }).format(Date.parse(value));
  }
  const date=activityTimestamp(value?.slice(0,10));
  if (!Number.isFinite(date)) return locale==="zh"?"日期未提供":"Date unavailable";
  return new Intl.DateTimeFormat(locale==="zh"?"zh-CN":"en",{
    timeZone:"UTC",year:"numeric",month:"short",day:"numeric",
  }).format(date);
}

// The archive can provide both a submission date and a publisher DOI.
// That link alone does not establish a journal publication date.
export function dateDescribesPreprint(paper?:{
  publishedAt?:string|null; journalPublishedAt?:string|null; journalPublishedOnline?:string|null;
  preprintPublishedAt?:string|null; preprintUrl?:string|null;
  venue?:string|null; url?:string|null; doi?:string|null; journalDoi?:string|null;
} | null) {
  if (!paper?.publishedAt) return false;
  if (primaryTechRxivDoi(paper)) return true;
  if (paper.journalPublishedOnline || paper.journalPublishedAt) return false;
  if (paper.preprintPublishedAt) return paper.preprintPublishedAt===paper.publishedAt;
  return /^(?:arXiv|bioRxiv|medRxiv|SSRN|Research Square)\b/iu.test(paper.venue||"") ||
    /^https?:\/\/(?:www\.|export\.)?arxiv\.org\/(?:abs|html|pdf)\//iu.test(paper.url||"") ||
    /^10\.48550\/arxiv\./iu.test(paper.doi||"");
}

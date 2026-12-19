import { publicationNotice } from "./publication-notice.ts";
import { arxivPublicationUrl, type PublicationVersion } from "../publication-versions.ts";
import { parseAbstractChecks, type AbstractCheck } from "./abstract-audit.ts";
import type { ScopeSource } from "./scope-passages.ts";
import {summarizeQueries,validatedSources,type SourceQuery,type SourceCounts} from "./query-coverage.ts";

// Append only. Older task snapshots store these positions in a bit mask.
const channels=["crossref","semantic","openalex","arxiv","datacite","citation","journal","route","other","europe_pmc"];
function channel(value:string) {
  if (value.startsWith("crossref:online-directory")) return "journal";
  if (/^(?:research-|.*:route)/i.test(value)) return "route";
  return channels.find(ch=>value.toLowerCase().startsWith(ch))||"other";
}

type Observed = {
  preprintNotice?:string;canonicalId:string;title?:string;doi:string|null;url:string;abstractText:string;version?:PublicationVersion;
  provenance:{sourceKey:string}[]; source:string;
};
type Horizon="days"|"months"|"years";
type Receipt=[doi:string,arxiv:string,sourceMask:number,outcome:"outside"|"overflow"|"selected"|"publication_hold",abstractChars:number,key:string];
export type HorizonReceipts={total:number;truncated:boolean;rows:Receipt[];failedQueries:number;checkedQueries:number;sources?:SourceCounts[];admissionLookups?:AbstractCheck[]};
export type Receipts=Partial<Record<Horizon,HorizonReceipts>>;
export type FinalDisposition={key:string;status:"recommended"|"checking"|"evidence_failed"|"scope_failed"|"publication_hold"|"reviewed"};
const outcomes=["recommended","checking","evidence_failed","scope_failed","publication_hold","reviewed"];
const validKey=(id:unknown):id is string=>typeof id==="string" && id.length<=256 && !/[\s\p{Cc}]/u.test(id);
const validDoi=(doi:string)=>!doi || /^10\.\d{4,9}\/[^\s\p{Cc}]{1,186}$/iu.test(doi);
const validArxiv=(id:string)=>!id || /^(?:\d{4}\.\d{4,5}|[a-z][a-z.-]*\/\d{7})$/.test(id);
const count=(n:unknown)=>typeof n==="number" && Number.isSafeInteger(n) && n>=0 ? n : 0;
const horizons=["days","months","years"] as const;
const receiptLimit=450;

export function checkpointStoredPapers(
  work:{discoveredCandidateIds:string[];candidateIds:string[];currentCandidateIds:string[];newCandidateCount:number},
  stored:{canonicalIds:string[];newCanonicalIds:string[]},
  limit:number, receipt:HorizonReceipts, identities:Map<string,string>,
) {
  work.discoveredCandidateIds=Array.from(new Set([...work.discoveredCandidateIds,...stored.canonicalIds])).slice(0,limit);
  work.candidateIds=Array.from(new Set([...work.candidateIds,...stored.canonicalIds]));
  work.currentCandidateIds=Array.from(new Set([...work.currentCandidateIds,...stored.newCanonicalIds])).slice(0,limit);
  work.newCandidateCount=work.currentCandidateIds.length;
  for (const row of receipt.rows) {
    const id=identities.get(row[5]);
    if (id && validKey(id)) row[5]=id;
  }
  for (const check of receipt.admissionLookups||[]) {
    const id=identities.get(check.id);
    if (id && validKey(id)) check.id=id;
  }
}

// Keep just the identifiers and paths through the funnel, never full provider
// payloads. The first items are the ones retained for queue reconciliation.
export function discoveryReceipts(merged:Observed[],admitted:Observed[],selected:Observed[],admissionLookups:AbstractCheck[]=[],queries:SourceQuery[]=[]):HorizonReceipts {
  const eligible=new Set(admitted.map(c=>c.canonicalId));
  const chosen=new Set(selected.map(c=>c.canonicalId));
  const rows:Receipt[]=[];
  for(const item of [...selected,...merged.filter(m=>!chosen.has(m.canonicalId))]) {
    if (rows.length===receiptLimit) break;
    const doi=(item.version?.journalDoi || item.doi || "").toLowerCase();
    const arxiv=(arxivPublicationUrl(item.version?.preprintUrl) || arxivPublicationUrl(item.url) || arxivPublicationUrl(doi) || "").slice("https://arxiv.org/abs/".length);
    const included=chosen.has(item.canonicalId);
    const held=!included && Boolean(item.preprintNotice || publicationNotice(item.title || "",item.abstractText));
    const sources=item.provenance?.length ? item.provenance.map(s=>s.sourceKey) : [item.source || "other"];
    const mask=sources.reduce((bits,key)=>bits|(1<<channels.indexOf(channel(key))),0);
    rows.push([validDoi(doi)?doi:"",arxiv,mask,included?"selected":held?"publication_hold":eligible.has(item.canonicalId)?"overflow":"outside",
      item.abstractText.length,(included || held) && validKey(item.canonicalId)?item.canonicalId:""]);
  }
  return {total:merged.length,truncated:rows.length<merged.length,rows,...summarizeQueries(queries),
    ...(admissionLookups.length?{admissionLookups:admissionLookups.slice(0,4)}:{})};
}

export function parseReceipts(raw?:Receipts) {
  const result:Receipts={};
  for(const key of horizons){
    const saved=raw?.[key];
    if (!saved || !Array.isArray(saved.rows)) continue;
    const rows:Receipt[]=saved.rows.slice(0,receiptLimit).filter(r=>Array.isArray(r)&&r.length===6&&
      typeof r[0]==="string" && validDoi(r[0]) && typeof r[1]==="string" && validArxiv(r[1]) &&
      Number.isInteger(r[2]) && r[2]>0 && r[2]<1<<channels.length &&
      ["selected","outside","overflow","publication_hold"].includes(r[3]) && r[4]===count(r[4]) && validKey(r[5]));
    const lookups=parseAbstractChecks(saved.admissionLookups).filter(c=>validKey(c.id)).slice(0,4);
    result[key]={total:count(saved.total),truncated:saved.truncated===true || rows.length<count(saved.total),rows,
      ...(lookups.length?{admissionLookups:lookups}:{}),
      ...validatedSources(saved.sources,saved.checkedQueries,saved.failedQueries),
      failedQueries:count(saved.failedQueries),checkedQueries:count(saved.checkedQueries)};
  }
  return result;
}

type ReviewProgress={
 screens:{canonicalId:string;qualityScore:number;relevanceScore:number}[];
 priorScreenIds?:string[];
 abstractChecks?:AbstractCheck[];scopeSources?:ScopeSource[];
 scopeOutcomes?:FinalDisposition[];
 deepCompletedIds:string[]; deepDeferredIds:string[];verificationIds:string[];verificationCompletedIds:string[];
 discoveredCandidateIds:string[];currentCandidateIds:string[];
 receipts?:Receipts;
};
export function parseDispositions(values?:FinalDisposition[]) {
  return Array.isArray(values)?values.slice(0,60)
    .filter(v=>v && validKey(v.key) && outcomes.includes(v.status)).map(({key,status})=>({key,status})):[];
}
export function reviewEvidenceCounts(work:ReviewProgress) {
  const waiting=(work.abstractChecks||[]).filter(c=>!c.ready);
  const sourceDelays=waiting.filter(c=>c.attempts.some(a=>["timeout","rate_limited","cooldown","quota","source_error","deferred"].includes(a.outcome)));
  const receipts=Object.values(work.receipts||{});
  return {
    screened:new Set([...(work.priorScreenIds||[]),...work.screens.map(s=>s.canonicalId)]).size,
    deepReviewed:new Set(work.deepCompletedIds).size,
    checked:new Set([...work.verificationCompletedIds,...(work.scopeOutcomes||[]).filter(o=>["recommended","scope_failed","evidence_failed","publication_hold"].includes(o.status)).map(o=>o.key)]).size,
    awaitingAbstract:waiting.length,delayedAbstract:sourceDelays.length,
    recoveredAbstract:(work.abstractChecks||[]).filter(c=>c.ready&&c.attempts.some(a=>["found","short_abstract"].includes(a.outcome))).length,
    evidenceFailed:(work.scopeOutcomes||[]).filter(o=>o.status==="evidence_failed").length,
    scopeFailed:(work.scopeOutcomes||[]).filter(o=>o.status==="scope_failed").length,
    publicationHeld:(work.scopeOutcomes||[]).filter(o=>o.status==="publication_hold").length,
    checkedQueries:receipts.reduce((n,s)=>n+s.checkedQueries,0),failedQueries:receipts.reduce((n,s)=>n+s.failedQueries,0),
    admissionHeld:new Set(receipts.flatMap(s=>s.rows.filter(r=>r[3]==="publication_hold").map(r=>r[5] || r[0] || r[1])).filter(Boolean)).size,
    admissionExamined:receipts.reduce((n,s)=>n+s.total,0),
    admissionEligible:receipts.reduce((n,s)=>n+s.rows.filter(r=>r[3]==="selected" || r[3]==="overflow").length,0),
    originalPassages:(work.scopeSources||[]).filter(s=>s.status==="ready" && s.units.length).length,
    delayedPassages:(work.scopeSources||[]).filter(s=>s.status==="unavailable" &&
      ["timeout","rate_limited","cooldown","source_error","quota"].includes(s.issue||"")).length,
  };
}

export function projectDiscoveryAudit(work:ReviewProgress) {
  const outcomes=new Map(parseDispositions(work.scopeOutcomes).map(o=>[o.key,o.status]));
  const ids=new Set([...work.discoveredCandidateIds,...work.screens.map(s=>s.canonicalId),...work.deepCompletedIds,
    ...(work.priorScreenIds||[]),...(work.abstractChecks||[]).map(a=>a.id),...outcomes.keys()]);
  const candidates=[...ids].filter(validKey).map(key=>{
    const screen=work.screens.find(s=>s.canonicalId===key);
    const abstract=work.abstractChecks?.find(a=>a.id===key);
    return {key,stored:work.discoveredCandidateIds.includes(key),new:work.currentCandidateIds.includes(key),
      screened:Boolean(screen||work.priorScreenIds?.includes(key)),
      relevance:screen?.relevanceScore,quality:screen?.qualityScore,
      abstract:abstract?{ready:abstract.ready,attempts:abstract.attempts.map(({source,outcome})=>({source,outcome}))}:undefined,
      preprint:work.scopeSources?.find(s=>s.canonicalId===key&&!s.sourceDoi)?.status,
      journal:work.scopeSources?.find(s=>s.canonicalId===key&&s.sourceDoi)?.status,
      passageIssue:work.scopeSources?.find(s=>s.canonicalId===key)?.issue,
      reviewed:work.deepCompletedIds.includes(key),deferred:work.deepDeferredIds.includes(key),
      verification:work.verificationIds.includes(key)||work.verificationCompletedIds.includes(key)||
        ["recommended","scope_failed","evidence_failed","publication_hold","checking"].includes(outcomes.get(key)||""),
      outcome:outcomes.get(key)};
  });
  const records=horizons.flatMap(horizon=>{
    const receipt=work.receipts?.[horizon];
    if(!receipt)return [];
    const rows=receipt.rows.map(([doi,arxiv,mask,stage,abstractChars,key])=>({
      doi,arxiv,sources:channels.filter((_,i)=>mask&(1<<i)),stage,abstractChars,...(key?{key}:{})
    }));
    return [{horizon,total:receipt.total,truncated:receipt.truncated,failedQueries:receipt.failedQueries,checkedQueries:receipt.checkedQueries,
      admissionLookups:receipt.admissionLookups || [],rows}];
  });
  return {counts:reviewEvidenceCounts(work),records,candidates};
}

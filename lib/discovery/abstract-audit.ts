import { isAbstractPlaceholder, isPossiblyTruncatedAbstract } from "../abstract-integrity.ts";
import type { AbstractAttempt } from "../abstract-recovery";

export type LookupReport = (id: string, source: string, outcome: string) => void;

export function failureOutcome(error: unknown) {
  const cause = error as {name?: string; lastStatus?: number; status?: number};
  if (cause?.status === 429 || cause?.lastStatus === 429 || cause?.name === "SemanticScholarRateLimitError") return "rate_limited";
  if (cause?.name === "SemanticScholarQuotaError") return "quota";
  if (cause?.name === "ExternalSourceCooldownError") return "cooldown";
  if (cause?.status === 404) return "not_found";
  if (cause?.status === 408 || cause?.status === 504 || /abort|timeout/iu.test(cause?.name || "")) return "timeout";
  return "source_error";
}

export function abstractOutcome(text: string) {
  if (!text.trim()) return "not_found";
  if (isAbstractPlaceholder(text)) return "placeholder";
  if (isPossiblyTruncatedAbstract(text)) return "truncated";
  if (text.trim().length < 120) return "too_short";
  return text.trim().length < 400 ? "short_abstract" : "found";
}

export function reviewableAbstract(text: string) {
  const outcome = abstractOutcome(text);
  return outcome === "found" || outcome === "short_abstract";
}

// A batch position is not an identity. Do not attach a mismatched response, even
// if it has a long abstract or the server returned the expected number of rows.
export function matchesScholarId(id: string, externalIds?: {DOI?: string; ArXiv?: string} | null) {
  const key = id.toLowerCase();
  if (key.startsWith("doi:")) return key.slice(4) === externalIds?.DOI?.trim().toLowerCase();
  if (key.startsWith("arxiv:")) return key.slice(6).replace(/v\d+$/u,"") === externalIds?.ArXiv?.trim().toLowerCase().replace(/v\d+$/u,"");
  return false;
}

export type AbstractCheck = {id: string; ready: boolean; attempts: AbstractAttempt[]; unavailableRevision?: string};

export function mergeAbstractChecks(previous: AbstractCheck[] = [], latest: AbstractCheck[] = []) {
  const byId = new Map(previous.map(check=>[check.id,check]));
  for (const check of latest) {
    const combined = [...(byId.get(check.id)?.attempts || []), ...check.attempts];
    const attempts = new Map(combined.map(a=>[a.source+":"+a.outcome,a]));
    byId.set(check.id,{...check,attempts:[...attempts.values()].slice(-12)});
  }
  return [...byId.values()].slice(-100);
}

export function parseAbstractChecks(value: unknown): AbstractCheck[] {
  if (!Array.isArray(value)) return [];
  return value.slice(-100).flatMap(check=>{
    if (!check || typeof check.id !== "string" || typeof check.ready !== "boolean" || !Array.isArray(check.attempts)) return [];
    const attempts = check.attempts.slice(-12).flatMap((a:AbstractAttempt)=>
      typeof a?.source === "string" && typeof a.outcome === "string" && /^[a-z_]{1,32}$/u.test(a.source) && /^[a-z_]{1,32}$/u.test(a.outcome)
        ? [{source:a.source,outcome:a.outcome}] : []);
    const revision = check.unavailableRevision;
    const verified = !check.ready && typeof revision === "string" && /^[0-9a-f]{64}$/u.test(revision);
    return [{id:check.id.slice(0,512),ready:check.ready,attempts,...(verified ? {unavailableRevision:revision} : {})}];
  });
}

export type AbstractSnapshot = {
  storedPaperId?:string; canonicalId:string; doi:string|null; title:string; authors:string; url:string; abstractText:string;
  version?: {journalDoi?:string|null;preprintUrl?:string|null};
};

// The ID alone can survive a metadata correction. Recheck the saved edition and
// its publication status inside the statement that commits the network result.
// A later statement in this batch may observe the just-attached manuscript.
export function queuedAbstractGuard(spaceId:string,item:AbstractSnapshot,attached?:string) {
  const previous=item.version?.preprintUrl??null;
  return {
    sql:`EXISTS(
      SELECT 1 FROM monitored_papers p JOIN paper_insights i ON i.paper_id=p.id AND i.space_id=p.space_id
      LEFT JOIN paper_publication_versions v ON v.space_id=p.space_id AND v.paper_id=p.id
      WHERE p.space_id=? AND p.id=? AND p.canonical_id=? AND p.doi IS ?
        AND p.title=? AND p.authors=? AND p.url=?
        AND v.journal_doi IS ? AND (v.preprint_url IS ? OR v.preprint_url IS ?)
        AND COALESCE(i.ever_recommended,0)=0
        AND CASE WHEN COALESCE(i.verification_json,'')='' THEN 1 WHEN json_valid(i.verification_json)
          THEN COALESCE(json_type(i.verification_json,'$.publicationHold'),'null') IN ('null','false') ELSE 0 END
    )`,
    args:[spaceId,item.storedPaperId??null,item.canonicalId,item.doi??null,item.title,item.authors,item.url,
      item.version?.journalDoi??null,previous,attached??previous],
  };
}

// Persist a digest, never a second copy of the title, authors and abstract, between
// the lookup and the final database write. A corrected edition needs a new check.
export async function unavailableAbstractRevision(spaceId: string, item: AbstractSnapshot) {
  if (!item.storedPaperId || reviewableAbstract(item.abstractText)) return;
  const snapshot = JSON.stringify([...queuedAbstractGuard(spaceId, item).args, item.abstractText]);
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(snapshot));
  return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, "0")).join("");
}

export async function checkedAbstractExclusions(
  spaceId: string, removed: string[], checks: AbstractCheck[],
  before: Map<string, AbstractSnapshot>, after: Map<string, AbstractSnapshot>,
) {
  const byId = new Map(checks.map(c => [c.id, c]));
  const excluded: string[] = [];
  for (const id of removed) {
    const check = byId.get(id), initial = before.get(id), current = after.get(id);
    if (!initial || !current || !check || check.ready || check.attempts.some(a => a.outcome === "superseded")) continue;
    const revision = await unavailableAbstractRevision(spaceId, initial);
    if (!revision || revision !== await unavailableAbstractRevision(spaceId, current)) continue;
    check.unavailableRevision = revision;
    excluded.push(id);
  }
  return excluded;
}

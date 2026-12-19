import {abstractEvidenceUnits} from "./evidence-verification.ts";
import {journalSourceDoi, parseScopeSources, scopeSourceUrl} from "./discovery/scope-passages.ts";
import {prepareScopeEvidence, evidenceCriteria, requiredScopeClauses} from "./recommendation-scope.ts";
import {publicationNotice} from "./discovery/publication-notice.ts";

// Both the reader and the library require the same active, confirmed
// question. A library paper remains visible after its question is removed.
export const CURRENT_PROBLEM_JOIN = `LEFT JOIN research_problems rp ON rp.id=i.research_problem_id AND rp.space_id=p.space_id
      AND i.llm_recommended=1 AND i.analysis_source='deepseek' AND rp.status='active' AND rp.confirmed_at IS NOT NULL
      AND NOT EXISTS(SELECT 1 FROM research_entry_removals r WHERE r.space_id=rp.space_id AND r.problem_id=rp.id)
    LEFT JOIN research_tracks rt ON rt.id=rp.track_id AND rt.space_id=rp.space_id AND rt.monitoring_status='active'`;

// Body citations need the original unit, including table row metadata and
// the rest of the theorem. Look up the exact completed review, not the latest
// task for the same topic. Abstract-only papers never need this lookup.
export const REVIEW_SOURCES_SQL = `CASE WHEN instr(i.verification_json,'"body:')>0 THEN (
  SELECT CASE WHEN json_valid(j.work_queue_json) THEN json_extract(j.work_queue_json,'$.scopeSources') END
  FROM recommendation_audit_events a
  JOIN monitor_scan_jobs j ON j.id=a.scan_job_id AND j.space_id=a.space_id
  WHERE a.space_id=i.space_id AND a.paper_id=i.paper_id AND a.recommended=1
    AND a.verification_json=i.verification_json
  ORDER BY a.reviewed_at DESC,a.id LIMIT 1
) END`;

export type ReviewSource = {
  title?:string; canonicalId?:string; reviewSources?:string|null;
  doi:string|null; url:string; preprintUrl?:string|null;
  verificationStatus:string; verificationJson:string; abstractText:string;
};

type Citation = {evidenceId:string;quote:string;context?:string;sourceUrl?:string;sourceDoi?:string};
type Check = Citation & {criterion:number;verdict?:string;additionalEvidence?:Citation[]};
type Unit = Parameters<ReturnType<typeof prepareScopeEvidence>["check"]>[1][number];

function locate(c:Citation, units:Unit[], allowOldId:boolean) {
  if (!c || typeof c.evidenceId!=="string" || !c.evidenceId.trim() ||
      typeof c.quote!=="string" || c.quote.length>260 || c.quote.trim().length<8) return;
  let unit=units.find(u=>u.id===c.evidenceId);
  // Some early abstract citations predate canonical-id prefixes. They
  // must still have exactly one possible location in the saved abstract.
  if (!unit && allowOldId && !c.sourceUrl && /^(?:abstract-?|u)[1-9]\d*$/.test(c.evidenceId)) {
    const matching=units.filter(u=>!u.sourceUrl && u.text.includes(c.quote));
    if (matching.length===1 && matching[0].text.indexOf(c.quote)===matching[0].text.lastIndexOf(c.quote)) unit=matching[0];
  }
  if (!unit || unit.sourceUrl!==c.sourceUrl || unit.sourceDoi!==c.sourceDoi ||
      c.context!==undefined && (typeof c.context!=="string" || c.context.length>320 ||
        !c.context.includes(c.quote) || !unit.text.includes(c.context))) return;
  return {evidenceId:unit.id,quote:c.quote};
}

// The persisted checks have already passed independent verification. A
// replay can veto a match, never create, approve or rewrite one.
export function replayQuestion(paper:ReviewSource, plan:ReturnType<typeof prepareScopeEvidence>, signature:string) {
  const {scope:question,criteria}=plan;
  if (!question || !signature || !["verified","revised"].includes(paper.verificationStatus) ||
      publicationNotice(paper.title||"",paper.abstractText)) return;
  // Check the stored publication hold and the question against the same
  // decoded audit. A malformed audit or any hold still blocks the paper.
  let report;
  try { report=JSON.parse(paper.verificationJson); }
  catch { return; }
  const space=report?.scopeEvidence;
  if (space?.passed!==true || space.failures?.length || report.publicationHold!=null && report.publicationHold!==false) return;
  const legacy=report.problemScopeEvidence===undefined;
  const proof=legacy?space:report.problemScopeEvidence;
  if (proof?.passed!==true || proof.failures?.length || !Array.isArray(proof.checks) || !proof.checks.length || proof.checks.length>24) return;
  if (!criteria.length || criteria.length!==proof.checks.length) return;
  if (legacy) {
    if (!requiredScopeClauses(question).length || JSON.stringify(space.criteria)!==JSON.stringify(criteria)) return;
  } else if (proof.signature!==signature || proof.required!==criteria.length ||
    proof.reason!==undefined && proof.reason!=="supported") return;
  const checked=replayChecks(paper,plan,proof.checks,legacy || !paper.canonicalId);
  if (checked) return {legacy,shared:proof.shared===true,checked};
}

// Once a question is changed or paused, its shared evidence can still
// explain an independent space criterion. Check the saved labels exactly.
// These historical citations can never produce a new question match.
export function supportsSavedScope(paper:ReviewSource) {
  const report=JSON.parse(paper.verificationJson);
  const scope=report?.scopeEvidence;
  if (scope?.passed!==true || scope.failures?.length || !Array.isArray(scope.criteria) ||
      !scope.criteria.length || scope.criteria.length>24 || !Array.isArray(scope.checks) ||
      scope.checks.length!==scope.criteria.length ||
      !scope.criteria.every((s:unknown)=>typeof s==="string" && s.length<=1200)) return false;
  const topic=scope.criteria.join("\n");
  if (JSON.stringify(evidenceCriteria(topic,true))!==JSON.stringify(scope.criteria)) return false;
  return !!replayChecks(paper,prepareScopeEvidence(topic,true),scope.checks,report.problemScopeEvidence===undefined || !paper.canonicalId);
}

function replayChecks(paper:ReviewSource,plan:ReturnType<typeof prepareScopeEvidence>,checks:Check[],allowOldId:boolean) {
  const units:Unit[]=abstractEvidenceUnits(paper.abstractText,{prefix:paper.canonicalId,maxUnits:24,maxChars:900,complete:true});
  if (!units.length) return;
  if (paper.canonicalId && paper.reviewSources) {
    const originals=parseScopeSources(JSON.parse(paper.reviewSources))
      .filter(s=>s.canonicalId===paper.canonicalId && s.status==="ready");
    const source=originals.length===1 ? originals[0] : undefined;
    if (source && paper.title?.trim() && source.title.trim()===paper.title.trim() &&
        (source.sourceDoi ? source.sourceDoi===journalSourceDoi(paper.doi)
      : source.url===scopeSourceUrl(paper.url,paper.doi,paper.preprintUrl))) units.push(...source.units);
  }
  const input=[];
  for (const [i,c] of checks.entries()) {
    const main=locate(c,units,allowOldId);
    if (!main || c.criterion!==i+1 || c.verdict!==undefined && c.verdict!=="supported" ||
        c.additionalEvidence!==undefined && (!Array.isArray(c.additionalEvidence) || c.additionalEvidence.length>4)) return;
    const additionalEvidence=(c.additionalEvidence||[]).map(extra=>locate(extra,units,allowOldId));
    if (additionalEvidence.includes(undefined)) return;
    input.push({...main,criterion:c.criterion,verdict:"supported",additionalEvidence});
  }
  const checked=plan.check(input,units,paper.title||"");
  if (checked.passed && checked.checks.length===checks.length) return checked;
}

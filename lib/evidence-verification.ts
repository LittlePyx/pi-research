import {coverageGuard} from "./discovery/coverage-evidence.ts";
import {splitsNumber} from "./discovery/evidence-numbers.ts";
import {missingScalingResult} from "./discovery/scaling-evidence.ts";
import {missingQuantumResult} from "./discovery/quantum-evidence.ts";
import {driftClaimConflict} from "./discovery/observed-drift.ts";
import {eclipseClaimConflict} from "./discovery/secondary-eclipse.ts";
import {expansionMeasurementConflict,collectionConflict} from "./discovery/expansion-measurement.ts";
import {observationConfidence} from "./discovery/observation-confidence.ts";
import { ambiguousMethodQuote, methodConflict } from "./discovery/method-attribution.ts";
import { referenceOnly } from "./discovery/evidence-locator.ts";
import { ambiguousMeasurementQuote, measurementConflict } from "./discovery/measurement-attribution.ts";
import { ambiguousBoundQuote } from "./discovery/bound-direction.ts";
import { droppedBoundQualification } from "./discovery/qualified-bounds.ts";
import { boundConflict } from "./discovery/algorithm-bounds.ts";
import { observationConflict } from "./discovery/observation-source.ts";
import { nullFindingGuard } from "./discovery/null-finding.ts";
import {isAbstractPlaceholder, isPossiblyTruncatedAbstract} from "./abstract-integrity.ts";
import {citedResult, supportedMeasurements, supportedBilingualMeasurements, supportedErrorBars, ambiguousErrorQuote, measurementExcerpt} from "./discovery/claim-measurements.ts";

export type EvidenceVerificationVerdict = "verified" | "revise" | "insufficient";
export type EvidenceVerificationStatus = "not_required" | "pending" | "verified" | "revised" | "degraded";

export const RECOMMENDATION_VERIFICATION_FIELDS = [
  "summary", "whyRead", "problem", "method", "contribution", "limitations", "readingFocus",
  "researchProblemImpact", "researchDecision",
] as const;

function cleanText(value: unknown, limit: number) {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, limit);
}

function boundedScore(value: unknown) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return 0;
  const normalized = numeric >= 0 && numeric <= 1 ? numeric * 100 : numeric;
  return Math.max(0, Math.min(100, Math.round(normalized)));
}

function allowedList(value: unknown, allowed: Set<string>, limit: number) {
  if (!Array.isArray(value)) return [] as string[];
  return Array.from(new Set(value.map((item) => cleanText(item, 120)).filter((item) => allowed.has(item)))).slice(0, limit);
}

function textList(value: unknown, limit: number, itemLimit = 320) {
  if (!Array.isArray(value)) return [] as string[];
  return Array.from(new Set(value.map((item) => {
    if (!item || typeof item !== "object") return cleanText(item, itemLimit);
    const record = item as Record<string, unknown>;
    return cleanText(record.reason || record.text || record.claimExcerpt || record.description, itemLimit);
  }).filter(Boolean))).slice(0, limit);
}

export type VerificationEvidenceUnit = {
  id: string;
  text: string;
};

export function recommendationEvidencePreflight(input: {
  title?: unknown;
  availableFields?: readonly string[];
  requiredFields?: readonly string[];
  evidenceUnits?: readonly VerificationEvidenceUnit[];
}) {
  const availableFields = new Set((input.availableFields || []).map((field) => cleanText(field, 80)).filter(Boolean));
  const missingFields = Array.from(new Set((input.requiredFields || []).map((field) => cleanText(field, 80)).filter(Boolean)))
    .filter((field) => !availableFields.has(field));
  const evidenceUnits = (input.evidenceUnits || []).filter((unit) => cleanText(unit?.id, 120) && cleanText(unit?.text, 12_000));
  const evidenceCharacters = evidenceUnits.reduce((sum, unit) => sum + cleanText(unit.text, 12_000).length, 0);
  const reasons: string[] = [];
  if (!cleanText(input.title, 500)) reasons.push("missing_title_metadata");
  if (missingFields.length) reasons.push("incomplete_recommendation_draft");
  if (!evidenceUnits.length || evidenceCharacters < 80) reasons.push("insufficient_abstract_evidence");
  return {
    ready: reasons.length === 0,
    reasons,
    missingFields,
    evidenceUnitCount: evidenceUnits.length,
    evidenceCharacters,
  };
}

export function abstractEvidenceUnits(
  value: unknown,
  options: { prefix?: string; maxUnits?: number; maxChars?: number; complete?: boolean } = {},
): VerificationEvidenceUnit[] {
  const text = cleanText(value, 12_000);
  if (!text || isAbstractPlaceholder(text) || isPossiblyTruncatedAbstract(text)) return [];
  const maxUnits = Math.max(1, Math.min(24, Math.round(options.maxUnits || 12)));
  const maxChars = Math.max(160, Math.min(900, Math.round(options.maxChars || 480)));
  const prefix = cleanText(options.prefix || "abstract", 80).replace(/[^a-zA-Z0-9:_-]+/g, "-") || "abstract";
  // Deep review audits the same bounded abstract as the authoring pass.
  // Packing contiguous spans avoids dropping a tail with many short sentences.
  if (options.complete) {
    const units: VerificationEvidenceUnit[] = [];
    let remaining = text;
    while (remaining) {
      // Avoid separating a finding from its qualifiers in the next audit chunk.
      const window = remaining.slice(0, 901);
      const sentence = [...window.matchAll(/[.!?。！？](?=\s)/gu)].at(-1)?.index ?? -1;
      const boundary = window.lastIndexOf(" ");
      const cut = remaining.length <= 900 ? remaining.length : sentence >= 450 ? sentence + 1 : boundary >= 450 ? boundary : 900;
      units.push({ id: `${prefix}:${units.length + 1}`, text: remaining.slice(0, cut) });
      remaining = remaining.slice(cut).trimStart();
    }
    return units;
  }
  const sentences = text.split(/(?<=[!?。！？])\s*|(?<!\b(?:e\.g|i\.e|et al|Fig|Eq|Dr)\.)(?<=\.)\s+/iu);
  const chunks: string[] = [];
  for (const sentence of sentences) {
    let remaining = cleanText(sentence, 4_000);
    while (remaining && chunks.length < maxUnits) {
      if (remaining.length <= maxChars) {
        chunks.push(remaining);
        break;
      }
      const boundary = remaining.slice(0, maxChars + 1).lastIndexOf(" ");
      const cut = boundary >= Math.floor(maxChars * 0.55) ? boundary : maxChars;
      chunks.push(remaining.slice(0, cut).trim());
      remaining = remaining.slice(cut).trim();
    }
    if (chunks.length >= maxUnits) break;
  }
  return chunks.filter(Boolean).map((unit, index) => ({ id: `${prefix}:${index + 1}`, text: unit }));
}

const factFields = ["summary","problem","method","contribution","limitations"] as const;
type FactDraft = Partial<Record<`${typeof factFields[number]}${"Zh"|"En"}`,string>>;

export function sanitizeEvidenceVerificationDraft(
  value: unknown,
  options: {
    allowedFields?: readonly string[];
    allowedEvidenceIds?: Set<string>;
    evidenceById?: Map<string, string>;
    evidenceTexts?: string[];
    requireAllFields?: boolean;
    requiredFields?: readonly string[];
    minimumCoverageScore?: number;
    factDraft?: FactDraft;
  } = {},
) {
  const draft = value && typeof value === "object" ? value as Record<string, unknown> : {};
  const allowedFields = new Set(options.allowedFields || []);
  const allowedEvidenceIds = options.allowedEvidenceIds || new Set<string>();
  const requestedVerdict: EvidenceVerificationVerdict = draft.verdict === "verified" || draft.verdict === "revise"
    ? draft.verdict : "insufficient";
  const supportedFields = allowedList(draft.supportedFields, allowedFields, allowedFields.size);
  const unsupportedFields = allowedList(draft.unsupportedFields, allowedFields, allowedFields.size);
  const overstatements = textList(draft.overstatements, 12);
  const contradictionRisks = textList(draft.contradictionRisks, 12);
  const supportedEvidenceIds = allowedList(draft.supportedEvidenceIds, allowedEvidenceIds, 30);
  const evidenceTexts = (options.evidenceTexts || []).map(item => cleanText(item, 12_000)).filter(Boolean);
  // A recommendation's units belong to one paper and may be numbered by
  // canonical ID. Never apply a different paper's negative result across a set.
  const abstractText = options.factDraft ? (options.evidenceTexts || []).join(" ") : "";
  const reversesFinding = nullFindingGuard(abstractText);
  const overstates = observationConfidence(abstractText);
  const coverageConflict = options.factDraft ? coverageGuard(evidenceTexts) : undefined;
  const numberedEvidence = options.evidenceById !== undefined || options.allowedEvidenceIds !== undefined;
  const submitted = Array.isArray(draft.claimChecks) ? draft.claimChecks : [];
  const citedByField = new Map<string,string[]>();
  const physicalConflict = (statement:string, sources:string[]) =>
    measurementConflict(statement,sources) || collectionConflict(statement,sources) ||
    eclipseClaimConflict(statement,sources) || driftClaimConflict(statement,sources);
  const quotesByField = new Map<string,{text:string;quote:string}[]>();
  const contextsByField = new Map<string,string[]>();
  const measurementsByField = new Map<string,string[]>();
  const claimChecks = submitted.slice(0, 40).flatMap((raw) => {
    if (!raw || typeof raw !== "object") return [];
    const item = raw as Record<string, unknown>;
    const field = cleanText(item.field, 80);
    const claimExcerpt = cleanText(item.claimExcerpt, 500);
    const evidenceId = cleanText(item.evidenceId, 120);
    const evidenceQuote = cleanText(item.evidenceQuote, 900);
    const verdict = item.verdict === "supported" || item.verdict === "qualified" ? item.verdict : "unsupported";
    if (!allowedFields.has(field) || !claimExcerpt) return [];
    const normalizedQuote = evidenceQuote.toLowerCase();
    const rawIdEvidence = evidenceId && allowedEvidenceIds.has(evidenceId)
      ? cleanText(options.evidenceById?.get(evidenceId) || "", 12_000) : "";
    const idEvidence = rawIdEvidence.toLowerCase();
    // A bad/missing id must not silently borrow a matching quote from another
    // source. Keep quote-only matching for unnumbered historical inputs.
    const passage = citedResult(rawIdEvidence,evidenceQuote);
    // A legacy quote can lack a unit ID. Check its containing sentence
    // independently in each matching source, never as one combined text.
    const documents = !numberedEvidence && normalizedQuote
      ? evidenceTexts.filter(text => text.toLowerCase().includes(normalizedQuote)) : [rawIdEvidence];
    const contexts = numberedEvidence ? [passage] : documents.map(text=>citedResult(text,evidenceQuote));
    const excerpt = measurementExcerpt(passage,evidenceQuote);
    const fact = factFields.find(name=>name===field);
    const statements = fact && options.factDraft
      ? [claimExcerpt, options.factDraft[`${fact}Zh`] || "", options.factDraft[`${fact}En`] || ""] : [claimExcerpt];
    const linked = contexts.map(text=>({text,quote:evidenceQuote || rawIdEvidence}));
    const checkCoverage = options.factDraft ? coverageConflict : coverageGuard(documents);
    const quoteVerified = (numberedEvidence
      ? Boolean(idEvidence) && (!normalizedQuote || (normalizedQuote.length >= 8 || idEvidence === normalizedQuote) && idEvidence.includes(normalizedQuote))
      : !evidenceId && normalizedQuote.length >= 8 && contexts.length > 0)
      && !documents.some(text=>splitsNumber(text.toLowerCase(),normalizedQuote))
      && !referenceOnly(evidenceQuote || rawIdEvidence)
      && supportedMeasurements(claimExcerpt,[passage]) && !contexts.some(text => reversesFinding(claimExcerpt,[text]))
      && !checkCoverage?.(
        claimExcerpt,linked.map(p=>({row:p.text,quote:p.quote})),options.factDraft?"excerpt":"field")
      && !documents.some(text=>ambiguousErrorQuote(text,evidenceQuote))
      && (excerpt===passage || supportedErrorBars(claimExcerpt,[excerpt]))
      && (numberedEvidence || contexts.every(text=>supportedErrorBars(claimExcerpt,[text])))
      && !documents.some(text=>ambiguousBoundQuote(text,evidenceQuote,statements,documents.length>1))
      && !documents.some(text=>ambiguousMethodQuote(text,evidenceQuote,statements,documents.length>1))
      && !documents.some(text=>ambiguousMeasurementQuote(text,evidenceQuote,statements,documents.length>1))
      && !boundConflict(abstractText,claimExcerpt,contexts) && (Boolean(options.factDraft) || !droppedBoundQualification(claimExcerpt,contexts))
      && !observationConflict(abstractText,claimExcerpt,contexts)
      && !methodConflict(abstractText || documents.join(" "),claimExcerpt,contexts)
      && !overstates(claimExcerpt,contexts)
      && !physicalConflict(claimExcerpt,contexts)
      && linked.every(p=>!expansionMeasurementConflict(claimExcerpt,[p],abstractText));
    if(quoteVerified && verdict!=="unsupported") {
      const verified=quotesByField.get(field)||[];
      verified.push(...linked);
      quotesByField.set(field,verified);
      const passages=citedByField.get(field)||[];
      if(!passages.includes(passage))passages.push(passage);
      citedByField.set(field,passages);
      const readings=measurementsByField.get(field)||[];
      if(!readings.includes(excerpt))readings.push(excerpt);
      measurementsByField.set(field,readings);
      // Keep the original sentence even for unnumbered historical claims.
      const sources=contextsByField.get(field) || [];
      for (const text of contexts) if (!sources.includes(text)) sources.push(text);
      contextsByField.set(field,sources);
    }
    return [{
      field,
      claimExcerpt,
      evidenceId: idEvidence ? evidenceId : "",
      evidenceQuote: quoteVerified ? (evidenceQuote || rawIdEvidence) : "",
      verdict: quoteVerified ? verdict : "unsupported" as const,
      reason: cleanText(item.reason, 500),
      grounded: quoteVerified && verdict !== "unsupported",
    }];
  });
  // A compound experimental claim may require two neighbouring citations.
  // Each checked quote still has to supply one of the facts itself. A valid
  // citation elsewhere in the field cannot rescue an unrelated excerpt.
  const resultCitations = (field:string) => (quotesByField.get(field) || []).map(p=>({row:p.text,quote:p.quote}));
  for (const check of claimChecks) {
    if (check.grounded && (missingQuantumResult(check.claimExcerpt,resultCitations(check.field),
        abstractText,true,evidenceTexts,check.evidenceQuote) ||
        missingScalingResult(check.claimExcerpt,resultCitations(check.field),evidenceTexts,true,check.evidenceQuote))) {
      check.grounded=false;
      check.verdict="unsupported";
      check.evidenceQuote="";
    }
  }
  const reason = cleanText(draft.reason, 900);
  const coverageScore = boundedScore(draft.coverageScore);
  const minimumCoverageScore = Math.max(0, Math.min(100, Math.round(options.minimumCoverageScore ?? 90)));
  const groundedFields = new Set(claimChecks.filter((item) => item.grounded).map((item) => item.field));
  const requiredFields = options.requiredFields?.length
    ? options.requiredFields.filter((field) => allowedFields.has(field))
    : Array.from(allowedFields);
  const uncoveredFields = options.requireAllFields
    ? requiredFields.filter(field => !supportedFields.includes(field) || !groundedFields.has(field))
    : [];
  // The audit can paraphrase or omit a number. Verify the bilingual
  // text that will actually be published, including preserved fields of
  // sparse corrections. Personal reading advice is not a paper fact.
  const ungroundedNumbers = options.factDraft ? factFields.filter(field=>{
    if (!requiredFields.includes(field)) return false;
    const zh=options.factDraft?.[`${field}Zh`] || "", en=options.factDraft?.[`${field}En`] || "";
    const sentences=contextsByField.get(field) || [];
    const passages=citedByField.get(field)||[];
    const readings=numberedEvidence?measurementsByField.get(field)||[]:sentences;
    return !supportedBilingualMeasurements(zh,en,passages) ||
      ((!numberedEvidence || readings.some(t=>!passages.includes(t))) &&
        (!supportedErrorBars(zh,readings) || !supportedErrorBars(en,readings)));
  }) : [];
  const reversed = options.factDraft ? factFields.filter(field =>
    requiredFields.includes(field) && (["Zh","En"] as const).some(lang =>
      reversesFinding(options.factDraft?.[`${field}${lang}`] || "", citedByField.get(field) || []))
  ) : [];
  const overstated = options.factDraft ? factFields.filter(field =>
    requiredFields.includes(field) && (["Zh","En"] as const).some(lang =>
      overstates(options.factDraft?.[`${field}${lang}`] || "", contextsByField.get(field) || []))
  ) : [];
  const simulated = options.factDraft ? factFields.filter(field =>
    requiredFields.includes(field) && (["Zh","En"] as const).some(lang =>
      observationConflict(abstractText,options.factDraft?.[`${field}${lang}`] || "", citedByField.get(field) || []))
  ) : [];
  const misattributed = options.factDraft ? factFields.filter(field =>
    requiredFields.includes(field) && (["Zh","En"] as const).some(lang =>
      physicalConflict(options.factDraft?.[`${field}${lang}`] || "", contextsByField.get(field) || []) ||
      missingScalingResult(options.factDraft?.[`${field}${lang}`] || "",resultCitations(field),evidenceTexts,true) ||
      missingQuantumResult(options.factDraft?.[`${field}${lang}`] || "",
        resultCitations(field),abstractText,true,evidenceTexts) ||
      expansionMeasurementConflict(options.factDraft?.[`${field}${lang}`] || "", quotesByField.get(field) || [], abstractText))
  ) : [];
  const confusedMethods = options.factDraft ? factFields.filter(field =>
    requiredFields.includes(field) && (["Zh","En"] as const).some(lang =>
      methodConflict(abstractText,options.factDraft?.[`${field}${lang}`] || "", contextsByField.get(field) || []))
  ) : [];
  const confusedBounds = options.factDraft ? factFields.filter(field =>
    requiredFields.includes(field) && (["Zh","En"] as const).some(lang =>
      boundConflict(abstractText,options.factDraft?.[`${field}${lang}`] || "", contextsByField.get(field) || []) ||
      droppedBoundQualification(options.factDraft?.[`${field}${lang}`] || "", contextsByField.get(field) || []))
  ) : [];
  const unsupportedCoverage = options.factDraft && coverageConflict ? factFields.filter(field =>
    requiredFields.includes(field) && (["Zh","En"] as const).some(lang =>
      coverageConflict(options.factDraft?.[`${field}${lang}`] || "",resultCitations(field)))
  ) : [];
  const allFieldsCovered = !unsupportedCoverage.length && !overstated.length && !confusedMethods.length && !confusedBounds.length && uncoveredFields.length === 0 && ungroundedNumbers.length === 0 && !reversed.length && !simulated.length && !misattributed.length;
  // One grounded item never cancels an unsupported or malformed sibling,
  // even if both checks concern the same field or the list was oversized.
  const invalidChecks = submitted.length !== claimChecks.length || claimChecks.some(item => !item.grounded);
  const clean = !invalidChecks && unsupportedFields.length === 0 && overstatements.length === 0 && contradictionRisks.length === 0
    && claimChecks.some((item) => item.grounded) && allFieldsCovered;
  const verdict: EvidenceVerificationVerdict = requestedVerdict === "verified" && (!clean || coverageScore < minimumCoverageScore)
    ? "revise" : requestedVerdict;
  return {
    verdict,
    gateFailures: [
      ...(requestedVerdict !== "verified" ? [`verifier verdict: ${requestedVerdict}`] : []),
      ...(coverageScore < minimumCoverageScore ? [`coverage ${coverageScore} below ${minimumCoverageScore}`] : []),
      ...(uncoveredFields.length ? ["missing grounded coverage: " + uncoveredFields.join(", ")] : []),
      ...(ungroundedNumbers.length ? ["unsupported or inconsistent measurements in: " + ungroundedNumbers.join(", ")] : []),
      ...(unsupportedCoverage.length ? ["unsupported coverage or density ratio assumption in: " + unsupportedCoverage.join(", ")] : []),
      ...(confusedMethods.length ? ["unsupported use of method or convergence result in: " + confusedMethods.join(", ")] : []),
      ...(confusedBounds.length ? ["unsupported algorithm or bound in: " + confusedBounds.join(", ")] : []),
      ...(reversed.length ? ["unsupported detection or non-detection in: " + reversed.join(", ")] : []),
      ...(misattributed.length ? ["unsupported measurement or attribution in: " + misattributed.join(", ")] : []),
      ...(overstated.length ? ["uncertain observation presented as established in: " + overstated.join(", ")] : []),
      ...(simulated.length ? ["simulated evidence or measurement capability presented as observed data in: " + simulated.join(", ")] : []),
      ...(!groundedFields.size ? ["no grounded claim checks"] : []),
      ...(invalidChecks ? ["unsupported, unlinked or incomplete claim checks"] : []),
      ...(unsupportedFields.length ? ["unsupported fields: " + unsupportedFields.join(", ")] : []),
      ...(overstatements.length ? ["unresolved overstatement"] : []),
      ...(contradictionRisks.length ? ["unresolved contradiction risk"] : []),
    ],
    coverageScore,
    supportedFields,
    unsupportedFields,
    overstatements,
    contradictionRisks,
    supportedEvidenceIds,
    claimChecks,
    reason,
    clean: verdict === "verified" && clean && coverageScore >= minimumCoverageScore,
  };
}

export function resolvedEvidenceVerificationStatus(input: {
  initial: ReturnType<typeof sanitizeEvidenceVerificationDraft>;
  revised?: ReturnType<typeof sanitizeEvidenceVerificationDraft> | null;
}) : EvidenceVerificationStatus {
  if (input.initial.clean) return "verified";
  if (input.revised?.clean) return "revised";
  return "degraded";
}

export function evidenceVerificationReport(input: {
  initial: ReturnType<typeof sanitizeEvidenceVerificationDraft>;
  revised?: ReturnType<typeof sanitizeEvidenceVerificationDraft> | null;
}) {
  const status = resolvedEvidenceVerificationStatus(input);
  const final = input.revised ?? input.initial;
  return {
    status,
    coverageScore: final.coverageScore,
    supportedFields: final.supportedFields,
    supportedEvidenceIds: final.supportedEvidenceIds,
    claimChecks: final.claimChecks,
    unsupportedFields: final.unsupportedFields,
    overstatements: final.overstatements,
    contradictionRisks: final.contradictionRisks,
    reason: final.reason,
    initial: input.initial,
    revised: input.revised || null,
  };
}

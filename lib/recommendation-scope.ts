import {splitsNumber} from "./discovery/evidence-numbers.ts";
import {missingScalingResult} from "./discovery/scaling-evidence.ts";
import {missingQuantumResult} from "./discovery/quantum-evidence.ts";
import {expansionMeasurementConflict} from "./discovery/expansion-measurement.ts";
import {coverageGuard, coverageTarget} from "./discovery/coverage-evidence.ts";
import {secondaryDepthRequest, secondaryDepthEvidence, setupPrecedesDepth} from "./discovery/secondary-eclipse.ts";
import {requestedSpectralDrift, driftRequirement, supportsSpectralDrift} from "./discovery/observed-drift.ts";
import { estimateCriterion, requestsUniformEstimate, supportsUniformEstimate } from "./discovery/robust-estimator.ts";
import {observationConfidence} from "./discovery/observation-confidence.ts";
import { missingLifetimeResult } from "./discovery/lifetime-result.ts";
import { missingMatrixGuarantee, missingDeliveryBound } from "./discovery/result-requirements.ts";
import { methodConflict } from "./discovery/method-attribution.ts";
import { requestsTrackingResult, supportsTrackingResult, trackingFactRules } from "./discovery/gradient-tracking.ts";
import { requestsForestMeasurement, supportsForestMeasurement } from "./discovery/forest-measurement.ts";
import { pulsarRequirement, supportsPulsarResult } from "./discovery/pulsar-observation.ts";
import { referenceOnly } from "./discovery/evidence-locator.ts";
import { measurementConflict } from "./discovery/measurement-attribution.ts";
import { requestedBound, requestsBothBounds } from "./discovery/bound-direction.ts";
import { boundConflict } from "./discovery/algorithm-bounds.ts";
import { answersBoundRequest, boundQuestion, matchingCondition, matchingRegime, requestsBoundResult } from "./discovery/bound-answers.ts";
import { observationConflict } from "./discovery/observation-source.ts";
import { findingRequirement, nullFindingGuard } from "./discovery/null-finding.ts";
import { supportsApproximation } from "./discovery/approximation-result.ts";
import { citedBlockProof } from "./discovery/algorithm-proof.ts";
import { prepareDirectMeasurement } from "./direct-measurement.ts";
import { comparisonOfInterest, currentClaim, established, sentences, usesMethod, opposingHemisphere, proxyIsInput, reconstructionOutcome } from "./discovery/statement-context.ts";
import { citationContext } from "./discovery/citation-context.ts";
import { storageApparatus, storageParameterValue } from "./discovery/storage-frequency.ts";
import { cavityExperimentScope, comparableScopeText, comparesQubit, hasDifferentEncoding, principalScopeMatch, sharedCacheScope, sharedLinkScope, worstCaseEvidence } from "./discovery/scope-concepts.ts";
import { summerReconstruction, requestedSummer, seasonalText } from "./discovery/reconstruction-target.ts";
import { boundEvidenceRequest, positiveResearchScope, requiredScopeClauses } from "./discovery/scope-language.ts";
import { coversRequestedDates, durationText, reconstructionSpan, withoutCalendarYears } from "./discovery/reconstruction-values.ts";
export { requiredScopeClauses, reconstructionSpan };

type EvidenceUnit = {id:string; text:string;sourceUrl?:string; sourceDoi?:string;tableRow?:true};

export function requiredReconstructionYears(scope:string) {
  const target=durationText(withoutCalendarYears(seasonalText(comparableScopeText(positiveResearchScope(scope)))));
  if (!/重建|reconstruct/iu.test(target) || /千年(?:内|间|中)发生|events? (?:in|during|within)/iu.test(target)) return 0;
  const longer=target.match(/(?:超过|多于|长于|more than|longer than|(?<![=])>(?!=))\s*(\d[\d,]*)\s*[- ]?(?:年|years?)/iu);
  if(longer && !/(?:不|未)$|(?:no|not)\s*$/iu.test(target.slice(0,longer.index)))return Number(longer[1].replaceAll(",",""))+1;
  const explicit=target.match(/(?:至少|不低于|不少于|覆盖|跨越|过去|最近|over the (?:past|last)|spanning|at least|covering|minimum of|no (?:fewer|less) than|>=|≥)\s*(\d[\d,]*)\s*[- ]?(?:年|years?)/iu)
    || target.match(/(?:^|\s)(\d[\d,]{2,})[- ](?:years?|yrs?)[- ](?:(?:long|summer|M?JJ(?:AS?)?|JAS?|temperature|mean|air) ){0,5}reconstruction\b/iu)
    || target.match(/(\d[\d,]{2,})\s*年以上/iu)
    || target.match(/(\d[\d,]{2,})\s*年的?\s*(?:夏季|M?JJ(?:AS?)?|JAS?)?\s*(?:平均)?(?:气温|温度)重建/iu);
  if (explicit) return Number(explicit[1].replaceAll(",",""));
  return /(?:过去|近|覆盖|跨越|至少)(?:一|1)?千年|千年\s*(?:夏季|M?JJ(?:AS?)?|JAS?)?\s*(?:平均)?(?:气温|温度)重建|(?:last|past|entire|full|at least a)\s+millennium|millenni(?:um|al)[- ](?:length|long)/iu.test(target)?1000:0;
}

function supportsCavityExperiment(scope:string,facts:string,abstract:string,storageFrequency:boolean,criterion?:string) {
  const request=criterion || scope;
  const measured = sentences(facts).filter(s=>usesMethod(s) &&
    !/\bsimulat|\bnumerical|post[- ]?select|conditioned on|theoretical|仿真|模拟|后选择|理论预测/iu.test(s)).join(". ");
  // Attributes of a transmon, readout circuit or control pulse are not
  // attributes of the oscillator storing the logical state.
  const hardware=sentences(measured).map(storageApparatus);
  const apparatus = !/superconduct|超导/iu.test(request) || hardware.some(v=>v.superconducting);
  const microwave = !/microwave|微波/iu.test(request) || storageFrequency || hardware.some(v=>v.microwave);
  const encoding = /(?:bosonic|binomial|GKP|Gottesman|cat[- ]code|Fock|photon.number|oscillator|玻色|二项码|猫码|光子数)/iu.test(measured);
  const experiment=/\b(?:implemented|implement|experimentally|measured|experiment|realized|realization|in our device|we demonstrate|our device)\b|实测|实验|实现了/iu.test(measured);
  const corrected=sentences(measured).some(s=>/error[- ]correct(?:ion|ing)|\bQEC\b|纠错/iu.test(s) &&
    !/\b(?:toward[s]?|(?:enable|for) future|(?:for |of )?potential|without|propos\w*|plan\w*).{0,55}(?:error[- ]correct|QEC)|(?:未来|尚未|未做|未执行|未实施|不做).{0,10}纠错/iu.test(s));
  const mixed=hasDifferentEncoding(scope,facts+" "+abstract);
  const comparison=sentences(facts).some(s=>established(s) && comparisonOfInterest(s) && (!mixed || comparesQubit(s)) &&
    !/simulat|numerical|post[- ]?select|conditioned on|projected|expected|hypothetical|forecast|predicted|anticipated|can be extended|would|模拟|仿真|后选择/iu.test(s) &&
    !/\b(?:without (?:ever |directly )?(?:measuring|comparing|assessing)|discard(?:ing|ed)? (?:runs|trials|events)|(?:only|solely) (?:in|for|on) (?:the )?selected (?:runs|trials|shots)|(?:ancillary|ancilla|auxiliary) qubit (?:shows?|achieves?|has)|for (?:the )?(?:bare|physical) (?:oscillator|qubit) (?:alone|only))\b|仅在筛选后|剔除.{0,12}试次/iu.test(s) &&
    !/(?:physical|ancilla|auxiliary|transmon|readout|control) (?:qubit )?(?:lifetime|error rate) (?:gain|improve|increase|reduc|decrease|extend)|辅助比特寿命提升/iu.test(s) &&
    /lifetime|logical (?:error|relaxation)|error rate|coherence time|寿命|错误率/iu.test(s) &&
    /\b(?:surpass|beyond|exceed|longer|shorter than|higher (?:logical )?error rate|(?:logical )?error rate (?:was |is )?higher than|lower|gain|reduc|improv|extend|compar|increase|decrease|break[- ]?even)|\d\s*(?:%|times|fold|×)|提高|降低|超过|延长|相比/iu.test(s));
  // A storage parameter cannot be used in place of an experimental outcome.
  // Split criteria can cite the setup and the comparison separately.
  if (criterion) return apparatus && microwave &&
    (!/bosonic|encoding|encoded|玻色|编码/iu.test(criterion) || encoding) &&
    (!/error[- ]correct|\bQEC\b|纠错/iu.test(criterion) || corrected) &&
    (!/lifetime|error rate|logical error|coherence time|break[- ]?even|寿命|错误率/iu.test(criterion) || comparison);
  if (/simulat|numerical|post[- ]?select|模拟|仿真|后选择/iu.test(facts+" "+abstract) &&
      !/experimentally (?:measure|demonstrate|implement|achieve)|(?:measured|unconditional) (?:logical )?(?:error|lifetime|gain)|实测(?:逻辑|寿命)|无条件纠错/iu.test(measured)) return false;
  return apparatus && microwave && encoding && experiment && corrected && comparison &&
    /logical (?:qubit|state|error|lifetime)|encoded (?:qubit|state)|逻辑(?:量子)?(?:比特|态|错误|寿命)/iu.test(measured);
}

// Metric definitions can identify which load was measured. They cannot on
// their own establish an achievable scheme or a converse.
function reportsDeliveryResult(text:string) {
  const definition = /\b(?:we (?:call|define|say that)|(?:is|are) (?:called|said to be|termed|defined (?:as|by))|(?:achievable|attainable) (?:if|when|whenever|provided|iff)|definition of)\b|定义为|称.{0,28}为可达/iu;
  const restricted = /\b(?:only (?:for )?(?:a )?(?:single|particular|fixed|one)|(?:for|on) (?:only )?(?:one|a single|a particular|a fixed)(?: (?:very )?popular)?) (?:request|demand)\b|仅(?:限|针对|对).{0,10}(?:单个|一种|特定)(?:请求|需求)/iu;
  const background = /\b(?:prior|previous|existing|earlier|known) (?:achievable |converse |worst-case |delivery |rate )*(?:bounds?|results?|guarantees?)\b|已有(?:结论|结果|上界|下界)/iu;
  if (definition.test(text) || restricted.test(text) || background.test(text.split(/\b(?:than|compared (?:to|with))\b/iu)[0])) return false;
  const asserted = /\b(?:prov(?:e[sd]?|ing)|deriv(?:e[sd]?|ing)|obtain(?:s|ed|ing)?|establish(?:es|ed|ing)?|demonstrate[sd]?|show(?:s|n)?|attain(?:s|ed)?|achiev(?:e[sd]?|ing)|matches?|we (?:present|give|provide|propose))\b|(?:证明|导出|给出|实现|达到了?|建立|得到)/iu;
  const quantitative = /\b(?:at most|at least|within a (?:constant |multiplicative )?factor|(?:is|are) (?:upper |lower )?bounded|(?:rate|load|bound) (?:equals?|holds?|is \d)|must satisfy|(?:is|are) achievable (?:for|by|under)|(?:upper|lower) bound holds)\b|(?:至多|至少|不超过|不低于|界为)/iu;
  // Theorem labels and assumptions such as N ≥ K do not state an outcome.
  // Only a complete expression *after* the claimed quantity counts on its own.
  const expression = /\b(?:load|rate|trade[- ]?off|bound)(?:[- ]memory)?(?: trade[- ]?off)?(?: points?)?\s+(?:is|are|equals?)\s+\\\(([\s\S]{1,450}?)\\\)/iu.exec(text)?.[1];
  const equation = expression && /(?:[=≤≥]|\\(?:leq?|geq?)\b)\s*[^=\s]/u.test(expression);
  return asserted.test(text) || quantitative.test(text) || Boolean(equation);
}

const deliveryGoal = /\b(?:(?:goal|aim|objective|purpose) (?:is|was) to|(?:aims?|seek|seeks|wish|want) to|we ask whether)\b|目标是|旨在|希望(?:证明|求得)/iu;

function deliveryClaims(facts:string) {
  return comparableScopeText(facts).split(/[;；。!?！？]|\.(?=\s|$)/u).map(s=>currentClaim(s.trim()))
    .filter(s=>established(s) && !deliveryGoal.test(s) && !/\b(?:average|empirical|simulation\w*|no bound|no guarantee|without (?:a |any )?(?:bound|proof|guarantee)|(?:was|is|has been) (?:shown|proved|established) in|known to|do(?:es)? not (?:provide|prove|establish|achieve)|left open)\b|\bexpected (?:delivery |transmission )?(?:load|rate)|平均|仿真|已有研究/iu.test(s));
}

function supportsSharedDelivery(facts:string,criterion?:string) {
  const current=sentences(facts).filter(usesMethod).join(". ");
  const linkStatements=current.split(/\b(?:instead of|rather than|without|not|no)\s+(?=(?:one |a |the )?(?:common|shared|single) (?:broadcast |multicast )?(?:link|channel))|(?:并非|而非|不含|没有)(?=一条|共享)/iu)[0];
  const link=/(?:common|shared|single|one|same) (?:noiseless |error-free |broadcast |multicast |shared ){0,3}(?:link|message|channel|broadcast)|(?:server|transmitter) (?:sends|broadcasts) (?:one|a single|a common)|(?:let .{1,44}denote the broadcast.{0,100}the server uses a delivery function)|共享(?:广播)?(?:链路|信道)|一条广播/iu.test(linkStatements);
  const eligible=deliveryClaims(facts);
  const result=eligible.some(s=>reportsDeliveryResult(s) &&
    !/\b(?:experiments?|simulations?|numerical (?:results|studies)|data) (?:suggest|indicate|support)|(?:数值结果|实验)表明/iu.test(s) &&
    /(?:achiev|bound|converse|order[- ]optimal|optimal (?:scheme|rate|load)|at most|at least|可达|上界|下界|逆界)/iu.test(s) &&
    /(?:\brate\b|load|delivery|trade[- ]?off|scheme|传输|负载|速率|方案)/iu.test(s) &&
    !/cache (?:at most|at least) .{0,20}files|aims? at|remain(?:s)? (?:open|unknown)/iu.test(s));
  const bound=result && eligible.some(s=>worstCaseEvidence(s) && /rate|load|delivery|transmission|transmitted (?:files|packets|bits)|demand|负载|速率|传输/iu.test(s));
  if (criterion) return (!sharedLinkScope(criterion)||link) && (!worstCaseEvidence(criterion)||bound);
  return link && bound &&
    /(?:memory|cache (?:size|capacity)|cache.{0,28}files|缓存|内存)/iu.test(current)
    && !/no server transmission|without (?:any )?server transmission|orthogonal local broadcasts?|无服务器传输/iu.test(facts);
}

type Citation = {evidenceId:string;quote:string;sourceUrl?:string;sourceDoi?:string;context?:string};
function checkedCitation(value:unknown,units:EvidenceUnit[]):Citation|null {
  const c=value as Partial<Citation>|undefined;
  const quote=typeof c?.quote==="string"?c.quote.trim():"";
  const unit=units.find(u=>u.id===c?.evidenceId);
  // A repeated fragment cannot locate which sentence made the claim. Asking
  // for more context is safer than silently using its first occurrence.
  if (!unit || quote.length<8 || quote.length>260 || !unit.text.includes(quote) || splitsNumber(unit.text,quote) ||
      unit.text.indexOf(quote)!==unit.text.lastIndexOf(quote) || referenceOnly(quote) ||
      /^(?:in this (?:paper|study|work)|we (?:present|propose|show|investigate)|本研究的主要目的)[, .。]*$/iu.test(quote)) return null;
  const context=citationContext(unit.text,quote);
  return {evidenceId:unit.id,quote,...(context?{context}:{}),...(unit.sourceUrl?{sourceUrl:unit.sourceUrl}:{}),
    ...(unit.sourceUrl&&unit.sourceDoi?{sourceDoi:unit.sourceDoi}:{})};
}

// Abstract units are transport chunks of up to 900 characters. A quote in the
// first sentence cannot stand for a result several sentences further down.
const formalStatement=/^(?:Theorem|Corollary|Proposition|Lemma)\s/iu;
function citedSentence(citation:Citation,units:EvidenceUnit[]) {
  const unit=units.find(u=>u.id===citation.evidenceId)!;
  // Do not grant an entire theorem for a short quote. Restrict it to the
  // sentence it actually anchors and an immediately adjacent display.
  if (unit.sourceUrl && formalStatement.test(unit.text)) {
    if (!/\\(?:leq?|(?:var)?epsilon|times)(?![a-z])|bound|guarantee|converg|initiali[sz]|with probability/iu.test(citation.quote))
      return citation.quote;
    const offset=unit.text.indexOf(citation.quote);
    const before=unit.text.slice(0,offset).split(/(?<!\bi\.i\.d)\.(?=\s|$)/iu).at(-1) || "";
    const rest=unit.text.slice(offset+citation.quote.length);
    const end=/(?<!\bi\.i\.d)\.(?:\\[)\]])?(?=\s|$)/iu.exec(rest);
    const after=end?rest.slice(0,end.index+end[0].length):rest;
    const equation=rest.slice(after.length).match(/^\s+(\\\([\s\S]*?\\\)|\\\[[\s\S]*?\\\])/u)?.[1];
    return before+citation.quote+(equation?after.slice(0,end?.index)+" "+equation:after);
  }
  const offset=unit.text.indexOf(citation.quote);
  const boundary=/[;；。!?！？]|\.(?!\d)(?=\s|$)/u;
  const left=unit.text.slice(0,offset).split(boundary).at(-1) || "";
  const remaining=unit.text.slice(offset+citation.quote.length);
  // A citation ending at e.g. "0." in "0.68" did not reach the end
  // of this sentence. Read the real boundary from the source.
  const ends=/[;；。!?！？]$/u.test(citation.quote) ||
    citation.quote.endsWith(".") && (!remaining || /^\s/u.test(remaining));
  const right=ends?"":remaining.split(boundary)[0];
  return left+ citation.quote +right;
}

// Never expand a parameter or a TeX token into a delivery theorem. Long
// statements may need two quotes. Restore only covered, contiguous text
// from the same formal unit, regardless of the order supplied by a reviewer.
function deliveryExcerpts(citations:Citation[],units:EvidenceUnit[]) {
  const statements:string[]=[];
  const blocks=new Map<string,{start:number;end:number}[]>();
  for (const c of citations) {
    const unit=units.find(u=>u.id===c.evidenceId)!;
    if (!unit.sourceUrl || !formalStatement.test(unit.text)) {
      statements.push(citedSentence(c,units));
      continue;
    }
    const start=unit.text.indexOf(c.quote);
    const ranges=blocks.get(unit.id) || [];
    ranges.push({start,end:start+c.quote.length});
    blocks.set(unit.id,ranges);
  }
  for(const [id,ranges] of blocks) {
    const text=units.find(u=>u.id===id)!.text;
    let begin=0,end=0;
    for(const r of ranges.sort((a,b)=>a.start-b.start)) {
      if(r.start>end) {
        if(end) statements.push(text.slice(begin,end));
        begin=r.start;
      }
      end=Math.max(end,r.end);
    }
    statements.push(text.slice(begin,end));
  }
  return statements;
}

type CheckedCondition = Citation & {criterion:number;additionalEvidence?:Citation[]};

// The audit can split a result into several short quotations. Combine
// only located, overlapping or adjacent words in the same source unit.
// Never add even a one-word gap or turn the next sentence into the claim.
function boundQuotations(condition:CheckedCondition, units:EvidenceUnit[]) {
  const spans=[condition,...(condition.additionalEvidence || [])].map(c=>{
    const unit=units.find(u=>u.id===c.evidenceId)!;
    const start=unit.text.indexOf(c.quote);
    return {unit,start,end:start+c.quote.length,primary:c===condition};
  });
  const groups:typeof spans=[];
  for (const span of spans.sort((a,b)=>a.unit.id.localeCompare(b.unit.id)||a.start-b.start)) {
    const last=groups.at(-1);
    const text=span.unit.text;
    if (last?.unit===span.unit && (last.end>=span.start ||
        !text.slice(last.end,span.start).trim() && !/(?<!\bi\.i\.d|\be\.g|\bi\.e)[;；。！？!?.]$/iu.test(text.slice(0,last.end)))) {
      last.end=Math.max(last.end,span.end);
      last.primary ||= span.primary;
    } else groups.push(span);
  }
  return groups.sort((a,b)=>Number(b.primary)-Number(a.primary)).map(({unit,start,end})=>{
    const quote=unit.text.slice(start,end);
    const row=citedSentence({evidenceId:unit.id,quote},units);
    return {quote,row,unit,body:!!unit.sourceUrl};
  });
}

// Apply the same tests to the whole request and to each numbered
// condition. One condition can legitimately need several excerpts.
function planGaps(scope:string,criterion?:string) {
  const positive=criterion || scope;
  const climate=/重建|reconstruct/iu.test(scope);
  return {scope,positive,criterion,shared:sharedCacheScope(scope),climate,
    summer:climate ? requestedSummer(positive) : "",
    minimum:climate ? requiredReconstructionYears(positive) : 0,
    measurementGaps:prepareDirectMeasurement(positive)};
}

function evidenceGaps(plan:ReturnType<typeof planGaps>,checks:CheckedCondition[],units:EvidenceUnit[],all:string) {
  const failures:string[]=[];
  const {scope,positive,criterion,shared,summer,minimum,measurementGaps}=plan;
  const citations=checks.flatMap(c=>[c,...(c.additionalEvidence || [])]);
  const excerpts=shared ? deliveryExcerpts(citations,units) : citations.map(c=>citedSentence(c,units));
  const facts=comparableScopeText([...new Set(excerpts)].join(". "));
  if (missingMatrixGuarantee(positive,facts)) failures.push("Missing evidence for the requested matrix factorization or deterministic algorithm");
  if (missingDeliveryBound(positive,()=>deliveryClaims(facts).filter(reportsDeliveryResult))) failures.push("Missing a bound on the requested side of the delivery problem");
  if (/krylov|克雷洛夫/iu.test(scope)) {
    const linked=citedBlockProof(scope,units,citations);
    if (linked?.invalid) failures.push("The cited algorithm and its bound do not establish this request");
    if (/随机块|randomi[sz]ed[- ]block/iu.test(positive) && !linked?.block &&
        !/initiali[sz]ed with i\.i\.d\..{0,50}(?:mathcal\{N\}|Gaussian).{0,25}matrix.{0,50}\\times\s*[a-z\\]/iu.test(facts) &&
        !sentences(facts).some(s=>usesMethod(s) &&
          /randomi[sz]ed block[- ]krylov|random (?:starting |initial )?block|(?:Gaussian|random) (?:matrix|block|vectors).{0,65}(?:start|initial|krylov)|(?:start|initial|block krylov).{0,65}(?:Gaussian|random) (?:matrix|block|vectors)|随机块/iu.test(s)))
      failures.push("No evidence for randomized block iteration");
    if (!supportsApproximation(positive,sentences(facts).filter(established),linked?.rate)) failures.push("Missing a demonstrated relative error bound or convergence result");
  }
  if (plan.climate) {
    const width=/树轮宽度|ring[- ]width/iu.test(positive), density=/木材密度|晚材密度|wood density/iu.test(positive);
    const evidence=sentences(facts).filter(s=>usesMethod(s)&&reconstructionOutcome(s));
    if (opposingHemisphere(positive,evidence)) failures.push("The reconstruction covers a different hemisphere");
    const proxies=evidence.filter(proxyIsInput).filter(s=>!/\b(?:simulated|synthetic|artificial) (?:tree[- ]ring|ring[- ]width|wood density)|模拟(?:的)?树轮/iu.test(s)).map(s=>s.split(/\b(?:not|instead of|rather than|without)\s+(?:using |the )?(?=(?:tree[- ]|ring[- ]|latewood|wood density|earlywood|TRW|MXD))|(?:而非|不含|并非)(?=树轮|木材密度|晚材密度)/iu)[0]).join(" ");
    const hasWidth=/ring[- ]width|\bTRW\b|树轮宽度/iu.test(proxies);
    const hasDensity=/(?:wood|latewood|earlywood) densit|\bMXD\b|木材密度|晚材密度/iu.test(proxies);
    const alternative=width && density && /(?:或|\bor\b)/iu.test(positive);
    if (alternative ? !(hasWidth || hasDensity) : (width && !hasWidth || density && !hasDensity))
      failures.push("No evidence for the requested tree-ring proxy");
    if (summer && !evidence.some(s=>established(s)&&summerReconstruction(s,summer)))
      failures.push(summer==="summer" ? "No evidence for reconstructed summer temperatures" :
        "No evidence for the requested reconstruction months");
    if (/temperatures?|气温|温度|夏温/iu.test(scope) && !coversRequestedDates(positive,facts,summer))
      failures.push("Missing evidence for the requested reconstruction interval");
    if (minimum) {
      const abstractSpan=reconstructionSpan(all);
      if (reconstructionSpan(facts,summer)<minimum || (abstractSpan>0 && abstractSpan<minimum))
        failures.push("Missing evidence for a reconstruction spanning "+minimum+" years");
    }
  }
  if (cavityExperimentScope(scope)) {
    const frequency=citations.some(c=>{
      const row=units.find(u=>u.id===c.evidenceId&&u.sourceUrl&&u.tableRow);
      const value=row&&storageParameterValue(row.text);
      return value&&c.quote.includes(value);
    });
    if (!supportsCavityExperiment(scope,facts,all,frequency,criterion)) failures.push("Missing a measured comparison after physical error correction");
  }
  if (shared && !supportsSharedDelivery(facts,criterion)) failures.push("Missing a shared-link worst-case delivery guarantee");
  failures.push(...measurementGaps(facts,all));
  return failures;
}

// A standalone topic need not add a mandatory space condition. Assigning a
// specific question always requires a located citation, even for a short topic.
export function evidenceCriteria(scope:string,question=false) {
  const required=requiredScopeClauses(scope);
  if (required.length || !question) return required;
  const topic=positiveResearchScope(scope).trim();
  return topic ? [topic] : [];
}

export function resultFactRules(scopes:string[]) {
  const questions=scopes.filter(Boolean).flatMap(s=>[s,...requiredScopeClauses(s)]);
  const rules=trackingFactRules(questions);
  if (questions.some(requestsForestMeasurement)) rules.push(
    "For Lyman alpha forest BAO measurements, quote the forest sample and this study's distance or expansion result. Cite both statements, using additionalEvidence when needed. A correlation, BAO scale precision alone, a simulation, a forecast or a value from a different sample cannot answer that measurement question."
  );
  if (questions.some(pulsarRequirement)) rules.push(
    "For Hellings-Downs correlations or a confident background detection, cite the pulsar timing data and the measured result. Use additionalEvidence for the sample if needed. An assumed pattern, synthetic recovery or a previous report cannot establish an observational finding. An angular match alone does not establish a confident detection."
  );
  return rules;
}

export function checkScopeEvidence(scope = "", data:unknown, units:EvidenceUnit[], title="", question=false) {
  return prepareScopeEvidence(scope,question).check(data,units,title);
}

// Reuse only the request within a single read. Every paper still gets
// its own source units, citation checks and independent failure list.
export function prepareScopeEvidence(scope:string,question=false) {
  const clauses=evidenceCriteria(scope,question);
  const {focus,excluded}=boundEvidenceRequest(clauses,scope);
  const required=clauses.join(" ");
  const uniformEstimate=requestsUniformEstimate(focus);
  const spectralDrift=requestedSpectralDrift(focus,required);
  const depthRequest=secondaryDepthRequest(focus);
  const viscosity=/[黏粘]|viscos/iu.test(focus);
  const positive=clauses.length ? comparableScopeText(focus) : "";
  const excludedSide=excluded.find(Boolean);
  const boundFocus=boundQuestion(focus);
  const needsBound=(excludedSide || requestsBoundResult(boundFocus)) && (requestedBound(boundFocus) || requestsBothBounds(boundFocus));
  const overall=positive ? planGaps(positive) : undefined;
  const requests=clauses.map((clause,index)=>{
    const requested=excluded[index]?"":positiveResearchScope(clause);
    const criterion=clauses.length>1 ? comparableScopeText(requested) : "";
    const estimate=requestsUniformEstimate(requested) || uniformEstimate && estimateCriterion(requested);
    const directional=needsBound && (requestedBound(boundQuestion(requested)) || requestsBothBounds(boundQuestion(requested)));
    return {clause,requested,estimate,directional,pulsar:pulsarRequirement(requested),forest:requestsForestMeasurement(requested),tracking:requestsTrackingResult(requested),
      matching:matchingCondition(focus,requested),coverage:coverageTarget(requested),excluded:excluded[index],finding:findingRequirement(requested),
      plan:criterion ? planGaps(positive,criterion) : undefined} as const;
  });
  // A requirement spanning clauses needs a complete set of quotations in
  // one check. When a clause already asks for that result, only citations
  // assigned to that clause can satisfy it.
  const forestResult=clauses.length>0 && !requests.some(r=>r.forest) && requestsForestMeasurement(focus);
  const pulsarResult=clauses.length && !requests.some(r=>r.pulsar) ? pulsarRequirement(focus) : undefined;
  const trackResult=clauses.length>0 && !requests.some(r=>r.tracking) && requestsTrackingResult(focus);
  function check(data:unknown,units:EvidenceUnit[],title="") {
    const checks=Array.isArray(data)?data:[];
    const failures:string[]=[];
    const accepted:CheckedCondition[]=[];
    for (const [index,clause] of clauses.entries()) {
      const matches=checks.filter(c=>c?.criterion===index+1);
      const c=matches[0];
      const primary=checkedCitation(c,units);
      const extra=Array.isArray(c?.additionalEvidence)?c.additionalEvidence.map((v:unknown)=>checkedCitation(v,units)):[];
      if (matches.length!==1 || c?.verdict!=="supported" || !primary || extra.length>4 || extra.includes(null) ||
          c.additionalEvidence!==undefined && !Array.isArray(c.additionalEvidence)) {
        failures.push(clause);
      } else accepted.push({criterion:index+1,...primary,...(extra.length?{additionalEvidence:extra}:{})});
    }
    const abstract = units.filter(u=>!u.sourceUrl).map(u=>u.text).join(" ");
    const coverageConflict=coverageGuard(units.map(u=>u.text));
    if (depthRequest) {
      for (const condition of accepted) {
        const extra=condition.additionalEvidence;
        if (extra?.length!==1 || extra[0].evidenceId!==condition.evidenceId) continue;
        if (!setupPrecedesDepth(focus,abstract,boundQuotations(condition,units))) continue;
        const setup={quote:condition.quote,evidenceId:condition.evidenceId};
        condition.quote=extra[0].quote;
        condition.additionalEvidence=[setup];
      }
    }
    const all=comparableScopeText(abstract);
    if (principalScopeMatch(focus,title,all)===false) failures.push("Evidence does not establish the requested method and primary outcome");
    const reversesFinding = nullFindingGuard(abstract);
    const overstates = observationConfidence(abstract);
    const cited = new Map<CheckedCondition,ReturnType<typeof boundQuotations>>();
    const passages = (condition:CheckedCondition) => {
      let found=cited.get(condition);
      if (!found) {
        found=boundQuotations(condition,units);
        cited.set(condition,found);
      }
      return found;
    };
    for (const condition of accepted) {
      const excerpts = [condition, ...(condition.additionalEvidence || [])].map(c => citedSentence(c,units));
      const {clause,requested,excluded,estimate,directional,finding,forest,tracking,pulsar}=requests[condition.criterion-1];
      if (excluded || directional) {
        const [result,...extra]=passages(condition);
        const support=extra.filter(c=>!result.body && !c.body && established(c.row)).map(c=>c.quote);
        if (!established(result.row) || !matchingRegime(required,result.quote,support) || !answersBoundRequest(result.body ? "" : abstract,boundFocus,result.row,result.quote,support,excluded||excludedSide))
          failures.push("Criterion "+condition.criterion+": a direct result in the requested bound direction is missing");
      }
      if (missingScalingResult(requested,passages(condition),units.filter(u=>!u.sourceUrl).map(u=>u.text)))
        failures.push("Criterion "+condition.criterion+": cite the code, channel and scaling exponent bound or estimate together");
      if (missingQuantumResult(requested,passages(condition),abstract,false,units.filter(u=>!u.sourceUrl).map(u=>u.text)))
        failures.push("Criterion "+condition.criterion+": cite the measured observable and experimental conditions for this result");
      const matches=requests[condition.criterion-1].matching;
      if (matches && !passages(condition).some(c=>established(c.row) && matches(c.quote,c.row)))
        failures.push("Criterion "+condition.criterion+": cite the matching result with its approximation factor and stream conditions");
      const covers=requests[condition.criterion-1].coverage;
      if (covers && !covers(abstract,passages(condition)))
        failures.push("Criterion "+condition.criterion+": cite the finite-sample coverage result for weighted conformal prediction under covariate shift");
      if (coverageConflict?.(requested,passages(condition),"request"))
        failures.push("Criterion "+condition.criterion+": cite the finite-sample coverage result with its density-ratio condition");
      if (secondaryDepthRequest(requested) && !secondaryDepthEvidence(requested,abstract,passages(condition)))
        failures.push("Criterion "+condition.criterion+": cite the measured eclipse depth or its limit from the requested observations");
      if (viscosity && expansionMeasurementConflict(requested,passages(condition).map(c=>({quote:c.quote,text:c.row})),abstract))
        failures.push("Criterion "+condition.criterion+": cite a measurement of the requested viscosity from experimental expansion");
      if (spectralDrift && driftRequirement(requested) &&
          !supportsSpectralDrift(spectralDrift,abstract,passages(condition)))
        failures.push("Criterion "+condition.criterion+": cite the paper's measured redshift drift or empirical limit from the requested astronomical spectra");
      if (estimate && !supportsUniformEstimate(abstract,passages(condition),required))
        failures.push("Criterion "+condition.criterion+": the estimator and its independence of diffusion must be documented");
      if (missingLifetimeResult(requested,excerpts))
        failures.push("Criterion "+condition.criterion+": The stated logical lifetime or relative improvement is not supported");
      if (pulsar && !supportsPulsarResult(pulsar,passages(condition),abstract))
        failures.push("Criterion "+condition.criterion+": cite the pulsar timing observations and the reported result at the requested level of confidence");
      if (forest && !supportsForestMeasurement(requested,passages(condition),abstract))
        failures.push("Criterion "+condition.criterion+": the forest sample or measured distance or expansion result is unsupported");
      if (tracking && !supportsTrackingResult(requested,passages(condition)))
        failures.push("Criterion "+condition.criterion+": no convergence result for the requested asynchronous gradient tracking method");
      if (methodConflict(abstract, requested, excerpts))
        failures.push("Criterion "+condition.criterion+": the evidence conflicts with the requested method or convergence result");
      if (boundConflict(abstract, requested, excerpts))
        failures.push("Criterion "+condition.criterion+": the cited object, resource or bound does not establish the requested result");
      if (observationConflict(abstract, requested, excerpts, clause))
        failures.push("Criterion "+condition.criterion+": simulated data or a possible measurement cannot establish the requested observation");
      if (measurementConflict(requested, excerpts))
        failures.push("Criterion "+condition.criterion+": the citations do not establish the requested measurement by this study");
      if (overstates(requested, excerpts))
        failures.push("Criterion "+condition.criterion+": the observation is explicitly tentative or inconclusive");
      if (reversesFinding(finding, excerpts))
        failures.push("Criterion "+condition.criterion+": the cited result does not establish the requested detection or non-detection");
    }
    if (pulsarResult && !accepted.some(c=>requests[c.criterion-1].requested &&
        supportsPulsarResult(pulsarResult,passages(c),abstract)))
      failures.push("The citations do not establish the requested pulsar timing observation");
    if (forestResult && !accepted.some(c=>requests[c.criterion-1].requested &&
        supportsForestMeasurement(focus,passages(c),abstract)))
      failures.push("The citations do not link a Lyman alpha forest BAO measurement to a distance or expansion result");
    if (trackResult && !accepted.some(c=>requests[c.criterion-1].requested &&
        supportsTrackingResult(focus,passages(c))))
      failures.push("The citations do not establish convergence of the requested asynchronous gradient tracking method");
    if (depthRequest && clauses.length>1 && !accepted.some(c=>{
      const clause=requests[c.criterion-1].requested;
      return /secondary[- ]eclipse|次食/iu.test(clause) &&
        secondaryDepthEvidence(focus,abstract,passages(c));
    })) failures.push("The citations do not link the secondary eclipse depth to these observations");
    if (viscosity && clauses.length>1 && expansionMeasurementConflict(focus,accepted.flatMap(c=>
      passages(c).map(p=>({quote:p.quote,text:p.row}))),abstract))
      failures.push("The citations do not establish the requested experimental viscosity result");
    if (overall) failures.push(...evidenceGaps(overall,accepted,units,all));
    if (clauses.length>1 && !failures.length) {
      for (const check of accepted) {
        const clause=requests[check.criterion-1].plan;
        if (!clause) continue; // Exclusions still need their own verified quotations.
        const gaps=evidenceGaps(clause,[check],units,all);
        for (const gap of gaps) failures.push("Criterion "+check.criterion+": "+gap);
      }
    }
    return {passed:failures.length===0,criteria:[...clauses],checks:accepted,failures};
  }
  return {scope,criteria:[...clauses],check};
}

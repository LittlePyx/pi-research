import { directMeasurementGaps } from "./direct-measurement.ts";
import { absentResult, comparisonOfInterest, currentClaim, externalResult, opposingHemisphere, proxyIsInput, reconstructionOutcome } from "./discovery/statement-context.ts";
import { citationContext } from "./discovery/citation-context.ts";
import { microwaveFrequencyInText, storageParameterValue } from "./discovery/storage-frequency.ts";
import { cavityExperimentScope, comparableScopeText, principalScopeMatch, sharedCacheScope, worstCaseEvidence } from "./discovery/scope-concepts.ts";

type EvidenceUnit = {id:string; text:string;sourceUrl?:string; sourceDoi?:string;tableRow?:true};

export function requiredScopeClauses(scope = "") {
  if (!/(?:找|要求|重建|检出|探测到|测得|检测到|训练(?:时|中)|\b(?:unseen|detect(?:ions?|ed|ing)?)\b|排除|必须|给出|证明|通过|比较|测量|研究问题|实测|仅限|只要|不包括|不考虑|require|studies (?:of|that)|reconstruct|using|exclud|which|whether|how |must |measure|estimate|compare|至少|不少于|at least|minimum|only include|only studies|worst[- ]case|relative error|convergence guarantee|empirical evidence)/iu.test(scope)) return [];
  return [...new Set(scope.split(/(?:[。；;！？\n]|(?<!\b(?:e\.g|i\.e|al|vs|Dr|Prof))\.\s+(?=[A-Z])|[，,]\s*(?=(?:并|同时|排除|要求|给出|证明|优先|偏好|最好|prefer|excluding|and (?:give|report|provide|prove|measure))))/iu)
    .map(s=>s.trim()).filter(s=>s.length>=3 && !/^(?:优先|偏好|最好|prefer(?:ably|red)?\b)/iu.test(s)))];
}

export function requiredReconstructionYears(scope:string) {
  const target=requiredScopeClauses(scope).filter(s=>!/^(?:排除|excluding|exclude|不包括)/iu.test(s)).join(" ");
  if (!/重建|reconstruct/iu.test(target) || /千年(?:内|间|中)发生|events? (?:in|during|within)/iu.test(target)) return 0;
  const explicit=target.match(/(?:至少|覆盖|跨越|过去|over the (?:past|last)|spanning|at least|covering)\s*(\d[\d,]*)\s*[- ]?(?:年|years?)/iu);
  if (explicit) return Number(explicit[1].replaceAll(",",""));
  return /(?:过去|近|覆盖|跨越|至少)(?:一|1)?千年|(?:last|past|entire|full|at least a)\s+millennium|millennial[- ]length/iu.test(target)?1000:0;
}

function sentences(text:string) {
  return comparableScopeText(text).split(/[;；。!?！？]|\.(?=\s|$)|\b(?:whereas|while)\b/iu).map(currentClaim);
}

const speculative = /\b(?:prior (?:work|studies)|previous (?:studies|work|reconstructions?)|earlier (?:studies|work)|future (?:work|studies)|could|might|has been proposed|aim to|plan to|hypothetical|potential (?:for|to)|remain(?:s)? (?:unknown|open)|conjecture[sd]?)\b|先前研究|前人|有望|计划|未来工作/iu;

// A verbatim quotation can describe an absent method or an open problem.
// Keep tested null effects ("no improvement") distinct from missing evidence.
const absentMethod=/\b(?:(?:not|never) (?:use|employ|apply|assume|adopt|implement|perform|reconstruct|require|consider|involve)\b|(?:was|were|is|are) not (?:used|applied|assumed|implemented|performed|reconstructed)|without (?:using|performing|implementing|assuming|applying)|replace(?:s|d)? .{0,80} (?:by|with) |unlike (?:the |a )?(?:common|shared|single) (?:broadcast |multicast )?(?:link|channel))|(?:未|不|没有)(?:采用|使用|进行|实施|假设|重建)/iu;
const unresolved=/\b(?:unprov(?:en|ed)|unresolved|unestablished|unclear whether|(?:remains?|is|are) (?:still )?(?:unknown|open|unclear|unproved|needed|desirable|predicted|expected|anticipated|to be (?:proved|proven|shown|demonstrated))|(?:not|never) (?:been )?(?:prov(?:en?|ed)|obtained|shown|established|satisfy|achieve|derived|guaranteed)|yet to (?:be |show|prove)|hypothetical)\b|尚未证明|未能证明|仍未解决|尚不清楚|预测|有待(?:证实|证明)/iu;
const usesMethod=(s:string)=>!speculative.test(s)&&!absentMethod.test(s)&&!externalResult(s);
const established=(s:string)=>usesMethod(s)&&!unresolved.test(s)&&!absentResult(s);
const summerTemperature=/(?:summer|June[- ](?:to )?(?:August|September)|May[- ](?:to )?(?:August|September)|\bJJA\b|夏季|夏温).{0,50}(?:temperatur|气温|温度)|(?:气温|温度|temperature).{0,40}(?:summer|夏季|\bJJA\b)/iu;

// Count dates that belong to a reconstruction. An explicit interval takes
// precedence over loose descriptions of the era in the same passage.
export function reconstructionSpan(text:string,summerOnly=false) {
  let duration=0, interval=0;
  for (const clause of sentences(text)) {
    if (!/reconstruct|temperatures? (?:record|series|history|were extended back)|气温(?:序列|记录)|重建/iu.test(clause) ||
        !established(clause) || /model simulations?|simulated temperatures?|early observations?|no reconstruction|未重建/iu.test(clause)) continue;
    if (!reconstructionOutcome(clause) || (summerOnly && !summerTemperature.test(clause))) continue;
    const clean=clause.split(/(?:calibrat|instrumental (?:period|record)|(?:earlier|previous|prior) (?:studies|work|reconstruction)|校准|前人)/iu)[0];
    for (const m of clean.matchAll(/(?:AD\s*|CE\s*)?(\d{3,4})\s*(?:CE|AD|年)?\s*(?:-|to|through|until|至|到)\s*(?:AD\s*|CE\s*)?(\d{3,4})(?:\s*(?:CE|AD|年))?/giu)) {
      const start=Number(m[1]), end=Number(m[2]);
      if (start>0 && start<=end && end<=new Date().getUTCFullYear()+1) interval=Math.max(interval,end-start+1);
    }
    for (const m of clean.matchAll(/(?:over |past |last |spanning |covers? |length of )(\d[\d,]*)[- ](?:years?|yr)\b|(\d[\d,]*)[- ](?:year|yr)[- ](?:long )?(?:temperature |summer )?reconstruction|(?:过去|覆盖|跨越)(\d{3,5})年/giu))
      duration=Math.max(duration,Number((m[1]||m[2]||m[3]).replaceAll(",","")));
    if (/(?:past|last|full|entire) millennium\b|millenni(?:um|al)[- ]long|千年(?:气温|温度)重建/iu.test(clean)) duration=Math.max(duration,1000);
  }
  return interval || duration;
}

function supportsApproximation(scope:string, facts:string) {
  const relative=/相对误差|relative[- ]error/iu.test(scope);
  const convergence=/收敛(?:保证|界|率)|convergence (?:guarantee|rate|bound)/iu.test(scope);
  const evidence=sentences(facts).filter(s=>established(s) &&
    !/\b(?:lack|without|neither|no|empirical(?:ly)?|observed|experiments? (?:show|suggest)|numerically|not (?:a |any )?(?:prove|establish|guarantee|relative|converg\w*)|cannot|fail(?:s|ed)? to)\b|缺少|没有|未能|数值实验/iu.test(s) &&
    /\b(?:prov(?:e[sd]?|ing)|establish(?:es|ed)?|deriv(?:e[sd]?|ing)|guarantee[sd]?|obtain(?:s|ed)?|show(?:s|n)?|yield(?:s|ed)?|theorem|bound(?:s|ed)?)\b|证明|给出/iu.test(s));
  const bound=evidence.some(s=>/relative[- ](?:approximation )?error|(?<!\+\s*\(?)1\s*\+\s*(?:\\?(?:var)?epsilon|ε|ϵ)|相对误差/iu.test(s)) ||
    sentences(facts).some(s=>/\\leq?\s*\(?1\s*\+\s*\\(?:var)?epsilon\)?.{0,55}(?:\\\||norm)/iu.test(s) && established(s));
  const rate=evidence.some(s=>/converg(?:es? (?:linearly|quadratically|geometrically|at (?:the )?rate)|ence (?:bound|rate|guarantee))|收敛(?:界|率|保证)/iu.test(s));
  if (relative && convergence && /(?:相对误差|relative[- ]error).{0,26}(?:或|\bor\b).{0,26}(?:收敛|convergence)|(?:收敛|convergence).{0,26}(?:或|\bor\b).{0,26}(?:相对误差|relative[- ]error)/iu.test(scope)) return bound || rate;
  return (!relative || bound) && (!convergence || rate);
}

function supportsCavityExperiment(scope:string,facts:string,abstract:string,storageFrequency:boolean) {
  const measured = sentences(facts).filter(s=>usesMethod(s) &&
    !/\bsimulat|\bnumerical|post[- ]?select|conditioned on|theoretical|仿真|模拟|后选择|理论预测/iu.test(s)).join(". ");
  // Attributes of a transmon, readout circuit or control pulse are not
  // attributes of the oscillator storing the logical state.
  const apparatus = !/superconduct|超导/iu.test(scope) || /superconducting (?:microwave |storage |3d |three-dimensional |high-q |alumin[i]?um |quantum ){0,4}(?:cavit|resonator)|(?:cavity|resonator) (?:made of superconducting|is superconducting)|超导(?:三维|微波|存储|谐振){0,4}(?:腔|谐振器)/iu.test(measured);
  const microwave = !/microwave|微波/iu.test(scope) || storageFrequency ||
    sentences(measured).some(s=>microwaveFrequencyInText(s) ||
      /microwave[ -](?:storage |superconducting |3d |three-dimensional |high-q |quantum ){0,4}(?:cavit|resonator)|(?:storage mode|cavity|resonator) (?:operat\w* |resonat\w* |frequency |at |of |is |in |the ){1,5}microwave (?:band|range)|微波(?:超导|三维|存储|谐振){0,4}(?:腔|谐振器)/iu.test(s));
  const encoding = /(?:bosonic|binomial|GKP|Gottesman|cat[- ]code|Fock|photon.number|oscillator|玻色|二项码|猫码|光子数)/iu.test(measured);
  const experiment=/\b(?:implemented|implement|experimentally|measured|experiment|realized|realization|in our device|we demonstrate|our device)\b|实测|实验|实现了/iu.test(measured);
  const corrected=sentences(measured).some(s=>/error[- ]correct(?:ion|ing)|\bQEC\b|纠错/iu.test(s) &&
    !/\b(?:toward[s]?|(?:enable|for) future|(?:for |of )?potential|without|propos\w*|plan\w*).{0,55}(?:error[- ]correct|QEC)|(?:未来|尚未|未做|未执行|未实施|不做).{0,10}纠错/iu.test(s));
  const comparison=sentences(facts).some(s=>established(s) && comparisonOfInterest(s) &&
    !/simulat|numerical|post[- ]?select|conditioned on|projected|expected|hypothetical|predicted|anticipated|can be extended|would|模拟|仿真|后选择/iu.test(s) &&
    !/(?:physical|ancilla|auxiliary|transmon|readout|control) (?:qubit )?(?:lifetime|error rate) (?:gain|improve|increase|reduc|decrease|extend)|辅助比特寿命提升/iu.test(s) &&
    /lifetime|logical (?:error|relaxation)|error rate|coherence time|寿命|错误率/iu.test(s) &&
    /\b(?:surpass|beyond|exceed|longer|lower|gain|reduc|improv|extend|compar|increase|decrease|break[- ]?even)|\d\s*(?:%|times|fold|×)|提高|降低|超过|延长|相比/iu.test(s));
  if (/simulat|numerical|post[- ]?select|模拟|仿真|后选择/iu.test(facts+" "+abstract) &&
      !/experimentally (?:measure|demonstrate|implement|achieve)|(?:measured|unconditional) (?:logical )?(?:error|lifetime|gain)|实测(?:逻辑|寿命)|无条件纠错/iu.test(measured)) return false;
  return apparatus && microwave && encoding && experiment && corrected && comparison &&
    /logical (?:qubit|state|error|lifetime)|encoded (?:qubit|state)|逻辑(?:量子)?(?:比特|态|错误|寿命)/iu.test(measured);
}

function supportsSharedDelivery(facts:string) {
  const current=sentences(facts).filter(usesMethod).join(". ");
  const link=/(?:common|shared|single|one|same) (?:noiseless |error-free |broadcast |multicast |shared ){0,3}(?:link|message|channel|broadcast)|(?:server|transmitter) (?:sends|broadcasts) (?:one|a single|a common)|(?:let .{1,44}denote the broadcast.{0,100}the server uses a delivery function)|共享(?:广播)?(?:链路|信道)|一条广播/iu.test(current);
  const eligible=comparableScopeText(facts).split(/[;；。!?！？]|\.(?=\s|$)/u).map(currentClaim)
    .filter(s=>established(s) && !/\b(?:average|empirical|simulation\w*|no bound|no guarantee|without (?:a |any )?(?:bound|proof|guarantee)|(?:was|is|has been) (?:shown|proved|established) in|known to|do(?:es)? not (?:provide|prove|establish|achieve)|left open)\b|\bexpected (?:delivery |transmission )?(?:load|rate)|平均|仿真|已有研究/iu.test(s));
  const result=eligible.some(s=>!/\b(?:experiments?|simulations?|numerical (?:results|studies)|data) (?:suggest|indicate|support)|(?:数值结果|实验)表明/iu.test(s) &&
    /(?:achiev|bound|converse|order[- ]optimal|optimal (?:scheme|rate|load)|at most|at least|可达|上界|下界|逆界)/iu.test(s) &&
    /(?:\brate\b|load|delivery|trade[- ]?off|scheme|传输|负载|速率|方案)/iu.test(s) &&
    !/cache (?:at most|at least) .{0,20}files|(?:goal|objective) is to|aims? (?:at|to)|remain(?:s)? (?:open|unknown)/iu.test(s));
  return link && result && eligible.some(s=>worstCaseEvidence(s) && /rate|load|delivery|transmission|transmitted (?:files|packets|bits)|demand|负载|速率|传输/iu.test(s)) &&
    /(?:memory|cache (?:size|capacity)|cache.{0,28}files|缓存|内存)/iu.test(current)
    && !/no server transmission|without (?:any )?server transmission|orthogonal local broadcasts?|无服务器传输/iu.test(facts);
}

type Citation = {evidenceId:string;quote:string;sourceUrl?:string;sourceDoi?:string;context?:string};
function checkedCitation(value:unknown,units:EvidenceUnit[]):Citation|null {
  const c=value as Partial<Citation>|undefined;
  const quote=typeof c?.quote==="string"?c.quote.trim():"";
  const unit=units.find(u=>u.id===c?.evidenceId);
  if (!unit || quote.length<8 || quote.length>260 || !unit.text.includes(quote) ||
      /^(?:in this (?:paper|study|work)|we (?:present|propose|show|investigate)|本研究的主要目的)[, .。]*$/iu.test(quote)) return null;
  const context=citationContext(unit.text,quote);
  return {evidenceId:unit.id,quote,...(context?{context}:{}),...(unit.sourceUrl?{sourceUrl:unit.sourceUrl}:{}),
    ...(unit.sourceUrl&&unit.sourceDoi?{sourceDoi:unit.sourceDoi}:{})};
}

// Abstract units are transport chunks of up to 900 characters. A quote in the
// first sentence cannot stand for a result several sentences further down.
function citedSentence(citation:Citation,units:EvidenceUnit[]) {
  const unit=units.find(u=>u.id===citation.evidenceId)!;
  // A numbered theorem includes hypotheses, a conclusion and sometimes a
  // displayed equation. Keep them together, but never accept just its number.
  if (unit.sourceUrl && /^(?:Theorem|Corollary|Proposition)\s/iu.test(unit.text) &&
      /\\leq?|\\(?:var)?epsilon|\\times|bound|guarantee|converg|initiali[sz]|with probability/iu.test(citation.quote)) return unit.text;
  const offset=unit.text.indexOf(citation.quote);
  const boundary=/[;；。!?！？]|\.(?!\d)(?=\s|$)/u;
  const left=unit.text.slice(0,offset).split(boundary).at(-1) || "";
  const right=/[;；。!?！？.]$/u.test(citation.quote)?"":unit.text.slice(offset+citation.quote.length).split(boundary)[0];
  return left+ citation.quote +right;
}

export function checkScopeEvidence(scope = "", data:unknown, units:EvidenceUnit[], title="") {
  const clauses=requiredScopeClauses(scope);
  const checks=Array.isArray(data)?data:[];
  const failures:string[]=[];
  const accepted:({criterion:number;additionalEvidence?:Citation[]}&Citation)[]=[];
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
  const positive=comparableScopeText(clauses.filter(c=>!/^(?:排除|不包括|不考虑|excluding|exclude)/iu.test(c)).join(" "));
  const all=comparableScopeText(units.filter(u=>!u.sourceUrl).map(u=>u.text).join(" "));
  const citations=accepted.flatMap(c=>[c,...(c.additionalEvidence || [])]);
  const facts=comparableScopeText([...new Set(citations.map(c=>citedSentence(c,units)))].join(". "));
  if (/krylov|克雷洛夫/iu.test(positive)) {
    if (/随机块|randomi[sz]ed block/iu.test(positive) &&
        !/initiali[sz]ed with i\.i\.d\..{0,50}(?:mathcal\{N\}|Gaussian).{0,25}matrix.{0,50}\\times\s*[a-z\\]/iu.test(facts) &&
        !sentences(facts).some(s=>usesMethod(s) &&
          /randomi[sz]ed block[- ]krylov|random (?:starting |initial )?block|(?:Gaussian|random) (?:matrix|block|vectors).{0,65}(?:start|initial|krylov)|(?:start|initial|block krylov).{0,65}(?:Gaussian|random) (?:matrix|block|vectors)|随机块/iu.test(s)))
      failures.push("No evidence for randomized block iteration");
    if (!supportsApproximation(positive,facts)) failures.push("Missing a demonstrated relative error bound or convergence result");
  }
  if (principalScopeMatch(clauses.length?positive:scope,title,all)===false) failures.push("Evidence does not establish the requested method and primary outcome");
  const minimum=requiredReconstructionYears(scope);
  const summer=/(?:夏季|夏天|summer).{0,15}(?:气温|温度|temperature)/iu.test(positive);
  if (minimum && (reconstructionSpan(facts,summer)<minimum || (reconstructionSpan(all)>0 && reconstructionSpan(all)<minimum)))
    failures.push("Missing evidence for a reconstruction spanning "+minimum+" years");
  if (/重建|reconstruct/iu.test(positive)) {
    const width=/树轮宽度|ring[- ]width/iu.test(positive), density=/木材密度|晚材密度|wood density/iu.test(positive);
    const evidence=sentences(facts).filter(s=>usesMethod(s)&&reconstructionOutcome(s));
    if (opposingHemisphere(positive,evidence)) failures.push("The reconstruction covers a different hemisphere");
    const proxies=evidence.filter(proxyIsInput).map(s=>s.split(/\b(?:not|instead of|rather than|without)\s+(?:using |the )?(?=(?:tree[- ]|ring[- ]|latewood|wood density|earlywood|TRW|MXD))|(?:而非|不含|并非)(?=树轮|木材密度|晚材密度)/iu)[0]).join(" ");
    const hasWidth=/ring[- ]width|\bTRW\b|树轮宽度/iu.test(proxies);
    const hasDensity=/(?:wood|latewood|earlywood) densit|\bMXD\b|木材密度|晚材密度/iu.test(proxies);
    const alternative=width && density && /(?:或|\bor\b)/iu.test(positive);
    if (alternative ? !(hasWidth || hasDensity) : (width && !hasWidth || density && !hasDensity))
      failures.push("No evidence for the requested tree-ring proxy");
    if (summer && !evidence.some(s=>established(s)&&summerTemperature.test(s)))
      failures.push("No evidence for reconstructed summer temperatures");
  }
  if (cavityExperimentScope(positive)) {
    const frequency=citations.some(c=>{
      const row=units.find(u=>u.id===c.evidenceId&&u.sourceUrl&&u.tableRow);
      const value=row&&storageParameterValue(row.text);
      return value&&c.quote.includes(value);
    });
    if (!supportsCavityExperiment(positive,facts,all,frequency)) failures.push("Missing a measured comparison after physical error correction");
  }
  if (sharedCacheScope(positive) && !supportsSharedDelivery(facts)) failures.push("Missing a shared-link worst-case delivery guarantee");
  failures.push(...directMeasurementGaps(positive,facts,all));
  return {passed:failures.length===0,criteria:clauses,checks:accepted,failures};
}

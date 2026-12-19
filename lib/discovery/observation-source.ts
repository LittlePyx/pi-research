import { physicalReading } from "./measurement-attribution.ts";
import { measurementCapability, requestsMeasurement } from "./measurement-results.ts";
import { citedResult } from "./claim-measurements.ts";

// A measurement can be quite precise and still be measured on a mock.
// Only veto an explicit provenance conflict. A simulation elsewhere in the
// paper (e.g. for calibration or uncertainty estimation) is not such a veto.
const observed = /\b(?:(?:real(?:[- ]world)?|actual|empirical|measured)[- ](?:observational |survey |telescope |experimental )?(?:data(?:[- ]?sets?)?|observations?|spectra|measurements?|samples?|catalogues?)|observational (?:data|measurements?|results?|evidence)|observed (?:spectra|data|samples?)|in situ measurements?)\b|真实(?:的)?(?:天文|实验|观测|调查|数据|样本|光谱)|实际观测|实测|观测数据|观测结果/iu;
const simulated = /\b(?:(?:synthetic|simulated|mock)[- ](?!(?:aperture|controls?|lethal(?:ity)?|biology|chemistry|analogue)\b)(?:(?:[a-z0-9-]+) ){0,3}(?:data(?:[- ]?sets?)?|spectr(?:a|um)|catalog(?:ue)?s?|maps?|samples?|observations?|measurements?|reali[sz]ations?|surveys?|images?|signals?|light curves?)|mocks|(?:each|every|single|one|a) mock|(?:using|from|on|in|with) (?:these |our |the |a )?(?:(?:numerical|computer|cosmological|n-body) )?simulations?)\b|(?:模拟|仿真|合成)(?:生成)?(?:的)?(?:观测|数据|测量|光谱|信号|星表|样本|图像|星系)|(?:在|使用|利用|基于|来自)(?:数值|计算机)?(?:模拟|仿真)(?:中|的结果)/iu;
const split = /[;；。!?！？]|\.(?=\s|$)/u;

// "Results on synthetic and real datasets" explicitly reports both inputs.
// Matching the statistics of observed spectra does not make a mock real.
const joint = /\b(?:(?:synthetic|simulated|mock)(?: (?:data(?:sets?)?|samples?|spectra))? and real(?:[- ]world)?|real(?:[- ]world)?(?: (?:observational )?(?:data(?:sets?)?|samples?|spectra|benchmarks))? and (?:[a-z-]+ ){0,2}(?:synthetic|simulated|mock))[- ](?:[a-z-]+ ){0,2}(?:data(?:sets?)?|samples?|spectra)\b|\bboth (?:[a-z0-9-]+ ){1,3}(?:data(?:sets?)?|samples?|spectra) and (?:synthetic|simulated|mock) (?:data(?:sets?)?|samples?|spectra)\b|(?:真实|实测)(?:数据)?(?:和|及|与)(?:模拟|合成)数据|(?:合成|模拟)(?:数据)?(?:和|及|与)(?:真实|实测)数据/iu;

function assertsObservation(text:string) {
  return text.split(split).some(row => {
    const source = observed.exec(row) || /(?:观测|实验)证据/u.exec(row);
    if (!source) return false;
    const before = row.slice(0,source.index).split(/[,，]|\b(?:but|however)\b|然而|但是/iu).at(-1) || "";
    if (/^(?:观测|实验)证据$/u.test(source[0]) &&
        /(?:模拟|仿真|预报|预测|可行性|能否|是否|尚无|未见|并非|不构成|无法提供)/u.test(before)) return false;
    if (/\b(?:without|no|lack of|(?:did|does|do|can|was|were|is|are|have|has) not|not yet|not from|not using|instead of|future|will|plan to|would require|remains? to be|consistent with|agree\w* with|(?:matching|match|resemble|mimic)\w*)\b|尚未|未(?:用|使用|进行|报告|基于|在)|缺少|缺乏|没有|未来|有待|仍需/iu.test(before)) return false;
    if (/\b(?:remains? for future work|(?:is|are|was|were) (?:still )?(?:needed|absent|not (?:available|used|measured)))\b|与.{0,20}(?:一致|吻合)|(?:仍|尚|有)待验证/iu.test(row)) return false;
    return !(/\bor\b|或/iu.test(row) && /\b(?:simulations?|simulated|synthetic|mocks?)\b|模拟|合成|仿真/iu.test(row));
  });
}

const validation = /\b(?:validat\w*|test(?:ed|ing|s)?|calibrat\w*|check(?:ed|ing|s)?|estimat\w* (?:the )?(?:uncertainties|errors))\b|验证|检验|校准|估算误差/iu;
const comparison = /\b(?:rather than|unlike|as opposed to|(?:compar\w* (?:to|with))|than|not (?:in|from|using)|without using)\b|而非|而不是|不同于|而未使用/iu;
// Resolve only an explicit continuation of a simulated sample. Never carry
// that label over to a new data source, or between different documents.
function simulationPassage(document:string, excerpt:string) {
  if (!excerpt.trim()) return false;
  const statement = citedResult(document,excerpt.trim()).trim();
  if (joint.test(statement)) return false;
  if (simulated.test(statement)) {
    // Do not mistake a comparison, calibration or uncertainty check for
    // the input to an explicitly reported real-data measurement.
    if (observed.test(statement)) {
      const start = simulated.exec(statement)!.index;
      const prefix = statement.slice(0,start);
      if (observed.test(prefix) && (comparison.test(prefix) || validation.test(prefix.split(/[,，]|\band\b/iu).at(-1) || ""))) return false;
      if (!observed.test(prefix) && statement.split(/[,，]/u).some(part =>
        observed.test(part) && !simulated.test(part) && /\b(?:we )?(?:measur|estim|report|observ|fit|analy[sz])\w*\b|测量|测得|检测到|实测/iu.test(part) && !comparison.test(part)) &&
        (validation.test(statement) || comparison.test(prefix))) return false;
    }
    return true;
  }
  if (!document || observed.test(statement) ||
      !/\b(?:these|those|such|this|same) (?:\w+ ){0,2}(?:samples?|data|catalogues?|spectra|maps?|measurements?)\b|\b(?:reali[sz]ations|replications)\b|^to measure\b|(?:这[批组些]|上述|该)(?:样本|数据|星表|光谱)/iu.test(statement)) return false;
  const i = document.indexOf(statement);
  if (i <= 0 || i !== document.lastIndexOf(statement)) return false;
  const before = document.slice(0,i).split(split).filter(s=>s.trim()).slice(-2);
  for (const prior of before.reverse()) {
    if (simulated.test(prior)) return !joint.test(prior) &&
      !(/^(?:\s*to measure|\s*为测量)/iu.test(statement) && validation.test(prior));
    if (observed.test(prior) || !/^\s*to measure\b/iu.test(prior)) break;
  }
  return false;
}

// A proposed instrument may be able to detect an effect. That alone
// cannot demonstrate that the survey has actually found it in the sky.
function prospective(text:string) {
  return /\b(?:future|proposed|planned|upcoming)\b[^.;]{0,110}\b(?:will|would|could|may|might|can) (?:also |potentially )?(?:detect|observe|measure)\b|(?:未来|计划中|拟议).{0,42}(?:将|可以|可能|有望)(?:检出|观测到|测得|探测到)/iu.test(text) &&
    !/\b(?:we (?:have )?(?:observed|detected|measured)|(?:was|were|has been) (?:detected|observed|measured))\b|(?:已经|我们)(?:观测到|探测到|检出|测得)/iu.test(text);
}

export function observationConflict(document:string, claim:string, citations:string[], exclusion="") {
  // A standalone exclusion is removed from positiveResearchScope. It still
  // has to cite material other than an explicitly simulated measurement.
  const disallow = /^(?:排除|不接受|不要|剔除)(?:仅使用|仅有|纯)?(?:仿真|模拟|合成数据)|^(?:exclude|avoid|do not include|no) (?:purely |only )?(?:simulations?\b|(?:simulated|synthetic|mock) (?:data(?:sets?)?|studies|measurements?|observations?)\b)/iu;
  if (!citations.length) return false;
  const observedClaim = !!claim && assertsObservation(claim);
  // A capability or prerequisite alone cannot establish a completed result.
  // Keep requests for a design, a forecast or feasibility independent.
  if ((observedClaim || requestsMeasurement(claim)) && !measurementCapability(claim) && !prospective(claim) &&
      !/\b(?:would|will|hypothetical|proposed|plans? to|forecasts?|not yet|not (?:observed|measured|detected)|how to|could|whether)\b|计划|拟测|能否|如何|有待|预计|尚未|未曾|是否/iu.test(claim) &&
      citations.every(c=>{
        const line=c.trim() && citedResult(document,c.trim());
        return line && (measurementCapability(line) || prospective(line));
      })) return true;
  if (!observedClaim && claim) {
    // An unqualified "we measured pressure" must not be backed exclusively
    // by measurements on mock samples. Calibration and comparisons can
    // legitimately accompany an independent physical reading.
    return physicalReading(claim) && citations.every(c=>{
      const line = citedResult(document,c.trim());
      return !validation.test(line) && !comparison.test(line) && simulationPassage(document,c);
    });
  }
  if (!observedClaim && !disallow.test(exclusion)) return false;
  return citations.some(c => {
    // A faithful quote describing both steps does not transfer the outcome
    // of one step to the other. A shortened claim still requires checking.
    if (claim && simulated.test(claim) && citedResult(document,c.trim()).trim() === claim.trim()) return false;
    return simulationPassage(document,c);
  });
}

// A fitted correlation, recovery in an injection test, and a measured
// angular pattern are often discussed in the same abstract. A confident
// detection is a stronger claim still. Never infer one from the other.
type Passage={quote:string;row:string;unit:{id:string;text:string;sourceUrl?:string}};
const timing=/\b(?:pulsars?|PTAs?|NANOGrav)\b|脉冲星/iu;
const curve=/\bHellings(?:[-‐‑–— ]+| and )Downs\b|赫林斯[-‐‑–— ]?唐斯/iu;
const correlation=/\b(?:correlat\w*|curve|pattern|quadrupole)\b|相关|曲线|四极/iu;
const background=/\b(?:gravitational[- ]wave backgrounds?|SGWB|GWB)\b|引力波背景/iu;
const sample=/\b(?:data(?:[ -]?sets?)?|observations?)\b|数据|观测|计时残差|实测/iu;
const observation=/\b(?:evidence|observ\w*|detect\w*|report\w*|measur\w*|empirical|seen|found)\b|观测|实测|发现|证据|检出|探测到|测得/iu;
const mocks=/\b(?:synthetic|simulat\w*|mocks?|replica(?:tes?|tions?)|inject\w*|artificial|forecast\w*)\b|模拟|合成数据|仿真|预报/iu;
const absent=/\b(?:non[- ]detection|no (?:significant )?evidence|not (?:observed|detected)|undetected|upper limits?)\b|未检出|未发现|未探测|没有.{0,5}(?:发现|证据)|上限/iu;
const confident=/\b(?:(?:confident|definitive|unambiguous|conclusive|confirmed|secure) detection|(?:conclusively|definitively|unambiguously) detect\w*)\b|(?:确定|确凿|明确|确切|确证)(?:地|性)?(?:探测|检测|检出)|证实了?.{0,12}引力波背景/iu;
const doubt=/\b(?:below|less than|fail\w* to (?:meet|reach)|short of)\b[^.!?]{0,80}\b(?:significance|threshold|detection)\b|\b(?:inconclusive|tentative|insufficient|not (?:a )?(?:confident|conclusive|definitive))\b|(?:未达到|低于|不足以).{0,16}(?:阈值|门槛|探测|证实)|初步迹象/iu;
const notResult=/\b(?:assum\w*|impos\w*|template|hypothesi[sz]\w*|prior|previous\w*|earlier|other (?:work|studies)|literature|et al|could|might|would|should|can|will|may|future|whether|no|not|without|never|fail\w*)\b|假定|假设|既有研究|此前|前人|他人|预设|未发现|没有|不能|可能|未来|能否/iu;
const finding=/\b(?:we (?:also |have )?(?:find|found|report|confirm|measure|detect|observe|identify|recover)|(?:correlations?|data|results?)\b[^.;]{0,140}\b(?:follows?|matches|match|agrees?|consistent|shows?|favors?)|(?:observed|detected|measured|confirmed|found))\b|发现|实测|测得|证实|检出|符合|观测到/iu;


const hd=/\bHD\b/iu;
const measurement=/\b(?:evidence|observ\w*|measur\w*|empirical)\b|实测|观测|证据/iu;
const significance=/(?<![\d.])(\d{1,2}(?:\.\d+)?)\s*[-– ]?\s*(?:σ|sigma\b)/iu;
const clean=(s:string)=>s.replace(/[$\\{}]/gu,"").replace(/\s+/gu," ");
const thresholdOnly=/\b(?:less than|under|below|falls? short of|threshold|target|possible|candidate|if|at most|upper limit)\b|<|≤|低于|至多|不足|门槛|阈值|候选/iu;
const detection=/\bdetect\w*\b|检出|探测到|检测到/iu;

export function pulsarRequirement(scope:string) {
  const pta=timing.test(scope);
  const named=curve.test(scope);
  if (!pta && !named) return;
  const ask=clean(scope).replace(/\b(?:except|not|no|without|exclude|excluding|rather than)\s+(?:using\s+)?(?:simulat\w*|mocks?|synthetic)\b|(?:排除|不含|不要|剔除)(?:模拟|仿真|合成数据)/giu,"");
  if (mocks.test(ask)||absent.test(ask)) return;
  const angular=(named || pta && hd.test(ask)) && correlation.test(ask) &&
    (measurement.test(ask) || pta && observation.test(ask));
  const askDetection=background.test(ask) && detection.test(ask);
  const bound=askDetection && significance.exec(ask);
  const definite=askDetection && confident.test(ask);
  if (!angular && !definite && !bound) return;
  const strict=!!bound && /(?:>|above|more than|greater than|exceeding|超过|高于|大于)\s*$/iu.test(ask.slice(0,bound.index));
  return {angular,definite,strict,minimum:bound ? Number(bound[1]) : undefined};
}

// Resolve the target of the verb within this statement. "We detect X
// and compare it with Y" is not a detection of Y. Keep both the quote
// and the surrounding sentence so a cropped qualifier still counts.
const qualifier=/\b(?:adopt\w*|fixed|disfavou?r\w*|inconsistent|rather than|instead of|template|contrary to|exclude\w*|bias|sensitivity|uncertainty|assuming|compared? (?:to|with))\b|采用|假定|不符合|不一致|排斥|偏差|灵敏度/iu;
function measuredPattern({quote:q,row}:Passage) {
  if (!correlation.test(q)||!finding.test(q)||qualifier.test(row)) return false;
  const mark=curve.exec(q) || hd.exec(q);
  if (!mark) return false;
  const before=q.slice(0,mark.index),after=q.slice(mark.index+mark[0].length);
  // Either the correlations match a named angular dependence, or the
  // authors report that dependence explicitly as the result.
  if (/\bcorrelations?\b[^.;]{0,140}\b(?:follow|follows|match|matches|agree with|agrees with|consistent with)\s+(?:the )?(?:expected )?$|相关(?:性|曲线)?.{0,20}(?:符合|遵循|吻合|匹配)(?:了)?$/iu.test(before)) return true;
  if (!/^(?:\s*\(HD\))?\s*(?:(?:angular|spatial|quadrupolar|cross)[ -])?(?:correlations?\b|pattern\b|curve\b|(?:的)?(?:角度?|空间|四极)?相关)/iu.test(after)) return false;
  return /\b(?:find|found|report|confirm|measure|detect|observe|identify|recover)(?:ed|s)?\s+(?:(?:strong |significant |clear |direct |statistical )?evidence (?:for|of) |a common[- ]spectrum process with )?(?:the |a |an )?$|(?:发现|观测到|实测|探测到|测得|证实|检出)(?:了)?(?:显著的?)?$/iu.test(before)
    || /^.{0,45}(?:\b(?:were|are|was|is) (?:detected|observed|found)|得到证实|被检出)/iu.test(after);
}

// Tie a detection to its grammatical object. A confidently detected
// spectral line in a background search says nothing about detecting
// the background. Require the entire relation inside the quoted text.
const withheld=/\b(?:prospects?|required|requires?|sensitivity|candidate|possible|potential|remains?|unconfirmed|unachieved|elusive|beyond reach|out of reach|if|non[- ]detection|rule[ds]? out|exclud\w*)\b|所需|候选|未能|尚未|仍需|有望|灵敏度|排除/iu;
const outcome=/\b(?:we (?:also |have )?(?:report|find|claim|confirm|announce|present)|(?:analysis|data|results?) (?:shows?|reveals?|indicates?)) (?:a |the )?(?:(confident|definitive|unambiguous|conclusive|confirmed|secure) )?detection of (?:the |a |an )?(?:stochastic |isotropic |nanohertz )*$|\bwe (?:have )?(?:(conclusively|definitively|unambiguously) )?detect(?:ed)? (?:the |a |an )?(?:stochastic |isotropic |nanohertz )*$/iu;
function detectedBackground(q:string,row:string,definite:boolean) {
  if (withheld.test(row)||doubt.test(row)||qualifier.test(row)) return false;
  const target=background.exec(q);
  if (!target || background.test(q.slice(target.index+target[0].length))) return false;
  const before=q.slice(0,target.index),after=q.slice(target.index+target[0].length);
  if (/^\s*(?:model|template|candidate|anisotropy|amplitude|search|noise|upper limit|假设|模型|模板|振幅|上限)/iu.test(after)) return false;
  const active=outcome.exec(before);
  if (active) return !definite || !!(active[1]||active[2]);
  const passive=/^\s*(?:is|was|has been) (?:(conclusively|definitively|unambiguously) )?detected\b/iu.exec(after);
  if (passive) return !definite || !!passive[1];
  if (target[0]!=="引力波背景") return false;
  const direct=/(?:我们|本研究|数据)(?:(?:明确|确定|确切|确凿)(?:地)?)?(?:探测到|检出|证实了?)(?:了)?(?:随机)?$/u.test(before);
  const reported=/(?:我们|本研究)(?:报告了|证实了)(?:对)?(?:随机)?$/u.test(before) &&
    /^的(?:确定|确凿|明确|确切|确证)?(?:探测|检测|检出)/u.test(after);
  return (direct||reported) && (!definite || confident.test(q));
}

function reachesLevel(q:string,row:string,minimum:number,strict:boolean) {
  const level=significance.exec(q);
  if (!level || thresholdOnly.test(row) || qualifier.test(row)) return false;
  const n=Number(level[1]);
  if (n<minimum || strict && n===minimum) return false;
  const before=q.slice(0,level.index);
  if (significance.test(q.slice(level.index+level[0].length))) return false;
  return /\b(?:gravitational[- ]wave backgrounds?|SGWB|GWB)\s+(?:at (?:a )?(?:significance (?:level )?of )?|with (?:a )?significance (?:level )?of )$|引力波背景(?:的探测)?[，, ]*(?:显著性)?(?:达到|为|达)$/iu.test(before);
}

function sameObservation(sample:Passage,answer:Passage,abstract:string) {
  if (sample===answer) return true;
  const both=sample.unit.id===answer.unit.id ? sample.unit.text :
    (!sample.unit.sourceUrl && !answer.unit.sourceUrl ? abstract : "");
  const i=both.indexOf(sample.quote),j=both.indexOf(answer.quote);
  if (i<0 || j<i+sample.quote.length || i!==both.lastIndexOf(sample.quote) || j!==both.lastIndexOf(answer.quote)) return false;
  const between=both.slice(i+sample.quote.length,j);
  return !mocks.test(between) && !/\b(?:separate|different|another) (?:data|sample)\b|另一(?:个|组|份)?(?:数据|样本)/iu.test(between);
}

export function supportsPulsarResult(kind:ReturnType<typeof pulsarRequirement>,parts:Passage[],abstract:string) {
  if (!kind) return true;
  const {angular,definite,minimum}=kind;
  if (definite && doubt.test(clean(abstract))) return false;
  const cited=parts.filter(p=>!mocks.test(p.row)&&!notResult.test(p.row));
  return cited.some(setup=>{
    if (!timing.test(setup.quote)||!sample.test(setup.quote)) return false;
    const linked=cited.filter(p=>sameObservation(setup,p,abstract));
    if (angular && !linked.some(measuredPattern)) return false;
    if (!definite && minimum===undefined) return true;
    return linked.some(({quote,row})=>{
      const q=clean(quote);
      if (!detectedBackground(q,clean(row),definite)) return false;
      if (minimum===undefined) return true;
      return reachesLevel(q,row,minimum,kind.strict);
    });
  });
}

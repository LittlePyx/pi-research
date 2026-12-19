// Keep each positive result tied to the observable and to the experiment
// named by its citation. A title, a proposal or a reference is insufficient.
type Passage = {quote:string; row:string; body?:boolean};
const clean = (s:string) => s.normalize("NFKC").replace(/[\u2010-\u2015−]/gu,"-").replace(/\s+/gu," ").trim();
const projected = /\b(?:theor(?:y|etical\w*)|simulat\w*|predic\w*|propos\w*|prospect\w*|feasibility|hypothetical|forecast\w*|in principle|could|would|might|may|expected|hope|aim|intend\w*|plan\w*|designed to|potential\w*|numerically|modelled|modeled|modeling|forecast|prospective|simulator|assum(?:e[ds]?|ing))\b|预计|预测|模拟|仿真|设想|假设|理论|方案|有望|可能|有潜力|拟开展/iu;
const background = /\b(?:earlier|previous\w*|prior|literature|other (?:authors?|groups?|studies)|another (?:group|team|study)|et al|cited|quotes?|reanalysis|reanaly[sz]\w*|published (?:result|data)|their experiment|others?|review\w*)\b|前人|他人|早先|先前|已有|文献|复用|重新分析|引用|综述/iu;
const denied = /\b(?:no|not|never|neither|nor|unable|fail(?:s|ed|ure)?|insufficient|absence|tentative|inconclusive|unconfirmed|cannot|didn't|doesn't|hasn't|isn't|unresolved)\b|未[能曾必]|未[达实观测证解表取检超]|并非|没有|无法|不足|不能|缺乏|不满足|不支持|不成立/iu;
const reversed = /\b(?:retracted|withdrawn|withdrew|invalidated|our (?:result|claim|violation|measurement) (?:is|was) (?:not (?:valid|confirmed|supported)|incorrect|spurious)|we (?:withdraw|retract))\b|撤回|撤稿|结果(?:有误|无效|不成立)/iu;
const reject = (s:string) => projected.test(s) || background.test(s) || denied.test(s) || reversed.test(s);
const author = /\b(?:here[, ]+we|we|our (?:results?|(?:experimental )?measurements?|experiment|data)|this (?:experiment|study|work))\b|我们|本(?:文|研究|实验)|实验(?:结果)?表明/iu;

function fromSimulation(row:string,abstract:string) {
  const text=clean(abstract);
  const i=text.indexOf(row);
  return i>0 && /(?:\b(?:the following (?:example|result|test) is (?:a )?simulat\w*|using only simulated data|(?:our|this) (?:simulation|numerical (?:model|experiment)))\b[^.!?]{0,80}[.!?:]|以下(?:结果|试验)来自模拟[。：])\s*$/iu.test(text.slice(Math.max(0,i-130),i));
}

const force = /\bforce\b|力(?:的?灵敏度|传感|测量|或|和|与|及)|测力/iu;
const displacement = /\bdisplacement\b|位移/iu;
const sensitivity = /\b(?:sensitivit(?:y|ies)|sensing|measurement\w*)\b|灵敏度|传感|测量/iu;
const optics = /\bopto[- ]?mechan\w*\b|光(?:学)?机械|光力(?:学|系统|实验)/iu;
const sql = /\b(?:standard quantum limit|SQL)\b|标准量子极限|量子标准极限/iu;
const better = /\b(?:below|beneath|beat(?:ing|s|en)?|surpass\w*|better than|beyond|sub[- ]SQL)\b|低于|优于|突破|超越|打破/iu;
const actual = /\b(?:measur(?:e[ds]?|ement\w*|ing)|experiment\w*|observ\w*|demonstrat\w*|achiev\w*|reach\w*)\b|实测|实验|观测|测得|实现|达到/iu;
const db = /([+-]?\d+(?:\.\d+)?)\s*(?:dB\b|分贝)/giu;
const decibels=(s:string)=>Array.from(s.matchAll(db),m=>Number(m[1]));
const belowLimit=(s:string)=>sql.test(s) && better.test(s) && sensitivity.test(s) && (force.test(s)||displacement.test(s));
// Anchor the comparison to its own observable. A second, lower noise
// figure in the same sentence cannot stand in for the sensor result.
const relative = /(?:\b(?:below|beneath|beat(?:ing|s|en)?|surpass\w*|better than|beyond|sub[- ]+)\s*(?:(?:a|the|its|our|conventional|usual|mechanical)\s+){0,2}(?:SQL\b|standard quantum limit\b)|(?:低于|优于|突破|超越|打破)(?:了|通常的|其)?(?:标准量子极限|量子标准极限))/iu;
const offset = /\boff[- ]?resona\w*|非共振|离共振|远离共振/iu;
const directMeasurement = /\b(?:demonstrat(?:e[ds]?|ing)|observ(?:es?|ed)|measur(?:e[ds]?|ing)|achiev(?:e[ds]?|ing)|reach(?:ed|es|ing)?|experimental measurements?)\b|测得|实测|实现|观测到|达到/iu;
const agrees=/,\s*(?:in (?:good )?agreement|consistent) with (?:the )?(?:theory|theoretical predictions?)\.?$/iu;
const sensorNumbers=(s:string)=>{
  const position=s.search(relative);
  if(position<0)return [];
  const before=s.slice(0,position).match(/([+-]?\d+(?:\.\d+)?)\s*(?:dB|分贝)\s*$/iu);
  const after=s.slice(position).replace(relative,'').match(/^\s*(?:by\s*)?([+-]?\d+(?:\.\d+)?)\s*(?:dB\b|分贝)/iu);
  return [...(before?[Number(before[1])]:[]),...(after?[Number(after[1])]:[])];
};
// Scope a value to its own comparison. Coordinated observables can
// share one measurement, separate comparisons cannot trade values.
function sensorComparisons(line:string) {
  const parts=line.split(/(?<=\bSQL\b|\blimit\b|极限)(?=\s*(?:[,;，；]|\b(?:and|whereas|while)\b|而|以及|和|与))|(?<=(?:分贝|dB))(?=\s*(?:[,;，；]|\b(?:and|whereas|while)\b|而|以及|和|与))/iu);
  return parts.filter(part=>relative.test(part));
}

// A shared comparison must have a shared subject. "Force noise and
// displacement sensitivity" does not measure both sensitivities.
function jointSensor(part:string) {
  return /\b(?:force|displacement)(?:\s+sensitivity)?\s+(?:and|&|as well as)\s+(?:the\s+)?(?:force|displacement)\b|(?:力|位移)(?:灵敏度)?(?:和|与|及|、)(?:力|位移)/iu.test(part);
}

// The value next to dB can be the error term, or the last of two
// coordinated readings. A single measurement cannot be inferred from it.
const ambiguousValue=/(?:[±]|\\pm|\+\s*\/\s*-|\d\s*(?:and|or|与|和|、))\s*[+-]?(?:\d+(?:\.\d+)?|\.\d+)\s*(?:dB\b|分贝)|\brespectively\b|分别/iu;
const indirectSensor=/\b(?:for (?:studying|measuring|monitoring|testing|detecting|achieving|reaching)|to (?:study|measure|monitor|test|enable|demonstrate|reach|achieve)|(?:requirements?|threshold|setup|apparatus|design) for)\b|用于(?:测量|监测|研究|检测|验证)|以(?:测量|验证|实现)/iu;
// An infinitive alone describes a purpose. Count a reported outcome only
// when the authors also name the measured sensitivity and the level attained.
function sensorPurpose(s:string) {
  if (!indirectSensor.test(s)) return false;
  const marker=s.match(/\bto demonstrate\b/iu);
  if (!marker || marker.index===undefined) return true;
  const method=s.slice(0,marker.index), outcome=s.slice(marker.index+marker[0].length);
  if (indirectSensor.test(method) || indirectSensor.test(outcome) ||
      !/\bwe\s+(?:use(?:d)?|exploit(?:ed)?|employ(?:ed)?|harness(?:ed)?)\s+[^.!?;]{1,150}$/iu.test(method) ||
      !/\b(?:experiment\w*|optomechanical|interferomet\w*|resonators?|oscillators?|cavit(?:y|ies)|readout|correlations?|optical|photons?|lasers?)\b/iu.test(method) ||
      /\b(?:model\w*|numerical|conceptual|thought experiment|illustrat\w*|estimat\w*|calculat\w*|design\w*|goal|require\w*|aim\w*|intend\w*|attempt\w*|target\w*|try|tried|trying|prospect\w*|potential\w*|proposal|want\w*)\b/iu.test(s)) return true;
  const achieved=outcome.match(/^\s+(?:(?:off[- ]resonant|optomechanical|measured|the|a|an)\s+){0,3}(?:force|displacement)(?:\s+(?:and|&)\s+(?:force|displacement))?\s+sensitivit(?:y|ies)\s+(?:reaching|achieving)\s+(\d+(?:\.\d+)?)\s*dB\b\s*/iu);
  return !achieved || !Number.isFinite(Number(achieved[1])) || Number(achieved[1])<=0 ||
    outcome.slice(achieved[0].length).search(relative)!==0 || ambiguousValue.test(outcome);
}
function sensorResult(value:string) {
  const s=value.replace(agrees,"");
  if (!belowLimit(s) || reject(s) || !author.test(s) || !directMeasurement.test(s) || sensorPurpose(s)) return false;
  if (/\b(?:above|towards?|only squeezing|would allow|can be|prerequisite|future|possibilit\w*|enable\w*|target\w*|seek|to test whether)\b|高于|接近|仅压缩|可用于|为了|拟实现|有助于/iu.test(s)) return false;
  const pivot=s.search(relative);
  if(pivot<0)return false;
  const lead=s.slice(0,pivot);
  const last=lead.split(/\b(?:sensitivit(?:y|ies)|sensing|measurements?)\b|灵敏度|传感|测量/iu);
  if (last.length>1 && /\b(?:shot|laser|intensity|amplitude|phase|squeez\w*|noise|background|floor|linewidth|rotation)\b|噪声|噪音|压缩|相位|转动/iu.test(last.at(-1)!)) return false;
  return true;
}

// A numbered evidence unit may contain several complete results.
const sentences=(s:string)=>s.split(/(?<=[!?。！？])\s*|(?<=\.)\s+/u).filter(Boolean);
function supportsSensor(target:string, citations:Passage[], abstract:string, requiredQuote?:string) {
  const both=force.test(target)&&displacement.test(target) && !/\bor\b|或/iu.test(target);
  const numbers=decibels(target);
  return citations.some(({quote,row})=>{
    if (requiredQuote && quote!==requiredQuote) return false;
    const s=clean(quote), context=clean(row);
    if (!sensorResult(context) || !belowLimit(s) || reject(s.replace(agrees,"")) ||
        !relative.test(s) || !directMeasurement.test(s) || fromSimulation(context,abstract)) return false;
    return sentences(s).some(line=>{
      if(!belowLimit(line)||!relative.test(line)||!directMeasurement.test(line))return false;
      if (optics.test(target) && !optics.test(line) || offset.test(target) && !offset.test(line)) return false;
      return sensorComparisons(line).some(part=>{
        const f=force.test(target)&&force.test(part),d=displacement.test(target)&&displacement.test(part);
        if (both ? !f||!d : !f&&!d) return false;
        if (force.test(part)&&displacement.test(part)&&!jointSensor(part)) return false;
        if (offset.test(target)&&!offset.test(part)) return false;
        if (numbers.length && ambiguousValue.test(part)) return false;
        const values=sensorNumbers(part);
        return numbers.every(v=>values.includes(v));
      });
    });
  });
}

const bell=/\b(?:Bell|CHSH)\b|贝尔/iu;
const locality=/\blocality\b|定域性|局域性/iu;
const detection=/\bdetection\b|探测|检测/iu;
const loophole=/\bloop[- ]?holes?\b|漏洞/iu;
const violation=/\b(?:violat\w*|violating)\b|违反|违背/iu;
const joint=(s:string)=>bell.test(s)&&locality.test(s)&&detection.test(s)&&loophole.test(s);
const closed=/\b(?:clos(?:e[ds]?|ing)|free (?:of|from)|(?:rule|ruled) out|eliminat\w*|overcom\w*|remov\w*|avoid\w*|exclud\w*|loophole[- ]free)\b|弥补|关闭|消除|封闭|解决|堵住|排除/iu;
const separate=/\b(?:separate|distinct|another|second|different|other|two|independent) (?:experiments?|teams?|trials?|groups?|study|studies|tests?)\b|分别|不同实验|另一次|两个实验/iu;
// Only an observed outcome counts. A threshold or apparatus "for a
// violation" is an object of the measurement, not the violation itself.
const reportedViolation=/\b(?:we|our (?:experiment|measurements?|results?|data)|this (?:experiment|study))\s+(?:(?:have|has|also|directly|experimentally|clearly|successfully)\s+){0,3}(?:observe[sd]?|report(?:s|ed)?|demonstrate[sd]?|measure[sd]?|find|found|show(?:ed|s)?|obtain(?:ed|s)?|confirm(?:ed|s)?|achieve[sd]?)\s+(?:(?:a|an|the|our|first|clear|experimental|statistically|significant|strong|direct|unambiguous|loophole[- ]free|highly|robust|Bell(?:['’]s)?|CHSH|inequalit(?:y|ies))[\s-]+){0,7}violations?\b/iu;
const violatedInequality=/\b(?:we|our (?:data|results?|experiment)|this experiment)\s+(?:clearly\s+)?violate[sd]?\b|\b(?:inequalit(?:y|ies)|Bell|CHSH)\s+(?:is|are|was|were)\s+(?:experimentally\s+)?violated\b|\bviolation\s+(?:is|was)\s+(?:observed|measured|demonstrated)\b/iu;
const observedViolation=/(?:测得|观测到|观察到|实验(?:结果)?表明|证实|报告)(?:了)?(?:对)?(?:贝尔|Bell|CHSH)(?:不等式)?(?:的)?(?:违反|违背)|(?:实验|实验结果|测量结果|数据)(?:显著)?(?:违反|违背)(?:了)?(?:贝尔|Bell|CHSH)/iu;

function chshValues(s:string) {
  const observed=s.replace(/\b(?:local(?:[- ]realist)?|classical) (?:upper )?(?:bound|limit) (?:of )?S\s*=\s*2(?:\.0+)?(?![\w]|\.\d|\s*(?:[±+]|\\pm))/giu,"");
  const assignments=observed.split(/\bS\s*(?:=|≈)\s*/u).slice(1);
  let withUncertainty=false;
  for (const raw of assignments) {
    const value=/^([+]?(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?)(?![\d\w]|\.\d|,\d)(?:\s*(?:±|\\pm|\+\s*\/\s*-)\s*((?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?)(?![\d\w]|\.\d|,\d))?/u.exec(raw);
    if (!value || /^\s*(?:[±+]|\\pm|[(\[]\s*(?:[\d±+]|\\pm)|[×*]\s*10)/u.test(raw.slice(value[0].length))) return 'conflict';
    const estimate=Number(value[1]),error=Number(value[2]||0);
    if (!Number.isFinite(estimate) || !Number.isFinite(error) || estimate-error<=2) return 'conflict';
    if (value[2]) withUncertainty=true;
  }
  return withUncertainty ? 'measured' : 'unquantified';
}

// A paragraph can discuss the probability of a violation in a later
// sentence. The statistic still has to be an observed result in its own
// sentence, with the authors, test, uncertainty and a value above the bound.
function measuredChsh(line:string) {
  return author.test(line) && /\bCHSH\b/iu.test(line) && !violation.test(line) &&
    /\b(?:trials?|experiment\w*|measur\w*)\b/iu.test(line) &&
    /\b(?:we|our (?:experiment|measurements?|results?|data)|this experiment|and|trials?,?)\s+(?:we\s+)?(?:find|found|measure(?:d)?|observe(?:d)?|obtain(?:ed)?|report(?:ed)?)\s+(?:that\s+|an?\s+|CHSH\s+|value\s+of\s+){0,3}\$?S\s*(?:=|≈)/iu.test(line) &&
    !/\b(?:goal|threshold|require\w*|design\w*|target\w*|model|needed|expected|forecast\w*)\b/iu.test(line) &&
    chshValues(line)==='measured';
}
function bellResult(s:string) {
  if (reject(s) || separate.test(s) || !bell.test(s) || !author.test(s)) return false;
  // Explicit wording cannot bypass a conflicting measurement.
  const values=chshValues(s);
  if (values==='conflict')return false;
  if (/\b(?:look\w* for|search\w* for|test\w* for|whether|possible|potential|capable of|needed for|required for|necessary for|aim\w* at|could|towards?|designed for)\b|是否|旨在|试图|所需|可能|有望/iu.test(s)) return false;
  if (violation.test(s) && (reportedViolation.test(s) || violatedInequality.test(s) || observedViolation.test(s)))
    return /\b(?:experiment\w*|observ\w*|report\w*|measur\w*|demonstrat\w*|find|found)\b|实验|测得|观测/iu.test(s);
  // The reported value itself may establish the comparison in CHSH form.
  return values==='measured' && sentences(s).some(measuredChsh);
}

// A supporting quote must not hide an inconsistent value in the
// surrounding description of this same experiment.
function contraryReading(context:string) {
  return sentences(context).some(line=>
    /\bS\s*(?:=|≈)/u.test(line) && bell.test(line) && author.test(line) && !background.test(line) &&
    !projected.test(line) && !separate.test(line) && chshValues(line)==='conflict');
}

function closesBoth(s:string,row=s) {
  if (reject(row) || separate.test(row) || !loophole.test(s) || !locality.test(s) || !detection.test(s)) return false;
  if (!closed.test(s) || /\b(?:only|except|open|but|although|unlike|one of|either|retain\w*|discuss\w*|ignore\w*|leave\w*|left|postpone\w*|intend\w*)\b|仅|只[有解]|除外|但|仍|保留|未能|讨论/iu.test(row)) return false;
  // For a shared verb, the two named loopholes must be its objects.
  // Two clauses need to establish their protections independently.
  const pair = /\b(?:detection|locality)(?:\s+loop[- ]?holes?)?\s+(?:and|as well as|&)\s+(?:the )?(?:detection|locality)\s+loop[- ]?holes?\b|(?:定域性|局域性|探测|检测)(?:漏洞)?(?:和|与|及|、)(?:定域性|局域性|探测|检测)漏洞/iu;
  if (!pair.test(s)) {
    const parts=s.split(/\s*(?:\b(?:while|and)\b|[,;；，])\s*/iu);
    if (!parts.some(t=>detection.test(t) && closed.test(t)) ||
        !parts.some(t=>locality.test(t) && (closed.test(t) || /\b(?:ensure|satisfy|fulfil\w*)\b.{0,32}\blocality conditions?\b/iu.test(t)))) return false;
  }
  return true;
}

function supportsBell(citations:Passage[],abstract:string,windows:string[],requiredQuote?:string) {
  const context=clean(abstract);
  if (contraryReading(context))return false;
  const contradiction=/\b(?:retain\w*|left open|remains? unresolved|not addressed|unaddressed|unclosed)\b|未处理|仍有|保留|\b(?:not free (?:from|of)|(?:do|does|did|could) not (?:close|eliminate)|remains? (?:open|unresolved)|still open)\b|未解决|未关闭|尚存|仍然存在/iu;
  if (context.split(/(?<=[.!?。])\s*/u).some(s=>loophole.test(s) && (locality.test(s)||detection.test(s)) &&
      contradiction.test(s) && !background.test(s))) return false;
  for (const result of citations) {
    if (!bellResult(clean(result.row)) || !bellResult(clean(result.quote)) ||
        fromSimulation(clean(result.row),context) || !bell.test(result.quote) ||
        !(violation.test(result.quote) || /\bS\s*=/u.test(result.quote))) continue;
    for (const proof of citations) {
      if (requiredQuote && result.quote!==requiredQuote && proof.quote!==requiredQuote) continue;
      const s=clean(proof.quote),row=clean(proof.row);
      if (!closesBoth(s,row)) continue;
      if (proof===result) {
        // An ID may span an entire abstract. The two facts still have
        // to occur in one sentence or in adjacent statements.
        const lines=sentences(s);
        if (lines.some((line,i)=>closesBoth(line)&&lines.slice(Math.max(0,i-1),i+2).some(bellResult)))return true;
        continue;
      }
      if (result.body || proof.body) continue;
      const a=clean(result.row),b=clean(proof.row);
      // The verification packet can concatenate unrelated excerpts.
      // Adjacency has to hold inside one original evidence window.
      const left=sentences(a),right=sentences(b);
      const resultFirst=bellResult(left.at(-1)||"")&&closesBoth(right[0]||"");
      const proofFirst=closesBoth(right.at(-1)||"")&&bellResult(left[0]||"");
      if (windows.some(t=>{
        const source=clean(t);
        return resultFirst&&source.includes(a+" "+b) || proofFirst&&source.includes(b+" "+a);
      })) return true;
    }
  }
  return false;
}

export function missingQuantumResult(target:string,citations:Passage[],abstract:string,claim=false,
  windows:string[]=[abstract],requiredQuote?:string) {
  if (!target || !sql.test(target) && !bell.test(target)) return false;
  const s=clean(target).replace(/^有没有/u,"");
  if (projected.test(s) || denied.test(s) || background.test(s)) return false;
  if (belowLimit(s) && (claim || actual.test(s)))
    return reversed.test(abstract) || !supportsSensor(s,citations,abstract,requiredQuote);
  const allClosed=/\bloophole[- ]free(?:\s+experimental)?\s+(?:test of |violation of )?(?:the |a )?(?:Bell|CHSH)\b|\b(?:Bell|CHSH)\b.{0,42}\b(?:is|was|are|were) loophole[- ]free\b|无漏洞(?:的)?(?:贝尔|Bell)|(?:贝尔|Bell).{0,18}(?:无漏洞|漏洞全关闭)/iu;
  if ((joint(s) || allClosed.test(s)) && (claim || violation.test(s) || closed.test(s)))
    return reversed.test(abstract) || !supportsBell(citations,abstract,windows,requiredQuote);
  return false;
}

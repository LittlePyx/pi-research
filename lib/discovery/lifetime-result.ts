import { quantityValue } from "./quantity-value.ts";
import { canonicalMeasurement, normalizeMeasurementText } from "./claim-measurements.ts";
import { established, sentences } from "./statement-context.ts";

// A logical lifetime, the physical memory's lifetime, the duration of a
// control sequence, and an improvement in percent are distinct results.
const lifetime=/\b(?:logical(?:[- ](?:qubit|memory|storage|state|information|quantum)){0,3}[- ](?:lifetime|(?:storage|coherence|memory) time)|(?:lifetime|storage time) of (?:the |our |a )?(?:encoded|logical) (?:qubit|state|memory)|logical (?:state|qubit|memory) (?:survives?|lasts?|is preserved|is stored))\b|逻辑(?:量子|比特|存储|编码|态|信息|的){0,5}(?:寿命|保持时间|存储时间)/iu;
const relativeLimit=/\blogical (?:qubit|memory|state)\b.{0,36}\bbeyond the photon[- ]lifetime limit\b/iu;
const change=/\b(?:improv\w*|extend\w*|longer|increas\w*|gain\w*|enhanc\w*|decreas\w*|shorter|reduc\w*)\b|提升|提高|增长|增加|延长|下降|缩短|减少/iu;
const decrease=/\b(?:decreas\w*|shorter|reduc\w*)\b|下降|缩短|减少/iu;
const notMeasured=/\b(?:simulat\w*|predict\w*|assum\w*|target\w*|require\w*|seek\w*|aim\w*|would|expect\w*|previous\w*|prior|formerly|earlier|baseline|theor\w*|might|could|may|not yet|never|no evidence|no indication|not observed|failed|cannot|can reach|desired|hypothetical|estimate from|rather than|instead of|not|neither|cannot|without|goal|unachiev\w*|unattain\w*|if|whether)\b|仿真|模拟|预测|预计|假设|目标|有望|计划|未能|未达到|未经|未超过|未高于|不能|从未|尚未|未见|理论|没有|而非|此前|既有|对照|需达到|可望/iu;
const unrelated=/\b(?:physical|photon|bare|uncorrected|pulse|latency|cycle|initial|before|delay|trial|experiment|sequence|readout|protocol|process|acquisition|operation|gate|reset|duration|fidelity|probability|error|confidence|uncertainty|accuracy|success|runs?|time per)\b|物理|光子|无纠错|未纠错|纠错前|脉冲|周期|延迟|时延|保真度|错误|成功率|概率|置信|误差|次数|实验用时|测量时间|序列时长|操作时间/iu;

type Direction="gt"|"ge"|"lt"|"le"|"eq";
function comparison(before:string,after:string):Direction {
  const left=before.replace(/(?:约|大约|\babout|\bapproximately|提升|提高|延长|增加|达到|增长|了|为|至|到|[\s(（])*$/iu,"");
  if (/(?:不低于|不少于|至少|不短于|下限|下界|\blower (?:limit|bound)(?: of)?|≥|>=|\bat least|\bminimum(?: of)?|\bno (?:less|shorter) than)$/iu.test(left) || /^\s*(?:以上|or longer\b|or more\b)/iu.test(after))return "ge";
  if (/达到(?:了)?\s*$/u.test(before))return "ge";
  if (/(?:不超过|不高于|至多|最多|上限|上界|\bupper (?:bound|limit)(?: of)?|\b(?:limited|up) to|≤|<=|\bat most|\bmaximum(?: of)?|\bno (?:more|longer) than)$/iu.test(left)||/^\s*以下/u.test(after))return "le";
  if (/(?:超过|大于|高于|长于|>|超|\b(?:more|greater|longer) than|\bexceed(?:s|ed|ing)?|\babove|\bover)$/iu.test(left))return "gt";
  if (/(?:小于|低于|短于|少于|不足|<|\b(?:less|lower|shorter) than|\bbelow|\bunder)$/iu.test(left))return "lt";
  return "eq";
}

function normalizeTimeAmounts(text:string) {
  return text.replace(/(?:百分之[零〇一二三四五六七八九十百千萬万两兩点]+|(?:\d+(?:\.\d+)?\s*[千萬万]|[零〇一二三四五六七八九十百千萬万两兩点]+)(?=\s*(?:[纳微毫皮]?秒|%)))/gu,part=>{
    const percent=part.startsWith("百分之");
    const amount=quantityValue((percent?part.slice(3):part).replace(/\s/gu,""));
    return Number.isFinite(amount)?String(amount)+(percent?"%":""):part;
  });
}

function readings(text:string) {
  const clean=normalizeMeasurementText(normalizeTimeAmounts(text.normalize("NFKC"))).replace(/\\pm\b/gu,"±").replace(/\\[()]/gu,"")
    .replace(/\b([uμ])\s*s\b/gu,"μs").replace(/μ\s+s\b/gu,"μs").replace(/\s+/gu," ");
  // Parse a repeated unit on the uncertainty separately, including when
  // it uses a different prefix. The uncertainty is never a second result.
  const numbers=/(?<![\d.+-])(\d+(?:\.\d+)?|\.\d+)(?:\s*±\s*(\d+(?:\.\d+)?|\.\d+))?\s*-?\s*(percent|ms|μs|ns|ps|s)\b(?:\s*±\s*(\d+(?:\.\d+)?|\.\d+)\s*(percent|ms|μs|ns|ps|s)\b)?/gu;
  return [...clean.matchAll(numbers)].map(m=>{
    const before=clean.slice(0,m.index),after=clean.slice(m.index+m[0].length);
    const convert=(s:string,unit:string)=>canonicalMeasurement(s,unit).split("=")[1];
    const uncertain=Boolean(m[2] || m[4]);
    return {before,after,dir:comparison(before,after),percent:m[3]==="percent",
      value:convert(m[1],m[3]),error:uncertain ? convert(m[2]||m[4],m[5]||m[3]) : "0",
      ambiguous:Boolean((m[5] && (m[5]==="percent")!==(m[3]==="percent")) || (m[2] && m[4]) ||
        /^\s*±/u.test(after) || /(?:\d\s*(?:-|~|至|到)|±)\s*$/u.test(before))};
  });
}

type Quantity=ReturnType<typeof readings>[number];

// Align decimal exponents before adding the uncertainty. Binary floats
// can make a boundary like (105 ± 5) ms fall below 0.1 s.
function sameScale(...values:string[]) {
  const decimals=values.map(s=>s.split("e"));
  const min=Math.min(...decimals.map(([,e])=>Number(e||0)));
  return decimals.map(([digits,e])=>BigInt(digits+"0".repeat(Number(e||0)-min)));
}

function sufficient(need:Quantity,found:Quantity) {
  if(need.ambiguous || found.ambiguous || need.percent!==found.percent)return false;
  const approximate=/(?:about|approximately|roughly|约|近似|≈)\s*$/iu.test(found.before);
  if(need.dir==="eq")return !approximate && found.dir==="eq" && found.value===need.value && found.error==="0";
  const lower=need.dir==="gt"||need.dir==="ge";
  if (found.dir!=="eq" && lower!==(found.dir==="gt"||found.dir==="ge"))return false;
  const [value,error,target]=sameScale(found.value,found.error,need.value);
  const edge=lower?value-error:value+error;
  if(edge===target)return !approximate&&(need.dir==="ge"||need.dir==="le"||found.dir===need.dir);
  return lower?edge>target:edge<target;
}

// Require a connection to the value itself. "From 120 ms to 75 ms" is a
// result of 75 ms. A percentage at the end of a sentence can be fidelity.
function tiedToLifetime(s:string,m:Quantity,loss:boolean) {
  const prior=m.before.match(lifetime) || (m.percent?m.before.match(relativeLimit):null);
  const encoded=/\bencoded lifetime (?:of |is |was )?$/iu.test(m.before) &&
    /^\s*for (?:the |a |our )?logical qubit\b/iu.test(m.after);
  const next=m.after.match(lifetime);
  if(encoded && !m.percent)return true;
  if ((!prior&&!next) || /(?:\bfrom|从|由|±)\s*$/iu.test(m.before) || /^\s*(?:before|prior to|纠错前)/iu.test(m.after))return false;
  const link=prior?m.before.slice((prior.index||0)+prior[0].length):m.after.slice(0,next!.index);
  if (!prior && /\b(?:and|or|with|then|versus|but|of (?:the )?measurements?)\b|和|及|与|而|且|[，,]/iu.test(link))return false;
  if (link.length>85 || unrelated.test(link) || /\b(?:range|between|another|elsewhere)\b|范围|之间|其他/iu.test(link) ||
      /\b(?:versus|compared|vs|against|alongside|had been)\b|对比|相较/iu.test(link) ||
      /^\s*(?:for (?:the )?(?:physical|bare)|(?:physical|photon|gate|pulse|delay|cycle|reset|experiment|trial)\b|的?(?:物理|周期|延迟|脉冲|光子))/iu.test(m.after))return false;
  if (prior && readings(link).length && !/(?:\bto|到|至)\s*$/iu.test(link))return false;
  if(m.percent)return (change.test(s)||relativeLimit.test(s)) && decrease.test(s)===loss &&
    !/(?:\bto|至|到)\s*$/iu.test(m.before) && !/^\s*(?:more|less|of (?:the|its|a))\b/iu.test(m.after) &&
    !/^\s*(?:of (?:runs|trials|experiments)|confidence|fidelity|error|的?(?:实验|保真度|错误))/iu.test(m.after);
  return !/(?:\bby|增加了?|提升了?|延长了?|缩短了?)\s*$/iu.test(m.before);
}

export function missingLifetimeResult(request:string,excerpts:string[]) {
  // Normalize duration requests only. Never turn a target or a prediction in evidence into a measurement.
  request=request
    .replace(/\b(?:kept|keep|keeping) (?:a |the )?logical (qubit|state|memory) alive\b/giu,"logical $1 lifetime")
    .replace(/逻辑(?:量子)?(?:比特|态)(?:的)?(?:能|可)?(至少|至多|不低于|不超过)?(?:能|可)?(?:存活|保持|维持)(?=\s*(?:至少|至多|不低于|不超过|超过|达到|[\d一二三四五六七八九十百]))/gu,"逻辑寿命$1");
  if(!lifetime.test(request))return false;
  const needs=readings(request).filter(n=>!n.percent||change.test(request));
  if(!needs.length)return false;
  const values=excerpts.flatMap(sentences).flatMap(s=>s.split(/\b(?:but|however)\b|但是|然而/iu))
    .filter(s=>established(s)&&!notMeasured.test(s))
    .flatMap(s=>readings(s).filter(m=>tiedToLifetime(s,m,decrease.test(request))));
  const meets=(n:Quantity)=>values.some(v=>sufficient(n,v));
  return needs.length>1 && /(?:或|\bor\b)/iu.test(request) ? !needs.some(meets) : !needs.every(meets);
}

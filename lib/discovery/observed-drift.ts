import {canonicalMeasurement} from "./claim-measurements.ts";
import {cleanBoundText as text} from "./bound-direction.ts";

const drift=/\bredshift[- ]drift\b|\btime derivative of (?:the )?(?:cosmological )?redshift\b|红移(?:漂移|随时间(?:的)?变化)/iu;
const spectrum=/\b(?:spectra|spectroscopy|spectroscopic|spectrum|spectral lines?|H ?I 21 ?cm absorption|Ly[ -]?(?:a|α) cells?)\b|光谱|谱线/iu;
const object=/\b(?:quasars?|qsos?|galax(?:ies|y)|astronomical (?:objects?|spectra)|extragalactic|distant absorbers?|H ?I 21 ?cm absorption|Ly[ -]?(?:a|α) cells?)\b|类星体|星系|天体|河外/iu;
const quasar=/\b(?:quasars?|qsos?)\b|类星体/iu;
const galaxy=/\bgalax(?:y|ies)\b|星系/iu;
const empirical=/\b(?:observ\w+|measur\w+|empirical|actual|constraints?|limits?|bounds?|detect\w*|upper[- ]limits?)\b|实测|测量|测得|观测|检出|探测到|实证|约束|上限/iu;
const limit=/\b(?:constraints?|limits?|bounds?|constrain\w*)\b|约束|上限|上界/iu;
const forecast=/\b(?:forecasts?|predictions?|feasibility|proposals?|simulated|synthetic)\b|预报|预测|可行性|模拟/iu;

export function driftRequirement(clause:string) { return drift.test(text(clause)); }

type Request={value:boolean; detection:boolean; onlyLimit:boolean; quasars:boolean; galaxies:boolean};
export function requestedSpectralDrift(scope:string,required=scope):Request|undefined {
  const s=text(scope);
  if (!drift.test(s) || !empirical.test(s) || !spectrum.test(s))return;
  if (!object.test(s) && !/\b(?:cosmolog\w*|cosmic|astronom\w*)\b|宇宙|天文/iu.test(s))return;
  if (forecast.test(s) && !/(?:alone (?:are adjacent|do(?:es)? not count)|exclude|do not include|不算|排除|不包括)/iu.test(s))return;
  const atoms=text(required);
  const alternatives=/\bor (?:an? |the )?(?:empirical |measured |observational )?(?:upper[- ])?(?:limits?|bounds?|constraints?)\b|(?:约束|上限|上界)或(?:者)?(?:测量|实测|检出)|或者?(?:给出|得到|获得)?(?:观测|实测)?(?:约束|上限|上界)/iu.test(s);
  const detection=!alternatives && /\b(?:detections?|detect(?:ed|ing)?|non[- ]?zero)\b|检出|探测到|非零/iu.test(s);
  const value=!alternatives && (/\b(?:numerical (?:values?|measurements?)|measured values?)\b|数值/iu.test(s) ||
    /\b(?:exclude|excluding|not|no) (?:upper )?limits?\b|仅(?:给出?|有)?上限不算/iu.test(atoms));
  const onlyLimit=!alternatives && /\b(?:upper[- ](?:limits?|bounds?))\b|上限|上界/iu.test(s);
  return {value,detection,onlyLimit:onlyLimit&&!value,quasars:quasar.test(s)&&!galaxy.test(s),galaxies:galaxy.test(s)&&!quasar.test(s)};
}

// Test the named result in the primary excerpt and in the surrounding
// sentence. Spectra or numbers elsewhere in an abstract cannot supply it.
const hypothetical=/\b(?:simulat\w*|virtual|generated|toy|projected|noise reali[sz]ations?|synthetic|artificial|mock|model(?:led|ed|s)?|numerical|laboratory|ideal(?:ized)?|noise[- ]only|illustrative|procedur\w*|theoretical|assum\w*|can|cannot|could|will|would|may|might|should|future|potential|feasibility|aim\w*|forecast\w*|expect\w*|predict\w*|anticipat\w*|plan\w*|propos\w*|test whether|if|whether|hypothes\w*|unable|not|no|rather than|instead of)\b|模拟|理想条件|生成的|数值实验|计划|可行性|将来|未来|预计|预测|人造|预期|假设|理论|可能|有望|尚未|没有|并非|未能|不能|无法|未测得|未检出/iu;
const misattributed=/\b(?:taken from|adopted from|citation|cited|prior|other authors|previous\w*|published|earlier|literature|reproduce|reported by|obtained by|et al|quoted|their|according to)\b|既有|先前|以往|前人|他人|转引/iu;
const otherQuantity=/\b(?:systematic\w*|calibration|wavelength references?|spectrometers?|spectrographs?|attributable|intrinsic|(?<!high[ -])resolution|precision|sensitivity|calibration lamp|reference lamp|instrumental|peculiar|outflows?|binary star|barycentric|caused by|induced by|due to|timing data|noise estimates?|errors?)\b|误差|精度|仪器|灯谱|波长标定|灵敏度|拟合残差|流程|本动|未使用|所需的条件|\b(?:atomic clocks?|foreground (?:star|binary)|the earth|for illustration|thought experiment)\b/iu;
const revoked=/(?:\b(?:our|this|that|these|the|apparent) (?:quoted |apparent |claimed |inferred |reported )?(?:upper |drift )?(?:observations?|measurements?|limits?|bounds?|constraints?|results?|detection|signal|drift)\b[^.!?。]{0,85}\b(?:retract\w*|withdrawn|incorrect|invalid|not valid|unreliable|spurious|art[ei]fact|due to|not confirmed|vanish\w*|disappear\w*)\b|\bwe (?:retract|withdraw) (?:this|the|our) (?:limit|measurement|bound|result|detection)\b)|(?:该|我们|本文).{0,18}(?:测量|结果|约束|上限)(?:无效|已撤回|有误|已经作废|作废|来自仪器)/iu;
const notDetection=/\b(?:consistent with (?:zero|the null)|compatible with zero|non[- ]detection|no (?:detection|evidence)|without a detection)\b|与零一致|不显著|未检出/iu;
const action=/\b(?:we (?:also |directly |further )?(?:measure[d]?|determine|derive|infer|obtain|report|set|constrain|detect|estimate|find|place|give)|we (?:use|analyze) .{2,92} to (?:place|set|derive|infer|obtain|measure|constrain)|(?:our |the [^.;]{0,58}in our )[^.;]{3,90} (?:give|yield|establish)|the spectra [^.;]{3,72} yield)\b/iu;
const resultWords=/^(?:(?:a|the|an|new|first|direct|observational|observed|empirical|spectroscopic|tight|upper|limits?|bounds?|constraints?|measurements?|of|on|for|secular|cosmological|cosmic|robust|precise|value|strong|detection|\d+(?:[.]\d+)?(?:[- ]sigma| per cent|%|σ))\s+)*$/iu;
const inequality=/(?:[<≤]|\b(?:less than|at most)\b|\bbelow\b|小于|低于|不超过)/iu;
// Link a number to a rate with time units. A line's wavelength, the
// sample size, the redshift or the time between observations is not a rate.
function rateReading(after:string) {
  const normalized=after.replace(/[${}^]/gu,"").replace(/[−–]/gu,"-");
  const value=/^\s*(?:(?:of|to be|is|at)\s+|[=:]\s*|为\s*)?\(?([+-]?\d+(?:\.\d+)?)(?:\s*(?:±|\+\/-)\s*\d+(?:\.\d+)?)?\)?\s*(?:[×x]\s*10(-?\d+)\s*)?/iu.exec(normalized);
  if(!value)return;
  const unit=/^(?:(?:([ck]?m|centimet(?:er|re)s?)\s*(?:\/\s*s|s\s*-1|per second)\s*)?(?:\/\s*|per\s+)(?:yr|year)s?\b|(?:([ck]?m)\s*s\s*-1\s*)?(?:yr|year)\s*-1\b|(厘米|米)每秒每年)/iu.exec(normalized.slice(value[0].length));
  if(!unit)return;
  const distance=unit[1]||unit[2]||unit[3];
  const shift=!distance?0:/^(?:c|厘米)/iu.test(distance)?-2:/^k/iu.test(distance)?3:0;
  return canonicalMeasurement(value[1]+"e"+(Number(value[2]||0)+shift),distance?"m/s/yr":"/yr");
}
const reportedRate=(after:string)=>!!rateReading(after);
function namedRate(s:string) {
  const name=drift.exec(s);
  return name && rateReading(s.slice(name.index+name[0].length));
}
function supportsResult(s:string,request:Request) {
  const match=drift.exec(s);
  if(!match||hypothetical.test(s)||misattributed.test(s)||
      otherQuantity.test(s.replace(/\bafter correcting for instrumental (?:variations|drift)\b/giu,"")))return false;
  const before=s.slice(0,match.index),after=s.slice(match.index+match[0].length);
  const isLimit=limit.test(s)||inequality.test(after);
  if(request.onlyLimit && !(inequality.test(after)||/\bupper[- ](?:limits?|bounds?)\b|上限|上界/iu.test(s)) || request.value && (isLimit || !reportedRate(after)) ||
      request.detection && (isLimit || notDetection.test(s) || !/\bdetect(?:ed|ion)?\b|检出|探测到/iu.test(s)))return false;
  if(/(?:我们|本文|本研究)/u.test(before)) {
    if(/(?:测得|探测到)(?:了)?(?:宇宙学)?$/u.test(before))return true;
    if(!isLimit)return false;
    return /(?:给出|得到|获得)(?:了)?(?:宇宙学)?$/u.test(before) ||
      /(?:我们|本文|本研究)对(?:宇宙学)?$/u.test(before)&&/^(?:给出|得到|获得)/u.test(after);
  }
  const verb=action.exec(before);
  if (!verb || (/^the /iu.test(verb[0])&&!/\bin our /iu.test(verb[0])&&!/\bin this work\b/iu.test(after)) || !resultWords.test(before.slice(verb.index+verb[0].length).trimStart()))return false;
  if (!/^(?:\s*$|[.,;:(!?]|\s+(?:(?:of|using|from|in|with|at|for|to be|based on|through|on|without a detection|by (?:measuring|combining|comparing|using))\b|[=≤<]))/iu.test(after))return false;
  const prefix=before.slice(verb.index);
  return /\b(?:measur\w*|determin\w*|detect\w*|constrain\w*)\b/iu.test(prefix) || limit.test(prefix) || reportedRate(after);
}

// The spectra must supply the result, not be a second part of the work.
// Reject a bare juxtaposition, a second method or a different target.
function attributedSpectra(s:string,observed:(part:string)=>boolean) {
  const match=drift.exec(s);
  if(!match||/\b(?:independent of|without (?!a detection\b)|absence of|single[- ]epoch|one[- ]epoch|in contrast|review of|other studies|discuss|luminosity distances?|time delays?|clustering|considered separately)\b|未采用|另展示|未使用/iu.test(s))return false;
  const before=s.slice(0,match.index),after=s.slice(match.index+match[0].length);
  if(/[\u4e00-\u9fff]/u.test(before)){
    const source=/(?:使用|利用|基于|结合|通过|根据|用|从)([^，。；,]{1,42}?(?:光谱|谱线)(?:观测|数据|分析|中|的)?)(?=[，,]|我们|本文|本研究|测得|探测到|给出|得到|获得)/u.exec(before);
    return !!source && observed(source[1]);
  }
  const verb=action.exec(before);
  if(!verb)return false;
  const method=(part:string)=>observed(part.split(/\s+(?:and|but|whereas|while|unlike|compared (?:to|with))\s+|[,.;:]/iu,1)[0]);
  const lead=before.slice(0,verb.index);
  if(/^\s*(?:using|with|from|based on|by comparing)\b/iu.test(lead)&&method(lead))return true;
  if(/^(?:our |the |we (?:use|analyze) )/iu.test(verb[0])&&method(verb[0]))return true;
  if(/\bspectroscop\w*\b/iu.test(before)&&observed(before+" "+after))return true;
  const from=/\b(?:using|with|from|in|based on|through|by (?:measuring|combining|using))\s+([^,.;]{2,124})/iu.exec(after);
  if(!from || !method(from[1]))return false;
  const quantity=after.slice(0,from.index).trim();
  return !quantity||reportedRate(quantity)||/^of (?:the )?(?:distant )?(?:galaxies|quasars?|absorbers?|absorbing systems)$/iu.test(quantity);
}

type Citation={quote:string;row:string;body:boolean};
// In rate tables the symbol may appear in the result and its definition
// in the observational method. Require both as explicit abstract citations.
// A fitted trend with uncertainty still cannot establish a detection.
const redshiftRate=/\bdz\s*\/\s*dt(?:_?(?:obs|o))?\b/iu;
function linkedRate(request:Request,document:string,[main,...rest]:Citation[],observed:(part:string)=>boolean) {
  if (main.body || request.detection || request.onlyLimit) return false;
  const claim=text(main.quote);
  const result=(s:string)=>{
    const symbol=redshiftRate.exec(s);
    if(!symbol || hypothetical.test(s) || misattributed.test(s) || otherQuantity.test(s) || inequality.test(s)) return false;
    const left=s.slice(0,symbol.index),right=s.slice(symbol.index+symbol[0].length);
    return /\b(?:observed|monitored|measured)\s+(?:over|for|across)\s+\d+(?:[.]\d+)?\s+(?:yr|year)s?\s+(?:show|yield|give)(?:s|ed)?\s+$/iu.test(left) &&
      /^\s*=/u.test(right) && reportedRate(right);
  };
  if(!result(claim)||!result(text(main.row)))return false;
  const start=document.indexOf(claim);
  if(start<0||start!==document.lastIndexOf(claim))return false;
  const cited=rest.filter(c=>!c.body).map(c=>({...c,quote:text(c.quote),row:text(c.row)}));
  return cited.some(c=>{
    const at=document.indexOf(c.quote),end=at+c.quote.length;
    if(at<0||at!==document.lastIndexOf(c.quote)||end>start||start-end>480||!drift.test(c.quote)||
       !observed(c.quote)||hypothetical.test(c.row)||misattributed.test(c.row)||otherQuantity.test(c.row)||
       !/\bwe (?:measure|present|use|report|obtain)\b.*\b(?:multiple epochs|multi[- ]epoch|several epochs)\b/iu.test(c.quote)||
       redshiftRate.exec(c.quote)?.[0].toLowerCase()!==redshiftRate.exec(claim)?.[0].toLowerCase())return false;
    const between=document.slice(end,start).trim().replace(/^[.。]\s*/u,'');
    if (!between) return true;
    // A method comparison may separate the definition and result. Require the
    // source actually retained in the analysis, next to the numerical result.
    if (hypothetical.test(between) || drift.test(between) || redshiftRate.test(between) ||
        /\b(?:different|other (?:sources|authors)|another|attributed to a new)\b/iu.test(between))return false;
    return cited.some(row=>between.endsWith(row.quote) && !hypothetical.test(row.row) && !misattributed.test(row.row) &&
      /\bwe (?:derive|obtain) (?:robust )?constraints using (?:[^.;]+ )?(?:spectra|data)[.]?$/iu.test(row.quote));
  });
}
export function supportsSpectralDrift(request:Request,abstract:string,citations:Citation[]) {
  const [main,...rest]=citations;
  if(!main||revoked.test(text(abstract))||
      /\b(?:all (?:quasar |galaxy )?(?:spectra|data) (?:are|were) (?:synthetic|artificial|simulated)|(?:this is|we present) (?:a |an )?(?:worked )?simulation only)\b|均为模拟光谱/iu.test(abstract))return false;
  const claim=text(main.quote),row=text(main.row);
  const observed=(s:string)=>spectrum.test(s)&&object.test(s)&&(!request.quasars||quasar.test(s))&&(!request.galaxies||galaxy.test(s));
  if(request.detection && /\b(?:the|this|our) (?:observed |apparent )?(?:result|signal|measurement|drift) (?:is |remains )?(?:consistent|compatible) with (?:zero|the null)\b|(?:该|本次)(?:信号|结果|测量)与零一致/iu.test(text(abstract)))return false;
  if(!drift.test(claim)&&redshiftRate.test(claim))return linkedRate(request,text(abstract),citations,observed);
  if(!supportsResult(claim,request)||!supportsResult(row,request)||revoked.test(row))return false;
  if(observed(claim))return attributedSpectra(claim,observed)&&attributedSpectra(row,observed);
  // Only join two cited adjacent abstract sentences with an explicit
  // reference back to the spectra. Do not splice body or distant fragments.
  if(main.body||!/(?:\b(?:from|using|with) (?:these (?:spectra|observations|measurements|data)|this sample)\b|基于这些光谱)/iu.test(claim))return false;
  const document=text(abstract),end=document.indexOf(claim);
  if(end<0||end!==document.lastIndexOf(claim))return false;
  return rest.some(c=>{
    const intro=text(c.quote),at=document.indexOf(intro),source=text(c.row);
    if(c.body||at<0||at!==document.lastIndexOf(intro)||at+intro.length>end||
        !observed(intro)||hypothetical.test(source)||misattributed.test(source)||
        !/\b(?:observ\w*|measur\w*|obtain\w*|collected|acquired)\b|实测|观测/iu.test(intro))return false;
    return /^[\s.。]*$/u.test(document.slice(at+intro.length,end));
  });
}

export function driftClaimConflict(claim:string,citations:string[]) {
  if (!drift.test(claim)) return false;
  const s=text(claim);
  if (forecast.test(s)||notDetection.test(s)) return false;
  const detection=/\b(?:detect(?:ed|ion|s)?|non[- ]?zero)\b|\bobserved (?:an? |the )?(?:cosmological )?redshift[- ]drift\b|检出|探测到|观测到|非零/iu.test(s);
  const measured=/\bmeasur(?:e[ds]?|ement)\b|测得|实测/iu.test(s);
  const onlyLimit=/\bupper[- ](?:limits?|bounds?)\b|上限|上界/iu.test(s);
  const rate=namedRate(s);
  if (!detection&&!measured&&!onlyLimit&&!rate) return false;
  const request={detection,onlyLimit,value:false,quasars:false,galaxies:false};
  return !citations.some(part=>{
    const source=text(part);
    return supportsResult(source,request) && (!rate || rate===namedRate(source)) &&
      (onlyLimit||!limit.test(source)&&!inequality.test(source));
  });
}

import { supportsReconstructionClaims } from "./reconstruction-values.ts";
import { supportsSignalClaims } from "../direct-measurement.ts";

// Only unambiguous written units. A date, iteration index or name containing
// a number cannot authenticate a measurement. Do not round to a tolerance.
const units:Record<string,[string,number]> = {
  ratio:["%",2], percent:["%",0], ppm:["%",-4], pp:["pp",0], sigma:["σ",0], celsius:["°C",0],
  s:["s",0], ms:["s",-3], μs:["s",-6], ns:["s",-9], ps:["s",-12],
  Hz:["Hz",0], kHz:["Hz",3], MHz:["Hz",6], GHz:["Hz",9], THz:["Hz",12], mHz:["Hz",-3],
};

export {normalize as normalizeMeasurementText,canonical as canonicalMeasurement};

function normalize(text:string) {
  return text.normalize("NFKC").replace(/[−–—]/gu,"-")
    .replace(/\\(?:mathrm|text|operatorname)\s*\{([^{}]+)\}/gu,"$1")
    .replace(/\\mu\b/gu,"μ").replace(/\\sigma\b/gu,"σ").replace(/\\%/gu,"%")
    .replace(/\^?\{?\\circ\}?/gu,"°").replace(/\\[!,; ]|[$~{}]/gu,"")
    .replace(/(\d),(?=\d{3}(?:\D|$))/gu,"$1")
    .replace(/\\leq?\b/gu,"≤").replace(/\\geq?\b/gu,"≥")
    .replace(/(?<=[\d%])\s*-\s*(?=\d)/gu," - ")
    .replace(/百分之\s*(\d+(?:\.\d+)?)/gu,"$1%")
    .replace(/percentage[- ]points?\b|个百分点|\bp\.p\.(?=\s|$)/giu," pp")
    .replace(/parts? per million\b/giu," ppm")
    .replace(/percent\b|pct\b|%/giu," percent")
    .replace(/sigma\b|σ/giu," sigma")
    .replace(/°\s*C\b|degrees? Celsius\b|摄氏度/giu," celsius")
    .replace(/milliseconds?\b|毫秒/giu," ms").replace(/microseconds?\b|微秒/giu," μs")
    .replace(/nanoseconds?\b|纳秒/giu," ns").replace(/picoseconds?\b|皮秒/giu," ps")
    .replace(/seconds?\b|秒/giu," s")
    .replace(/吉赫兹|吉赫/gu," GHz").replace(/兆赫兹|兆赫/gu," MHz").replace(/千赫兹|千赫/gu," kHz")
    .replace(/赫兹/gu," Hz").replace(/\s+/gu," ");
}

function canonical(number:string,unit:string) {
  const [name,shift]=units[unit] ?? [unit,0];
  // Convert decimal prefixes by shifting the exponent, preserving every
  // significant digit. In particular, ms, μs, MHz and mHz are distinct.
  const [base,e="0"]=number.toLowerCase().split("e");
  const [whole,decimal=""]=base.replace(/^[+-]/u,"").split(".");
  const digits=(whole+decimal).replace(/^0+/u,"");
  if(!digits)return name+"=0";
  const mantissa=digits.replace(/0+$/u,"");
  return name+"="+(base.startsWith("-")?"-":"")+mantissa+"e"+(Number(e)+shift-decimal.length+digits.length-mantissa.length);
}

function limit(before:string,after:string) {
  if(/(?:no (?:more|higher) than|not (?:more|greater) than|upper (?:limit|bound)(?: of)?|at most|up to|≤|<=|不超过|至多|不高于|不大于|上(?:限|界)\s*[为是]?)\s*$/iu.test(before) ||
     /^\s*(?:or less|or lower|以下|以内)/iu.test(after))return "upper";
  if(/(?:no (?:less|lower) than|not less than|lower (?:limit|bound)(?: of)?|at least|≥|>=|至少|不低于|不小于|下(?:限|界)\s*[为是]?)\s*$/iu.test(before) ||
     /^\s*(?:or more|or higher|以上)/iu.test(after))return "lower";
  if(/(?:below|under|less than|lower than|<|低于|小于|不足)\s*$/iu.test(before))return "below";
  if(/(?:above|over|greater than|more than|higher than|>|超过|高于|大于)\s*$/iu.test(before))return "above";
  if(/(?:between\s+\d+(?:\.\d+)?\s+and|\d+(?:\.\d+)?\s*(?:-|to|至))\s*$/iu.test(before))return "range";
  return "";
}

// Resolve movement before considering a number. "Fell by 8%" expresses
// a change, "fell to 8%" an endpoint. Neither denotes the baseline.
const movement=/(?:\b(?:decreas\w*|reduc\w*|fell|drops?|dropped|lowered|declin(?:ed|es)|down|increas\w*|raised|rose|rises?|grew|improv\w*|gain\w*|up|change\w*)\b(?: (?:in )?(?:the )?(?:[a-z-]+ ){0,2}(?:accuracy|precision|recall|latency|error(?: rate)?|time|score))?(?: (?:by|of|to))?|(?:减小|降低|下降|减少|下滑|降|升高|增加|上升|提高|增长|提升|变化|改进|增|升)(?:了|至|到)?)\s*$/iu;

function movementDirection(phrase:string) {
  if(/^(?:decreas|reduc|fell|drop|lowered|declin|down|减|降低|下降|下滑|降)/iu.test(phrase))return "down";
  if(/^(?:increas|raised|rose|rise|grew|improv|gain|up|升|增|上升|提高|提升)/iu.test(phrase))return "up";
  return "";
}

function quantity(before:string,after:string) {
  const verb=/\bup to\s*$/iu.test(before)?"":before.match(movement)?.[0].trim() || "";
  const effect=after.trimStart().match(/^(?:reduction|decrease|drop|decline|increase|rise|improvement|gain|下降|降低|上升|升高|提升|提高)/iu)?.[0] || "";
  const change=movementDirection(verb||effect);
  const role=/(?:\bto|至|到)$/iu.test(verb)?"end":verb||effect?"delta":
    /(?:\b(?:initial(?:ly)?|baseline|original(?:ly)?|starting)\b|初始|最初|基线)[^,;。.!?]{0,34}$/iu.test(before)?"start":
    /(?:\b(?:final(?:ly)?|ending)\b|最终)[^,;。.!?]{0,34}$/iu.test(before)?"end":"";
  const denied=/(?:\b(?:did not|no|not|failed to)\s+(?:[a-z-]+ ){0,3}|未能|未见|未达到|并未|没有)(?:提高|增加|降低|减少|至|了)?\s*$/iu.test(before) ||
    /^\s*(?:was |has |is |had )?(?:not|never)\s+(?:been )?(?:reached|achieved|observed|detected)/iu.test(after);
  return {role,change,denied};
}

// Bind only explicit, local metric names. In particular, a decimal
// next to a model name, index, p-value or year is not a ratio.
const metricNames = {
  precision: /\bprecision\b|精确率|查准率/iu,
  recall: /\brecall\b|召回率|查全率/iu,
  accuracy: /\baccuracy\b|准确率|正确率/iu,
  error: /\berror rate\b|错误率|差错率/iu,
  f1: /\bf1(?:[- ]score)?\b|F1分数/iu,
};
const labelPattern=Object.values(metricNames).map(r=>r.source).join("|");
const labelSuffix=String.raw`\s*(?:(?:[=:]|为|达到|是|达|分别为|分别达到|(?:of|at|is|was|were|are|reaches|reached|attains|achieves)\b)\s*)?`;
const nearLabel=new RegExp("("+labelPattern+")"+labelSuffix+"$","iu");
const afterLabel=new RegExp("^\\s*("+labelPattern+")","iu");
const listSeparator="(?:,\\s*(?:and\\b\\s*)?|and\\b|和|与|、)";
const orderedLabels=new RegExp("((?:(?:"+labelPattern+")\\s*"+listSeparator+"\\s*){1,4}(?:"+labelPattern+"))"+labelSuffix+"$","iu");
const valueSeparator=new RegExp("^"+listSeparator+"$","iu");

function label(before:string,after="") {
  const context=before.replace(movement,"").replace(/\s*\([^()]{1,22}\)\s*[:=]?\s*$/u,"");
  return metric(nearLabel.exec(context)?.[1] || afterLabel.exec(after)?.[1]);
}

function listMetrics(before:string) {
  const list=orderedLabels.exec(before)?.[1];
  return list ? [...list.matchAll(new RegExp(labelPattern,"giu"))].map(m=>metric(m[0])) : [];
}

function metric(label:string|undefined) {
  if(label)return Object.entries(metricNames).find(([,re])=>re.test(label))?.[0] || "";
  return "";
}

const writtenUnit=String.raw`(?:percent|ppm|pp|sigma|celsius|[mμnp]?s|[kMGTm]?Hz)(?![a-zA-Z])`;
const number=String.raw`[+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?`;
const amountPattern=new RegExp("(?<![\\d.])("+number+")(?:\\s*-?\\s*("+writtenUnit+"))?","gu");
const connector=/^\s*(to|and|[-到至]|(?:下降|下跌|降|减少|降低|升高|上升|提高|增加|升|增)[到至])\s*$/iu;

type Amount = {
  value:string; metric:string; bound:string; change:string;
  role?:string; denied?:boolean;
  pair?:{start:string;end:string};
};

function measurements(text:string) {
  const raw=hasSplit(text) ? centerReadings(barText(text))
    : normalize(plusMinus.test(text)?uncertaintyText(text):text);
  const normalized=raw.replace(groupedReading,"$1 ± $2 $3");
  const matches=[...normalized.matchAll(amountPattern)];
  let frame="",cursor=0;
  const values:Amount[]=[];
  const add=(m:RegExpExecArray,v:Amount)=>{
    frame+=normalized.slice(cursor,m.index)+"#";
    cursor=m.index+m[0].length;
    values.push(v);
  };
  for(let i=0;i<matches.length;i++){
    const m=matches[i], next=matches[i+1], end=m.index+m[0].length;
    const before=normalized.slice(Math.max(0,m.index-96),m.index);
    const after=normalized.slice(end,end+42);
    const between=next?normalized.slice(end,next.index).trim():"";
    const pairPrefix=before.match(/(?:\bfrom|\bbetween|从|由)\s*$/iu);
    const named=label(before,after);
    const ordered=next && valueSeparator.test(between)?listMetrics(before):[];
    if(ordered.length){
      const list=matches.slice(i,i+ordered.length);
      const unit=list.at(-1)?.[2] || (list.every(item=>+item[1]>=0 && +item[1]<=1)?"ratio":"");
      if(unit && list.length===ordered.length && list.every((v,j)=>!j ||
          valueSeparator.test(normalized.slice(list[j-1].index+list[j-1][0].length,v.index).trim()))){
        list.forEach((v,j)=>add(v,{value:canonical(v[1],v[2]||unit),metric:ordered[j],bound:"",change:""}));
        i+=ordered.length-1;
        continue;
      }
    }
    // Mark both endpoints, including an implicit first unit ("from 2 to 7 ms").
    const range=!pairPrefix && /^(?:-|至|到|to)$/iu.test(between);
    if(next?.[2] && (range || (pairPrefix && connector.test(between) &&
        /^between$/iu.test(pairPrefix[0].trim())===/^and$/iu.test(between)))){
      const start=canonical(m[1],m[2]||next[2]),finish=canonical(next[1],next[2]);
      const context=pairPrefix?before.slice(0,pairPrefix.index):before;
      const {change,denied}=quantity(context,"");
      const direction=movementDirection(between)||change;
      const bound=range||/between|ranges?\s*(?:from)?\s*$|范围|区间/iu.test(before)?"range":"";
      const name=label(context);
      const pair={start,end:finish};
      add(m,{value:start,metric:name,bound,change:"",role:"start",denied,pair});
      add(next,{value:finish,metric:name,bound,change:direction,role:"end",denied,pair});
      i++;
      continue;
    }
    const unit=m[2] || (named && +m[1]>=0 && +m[1]<=1 && !/^[a-zA-Z\d]/u.test(after) ? "ratio" : "");
    if(unit)add(m,{value:canonical(m[1],unit),metric:named,bound:limit(before,after),...quantity(before,after)});
  }

  return {values,frame:(frame+normalized.slice(cursor)).replace(/\s+/gu," ").trim().toLowerCase()};
}


// Reporting 43 ± 2 ms is one observation. A matching 2 ms elsewhere
// cannot authenticate a different estimate, much less the estimate itself.
const plusMinus = /±|\\pm(?![A-Za-z])|\+\s*\/\s*[-−]/u;
// A closing parenthesis before the shared unit must not hide the
// precision term from the regular unit and direction checks.
const groupedReading=new RegExp("\\(\\s*("+number+")\\s*±\\s*("+number+")\\s*\\)\\s*("+writtenUnit+")","gu");
function uncertaintyText(value:string) {
  return value.replace(/\\pm(?![A-Za-z])|\+\s*\/\s*[-−]/gu,"±")
    .replace(/\\(?:left|right|[()[\]])/gu,"").replace(/\\rm\b/gu,"");
}
const physicalUnit = String.raw`(?:min(?:ute)?s?|ppt|ppb|mag|[mμn]?Jy|light-days?|[kMG]?pc|[pkMGμncm]?m|[mμ]?K|[kmμn]?g|[kmMGμn]?eV|[mμk]?[AVW]|[MR](?:Jup|_?\\odot|⊙)|radians?|rad|arcsec|${writtenUnit})`;
const unitToken = physicalUnit + "(?![A-Za-z])(?:\\s*\\^\\s*[-+]?\\d+)?";
const uncertaintyUnit = new RegExp("^(" + unitToken + "(?:\\s*(?:/|per\\s+|(?=[A-Za-z]+\\^-))\\s*"+unitToken+"){0,3})","u");
const uncertaintyWord = /(?:\b(?:uncertaint(?:y|ies)|error bar|standard (?:error|deviation)|margin of error)\s*(?:of|is|was|=|:)?|误差|不确定度|标准差|标准误)(?:为|是|约为)?\s*$/iu;
type Bar = {values:string; metric:string; bound:string};
type BarData = {
  conflict?:boolean;
  splitFrame?:string;
  bars:Bar[];
  widths:Set<string>;
  plain:Set<string>;
  errors:Set<string>;
};

function barSuffix(tail:string) {
  // Keep a common scale factor or compound unit attached to the pair.
  // It is not sound to equate a speed with a distance or drop a power.
  const prefix=tail.match(/^\s*\)?\s*(?:([×·]|\\times|\\cdot)\s*(\d+(?:\.\d+)?(?:\s*\^\s*[+-]?\d+)?)\s*)?/u)!;
  const scale=prefix[2]?"×"+prefix[2].replace(/\s+/gu,""):"";
  const unit=uncertaintyUnit.exec(tail.slice(prefix[0].length))?.[0]||"";
  return {unit:scale+unit.replace(/minutes?/gu,"min").replace(/\s*per\s+/gu,"/").replace(/\s+/gu,""),
    length:prefix[0].length+unit.length};
}

// Keep both signed uncertainties on their own estimate. A single
// exponent, a mathematical index or an unsigned interval is not a pair.
const splitHint=/(?:[_^/,]\s*\{?\s*[+\-−]|[⁺⁻₊₋])/u;
const unsigned="(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:[eE][+-]?\\d+)?";
const splitReading=new RegExp(
  "(?<![\\d.])("+number+")\\s*(\\()?\\s*(?=[_^+-])([_^]?)\\s*([+-]?)\\s*("+unsigned+")"+
  "\\s*([_^/,])\\s*([+-]?)\\s*("+unsigned+")(?:\\s*\\))?","gu",
);
function hasSplit(value:string) {
  return splitHint.test(value) && barText(value).search(splitReading)>=0;
}
function hasErrors(value:string) {
  return plusMinus.test(value) || hasSplit(value);
}
function barText(value:string) {
  const scripts=uncertaintyText(value)
    .replace(/\\(?:mathrm|operatorname|text)\s*(?=\{)/gu,"").replace(/\\[,; ]/gu," ")
    .replace(/[₊₋][₀₁₂₃₄₅₆₇₈₉.]+/gu,m=>"_"+m.normalize("NFKC"))
    .replace(/[⁻⁺⁰¹²³⁴⁵⁶⁷⁸⁹]+/gu,m=>"^"+m.normalize("NFKC"));
  return normalize(scripts).replace(/分钟/gu," min").replace(/开尔文/gu," K")
    .replace(/(^|[=:(≈]|为|是)\s*-\s+(?=[.\d])/gu,"$1-");
}

function centerReadings(text:string, data?:BarData) {
  return text.replace(splitReading,(all,center:string,paren:string,first:string,a:string,x:string,
    last:string,b:string,y:string,at:number)=>{
    const position=(sign:string)=>sign==="+"?"^":"_";
    if(first){
      if((last!=="_" && last!=="^") || (!a && !b))return all;
    }else if(!a || !b || (last!=="/" && !(last==="," && paren)))return all;
    // Admit either ordering. In subscript/superscript notation the
    // position must agree with the sign on each side.
    if(!a || !b || a===b || (first && (first!==position(a)||last!==position(b)))){
      if(data)data.conflict=true;
      return all;
    }
    if(data){
      data.splitFrame??=text.replace(splitReading,"#").trim().toLowerCase();
      const end=at+all.length;
      const suffix=barSuffix(text.slice(end,end+96));
      const before=text.slice(Math.max(0,at-96),at).replace(/\(\s*$/u,"");
      const after=text.slice(end+suffix.length,end+suffix.length+42);
      const point=canonical(center,suffix.unit);
      const up=canonical(a==="+"?x:y,suffix.unit),down=canonical(a==="-"?x:y,suffix.unit);
      data.bars.push({values:up===down ? point+"±"+up : point+"^"+up+"_"+down,
        bound:/\bwithin\s*$/iu.test(before)?"within":limit(before,after),metric:label(before,after)});
      data.plain.add(point);
      data.widths.add(up);data.widths.add(down);
      data.widths.add("upper:"+up);data.widths.add("lower:"+down);
    }
    // Generic unit, metric and limit checks should see the center,
    // never the last error term next to the shared unit.
    if(!data && canonical(x,"")===canonical(y,""))return center+" ± "+x;
    return center;
  });
}

function errorBars(value:string): BarData {
  const data:BarData={bars:[],widths:new Set(),plain:new Set(),errors:new Set()};
  const text=centerReadings(barText(value),data);
  const entries=[...text.matchAll(new RegExp("(?<![\\d.])("+number+")","gu"))].map(item=>{
    const start=item.index, end=start+item[0].length;
    const suffix=barSuffix(text.slice(end,end+96));
    return {raw:item[1],start,end:end+suffix.length,unit:suffix.unit};
  });
  const {bars,widths,plain,errors}=data;
  for(let i=0;i<entries.length;i++){
    const first=entries[i];
    let j=i;
    while(j+1<entries.length && text.slice(entries[j].end,entries[j+1].start).trim()==="±")j++;
    const before=text.slice(Math.max(0,first.start-96),first.start).replace(/\(\s*$/u,"");
    if(j===i){
      const context=before.replace(/±\s*$/u,"");
      const named=uncertaintyWord.test(context);
      // Only an explicit ratio can identify a bare number as a result.
      if(first.unit || named || /(?:\bratio|比值|比率)\s*(?:of|is|was|[=:为是])?\s*$/iu.test(context)){
        const key=canonical(first.raw,first.unit);
        (named?errors:plain).add(key);
        if(named){
          const prefix=context.replace(uncertaintyWord,"").trimEnd();
          if(/(?:\bupper|上|正)$/iu.test(prefix))errors.add("upper:"+key);
          if(/(?:\blower|下|负)$/iu.test(prefix))errors.add("lower:"+key);
        }
      }
      continue;
    }
    const parts=entries.slice(i,j+1);
    const shared=first.unit || parts.at(-1)?.unit || "";
    const values=parts.map(x=>canonical(x.raw,x.unit||shared));
    const after=text.slice(entries[j].end,entries[j].end+42);
    bars.push({values:values.join("±"),metric:label(before,after),
      bound:/\bwithin\s*$/iu.test(before)?"within":limit(before,after)});
    if(shared){
      plain.add(values[0]);
      for(const width of values.slice(1)){
        widths.add(width);widths.add("upper:"+width);widths.add("lower:"+width);
      }
    }
    i=j;
  }
  return data;
}

function containsBars(claim:Bar[],cited:Bar[]) {
  return claim.every(c=>cited.some(g=>c.values===g.values && (!g.bound || c.bound===g.bound)
    && !(c.metric && g.metric && c.metric!==g.metric)));
}

export function supportedErrorBars(claim:string, citations:string[]) {
  if(!claim || !/\d/u.test(claim) || !(hasErrors(claim)||citations.some(hasErrors)))return true;
  const stated=errorBars(claim);
  const sources=citations.map(errorBars);
  if(stated.conflict || !containsBars(stated.bars,sources.flatMap(s=>s.bars)))return false;
  // If the surrounding sentence is otherwise identical, every result
  // must still belong to its original subject, even with equal centers.
  if(stated.splitFrame && stated.bars.length>1){
    const same=sources.filter(s=>s.splitFrame===stated.splitFrame);
    if(same.length && !same.some(s=>s.bars.length===stated.bars.length &&
      s.bars.every((bar,i)=>bar.values===stated.bars[i].values)))return false;
  }
  const separate=sources.some(s=>s.splitFrame);
  for(const value of stated.plain){
    if((separate || sources.some(s=>s.widths.has(value))) && !sources.some(s=>s.plain.has(value)))return false;
  }
  for(const value of stated.errors){
    if((separate || sources.some(s=>s.plain.has(value))) && !sources.some(s=>s.widths.has(value)||s.errors.has(value)))return false;
  }
  return true;
}

// A complete two-sided measurement quoted on its own cannot borrow
// another result in its sentence. Retain the full sentence for checks
// of units, limits, attribution and any excerpt cut short before a unit.
export function measurementExcerpt(passage:string,quote:string){
  if(!quote || passage===quote || !hasSplit(quote))return passage;
  const excerpt=errorBars(quote), full=errorBars(passage);
  return excerpt.splitFrame && excerpt.bars.every(b=>full.bars.some(f=>f.values===b.values))
    ? quote : passage;
}

// A repeated short excerpt can be an error term in one sentence and
// an ordinary measurement in another. Require a longer quote in that case.
export function ambiguousErrorQuote(source:string,quote:string) {
  if(!quote || !hasErrors(source) || !/^[\s$({]*[+\-−.]?\d/u.test(quote))return false;
  const raw=source.toLowerCase(), excerpt=quote.toLowerCase();
  const first=raw.indexOf(excerpt);
  if(first<0 || first===raw.lastIndexOf(excerpt))return false;
  for(let i=first;i>=0;i=raw.indexOf(excerpt,i+excerpt.length)){
    const prior=uncertaintyText(raw.slice(Math.max(0,i-56),i));
    if(/±[\s$({]*$/u.test(prior) ||
       /(?:[_^/]\s*\{?\s*[+\-−]|\d\s*\(?\s*[+\-−])\s*$/u.test(prior) && hasErrors(raw.slice(Math.max(0,i-56),i+56)))return true;
  }
  return false;
}

function compatible(claim:Amount,given:Amount) {
  if(claim.value!==given.value || !!given.denied!==!!claim.denied)return false;
  if(given.bound && given.bound!==claim.bound && !(given.bound==="below" && claim.bound==="upper") &&
     !(given.bound==="above" && claim.bound==="lower"))return false;
  if(claim.metric && given.metric && claim.metric!==given.metric)return false;
  if(claim.change && claim.change!==given.change)return false;
  if(claim.role && given.role && claim.role!==given.role)return false;
  if((claim.role==="delta")!==(given.role==="delta"))return false;
  if(!claim.pair)return true;
  const p=claim.pair, q=given.pair;
  // A change must have both ends in one citation. An interval alone
  // does not show an improvement or a deterioration.
  return !!q && p.start===q.start && p.end===q.end;
}

// A reviewer can cite the whole numbered unit. If it points to an
// explicit quote, never borrow a value from another sentence in that unit.
export function citedResult(text:string,quote:string) {
  if(!quote||!text)return text||quote;
  const source=text.toLowerCase(), target=quote.toLowerCase();
  const i=source.indexOf(target);
  if(i<0||i!==source.lastIndexOf(target))return quote;
  const end=i+quote.length;
  const stop=/[;；。!?！？]|(?<!\b(?:e\.g|i\.e|et al|Fig|Eq|Dr))\.(?=\s|$)/iu;
  const left=text.slice(0,i).split(stop).at(-1)||"";
  const right=/[;；。!?！？.]$/u.test(quote)?"":text.slice(end).split(stop)[0];
  return left+text.slice(i,end)+right;
}

export function supportedMeasurements(claim:string,evidence:string[]) {
  if (!supportedErrorBars(claim,evidence) || !supportsReconstructionClaims(claim,evidence)) return false;
  const stated=measurements(claim);
  if(!stated.values.length)return true;
  const sources=evidence.map(measurements);
  // Even if the individual numbers exist in the cited text, do not
  // let an otherwise identical sentence silently exchange their roles.
  const identical=sources.filter(s=>s.frame===stated.frame);
  if(identical.length && !identical.some(s=>s.values.length===stated.values.length &&
      s.values.every((v,i)=>compatible(stated.values[i],v))))return false;
  const given=sources.flatMap(s=>s.values);
  return stated.values.every(s=>given.some(g=>compatible(s,g))) && supportsSignalClaims(claim,evidence);
}

export function supportedBilingualMeasurements(zh:string,en:string,evidence:string[]) {
  if(hasErrors(zh) && hasErrors(en)){
    const l=errorBars(zh).bars, r=errorBars(en).bars;
    if(!containsBars(l,r) || !containsBars(r,l))return false;
  }
  const left=new Set(measurements(zh).values.map(v=>v.value));
  const right=new Set(measurements(en).values.map(v=>v.value));
  if(left.size && right.size && (left.size!==right.size || [...left].some(v=>!right.has(v))))return false;
  return supportedMeasurements(zh,evidence) && supportedMeasurements(en,evidence);
}

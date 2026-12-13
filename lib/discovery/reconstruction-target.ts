// A temperature mentioned as a forcing, an input, or a comparison does not
// identify the variable the authors reconstructed. Keep distinct targets
// apart even in a single sentence that gives both date ranges.
const otherTarget = /\b(?:rainfall|precipitation|droughts?|aridity|hydroclimate|moisture|streamflow|snowpack|humidity|river flow|winter temperature|spring temperature|autumn temperature)\b|降水|降雨|干旱|湿度|径流|冬季气温|春季气温/iu;
const temperature = /\btemperatures?\b|气温|温度/iu;
const reconstruct = /\breconstruct\w*|temperature (?:history|series|record)|重建|气温(?:序列|记录)/iu;
// Keep month constraints distinct from the more general summer target.
// Only the text used for matching is normalized. Quotes stay verbatim.
const monthRange = /\b(?:M?JJ(?:AS?)?|JAS?)\b/giu;
// Preserve a calendar interval before splitting coordinated variables at "and".
const pairedYears=/\bbetween\s+(?:(?:AD|CE)\s*)?(\d{3,4})\s*(?:CE|AD)?\s+and\s+(?:(?:AD|CE)\s*)?(\d{3,4})(?!\d)(?!\s*(?:BCE?|BP|years?|yrs?)\b)(?:\s*(?:CE|AD))?/giu;
export function seasonalText(text:string) {
  return text.replace(pairedYears,"$1-$2").replace(/\b(May|Jun(?:e)?|Jul(?:y)?)\s*(?:-|to|through)\s*(Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?)\b(?!\s+\d{1,2}\b)|(?<!\d)([567五六七])\s*月?\s*(?:-|至|到)\s*([789七八九])\s*月(?!\d+日)/giu,
    (original,start,end,zhStart,zhEnd) => {
      const first = /^May$/iu.test(start) || /[5五]/u.test(zhStart) ? 5 :
        /^Jun/iu.test(start) || /[6六]/u.test(zhStart) ? 6 : 7;
      const last = /^Sep/iu.test(end) || /[9九]/u.test(zhEnd) ? 9 :
        /^Aug/iu.test(end) || /[8八]/u.test(zhEnd) ? 8 : 7;
      return first<last ? " "+"MJJAS".slice(first-5,last-4)+" " : original;
    }).replace(/\s+/gu," ").trim();
}
const summer = /(?:summer|\b(?:M?JJ(?:AS?)?|JAS?)\b|夏季|夏天|夏温).{0,50}(?:temperatur|气温|温度)|(?:气温|温度|temperature).{0,40}(?:summer|夏季|\b(?:M?JJ(?:AS?)?|JAS?)\b)|夏温/iu;
function months(text:string) {
  return [...new Set((text.match(monthRange)||[]).map(value=>value.toUpperCase()))];
}
export function requestedSummer(text:string) {
  const normalized=seasonalText(text);
  if (!summer.test(normalized)) return "";
  return months(normalized).join(" ") || "summer";
}
const control = /\b(?:as (?:a |an |the )?(?:covariate|predictor|control|driver|proxy|input)|(?:control|correct|adjust)(?:ling|ing|led|ed)? for|account(?:ing|s)? for|sensitive to|sensitiv(?:ity|ities) to|influenced by|forc(?:ed|ing) by|driven by|compar(?:e|es|ison|ing|ed) (?:\w+ ){0,3}(?:with|to)|correlat(?:e|es|ion|ing|ed) (?:\w+ ){0,3}(?:with|to)|cite[ds]?|calibrat\w* (?:against|using|with))\b|控制了?|校正|作为.{0,4}(?:协变量|输入|预测因子)|相关性|与.{0,18}比较/iu;
const directSummer = /\b(?:summer|(?:M?JJ(?:AS?)?|JAS?))(?:[- ](?:land|surface|near[- ]surface|air|daily|mean|average|maximum|minimum|season|seasonal|regional|precipitation and)){0,5}[- ]temperatures?\b|\btemperatures? (?:during |for |in |of )?(?:the )?(?:summer|(?:M?JJ(?:AS?)?|JAS?))\b|夏季(?:平均|最高|最低|地表)?(?:气温|温度)|夏温/iu;
const instrument = /\b(?:using|uses?|used|relies on|via|by means of|based on|with the (?:aid|help) of)\b|使用|利用|采用|基于/iu;

function outcomeText(text:string) {
  const reconstruction=text.search(reconstruct);
  if (reconstruction<0) return text;
  // Keep "summer temperature reconstruction" and "using ..., we
  // reconstruct ...", but cut off instrumental inputs that follow the result.
  const left=text.slice(0,reconstruction);
  const right=text.slice(reconstruction);
  const target=right.split(instrument)[0];
  const prefix=(control.test(left)||/\b(?:using|use[ds]?) (?:the )?(?:summer|(?:M?JJ(?:AS?)?|JAS?)) temperatures?|(?:利用|使用|通过)夏季气温/iu.test(left))?"":left;
  return (prefix+target).split(control)[0];
}

// Reject only explicit mismatches at discovery time. Missing proxy detail,
// including an abstract that just says "tree rings", can be resolved in text.
export function conflictsWithTreeStudy(scope:string,title:string,abstract:string) {
  const parts=[title,...abstract.split(/[.!?。！？;；]/u)];
  const text=parts.join(" ");
  if (/(?:ring[- ]width|wood density|\bTRW\b|\bMXD\b|树轮宽度|木材密度)/iu.test(scope) &&
      !/isotop|cellulose|同位素|纤维素/iu.test(scope) &&
      /tree[- ]ring (?:cellulose|(?:stable )?isotope)|(?:carbon|oxygen|cellulose|stable) isotop|树轮(?:纤维素|同位素)/iu.test(text) &&
      !/ring[- ]width|(?:wood|latewood|earlywood) densit|\b(?:TRW|MXD)\b|树轮宽度|(?:木材|晚材)密度/iu.test(text)) return true;
  if (otherTarget.test(scope)) return false;
  const goals=parts.filter(s=>reconstruct.test(s)).map(outcomeText);
  if (goals.some(s=>temperature.test(s))) return false;
  if (goals.some(s=>otherTarget.test(s))) return true;
  return !goals.length && /correlation|positively correlated|sensitivity|sensitive to|growth response|相关性|敏感性/iu.test(abstract) &&
    !/past (?:\d{3,4}|millennium)|temperature (?:history|record)|\d{3,4}[- ]year|过去千年|气温序列/iu.test(text);
}

const supportPeriod = /\b(?:calibrat\w*|cross[- ]validat\w*|validat\w*|verifi(?:ed|cation)|train(?:ed|ing)|(?:model |regression )?fit(?:ted|ting)? (?:over|in|on|to|for|from)|instrumental (?:period|record|data|temperatures?|measurements?)|(?:earlier|previous|prior) (?:stud(?:y|ies)|work|reconstruction)|(?:the )?proxy (?:is |was )?measured)\b|校准|校验|拟合|验证|训练期|仪器观测|实测气温|前人/iu;
const supportOnly = /\b(?:aims? (?:at|to)|goals? (?:is|of)|intend(?:s|ed)? to|objective|target is|would (?:require|enable|allow|be)|could|sought|plans? to|needed to|yet to|lack of|need for|not (?:establish|present|report|produce|supported)|(?:earlier|previous|prior) stud(?:y|ies) (?:also |had |have )?(?:report|reconstruct)\w*|simulated (?:(?:M?JJ(?:AS?)?|JAS?|summer) )?temperature reconstruction)\b|目标是|拟重建|旨在|有待|尚需/iu;
const proxySeries = /\b(?:chronolog(?:y|ies)|tree[- ]ring (?:width |density )?(?:data|records?|series|widths?)|(?:ring[- ]width|earlywood density|latewood density|wood density|MXD|TRW) (?:series|records?|data))\b|树轮(?:宽度|密度|年表|序列)|木材密度(?:序列|记录)/iu;

// A dated fit, validation, or proxy series can precede or follow a result.
// A bare start year is insufficient to infer the end of a reconstruction.
export function reconstructionDates(text:string) {
  if (supportOnly.test(text)) return "";
  const start=text.search(reconstruct);
  if (start<0) return text;
  const before=text.slice(0,start), after=text.slice(start);
  // The object in "we calibrated the reconstruction with 1901–2017"
  // is a model being calibrated, not an interval of output.
  if (/\b(?:calibrat\w*|validat\w*|fitt?ed|train\w*) (?:the |our |a )?(?:(?:M?JJ(?:AS?)?|JAS?) |summer |temperature ){0,4}$/iu.test(before)) return "";
  const leading=before.split(/,\s+|，|\band\b|\bto (?=reconstruct)/iu).at(-1) || "";
  const prefix=supportPeriod.test(before) || proxySeries.test(before)
    ? (supportPeriod.test(leading) || proxySeries.test(leading) ? "" : leading) : before;
  const result=after.split(supportPeriod)[0].split(control)[0]
    .split(/\b(?:relies? on|uses?|used|alongside|based on|against|matching|compared (?:with|to))\b/iu)[0]
    .split(/\b(?:with |using |from (?!\d|(?:AD|CE) ?\d))(?=.{0,45}\b(?:chronolog(?:y|ies)|tree[- ]rings?|proxy|MXD|TRW|validation|reference)\b)|\b(?:but|and) (?:our |the |a )?(?=(?:independent |new )?(?:chronolog|tree[- ]rings?|proxy|MXD|TRW|validation|reference))|而|据此验证/iu)[0];
  return prefix + result;
}

const timeRange=/(?:\b(?:AD|CE)\s*)?\d{3,4}\s*(?:CE|AD|年)?\s*(?:-|to|through|until|至|到)\s*(?:AD\s*|CE\s*)?\d{3,4}|(?:past |over |last )?(?:\d{3,4}[- ]years?|millennium)|(?:过去|跨越|覆盖)\d{3,4}年/iu;
const changeOfSubject=/(?:,?\s+\b(?:and|with|while|whereas|but|versus|vs\.?)\s+|(?:，|以及|而|但|与|和))/iu;

// Return only the dates attached to the requested outcome. A shared
// interval ("temperature and rainfall, 900–2005") can support both.
export function summerReconstruction(raw:string,requested="summer") {
  if (supportOnly.test(raw)) return "";
  const text=seasonalText(raw).split(/(?:,\s*|\s+)(?:not (?:a |an |the )?|rather than |instead of )|而非/iu)[0];
  if (!reconstruct.test(text) || !summer.test(text) ||
      !/\breconstruct\w*|重建/iu.test(text) && /\b(?:measured|observed|instrumental|recorded)\b|实测|观测/iu.test(text)) return "";
  const target=outcomeText(text);
  if (!summer.test(target) || !reconstructionDates(target)) return "";
  const parts=text.split(changeOfSubject);
  const expected=requested==="summer"?[]:requested.split(" ");
  const matches=(part:string)=>{
    const result=reconstructionDates(outcomeText(part));
    const codes=months(result);
    return summer.test(result) && expected.every(code=>codes.includes(code));
  };
  const distinct=months(text).length>1 || parts.filter(p=>summer.test(p)).length>1;
  if (distinct && parts.length>1) {
    const outcomes=parts.filter(p=>matches(p) && (reconstruct.test(p) ||
      /^(?:(?:the|our|mean) )?(?:M?JJ(?:AS?)?|JAS?) temperatures?\b/iu.test(p.trim())));
    if (!outcomes.length) return "";
    if (outcomes.length===1) return outcomes[0];
    if (outcomes.every(p=>timeRange.test(p))) return outcomes.join(". ");
  }
  if (expected.length && (!matches(target) || months(target).some(code=>!expected.includes(code)))) return "";
  // Proxy and calibration intervals are not necessarily reconstruction
  // intervals. Keep dates attached to the outcome on either side of a
  // separate input statement. An isolated record length is insufficient.
  const sections=text.split(/,?\s+(?:and (?:our |we |the )?|using |based on |from (?=(?:our |the )?tree[- ]ring)|derived from )|,\s*|，|使用|利用|采用|基于/iu);
  if(sections.some(s=>proxySeries.test(s)&&timeRange.test(s)&&!reconstruct.test(s))){
    const outcomes=sections.filter(s=>reconstruct.test(s)&&summer.test(s));
    return outcomes.length===1?outcomes[0]:"";
  }
  if (!otherTarget.test(text)) return text;
  if (!directSummer.test(target)) return "";
  // A range attached only to the comparison must not extend the primary
  // record. Leading qualifiers ("after adjusting for ... we reconstruct")
  // do not truncate the authors' own result.
  const start=text.search(reconstruct);
  const localText=start<0 ? text : text.slice(0,start)+text.slice(start).split(control)[0];
  const dated=localText.split(changeOfSubject).filter(p=>timeRange.test(p));
  if (dated.length>1) {
    const local=dated.filter(p=>directSummer.test(outcomeText(p)));
    return local.length===1 ? local[0] : "";
  }
  if (dated.length===1 && otherTarget.test(dated[0]) && !summer.test(dated[0])) {
    // "JJA since 1500 and rainfall over 850–2019" has no common range.
    // A shared range in "JJA and rainfall, 850–2019" remains valid.
    const summerPart=parts.find(part=>summer.test(part) && reconstruct.test(part));
    if (summerPart && (/\b(?:since|after|until|from)\s*\d{3,4}|自\d{3,4}/iu.test(summerPart) ||
        /\b(?:extract|estimate|reconstruct|derive|compare)\w*\b|提取|重建|测量/iu.test(dated[0]))) return summerPart;
  }
  return localText;
}

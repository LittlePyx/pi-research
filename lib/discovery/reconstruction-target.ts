// A temperature mentioned as a forcing, an input, or a comparison does not
// identify the variable the authors reconstructed. Keep distinct targets
// apart even in a single sentence that gives both date ranges.
const otherTarget = /\b(?:rainfall|precipitation|droughts?|aridity|hydroclimate|moisture|streamflow|snowpack|humidity|river flow|winter temperature|spring temperature|autumn temperature)\b|降水|降雨|干旱|湿度|径流|冬季气温|春季气温/iu;
const temperature = /\btemperatures?\b|气温|温度/iu;
const reconstruct = /\breconstruct\w*|temperature (?:history|series|record)|重建|气温(?:序列|记录)/iu;
const summer = /(?:summer|June[- ](?:to )?(?:August|September)|May[- ](?:to )?(?:August|September)|\bJJA\b|夏季|夏温).{0,50}(?:temperatur|气温|温度)|(?:气温|温度|temperature).{0,40}(?:summer|夏季|\bJJA\b)/iu;
const control = /\b(?:as (?:a |an |the )?(?:covariate|predictor|control|driver|proxy|input)|(?:control|correct|adjust)(?:ling|ing|led|ed)? for|account(?:ing|s)? for|sensitive to|sensitiv(?:ity|ities) to|influenced by|forc(?:ed|ing) by|driven by|compar(?:e|es|ison|ing|ed) (?:\w+ ){0,3}(?:with|to)|correlat(?:e|es|ion|ing|ed) (?:\w+ ){0,3}(?:with|to)|cite[ds]?|calibrat\w* (?:against|using|with))\b|控制了?|校正|作为.{0,4}(?:协变量|输入|预测因子)|相关性|与.{0,18}比较/iu;
const directSummer = /\b(?:summer|JJA|June[- ](?:to )?(?:August|September)|May[- ](?:to )?(?:August|September))(?:[- ](?:land|surface|near[- ]surface|air|daily|mean|average|maximum|minimum|season|seasonal|regional|precipitation and)){0,5}[- ]temperatures?\b|\btemperatures? (?:during |for |in |of )?(?:the )?(?:summer|JJA)\b|夏季(?:平均|最高|最低|地表)?(?:气温|温度)|夏温/iu;
const instrument = /\b(?:using|via|by means of|based on|with the (?:aid|help) of)\b|使用|利用|采用|基于/iu;

function outcomeText(text:string) {
  const reconstruction=text.search(reconstruct);
  if (reconstruction<0) return text;
  // Keep "summer temperature reconstruction" and "using ..., we
  // reconstruct ...", but cut off instrumental inputs that follow the result.
  const left=text.slice(0,reconstruction);
  const right=text.slice(reconstruction);
  const target=right.split(instrument)[0];
  const prefix=(control.test(left)||/\b(?:using|use[ds]?) (?:the )?(?:summer|JJA) temperatures?|(?:利用|使用|通过)夏季气温/iu.test(left))?"":left;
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

const timeRange=/(?:\b(?:AD|CE)\s*)?\d{3,4}\s*(?:CE|AD|年)?\s*(?:-|to|through|until|至|到)\s*(?:AD\s*|CE\s*)?\d{3,4}|(?:past |over |last )?(?:\d{3,4}[- ]years?|millennium)|(?:过去|跨越|覆盖)\d{3,4}年/iu;
const changeOfSubject=/(?:,?\s+\b(?:and|while|whereas|but|versus|vs\.?)\s+|(?:，|以及|而|但|与|和))/iu;

// Return only the dates attached to the requested outcome. A shared
// interval ("temperature and rainfall, 900–2005") can support both.
export function summerReconstruction(text:string) {
  if (!summer.test(text)) return "";
  const target=outcomeText(text);
  if (!summer.test(target)) return "";
  if (!otherTarget.test(text)) return text;
  if (!directSummer.test(target)) return "";
  // A range attached only to the comparison must not extend the primary
  // record. Leading qualifiers ("after adjusting for ... we reconstruct")
  // do not truncate the authors' own result.
  const start=text.search(reconstruct);
  const localText=start<0 ? text : text.slice(0,start)+text.slice(start).split(control)[0];
  const parts=localText.split(changeOfSubject);
  const dated=parts.filter(p=>timeRange.test(p));
  if (dated.length>1) {
    const local=dated.filter(p=>directSummer.test(outcomeText(p)));
    return local.length===1 ? local[0] : "";
  }
  return localText;
}

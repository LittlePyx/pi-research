import { cleanBoundText } from "./bound-direction.ts";

// Check the comparison claimed in the displayed text against the cited
// result, even when the verifier supplied only a short, accurate excerpt.
const posterior=/\ba[- ]posteriori (?:error )?(?:estimat\w*|bounds?)\b|后验误差/iu;
const estimator=/\b(?:estimat(?:ors?|es?|ions?)|bounds?|errors?)\b|误差|估计|[上下]界/iu;
const reconstruction=/\breconstruct(?:ion|ed)(?:s)?\b|重构(?:解|值|后|的|数值解)/iu;
const raw=/\b(?:unreconstructed|unfiltered|unprocessed|unmodified|raw|original)(?: (?:dg|discrete|approximate|numerical|finite[- ]element)){0,3} (?:solution|approximation)s?\b|\bwithout (?:any )?(?:reconstruction|post[- ]?processing)\b|(?:原始|未(?:经|作|做)?(?:滤波|重构|后处理|处理))(?:的)?(?:原始|数值|离散|有限元|近似|DG){0,3}解|无(?:需|须)(?:重构|后处理)|\b(?:reconstruction|post[- ]?processing) (?:is not (?:needed|required)|is unnecessary)\b/iu;
const reports=/\b(?:derive|prove|show|establish|obtain|present|provide|give|develop)s?\b|(?:给出|推导|导出|得到|证明|建立|构造)/iu;
const concerns=/\b(?:for|on|compared? (?:with|to)|between|concerns?|targets?|appl(?:y|ies) to|controls?|bounds?|covers?|relative to|difference)\b|比较|针对|适用于|控制|对象|有关|之差|[上下]界/iu;
const viscosity=/\b(?:viscosity|diffusion|p[eé]clet)\b|[黏粘]度|扩散|佩克莱/iu;
const constant=/\bconstants?\b|常[数量]/iu;
const uniform=/\b(?:uniform(?:ly)?|independent of|do(?:es)? not depend on)\b|一致|无关|不依赖/iu;
const dependence=/\b(?:depend(?:ent|s|ing)? on|blow[s]? up|diverge[sd]?|deteriorate[sd]?|grow[s]? as|non[- ]?uniform|not uniform)\b|(?<!不)依赖|发散|趋于无穷|随[^。；.]{1,26}(?:增大|增高|变差)|不一致|不鲁棒/iu;
const otherParameter=/\b(?:mesh(?:[- ]size)?|time[- ]step|grid|polynomial degree)\b|网格|时间步|多项式次数/iu;
const twoSided=/\b(?:two[- ]sided|upper and lower|lower and upper|bilateral)\b|双[边侧]|上下界|上界和下界|下界和上界/iu;
const efficiency=/\b(?:local(?:ly)? efficien(?:t|cy)|efficiency (?:bound|and reliability)|reliability and efficiency|lower (?:error )?bounds?)\b|局部(?:效率|有效性?)|(?:误差)?下界/iu;
const negated=/\b(?:no|neither|cannot|without (?:proving|establishing)|does not|do not|did not|not (?!(?:only|uniform)\b)(?:an? |the )?|rather than|yet to be established)\b|未(?:能|给出|证明|建立|涉及|说明|提供)|并非|不能|没有|不(?:包括|涉及|给出|涵盖|适用|能推出|代表)|而非/iu;
const claimParts=(text:string)=>cleanBoundText(text).split(/[;；。!！?？]|[.](?=\s|$)|\b(?:but|whereas|although|however)\b|但是|但(?=[\u4e00-\u9fff])|然而/iu);

// Mentioning the input to a reconstruction is different from reporting
// the error of that input. Remove only the object of that operation.
function boundForOriginal(s:string) {
  if (!raw.test(s)) return false;
  if (/\b(?:reconstruction|post[- ]?processing) (?:is not (?:needed|required)|is unnecessary)\b|无(?:需|须)(?:重构|后处理)/iu.test(s)) return true;
  const target=s.replace(/\b(?:reconstruct(?:s|ing)?|filter(?:s|ing)?|post[- ]?process(?:es|ing)?) (?:the )?(?:raw|original) (?:[a-z]+ ){0,3}solution\b/giu," ")
    .replace(/(?:将|把)?原始(?:数值|离散|有限元|近似|DG)?解(?:经|进行|经过)(?:滤波|重构|后处理)(?:后)?/giu," ");
  return raw.test(target) && (concerns.test(target)||estimator.test(target));
}

const linked=/^(?:(?:our|the|these|this|its) (?:error |reliability )?(?:bounds?|estimat\w+|constants?)\b|(?:这些|该|上述)(?:误差|估计|界|常数))/iu;
export function estimateConflict(claim:string, sources:string[]) {
  if (!raw.test(claim) && !twoSided.test(claim) && !efficiency.test(claim) &&
      !constant.test(claim) && !(estimator.test(claim)&&uniform.test(claim))) return false;
  const rows=sources.map(cleanBoundText);
  const own=(t:string)=>posterior.test(t) && reports.test(t) && !negated.test(t);
  const results=rows.filter((t,i)=>own(t)||i>0&&linked.test(t)&&own(rows[i-1])&&!negated.test(t));
  if(!results.length)return false;
  return claimParts(claim).some(s=>{
    const original=boundForOriginal(s);
    if (original && !negated.test(s.replace(/is not (?:needed|required)/iu,"")) &&
        results.some(t=>reconstruction.test(t)) && !results.some(boundForOriginal)) return true;
    if (negated.test(s)) return false;
    if (twoSided.test(s) && !results.some(t=>twoSided.test(t))) return true;
    if (efficiency.test(s) && !results.some(t=>efficiency.test(t)||twoSided.test(t))) return true;
    if (results.some(t=>constant.test(t)&&uniform.test(t)&&viscosity.test(t))) {
      if (viscosity.test(s) && dependence.test(s) && !/\b(?:do|does) not depend\b/iu.test(s)) return true;
      if (otherParameter.test(s) && uniform.test(s) && !results.some(t=>uniform.test(t)&&otherParameter.test(t))) return true;
    }
    return false;
  });
}

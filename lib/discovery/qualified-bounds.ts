import {estimateConflict} from "./estimate-claims.ts";
import {maximal, maximum} from "./algorithm-bounds.ts";
import { cleanBoundText } from "./bound-direction.ts";

// Numerical bounds can be correct only on a subdomain. Quoting the right
// coefficient while dropping its factor, reversing the condition or
// changing a limiting statement to a uniform guarantee is not faithful.
const formula = (value:string)=>cleanBoundText(value)
  .replace(/\\(?:left|right|cdot|times|,|;|!|quad)|[·⋅×\x24*\s]/gu,"")
  .replace(/\\leq?|<=/gu,"≤").replace(/\\geq?|>=/gu,"≥")
  .replace(/\\Theta/gu,"Θ").replace(/\\(?:var)?epsilon/gu,"ε")
  .replace(/\\alpha/gu,"α").replace(/\\to|趋于|趋近于|tendsto/giu,"→")
  .replace(/\\[()]/gu,"").replace(/−/gu,"-")
  .replace(/(?:atmost|不超过|至多)/giu,"≤").replace(/(?:(?:of)?atleast|不低于|至少)/giu,"≥");

const capacity=/\bcapacity\b|容量|C\(|BDC/iu;
const probability=/(?:0?\.\d+|1\.0+)(?!\d)/u;
const factor=/((?:0?\.\d+|1\.0+))\(1-([a-z])\)/gu;
const denotesBound=/[上下]界|[<>≤≥=]|bounds?|at (?:most|least)|至多|至少|不超过|不低于/iu;
const universal=/\b(?:all|every|any) (?:values? of |deletion )?(?:probabilit(?:y|ies)|d\b)|(?:所有|任何|任意)(?:的)?\s*(?:删除概率|d)/iu;
const separates=/[;；。!！?？]|(?<!\bi\.i\.d|\bi\.e|\be\.g|\bet al)\.(?=\s|$)/iu;
const statements=(s:string)=>s.split(separates).map(t=>t.trim()).filter(Boolean);

const reverse:Record<string,string>={"<":">",">":"<","≤":"≥","≥":"≤"};
function probabilityDomain(text:string,variable:string) {
  const domains=new Set<string>();
  for (const m of text.matchAll(/([a-z])([<>≤≥])(0?\.\d+|1\.0+)/gu)) {
    if (m[1]===variable) domains.add(m[2]+m[3]);
  }
  for (const m of text.matchAll(/(0?\.\d+|1\.0+)([<>≤≥])([a-z])/gu)) {
    if (m[3]===variable) domains.add(reverse[m[2]]+m[1]);
  }
  return domains.size===1 ? [...domains][0] : "";
}

// The threshold and the coefficient must belong to the same expression.
// Keep variable renaming consistent on both sides of the condition.
function linearBounds(text:string) {
  const matches=Array.from(text.matchAll(factor));
  return matches.map(m=>{
    const before=text.slice(0,m.index);
    const op=/([<>≤≥])$/u.exec(before)?.[1] ||
      (/(?:upperbound(?:oncapacity)?(?:is|of)?|上界(?:为|是)?)$/iu.test(before) ? "≤" : "");
    const domain=probabilityDomain(text,m[2]);
    return domain && op ? [op,m[1],domain].join("/") : "";
  });
}

function capacityError(claim:string,sources:string[]) {
  const evidence=sources.filter(s=>capacity.test(s)).map(formula);
  if (!evidence.length) return false;
  const linear=new Set(evidence.flatMap(linearBounds).filter(Boolean));
  const limits=evidence.flatMap(s=>Array.from(s.matchAll(/\\lim_\{([a-z])→([01])\}C\(\1\)\/\(1-\1\)([<≤≥>])(0?\.\d+)/gu)));
  if (!linear.size && !limits.length) return false;
  const other=/\b(?:non[- ]?binary|erasure|insertion)\b|非二元|擦除信道|插入信道/iu;
  return statements(claim).some(s=>{
    if (!denotesBound.test(s) || !capacity.test(s) &&
        /\b(?:analysis|cost|complexity|variance|error|time|energy)\b|误差|耗时|成本|能耗|运行时间/iu.test(s)) return false;
    if (capacity.test(s) && other.test(s) && !sources.some(x=>other.test(x))) return true;
    if (!probability.test(s)) return false;
    const text=formula(s);
    if (universal.test(s)) return true;
    const terms=linearBounds(text);
    if (terms.length) return terms.some(t=>!linear.has(t));
    // A limit of normalized capacity is not a uniform guarantee. Require
    // the normalization and limiting regime of the actual cited result.
    return !limits.some(([,v,to,op,k])=>{
      if (!text.includes(v+"→"+to) || !text.includes("C("+v+")/(1-"+v+")")) return false;
      return Array.from(text.matchAll(/([<>≤≥]|上界是|上界为)(0?\.\d+)/gu)).some(([,side,value])=>
        (op===side || op==="≤" && side.startsWith("上界")) && value===k);
    });
  });
}

const firstPass=/\b(?:only|solely) comput\w* (?:a )?maximal matching in (?:the )?first pass\b|仅(?:在)?第一遍(?:只)?计算极大匹配|只在第一遍计算极大匹配|第一遍只计算极大匹配/iu;
const resource=/\b(?:space lower bound|space complexity|bits? of (?:memory|space))|空间(?:复杂度|下界)|(?:Θ|Ω|\\Theta|\\Omega)[({]/iu;
const generalizes=/\b(?:all|every|any|unconditional)\b|任何|所有|任意|无条件/iu;
const ratio=/(?:approximat\w*|近似)/iu;
const approximationFraction=/\d+\/\d+[+-]ε/u;
const spaceOrder=/(?:\\tilde)?Θ\([a-zA-Z+\-]+\)/u;
const constantFactor=/\b(?:constant|fixed)\b|常数|固定/iu;
const variableFactor=/\b(?:non[- ]?constant|depend(?:ing|s|ent)? on [nk]\b|grow\w* with [nk])|随\s*[nk]\s*(?:增大|变化|增长)|非常数/iu;
const insertion=/\b(?:insertion[s]?[- ]only|only insertions|unrestricted deletions|unbounded deletions)\b|仅(?:有|含|允许)?插入|只(?:有|含|允许)?插入|(?:任意多次|不限次数的)删除|删除(?:次数)?(?:不受限|不限)/iu;
const capped=/\bbounded[- ]deletion|\bdeletions?\b.{0,65}\bat most\b|删除(?:次数)?(?:有界|至多)/iu;
const polylog=/\bpoly[- ]?log(?:arithmic)?\b|多对数|\\tilde|Θ\u0303/iu;
const exactLogs=/\b(?:without (?:any )?(?:poly)?log(?:arithmic)? factors?|no (?:poly)?log(?:arithmic)? factors?)\b|(?:不含|没有|无)(?:任何)?(?:多)?对数因子/iu;
const simpleCost=/(?<![a-zA-Z])([a-zA-Z])\s*(?:\+|[-*/×⋅·−^]|\\times|\\cdot)\s*(?:[a-zA-Z](?![a-zA-Z])|\d+)|\b[a-zA-Z](?:\d+|\s+squared)\b|平方/gu;

// Match each restriction, including in method and limitations fields.
// Do not let the first correct occurrence hide an incompatible second one.
function alphaConditions(s:string) {
  const text=formula(s.replace(/(?:greater than or equal to|no smaller than|no less than|not less than)|大于等于|不小于/giu,"≥")
    .replace(/(?:less than or equal to|no greater than|no more than)|小于等于|不大于/giu,"≤")
    .replace(/(?:strictly )?(?:greater than|larger than)|严格大于|大于/giu,">")
    .replace(/(?:strictly )?less than|严格小于|小于/giu,"<"));
  const terms=Array.from(text.matchAll(/α([<>≤≥=])(\d+(?:\.\d+)?)/gu),m=>m[1]+m[2]);
  for(const m of text.matchAll(/(\d+(?:\.\d+)?)([<>≤≥])α/gu)) terms.push(reverse[m[2]]+m[1]);
  return terms;
}

// A displayed sum may omit the order symbol but not change an operand,
// replace the sum with a product or turn soft-Theta into an exact cost.
function changedSum(statement:string,source:string) {
  const terms=/\\tilde\{?Θ\}?\(([a-zA-Z])\+([a-zA-Z])\)/u.exec(formula(source));
  if(!terms)return false;
  if(exactLogs.test(statement))return true;
  const [,left,right]=terms;
  const claim=cleanBoundText(statement).replace(/[{}]/gu,"");
  const product=new RegExp("(?<![a-zA-Z])(?:"+left+"\\s*"+right+"|"+right+"\\s*"+left+")(?![a-zA-Z])","u");
  if(product.test(claim))return true;
  const displayed=Array.from(claim.matchAll(simpleCost));
  if (!displayed.length) return false;
  return !polylog.test(claim) || displayed.some(m=>{
    const cost=formula(m[0]);
    const tail=claim.slice(m.index+m[0].length).trimStart();
    return (cost!==left+"+"+right && cost!==right+"+"+left) || /^[+\-^*/×⋅·\d]/u.test(tail);
  });
}

function changedApproximation(statement:string,sources:string[]) {
  const terms=alphaConditions(statement);
  const cost=resource.test(statement);
  if(!terms.length&&!cost)return false;
  const results=sources.filter(s=>ratio.test(s)&&resource.test(s)&&alphaConditions(s).length);
  if(!results.length)return false;
  if (insertion.test(statement) && sources.some(s=>capped.test(s)) && !results.some(s=>insertion.test(s))) return true;
  // An approximation of maximum matching after relaxing maximality does
  // not supply the same space complexity for the maximal matching problem.
  if (cost && maximal.test(statement) && !maximum.test(statement) && results.some(s=>maximum.test(s))) return true;
  if (!terms.length&&!(cost&&(generalizes.test(statement)||ratio.test(statement)))) return false;
  return !results.some(s=>{
    const actual=alphaConditions(s);
    if (!terms.length || terms.some(t=>!actual.includes(t))) return false;
    if (constantFactor.test(s) && (variableFactor.test(statement)||cost&&!constantFactor.test(statement))) return false;
    const shown=spaceOrder.exec(formula(statement))?.[0];
    if(shown && shown!==spaceOrder.exec(formula(s))?.[0])return false;
    return !cost || !changedSum(statement,s);
  });
}

function broaderMatching(statement:string,sources:string[]) {
  if (changedApproximation(statement,sources)) return true;
  if (!resource.test(statement)) return false;
  const claim=formula(statement);
  for (const s of sources) {
    const source=formula(s);
    if (firstPass.test(s) && ratio.test(s) && (generalizes.test(statement)||ratio.test(statement))) {
      if (!firstPass.test(statement)||!ratio.test(statement)) return true;
      const fraction=approximationFraction.exec(source)?.[0];
      if (fraction && approximationFraction.exec(claim)?.[0]!==fraction) return true;
    }
  }
  return false;
}

// Check the facts a reader sees, not only shortened claimChecks.
export function droppedBoundQualification(claim:string,citations:string[]) {
  if (!claim || !citations.length) return false;
  const sources=citations.flatMap(statements);
  if (estimateConflict(claim,sources)) return true;
  if (!denotesBound.test(claim) && !resource.test(claim) && !/(?:α|\\alpha)/u.test(claim)) return false;
  return capacityError(claim,sources) || statements(claim).some(s=>broaderMatching(s,sources));
}

// These instructions apply to drafting and to both verification passes.
// They cannot supply or replace evidence for a claim.
const mathResult=/\b(?:space (?:complexity|lower bound)|approximation (?:ratio|factor)|a[- ]posteriori (?:error|estimate)|(?:channel )?capacity (?:is|of|bounds?)|(?:upper|lower) bound on (?:the )?capacity)\b|空间复杂度|空间下界|近似(?:因子|比)|后验误差|信道容量/iu;
export function mathematicalFactRules(texts:string[]) {
  if (!texts.some(t=>mathResult.test(t))) return [];
  return ["For a mathematical result, preserve its scope in each language and each field. Keep the object being bounded or compared, direction, quantifiers, parameter ranges, strict inequalities and any hidden logarithmic factors. Distinguish an input from its reconstruction and reliability from two-sided estimates. Cite the paper's result itself before supporting assumptions or method details. Omit unsupported specifics."];
}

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
function broaderMatching(statement:string,sources:string[]) {
  if (!resource.test(statement)) return false;
  const claim=formula(statement);
  for (const s of sources) {
    const source=formula(s);
    if (firstPass.test(s) && ratio.test(s) && (generalizes.test(statement)||ratio.test(statement))) {
      if (!firstPass.test(statement)||!ratio.test(statement)) return true;
      const fraction=approximationFraction.exec(source)?.[0];
      if (fraction && approximationFraction.exec(claim)?.[0]!==fraction) return true;
    }
    const threshold=/α[<>≤≥]\d+(?:\.\d+)?/u;
    const requires=threshold.exec(source)?.[0];
    if (requires && ratio.test(s) && resource.test(s) && (generalizes.test(statement)||ratio.test(statement))) {
      if (threshold.exec(claim)?.[0]!==requires) return true;
      const cost=spaceOrder.exec(claim)?.[0];
      if (cost && spaceOrder.exec(source)?.[0]!==cost) return true;
    }
  }
  return false;
}

// Check the facts a reader sees, not only shortened claimChecks.
export function droppedBoundQualification(claim:string,citations:string[]) {
  if (!claim || !citations.length || !denotesBound.test(claim) && !resource.test(claim)) return false;
  const sources=citations.flatMap(statements);
  return capacityError(claim,sources) || statements(claim).some(s=>broaderMatching(s,sources));
}

import { cleanBoundText as clean, oppositeBound } from "./bound-direction.ts";

// "A matching lower bound" can mean a tight estimate. It does not on
// its own identify the graph matching problem. Do not block an algorithm
// about matchings that also happens to describe the tightness of a result.
export const maximum = /\bmaximum(?:[- ](?:cardinality|weight(?:ed)?|bipartite|graph)){0,3}[- ]matchings?\b|最大(?:基数|权重?|二分图)?匹配/iu;
export const maximal = /\bmaximal(?:[- ](?:bipartite|graph))?[- ]matchings?\b|极大匹配/iu;
const graph = /\b(?:graph|bipartite|perfect|weight(?:ed)?|induced|approximate)[- ]matchings?\b|\bmatching (?:problem|algorithm)s?\b|图匹配|二分图匹配|完美匹配/iu;
const comparison = /\bmatching[- ](?:(?:space|time|memory)[- ])?(?:(?:upper|lower)(?:[- ]and[- ](?:upper|lower))?[- ])?(?:(?:space|time|memory)[- ])?bounds?\b/giu;

export function graphMatching(scope:string) {
  return maximum.test(scope) || maximal.test(scope) || graph.test(scope);
}

export function comparesBoundsOnly(text:string) {
  const s = clean(text);
  if (!/\bmatching\b/iu.test(s) || graphMatching(s)) return false;
  const other = s.replace(comparison," ");
  return s !== other && !/\b(?:match(?:es|ing|ings)?|augmenting paths?)\b|匹配/iu.test(other);
}

export function namesMatchingProblem(scope:string, article:string) {
  if (maximum.test(scope) && !maximal.test(scope)) return maximum.test(article);
  if (maximal.test(scope) && !maximum.test(scope)) return maximal.test(article);
  return graphMatching(article);
}

// The number of passes and the working memory are different resources,
// even if a result states both the model and a lower bound. In particular,
// "a space bound for p-pass algorithms" is still a space bound.
const lower = /\blower[- ]bounds?\b|下界/iu;
export const space = /\b(?:space|memory)(?:[- ]complexity)?[- ]lower[- ]bounds?\b|\blower[- ]bounds?\s+(?:on|for)\s+(?:the\s+)?(?:working\s+)?(?:space|memory)\b|(?:内存|存储空间|空间)(?:复杂度|消耗|开销)?(?:的)?下界|下界.{0,6}(?:内存|空间)/iu;
const pass = /\b(?:pass[- ]complexity|pass[- ]approximation)[- ]lower[- ]bounds?\b|\blower[- ]bounds?\s+(?:on|for)\s+(?:the\s+)?(?:number of passes|pass complexity)\b|(?:遍数|扫描次数)(?:的)?下界/iu;
const passResult = /\b(?:requires?|needs?)\s+(?:(?!\bbits?\b|\b(?:memory|space|bytes|words)\b)[^.;]){1,120}\bpasses\b|(?:至少需要|需要至少).{1,50}(?:遍|次扫描)/iu;
export const spaceResult = /\b(?:requires?|needs?)\s+[^.;]{1,120}\b(?:bits|bytes|words)\s+(?:of\s+)?(?:space|memory)\b/iu;
const passCount = /(?:^|\b(?:a|the|our|stronger|tight|new|first) )pass[- ]lower[- ]bounds?\b/iu;
const tradeOff = /\b(?:conditional on|as a function of|trade[- ]?off|depending on)\b|给定遍数|权衡|取决于/iu;
const either = /\bpasses or (?:[a-z]+ ){0,3}(?:space|memory)\b|(?:遍|次扫描)或.{0,12}(?:空间|内存)/iu;
const ownUpper = /\b(?:our|this|the new)\s+(?:space\s+)?upper[- ]bounds?[^.;]{0,80}?\b(?:match(?:es|ing)?|meets?)\b[^.;]{0,80}?\blower[- ]bounds?|(?:本文|我们).{0,30}上界.{0,30}(?:达到|匹配|吻合|相符).{0,20}下界/iu;

const mentionsPrior = /\b(?:known|earlier|prior|existing|previous|their|another|cites?|cited|previously|already|reported by)\b|既有|先前|已有|前人|引用|他人/iu;
export const notClaimed = /\b(?:not (?:claim|prove|establish|about|for)|not a|rather than|instead of|unlike|does not|did not|do not|could|would|whether|conjectur\w*)\b|并非|而非|没有|未(?:能|给出|涉及|证明)|并未|是否|猜想/iu;

// A pass/space conflict requires an explicit opposing result. A bare
// "multi-pass lower bound" does not identify the resource by itself.
function passBound(s:string, document:string) {
  return pass.test(s) || passCount.test(s) || passResult.test(s) ||
    /\bmulti[- ]pass lower bound/iu.test(s) && /\bpass complexity\b/iu.test(document) &&
    passResult.test(document) && !space.test(document);
}

// This is only a review-order distinction. A pass bound says nothing
// about an additional space result or a pass-space tradeoff. Protect
// either, including explicit limits expressed in bits or words.
export function reportsPassesOnly(title:string, abstract:string) {
  const heading=clean(title),text=clean(abstract);
  if(!/\b(?:pass complexity|multi-pass)\b/iu.test(heading)||!maximum.test(text)||
     tradeOff.test(heading+" "+text)||either.test(text)||space.test(text)||spaceResult.test(text))return false;
  const resource=/\b(?:bits?|bytes?|words?|space|memory|storage)\b|空间|内存/iu;
  if(resource.test(heading))return false;
  const rows=text.split(/(?<=[.!?])\s+/u);
  // The initial definition of semi-streaming can state an upper
  // budget. Never discard a resource constraint in a result.
  if(rows.some((s,i)=>resource.test(s)&&!(i===0&&/^A semi-streaming algorithm\b/iu.test(s)&&
       /\busing \$?O\([^.;]{1,55}\)\$? space\.$/u.test(s)&&
       !/\b(?:bound\w*|lower|requires?|prove\w*|show\w*|bits?|words?|storage|memory|optimal\w*)\b|[ΩΘ]/iu.test(s))))return false;
  return rows.some(s=>passResult.test(s)&&maximum.test(s)&&
    /\bwe (?:prove|establish|show|demonstrate)\b/iu.test(s)&&!mentionsPrior.test(s)&&!notClaimed.test(s)&&
    !/\b(?:conditional|might|may|could|would|conjectur\w*|assum\w*|never|if|not(?! only))\b/iu.test(s));
}

export function boundConflict(document:string, claim:string, citations:string[]) {
  if (!citations.length || !claim || !/matchings?|bounds?|limits?|匹配|[上下][界限]/iu.test(claim)) return false;
  const target = clean(claim);
  const rows = citations.filter(Boolean).map(clean);
  if (oppositeBound(target,rows)) return true;
  if (notClaimed.test(target)) return false;
  const graphTarget = graphMatching(target);
  if (!graphTarget && !lower.test(target)) return false;
  const quotes = rows.join(". ");
  if (graphTarget) {
    if (maximum.test(target) !== maximal.test(target) && !namesMatchingProblem(target,quotes) &&
        (maximum.test(quotes) || maximal.test(quotes))) return true;
    if (comparesBoundsOnly(quotes) && !graphMatching(document)) return true;
  }
  if (!lower.test(target)) return false;
  const wantsSpace = space.test(target);
  const wantsPass = pass.test(target) || passCount.test(target);
  if (wantsSpace !== wantsPass && !(tradeOff.test(target) && either.test(quotes))) {
    const memory = rows.some(r=>space.test(r) || spaceResult.test(r));
    const scans = rows.some(r=>passBound(r,document));
    if (wantsSpace ? scans && !memory : memory && !scans) return true;
  }
  // A new upper bound matching a cited lower bound does not demonstrate
  // a new lower bound. Keep explicit comparisons and attributions intact.
  return !mentionsPrior.test(target) && !/\bupper[- ]bound|上界/iu.test(target) &&
    rows.some(r=>ownUpper.test(r)) &&
    !rows.some(r=>lower.test(r.replace(ownUpper," ")));
}

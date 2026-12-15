import { boundConflict, graphMatching, maximum, maximal, namesMatchingProblem, notClaimed, space, spaceResult } from "./algorithm-bounds.ts";
import { affirmsBound, cleanBoundText as clean, requestedBound, requestsBothBounds } from "./bound-direction.ts";

const ownStatement=/\b(?:we|(?:enables?|allows?) us to|our (?:results?|proof|analysis|work|method|approach|theorem)|this (?:paper|work|study)|theorem|proposition|corollary)\b|本文|本研究|我们|定理|命题|推论/iu;
const premise=/\b(?:if|suppos\w*|given (?:an?|the)|assum\w*|under (?:an?|the) (?:assumption|hypothesis)|known|previous|earlier|prior|their|incorrect|not correct|will|open problem|proposed|would|could|hope to|future work|without proving)\b|既有|以往|先前|前人|已有|假设|设想|假定|若|能否|尚无|有待|有望|暂未|以前|仅讨论|将(?:证明|推导|得到|获得|给出)|不成立|有误|他[人们]|引述|引用|错误/iu;
const capacity=/\bcapacit(?:y|ies)\b|容量/iu;
const binaryDeletion=/(?<!non[- ])(?<!non)\bbinary(?: random)? deletion channels?\b|\bbinary channels? with (?:random |independent )?deletions?\b|\bBDC\b|(?<!非)二元(?:随机)?删除信道/iu;
const differentChannel=/\b(?:non[- ]?binary|(?:\d+[a-z]+|[3-9]|\d{2,}|[qkm])[- ]ary|erasure|(?:insertion|substitution)[- /]+deletion|deletions? channels? with (?:additional )?(?:insertions?|substitutions?)|deletion[- /]+(?:insertion|substitution))\b|非二元|(?:擦除|删除[与/和]?(?:插入|替代|替换))信道/iu;
const declared=/\b(?:show|prove|achieve|establish|obtain|deriv\w*|giv\w*|yield\w*|improve\w*|demonstrate|find|provide|imply|theorem|proposition|corollary|report|compute|present)\b|证明|获得|推出|表明|导出|得到|给出|建立|改进|推导|定理|命题|推论/iu;
const capacityFormula=/(?:\\mathcal\{C\}|\\mathrm\{C\}|\x24C)\s*[(\[{]/u;
// “Bounds on the cost of estimating capacity” concern a different
// quantity. Require the result itself to refer to capacity in this claim.
const capacityResult=/\bbounds? (?:of \x24?\d+(?:\.\d+)?\x24? )?(?:on|for|of|to) (?:the )?(?:(?:[a-z-]+ ){0,6})capacit(?:y|ies)\b|\bcapacity (?:upper|lower)[- ]bounds?\b|\bcapacity\b[^.;!?]{0,140}?\b(?:is|can be) (?:at (?:most|least)|(?:upper|lower)[- ]bounded|bounded|no (?:more|less|larger|smaller) than|(?:less|greater) than)\b|容量(?:的|新|改进的|可达到的|理论|最优|值)?(?:上[、和与及]?下|下[、和与及]?上|[上下])界|容量(?:的值|值)?(?:至多|至少|最多|不超过|不低于)|(?:上界|下界)(?:适用于|约束|限制)(?:信道)?容量/iu;
const costBound=/\bbounds? (?:on|for|of) (?:the )?(?:(?:computational|sample|running|communication|memory|code|coding) )?(?:cost|size|complexity|space|time|runtime|length|probability|error|rate|variance)\b/iu;
const comparisonTail=/[,，]\s*(?:improv(?:ing|es) (?:on )?(?:the )?(?:previous(?:ly)?|earlier|known)|优于已有|改进了已有).{0,80}$/iu;
const memory=/\b(?:space|memory)\b|空间|内存/iu;

// Direct claims about these resources must identify both the problem and
// the quantity being bounded, even if no opposite result is mentioned.
const searchHistory=/\b(?:history|survey|literature review|comparison|comparing|previous|existing|prior|cited|earlier|known)\b|历史|综述|对比|比较|引用|已有|前人/iu;
const authorRequest=/(?:本文|本研究|作者)(?:自己|自行|独立|直接)?(?:证明|推导|给出|得到|建立)|\b(?:authors?|papers?|studies) (?:that |which )?(?:prove|establish|derive)s?\b/iu;
export function requestsBoundResult(target:string) {
  return authorRequest.test(target) || !searchHistory.test(target) &&
    (graphMatching(target)&&memory.test(target) || capacity.test(target)&&binaryDeletion.test(target)&&!differentChannel.test(target));
}

const attributed=/\b(?:(?:prov(?:ed|en)|obtained|established|shown|reported|derived|given|published|demonstrated) by|due to) [A-Z][\p{L}'’\-]+|\bof [A-Z][\p{L}'’\-]+(?: et al\.)? \(\d{4}\)|\bfrom (?:the )?literature\b|\bas (?:a |an )?(?:working )?hypothesis\b|归功于|他人给出|作为(?:假设|前提)/u;
const specificNumber=/\b(?:numerical|numeric|explicit (?:number|value)|concrete (?:number|value))\b|数值|具体数字/iu;
const numericResult=/\b(?:bounds? (?:is |of |at |to |equals? )?|at most |at least |no (?:more|larger|less) than |(?:upper|lower)[- ]bounded by )[\x24(]*\d+(?:\.\d+)?(?![\da-z])|[上下]界(?:为|是|等于|达到|不超过|不低于)?\s*\x24?\d|(?:C\([^)]{1,60}\)|capacity|容量)\s*(?:[≤<>≥]|\\[lg]eq?\b)\s*\d/iu;
const unproved=/\b(?:possible|purported|supposed|putative|conjectur\w*|cites?|citing|speculat\w*|guess\w*|hypothesiz\w*|restat\w*|expect(?:ed)?|retract\w*|disprov\w*|refut\w*|false|invalid|discuss(?:es|ing)? only|future (?:study|work))\b|猜测|猜想|推测|提议|预期|尚待|假定|否定|可能|不成立|错误/iu;
const propositions=(text:string)=>text.split(/[;；。!?！？]|(?<!\bi\.i\.d|\bi\.e|\be\.g|\bet al)\.(?=\s|$)|\b(?:but|while|whereas)\b|但(?:是)?|另外/iu);

function matchingResource(target:string,row:string) {
  if (streaming.test(target) && (!streaming.test(row) || /\bnon[- ]?streaming|非流式/iu.test(row))) return false;
  if (approximation.test(target) && !approximation.test(row)) return false;
  return propositions(row).some(p=>p.split(/\band\b|并(?:且)?|同时/iu).some(part=>
    namesMatchingProblem(target,part) && (space.test(part)||spaceResult.test(part))));
}

function capacitySubject(document:string,row:string,support:string[]) {
  if (differentChannel.test(row)) return false;
  const binary=propositions(row).some(p=>binaryDeletion.test(p) && (capacityResult.test(p)||capacityFormula.test(p)));
  if (binary) return true;
  // An i.i.d. deletion model can be defined by the fates of the input
  // bits. A different named channel in the result cannot use that definition.
  if (/\b(?:i\.i\.d\.|independent(?: and identically distributed)?) deletion channels?\b/iu.test(row))
    return support.some(s=>bits.test(s));
  // An unqualified "the channel capacity" can refer back to the study's
  // statement of its own problem. Do not resolve a named competing model,
  // or turn a bare topic mention into a result.
  const first=propositions(document)[0];
  return /\bbounds? (?:on|for) (?:the )?channel capacity[,.;]/iu.test(row) &&
    !differentChannel.test(document) && binaryDeletion.test(first) &&
    !/\b(?:BSC|AWGN|Gaussian|binary symmetric|fading|broadcast|insertion|substitution|wiretap) channels?\b/iu.test(document) &&
    capacityResult.test(first) && ownStatement.test(first) && declared.test(first);
}

type Side = "upper" | "lower";
const streaming=/\b(?:streams?|streaming)\b|流式|数据流/iu;
const tightSpace=/\bspace complexity\b[^.;]{0,144}(?:Θ|\\Theta)\s*[({]/iu;
const quantifiedSpace=/\b(?:requires?|needs?)\s+\$[^$]{1,120}(?:Ω|\\Omega)[^$]{0,100}\$\s+(?:bits? of )?(?:space|memory)\b/iu;
const approximation=/\bapproximat\w*\b|近似/iu;
const conditional=/\b(?:if|given|provided|when|for (?:every|all|any))\b/iu;
const bits=/\bbits?\b[^.;]{0,84}\bindependently deleted\b[^.;]{0,82}\bunchanged\b/iu;

// A complexity statement needs a result for a class of algorithms, not
// the space used by the authors' algorithm. A maximal matching can be an
// intermediate step of an algorithm approximating a maximum matching.
function resourceProof(target:string, row:string, quote:string, support:string[]) {
  if (!space.test(target) || !maximum.test(target) || !approximation.test(quote) ||
      !/\bwe (?:also |further )?(?:prove|show|establish)\b/iu.test(quote)) return false;
  if (tightSpace.test(quote) && maximum.test(quote) && /\balgorithms\b/iu.test(quote) &&
      !/\b(?:our|some|two|specific|these|such) algorithms?\b|(?:assum|suppos)\w+/iu.test(row) &&
      (!conditional.test(row) || row.trim()===quote.trim())) {
    return streaming.test(quote) || support.some(s=>streaming.test(s) && graphMatching(s));
  }
  return quantifiedSpace.test(quote) && /\b(?:any|every|all)\b.+?\b(?:streaming|streams?)\b/iu.test(quote) &&
    !premise.test(row) && (maximum.test(quote) || maximal.test(quote) &&
      /\b(?:comput\w*|find\w*) (?:a )?maximal matching in (?:the )?first pass\b/iu.test(quote) && support.some(s=>maximum.test(s)&&streaming.test(s)&&/\bwe (?:study|consider|analyze)\b/iu.test(s)));
}

const compact=(s:string)=>s.replace(/\s+/gu,"");
// A derived limit must use the very same expression as the cited proof
// and a capacity defined for the requested channel. A bare numeric token
// or a symbol with another meaning cannot connect the three passages.
function limitResult(side:Side,quote:string,support:string[]) {
  if (!/\b(?:leads? to|implies|consequence|hence|therefore)\b/iu.test(quote)) return false;
  const result=/\$(\\lim[^$<>≤≥=]{8,140}?)(\\[lg]eq?\b|≤|≥|<|>)/u.exec(quote);
  if (!result || side!==(/[≤<]|\\le/u.test(result[2])?"upper":"lower")) return false;
  const symbol=/\b([A-Z]\([a-z]\))/.exec(result[1])?.[1];
  return !!symbol && support.some(s=>s.includes(symbol)&&binaryDeletion.test(s)&&capacity.test(s)) &&
    support.some(s=>ownStatement.test(s)&&/\b(?:prove[dn]?|show[ns]?|establish(?:ed)?)\b/iu.test(s)&&compact(s).includes(compact(result[1])));
}

function linkedCapacity(document:string,side:Side,quote:string,support:string[]) {
  if (differentChannel.test(quote)) return false;
  if (limitResult(side,quote,support)) return true;
  // A passive result immediately following an attributed capacity result.
  if (!/^(?:[A-Za-z]+|\d+)?\s*(?:upper|lower) bounds? (?:are|is|were|was) (?:obtain|establish|deriv|prov)\w*\b/iu.test(quote) ||
      costBound.test(quote) || premise.test(quote)) return false;
  return support.some(s=>ownStatement.test(s)&&declared.test(s)&&capacityResult.test(s)&&binaryDeletion.test(s) &&
    !differentChannel.test(s) && document.includes(s+" "+quote));
}

// For a directional exclusion, each of the two criteria must cite a
// positive result. A background mention, an input threshold, or a bound
// on a different resource cannot make the paper more than "X only".
export function answersBoundRequest(document:string, focus:string, sentence:string, citation:string, related:string[], excluded?:Side) {
  const wanted=requestedBound(focus);
  const both=requestsBothBounds(focus);
  if ((both && excluded) || !both && (!wanted || wanted===excluded)) return false;
  const row=clean(sentence), target=clean(focus),quote=clean(citation);
  const support=related.map(clean).filter(s=>!premise.test(s)&&!notClaimed.test(s)&&!unproved.test(s)&&!attributed.test(s));
  if (attributed.test(row) || specificNumber.test(target) && !numericResult.test(quote)) return false;
  if (notClaimed.test(row) || unproved.test(row) || boundConflict(document,target,[row,...support])) return false;
  if (both && !(requestsBothBounds(quote) && requestsBothBounds(row))) return false;
  if (wanted==="lower" && resourceProof(target,row,quote,support)) return true;
  if (wanted && (!affirmsBound(wanted,quote) || !affirmsBound(wanted,row))) return false;
  if (wanted&&capacity.test(target)&&binaryDeletion.test(target)&&linkedCapacity(clean(document),wanted,quote,support)) return true;
  if (!ownStatement.test(row) || !declared.test(row) || premise.test(row.replace(comparisonTail,""))) return false;
  if (graphMatching(target) && (!namesMatchingProblem(target,row)||space.test(target)&&!matchingResource(target,row))) return false;
  if (space.test(target) && !(space.test(row) || spaceResult.test(row))) return false;
  if (memory.test(target) && !memory.test(row)) return false;
  if (capacity.test(target)) {
    if (costBound.test(row) || !capacityResult.test(row) && !(capacity.test(document)&&capacityFormula.test(row))) return false;
    if (binaryDeletion.test(target) && !differentChannel.test(target) &&
        !capacitySubject(document,row,support)) return false;
  }
  return true;
}

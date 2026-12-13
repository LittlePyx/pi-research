import { comparableScopeText } from "./scope-concepts.ts";

// These are vetoes on explicit conflicts in the quoted sentence. A passing
// sentence still needs the ordinary method, claim and scope checks.
const attribution=/\b(?:other|previous|earlier|prior|past|existing|independent) (?:authors?|researchers?|groups?|papers?|publications?|work|studies|experiments?|schemes?|methods?|algorithms?) (?:also |already |had |has |have )?(?:achiev|deriv|show|prov|establish|obtain|report|demonstrat|measur|find|found|document|detect|reconstruct|predict|give|gave)\w*\b|(?:其他研究|他人|此前的?研究|前人)(?:曾|已)?(?:证明|报告|测得|发现|表明)/iu;
const otherResult=/\b(?:only (?:for |by |in )?(?:the |a )?(?:baseline|control|previous (?:work|scheme|method)|other (?:method|algorithm))|(?:the |a )?baseline (?:has |also )?(?:achiev|giv|prov|satisf|guarantee|yield)\w*|(?:different|unrelated) (?:algorithm|method|setting|system|problem)|(?:was|were|is) (?:also )?(?:reported|proven|proved|shown|established) (?:by others|in (?:earlier|prior|previous) work))\b/iu;
const missingResult=/\b(?:(?:outside|beyond) (?:the |our |this )?scope|(?:fall|falls|fell) short of|(?:not|never) (?:yet |been |be |directly )*(?:known|derived|estimated|determined|evaluated|measured|observed|compared|tested|available|demonstrated)|(?:disprov|refut)\w*|(?:no|without) (?:any |a |an |direct |quantitative )*(?:comparison|measurement|evaluation)(?:s)?)\b|不在.{0,12}范围|未(?:能|曾)?(?:测量|测得|验证|评估|比较|对比)|没有(?:进行)?(?:测量|比较|对比)/iu;

export function externalResult(sentence:string) {
  return attribution.test(sentence) || otherResult.test(sentence);
}

export function currentClaim(sentence:string) {
  // Do not apply the prior-work veto to the author's own statement.
  return sentence.replace(/^\s*(?:unlike|in contrast to|compared with) (?:previous|earlier|prior) (?:work|studies|experiments),\s*(?=(?:here )?(?:we |our ))/iu,"");
}

export function absentResult(sentence:string) {
  // "We measured no increase" describes a measurement. "No increase
  // was measured" may also describe a null result in experimental prose.
  return missingResult.test(sentence) ||
    /\bno (?:\w+ ){1,6}(?:was|were|has been|have been) (?:evaluated|assessed|tested|compared|investigated)\b/iu.test(sentence);
}

export function comparisonOfInterest(sentence:string) {
  if (/\b(?:should|unmeasured|untested)\b|尚待验证/iu.test(sentence)) return false;
  // A gain in a different device does not measure the logical state. A
  // direct comparison *with* that device may of course report a real effect.
  const subject=sentence.split(/\b(?:versus|vs|relative to|compared (?:to|with)|over (?:the |a )?(?:bare|physical|ancilla|unprotected))\b|相较于|对比基准/iu)[0];
  return !/\b(?:lifetime|error rate|coherence time) (?:of|for|in) (?:the |a |an )?(?:physical|ancilla|auxiliary|transmon|readout|control)\b|辅助比特的?寿命/iu.test(subject);
}

export function proxyIsInput(sentence:string) {
  if (/\b(?:no|without|excluding) (?:any |using |a |the )*(?:tree[- ]rings?|ring[- ]widths?|latewood|wood density|TRW|MXD)\b|(?:未用|不含|没有)(?:树轮|木材密度)/iu.test(sentence)) return false;
  if (/\b(?:used |included |employed |considered )?(?:solely|only|exclusively) (?:for|as|to) (?:a |an |independent |external )*(?:comparison|reference|validat\w*|compar\w*|cross[- ]check)\b|仅(?:作为|用于|用作)(?:比较|验证|对照)/iu.test(sentence)) return false;
  return !/\b(?:compar\w* (?:\w+ ){0,6}(?:against|with|to)|validat\w* (?:\w+ ){0,6}(?:using|against|with)|as (?:a |an )?(?:reference|validation|comparison)).{0,65}(?:tree[- ]rings?|ring[- ]widths?|(?:late)?wood density|MXD|TRW)\b/iu.test(sentence);
}

export function reconstructionOutcome(sentence:string) {
  const result=sentence.split(/\b(?:using|uses?|with) (?:the )?(?:summer|(?:M?JJ(?:AS?)?|JAS?)) temperatures? (?:only |solely )?as (?:a |an )?(?:covariate|control|predictor|input|proxy)\b/iu)[0];
  if (result!==sentence && !(/\breconstruct\w*/iu.test(result) && /\b(?:summer|(?:M?JJ(?:AS?)?|JAS?)) temperatures?\b/iu.test(result))) return false;
  return !/\b(?:we (?:review|summari[sz]e|discuss)|(?:this|our) review|reviews? of|no (?:new |original )?reconstruction)\b|(?:本文)?综述|没有(?:新|独立)?重建/iu.test(sentence)
    && !/\b(?:summer|(?:M?JJ(?:AS?)?|JAS?)) temperatures? (?:only |solely )?as (?:a |an )?(?:covariate|control|predictor|input|proxy)\b|夏季气温(?:只|仅)?(?:作为|用作)(?:预测因子|协变量|输入)/iu.test(result);
}

// Reject an explicitly opposing geographic target. No place-name lookup
// or inference about coordinates of an unlisted location.
export function opposingHemisphere(scope:string,sentences:string[]) {
  const north=/\bnorthern hemisphere|北半球/iu,south=/\bsouthern hemisphere|南半球/iu;
  if (north.test(scope)===south.test(scope)) return false;
  const [wanted,other]=north.test(scope)?[north,south]:[south,north];
  const relevant=sentences.filter(s=>/reconstruct|temperature|重建|气温|温度/iu.test(s));
  return relevant.some(s=>other.test(s))&&!relevant.some(s=>wanted.test(s)||
    /(?:northern and southern|southern and northern|both) hemispheres|南北半球/iu.test(s));
}

export function sentences(text:string) {
  return comparableScopeText(text).split(/[;；。!?！？]|\.(?=\s|$)|\b(?:whereas|while)\b/iu).map(currentClaim);
}

const speculative = /\b(?:prior (?:work|studies)|previous (?:studies|work|reconstructions?)|earlier (?:studies|work)|future (?:work|studies)|could|might|has been proposed|aim to|plan to|hypothetical|potential (?:for|to)|remain(?:s)? (?:unknown|open)|conjecture[sd]?)\b|先前研究|前人|有望|计划|未来工作/iu;

// A verbatim quotation can describe an absent method or an open problem.
// Keep tested null effects ("no improvement") distinct from missing evidence.
const absentMethod=/\b(?:(?:not|never) (?:use|employ|apply|assume|adopt|implement|perform|reconstruct|require|consider|involve)\b|(?:was|were|is|are) not (?:used|applied|assumed|implemented|performed|reconstructed)|without (?:using|performing|implementing|assuming|applying)|replace(?:s|d)? .{0,80} (?:by|with) |unlike (?:the |a )?(?:common|shared|single) (?:broadcast |multicast )?(?:link|channel))|(?:未|不|没有)(?:采用|使用|进行|实施|假设|重建)/iu;
const unresolved=/\b(?:unprov(?:en|ed)|unresolved|unestablished|unclear whether|(?:remains?|is|are) (?:still )?(?:unknown|open|unclear|unproved|needed|desirable|predicted|expected|anticipated|to be (?:proved|proven|shown|demonstrated))|(?:not|never) (?:been )?(?:prov(?:en?|ed)|obtained|shown|established|satisfy|achieve|derived|guaranteed)|yet to (?:be |show|prove)|hypothetical)\b|尚未证明|未能证明|仍未解决|尚不清楚|预测|有待(?:证实|证明)/iu;
// A baseline, a survey or a proposed step cannot stand in for work the
// authors actually carried out. Preserve null results of a real comparison.
const backgroundOnly=/\b(?:(?:our|the|a) (?:baseline|competing method) (?:uses?|applies|achieves?|has)|we (?:review|survey|compare against)|(?:compared|comparison) (?:to|against|with) (?:a |the )?(?:shared|randomi[sz]ed block)|(?:competing|unrelated|another) (?:method|algorithm|scheme)|(?:baseline|earlier) (?:algorithm|study|model) (?:uses?|has|achieves?))\b|基线(?:方法|算法|模型)(?:采用|使用|取得)|本文综述/iu;
export const usesMethod=(s:string)=>!speculative.test(s)&&!absentMethod.test(s)&&!externalResult(s)&&!backgroundOnly.test(s);
const notEstablished=/\b(?:(?:is|are|was|were|remains?) (?:still )?(?:missing|lacking|absent|unsupported|a forecast)|(?:open (?:question|problem)|uncertain) whether|(?:would|will) be (?:useful|desirable|needed)|(?:no|lack(?: of)?|without) (?:a |any )?proof|no (?:known |achievable )?bound|(?:do|does|did) not (?:derive|prove|obtain|show|give|provide|establish)|(?:proof|argument).{0,76}(?:has|contains) a gap|gap in (?:the |our )?proof)\b|尚缺|仍缺|证明.{0,18}(?:有误|存在漏洞)|没有(?:给出|得到|证明|推导)/iu;
export const established=(s:string)=>usesMethod(s)&&!unresolved.test(s)&&!absentResult(s)&&!notEstablished.test(s);

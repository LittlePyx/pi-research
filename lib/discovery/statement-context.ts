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
  return !/\b(?:we (?:review|summari[sz]e|discuss)|(?:this|our) review|reviews? of|no (?:new |original )?reconstruction)\b|(?:本文)?综述|没有(?:新|独立)?重建/iu.test(sentence)
    && !/(?:summer|JJA) temperatures? (?:only |solely )?as (?:a |an )?(?:covariate|control|predictor|input|proxy)\b|夏季气温(?:只|仅)?(?:作为|用作)(?:预测因子|协变量|输入)/iu.test(sentence);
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

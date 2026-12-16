// Exact substring matching cannot distinguish "2" from the start of
// "2.91", or "3.5" from the magnitude of "−3.5%". Keep a signed number,
// its exponent and any explicit percent or fraction together. An ASCII
// hyphen joining a label to a number (Q-10) is not a minus sign.
const literal = /(?:(?:(?<![a-zA-Z])[-+]|[−±])\s{0,4})?(?:\d+(?:[.,]\d+)*|[.,]\d+)(?:[eE][+\-−]?\d+|(?:\s*(?:[×·]|\\(?:times|cdot))\s*10)?(?:\s*\^\s*(?:\{[+\-−]?\d+\}|[+\-−]?\d+)|[⁺⁻]?[⁰¹²³⁴⁵⁶⁷⁸⁹]+)|\/\d+(?:\.\d+)?)?(?:\s*\\?[%‰])?/gu;

export function splitsNumber(source:string,quote:string) {
  if(!source||!quote||!/\d/u.test(quote)||source===quote)return false;
  // A repeated excerpt must be unambiguous at every occurrence. Look for
  // boundaries in order instead of rescanning the document for each number.
  let begin=source.indexOf(quote),end=begin;
  if(begin<0)return false;
  for(const match of source.matchAll(literal)){
    const lo=match.index!,hi=lo+match[0].length;
    if(hi-lo<2)continue;
    while(begin>=0&&begin<=lo)begin=source.indexOf(quote,begin+1);
    while(end>=0&&end+quote.length<=lo)end=source.indexOf(quote,end+1);
    if(begin>lo&&begin<hi||end>=0&&end+quote.length<hi)return true;
    if(begin<0&&end<0)return false;
  }
  return false;
}

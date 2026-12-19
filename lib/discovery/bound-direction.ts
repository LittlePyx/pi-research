export const cleanBoundText = (text:string) => text.normalize("NFKC").replace(/[‐‑–—]/gu,"-").replace(/\s+/g," ");

// A correct numeric value or a verbatim name of a quantity says nothing
// about which side it bounds. Compare explicit directions in the cited
// passages, independently of the graph and complexity checks below.
const directional = /\b(upper|lower)[- ](?:(?:confidence|convergence|error|time|space|complexity|cost|memory)[- ])?(?:bounds?|bounded|bounding|limits?)\b|\b(?:bounded(?: from)?|bound(?:s|ing)? [^,;.?!]{1,72} from) (above|below)\b|(上|下)(?:界|限(?!制|定))/giu;
export function namesExplicitBound(text:string) {
  return cleanBoundText(text).search(directional)>=0;
}

const together = /\b(?:upper (?:and|&) lower|lower (?:and|&) upper)[- ](?:confidence[- ])?(?:bounds?|limits?)\b|(?:上[、和与及]?下|下[、和与及]?上)(?:界|限)/iu;
const alternatives = /\b(?:upper|lower)(?:[- ](?:confidence )?(?:bounds?|limits?))?\s*(?:\/|\bor\b)\s*(?:an? )?(?:upper|lower)\b|[上下](?:界|限)?(?:或|\/)[上下](?:界|限)/iu;
const notResult = /\b(?:do(?:es)? not|did not|not (?:a|an|the|prove|provide|obtain|establish|report)|no(?! (?:more|less|lower|higher) than)|without|whether|could|would|might|cannot|unable to|fails? to|conjectur\w*|rather than|instead of|unlike)\b|尚未|没有|未(?:能|给出|证明|建立|获得|讨论)|并非|而非|并未|是否|猜想|不(?:是|代表|能)/iu;
const unresolved = /\b(?:unproved|unknown|unresolved|remain\w* (?:an? )?open|(?:is|was|are|were) (?:still )?(?:open|not|unavailable))\b|仍待|尚无|有待|尚未|不明|未知/iu;

type Side = "upper" | "lower";
const compareOnly = /\b(?:compar(?:e[sd]?|ing|ison)|contrast(?:ing|s)?)\b|比较|对比/iu;

function statedParts(text:string) {
  return text.split(/[;；。!?！？]|\.(?=\s|$)|\b(?:but|however)\b|但(?:是)?|\s+(?=(?:rather than|instead of)\b)|,\s*(?=not\b)|[，,]?(?=并未|并没有|而非|并非)/iu)
    .map(part=>part.replace(/^\s*unlike\b[^,.;]{1,120},/iu,""))
    .filter(part=>!alternatives.test(part) && !notResult.test(part) && !unresolved.test(part));
}

// A sentence may describe two different quantities. Match only explicit
// object names with the same wording, never two unrelated inequalities.
function namedBounds(text:string) {
  const results = new Map<string,Set<Side>>();
  function add(name:string,side:Side) {
    const key=name.trim();
    if (key.length<2) return;
    const values=results.get(key)||new Set<Side>();
    values.add(side);
    results.set(key,values);
  }
  for (const part of statedParts(text)) {
    if (together.test(part)) continue;
    for (const m of part.matchAll(/\b(upper|lower)[- ](?:confidence )?(?:bounds?|limits?) (?:for|on) (?:the )?([a-z][a-z -]{0,75}?)(?=\s+(?:and|but|whereas|while|which|that|is|are)\b|[,.:]|$)/giu)) {
      add(m[2],m[1].toLowerCase() as Side);
    }
    for (const m of part.matchAll(/(?:^|给出|得到|证明|推导|建立|确定|[及和与、，,])了?([\p{Script=Han}]{2,24}?)的(上|下)(?:界|限)/gu)) {
      add(m[1].replace(/^.*(?:给出|得到|证明|推导|建立|确定)了?/u,""),m[2]==="上"?"upper":"lower");
    }
  }
  return results;
}

function sides(text:string) {
  const result = new Set<Side>();
  for (const part of statedParts(text)) {
    if (together.test(part)) {
      result.add("upper");
      result.add("lower");
    }
    for (const m of part.matchAll(directional)) {
      result.add(/^(?:upper|above|上)$/iu.test(m[1]||m[2]||m[3]) ? "upper" : "lower");
    }
  }
  return result;
}

// Two directions in one passage can describe different results. When
// a sentence is reproduced verbatim apart from directions, check the
// whole statement. Reordering a pair of bounds does not change its count.
function changedDirection(claim:string, rows:string[]) {
  const frame=(s:string)=>{
    let upperCount=0;
    const body=s.replace(/[.。]$/u,"").replace(directional,(word:string,en:string,relation:string,zh:string)=>{
      const side=en||relation||zh;
      if (/^(?:upper|above|上)$/iu.test(side)) upperCount++;
      return word.replace(side,"#");
    });
    return {body,upperCount};
  };
  const target=frame(claim.trim());
  if (target.body===claim.trim().replace(/[.。]$/u,"")) return false;
  const same = (s:string)=>s.trim().replace(/[.。]$/u,"")===claim.trim().replace(/[.。]$/u,"");
  if (rows.some(same)) return false;
  let different=false;
  for (const text of rows) {
    for (const s of [text,...text.split(/[;；。!?！？]|\.(?=\s|$)/u)]) {
      const prior=frame(s.trim());
      if (prior.body!==target.body) continue;
      if (prior.upperCount===target.upperCount) return false;
      different=true;
    }
  }
  return different;
}

export function requestsBothBounds(scope:string) {
  const target=cleanBoundText(scope);
  return together.test(target) && !alternatives.test(target) && !compareOnly.test(target);
}

// A postposed "only X does not count" is not evidence for Y. An
// affirmative request must name the other direction unambiguously, and
// its cited statement must actually give that result.
export function requestedBound(text:string) {
  const target=cleanBoundText(text);
  const directions=sides(target);
  return directions.size===1 && !alternatives.test(target) ? [...directions][0] : undefined;
}

const numericUpper=/\b(?:is|are|can be|has (?:a|an) value of) (?:at most|no (?:more|larger|greater) than|less than)\s+[\x24\d\\]|(?:为|是|至多|最多)?不超过\s*[\x24\d\\]|(?:至多|最多)(?:为|是)\s*[\x24\d\\]/iu;
const numericLower=/\b(?:is|are|can be|has (?:a|an) value of) (?:at least|no (?:less|smaller) than|greater than)\s+[\x24\d\\]|(?:为|是)?不低于\s*[\x24\d\\]|至少(?:为|是)\s*[\x24\d\\]/iu;
export function affirmsBound(side:Side, text:string) {
  const row=cleanBoundText(text);
  if (alternatives.test(row) || notResult.test(row) || unresolved.test(row)) return false;
  const directions=sides(row);
  if (directions.size>0) return directions.has(side) && (directions.size===1 || together.test(row));
  return (side==="upper"?numericUpper:numericLower).test(row);
}

export function oppositeBound(target:string,rows:string[]) {
  if (!/bounds?|limits?|[上下][界限]/iu.test(target)) return false;
  if (changedDirection(target,rows)) return true;
  const requested = sides(target);
  if (!requested.size || requested.size===2 && compareOnly.test(target)) return false;
  const text = rows.join(". ");
  // "or" and shorthand pairs may offer either direction. Do not
  // infer a contradiction from an unlabelled equation alone.
  if (alternatives.test(text)) return false;
  const given = sides(text);
  if (given.size===2 && !compareOnly.test(target)) {
    const sources=namedBounds(text);
    for (const [name,wanted] of namedBounds(target)) {
      const available=sources.get(name);
      if (available?.size===1 && [...wanted].some(side=>!available.has(side))) return true;
    }
  }
  if (given.size!==1) return false;
  // An independent statement can express a bound as an inequality.
  // A threshold inside the opposite result can just be an assumption.
  const rest=statedParts(text).flatMap(part=>part.split(/,\s+(?:and|while|whereas)\s+|，(?:且|而)/iu))
    .filter(part=>!sides(part).size);
  if (requested.has("upper") && !given.has("upper"))
    return !rest.some(p=>/\bat most\b|≤|\\leq?\b|至多|不超过/iu.test(p));
  if (requested.has("lower") && !given.has("lower"))
    return !rest.some(p=>/\bat least\b|≥|\\geq?\b|至少|不低于/iu.test(p));
  return false;
}

// A repeated fragment without a unique sentence can hide a bound
// direction. Require a longer quote when a directional claim would rely
// on one of several competing readings of the same phrase.
export function ambiguousBoundQuote(source:string, quote:string, statements:string[], shared:boolean) {
  if (!quote || !/bounds?|limits?|[上下][界限]/iu.test(source)) return false;
  const text=source.toLowerCase(), key=quote.toLowerCase();
  if (!shared && text.indexOf(key)===text.lastIndexOf(key)) return false;
  const matches=text.split(/[;；。!?！？]|\.(?=\s|$)/u).filter(s=>s.includes(key));
  return statements.some(s=>{
    if (!s || !sides(cleanBoundText(s)).size) return false;
    return matches.some(sentence=>oppositeBound(cleanBoundText(s),[cleanBoundText(sentence)]));
  });
}

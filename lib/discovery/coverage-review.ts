import {reviewableAbstract} from "./abstract-audit.ts";

const method = /\bweighted conformal prediction\b|加权共形预测/iu;
const shift = /\bcovariate shift\b|协变量偏移/iu;
const endpoint = /\bfinite[- ]sample coverage\b|有限样本覆盖率?/iu;
const guarantee = /\bguarantees?\b|保证/iu;

// This is a preference for review only. Require all three concepts in
// both the question and the single search. Questions about existence or
// failure should retrieve counterexamples and keep the original order.
function remainder(text: string) {
  if (![method,shift,endpoint].every(term => term.test(text))) return;
  return text.replace(method," ").replace(shift," ").replace(endpoint," ").replace(guarantee," ");
}
function asksForCoverage(scope: string, query: string) {
  if (scope.length>320 || query.length>160 || !guarantee.test(scope)) return false;
  const search = remainder(query);
  if (search===undefined || search.replace(/\b(?:under|for|in)\b|[\s,]/giu,"")) return false;
  const [ask,extra,...other]=scope.trim().split(/[。？?！!\n]/u).map(s=>s.trim()).filter(Boolean);
  if (!ask || other.length || extra && !/^(?:只|仅)(?:给出?|报告)经验覆盖率(?:或者?没有处理协变量偏移)?的?不算$/u.test(extra)) return false;
  if (!/(?:有哪些|有什么|是什么|请找|找出|给出|请列出)|^(?:what|which) /iu.test(ask)) return false;
  const rest = remainder(ask);
  return rest!==undefined &&
    !rest.replace(/有哪些|有什么|是什么|请找|找出|给出|请列出|论文|研究|在|下|的|有|\b(?:what|which|hold|does|provide|under|for|in|are|the)\b|[\s,，]/giu,"");
}

const incompatible = /\b(?:counterexamples?|invalid\w*|errat\w*|corrections?|retract\w*|withdraw\w*|impossib\w*|unattainable|disprov\w*|fail\w*|refut\w*|contradict\w*|supersed\w*|flaw\w*|incorrect\w*|wrong|misconception|untrue|unsupported|does not hold|not (?:achievable|true|valid)|no guarantee|open question|(?:is|was|are|were) false|(?<!type[- ](?:ii?|[12]) )error in|gap in (?:the|our) proof|proof (?:has|contains) a gap)\b/iu;
const attributed = /\b(?:earlier|previous\w*|prior|other work|others|they|their|et al|cit(?:ed|es?)|known results?|literature|according to|reported by|quoted?|quotes|recalled|textbook|review\w*|summari[sz]\w*|reproduc\w*|revisit\w*)\b|\(\d{4}[a-z]?\)|\[\d|[“”"]/iu;
const ownSeries = /^(?:we (?:derive|establish|prove) (?:several|two|three|four) results|(?:several|two|three|four) results are established)\b/iu;
const theory = /\b(?:guarantee\w*|theorems?|lemmas?|prove\w*|deriv\w*|proofs?|propositions?|bounds?|establish\w*|theor\w*|asymptotic\w*)\b/iu;

// Match the whole result, including any assumptions, rather than the
// prefix of a sentence about whether such a result is attainable.
const regime = "under covariate shift(?: with (?:overlap|(?:a |the )?(?:known|bounded|known bounded) (?:density )?ratio(?:s)?))?";
const finding = "finite[- ]sample (?:marginal )?coverage guarantees?";
const authored = "we (?:derive|establish|prove) (?:a |the )?"+finding+" for weighted conformal prediction";
const direct = new RegExp("^(?:"+authored+" "+regime+"|"+regime+", "+authored+")[.]?$","iu");
const order = "(?:(?:First|Second|Third|Finally), )?";
const errorTerm = "(?:, with an explicit error bound when the density ratio is estimated(?: via [a-z -]{1,50})?)?";
const numbered = new RegExp("^"+order+regime+", (?:a )?weighted conformal (?:prediction|procedure|method) "+
  "(?:provides|restores|achieves|yields) "+finding+errorTerm+" [(]Theorem [0-9]+[a-z]?[)][.]?$","iu");

function hasResult(body:string) {
  let series = false;
  for (const s of body.trim().split(/(?<=[.!?])\s+(?=[A-Z])/u)) {
    if (attributed.test(s)) return false;
    if (s.length<=300 && !/\b(?:not|never|false|without|only|but|no|unless|assum\w*)\b/iu.test(s) &&
        (direct.test(s) || series && numbered.test(s))) return true;
    if (ownSeries.test(s)) series=true;
  }
  return false;
}

type Topic={subject:string[];focus:string[];context?:string[]};
function followsPlan(topics:Topic[]) {
  if (!topics.length) return true;
  if (topics.length!==1) return false;
  const {subject,focus,context=[]}=topics[0];
  // The question fixes the method, target and regime independently. Require
  // explicit aliases for every group in the frozen rule, including context.
  const inScope=/^(?:(?:weighted )?conformal prediction|weighted conformal|covariate shift|(?:finite[- ]sample )?coverage(?: guarantees?| bounds?)?|(?:加权)?共形预测|协变量偏移|(?:有限样本)?覆盖率?(?:保证)?)$/iu;
  return [subject,focus,...(context.length?[context]:[])].every(group=>group.some(name=>inScope.test(name.trim())));
}

export function coverageReview(scope: string,query: string,topics:Topic[]=[]) {
  if (!asksForCoverage(scope,query) || !followsPlan(topics)) return;
  function assess({title,abstractText:body}:{title:string;abstractText:string}) {
    const text=title+" "+body;
    if (!reviewableAbstract(body) || /\b(?:survey|review|comment)\b|[?？]/iu.test(title)) return;
    if (incompatible.test(text)) return;
    const doubt = /\b(?:cannot|can not|can't)\b/iu;
    if (!doubt.test(text) && /\bconformal prediction\b/iu.test(title) && hasResult(body)) return "requested";

    // Retain possible guarantees, including a second result in a paper
    // whose main contribution concerns selection rather than coverage.
    if (theory.test(text) ||
        /\b(?:confidence|prediction) (?:sets?|intervals?|regions?)\b/iu.test(text)) return;
    if (!/\b(?:coverage|intervals?)\b/iu.test(text) &&
        /\b(?:selective inference|selection)\b/iu.test(title) &&
        !doubt.test(title) && body.split(/[.?!]\s+/u).some(s=>
          !doubt.test(s) && !/\b(?:no|not|may|might|if|whether|without)\b/iu.test(s) &&
          /\bcontrols? the (?:false discovery rate|type[- ]I error)\b/iu.test(s))) return "indirect";
    if (doubt.test(text)) return;
    if (!/\b(?:covariate shift|finite[- ]sample|confidence sets?)\b/iu.test(text) &&
        /\b(?:simulat\w*|protocol|empiric\w*|experiments?)\b/iu.test(body) &&
        /\bcoverage\b[^.;:!?]{0,32}\b0\.\d+\s*(?:to|[-–→])\s*0\.\d+/iu.test(body)) return "indirect";
  }
  return Object.assign(assess,{preserveFirstPair:true});
}

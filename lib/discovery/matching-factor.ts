import { cleanBoundText } from "./bound-direction.ts";

// An approximation theorem may exclude its endpoint. Apply the restriction
// to the quoted result itself, never to a separate definition or another
// citation. A question without a numerical restriction needs no inference.
type Op = "<" | "≤" | "=" | "≥" | ">";
type Limit = { op:Op; value:string };
const flip:Record<Op,Op>={"<":">","≤":"≥","=":"=","≥":"≤",">":"<"};

function normalize(text:string) {
  return cleanBoundText(text).toLowerCase()
    .replace(/\\alpha\b|\balpha\b/gu,"α")
    .replace(/[{}\x24]|\\(?:left|right|,|;|!|quad|[()])/gu,"")
    .replace(/\\gt\b/gu,">").replace(/\\lt\b/gu,"<")
    .replace(/>=|\\ge(?:q(?:slant)?)?|≥|greater than or equal to|(?:no|not) less than|at least|不(?:小于|低于)|大于(?:或)?等于|至少/gu,"≥")
    .replace(/<=|\\le(?:q(?:slant)?)?|≤|less than or equal to|(?:no|not) (?:greater|larger|more) than|at most|不(?:得)?(?:大于|超过|高于)|小于(?:或)?等于|至多|最高/gu,"≤")
    .replace(/(?:strictly )?(?:greater|larger|more) than|(?:严格)?大于|超过/gu,">")
    .replace(/(?:strictly )?(?:less|smaller) than|\bbelow\b|(?:严格)?小于|低于/gu,"<")
    .replace(/\bequal(?:s| to)?\b|等于/gu,"=")
    .replace(/(?:\b(?:approximation[- ])?(?:factor|ratio)\b|近似(?:比[率例]?|因子|倍数|率))\s*(?:α\s*)?/gu,"α")
    // A numerical modifier, e.g. "3-approximation", names the factor
    // even when the question doesn't introduce a variable. Keep an
    // existing comparison and never read the denominator as a factor.
    .replace(/(?<![a-z\d.])(\d+(?:\.\d+)?)(?:[- ]approximations?\b|[- ]?(?:倍 *)?近似)/gu,
      (phrase,value,start,all)=>{
        const left=all.slice(0,start).trimEnd();
        if (/[<>≤≥=α]$/u.test(left)) return phrase;
        return /[-−±+*/×÷^]$/u.test(left) ? "α=?" : "α="+value;
      })
    .replace(/α\s*(?:∈|\\in\b|(?:is )?in\b|在|属于)\s*([[(])\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*([\])])/gu,
      (_,open,a,b,close)=>a+(open==="["?"≤":"<")+"α"+(close==="]"?"≤":"<")+b)
    .replace(/α\s*(?:(?:is|of|为|是|可?取)\s*)?(?:(?:exactly|恰好为)\s*)?([=<>≤≥]?)\s*为?\s*(?=\d|[.]\d)/gu,(_,op)=>"α"+(op||"="))
    .replace(/\s*([<>≤≥=])\s*/gu,"$1");
}

// Only simple decimal endpoints have an unambiguous order here. In
// particular, 2+ε or 2/3 must never be read as the number 2.
function conditions(s:string):Limit[]|undefined {
  // Neither a union nor a set with exceptions is a single interval.
  // Leave unparsed exclusions and further qualifications unverified.
  if (!s.includes("α")) return [];
  if (/\b(?:except(?:ion[s]?|ing)?|excluding|unless)\b|例外|除外|不包含|排除|[≠≈]|!=|\\(?:ne[q]?|not|approx)\b/u.test(s) ||
      /α\s*(?:(?:lies|is)\s*)?(?:between|restricted to|limited to|∈|\\in\b|介于|仅限|限于)/u.test(s)) return;
  const out:Limit[]=[];
  const operands=s.match(/(?=α[<>≤≥=]|[<>≤≥=]α)/gu);
  if (!operands) return /α[^.;。!?\d]{0,26}\d/u.test(s) ? undefined : [];
  for(const m of s.matchAll(/α([<>≤≥=])(\d+(?:\.\d+)?|\.\d+)(?!\d|[.]\d|[a-zε]| *[-−±+*/×÷^\\])/gu))
    out.push({op:m[1] as Op,value:m[2]});
  for(const m of s.matchAll(/(?<![\d.]|[-−±+*/×÷^ε] *)(\d+(?:\.\d+)?|\.\d+)([<>≤≥=])α/gu))
    out.push({op:flip[m[2] as Op],value:m[1]});
  if (out.length!==operands.length || out.length>4) return;
  const exact=out.find(a=>a.op==="=");
  if (exact && !out.every(b=>implies(exact,b))) return;
  for (const lower of out.filter(x=>x.op===">" || x.op==="≥")) {
    for (const upper of out.filter(x=>x.op==="<" || x.op==="≤")) {
      const d=order(lower.value,upper.value);
      if (d>0 || d===0 && (lower.op===">" || upper.op==="<")) return;
    }
  }
  return out;
}

// Compare the written endpoints without rounding at an open boundary.
function order(left:string,right:string) {
  const [a,x=""]=left.replace(/^0+/u,"").split(".");
  const [b,y=""]=right.replace(/^0+/u,"").split(".");
  const frac=x.replace(/0+$/u,""),other=y.replace(/0+$/u,"");
  if (a.length!==b.length) return a.length-b.length;
  if (a!==b) return a<b?-1:1;
  return frac===other?0:frac<other?-1:1;
}

function implies(need:Limit,rule:Limit) {
  const d=order(need.value,rule.value);
  if (rule.op==="=") return need.op==="=" && d===0;
  if (rule.op===">" || rule.op==="≥") return [">","≥","="].includes(need.op) &&
    (d>0 || d===0 && (rule.op==="≥" || need.op===">"));
  return ["<","≤","="].includes(need.op) && (d<0 || d===0 && (rule.op==="≤" || need.op==="<"));
}

const fixed=/\b(?:constant|fixed)\b|常数|固定/iu;
const variable=/\b(?:non[- ]?constant|depend(?:ing|s|ent)? on [nk]\b|grow\w* with [nk])|随\s*[nk]\s*(?:增大|变化|增长)|非常数/iu;
const existential=/\b(?:some|exists?|a particular|a certain)\b|存在|某个|某一/iu;
const universal=/(?:\b(?:any|every|all|each)\b|任意|所有|每个)\s*(?:(?:constant|fixed|固定|常数)\s*)*(?:\d+(?:\.\d+)?[<>≤≥])?α/iu;

export function specifiesMatchingFactor(text:string) {
  return conditions(normalize(text))?.length!==0;
}

export function coversMatchingFactor(question:string,result:string) {
  const target=normalize(question);
  const limits=conditions(target);
  if (!limits) return false;
  if (!limits.length) return true;
  const evidence=normalize(result), supported=conditions(evidence);
  if (!supported?.length || existential.test(evidence) ||
      variable.test(target)!==variable.test(evidence) ||
      fixed.test(target)&&!fixed.test(evidence)) return false;
  const same=(a:Limit,b:Limit)=>a.op===b.op && order(a.value,b.value)===0;
  // For a strict subset, the source has to quantify over the whole
  // interval. A single unspecified constant cannot justify a new value.
  if (limits.every(a=>supported.some(b=>same(a,b))) &&
      supported.every(b=>limits.some(a=>same(a,b)))) return true;
  return universal.test(evidence) && !/\bor\b|或者?/u.test(target) &&
    supported.every(rule=>limits.some(need=>implies(need,rule)));
}

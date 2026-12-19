// A rate of convergence, an error exponent and a finite-length scaling
// exponent are different results. Do not infer a channel from a paper title.
type Passage = {quote:string;row:string;body?:boolean};
type Kind = "upper"|"lower"|"lt"|"gt"|"estimate"|"limit"|"exact";
type Value = {kind:Kind;amount:string};

const polar=/\bpolar[- ](?:cod(?:es?|ing)|kernels?)\b|极化码|极化编码/iu;
const channel=/\b(?:BECs?|erasure channels?)\b|擦除信道/iu;
const binary=/\b(?:BECs?|binary erasure channels?)\b|二元擦除信道/iu;
const larger=/\b(?:non[- ]?binary|q[- ]?ary|large[- ]alphabet)\b|非二元|多元擦除|[qQ]元擦除/iu;
const general=/\b(?:any|all|every) (?:memoryless )?erasure channels?\b|所有擦除信道|任意擦除信道/iu;
const other=/\b(?:symmetric channel|BSC|AWGN|Gaussian channels?|LDPC|random (?:linear )?codes?|Reed[- ]Solomon codes?|Reed[- ]Muller|convolutional codes?|energy.harvesting channel|different (?:code|channel|construction)|separate experiment)\b|对称信道|高斯信道|另一种(?:编码|信道)|卷积码/iu;
const scaling=/\bscaling[- ]exponents?\b|(?:标度|缩放|尺度)指数/iu;
const notResult=/\b(?:not|no|neither|cannot|conjectur\w*|might|would|hypothes\w*|open question|(?:aim|plan|hope|propose|seek) to (?:show|prove|derive|establish)|(?:recall|restate|review|survey|cite|ask whether)|future|earlier|previous\w*|prior (?:work|study)|existing (?:scaling|result)|known result|is false|is invalid|it is known|disproved|incorrect|counterexample|fail\w* to)\b|无法证明|前人|猜想|假设|拟议|预计|有望|未(?:能|证明)|没有|此前|旧文|已有研究|文献曾|尚待|并非/iu;
const corrected=/\b(?:retract\w*|withdraw\w*|withdrawn|proof (?:is incorrect|contains a gap)|(?:this|stated) (?:upper |lower )?bound (?:is (?:false|invalid)|does not hold)|(?:mistake|error) in (?:the|this|our) proof|no longer (?:claim|holds)|(?:result|conclusion) must be discarded)\b|撤回|证明有误|该界不成立/iu;
const original=/\b(?:we|our|herein|this (?:work|paper)|is (?:proved|established|derived)|can be (?:easily )?estimated|new (?:bound|estimate))\b|我们|本文|本研究|给出|推导|得到|测算表明/iu;
const proof=/\b(?:rigorous\w*|prov(?:e[dsn]?|ing)|proof|theorem|establish\w*|derive[ds]?)\b|证明|严格|定理|推导/iu;
const approximate=/\b(?:approx\w*|estimat\w*|empirical\w*|numerical\w*|heuristic\w*|simulation\w*|Monte[- ]Carlo)\b|[≈~]|约为|估计|估算|近似|模拟|数值/iu;
const above=/\b(?:upper bound\w*|at most|no greater than|less than|below)\b|[<≤]|上界|小于|不超过/iu;
const below=/\b(?:lower bound\w*|at least|greater than|above)\b|[>≥]|下界|大于|(?<!不)超过|不低于/iu;
const normalize=(s:string)=>s.normalize("NFKC").replace(/&lt;/giu,"<").replace(/&gt;/giu,">")
  .replace(/\$|\\[,!; ]/gu,"").replace(/\\mu\b/gu,"μ").replace(/\\(?:simeq|approx|sim)(?![a-z])/gu,"≈")
  .replace(/\\(?:to|rightarrow)\b/gu,"→").replace(/\\leq?(?![a-z])|<=/gu,"≤").replace(/\\geq?(?![a-z])|>=/gu,"≥")
  .replace(/\s+/gu," ").trim();

// Inspect the same boundary in the full source as in the quoted text.
// The last digit of an excerpt may be only the first term of a bound.
const continuedValue=/^\s*(?:[×·*/%‰^+±−]|-\s*[\d(\p{L}]|\\(?:times|cdot|pm|div|%)|[⁺⁻⁰¹²³⁴⁵⁶⁷⁸⁹]|(?:plus|minus|times|(?:multiplied|divided) by|with (?:an? )?correction)\b|加上|减去|乘以|除以|正负)/iu;
function value(s:string):Value|undefined {
  const prefix=/(upper|lower) bound (?:of |is )?(\d+(?:\.\d+)?) (?:on|for) (?:the )?scaling[- ]exponent/iu.exec(s);
  if(prefix)return {kind:prefix[1].toLowerCase()==="upper"?"upper":"lower",amount:prefix[2]};
  for(const match of s.matchAll(/scaling[- ]exponents?|(?:标度|尺度|缩放)指数|μ(?:\([^)]{0,22}\))?(?:[_^]\{(?:\\text\{[^}]*\}|[^{}]){0,25}\}){0,2}/giu)){
    let tail=s.slice(match.index!+match[0].length).trimStart();
    // At most the subject of the result may intervene, never the size of
    // the kernel, a block length or an error probability.
    const subject=/^(?:of|for|on|over) [^,.;:，。；\d]{1,90}?(?= (?:is|was|to be|satisfies|equals|approaches|tends|can be)\b)/iu.exec(tail);
    if(subject&&(polar.test(subject[0])||channel.test(subject[0])))tail=tail.slice(subject[0].length).trimStart();
    const m=/^(?:(?:that |is |was |to be |of (?=at (?:most|least))|can be (?:easily )?estimated as |的|为|是|(?:数值)?(?:估计|估算))\s*){0,2}(?:to )?(?:the )?([=≈~<≤>≥→]|upper bound|lower bound|equals|of|at most|at least|less than|greater than|below|above|approaches|tends to|approximately|约为|上界|下界|等于|小于|不超过|大于|超过|不低于|趋近?于?)?\s*(?:(?:the )?optimal value of |为|是)?\s*(\d+(?:\.\d+)?)(?![\d.]?\d|e[-+]?\d)/iu.exec(tail);
    if(!m) continue;
    // A coefficient, numerator or partial sum is not a bound on its own.
    // Keep the explicit estimate in e.g. 1/0.28(1) ≈ 3.57.
    const rest=tail.slice(m[0].length);
    const numeric=/^\/[\d.]+(?:\(\d+\))?\s*≈\s*(\d+(?:\.\d+)?)/u.exec(rest);
    if(continuedValue.test(rest.slice(numeric?.[0].length||0)))return;
    const relation=(m[1]||"").toLowerCase();
    if(/^(?:→|approaches|tends to|趋)/u.test(relation))return {kind:"limit",amount:m[2]};
    if(/^(?:<|less than|below|小于)$/u.test(relation))return {kind:"lt",amount:m[2]};
    if(/^(?:>|greater than|above|大于|超过)$/u.test(relation))return {kind:"gt",amount:m[2]};
    if(above.test(relation))return {kind:"upper",amount:m[2]};
    if(below.test(relation))return {kind:"lower",amount:m[2]};
    if(approximate.test(s)){
      return {kind:"estimate",amount:numeric?.[1]||m[2]};
    }
    return {kind:"exact",amount:m[2]};
  }
}

// Do not transfer a conditional result to a different class of kernels.
// Conditions may precede the quoted value, so check the source sentence too.
function retainsConditions(request:string,quote:string,row:string,claim:boolean) {
  const clause=/(?:\b(?:under (?:the |an? )?(?:\w+ )?(?:assumption|condition)|conditional on|only if|if|assuming|whenever|provided|solely for|restricted to|limited to|for [^.,;]{1,48} only)\b|仅当|限于|只适用|在[^，。；]{1,30}(?:前提|假设)下|若|除非)(?:[^.,;，。；]|(?<=\d)[.,](?=\d))*/giu;
  for(const [condition] of row.matchAll(clause)){
    const words=condition.trim().toLowerCase();
    const present=(s:string)=>[...s.matchAll(clause)].some(([part])=>part.trim().toLowerCase()===words);
    if(!present(quote))return false;
    if((claim||proof.test(request))&&!present(request))return false;
  }
  return true;
}

function matches(request:string, result:string, fact:Value, claim:boolean){
  const expected=value(request);
  if(claim&&!expected&&/\d/u.test(request))return false;
  if(expected&&(fact.amount!==expected.amount||fact.kind!==expected.kind))return false;
  if(proof.test(request)&&(!proof.test(result)||fact.kind==="estimate"||approximate.test(result)))return false;
  const alternative=!claim&&fact.kind==="estimate"&&/(?:\bor\b.{0,20}\bestimat|或.{0,8}估[计算])/iu.test(request);
  if(!alternative&&above.test(request)&&!below.test(request)&&!["lt","upper"].includes(fact.kind))return false;
  if(!alternative&&below.test(request)&&!above.test(request)&&!["gt","lower"].includes(fact.kind))return false;
  if(fact.kind==="estimate" && !approximate.test(request) &&
    (claim || /\bbounds?\b|界/iu.test(request)))return false;
  return true;
}

function inOrder(window:string, excerpts:string[]){
  let cursor=0;
  for(const text of excerpts){
    const start=window.indexOf(text,cursor);
    if(start<0||cursor&&window.slice(cursor,start).trim())return false;
    cursor=start+text.length;
  }
  return true;
}

function compatibleChannel(request:string,s:string){
  return channel.test(s)&&(!binary.test(request)||larger.test(request)||binary.test(s)&&!larger.test(s))&&
    (!larger.test(request)||larger.test(s))&&(!general.test(request)||general.test(s));
}

// Some finite-length results give the power of the rate gap as a function
// of block length instead of naming μ. Accept that form for a general
// request only. It cannot certify a claimed value, direction or equality.
function citedRateLaw(request:string, passages:Passage[], windows:string[]) {
  if(above.test(request)||below.test(request)||value(request)||!passages.length)return false;
  const lengths=/\b(?:block[- ]?length|code length)\b|码长/iu;
  const rate=/\b(?:gap (?:to|from) capacity|capacity gap|achievable rate|coding rate|fraction of (?:effective |good )?channels)\b|容量差|码率|有效信道比例/iu;
  const kind=/\b(?:our (?:main |primary )?result|we (?:establish|show|prove|derive))\b|我们(?:证明|给出|推导)|主要结果/iu;
  const finite=/finite[- ]length scaling|有限(?:长|码长|长度)(?:标度|缩放)/iu;
  for(const source of windows){
    // The supporting argument, including its assumptions, must be quoted
    // continuously in one window. Never fill gaps from the uncited text.
    const spans=passages.filter(p=>!p.body).map(p=>({p,start:source.indexOf(p.quote)}))
      .filter(x=>x.start>=0&&x.start===source.lastIndexOf(x.p.quote)).sort((a,b)=>a.start-b.start);
    let start=0,end=-1;
    for(const {p,start:at} of spans){
      if(end<0||source.slice(end,at).trim())start=at;
      end=Math.max(end,at+p.quote.length);
      const cited=normalize(source.slice(start,end));
      if(!polar.test(cited)||!compatibleChannel(request,cited)||
         !finite.test(cited)||other.test(cited)||notResult.test(cited)||notResult.test(normalize(p.row)))continue;
      const line=normalize(p.quote);
      if(!kind.test(line)||!lengths.test(line)||!rate.test(line)||
          !/(?:at least|at most|bounded by|scales as|[≤≥]|至少|至多)\s*[^,.;。]{0,36}\b[OΩ]\(\s*[nN]\s*\^\s*\{?-\s*\d+(?:\/\d+)?(?:[+−-][a-zα-ω])?\}?\s*\)/u.test(line))continue;
      if(/\b(?:time|complexity|runtime|memory|storage|iterations?|decoding error|error probability)\b|复杂度|运行时间|错误概率/iu.test(line))continue;
      if(!/\b(?:any|each|every|for all|for sufficiently large)\b|任意|所有/iu.test(line))continue;
      if(proof.test(request)&&!proof.test(line))continue;
      return true;
    }
  }
  return false;
}

export function missingScalingResult(target:string,passages:Passage[],windows:string[],claim=false,requiredQuote?:string) {
  if (!scaling.test(target)||!polar.test(target)||!channel.test(target))return false;
  const request=normalize(target);
  if(!claim&&!/bounds?|estimat\w*|prov\w+|proof|[≤≥<>]|(?:give|determine|compute|what is|how large is) (?:the )?scaling|界|估计|估算|证明|(?:标度|缩放|尺度)指数(?:值|为|是|有多)/iu.test(request))return false;
  if(corrected.test(windows.join(" ")))return true;
  if(!claim&&citedRateLaw(request,passages,windows))return false;
  const rows=passages.map(p=>({...p,s:normalize(p.quote),text:normalize(p.row)}))
    .filter(p=>!notResult.test(p.text)&&!other.test(p.text));
  const fits=(s:string)=>compatibleChannel(request,s);
  const contains=(items:Passage[])=>!requiredQuote || items.some(p=>p.quote===requiredQuote);
  for(const result of rows){
    const {s,text}=result;
    const fact=value(s);
    if(!retainsConditions(request,s,text,claim))continue;
    const offset=text.toLowerCase().indexOf(s.toLowerCase());
    if(offset<0)continue;
    const tail=text.slice(offset+s.length);
    if(/[\d)]$/u.test(s)&&continuedValue.test(tail))continue;
    if(/^\s*(?:[,;，；]\s*)?(?:(?:only|when|as a heuristic|but)\b|但|仅当|若|除非)/iu.test(tail))continue;
    if(!fact||!scaling.test(s)||!original.test(text)||!matches(request,s,fact,claim))continue;
    if(contains([result])&&polar.test(s)&&fits(s))return false;
    if(result.body)continue;
    for(const anchor of rows){
      if(anchor.body||anchor===result||!fits(anchor.s))continue;
      // A separate sentence must bind the exponent to this very construction.
      if(contains([anchor,result])&&polar.test(anchor.s)&&/\b(?:construct|introduce|design)\w*\b|构造/iu.test(anchor.s)&&
         /^(?:For (?:these codes|this (?:construction|family))|This construction|对于该构造|该构造)/iu.test(s)&&
         windows.some(w=>inOrder(w,[anchor.row,result.row])))return false;
      // A binary linear code is not necessarily polar. Require its own
      // polarization step for the same channel and kernel in a single window.
      if(contains([anchor,result])&&binary.test(s)&&binary.test(anchor.s)&&
         /\bbinary linear codes?\b/iu.test(s)&&/\b(?:single )?polarization step\b/iu.test(anchor.s)&&
         /\bkernel\b/iu.test(anchor.s)&& windows.some(w=>{
           const a=w.indexOf(result.row),b=w.indexOf(anchor.row);
           if(a<0||b<=a||b-a>700)return false;
           const between=w.slice(a+result.row.length,b);
           return !other.test(between)&&!/\b(?:another|unrelated|instead|whereas|different|contrast)\b/iu.test(between)&&
             (!between.trim()||/\bsuch kernels\b/iu.test(between)&&scaling.test(between));
         }))return false;
      // Analytical estimates via a second model require the explicit link
      // as well as the original system and the numerical conclusion.
      if(!polar.test(anchor.s)||!/\bpercolation\b/iu.test(anchor.s)||!/\bpercolation\b/iu.test(s))continue;
      for(const link of rows)if(link!==result&&link!==anchor&&!link.body&&contains([anchor,link,result])&&
        scaling.test(link.s)&&/\bpercolation\b/iu.test(link.s)&&/\b(?:inverse|equivalent|reciprocal)\b/iu.test(link.s)&&
        windows.some(w=>inOrder(w,[anchor.row,link.row,result.row])))return false;
    }
  }
  return true;
}

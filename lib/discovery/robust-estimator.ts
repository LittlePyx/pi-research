// A reliable posterior estimate does not automatically have a constant
// independent of diffusion. Keep the result tied to its equation and method.
type Passage = {row:string; quote:string; body?:boolean};
const text = (s:string) => s.normalize("NFKC").replace(/[‐‑–—]/gu,"-").replace(/\s+/gu," ").trim();
const posterior = /\ba[- ]posteriori[- ]error\b|后验误差/iu;
const transport = /\bconvection[- ]diffusion\b|对流[- ]?扩散/iu;
const discretization = /\b(?:finite[- ]elements?|discontinuous Galerkin)\b|有限元|间断伽辽金/iu;
const robustness = /\brobust(?:ness)?\b|鲁棒|稳健/iu;
const regime = /\b(?:small|low|vanishing)[- ]diffusion\b|\bhigh[- ]p[eé]clet\b|[低小]扩散|高佩克莱/iu;

export function estimateCriterion(scope:string) {
  return posterior.test(text(scope));
}

export function requestsUniformEstimate(scope:string, query=false) {
  const topic=text(scope);
  return posterior.test(topic) && transport.test(topic) && discretization.test(topic) && robustness.test(topic) && (query || regime.test(topic));
}

// In the absence of transport, explicit p-robustness of an elliptic
// solver/estimator concerns polynomial degree. Keep mixed objectives
// untouched, including papers that discuss a second form of robustness.
export function degreeOnlyEstimate(title:string, abstract:string) {
  const name=text(title).replaceAll("$p$","p"),body=text(abstract).replaceAll("$p$","p");
  const degree=/\b(?:p|polynomial[- ]degree)[- ]robust(?:ness|ly)?\b/giu;
  const all=name+" "+body;
  if(regime.test(all) || !discretization.test(all) || !/\ba[- ]posteriori\b/iu.test(body) || !/\bestimators?\b/iu.test(body) ||
      !body.match(degree) || robustness.test(all.replace(degree,"")) ||
      /\b(?:convection|convective|advection|advective|transport|flow|viscosity|p[eé]clet|diffusivity|singular\w*|perturb\w*|independent\w*|vanishing|uniform\w*)\b|对流|输运|扩散/iu.test(all)) return false;
  const unbounded=/\bunbounded domains?\b/iu;
  if(unbounded.test(name) && unbounded.test(body) && /\b(?:reaction[- ]diffusion|Helmholtz)\b/iu.test(body))return true;
  return /\bmultigrid\b/iu.test(name) && !!name.match(degree) &&
    /\bmultigrid\b/iu.test(body) && /\belliptic\b/iu.test(body);
}

// Only for a request about robustness of a convection-diffusion
// estimator. Both title and abstract must identify a different object.
// A paper also discussing the requested regime keeps its existing slot.
export function anotherEstimateTarget(title:string,abstract:string) {
  const name=text(title),body=text(abstract);
  if (degreeOnlyEstimate(name,body)) return true;
  if (!transport.test(name) || !/\b(?:convection[- ]diffusion|diffusion[- ]convection)\b/iu.test(body)) return false;
  const full=name+" "+body;
  if (regime.test(full) || robustness.test(full) ||
      /\b(?:uniform\w*(?![\w-]| refinements?\b)|independent\w*|viscosity|[Pp][eé]clet|reconstruct\w*|solution (?:errors?|estimates?|bounds?)|errors? (?:in|of|for) (?:the )?(?:scalar |approximate |numerical |weak )?solution|singular\w* perturb\w*|advection)\b|鲁棒|后验|重构/iu.test(full)) return false;
  const maximum=/\bdiscrete maximum principles?\b/iu;
  if (maximum.test(name) && maximum.test(body) &&
      !/\b(?:posteriori|estimat\w*|error|residuals?|indicators?|reliab\w*)\b/iu.test(full)) return true;
  const spectral=/\beigenvalue problems?\b/iu;
  return spectral.test(name) && spectral.test(body) &&
    !/\b(?:errors?|estimates?|bounds?) (?:also )?(?:holds? )?(?:in|of|for) (?:the )?(?:scalar |approximate |numerical |weak )?solution\b/iu.test(full) &&
    /\b(?:we (?:derive|establish|prove|obtain|give)) (?:a posteriori )?error (?:estimates|bounds) for (?:the )?eigenvalues and eigenfunctions\b/iu.test(body);
}

const author=/\b(?:we (?:also |then |further )?(?:derive|establish|obtain|prove|give|develop|present|show)|our (?:analysis|proof) (?:gives|establishes|demonstrates|proves|shows)|this (?:article|work|paper) (?:presents|proves|establishes|derives|develops))\b|(?:本文|我们|本研究)(?:进而|进一步|还)?(?:建立|给出|构造|证明|得到|推导)/iu;
const uncertain=/\b(?:previous|prior|cited|known|earlier|other authors|another paper|separate|different|further studies|based only on|instead|conjectur\w*|propos\w*|preliminary|potential\w*|partly|almost|possibly|may|might|would|could|should|hope|aim|plan|intend|attempt|assum\w*|future|simulate\w*|simulations?|experiments?|numerical evidence|empirical|appear\w*|unproven|fail\w*|only|not|no|cannot|without|unreliable|question|conditional|if|unless)\b|曾经|先前|前人|文献中|已有|希望|猜测|可能|将要|尚未|无法|数值试验|不可靠|并非|未能|假设/iu;
const conflict=/\b(?:our (?:reliability |efficiency )?(?:argument|proof) is (?:invalid|incorrect)|(?:proof|claim|work|result) (?:has been|was|is) (?:retracted|withdrawn|refuted)|(?:estimates?|estimators?|reliability|bounds?) (?:are|is|remain|remains) (?:not|no longer) (?:uniform|robust|reliable)|(?:estimates?|estimators?|constants?|bounds?) (?:depend|depends|deteriorate|deteriorates) (?:on|as) (?:the )?(?:reciprocal of (?:the )?)?(?:diffusion|viscosity|p[eé]clet)|does not hold (?:for|when|in) (?:the )?(?:small |large |high |low )?(?:diffusion|viscosity|p[eé]clet))\b|已撤回|证明有误|不具备鲁棒性|常数依赖于扩散/iu;
const correction=/\b(?:our (?:error |reliability |efficiency )?(?:argument|proof|bound|result) (?:is (?:incorrect|flawed|false|invalid)|has (?:an? )?(?:gap|error))|(?:claim|bound|estimate) (?:fails|does not hold)|counterexample (?:disproves|to) (?:our|this|the stated) (?:claim|bound|result)|constants? (?:actually |still )?depends? on (?:the )?(?:diffusion|viscosity|p[eé]clet))\b|不(?:具有)?鲁棒|结论不成立|论证有误|证明存在漏洞/iu;
const disproved=/\b(?:(?:estimates?|bounds?|constants?) (?:blow[s]? up|(?:is|are) (?:non[- ]?uniform|false|invalid|not valid|incorrect)|(?:still )?(?:depend[s]? on|(?:are|is) inversely proportional to) (?:the )?(?:reciprocal of (?:the )?)?(?:diffusion|viscosity|p[eé]clet))|robustness fails|we (?:retract|withdraw) (?:this|our|the) (?:result|claim|statement)|invalid,? as is ours)\b|常数[^不无，,。]{0,6}依赖(?:于)?扩散|(?:估计|后验误差界).{0,15}不成立|证明是错的/iu;
const historical=/^(?:(?:in )?(?:previous|prior|earlier|past) |other authors |the (?:earlier|previous) |the constants in the earlier |已有文献|早期研究|前人)/iu;
function withdrawn(document:string) {
  return text(document).split(/(?<=[.!?])\s+|(?<=[。！？])/u).some(sentence=>
    (conflict.test(sentence) || correction.test(sentence) || disproved.test(sentence)) &&
    !(historical.test(sentence) && !/\b(?:we|ours?|this|now|also|and|but)\b|我们|本文|本研究|同样|也|但是?/iu.test(sentence)));
}
// A setup can specify the equation and discretization. A comparison or a
// switch to a second model breaks that link, even if it was not quoted.
const another=/\b(?:finite (?:differences?|volumes?)|spectral discretization|non[- ]?Galerkin|reaction[- ]diffusion|heat|wave|Poisson|Stokes|Oseen|inclusion|(?:(?:toy|comparison|alternative|second|other|different|another) (?:model|scheme|equation|problem|approach|method))|(?:switch|turn) to|change the discretization|large[- ]diffusion|low[- ]p[eé]clet)\b|热方程|泊松|有限差分|差分(?:法|格式)|有限体积|另(?:一个?|外)|换一|大扩散/iu;
const commentary=/\b(?:review|definition|survey|compare|comparison|mention|discuss|tests? of|examples? of|contrast|illustrate (?!the setting)|suggest\w*|computational studies|include an example|unrelated|unclear|whether|objective|require that|conjecture)\b|举例|定义|对比|讨论|比较|综述/iu;
const method = (s:string) => posterior.test(s) && transport.test(s) && discretization.test(s) && author.test(s) && !another.test(s) && !commentary.test(s);
const bound=/\ba[- ]posteriori[- ]error (?:estimat(?:ors?|es?)|bounds?)\b|后验误差(?:估计(?:子|量)?|界)/iu;
const reliable=/\breliable\b|\ba[- ]posteriori[- ]error bounds?\b|可靠|后验误差界/iu;
const parameter=String.raw`(?:the )?(?:vanishing (?:viscosity|diffusion)(?: limit)?|diffusion (?:coefficient|parameter)|viscosity|p[eé]clet number)`;
const property=String.raw`(?:uniform(?:ly bounded)? (?:in|as|with respect to)|independent of|(?:do|does) not depend on) ${parameter}\b`;
const independent=new RegExp(String.raw`\bconstants? (?:(?:that|which) )?(?:(?:are|is) )?${property}`,"iu");
const uniformBound=new RegExp(String.raw`\bbounds? (?:that |which )?(?:are |is )?${property}`,"iu");
const zhUniform=/(?:常数|常量|上下界)(?:与(?:扩散系数|扩散参数|黏度|粘度|佩克莱数)无关|不依赖于?(?:扩散系数|扩散参数|黏度|粘度|佩克莱数))/u;
const viaEstimator=/^(?:the|this|our) estimator (?:provides|gives|yields) (?:global )?(?:upper and lower|lower and upper) bounds (?:of|on|for) the error\b|^该估计(?:子|量)(?:给出|提供)(?:误差)?上下界/iu;
function doubtful(s:string) {
  // A negative statement about dependence can be a positive result.
  return another.test(s) || commentary.test(s) || uncertain.test(s.replace(/\bwithout post[- ]?processing\b/giu,"").replace(/\b(constants? (?:(?:that|which) )?(?:do|does)) not depend on\b/giu,"$1 depend on")) ||
    /\b(?:survey|hypothetical|impossible|unable to|examples? of|numerical examples?|discuss|literature|exceedingly|speculat\w*|large (?:diffusion|viscosity)|low p[eé]clet|sufficiently large)\b|综述|推测|未证明|只有|可能|大扩散|低佩克莱/iu.test(s);
}

function result(s:string) {
  if (/\b(?:heat|wave|Poisson|Stokes|Oseen|other|elsewhere|although|whereas|but|a priori|unrelated)\b|其他方程|另一个|先验误差|但是?|其他|不过/iu.test(s)) return false;
  if (viaEstimator.test(s)) return uniformBound.test(s) || zhUniform.test(s);
  const noun=bound.exec(s);
  if (!author.test(s) || !reliable.test(s) || !noun) return false;
  const suffix=s.slice(noun.index+noun[0].length).replace(/[。.]$/u,"");
  // The dependence has to concern the error estimate itself. Do not
  // attach a bound for a solver, another error or an auxiliary variable.
  if (/[;:；。]|\b(?:as well as|along with|(?:and|or) (?:give|prove|provide|report|show|derive|develop|present|obtain|establish)|solver|methods?|iterations?|mesh|cost|runtime|stability|conditioning|coefficients|eigenvalue|convergence bounds?)\b|另(?:一|外)|迭代|耗时|稳定性常数/iu.test(suffix)) return false;
  if (/\b(?:and a(?:n)?|plus|stopping|quadrature|residual indicator|finite volumes?|toy problem|transport equation|when|otherwise)\b/iu.test(suffix)) return false;
  // A uniform constant of e.g. the time integrator is insufficient. Demand
  // direct grammatical attachment to this estimate or to the bounds.
  if (/\b(?:quadrature|also|plus|additional|and (?!the reconstruction|lower |upper ))\b/iu.test(suffix)) return false;
  if (uniformBound.test(s.slice(noun.index)) && /^a[- ]posteriori[- ]error bounds? /iu.test(s.slice(noun.index))) {
    return uniformBound.exec(s.slice(noun.index))?.index === noun[0].search(/\bbounds?\b/iu);
  }
  const attached=independent.exec(suffix);
  if (attached) return /(?:^|,\s*| (?:with|whose|where|in which) (?:the |a )?)$/iu.test(suffix.slice(0,attached.index));
  const chinese=zhUniform.exec(suffix);
  return !!chinese && /(?:^|[，,](?:其中|且)?|中的|的误差)$/u.test(suffix.slice(0,chinese.index));
}

const restrictions:[RegExp,RegExp][]=[
  [/\btwo[- ]sided\b|\bupper and lower\b|双侧|上下界/iu,/\btwo[- ]sided\b|\b(?:upper and lower|lower and upper)\b|双侧|上下界/iu],
  [/\blocal efficiency\b|局部效率/iu,/\blocal(?:ly)? efficien(?:t|cy)\b|局部效率|局部有效/iu],
  [/\benergy norm\b|能量范数/iu,/\benergy norm\b|能量范数/iu],
  [/\bcontinuous finite elements?\b|(?<!不)连续有限元/iu,/\bcontinuous finite elements?\b|(?<!不)连续有限元/iu],
  [/\boriginal (?:discrete )?solution\b|\bwithout post[- ]?processing\b|原始离散解|不(?:用|经(?:过)?|做)后处理/iu,/\boriginal (?:discrete )?solution\b|\bwithout post[- ]?processing\b|原始离散解|不(?:用|经(?:过)?|做)后处理/iu]
];

export function supportsUniformEstimate(document:string, citations: Passage[], scope="") {
  const main=citations[0];
  if (!main || withdrawn(document)) return false;
  const quote=text(main.quote), sentence=text(main.row);
  if (doubtful(sentence) || conflict.test(sentence) || !result(quote) || !result(sentence)) return false;
  const sources=citations.filter(c=>!doubtful(text(c.row)) && !conflict.test(text(c.row)) && (c===main || (!main.body && !c.body)));
  if (restrictions.some(([needed,support])=>needed.test(text(scope))&&!support.test(quote))) return false;
  if (method(quote)) return true;
  // No borrowing an unrelated method from a different record, from an
  // uncited title, or from an arbitrary page elsewhere in the document.
  if (main.body) return false;
  const article=text(document), end=article.indexOf(quote);
  if (end<0 || article.lastIndexOf(quote)!==end) return false;
  return sources.slice(1).some(c=>{
    const intro=text(c.quote);
    const at=article.indexOf(intro);
    if (at<0 || at+intro.length>end || !method(intro) || !method(text(c.row))) return false;
    const intervening=article.slice(at+intro.length,end);
    return intervening.length<=520 && !another.test(intervening) && !commentary.test(intervening) &&
      !/\b(?:instead|a separate|next we study|we (?:also|then|next|now) (?:study|consider|focus|examine|investigate))\b|另(?:一|外)|现在考虑/iu.test(intervening);
  });
}

export function statedEstimator(abstract:string,rows:string[]) {
  const context=rows.filter(s=>method(text(s))).map(row=>({row,quote:row}));
  if(!context.length)return;
  return rows.find(row=>row.length<=260 && supportsUniformEstimate(abstract,[{row,quote:row},...context]));
}

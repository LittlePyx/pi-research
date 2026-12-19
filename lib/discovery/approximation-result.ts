// Evaluate each claimed guarantee in its own cited sentence. Method and
// result citations may differ, but assumptions, test runs and lower bounds
// cannot establish an approximation guarantee.
const otherTask=/\b(?:(?:least[- ]squares|solving linear|linear (?:systems?|equations?)|trace estimat\w*|eigenvalue estimation)|numerical (?:results?|experiments?)|empirical(?:ly)?|observed|experiments? (?:show|suggest)|numerically|compare (?:against|with) a baseline)\b|线性方程|最小二乘|数值(?:结果|实验)/iu;
const uncertain=/\b(?:lacks?|without|neither|no|not|cannot|never|fail(?:s|ed)?|assum\w+|whether|requires?|would|lower bound|impossib\w+|counterexample|refut\w*|false|invalid|vacuous|unbounded|out of reach|(?:proof|argument) .{0,45}(?:error|gap))\b|缺少|没有|未能|不成立|下界|假设|尚未|无法|反例|不可能/iu;
const proved=/\b(?:prov(?:e[sd]?|ing)|establish(?:es|ed)?|deriv(?:e[sd]?|ing)|guarantees|guaranteed|obtain(?:s|ed)?|show(?:s|n)?|yield(?:s|ed)?|(?:we|theorem \d+) (?:give|gives|provide|provides)|theorem \d+)\b|证明|给出/iu;
const rateResult=/\bconverg(?:es? (?:linearly|quadratically|geometrically|exponentially|at (?:the )?rate)|ence (?:bound|rate|guarantee)s?)\b|收敛(?:界|率|保证)/iu;
const relativeResult=/\b(?:relative[- ](?:approximation )?error (?:upper )?(?:bound|guarantee)s?|(?:upper )?bound(?:s)? on (?:the )?relative[- ]error)\b|相对误差(?:上界|界|保证)/iu;

// Do not transfer an expectation, norm or rate to a stronger request.
const qualifications:[RegExp,RegExp?][]=[
  [/高概率|high[- ]probability/iu,/\b(?:with high probability|high[- ]probability|with probability at least)\b|高概率/iu],
  [/几乎必然|almost surely/iu,/\balmost surely\b|几乎必然/iu],
  [/确定性|deterministic/iu,/\bdeterministic\w*\b|确定性/iu],
  [/一致收敛|\buniform\b/iu,/\buniform(?:ly)?\b|一致收敛/iu],
  [/最坏(?:情形|情况)|worst[- ]case/iu],
  [/谱范数|spectral norm/iu,/\bspectral norm\b|谱范数/iu],
  [/Frobenius|弗罗贝尼乌斯/iu],
  [/超线性|superlinear/iu,/\bsuperlinear(?:ly)?\b|超线性/iu],
  [/(?<!超)线性收敛|\blinear convergence/iu,/\blinear(?:ly)?\b|(?<!超)线性收敛/iu],
  [/二次收敛|quadratic convergence/iu,/\bquadratic(?:ally)?\b|二次收敛/iu],
  [/三次收敛|cubic convergence/iu,/\bcubic(?:ally)?\b|三次收敛/iu],
  [/指数收敛|exponential convergence/iu,/\bexponential(?:ly)?\b|指数收敛/iu],
];

function sameGuarantee(scope:string,sentence:string) {
  return qualifications.every(([request,result])=>!request.test(scope) || (result||request).test(sentence));
}

// Some authors state the actual multiplicative inequality in words,
// without using a "we prove" clause. Require the reference optimum.
function statedRatio(s:string) {
  if (/\b(?:if|experiment\w*|plot|baseline|previous|prior|earlier|authors of|plus)\b|\[\d|\+/iu.test(s))return false;
  return /\b(?:relative(?: approximation)?|approximation) error (?:is )?(?:bounded (?:above )?by|at most) (?:twice|(?:\d+(?:\.\d+)?|a constant) times) (?:the )?(?:optimum|(?:best|optimal)(?: rank[- ]k)?(?: approximation)? error)\b/iu.test(s);
}

function relativeBound(s:string) {
  if (/\badditive\b|加性|附加项/iu.test(s))return false;
  // Ignore LaTeX layout commands between the two sides of an inequality.
  const line=s.replace(/\\(?:displaystyle|left|right|[()[\]])|\$/gu,"").replace(/\s+/gu," ");
  const comparison=/(?:\\leq?(?![a-z])|≤)\s*\(?1\s*\+\s*(?:\\?(?:var)?epsilon|ε|ϵ)\)?\s*(?:\\\||‖)(.{1,170}?)(?:\\\||‖)(?:_(?:[a-z\d]|\{[a-z\d\\{}]+\}))?/iu.exec(line);
  if(comparison) {
    const left=line.slice(0,comparison.index).trimEnd();
    const rest=line.slice(comparison.index+comparison[0].length).trimStart();
    // A tolerance or iteration count is not the residual. A second
    // additive term makes the displayed bound insufficient on its own.
    if(!/[-−]/u.test(comparison[1]) || !/^(?:$|[.,]|\band\b)/iu.test(rest))return false;
    return /(?:\\\||‖).{1,215}[-−].{1,215}(?:\\\||‖)(?:_(?:[a-z\d]|\{[a-z\d\\{}]+\}))?$/iu.test(left) ||
      proved.test(s) && /\bE$/u.test(left) && /approximation|error/iu.test(left);
  }
  if(statedRatio(s))return true;
  if(!proved.test(s))return false;
  return relativeResult.test(s) ||
    /\(\s*1\s*\+\s*(?:\\?(?:var)?epsilon|ε|ϵ)\s*\)(?:-factor)? (?:approximate )?(?:rank[- ]?\S+ )?approximation\b/iu.test(line);
}

export function supportsApproximation(scope:string,claims:string[],linkedRate?:boolean) {
  const relative=/相对误差|relative[- ]error/iu.test(scope);
  const convergence=/收敛(?:保证|界|率)|convergence (?:guarantee|rate|bound)/iu.test(scope);
  if(!relative&&!convergence)return true;
  const evidence=claims.filter(s=>!otherTask.test(s) && !uncertain.test(s) && !/^(?:if|given|assuming)\b/iu.test(s.trim()) && sameGuarantee(scope,s));
  const bound=evidence.some(relativeBound);
  const rate=linkedRate ?? evidence.some(s=>proved.test(s) && rateResult.test(s));
  if (relative && convergence && /(?:相对误差|relative[- ]error).{0,26}(?:或|\bor\b).{0,26}(?:收敛|convergence)|(?:收敛|convergence).{0,26}(?:或|\bor\b).{0,26}(?:相对误差|relative[- ]error)/iu.test(scope)) return bound || rate;
  return (!relative || bound) && (!convergence || rate);
}

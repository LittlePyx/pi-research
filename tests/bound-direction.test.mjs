import test from 'node:test';
import assert from 'node:assert/strict';
import {boundConflict} from '../lib/discovery/algorithm-bounds.ts';
import {sanitizeEvidenceVerificationDraft} from '../lib/evidence-verification.ts';
import {checkScopeEvidence,requiredScopeClauses} from '../lib/recommendation-scope.ts';

const upper="We establish a theoretical upper bound for the gradient bias introduced by layer-wise updates and prove convergence of LayUp.";
const lower="Additionally, we explicitly derive lower bounds on decentralized consensus associated with a function of quantization levels.";
const wrong="We establish a theoretical lower bound for the gradient bias introduced by layer-wise updates and prove convergence of LayUp.";
const excerpt="the gradient bias introduced by layer-wise updates";
const badZh="论文证明了分层更新引入的梯度偏差的下界。";
const okayZh="作者推导了分层更新引入的梯度偏差的上界。";
const cited=(claim,...texts)=>boundConflict(texts.join(" "),claim,texts);

test("a correctly copied technical phrase does not support the opposite bound",()=>{
  for (const [claim,text] of [
    [wrong,upper],[badZh,upper],["The authors derive an upper bound on decentralized consensus.",lower],
    ["论文推导了去中心化共识的上界。",lower],
    ["We show an upper bound on the cost.","The cost is lower-bounded by a constant."],
    ["This gives a lower limit on the distance.","We derive an upper limit on the distance."],
    ["信号的上限由观测给出。","We report the lower limit of the signal."],
    ["An upper bound on the stopping time.","作者给出了停止时间的下界。"],
    ["作者给出错误率上界。","得到错误率的下界。"],
    ["This gives a lower confidence bound.","We report the upper confidence bound."],
    ["We upper-bound the loss.","We lower-bound the loss."],
    ["A lower bound follows from our proof.","We prove an upper‑bound for this quantity."],
    ["We prove upper and lower bounds.",upper],
    ["论文推导了上下界。",lower],
  ])assert(cited(claim,text),claim);
});

test("the evidence can give both directions jointly or through separate verified statements",()=>{
  for(const text of ["We prove upper and lower bounds.","We prove lower and upper confidence bounds.",
    "We give both upper bounds and lower bounds.","We report lower/upper limits.","我们推导了上下界。","作者给出了上、下界。"]){
    assert(!cited("We prove an upper bound.",text),text);
    assert(!cited("论文给出了下界。",text),text);
  }
  assert(!cited("We establish upper and lower bounds.",upper,lower));
  assert(!cited("We establish a lower bound.",upper,lower));
  assert(!cited("Find an upper or lower bound.",lower));
  assert(!cited("研究上界或下界。",upper));
  assert(!cited("This gives an upper bound on memory.","We show that the memory is at most linear.","There is a lower bound on communication."));
  assert(!cited("A lower bound for sketches.","Every linear sketch requires at least k bits.",upper));
  assert(!cited("An upper bound on the gap.","We discuss an improvement of the bound."));
});

test("statements of limitations, comparisons and unanswered questions do not assert an opposite result",()=>{
  for(const claim of [okayZh,upper,"They give no lower bound.","The lower bound is still open.",
    "Our claim is an upper bound, not a lower bound.","是否存在下界仍待研究。","未给出下界。","文中并未证明相应的下界。",
    "这只是上界，并非下界。","We do not know whether there is a matching lower bound.",
    "Future work could establish a lower bound.","The lower bound was not established.",
    "It would be interesting to prove a lower bound.","The study compares upper and lower limits.",
    "A lower error rate is desirable.","We give a lower estimate of the upper bound."]){
    assert(!cited(claim,upper),claim);
  }
  assert(!cited("The author gives a lower bound.","We have no upper bound but establish a lower bound."));
  assert(cited("It remains open in general. We prove a lower bound for this special case.",upper));
  assert(cited("作者未讨论所有情况。文中证明了下界。",upper));
});

test("a model cannot promote a partial quote, a bare unit id or an unrelated correct claim over a wrong final field",()=>{
  const body=upper+" The next section gives a lower bound for a different quantity.";
  function verify(field,options={}){
    const {claim="Gradient bias under layer-wise updates.",language="Zh",display=okayZh,legacy=false,quote=excerpt,text=body}=options;
    const numbered=legacy?{}:{evidenceById:new Map([["s",text]]),allowedEvidenceIds:new Set(["s"])};
    return sanitizeEvidenceVerificationDraft({verdict:"verified",coverageScore:100,supportedFields:[field],
      claimChecks:[{field,claimExcerpt:claim,verdict:"supported",evidenceQuote:quote,...(legacy?{}:{evidenceId:"s"})}]},
      {allowedFields:[field],requiredFields:[field],requireAllFields:true,evidenceTexts:[text],...numbered,
       factDraft:{[field+language]:display}});
  }
  for(const legacy of [false,true])for(const field of ["summary","method","problem","limitations","contribution"]){
    assert.equal(verify(field,{legacy}).verdict,"verified");
    const bad=verify(field,{legacy,claim:wrong});
    assert.equal(bad.verdict,"revise");
    assert(!bad.claimChecks[0].grounded);
    for(const [language,display] of [["En",wrong],["Zh",badZh]]){
      const detail=verify(field,{legacy,language,display});
      assert(!detail.clean);assert.equal(detail.verdict,"revise");
      assert.match(detail.gateFailures.join(" "),/algorithm or bound/);
    }
  }
  assert(!verify("summary",{text:upper,claim:wrong,quote:""}).clean);
  assert(verify("summary",{text:upper,quote:""}).clean);
  assert(!verify("contribution",{text:upper+" "+upper,claim:wrong}).clean);
  assert(!verify("contribution",{text:upper+" "+wrong,claim:wrong}).clean);
});

test("scope uses the actual cited sentence and does not borrow an opposite bound elsewhere",()=>{
  const run=scope=>{
    assert.equal(requiredScopeClauses(scope).length,1);
    return checkScopeEvidence(scope,[{criterion:1,evidenceId:"m",quote:excerpt,verdict:"supported"}],
      [{id:"m",text:upper+" Another section gives a lower bound on a different error."}]);
  };
  for(const scope of ["Find a lower bound on the gradient bias.","要求给出梯度偏差的下界。"]){
    const result=run(scope);
    assert.equal(result.passed,false);
    assert.match(result.failures.join(" "),/bound does not establish/);
  }
  assert(run("Find an upper bound on the gradient bias.").passed);
  assert(run("要求给出梯度偏差的上界。").passed);
});

test("a mixed citation cannot donate the right direction for a different reported quantity",()=>{
  const mixed="We derive an upper bound on the gradient bias and a lower bound on the sample complexity.";
  const both="We prove a lower bound on the sample complexity. We derive an upper bound on the gradient bias.";
  const cn="作者推导了梯度偏差的上界和样本复杂度的下界。";
  for (const report of [mixed,both]){
    assert(cited("We derive a lower bound on the gradient bias.",report));
    assert(cited("We prove an upper bound for the sample complexity.",report));
    assert(!cited("We derive an upper bound on the gradient bias.",report));
    assert(!cited("They establish a lower bound for sample complexity.",report));
    assert(!cited("We give upper and lower bounds.",report));
    assert(!cited("A lower bound on the gradient bias.",report,"We also obtain a lower bound on the gradient bias."));
    assert(!cited("We only compare lower and upper bounds on the gradient bias.",report));
  }
  assert(cited("作者给出了梯度偏差的下界。",cn));
  assert(cited("证明了样本复杂度的上界。",cn));
  assert(!cited("文中证明了样本复杂度的下界。",cn));
  assert(!cited("我们推导了梯度偏差的上界。",cn));
  assert(!cited("A lower bound on gradient bias in a sparse model.",mixed));
  assert(!cited("An upper bound on the sample complexity in a different experiment.",both));
});

test("alternative requests and direct negation refer to different directions",()=>{
  for(const claim of ["Find an upper bound or a lower bound.","Find a lower bound or an upper bound.",
    "作者未能确定梯度偏差的下界。","论文仅给出上界，并没有证明下界。","未能得到下界。","We do not have a lower bound.",
    "The new result is an upper bound rather than a lower bound.","We establish an upper bound, not a lower bound."]){
    assert(!cited(claim,upper),claim);
  }
  assert(cited("Our main result is a lower bound.","We give an upper bound, not a lower bound."));
  assert(cited("我们的新成果是下界。","本文给出上界，并未证明下界。"));
  assert(cited("We prove an upper bound.","Our result is a lower bound rather than an upper bound."));
  assert(cited("We give an upper bound rather than a lower bound.",lower));
  assert(!cited("We prove a lower bound.","We prove lower and upper bounds for the gradient bias."));
  assert(!cited("We prove a lower bound on the gradient bias.","We prove upper and lower bounds on the gradient bias."));
  assert(!cited("We prove an upper bound on the loss.","We prove lower and upper bounds on the loss."));
});

test("a constraint on the inputs is not the direction of the theorem",()=>{
  for(const [claim,source] of [
    ["A lower bound for the cost.","We prove an upper bound for every input with at least two active coordinates."],
    ["We derive an upper bound.","For inputs with at most k changes we derive a lower bound on the number of passes."],
    ["给出算法的空间上界。","当变量至多有两类取值时，给出空间下界。"],
    ["A lower bound on redundancy.","Unlike earlier work, this approach leads to new upper bounds."],
    ["A lower bound on the error.","Compared with earlier studies, we prove an upper bound on the error."],
  ])assert(cited(claim,source),source);
  assert(!cited("The cost has an upper bound.","The cost is at most n. We obtain a lower bound elsewhere."));
  assert(!cited("We give a lower bound on precision.","The error has an upper bound, and the precision is at least half."));
  assert(!cited("We give an upper bound on the loss.","The horizon has a lower bound. The loss is bounded above."));
  assert(!cited("We prove a lower bound on memory.","Unlike the earlier upper bound, we prove a lower bound on memory."));
});

test("repeating the rest of a result verbatim cannot turn one of two bounds into its opposite",()=>{
  const row="The algorithm gives an upper bound in polynomial time and a lower bound against all single-pass methods.";
  assert(cited(row.replace("lower","upper"),row));
  assert(cited(row.replace("upper","lower"),"Earlier work is reviewed. "+row));
  assert(!cited(row,row));
  assert(!cited("The lower bound and upper bound match.","The upper bound and lower bound match."));
  assert(!cited("The lower and upper bounds match.","The upper and lower bounds match."));
  assert(!cited("We obtain an upper bound.", "We obtain an upper bound.", "We obtain a lower bound."));
  assert(!cited("We compare upper and lower bounds.","We compare lower and upper bounds."));
});

test("the same short quotation in two unnumbered sources cannot conceal conflicting results",()=>{
  function verify(texts,display){
    return sanitizeEvidenceVerificationDraft({verdict:"verified",coverageScore:100,supportedFields:["summary"],
      claimChecks:[{field:"summary",claimExcerpt:"A result about gradient bias.",evidenceQuote:excerpt,verdict:"supported"}]},
      {allowedFields:["summary"],requiredFields:["summary"],requireAllFields:true,evidenceTexts:texts,
        factDraft:{summaryZh:display}});
  }
  assert(!verify([upper,wrong],badZh).clean);
  assert(!verify([wrong,upper],okayZh).clean);
  assert(verify([upper,upper],okayZh).clean);
  assert(verify([lower,upper],okayZh).clean);
  assert(!cited("该论文仍然有以下限制。",upper));
  assert(!cited("文中讨论了图结构上的限制。",lower));
  assert(!cited("还需要在该条件下限制噪声。",upper));
});

test("equivalent inequalities keep their direction in paraphrases and partial citations",()=>{
  for(const claim of ["The bias is bounded from below.","The authors bound the gradient bias from below.",
    "The bias is bounded below.","We derive a lower confidence bound for bias.",
    "We establish a lower error bound."])assert(cited(claim,upper),claim);
  assert(cited("They prove an upper convergence bound.","They give a lower bound for convergence."));
  assert(cited("We show an upper space bound.","This result bounds the required space from below."));
  assert(cited("An upper bound on the variance.","The variance is bounded from below by a positive constant."));
  assert(!cited("A lower bound on the variance.","The variance is bounded from below by a positive constant."));
  assert(!cited("This gives a lower estimate of their upper bound.",upper));
  assert(!cited("We lower the upper bound on regret.",upper));
  assert(!cited("They lower the bound by a constant.",upper));
  assert(!cited("This analysis improves the upper error bound.",upper));
  assert(!cited("We reduce the error below the previous bound.",upper));
});

test("result requirements without a search verb still require citations in both languages",()=>{
  for(const text of [
    "A lower bound for decentralized consensus.","The protocol duration bounded from below",
    "Theoretical upper bound on the bias","A new upper space bound for streaming algorithms",
    "Binary deletion channel capacity upper bound","An upper limit on the line flux",
    "A convergence result for asynchronous optimization","Finite-sample coverage guarantees under covariate shift",
    "Sufficient conditions for exponential stability","Measuring sensitivity in a displacement experiment",
    "A posteriori error analysis for numerical methods","An experiment reporting evidence for a change in phase",
    "An observation reporting evidence of time correlations", "Experimental evidence for universality",
    "信道容量的上界","给定精度时的空间下界","射电流量上限","算法可达到的误差上限",
    "有限样本覆盖保证","异步优化的收敛结果","线性系统指数稳定的充分条件",
    "有限元方法的后验误差估计","辐射谱线的观测证据","二元信道容量的上界或下界",
  ]){
    assert.equal(requiredScopeClauses(text).length,1,text);
    assert.equal(checkScopeEvidence(text,[],[]).passed,false,text);
  }
  for(const text of [
    "信道编码","电子输运","理论物理与实验物理","推荐系统","图表示学习","有限元方法",
    "以下限制条件","时间序列","误差分析","Channel coding","Applied physics",
    "Upper atmosphere chemistry","Confidence in machine learning","A body of evidence",
    "Prefer a proof of the upper bound.","A lower bound is optional.","最好有误差上界","无需上界","无需下界","无须上限","无需下限",
    "不要求充分条件","最好报告观测证据","优先有覆盖保证的研究",
  ])assert.deepEqual(requiredScopeClauses(text),[],text);
});

test("a compact directional request is checked against the cited text without changing optional and either-or wording",()=>{
  const evidence=[{id:"m",text:upper}];
  const check=text=>checkScopeEvidence(text,[{criterion:1,evidenceId:"m",quote:excerpt,verdict:"supported"}],evidence);
  for(const text of ["梯度偏差下界","A lower bound on the gradient bias","Gradient bias bounded from below"]){
    assert.equal(check(text).passed,false,text);
  }
  for(const text of ["梯度偏差上界","An upper bound on the gradient bias","梯度偏差的下界或上界","A lower or upper bound on the gradient bias"]){
    assert.equal(check(text).passed,true,text);
  }
  assert.deepEqual(requiredScopeClauses("梯度偏差上界；最好有实测数据"),["梯度偏差上界"]);
  assert.deepEqual(requiredScopeClauses("Prefer open data; upper bound on the error"),["upper bound on the error"]);
});

import assert from "node:assert/strict";
import test from "node:test";
import {reportedResultForReview} from "../lib/discovery/reported-results.ts";
import {preferRequestedFinding} from "../lib/discovery/review-preference.ts";
import {firstArrivalPriority} from "../lib/discovery/query-evidence.ts";
import {checkScopeEvidence, evidenceCriteria} from "../lib/recommendation-scope.ts";
import {abstractEvidenceUnits} from "../lib/evidence-verification.ts";

const unitsFor=text=>abstractEvidenceUnits(text,{prefix:"test",complete:true});
function citations(q,units,main,...extra) {
  const ref=quote=>({quote,evidenceId:units.find(u=>u.text.includes(quote))?.id});
  return evidenceCriteria(q,true).map((_,i)=>({
    criterion:i+1,verdict:"supported",...ref(main),additionalEvidence:extra.map(ref)
  }));
}
function verify(q,text,main=text,...extra) {
  const units=unitsFor(text);
  return checkScopeEvidence(q,citations(q,units,main,...extra),units,"",true).passed;
}

const graph="流式近似最大匹配的空间下界是多少？";
const graphSearch="streaming maximum matching approximation lower bound memory";
const lower="We prove a space lower bound for approximating maximum matching in graph streams.";
const estimate="求对小扩散或高佩克莱数鲁棒的对流扩散方程有限元后验误差分析。";
const estimateSearch="robust finite element convection diffusion a posteriori error estimator";
const method="We establish a posteriori error estimates for a finite element discretization of the convection-diffusion equation.";
const result="We prove reliable a posteriori error estimates with constants independent of the diffusion coefficient.";
const details=" The article discusses the notation and the details of the proof in the subsequent sections.";
const article=(...sentences)=>sentences.join(" ")+details;

test("screening preferences require an explicit result and cannot award a review verdict",()=>{
  for (const [scope,query,context,claim,other,condition] of [
    [graph,graphSearch,"",lower,lower.replace("maximum","maximal"),"限定二分图。"],
    [estimate,estimateSearch,method,result,result.replace("diffusion coefficient","mesh size"),"只接受能量范数。"]
  ]) {
    const paper={title:query,abstractText:article(context,claim)};
    const check=(s,queries,p=paper)=>firstArrivalPriority(s,queries,"selection")(p).statedResult;
    assert.equal(check(scope,[query]),claim);
    assert.equal(firstArrivalPriority(scope,[query])(paper).statedResult,undefined);
    assert.equal(check(scope,[query],{...paper,abstractText:article(context,other)}),undefined);
    assert.equal(check(scope,[query],{...paper,abstractText:context}),undefined);
    for(const mismatch of [[],[query,query],[query+" or another problem"],["rate distortion coding"]])
      assert.equal(check(scope,mismatch),undefined);
    for(const extra of [condition," 其他条件由作者决定。"," Require another theorem."])
      assert.equal(check(scope+extra,[query]),undefined);
  }
});

test("a located statement may replace a clear detour only within the same review allocation",()=>{
  const cut={title:"Streaming lower bounds for Max-Cut",abstractText:"We study the Max-Cut problem in graph streams. We prove lower bounds on the memory needed to estimate the maximum cut size."};
  const simulation={title:"Finite element simulations of convection-diffusion equations",
    abstractText:"We investigate transport equations by stabilized finite elements. Numerical experiments show an improvement in accuracy in several tests of convection-diffusion problems."};
  const make=(canonicalId,candidate,options={})=>({
    canonicalId,candidate,score:82,horizon:"years",primary:{relevanceScore:87,qualityScore:81},
    directionKey:"topic:same",evidenceReady:true,isCurrentDiscovery:true,isRouteOrigin:false,qualityQueueLane:"",...options
  });
  for(const [scope,query,detour,text,other] of [
    [graph,graphSearch,cut,article("",lower),article("",lower.replace("maximum","maximal"))],
    [estimate,estimateSearch,simulation,article(method,result),article(method,result.replace("diffusion coefficient","mesh size"))]
  ]){
    const initial=make("present",detour);
    const target=make("new",{title:query,abstractText:text});
    const choose=(other=target,current=initial,goal=scope,pins=[],terms=[query])=>
      preferRequestedFinding([current],[current,other],new Set(pins),goal,{queries:{years:terms}})[0].canonicalId;
    assert.equal(choose(),"new",query);
    assert.equal(choose({...target,candidate:{title:query,abstractText:other}}),"present");
    assert.equal(choose({...target,candidate:{title:query,abstractText:text+" We withdraw this result."}}),"present");
    for(const extra of [{directionKey:"topic:other"},{horizon:"days"},{isRouteOrigin:true},{isCurrentDiscovery:false},
      {evidenceReady:false},{primary:{relevanceScore:86,qualityScore:83}},{primary:{relevanceScore:92,qualityScore:80}},
      {qualityQueueLane:"audit"},{candidate:{...target.candidate,verificationPending:true}}]){
      assert.equal(choose({...target,...extra}),"present");
    }
    assert.equal(choose(target,initial,scope,["present"]),"present");
    assert.equal(choose(target,initial,scope+" 必须满足附加条件。"),"present");
    assert.equal(choose(target,initial,scope,[],[query,"another direction"]),"present");
    assert.equal(choose(target,make("present",{title:detour.title,abstractText:detour.abstractText+" "+text})),"present");
    assert.equal(choose(target,make("present",{title:"Additional analysis",abstractText:"This paper explores an extension. Additional cases are discussed in the appendix."})),"present");
  }
});

test("an explicit pass count is not a space lower bound but a space-pass tradeoff is protected",()=>{
  const list=reportedResultForReview(graph,[graphSearch]);
  const title="Pass complexity of maximum matching in dynamic graph streams";
  const definition="A semi-streaming algorithm processes the edges of an input graph using O(n log n) space.";
  const result="We prove that any semi-streaming algorithm for approximating maximum matching requires at least three passes.";
  const evaluate=(text,titleText=title)=>list({title:titleText,abstractText:text});
  assert.equal(evaluate(definition+" "+result),"indirect");
  assert.equal(evaluate(result+details),"indirect");
  for(const extra of [
    "We also show that memory and pass counts trade off.",
    "The lower bound is conditional on available storage.",
    "The algorithm requires two passes or exponentially many bits.",
    "We give a space lower bound when the pass count is fixed.",
    "The sketch has two different memory bounds.",
  ])assert.notEqual(evaluate(result+" "+extra),"indirect",extra);
  for(const other of [
    result.replace("passes","passes over the memory"),
    result.replace("We prove","Earlier work proved"),
    result.replace("We prove","We conjecture"),
    result.replace("We prove","We have not proved"),
    result.replace("maximum matching","an unrelated optimization problem"),
    result.replace("requires at least three passes","attains this approximation"),
  ])assert.notEqual(evaluate(definition+" "+other),"indirect",other);
  assert.notEqual(evaluate(result+details,title+" with a space bound"),"indirect");
  assert.notEqual(evaluate("We prove a multi-pass lower bound for approximating maximum matching in this model."+details,
    "Multi-pass lower bounds for approximate matchings"),"indirect");
});

test("a streaming lower bound must constrain the space of the requested algorithm class",()=>{
  const setting="We study maximum matching in bounded-deletion graph streams.";
  const proof="We show that for approximating maximum matching the space complexity for deterministic and randomized algorithms is $\\tilde{\\Theta}(n + k)$.";
  assert.ok(verify(graph,article(setting,proof),proof,setting));
  assert.ok(!verify(graph,article(setting,proof),proof));
  for(const change of [
    proof.replace("is $","is unknown on graphs with $"),
    proof.replace("is $","is upper bounded by $"),
    proof.replace("deterministic and randomized","our new streaming"),
    proof.replace("deterministic and randomized","offline"),
    "We prove a time lower bound for approximating maximum matching in graph streams using linear space.",
    "We prove a lower bound on the space of a verifier that checks claims about approximating maximum matching in graph streams.",
    "We report a claim by Smith of a space lower bound for approximating maximum matching in graph streams."
  ])assert.ok(!verify(graph,article(setting,change),change,setting),change);
});

test("a condition on a graph stream cannot come from an example or from another bound",()=>{
  const one=lower.replace("graph streams","insertion-only graph streams");
  for(const extra of ["仅考虑插入流。","只允许插入。","不允许删除。","No deletions are allowed."]){
    assert.ok(verify(graph+extra,article(one),one),extra);
    assert.ok(!verify(graph+extra,article(lower),lower),extra);
  }
  const q="Find space lower bounds for streaming algorithms approximating maximum matching with approximation factor 1.5.";
  const stray="Our example attains an approximation factor 1.5.";
  assert.ok(!verify(q,article(lower,stray),lower,stray));
  assert.ok(!verify(q,lower.slice(0,-1)+", we include an example with approximation factor 1.5."));
  assert.ok(verify(q,lower.slice(0,-1)+" with approximation factor 1.5."));
  assert.ok(!verify(q,lower.slice(0,-1)+" with approximation factor 1.8."));
});

test("robustness of an estimator belongs to the cited method, equation and parameter",()=>{
  for (const q of [estimate, "求有限元后验误差分析。要求针对对流扩散方程。小扩散时要鲁棒。",
    "Find a posteriori error estimates for finite elements for convection diffusion equations. They must be robust at high Peclet number."]) {
    const good=article(method,result);
    assert.ok(verify(q,good,result,method));
    assert.ok(!verify(q,good,result));
    assert.ok(!verify(q,good,method));
    assert.ok(!verify(q,good,method,result));
    for(const other of [
      result.replace("diffusion coefficient","mesh size"),
      result.replace("independent of","dependent on"),
      result.replace("independent of","almost independent of"),
      result.replace("prove","hope to prove"),
      result.replace("with constants","with quadrature constants"),
      result.replace("with constants","and interpolation constants"),
      result.replace("with constants","for the Poisson problem with constants"),
    ]) assert.ok(!verify(q,article(method,other),other,method),other);
    for(const switchOfSubject of ["We next study a finite volume method.","We then turn to the heat equation.","我们下面换一个方程。"])
      assert.ok(!verify(q,article(method,switchOfSubject,result),result,method));
    const linked="We reconstruct the numerical solution using an averaging filter.";
    assert.ok(verify(q,article(method,linked,result),result,method));
  }
});

test("an earlier failure differs from a retraction of the present estimate",()=>{
  assert.ok(verify(estimate,article("Previous bounds depend on diffusion.",method,result),result,method));
  for(const tail of ["Our proof is flawed.","Our error estimates deteriorate as diffusion decreases.",
    "The reliability constant depends on the reciprocal of the diffusion parameter.","以上结论不成立。"])
    assert.ok(!verify(estimate,article(method,result,tail),result,method));
  const zh="本文给出对流扩散方程的有限元后验误差分析。";
  const proved="我们证明可靠的后验误差估计，常数不依赖于扩散系数。";
  assert.ok(verify(estimate,article(zh,proved),proved,zh));
  const invalid="已有研究给出了如下推测："+proved;
  assert.ok(!verify(estimate,article(zh,invalid),proved,zh));
});

test("an additional requested property has to constrain this estimator",()=>{
  const note="An example illustrates the original discrete solution.";
  const src=article(method,result,note);
  assert.ok(!verify(estimate+"必须给出原始离散解的估计。",src,result,method,note));
  assert.ok(verify(estimate+"最好考虑原始离散解。",src,result,method,note));
  const q=estimate+"要求双侧误差界。";
  assert.ok(!verify(q,src,result,method,note));
  const full="We prove reliable upper and lower a posteriori error bounds with constants that are uniform in the vanishing viscosity limit.";
  assert.ok(verify(q,article(method,full),full,method));
});

test("discrete solution bounds and eigenvalue errors stay distinct from uniform estimates",()=>{
  const classify=reportedResultForReview(estimate,[estimateSearch]);
  const maximum={title:"Discrete maximum principles for convection-diffusion equations",
    abstractText:article("We study a finite element method for convection-diffusion equations.",
      "We establish a discrete maximum principle for the computed solution on acute meshes.")};
  const spectrum={title:"Estimates for the convection-diffusion eigenvalue problem",
    abstractText:article("We analyze the finite element discretization of the convection-diffusion eigenvalue problem.",
      "We prove a posteriori error estimates for eigenvalues and eigenfunctions.")};
  for(const paper of [maximum,spectrum]){
    assert.equal(classify(paper),"indirect",paper.title);
    assert.equal(classify({...paper,title:"An adaptive discretization"}),undefined);
    assert.equal(classify({...paper,abstractText:article("We introduce a new grid for a convection-diffusion problem.")}),undefined);
    for(const addition of ["A related estimate is robust for small diffusion.",
      "The paper additionally treats the error of the reconstructed solution.",
      "We estimate the residual independently of the diffusion parameter.",
      "Further bounds hold at high Peclet numbers."]){
      assert.notEqual(classify({...paper,abstractText:paper.abstractText+" "+addition}),"indirect",addition);
    }
    assert.notEqual(classify({...paper,abstractText:article(method,result,paper.abstractText)}),"indirect");
  }
  assert.notEqual(classify({...maximum,abstractText:maximum.abstractText+" We also give a posteriori error estimates."}),"indirect");
  assert.equal(classify({...maximum,abstractText:maximum.abstractText+" The principle gives physical bounds of the solution."}),"indirect");
  assert.equal(reportedResultForReview(estimate+" 同时要求特征值界。",[estimateSearch]),undefined);
});

test("robustness to polynomial degree cannot stand in for small-diffusion robustness",()=>{
 const classify=reportedResultForReview(estimate,[estimateSearch]);
 const degree={title:"A posteriori error estimates for elliptic equations on unbounded domains",
   abstractText:article("We analyze the finite element method for reaction-diffusion and Helmholtz problems on unbounded domains.",
   "We prove that the a posteriori estimator is polynomial-degree-robust.")};
 const mg={title:"A-posteriori driven p-robust multigrid for the mixed finite element method",
   abstractText:article("We study a multigrid solver for second-order elliptic equations.",
   "We prove a p-robust contraction and show that the a posteriori estimator is p-robustly efficient.")};
 for(const w of [degree,mg,{title:mg.title.replace("p-robust","$p$-robust"),
   abstractText:mg.abstractText.replaceAll("p-robust","$p$-robust")}]){
   assert.equal(classify(w),"indirect");
   assert.equal(classify({...w,title:"A posteriori estimates for discretizations"}),undefined);
   for(const extra of [
    "The same estimator covers advection.", "The argument also covers a transport problem.",
    "We also consider convection-diffusion equations.","We also treat the vanishing viscosity limit.",
    "The estimate is robust with respect to contrast.", "The estimate holds for small diffusion.",
    "The constant is independent of the diffusion coefficient.", "We also derive bounds at high Peclet numbers.",
    "进一步考虑对流扩散方程。"
   ])assert.notEqual(classify({...w,abstractText:w.abstractText+" "+extra}),"indirect",extra);
   assert.notEqual(classify({...w,abstractText:article(method,result,w.abstractText)}),"indirect");
   assert.notEqual(classify({...w,abstractText:w.abstractText.replaceAll("$p$","p").replaceAll("p-robust","robust").replaceAll("polynomial-degree-robust","robust")}),"indirect");
 }
 assert.equal(reportedResultForReview(estimate+" 也需要多项式次数鲁棒。",[estimateSearch]),undefined);
});

test("an additional uniform estimate or a solution estimate stays eligible alongside a spectral result",()=>{
 const classify=reportedResultForReview(estimate,[estimateSearch]);
 const title="Convection-diffusion eigenvalue problems";
 const stem=article("We analyze a finite element method for a convection-diffusion eigenvalue problem.",
   "We prove a posteriori error bounds for the eigenvalues and eigenfunctions.");
 for(const more of ["The bounds are uniform.", "We also prove error estimates for the solution.",
   "A second a posteriori estimate holds for the scalar solution.", "The error constants are uniformly bounded."]){
   assert.notEqual(classify({title,abstractText:stem+" "+more}),"indirect",more);
 }
});

test("a single explicit estimator search may use different word keys for the same equation",()=>{
 const make=(id,key,abstractText)=>({
   canonicalId:id,directionKey:"topic:"+key,horizon:"years",score:83,
   isCurrentDiscovery:true,isRouteOrigin:false,qualityQueueLane:"",evidenceReady:true,
   primary:{relevanceScore:84,qualityScore:87},
   candidate:{title:"Finite element computations for convection-diffusion",abstractText,
    provenance:[{queryText:estimateSearch,sourceKey:"papers"}]}
 });
 const related=make("earlier","finite+element+convection",article("We study estimates on adaptive grids."));
 const other=make("other","estimation+errors",article("We present a modified mesh algorithm."));
 const simulation=make("computation","finite+element+convection",article(
   "We consider convection-diffusion equations and stabilized finite elements.",
   "Numerical experiments demonstrate improvements in accuracy.").replace("proof","experiment"));
 const target=make("result","convection+diffusion+posteriori",article(method,result));
 const first=[related,other,simulation],plan={problemQueries:{years:estimateSearch}};
 const pick=({candidate=target,selected=first,settings=plan,skip=[],scope=estimate}={})=>
   preferRequestedFinding(selected,[...selected,candidate],new Set(skip),scope,settings);
 assert.deepEqual(pick(),[related,other,target]);
 const simulated={...simulation,candidate:{...simulation.candidate,
   title:"Numerical finite elements for convection-dominated problems"}};
 assert.deepEqual(pick({selected:[simulated,other,related]}),[target,other,related]);
 assert.strictEqual(pick({selected:[related,simulated]}).at(1),simulated);
 const tail=[other,simulated];
 const later=(selected)=>preferRequestedFinding(selected,[...selected,target],new Set(),estimate,plan,true);
 assert.deepEqual(later(tail),[other,target]);
 for(const candidate of [
   {...simulated.candidate,title:"Finite element methods for heat equations"},
   {...simulated.candidate,abstractText:simulated.candidate.abstractText.replace("convection-diffusion","transport")},
   {...simulated.candidate,abstractText:simulated.candidate.abstractText+" We establish reliable a posteriori estimators."}
 ]){
   const pair=[other,{...simulated,candidate}];
   assert.strictEqual(later(pair),pair);
 }
 assert.deepEqual(pick({selected:[simulation,related,other]}),[target,related,other]);
 for(const selected of [[related,simulation],[other,simulation],[{...related,directionKey:target.directionKey},other,simulation]])
   assert.strictEqual(pick({selected}),selected);
 for(const update of [
  {primary:{relevanceScore:80,qualityScore:88}},{isRouteOrigin:true},{qualityQueueLane:"reserved"},{evidenceReady:false},
  {directionKey:"topic:unrelated"},{directionKey:"topic:convection+diffusion+spectra"},
  {candidate:{...target.candidate,title:"A different equation"}},
  {directionKey:"branch:search"},{directionKey:"topic:finite+element+posteriori"},{horizon:"days"},{isCurrentDiscovery:false},
  {candidate:{...target.candidate,verificationPending:true}},
  ...[[],[{sourceKey:"different",queryText:estimateSearch}],[{sourceKey:"papers"}],
      [{sourceKey:"papers",queryText:estimateSearch},{sourceKey:"papers",queryText:"a different topic"}]]
     .map(provenance=>({candidate:{...target.candidate,provenance}})),
  {candidate:{...target.candidate,abstractText:article(method,result.replace("diffusion coefficient","mesh size"))}},
 ])assert.strictEqual(pick({candidate:{...target,...update}}),first);
 for(const skip of [["result"],["computation"]])assert.strictEqual(pick({skip}),first);
 assert.strictEqual(pick({settings:{queries:{years:[estimateSearch]}}}),first);
 assert.strictEqual(pick({settings:{...plan,topicRules:[{subject:["other"],focus:["topic"]}]}}),first);
 const rule={subject:["convection diffusion","galerkin"],focus:["a posteriori","viscosity"],context:[]};
 const settings={...plan,topicRules:[rule]};
 assert.deepEqual(pick({settings}),[related,other,target]);
 for(const topicRules of [[rule,rule],[{...rule,context:["extra requirement"]}],
   [{...rule,subject:["Allen Cahn"]}],[{...rule,focus:["outlier"]}],[{...rule,focus:[]}]]){
   assert.strictEqual(pick({settings:{...settings,topicRules}}),first);
 }
 const archive=(value,id,source)=>({...value,canonicalId:id,candidate:{...value.candidate,
    provenance:[{sourceKey:source,queryText:estimateSearch}]}});
 const degree=archive(make("degree","robust+finite+element",article(
    "We analyze the finite element method for reaction-diffusion and Helmholtz problems on unbounded domains.",
    "We prove that the a posteriori estimator is polynomial-degree-robust.")),"arxiv:0000.10001","arxiv:topic");
 degree.candidate.title="A posteriori error estimates for elliptic equations on unbounded domains";
 const eligible=archive(target,"arxiv:0000.10002","datacite:arxiv");
 const supplement=(current,option=eligible)=>preferRequestedFinding([other,current],[other,current,option],new Set(),estimate,settings,true);
 assert.deepEqual(supplement(degree),[other,eligible]);
 for(const unsuitable of [
  archive(degree,"doi:10.1000/other","arxiv:topic"),archive(degree,degree.canonicalId,"crossref:problem"),
  {...degree,candidate:{...degree.candidate,abstractText:degree.candidate.abstractText+" We also study advection."}},
 ])assert.deepEqual(supplement(unsuitable),[other,unsuitable]);
 assert.strictEqual(pick({scope:estimate+" 同时研究谱半径。"}),first);
});

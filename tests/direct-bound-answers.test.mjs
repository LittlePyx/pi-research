import assert from "node:assert/strict";
import test from "node:test";
import { positiveResearchScope, excludedBoundOnly } from "../lib/discovery/scope-language.ts";
import { requestedBound, requestsBothBounds } from "../lib/discovery/bound-direction.ts";
import { checkScopeEvidence, evidenceCriteria } from "../lib/recommendation-scope.ts";
import { abstractEvidenceUnits } from "../lib/evidence-verification.ts";
import { problemEvidenceDecision } from "../lib/problem-evidence.ts";

const channel="二元删除信道的容量上界是多少";
const matching="流式近似最大匹配的空间下界是多少";
const upper="We prove an upper bound on the capacity of the binary deletion channel.";
const lower="We prove a space lower bound for approximating maximum matching in graph streams.";
const two=channel+"？只有下界的不算。";
const graph=matching+"，只有上界或讨论其他图问题的不算。";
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

test("an exclusion has its own evidence and never flips the search target",()=>{
  for (const [q,exclude,result] of [
    [channel,"只有下界的不算","upper"],[channel,"仅给下界的工作不考虑","upper"],
    [matching,"仅证明上界的文章不纳入","lower"],[matching,"不要只给上界的论文","lower"]
  ]) for (const sep of ["，","？","。","；","\n"]) for(const order of [[q,exclude],[exclude,q]]) {
    const request=order.join(sep);
    assert.equal(positiveResearchScope(request),q,request);
    assert.deepEqual(evidenceCriteria(request,true),order);
    assert.equal(requestedBound(positiveResearchScope(request)),result);
  }
  const en="What is the upper bound on the capacity of the binary deletion channel?";
  for(const exclusion of ["A lower bound alone does not count.","Lower bounds alone are not sufficient."]){
    assert.equal(excludedBoundOnly(exclusion),"lower");
    assert.equal(verify(en+" "+exclusion,upper),true);
  }
});

test("neither optional language, numeric cutoffs nor alternative sides imply exclusions",()=>{
  for(const s of ["只有上界","下界不低于 0.42","只要下界","不排除只有上界的论文",
    "只有上界的也算","不要只给下界的不算","Upper bounds alone are enough."]) assert.equal(excludedBoundOnly(s),undefined,s);
  assert.equal(requestedBound("上下界"),undefined);
  assert.equal(requestsBothBounds("Give both upper and lower bounds"),true);
  assert.equal(requestsBothBounds("Give upper or lower bounds"),false);
  assert.deepEqual(evidenceCriteria(channel+"，优先给出下界",true),[channel]);
  assert.deepEqual(evidenceCriteria("不要只给下界的论文，至少覆盖 20 个实例",true),["不要只给下界的论文","至少覆盖 20 个实例"]);
  assert.equal(verify("只有上界的不算。",upper),false);
});

test("a supported checkbox cannot replace direct results for either numbered condition",()=>{
  const setup="We discuss the capacity of the binary deletion channel.";
  const units=unitsFor(setup+" "+upper);
  const valid=citations(two,units,upper);
  assert.equal(valid.length,2);
  assert.ok(checkScopeEvidence(two,valid,units).passed);
  for(const i of [0,1]){
    const bad=valid.map((c,j)=>i===j?{...c,quote:setup}:c);
    assert.equal(checkScopeEvidence(two,bad,units).passed,false);
    assert.equal(checkScopeEvidence(two,[valid[i]],units).passed,false);
  }
});

test("a capacity result must belong to the requested channel and to the paper",()=>{
  for(const q of [channel,two]){
    assert.ok(verify(q,upper));
    assert.ok(verify(q,"我们给出二元删除信道的容量上界。"));
    for(const incorrect of [
      upper.replace("binary","non-binary"),upper.replace("binary","nonbinary"),
      upper.replace("channel","channel with substitutions"),upper.replace("channel","channel with insertions"),
      upper.replace("deletion","erasure"),upper.replace("upper","lower"),
      upper.replace("capacity","cost of estimating the capacity"),
      upper.replace("We prove","We conjecture"),upper.replace("We prove","We do not prove"),
      upper.replace("We prove","We cite"),upper.replace("We prove","A prior study proved"),
      upper.slice(0,-1)+" due to Patel.",upper.slice(0,-1)+" as a working hypothesis."
    ]) assert.equal(verify(q,incorrect),false,incorrect);
  }
});

test("specific numerical requests need a value attached to the bound",()=>{
  const q="Give a numerical upper bound on the capacity of the binary deletion channel.";
  for(const answer of [upper.replace("bound on","bound of 0.51 on"),
    "We prove that the capacity of the binary deletion channel is at most 0.51."])assert.ok(verify(q,answer));
  for(const text of [upper,upper.replace("We prove","Theorem 12 gives"),
    upper.slice(0,-1)+" using 4 inequalities.", upper.slice(0,-1)+" at deletion rate 0.65."])assert.equal(verify(q,text),false,text);
  const both="Give both upper and lower bounds on the capacity of the binary deletion channel.";
  assert.ok(verify(both,upper.replace("an upper bound","upper and lower bounds")));
  assert.equal(verify(both,upper),false);
  assert.equal(verify(both,upper.slice(0,-1)+" and cite an earlier lower bound."),false);
});

test("the quantity and matching problem are tied to the same result",()=>{
  for (const q of [matching,graph]){
    assert.ok(verify(q,lower));
    for(const text of [
      lower.replace("maximum","maximal"), lower.replace("space","pass"),lower.replace("streams","databases"),
      lower.replace("lower","upper"),lower.replace("approximating ",""),
      "We prove a space lower bound for vertex cover and use maximum matching for comparison in graph streams.",
      "We prove an upper bound on memory and a lower bound on passes for approximating maximum matching in graph streams.",
      "We prove that our algorithms for approximating maximum matching in streams have space complexity $\\Theta(n)$."
    ])assert.equal(verify(q,text),false,text);
  }
});

test("short adjacent quotations restore a single exact result but not an omitted denial",()=>{
  const first="We prove an upper bound";
  const last=upper.slice(first.length+1);
  assert.ok(verify(two,upper,first,last));
  assert.ok(verify(two,upper,upper.slice(0,37),upper.slice(23)));
  assert.equal(verify(two,first+" is not possible "+last,first,last),false);
  assert.equal(verify(two,first+" is not known. We report data "+last,first,last),false);
  assert.equal(verify(two,upper,"deletion channel"),false);
  const units=[{id:"a",text:first},{id:"b",text:last,sourceUrl:"https://example.org/paper"}];
  assert.equal(checkScopeEvidence(two,citations(two,units,first,last),units).passed,false);
});

test("supplemental definitions are verified in the same abstract, never another paper or a body excerpt",()=>{
  const define="We present new bounds on the capacity of the binary deletion channel.";
  const result="Three upper bounds are obtained by providing independent auxiliary information.";
  const text=define+" "+result;
  assert.ok(verify(two,text,result,define));
  assert.equal(verify(two,text,define,result),false);
  assert.equal(verify(two,text,result),false);
  assert.equal(verify(two,define+" We turn to another model. "+result,result,define),false);
  const units=[{id:"a",text},{id:"b",text:define,sourceUrl:"https://example.org/paper"}];
  const data=citations(two,units,result,define);
  data.forEach(c=>c.additionalEvidence[0].evidenceId="b");
  assert.equal(checkScopeEvidence(two,data,units).passed,false);
});

test("a matching track and a strong fit cannot assign a paper using the wrong direction",()=>{
  const review={trackId:"entry-t",researchProblemId:"question-1",problemFit:99};
  const target={id:"question-1",trackId:"entry-t",signature:"sig",question:two,criteria:evidenceCriteria(two,true)};
  for (const text of [upper,upper.replace("upper","lower")]){
    const units=unitsFor(text);
    const decision=problemEvidenceDecision(review,target,{problemScopeChecks:citations(two,units,text)},units);
    assert.equal(decision.report.problemScopeEvidence.passed,text===upper);
  }
});

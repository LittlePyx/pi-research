import test from "node:test";
import assert from "node:assert/strict";
import { checkScopeEvidence, evidenceCriteria } from "../lib/recommendation-scope.ts";
import { abstractEvidenceUnits } from "../lib/evidence-verification.ts";
import { matchingRegime } from "../lib/discovery/bound-answers.ts";

const english="Find a streaming space lower bound for approximating maximum matching";
const chinese="流式近似最大匹配的空间下界是多少";
const result="We prove a space lower bound for approximating maximum matching in graph streams for every constant $\\alpha > 4$.";
function checked(scope,main=result,extra="") {
  const units=abstractEvidenceUnits(main+" "+extra,{prefix:"test",complete:true});
  function cite(quote) {
    const id=units.find(u=>u.text.includes(quote))?.id;
    assert.ok(id);
    return {quote,evidenceId:id};
  }
  const rows=evidenceCriteria(scope,true).map((_,i)=>({
    criterion:i+1,verdict:"supported",...cite(main),additionalEvidence:extra?[cite(extra)]:[]
  }));
  assert.ok(rows.length);
  return checkScopeEvidence(scope,rows,units,"",true).passed;
}

test("a strict lower endpoint is unavailable despite an affirmative review",()=>{
  for(const need of [" for α = 4"," with $\\alpha \\leq 4$", " for α ≤ 4", " for every fixed α ≥ 4", " for α > 3.5",
      " with approximation factor smaller than 4"," for every constant 2 < α ≤ 4", " for any α with 4 ≥ α",
      " for α = 2.7", " (alpha at most 4)", " with 1.5-approximation", " for nonconstant α > 4"]) {
    assert.equal(checked(english+need),false,need);
  }
  for(const need of ["α=4","当 α 不大于 4 时","近似因子不超过4","近似比为4","适用任意常数 α ≥ 4",
        "适用任意常数 α > 3","2 < α ≤ 4","近似率 1.5","近似因子严格小于 4","近似因子至多为 4"]){
    assert.equal(checked(chinese+"（"+need+"）？"),false,need);
  }
});

test("a quoted range must cover the requested constants and preserve direction",()=>{
  for(const need of [""," for constant α > 4"," for $4 < \\alpha$"," for any constant α > 4.00",
      " for α = 4.5"," for every constant α ≥ 6"," for any constant 4 < α ≤ 6"])assert.ok(checked(english+need),need);
  for(const need of ["","常数 α 严格大于 4","常数 4 < α","α > 4"])assert.ok(checked(chinese+need+"？"),need);
  assert.ok(checked(english+" for α = 4",result.replace("> 4","\\geq 4")));
  assert.equal(checked(english+" for α = 4",result,"Here we denote the approximation factor by α = 4."),false);
  assert.equal(checked(english+" for α > 4",result.replace("> 4","> 4.01")),false);
  assert.equal(checked(english+" for α > 4",result.replace("> 4","> 4 + ε")),false);
  assert.equal(checked(english+" for α > 4",result.replace("> 4","> 4/3")),false);
  assert.equal(checked(english+" for α > 4",result.replace("> 4","> 4, α < 10")),false);
  assert.equal(checked(english+" for α = 5",result.replace("every constant","some constant")),false);
  assert.equal(checked(english+" for α ≥ 5",result.replace("every constant","some constant")),false);
  assert.equal(checked(english+" for α > 4",result.replace("every constant","some constant")),false);
  assert.equal(checked(english+" for α > 4",result.replace("for every constant $\\alpha > 4$","for at least three passes")),false);
});

test("a cap on deletions cannot supply an unrestricted or fully dynamic setting",()=>{
  const setup="We study maximum matching in bounded-deletion graph streams.";
  const ranges=[setup];
  for(const word of ["in fully dynamic streams","in fully-dynamic streams","allowing an arbitrary number of edge deletions",
      "allowing unlimited deletions", "，允许任意次边删除","（全动态图流）","，删除次数不限"]) {
    assert.equal(matchingRegime(english+" "+word,result,ranges),false,word);
  }
  assert.ok(matchingRegime(english+" with bounded deletions",result,ranges));
  assert.ok(matchingRegime(english+" in fully dynamic streams",result.replace("graph streams","fully dynamic graph streams"),[]));
  assert.ok(matchingRegime(english,result,ranges));
});

test("factor conditions apply to a streaming matching question without a named bound",()=>{
  for(const q of [
    "Find streaming maximum matching algorithms with α ≤ 4.",
    "研究流式近似最大匹配的空间复杂度，要求 α = 4。",
    "求近似因子 α=4 的图流最大匹配算法。",
    "Find a graph streaming maximum matching algorithm in fully dynamic streams.",
    "如何降低图流最大匹配的存储量？要求近似因子不得超过4。",
    "α = 4 时，近似最大匹配的流式空间复杂度是多少？"
  ])assert.equal(checked(q),false,q);
  assert.ok(checked("Find the space complexity of streaming maximum matching for constant α > 4."));
  assert.ok(checked("流式近似最大匹配的空间下界是多少？优先看 α=4。"));
  assert.ok(checked("Find a space lower bound for approximating maximum matching in streaming. Prefer α=4."));
  assert.equal(checked("Find streaming maximum matching algorithms with α = 5.",
    "We discuss earlier work on space lower bounds for maximum matching in graph streams when α = 5."),false);
  assert.equal(checked("Find streaming maximum matching algorithms with α = 5.",
    "We show that the graph cut has a lower bound when α = 5."),false);
});

test("interval notation, reversed inequalities and decimal cutoffs are checked as written",()=>{
  for (const x of ["α ∈ (4,5]", "α ∈ [4.5,10)", "4.1 ≤ α","4.00000000000000001 = α","α = 4.001","α ∈ (4.2, 10.5)"])
    assert.ok(checked(english+" ("+x+")"),x);
  for (const x of ["α ∈ [4,5]", "α ∈ (3,4)", "α is no larger than 4", "α no greater than 4", "α=3.99999999999999999",
      "factor of exactly 4", "α = 4-ε", "α=7/2", "α ∈ {3,4}", "5≤α<4", "α>5 or α=3", "α ≤ 4 and α ≥ 6"])
    assert.equal(checked(english+" ("+x+")"),false,x);
  assert.equal(checked(english+" for α = 4",result.replace("> 4","> 4.00000000000000001")),false);
  assert.equal(checked(english+" for α = 4",result.replace("> 4","> 3 + 2")),false);
  assert.equal(checked(english+" for α = 4",result.replace("> 4","> 3+ε")),false);
});

test("the quote cannot remove a second limit from the very same result",()=>{
  const text=result+" It applies when measuring the input.";
  const narrow=result.replace("$.","$, with $α < 6$.");
  const snippet=result.slice(0,-1);
  for(const [article,expected] of [[text,true],[narrow,false]]){
    const u=abstractEvidenceUnits(article,{prefix:"test",complete:true});
    const evidenceId=u.find(x=>x.text.includes(snippet))?.id;
    assert.ok(evidenceId);
    const scope=english+" for α > 4";
    const response=[{criterion:1,verdict:"supported",quote:snippet,evidenceId}];
    assert.equal(checkScopeEvidence(scope,response,u,"",true).passed,expected);
  }
});

test("an exception, a further restriction or arithmetic cannot be stripped from a numerical endpoint",()=>{
  const need=english+" for α = 5";
  for(const rhs of ["α>4 except α=5","α>4 where α ≠ 5","α>4 with α != 5","α>4 and α \\ne 5","α>4 with one exception",
      "α>4 when α lies between 4 and 4.8","α>4 with α restricted to (4.1, 4.9)",
      "α>4 when α∈[4, 4.75]","α<8 ÷ 2","α > 4−ε","α > 4 ± ε","4 + 1.25 < α"]) {
    assert.equal(checked(need,result.replace("$\\alpha > 4$",rhs)),false,rhs);
  }
  assert.ok(checked(need,result.replace("$\\alpha > 4$","α ∈ (4, 6)")));
  assert.ok(checked(need,result.replace("$\\alpha > 4$","4 < α ≤ 5")));
});

test("a numeric approximation in the algorithm name also constrains a matching question",()=>{
  for(const q of ["Find a streaming 4-approximation to maximum matching.",
    "Find streaming algorithms for a 4.0 approximation to maximum matching.",
    "图流最大匹配的 4 近似算法有哪些？","请推荐图流最大匹配的 4-近似。",
    "图流最大匹配的 4 倍近似算法有哪些？","只要流式最大匹配的 3.9-近似算法。",
    "图流最大匹配的 α=4 近似算法有哪些？", "Find a streaming 3/5-approximation to maximum matching."]){
    assert.equal(checked(q),false,q);
  }
  const explicit="We prove a new space lower bound for a 4-approximation to maximum matching in graph streams.";
  assert.ok(checked("Find a streaming 4-approximation to maximum matching.",explicit));
  assert.ok(checked("Find a streaming 5-approximation to maximum matching."));
  assert.ok(checked("图流最大匹配的 5 倍近似算法有哪些？"));
});

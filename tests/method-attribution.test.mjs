import test from 'node:test';
import assert from 'node:assert/strict';
import {checkScopeEvidence,requiredScopeClauses} from '../lib/recommendation-scope.ts';
import {sanitizeEvidenceVerificationDraft} from '../lib/evidence-verification.ts';

function criterion(query,text,quote=text,extra=[]) {
  assert.equal(requiredScopeClauses(query).length,1,query);
  const check = {criterion:1,evidenceId:'first',quote,verdict:'supported',
    additionalEvidence:extra.map((q,i)=>({evidenceId:String(i),quote:q}))};
  return checkScopeEvidence(query,[check],[{id:'first',text},...extra.map((q,i)=>({id:String(i),text:q}))]);
}

function audit(text,quote,wording,summaryZh="",summaryEn="",legacy=false) {
  const field="summary",id="first",fields=[field];
  return sanitizeEvidenceVerificationDraft({
    coverageScore:100,verdict:"verified",supportedFields:fields,supportedEvidenceIds:[id],
    claimChecks:[{field,claimExcerpt:wording,verdict:"supported",evidenceQuote:quote,
      ...(legacy?{}:{evidenceId:id})}]
  },{allowedFields:fields,requiredFields:fields,requireAllFields:true,evidenceTexts:[text],
     ...(legacy?{}:{evidenceById:new Map([[id,text]]),allowedEvidenceIds:new Set([id])}),
     factDraft:{summaryZh,summaryEn}});
}

const positive = ["研究采用梯度跟踪方法", "The study uses gradient tracking"];
const proof = ["作者证明了异步算法的收敛性", "The authors prove convergence for the asynchronous algorithm"];

function verify(expect,body,statements,quote=body) {
  for (const [i,claim] of statements.entries()) {
    const request=(i ? "Find evidence for this statement " : "要求证实这条结论")+claim;
    assert.equal(criterion(request,body,quote).passed,expect,request+" / "+body);
    for(const legacy of [true,false]) {
      const direct=audit(body,quote,claim,"","",legacy);
      assert.equal(direct.clean,expect,claim+" / "+quote);
      if (!expect) assert.equal(direct.claimChecks[0].grounded,false);
      const field=audit(body,quote,"The method is discussed.",i ? "" : claim,i ? claim : "",legacy);
      assert.equal(field.clean,expect,claim+" / "+body);
      if (!expect) assert.match(field.gateFailures.join(" "),/method or convergence/);
    }
  }
}

test('an exclusion in a list survives clipping the quote or citing an unrelated result',()=>{
  const body="We use a local estimator. We do not use any other mechanisms such as Error Feedback, Gradient Tracking, or a proximal operator.";
  for(const quote of [body, "Gradient Tracking", "We use a local estimator."]) verify(false,body,positive,quote);
  verify(true,body,["文章未使用梯度跟踪","The method does not use gradient tracking"],"Gradient Tracking");
  verify(true,body,["采用局部估计器","We use a local estimator"],"We use a local estimator.");
  verify(false,"我们既不采用梯度跟踪，也不使用误差反馈。",positive);
  verify(false,"We rely on consensus, not on gradient tracking.",positive);
  verify(false,"The model does not use optical flow.",["方法基于光流","Our method is based on optical flow"]);
  verify(false,"The study does not use adaptive grid refinement.",["采用 adaptive grid refinement 算法","The study uses adaptive grid refinement"]);
});

test('do not change the subject of a limited exclusion or a comparison',()=>{
  for(const body of [
    "Earlier studies did not use gradient tracking. We use it here.",
    "In one experiment, we did not use gradient tracking. In another experiment we did.",
    "We do not require gradient tracking, although our experiments use it.",
    "对照方法不采用梯度跟踪。本文的主要方案采用这一方法。",
    "We did not use gradient tracking during training. We use it in validation.",
  ]) verify(true,body,positive);
  const alt="Our method does not use gradient tracking. We compare it to a gradient tracking baseline.";
  verify(true,alt,["本文与使用梯度跟踪的基线比较","We compare with a baseline using gradient tracking"]);
});

test('a proof for one variant does not supply a theorem for an empirical extension',()=>{
  const body="We prove convergence of the synchronous method. Our asynchronous extension shows empirical convergence.";
  for(const quote of [body,"convergence of the synchronous method","asynchronous extension"]) verify(false,body,proof,quote);
  verify(true,body,["文中证明了同步算法收敛","The paper proves convergence for the synchronous algorithm"]);
  verify(true,body,["异步扩展有实验支持","Experiments evaluate the asynchronous method"]);
  verify(false,"我们证明同步算法收敛，而异步算法仅经数值验证。",proof);
  verify(false,"We have not proved convergence of the asynchronous algorithm.",proof);
  verify(false,"The offline algorithm has a convergence guarantee. We simulate online performance.",
    ["在线方法有收敛保证","We prove convergence of the online method"]);
  verify(true,"We prove convergence of both algorithms, synchronous and asynchronous.",proof);
  verify(true,"We prove synchronous convergence. This proof also applies to asynchronous updates.",proof);
  const a="We prove synchronous convergence.", b="Our proof also applies to asynchronous updates.";
  assert.equal(criterion("Find evidence for this statement "+proof[1],a,a,[b]).passed,true);
  assert.equal(criterion("Find evidence for this statement "+proof[1],a,a,["We compare the two algorithms."]).passed,false);
});

test('an ambiguous method citation must specify which result is meant',()=>{
  const mixed="We use gradient tracking. The second method does not use gradient tracking.";
  for(const legacy of [true,false]){
    for(const claim of positive) {
      assert.equal(audit(mixed,"gradient tracking",claim,"","",legacy).clean,false);
      assert.equal(audit(mixed,"gradient tracking","Two variants are compared.",claim,"",legacy).clean,false);
      assert.equal(audit(mixed,"We use gradient tracking.",claim,"","",legacy).clean,true);
    }
  }
});

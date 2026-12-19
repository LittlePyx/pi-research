import test from 'node:test';
import assert from 'node:assert/strict';
import {boundConflict,comparesBoundsOnly} from '../lib/discovery/algorithm-bounds.ts';
import {firstArrivalPriority,orderEvidenceForReview} from '../lib/discovery/query-evidence.ts';
import {checkScopeEvidence,requiredScopeClauses} from '../lib/recommendation-scope.ts';
import {sanitizeEvidenceVerificationDraft} from '../lib/evidence-verification.ts';

const target='Find a space lower bound for approximating maximum matching in streaming.';
const query=['streaming maximum matching approximation lower bound memory'];
const wrong='For norm estimation in streaming, we prove an approximation lower bound on memory and obtain a matching upper bound.';
const right='We prove a space lower bound for maximum matching in streaming and establish a memory trade-off for this approximation.';
const extra=' The proof applies to randomized algorithms and gives explicit constants for the failure probability.';
const item=(id,title,body,group='stream')=>({id,title,abstractText:body+extra,group});
const off=item('norm','Norm estimation in streaming',wrong);
const on=item('graph','Maximum matching in streaming',right);
const use=(items,scope=target,queries=query)=>orderEvidenceForReview(items,scope,queries,p=>p.group).map(p=>p.id);
const cited=(claim,rows)=>boundConflict(rows.join(' '),claim,rows);

test('a comparison of upper and lower bounds alone is not a graph matching result',()=>{
  for (const text of [wrong,'Our nearly matching lower bound settles the question.',
      'We prove matching upper and lower bounds.','We obtain a matching space lower bound for estimation.']){
    assert.equal(comparesBoundsOnly(text),true,text);
    assert(cited('We study maximum matching.',[text]));
    assert(cited('这项工作讨论图匹配问题。',[text]));
    assert(!cited('The bounds are nearly matching.',[text]));
  }
  for(const text of ['We obtain a matching lower bound for perfect matching.',
      'A maximum-weight matching lower bound matches the known upper bound.',
      'We obtain a bound for approximating matchings.','We analyze a maximal matching algorithm.']){
    assert(!comparesBoundsOnly(text),text);
  }
  assert(!boundConflict('For maximum matching we study randomized algorithms. '+wrong,'We study maximum matching.',[wrong]));
});

test('priority can change without changing eligibility, direction, or missing abstract positions',()=>{
  // In an explicit matching lane even selection must not treat
  // “matching upper bound” for norm estimation as a graph result.
  const select=firstArrivalPriority(target,query,'selection');
  assert.equal(select(off).direct,false);
  assert.equal(select(off).statedResult,undefined);
  assert.equal(select(on).direct,true);
  const mixed=firstArrivalPriority(target,[...query,'streaming linear sketch approximation'],'selection');
  assert.equal(mixed(off).direct,true);
  assert.equal(mixed(off).statedResult,undefined);
  assert.equal(firstArrivalPriority(target,query)(off).direct,false);
  assert.equal(firstArrivalPriority(target,query)(on).direct,true);
  const gap={...off,id:'pending',abstractText:''};
  const other={...on,id:'other',group:'independent'};
  const items=[off,gap,other,on];
  assert.deepEqual(use(items),['graph','pending','other','norm']);
  assert.deepEqual(items.map(x=>x.id),['norm','pending','other','graph']);
  assert.deepEqual(use([off,other]),['norm','other']);
  assert.deepEqual(use([off,on],'Find matching lower bounds in streaming.'),['norm','graph']);
  assert.deepEqual(use([off,on],target,[...query,'streaming linear sketch approximation']),['norm','graph']);
  assert.deepEqual(use([off,on],'Find norm estimation. Exclude maximum matching.'),['norm','graph']);
});

test('maximal is distinct from maximum and bilingual excerpts can mention both',()=>{
  assert(cited('We need a maximum matching.',['A maximal matching is obtained.']));
  assert(cited('We need maximal matching.',['The problem is maximum bipartite matching.']));
  assert(cited('研究最大匹配。',['我们给出极大匹配算法。']));
  assert(!cited('研究最大匹配。',['We find a maximal matching.','The next step constructs a maximum matching.']));
  assert(!cited('Compare maximal matching and maximum matching.',['We obtain a maximal matching.']));
});

test('bounds must be about the right resource and the right contribution',()=>{
  assert(cited(target,['Our upper bound now matches their lower bound.']));
  assert(!cited('The paper cites an existing lower bound.',['Our upper bound now matches their lower bound.']));
  assert(!cited(target,['We provide a space lower bound. Our upper bound matches the lower bound.']));
  assert(!cited(target,['We give a lower bound, which implies our upper bound matches the lower bound.']));
  assert(cited(target,['Any such approximation requires many passes over the data.']));
  assert(cited('流式计算的空间下界。',['论文给出了遍数下界。']));
  assert(cited('Find a lower bound on the number of passes.',['We show a space lower bound for p-pass algorithms.']));
  assert(!cited(target,['We present a multi-pass lower bound for streaming.']));
  assert(!cited(target,['We give a pass complexity lower bound.','We separately prove a space lower bound.']));
  assert(!cited('Find a matching lower bound for norm estimation.',[wrong]));
});

test('a shortened quote cannot turn an explicit conflict into a supported criterion',()=>{
  const check=(scope,text,quote)=>{
    const criteria=requiredScopeClauses(scope);
    assert.equal(criteria.length,1);
    const result=checkScopeEvidence(scope,[{criterion:1,evidenceId:'s',quote,verdict:'supported'}],[{id:'s',text}]);
    assert.equal(result.checks.length,1);
    return result;
  };
  const bad=check(target,wrong,'lower bound on memory');
  assert.equal(bad.passed,false);
  assert.match(bad.failures.join(' '),/cited object/);
  assert(check(target,right,'space lower bound').passed);
  assert(!check('要求证明所需内存的下界。','We derive a pass complexity lower bound for the algorithm.','for the algorithm').passed);
});

test('reviewed claims, legacy excerpts and both displayed languages are checked',()=>{
  const quote='lower bound on memory';
  function verify(numbered,claim,draft){
    const link=numbered?{evidenceId:'s'}:{};
    const opts=numbered?{evidenceById:new Map([['s',wrong]]),allowedEvidenceIds:new Set(['s'])}:{};
    return sanitizeEvidenceVerificationDraft({
      verdict:'verified',coverageScore:100,supportedFields:['summary'],
      claimChecks:[{field:'summary',claimExcerpt:claim,verdict:'supported',evidenceQuote:quote,...link}]
    },{allowedFields:['summary'],requiredFields:['summary'],requireAllFields:true,evidenceTexts:[wrong],...opts,factDraft:draft});
  }
  for(const numbered of [false,true]){
    assert(verify(numbered,quote,{summaryEn:'A memory lower bound for norm estimation.'}).clean);
    assert(!verify(numbered,'A result on maximum matching.',{}).clean);
    for(const draft of [{summaryZh:'研究证明了最大匹配的下界。'},{summaryEn:'The result concerns maximum matching.'}]){
      const v=verify(numbered,quote,draft);
      assert.equal(v.verdict,'revise');
      assert.match(v.gateFailures.join(' '),/algorithm or bound/);
    }
  }
});

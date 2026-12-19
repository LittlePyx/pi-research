import assert from 'node:assert/strict';
import test from 'node:test';
import {checkScopeEvidence,requiredScopeClauses,reconstructionSpan} from '../lib/recommendation-scope.ts';
import {abstractEvidenceUnits} from '../lib/evidence-verification.ts';
import {sharedCacheScope} from '../lib/discovery/scope-concepts.ts';

const scope={
 math:'Use randomized block Krylov for low-rank approximation and prove a relative error bound or convergence guarantee.',
 climate:'找用树轮宽度或木材密度重建过去千年夏季气温的论文；排除模拟。',
 quantum:'要求超导微波腔中玻色码的实际纠错实验，并比较逻辑比特的寿命或错误率。',
 infoAny:'要求多个用户通过共享广播链路访问文件，证明缓存容量与最坏情况传输负载的界。',
 info:'要求多个用户通过共享广播链路访问文件，证明缓存容量与最坏情况传输负载的可达界。'
};
function assess(topic,text,phrases=[text.slice(0,24)],override=checks=>checks) {
 const title={math:'Randomized block Krylov methods for low-rank approximation',climate:'Tree-ring reconstruction of summer temperatures',info:'Coded caching',infoAny:'Coded caching',quantum:'Quantum error correction'}[topic];
 const units=abstractEvidenceUnits(text,{complete:true});
 const [primary,...additionalEvidence]=phrases.map(quote=>({quote,evidenceId:units.find(u=>u.text.includes(quote))?.id}));
 const checks=requiredScopeClauses(scope[topic]).map((_,i)=>({criterion:i+1,verdict:'supported',...primary,additionalEvidence}));
 assert.ok(checks.length);
 return checkScopeEvidence(scope[topic],override(checks),units,title);
}
const first='We apply randomized block Krylov to low-rank approximation.';
const bound='We establish a relative-error guarantee for the computed approximation.';
test('a quote does not establish other sentences of the same unit',()=>{
 const text=first+' '+bound;
 assert.equal(assess('math',text,[first]).passed,false);
 assert.equal(assess('math',text,[first,bound]).passed,true);
 assert.equal(assess('math',text,[first,'inaccurate quote']).passed,false);
 assert.equal(assess('math',text,[first,bound],checks=>[...checks,checks[0]]).passed,false);
 assert.equal(assess('math',text,[first,bound],checks=>checks.map(c=>({...c,additionalEvidence:'claimed'}))).passed,false);
});
test('random perturbation is not initialization and a prior or empirical bound is not a result',()=>{
 for(const method of ['We study block Krylov with random perturbations of the input matrix.','Previous work uses randomized block Krylov.']) {
  assert.equal(assess('math',method+' '+bound,[method,bound]).passed,false);
 }
 for(const claim of ['We cannot establish a relative error bound.','Numerically we observe convergence rates.','Prior work established a relative error bound.','We prove an absolute error bound.']) {
  assert.equal(assess('math',first+' '+claim,[first,claim]).passed,false,claim);
 }
});

test('a delivery region or research goal alone cannot prove achievability',()=>{
  const link='The server broadcasts one transmission over the shared link for users with cache memory.';
  const definition='We call a memory-load pair achievable if decoding succeeds for every demand vector.';
  const bound='We prove a new converse bound on the optimal transmission load.';
  const examples=[
    definition,
    'A memory-load pair is achievable if every demand vector can be served.',
    'An achievable worst-case rate is defined as the maximum over all user demands.',
    'We define an achievable worst-case delivery rate over all possible demands.',
    'We study achievable worst-case delivery rates.',
    'Our work concerns worst-case delivery rate bounds.',
    'An achievable worst-case delivery rate is a number satisfying all requests.',
    'A memory-rate pair is termed achievable provided that all demands are served.',
    'This section presents the definition of achievable rate for all user demands.',
    'This paper reports prior bounds for worst-case delivery.',
    'We give the definition of the optimal worst-case transmission load.',
    '我们研究最坏传输负载的上界。',
    'Definition 2. A rate is said to be achievable when every demand is served.',
    'The worst-case delivery load is upper bounded by one in the definition of achievability.',
    'Our objective is to minimize worst-case delivery load. We prove an achievable rate for one popular request.',
    'The goal is to prove a worst-case transmission bound. We show achievability for a single demand.',
    'We aim to bound the peak rate. A rate of one is achievable for only one demand vector.',
    '若能服务所有请求，则称这一内存与最坏传输负载对为可达。',
    '最坏传输负载的可达界定义为所有请求中的最大值。',
  ];
  for (const claim of examples) {
    assert.equal(assess('info',link+' '+claim,[link,claim]).passed,false,claim);
  }
  for (const claim of [
    'Our scheme achieves a peak transmission rate of one for any demand vector.',
    'We show that the following memory-load points are achievable for all demands.',
    'We prove a worst-case rate upper bound for any cache memory size.',
    'We derive a tighter worst-case rate upper bound than the existing bounds on the transmission load.',
    'We prove the worst-case delivery rate is achievable by our placement scheme.',
    'Theorem 2. The optimal worst-case load under uncoded placement is at most two.',
    '我们证明该方案的最坏传输负载上界为二。',
  ]) assert.equal(assess('info',link+' '+claim,[link,claim]).passed,true,claim);
  // Preserve the positive cases for an unspecified bound. Neither a
  // converse plus a definition nor an unnamed direction proves achievability.
  const tighter='We derive a tighter worst-case rate bound than the existing bounds on the transmission load.';
  for(const phrases of [[link,definition,bound],[link,tighter]]){
    assert.equal(assess('infoAny',phrases.join(' '),phrases).passed,true);
    assert.equal(assess('info',phrases.join(' '),phrases).passed,false);
  }
  assert.equal(assess('info',[link,definition,bound].join(' '),[link,definition]).passed,false);
});

test('a delivery formula must be quoted at its own outcome, not a hypothesis or a delimiter',()=>{
  const title='Coded caching with an optimal load';
  const passage=String.raw`Theorem 1 (Optimal load for the placement) For \(N\geq K\), the optimal load-memory tradeoff points are \((M,R)=\left(i,\frac{1}{i}\right)\) for each positive index.`;
  const rows=[
    {id:'m',text:'The server provides the requested files to users with cache memory over one shared link.'},
    {id:'r',text:'We call a memory-load pair achievable if decoding succeeds for every demand vector.'},
    {id:'t',text:passage,sourceUrl:'https://arxiv.org/html/2412.01123#thm1'},
    {id:'other',text:passage.replace('Theorem 1','Theorem 2'),sourceUrl:'https://arxiv.org/html/2412.01123#thm2'},
  ];
  const cite=(quote,id='t')=>({quote,evidenceId:id});
  const setting=rows.slice(0,2).map(r=>cite(r.text,r.id));
  const check=(additional,expected)=>{
    const refs=[...setting,...additional];
    for(let seed=0;seed<refs.length;seed++){
      const [main,...additionalEvidence]=[...refs.slice(seed),...refs.slice(0,seed)];
      const checks=requiredScopeClauses(scope.info).map((_,i)=>({criterion:i+1,verdict:'supported',...main,additionalEvidence}));
      const r=checkScopeEvidence(scope.info,checks,rows,title);
      assert.equal(r.checks.length,checks.length,'quotes must exist at unique locations');
      assert.equal(r.passed,expected,JSON.stringify(additional));
    }
  };
  const end=passage.indexOf('points are')+'points are'.length;
  const left=cite(passage.slice(0,end)),right=cite(passage.slice(passage.indexOf('load-memory')));
  check([left,right],true);
  check([right,left],true);
  check([left],false);
  check([left,cite(right.quote,'other')],false);
  check([left,cite(passage.slice(passage.indexOf('=')+1))],false);
  for(const q of [String.raw`\(N\geq K\)`,String.raw`\left(i,\frac`,'Optimal load','points are'])check([cite(q)],false);
});
test('climate reconstruction dates must apply to the requested result',()=>{
 const good='Our annual tree-ring width reconstruction of summer temperature covers 880–2019 CE.';
 assert.equal(assess('climate',good).passed,true);
 for(const text of [
  'Our summer temperature reconstruction covers 1190-2019 CE using tree-ring width chronologies calibrated for 800-2019.',
  'We reconstruct summer temperatures using tree-ring width. Our chronology spans 700-2019 CE.',
  'Previous work reconstructed summer temperatures from tree-ring widths from 780 to 2019 CE.',
  'Our summer temperature reconstruction from 800 to 2019 CE uses tree-ring isotopes.'
 ]) assert.equal(assess('climate',text,[text]).passed,false,text);
 assert.equal(reconstructionSpan('Our summer temperature reconstruction for the last millennium covers 1450 to 2012.'),563);
});
test('quantum results require physical correction and an unconditional comparison',()=>{
 const setup='We implement bosonic quantum error correction on a logical qubit in a superconducting microwave cavity.';
 const outcome='We measured a logical lifetime gain of 12% over the unprotected qubit.';
 assert.equal(assess('quantum',setup+' '+outcome,[setup,outcome]).passed,true);
 for(const result of ['With experimentally realistic simulations we demonstrate a logical lifetime gain of 20%.','After postselection we measured a logical lifetime gain of 20%.','The lifetime can be extended by a factor of two.','We measure a physical qubit lifetime.']) {
   assert.equal(assess('quantum',setup+' '+result,[setup,result]).passed,false,result);
 }
 const onlyAncilla='We implement bosonic quantum error correction in a microwave cavity using a superconducting ancilla qubit.';
 assert.equal(assess('quantum',onlyAncilla+' '+outcome,[onlyAncilla,outcome]).passed,false);
 const withoutBand=setup.replace('microwave ','');
 for(const control of ['The ancilla is driven by microwave pulses.','The transmon transition frequency is 7 GHz.']) {
   assert.equal(assess('quantum',[withoutBand,outcome,control].join(' '),[withoutBand,outcome,control]).passed,false);
 }
 const frequency='The storage mode frequency is 6.25 GHz.';
 assert.equal(assess('quantum',[withoutBand,outcome,frequency].join(' '),[withoutBand,outcome,frequency]).passed,true);
 const physical='We measured a physical qubit lifetime gain of 14%.';
 assert.equal(assess('quantum',setup+' '+physical,[setup,physical]).passed,false);
});
test('link, storage and a proven peak load must co-occur',()=>{
 assert.equal(sharedCacheScope(scope.info),true);
 const setting='Users with cache memory receive files over one shared link.';
 const result='Our coded caching scheme achieves a worst-case delivery rate of at most two.';
 assert.equal(assess('info',setting+' '+result,[setting,result]).passed,true);
 for(const text of [
  setting+' We prove an achievable average rate, leaving the worst-case rate open.',
  'Local users with cache memory use orthogonal local broadcasts. '+result,
  setting+' We study the worst-case rate by simulation.',
  setting+' We aim to reduce worst-case load. Our simulations achieve small average rates.',
  setting+' It was proved in [2] that the earlier scheme achieves the optimal worst-case rate.',
  setting+' We aim to achieve a lower worst-case load while meeting all demands. We compare two caching schemes.',
  setting+' Our study does not provide an achievable bound for worst-case delivery.',
  setting+' We achieve a smaller expected rate. The worst-case load remains open.'
 ]) assert.equal(assess('info',text,[text]).passed,false,text);
 const definition='The worst-case transmission load is defined as the maximum over all demands.';
 const finding='We prove that our scheme achieves the optimal transmission load within a constant factor.';
 assert.equal(assess('info',[setting,definition,finding].join(' '),[setting,definition,finding]).passed,true);
 const peak='The number of worst-case transmitted files (a.k.a. delivery load) is minimized.';
 assert.equal(assess('info',[setting,peak,finding].join(' '),[setting,peak,finding]).passed,true);
});
test('terse methods keep the primary outcome check even without numbered clauses',()=>{
 assert.equal(checkScopeEvidence('Krylov low-rank approximation',[],[{id:'1',text:'We solve sparse linear systems.'}],'Krylov solvers').passed,false);
});
test('exact words in a denial or open question cannot supply a required condition',()=>{
 const cases=[
  ['math','We do not use randomized block Krylov. We give a relative error bound.'],
  ['math',first+' The relative error bound remains unproven.'],
  ['math',first+' A relative error bound was not obtained.'],
  ['info','We do not assume a shared broadcast link. Users have cache memory. We prove a worst-case rate bound.'],
  ['info','We serve users with cache memory over a shared link. The worst-case delivery rate bound is still unknown.'],
  ['climate','We reconstruct rainfall from 810 to 2010 CE using tree-ring widths. Local summer temperatures also affect growth.'],
  ['climate','We reconstruct summer temperature from 810 to 2010 CE using isotopes, not tree-ring widths.'],
  ['quantum','We measured a logical lifetime gain of 20% in a superconducting microwave cavity without performing bosonic error correction on the logical qubit.'],
  ['quantum','We implement bosonic quantum error correction on a logical qubit in a superconducting microwave cavity. A logical lifetime gain of 20% is predicted.']
 ];
 for(const [topic,text] of cases) assert.equal(assess(topic,text,[text]).passed,false,text);
});
test('a measured null effect is a valid comparison and an expectation can be proved',()=>{
 const q='We implement bosonic quantum error correction on a logical qubit in a superconducting microwave cavity. Compared with unprotected storage, we measured no improvement in logical lifetime.';
 assert.equal(assess('quantum',q,[q]).passed,true);
 const proof=first+' We prove a relative error bound for the expected squared loss.';
 assert.equal(assess('math',proof,[proof]).passed,true);
});
test('undetected features and explicitly disclaimed detections do not meet significance cutoffs',()=>{
 const request='找实际检出 CO2 且至少 5 sigma 的研究。';
 for(const text of ['We do not claim a detection of CO2 at 8 sigma.', 'We report that CO2 is undetected at 8 sigma.']){
   const unit={id:'a',text};
   const check={criterion:1,verdict:'supported',evidenceId:'a',quote:text};
   assert.equal(checkScopeEvidence(request,[check],[unit]).passed,false);
 }
});

import {test} from 'node:test';
import assert from 'node:assert/strict';
import {checkScopeEvidence,requiredScopeClauses} from '../lib/recommendation-scope.ts';

// Constructed statements. Give even mismatched citations a positive model
// verdict, then require the evidence check to detect the mismatch on its own.
function check(query,title,statements,links) {
  const units=statements.map((text,i)=>({id:'abstract:'+i,text}));
  const clauses=requiredScopeClauses(query);
  // The last clause is an exclusion. Cite both statements for that check.
  if(links){
    assert.equal(clauses.length,links.length+1,query);
    assert.match(clauses.at(-1),/排除/);
  }
  const checks=clauses.map((_,i)=>{
    const [main,...additionalEvidence]=(links?.[i]||units.map((_,j)=>j)).map(j=>({quote:units[j].text,evidenceId:units[j].id}));
    return {criterion:i+1,verdict:'supported',...main,additionalEvidence};
  });
  return checkScopeEvidence(query,checks,units,title);
}

const examples=[
  {
    query:'找用随机块 Krylov 子空间计算截断 SVD 或低秩矩阵近似，并给出相对误差或收敛保证的论文；排除只解线性方程组的 Krylov 方法。',
    title:'Block Krylov iteration for low-rank approximation',
    method:'We use randomized block Krylov iteration to compute a rank-k approximation.',
    result:'We prove a relative error bound for the rank-k approximation.',
    missingMethod:'We compare against randomized block Krylov for low-rank approximation.',
    missingResult:[
      'A theorem of Smith gives a relative error bound for a competing method.',
      'Our numerical results show that relative error is small.',
      'Our proof of a relative error bound contains a gap.',
      'We prove that a relative error bound cannot hold.',
    ]
  },
  {
    query:'找多个用户通过一条共享广播链路访问文件时，证明缓存内存与最坏情况传输负载之间可达界或逆界的论文；排除只做边缘缓存仿真或只求私有信息检索容量。',
    title:'Coded caching over broadcast networks',
    method:'Users with cache memory receive files over one shared broadcast link.',
    result:'We prove an achievable worst-case delivery rate for the coded caching scheme.',
    missingMethod:'Cache users communicate over separate links instead of a shared broadcast link.',
    missingResult:[
      'Our scheme has an optimal average transmission rate. The peak load is still unknown.',
      'We report simulation results for the worst-case achievable rate.',
      'We conjecture that the optimal worst-case transmission load equals one.',
      'No achievable bound on the worst-case transmission load was obtained.',
    ]
  }
];

for(const {query,title,method,result,missingMethod,missingResult} of examples){
  test(title+' requires support for each condition, even if the union of quotes is correct',()=>{
    const verdict=(a,b,links=[[0],[1]])=>check(query,title,[a,b],links).passed;
    assert.equal(verdict(method,result),true);
    assert.equal(verdict(method,result,[[1],[0]]),false);
    assert.equal(verdict(method,result,[[1,0],[0,1]]),true);
    assert.equal(verdict(missingMethod,result),false);
    for(const evidence of missingResult)assert.equal(verdict(method,evidence),false,evidence);
  });
}

test('the comparison must cite the intervention and the measured logical outcome, even for a negative result',()=>{
  const query='找把逻辑量子比特编码在超导微波腔的振子态中，并通过实际纠错实验比较逻辑存储寿命或错误率的论文；排除纯理论和仅用物理超导比特的表面码。';
  const title='Quantum error correction of a logical qubit';
  const method='We implement bosonic quantum error correction on a logical qubit stored in a superconducting microwave cavity.';
  const result='We measured a logical qubit lifetime gain of 20% relative to the unprotected state.';
  const verdict=(statement,links=[[0],[0,1]])=>check(query,title,[method,statement],links).passed;
  assert.equal(verdict(result),true);
  assert.equal(verdict(result,[[0],[1]]),false);
  assert.equal(verdict('We compared logical error rates before and after correction and found no improvement.'),true);
  assert.equal(verdict('We measured an increase of 12% in the logical error rate after correction.'),true);
  for(const evidence of [
    'We measured a 12% improvement in the lifetime of the readout resonator.',
    'Discarding runs with errors, we measured a logical lifetime gain of 20%.',
    'Our projected improvement in the logical lifetime is 15%.',
    'We demonstrate higher fidelity at a single time without measuring a logical error rate.',
  ])assert.equal(verdict(evidence),false,evidence);
});

test('the time span is for the reconstructed variable, not the input chronology, validation or another season',()=>{
  const query='找利用定年的树轮宽度或木材密度序列定量重建北半球或其区域过去千年夏季气温的原始研究；排除只做干旱或降水重建、无树轮的模拟。';
  const title='Tree-ring reconstruction of summer temperatures';
  const verdict=statement=>check(query,title,[statement]).passed;
  assert.equal(verdict('We reconstruct Northern Hemisphere summer temperatures for 1001-2000 CE using annually dated tree-ring widths.'),true);
  for(const evidence of [
    'Our summer temperature reconstruction covers 1600-2000 CE, using tree-ring width series from 790-2000 CE.',
    'We reconstruct spring temperature from 800 to 2000 using tree-ring width, and summer temperature only after 1800.',
    'Our tree-ring width reconstruction of summer temperature spans 1022-2020 CE.',
    'We compare our 800-2000 CE summer temperature reconstruction with tree-ring widths used only for independent validation.',
    'Our 800-2000 reconstruction of summer temperature uses simulated tree-ring widths.'
  ])assert.equal(verdict(evidence),false,evidence);
});

test('a detection must meet its own threshold and polarity across languages and ordered lists',()=>{
  const detect='找 H2O 检出显著性至少 5σ 的论文。';
  const studies=[
    [detect,'We detect H2O and CO at 5σ and 2σ, respectively.',true],
    [detect,'We detect H2O and CO at 2σ and 5σ, respectively.',false],
    [detect,'We report an H2O signal at 3σ relative to a 6σ selection cut.',false],
    [detect,'We report a 6σ detection of H2O in the control sample only.',false],
    [detect,'We detect H2O at 4 to 7σ.',false],
    [detect,'We detect H2O at 5.0 to 5.4σ.',true],
    [detect,'We detect CO near the H2O band at 6σ.',false],
    [detect,'We detected a blend of CO and H2O at 6σ.',false],
    [detect,'We used H2O as a template to measure CO at 5σ.',false],
    [detect,'We injected H2O at 7σ to measure its recovery.',false],
    [detect,'No significant H2O was found at 6σ.',false],
    [detect,'The detection of H2O as claimed in the literature is at 7σ.',false],
    [detect,'我们以 5σ 的显著性检出 H₂O，未检出 CO。',true],
    ['Find papers with a water vapor detection at least 5σ.','We detect CO at 5.2σ and H2O at 2σ in the measured spectra.',false],
    ['Find papers with a detection of water vapour at least 5σ.','We detect H2O at 5.2σ and CO at 2σ in the measured spectra.',true],
    ['Find studies reporting a non-detection of H2O.','We did not attempt to detect H2O.',false],
    ['Find studies reporting a non-detection of H2O.','We find no evidence for CO but we detect H2O.',false],
    ['找检出 CH4 和 CO2 显著性都至少 5σ 的论文。','Methane and carbon dioxide were detected at 5 and 7 sigma respectively.',true],
    ['找检出 CH4 和 CO2 显著性都至少 5σ 的论文。','Methane and carbon dioxide were detected at 4 and 7 sigma respectively.',false],
    ['找未检出 H2O 且以至少 5σ 检出 CO 的论文。','We do not detect H2O, but detect CO at 5.2σ.',true],
    ['找未检出 H2O 且以至少 5σ 检出 CO 的论文。','We do not detect CO, but detect H2O at 5.2σ.',false],
  ];
  for(const [query,statement,expected] of studies){
    const verdict=check(query,'Empirical study',[statement]);
    assert.equal(verdict.passed,expected,query+' / '+statement);
  }
});

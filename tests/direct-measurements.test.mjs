import {test} from 'node:test';
import assert from 'node:assert/strict';
import {directMeasurementGaps} from '../lib/direct-measurement.ts';
import {checkScopeEvidence,requiredScopeClauses} from '../lib/recommendation-scope.ts';

const s='找在透射光谱中检出 H2O 且至少 5σ 的论文', g='找在训练中完全未见的图上实测归纳式节点分类性能的论文';
const trials=[
 [s,'We detected H₂O at 6.2σ.',1],
 [s,'We detected H$_{2}$O (5.0 sigma).',1],
 [s,'The detection of H2O is significant at 3σ.',0],
 [s,'We detect H2O (3σ) and NH3 (8.2σ).',0],
 [s,'We measure NH3 (6σ), CO (7σ), H2O (5σ).',1],
 [s,'We detect H2O (3σ) plus NH3 (8σ).',0],
 [s,'We detect H2O and NH3 at 7σ.',0],
 [s,'We report a 5σ detection of H2O.',1],
 [s,'We report H2O at a confidence level of 5.1σ.',1],
 [s,'We report the expected detection of H2O at 5.1σ.',0],
 [s,'We failed to detect H2O at 5σ.',0],
 [s,'We detect H2O at <6σ.',0],
 [s,'We detect H2O at 7σ in simulations.',0],
 [s,'We simulated H2O lines. We measured H2O at 7σ.',1],
 [s,'We detect weak lines consistent with H2O at 5σ, although the H2O identification is not significant.',0],
 [s,'We report a 7σ non-detection of H2O, which is not detected even at 5σ.',0],
 [s,'We find H2O at 5σ.',1],
 [s,'We detect H2O (5 sigma) using a high-resolution spectrum.',1],
 [s.replace('至少','超过'),'We detect H2O at 5σ.',0],
 [s.replace('至少','超过'),'We detect H2O at 5.5σ.',1],
 [s.replace('至少','超过'),'We detect H2O at 4.9σ.',0],
 [s.replace('至少','达到'),'We detect H2O at 4.9σ.',0],
 [s.replace('H2O','CO'),'We detect CO2 at 9σ.',0],
 [s.replace('H2O','CO'),'We detect H2O (7σ) and CO (5σ).',1],
 [s.replace('检出','未检出'),'We do not detect H2O at 5σ.',1],
 ['找检测到 SO2 的光谱观测','We do not detect SO2.',0],
 ['找检测到 SO2 的光谱观测','We examine whether SO2 is detected.',0],
 ['找检测到 SO2 的光谱观测','We detect SO2.',1],
 ['找检测到 SO2 的光谱观测','We report SO2 as an upper limit.',0],
 ['Find studies with a detection of CO at least 6 sigma','We detect CO at 4 sigma.',0],
 ['Find studies that detect H2O above 4 sigma','We detect H2O at 4 sigma.',0],
 ['Find studies that detect H2O above 4 sigma','We detect H2O at 5 sigma.',1],
 ['找在独立数据中检出 SO2 或 CO2 且显著性至少 5σ 的研究。','We detect NH3 at 7σ.',0],
 ['找在独立数据中检出 SO2 或 CO2 且显著性至少 5σ 的研究。','We measure CO2 at 7σ.',1],
 ['找在独立数据中检出 SO2 和 CO2 且显著性至少 5σ 的研究。','We measure SO2 at 7σ.',0],
 [g,'We test only on unseen nodes in graphs used for training.',0],
 // Distinguish a claim of generalization from a documented evaluation.
 [g,'Our network generalizes to completely unseen graphs.',0],
 ['找能推广到训练中未见过的图的模型。','Our network generalizes to completely unseen graphs.',1],
 [g,'We evaluated node classification accuracy on completely unseen graphs.',1],
 [g,'We plan to test on completely unseen graphs.',0],
 [g,'We test on training graphs and discuss generalization to unseen graphs.',0],
 [g,'We test unseen nodes, not unseen graphs.',0],
 ['Find evaluations on graphs not seen during training.','We evaluated on unseen nodes in one training graph.',0],
 ['Find evaluations on graphs not seen during training.','We evaluate on graphs that were not seen during training.',1],
 [g,'Our network is not evaluated on unseen graphs.',0],
 [g,'Future work will test unseen graphs.',0],
 [g,'We evaluated our model on graphs not seen during training.',1],
 [g,'We evaluate on a held-out graph.',1],
 [g,'We held out test nodes. Training and test graphs overlap.',0],
 [g,'我们在训练集未见过的图上进行评估。',1],
 [g,'我们没有在未见过的图上评估分类性能。',0],
 ['找用代理方法实现大规模图表示学习的论文。','We use scalable methods.',1],
 ['找使用 JWST 研究行星大气的光谱分析','We analyse JWST observations.',1],
];

test('measurements retain the requested target, threshold, polarity and separation at test time',()=>{
 for (const [scope,facts,expected] of trials) {
   assert.equal(!directMeasurementGaps(scope,facts,facts).length,!!expected,scope+' / '+facts);
 }
});

test('background, a different signal and unseen nodes do not substitute for direct cited results',()=>{
 const read=(scope,abstract,quote)=>checkScopeEvidence(scope,
   requiredScopeClauses(scope).map((_,i)=>({criterion:i+1,verdict:'supported',evidenceId:'abstract:1',quote})),
   [{id:'abstract:1',text:abstract}],'Observation');
 const abstract="We study spectra. We measured H2O at 5.1σ. We detect NH3 at 7σ.";
 assert.equal(read(s,abstract,'We study spectra').passed,false);
 assert.equal(read(s,abstract,'We detect NH3').passed,false);
 assert.equal(read(s,abstract,'H2O at 5.1σ').passed,true);
 const article='We evaluate unseen nodes from the training graph. We also test on unseen graphs.';
 assert.equal(read(g,article,'unseen nodes').passed,false);
 assert.equal(read(g,article,'on unseen graphs').passed,true);
 assert.deepEqual(directMeasurementGaps('Studies of unseen galaxies','A large sample',''),[]);
 assert.deepEqual(directMeasurementGaps('找对光谱进行无监督分类的论文','No detection of CO2','No detection of CO2'),[]);
});

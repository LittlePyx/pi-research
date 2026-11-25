import test from 'node:test';
import assert from 'node:assert/strict';
import { researchSourcePlan, normalizeSourceTitle, mergeSourceTitles, sourcePlanIssn } from '../lib/research-source-plan.ts';
import { rankedSourceCandidates, rankResearchSources } from '../lib/research-source-model.ts';
import { publicResearchMemory } from '../lib/research-memory-view.ts';

test('quantum timing uses a focused source set rather than high-energy physics and keeps its named scope', () => {
  for (const [name, description] of [['量子时钟同步','quantum communication and quantum metrology'], ['Quantum clock synchronization','entanglement and time transfer']]) {
    const plan = researchSourcePlan(name, description);
    assert.equal(plan.directionKey, 'quantum_timing');
    assert.ok(plan.defaultVenues.includes('Optics Letters'));
    assert.ok(plan.defaultVenues.includes('Metrologia'));
    assert.ok(!plan.defaultVenues.includes('Journal of High Energy Physics'));
    assert.ok(plan.suggestions.every(s => s.scopeUrl?.startsWith('https://') && s.reasonZh && s.reasonEn));
  }
  assert.notEqual(researchSourcePlan('Classical clock synchronization', 'network clock synchronization').directionKey, 'quantum_timing');
  assert.equal(researchSourcePlan('未知方向', '尚未提供具体问题').specificity, 'broad');
  assert.equal(normalizeSourceTitle('Quantum Science & Technology'), normalizeSourceTitle('Quantum Science and Technology'));
});

test('information theory and optimal transport retain field supplements and disclose matching terms', () => {
  const plan = researchSourcePlan('高斯率失真', 'information theory');
  assert.equal(plan.directionKey, 'rate_distortion'); assert.equal(plan.defaultVenues[0], 'IEEE Transactions on Information Theory');
  assert.ok(plan.matchedTerms.includes('率失真')); assert.ok(plan.suggestions.some(s => s.role === 'support'));
  assert.equal(researchSourcePlan('最优传输与泛函不等式', '').defaultVenues[0], 'Communications on Pure and Applied Mathematics');
});

test('a quantum experimental space combines network, memory and timing rather than dropping core journals', () => {
  const plan=researchSourcePlan('量子物理实验','关注量子网络、量子通信、量子存储、时钟同步、量子纠缠和量子互联');
  assert.deepEqual(plan.defaultVenues.slice(0,5),['Nature Physics','Nature Communications','Science Advances','Optica','Physical Review Letters']);
  assert.ok(['PRX Quantum','Optica Quantum','Nature Photonics','Metrologia','Quantum Science and Technology'].every(title=>plan.defaultVenues.includes(title)));
  assert.deepEqual(plan.defaultVenues,plan.suggestions.map(source=>source.title));
  assert.equal(sourcePlanIssn('Optica'),'2334-2536');
  assert.equal(sourcePlanIssn('Optica Quantum'),'2837-6714');
  assert.deepEqual(mergeSourceTitles(['Custom Journal','PRL'],['Physical Review Letters','Optica','Optica Quantum']),['Custom Journal','Physical Review Letters','Optica','Optica Quantum']);
});

test('model ranking only uses supplied journals and evidence belonging to the same journal', async () => {
  const plan = researchSourcePlan('量子网络实验', '研究远程量子存储');
  const papers = [{id:'from-optica',title:'Relevant experiment in Optica',venue:'Optica',recommended:1}];
  const sources=rankedSourceCandidates(plan,papers).map(([,source])=>source);
  const optica=sources.findIndex(source=>source.title==='Optica')+1;
  const opticaQuantum=sources.findIndex(source=>source.title==='Optica Quantum')+1;
  const reason={reasonZh:'核对量子光源和链路。',reasonEn:'Compare quantum light sources and links.'};
  const ranked=await rankResearchSources({apiKey:'test',model:'deepseek-flash'},{name:'量子网络',description:'实验',question:''},sources,papers,new AbortController().signal,
    async (_url, options)=>{
      const input=JSON.parse(JSON.parse(options.body).messages[1].content);
      assert.equal(input.candidates.find(row=>row.id===optica).papers[0].id,'from-optica');
      return Response.json({choices:[{finish_reason:'stop',message:{content:JSON.stringify({sources:[
        {id:999,...reason}, {id:opticaQuantum,...reason,paperId:'from-optica'}, {id:optica,...reason,paperId:'from-optica',issn:'fake'}, {id:optica,...reason},
      ]})}}]});
    });
  assert.deepEqual(ranked.map(row=>[row.title,row.paperId,row.issn]),[['Optica Quantum',undefined,'2837-6714'],['Optica','from-optica','2334-2536']]);
});

test('changed reading notes never display previous model deductions as current memory', async () => {
  const note='Original note about a timing assumption';
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(note)))).map(n=>n.toString(16).padStart(2,'0')).join('');
  const row={paperId:'p',title:'Fixture',venue:'Fixture',note,updatedAt:'2026-09-16',readingStatus:'reading',analysisStatus:'ready',noteHash:hash,takeawayZh:'隔离总结',methodsZh:'["测试方法"]',questionsZh:'["测试问题"]'};
  assert.equal((await publicResearchMemory(row)).status,'ready');
  const stale=await publicResearchMemory({...row,note:'Corrected note'});
  assert.equal(stale.status,'stale'); assert.equal(stale.note,'Corrected note'); assert.equal(stale.takeawayZh,''); assert.deepEqual(stale.methodsZh,[]);
  assert.equal((await publicResearchMemory({...row,analysisStatus:null,noteHash:null})).status,'pending');
});

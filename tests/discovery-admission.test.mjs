import test from 'node:test';
import assert from 'node:assert/strict';
import {discoveryAdmission,parseTopicRules,positiveResearchScope} from '../lib/discovery/admission.ts';

const paper = (title,abstractText='') => ({title,abstractText});
test('topic admission needs positive paper evidence, including titles without abstracts', () => {
  const rules=parseTopicRules([{subject:['exoplanet','sub-Neptune','系外行星','TOI'],focus:['radial velocity','HARPS-N','density','径向速度']}]);
  const admit=discoveryAdmission('TESS 行星质量测量','关注行星实测。排除只讨论仪器的研究。',[],rules);
  for(const title of ['建筑工程材料质量检测要点及检测质量控制策略研究','城市地铁径向客流的检测研究','Stellar density from seismology'])assert.equal(admit(paper(title)),false);
  assert.equal(admit(paper('A high-density sub-Neptune orbiting a nearby star')),true);
  assert.equal(admit(paper('系外行星的地面径向速度实测')),true);
  assert.equal(admit(paper('TOI-123 b','We quantified its mass through a radial-velocity campaign.')),true);
  assert.equal(admit(paper('Concrete quality measurements','')),false);
});
test('alternative research directions remain independent and a journal name cannot admit a paper',()=>{
  const rules=parseTopicRules([{subject:['glass fiber'],focus:['thermal conductivity']},{subject:['polymer'],focus:['compressibility']}]);
  const admit=discoveryAdmission('Materials','',[],rules);
  assert.equal(admit(paper('Thermal conductivity of glass fibers')),true);
  assert.equal(admit(paper('A method for measuring polymer compressibility')),true);
  assert.equal(admit({...paper('Thermal conductivity of concrete'),venue:'Glass fiber journal',relevanceScore:999,query:'glass fiber'}),false);
  assert.equal(admit(paper('Thermal conductivity of polymers')),false);
});
test('offline plans use positive multilingual concepts and omit excluded instructions',()=>{
  const description='关注钙钛矿太阳能电池的界面钝化。排除仅涉及混凝土强度的研究。';
  assert.ok(!positiveResearchScope(description).includes('混凝土'));
  const admit=discoveryAdmission('界面钝化',description,['perovskite solar interface passivation']);
  assert.equal(admit(paper('钙钛矿太阳能电池的界面钝化')),true);
  assert.equal(admit(paper('Interface passivation in perovskite solar cells')),true);
  assert.equal(admit(paper('混凝土强度研究')),false);
  assert.equal(discoveryAdmission('单细胞','仅考虑单细胞',[])(paper('单细胞空间测序')),true);
  assert.deepEqual(parseTopicRules([{subject:['study'],focus:[]},{subject:['polymer'],focus:['study']}]),[]);
});

test('an explicitly required observing context is separate from the object and measurement',()=>{
  const rules=parseTopicRules([{subject:['exoplanet','sub-Neptune'],focus:['radial velocity','planetary mass'],context:['TESS','TOI']}]);
  const admit=discoveryAdmission('TESS exoplanets','', ['radial velocity planetary mass exoplanet'],rules);
  assert.equal(admit(paper('Radial velocity and planetary mass of an exoplanet detected by K2')),false);
  assert.equal(admit(paper('Stellar radial velocity measurements from TESS')),false);
  assert.equal(admit(paper('A sub-Neptune detected by TESS','We estimated its planetary mass')),true);
});

test('instrument expansions and host modifiers cannot substitute for the studied object',()=>{
  const rules=parseTopicRules([{subject:['planet','exoplanet','TESS','sub-Neptune'],focus:['radial velocity','mass'],context:['TESS']}]);
  const admit=discoveryAdmission('TESS planet masses','',['TESS ground based radial velocity planet mass'],rules);
  const observing='We used the Transiting Exoplanet Survey Satellite (TESS) and High Accuracy Radial velocity Planet Searcher (HARPSpol).';
  assert.equal(admit(paper('Stellar magnetic braking',observing+' We determined the mass of the exoplanet host star.')),false);
  assert.equal(admit(paper('Stellar magnetic braking',observing+' We determined the mass of the planet-hosting star.')),false);
  assert.equal(admit(paper('Asteroseismology of a nearby star',observing+' We also used radial velocities to measure the mass of its planet.')),true);
  assert.equal(admit(paper('Mass of an orbiting sub-Neptune',observing)),true);
  const narrow=discoveryAdmission('TESS planets','',['TESS transiting planet mass ground radial velocity'],parseTopicRules([{subject:['sub-Neptune'],focus:['RV mass measurement'],context:['TESS']}]));
  assert.equal(narrow(paper('Dense sub-Neptune in a nearby system','TESS discovered the transiting planet. Ground-based radial velocity data constrain its mass.')),true);
});

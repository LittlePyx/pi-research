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

test('a concrete planet class supplies object evidence even when the planner names only the broad class',()=>{
  const admit=discoveryAdmission('','',[],parseTopicRules([{subject:['exoplanet','transiting planet'],focus:['bulk density'],context:['TESS']}]));
  assert.equal(admit(paper('A sub-Neptune and a super-Jovian in a binary','TESS detected the inner planet. The measured bulk density requires a volatile envelope.')),true);
  assert.equal(admit(paper('Mass and bulk density of a meteorite','TESS photometry')),false);
  assert.equal(admit(paper('A sub-Neptune detected with K2','We report its bulk density.')),false);
  const narrow=discoveryAdmission('','',[],parseTopicRules([{subject:['hot Jupiter'],focus:['bulk density'],context:['TESS']}]));
  assert.equal(narrow(paper('A sub-Neptune detected by TESS','We report its bulk density.')),false);
});

test('a scope requiring measured planet masses needs observed velocities, including spectra from named instruments',()=>{
  const rules=parseTopicRules([{subject:['exoplanet'],focus:['bulk density','planetary mass'],context:['TESS']}]);
  const adm=discoveryAdmission('TESS','用地面径向速度确认行星并测量质量或密度。',[],rules);
  const t='A sub-Neptune observed with TESS';
  assert.equal(adm(paper(t,'The host is an ideal target for future radial velocity observations to measure the planetary mass.')),false);
  assert.equal(adm(paper(t,'We estimate bulk density using an empirical relation. No dynamical mass measurements are available.')),false);
  assert.equal(adm(paper(t,'The HARPS-N data reveal its planetary mass. Future RV observations could characterize another companion.')),true);
  assert.equal(adm(paper(t,'We derived the bulk density using 25 radial velocity measurements.')),true);
  assert.equal(discoveryAdmission('TESS','Study planetary bulk density',[],rules)(paper(t,'Bulk density from transit timing.')),true);
});

test('use of a survey for follow-up does not override explicit discovery credit to a different mission',()=>{
  const r=parseTopicRules([{subject:['exoplanet'],focus:['bulk density'],context:['TESS']}]);
  const fn=discoveryAdmission('TESS planets','关注 TESS 凌日巡天发现的系外行星',[],r);
  const t='Bulk density of a sub-Neptune from TESS photometry';
  assert.equal(fn(paper(t,'The planet was discovered in data from the K2 mission.')),false);
  assert.equal(fn(paper(t,'One planet was discovered by the K2 mission. The second planet was initially detected by TESS.')),true);
  assert.equal(discoveryAdmission('TESS','Follow-up photometry',[],r)(paper(t,'It was discovered by the K2 mission.')),true);
});

test('missing model rules still require a planetary mass result and the specified survey',()=>{
  const scope='关注 TESS 凌日巡天发现的系外行星，用地面径向速度测量质量。';
  const fn=discoveryAdmission('TESS 行星质量测量',scope,['TESS planet radial velocity mass measurements']);
  assert.equal(fn(paper('An X-ray census of red giants','We obtain radial velocity measurements and a stellar mass of 1.1 from TESS photometry.')),false);
  assert.equal(fn(paper('A sub-Neptune from a different survey','We report the planet mass from radial velocity data.')),false);
  assert.equal(fn(paper('Potential TESS super-Earths','Future radial velocity measurements will provide the planet mass.')),false);
  assert.equal(fn(paper('Transiting planet confirmation from TESS','We analyzed radial velocity measurements. We determined a mass of 13.9 Earth masses.')),true);
  assert.equal(fn(paper('A high-density sub-Neptune','We used TESS and radial velocity data. We confirm the planet with a radius of radiusb and a mass of massb.')),true);
});

test('a documented measured quantity satisfies the matching planner concept even when the exact term is absent',()=>{
  const scope='关注 TESS 凌日巡天发现的行星，用地面径向速度测量质量或密度。';
  const source=paper('A sub-Neptune and a giant in a binary','The inner planet was detected by TESS. We used HARPS-N data and report a mass of 13.9 and a bulk density of 2.58.');
  const fn=(focus)=>discoveryAdmission('TESS',scope,[],parseTopicRules([{subject:['transiting exoplanet'],focus,context:['TESS']}]));
  assert.equal(fn(['planet mass','planetary density'])(source),true);
  assert.equal(fn(['atmospheric escape rate'])(source),false);
});

test('using a required discovery survey solely to identify stellar rotation cannot credit it with the planet',()=>{
  const scope='关注 TESS 凌日巡天发现的行星，用地面径向速度测量质量。';
  const fn=discoveryAdmission('TESS',scope,[],parseTopicRules([{subject:['exoplanet'],focus:['planet mass'],context:['TESS']}]));
  const title='Radial velocity detection of a sub-Neptune';
  const body='We report a planet mass of 8 from radial velocity observations. Photometry from K2 and TESS confirms stellar rotation as its origin.';
  assert.equal(fn(paper(title,body)),false);
  assert.equal(fn(paper(title,body+' We also identified the planetary transit in TESS data.')),true);
});

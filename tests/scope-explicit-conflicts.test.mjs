import test from 'node:test';
import assert from 'node:assert/strict';
import {discoveryAdmission} from '../lib/discovery/admission.ts';

const scope='Compare logical qubit lifetime in a bosonic cavity quantum error correction experiment';

test('low rank is a target for an approximation query, not just an input property',()=>{
 const scope='Use randomized block Krylov methods for low-rank approximation with a relative error bound.';
 const allow=discoveryAdmission('Krylov',scope,[],[{subject:['krylov'],focus:['low rank']}]);
 const title='Krylov identities for a low-rank perturbation';
 const abstractText='We study low-rank perturbations of an invariant operator. Krylov rows give an exact description of the associated invariant ring and its generators.';
 assert(!allow({title,abstractText}));
 assert(allow({title,abstractText:''}));
 assert(allow({title,abstractText:abstractText+' We also compute a low-rank factorization by randomized block Krylov iteration.'}));
 assert(discoveryAdmission('Krylov','Invariants of low-rank perturbations with Krylov spaces',[])({title,abstractText}));
});
const zh='通过实际实验比较微波腔中逻辑量子比特的纠错寿命';
const title='Bosonic quantum error correction in a cavity';
const rules=[{subject:['bosonic','cavity'],focus:['quantum error correction','logical error']}];
const admit=(abstractText,description=scope,name=title)=>discoveryAdmission('study',description,[],rules)({title:name,abstractText});

test('realistic parameters do not make a numerical correction an experiment',()=>{
 for(const brief of [scope,zh]){
  for(const evidence of [
    'Using numerical simulations with experimentally realistic parameters, we demonstrate a lifetime gain.',
    'Simulations with realistic circuit parameters predict a lower logical error rate.',
    'We simulate the correction procedure for an encoded qubit. A future experiment is planned.',
    'We numerically calculate a lifetime gain. No experimental results are available.',
    '通过数值模拟得到纠错寿命的提高。仅使用实验可行的参数。',
  ])assert.equal(admit(evidence,brief),false,evidence);
 }
});

test('mixed and null outcomes and incomplete metadata may still proceed to the evidence checks',()=>{
 for(const evidence of [
   'Our numerical simulations predict a gain. We experimentally measured no lifetime gain.',
   'We report experimental data and numerical simulations of the cavity.',
   'We implement a bosonic code. We simulate alternative feedback schemes.',
   '数值模拟预测寿命提升。实验测得纠错前后寿命相同。',
   'We measure a lower logical error rate.',
   '',
 ])assert.equal(admit(evidence),true,evidence);
 assert(admit('We simulate an oscillator.','Experiments or simulations of bosonic quantum error correction in a cavity with measured lifetime'));
 assert(admit('We simulate an oscillator.','We study numerical models of bosonic quantum error correction'));
});

test('an explicit different encoded dimension is distinct from a supporting ancilla',()=>{
 const otherTitle='Bosonic quantum error correction of qudits';
 const report='We encode a logical qutrit in the cavity and compare its lifetime with the bare state.';
 assert.equal(admit(report,scope,otherTitle),false);
 assert.equal(admit(report,zh,otherTitle),false);
 assert(admit(report+' We also test a logical qubit.',scope,otherTitle));
 assert(admit('Our logical qubit has a qutrit ancilla.'));
 assert(admit(report,scope+' and other qudits',otherTitle));
});

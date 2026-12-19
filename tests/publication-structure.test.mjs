import test from 'node:test';
import assert from 'node:assert/strict';
import {publicationText,hasPublicationMath} from '../lib/publication-text.ts';
import {renderMathText} from '../lib/math-text.ts';
import {needsAbstractRecovery,isAbstractPlaceholder,isPossiblyTruncatedAbstract} from '../lib/abstract-integrity.ts';
import {reviewableAbstract,abstractOutcome} from '../lib/discovery/abstract-audit.ts';
import {abstractEvidenceUnits} from '../lib/evidence-verification.ts';

const prose='We derive a bound valid only for stable nonzero sequences on this interval. '.repeat(6);
const html=s=>renderMathText(s).filter(p=>p.html).map(p=>p.html).join('');
const inline=s=>'<jats:inline-formula>'+s+'</jats:inline-formula>';
const math=s=>'<mml:math>'+s+'</mml:math>';
const m=(tag,body)=>'<mml:'+tag+'>'+body+'</mml:'+tag+'>';
const x=m('mi','x'), y=m('mi','y'), two=m('mn','2'), square=m('msup',x+two);

test('a registry heading does not duplicate the reader heading and numeric comparisons keep their direction',()=>{
  const xml='<jats:title>Abstract</jats:title> <jats:p>Quasars at z &amp;gt; 2 and z &amp;lt; 1 remain distinguishable.</jats:p>';
  assert.equal(publicationText(xml),'Quasars at z > 2 and z < 1 remain distinguishable.');
  assert.equal(publicationText('Abstract methods preserve the original words.'),'Abstract methods preserve the original words.');
  assert.equal(publicationText('<jats:title>Methods</jats:title> <jats:p>A new method.</jats:p>'),'Methods A new method.');
  assert.equal(publicationText('Examples &amp;lt;script&amp;gt; remain text.'),'Examples &lt;script&gt; remain text.');
});

test('alternative representations select one copy of the TeX expression across namespace prefixes',()=>{
 const both='<jats:alternatives><jats:tex-math><![CDATA[$$x^2$$]]></jats:tex-math>'+math(square)+'</jats:alternatives>';
 const marked=inline(both);
 assert.equal(publicationText('With '+marked+' and '+marked+'.'),'With \\(x^2\\) and \\(x^2\\).');
 assert.equal(publicationText('<jats:tex-math><![CDATA[$x<y$]]></jats:tex-math>'),'$x<y$');
 assert.equal(hasPublicationMath('<jats:tex-math>x</jats:tex-math>'),true);
 const annotated=math('<mml:semantics>'+square+'<mml:annotation encoding="application/x-tex">x^2</mml:annotation></mml:semantics>');
 assert.equal(publicationText(annotated),'\\(x^2\\)');
 assert.equal(publicationText('<alternatives><text>caption</text></alternatives>'),'caption');
});

test('scripts bind to their own base, including negative fractional powers and units',()=>{
 const exponent=m('mrow',m('mo','−')+m('mn','13')+m('mo','/')+m('mn','6'));
 const decay=math(m('mrow',m('msubsup',m('mi','t')+m('mtext','obs')+exponent)));
 const s=publicationText('Time scaling '+inline(decay)+'.');
 assert.match(s,/t_.*obs.*\^\{-13\/6\}/);
 assert.match(html(s),/<msubsup>/);
 assert.equal(publicationText(s),s);
 const limits=math(m('msubsup',m('mi','h')+m('mn','70')+two)+m('msub',m('mo','Ω')+m('mi','GW'))+m('mo','≤')+m('mn','0.023'));
 const bound=publicationText(inline('<jats:tex-math>   </jats:tex-math>'+limits+'<jats:inline-graphic xlink:href="plot.gif"/>'));
 assert.equal((bound.match(/0\.023/g)||[]).length,1);
 assert.match(html(bound),/<msubsup>.*<msub>.*≤.*0\.023/s);
 assert.equal(reviewableAbstract(prose+bound),true);
 const rate=math(m('mn','3')+'<mml:mspace width="0.25em"/>'+m('mi','km')+m('mtext','\u2009')+m('msup','<mi mathvariant="normal">s</mi>'+m('mrow',m('mo','−')+m('mn','1'))));
 assert.match(html(publicationText(rate)),/<msup>/);
});

test('fractions, radicals, nested groups and strict inequalities have a renderable structure',()=>{
 const fraction=m('mfrac',m('mrow',x+m('mo','+')+y)+m('msqrt',square));
 const s=publicationText(math(fraction+m('mo','&lt;')+m('mroot',x+m('mn','3'))));
 assert.match(html(s),/<mfrac>.*<msqrt>.*&lt;.*<mroot>/s);
 assert.equal(isPossiblyTruncatedAbstract(prose+s),false);
 assert.match(html(publicationText('<a:math><a:msub><a:mi>H</a:mi><a:mn>0</a:mn></a:msub></a:math>')),/<msub>/);
});

test('missing or unrepresentable source formulae block review and citation, including long abstracts',()=>{
 for(const body of ['','<jats:tex-math> </jats:tex-math>','<jats:tex-math/>','<jats:inline-graphic xlink:href="a.gif"/>',
   math(''),math(x)+math(y),math(m('mfrac',x+'<mml:mspace/>')),math('<mml:msub>'+x+'</mml:msub>'),math(m('mroot',x)),math(m('mfrac',x+y+two)),
   math(m('msup',x+m('mi',''))),math(m('menclose',x)),math('<mi>x</mn>'),
   math(m('mrow',x+m('mo','&unknown;')+y)),math(m('mi','\\input{missing}')),
   math('<mrow>'.repeat(65)+x+'</mrow>'.repeat(65)),math(x.repeat(1200)),math(m('mtext','A'.repeat(9000)))]){
  const s=publicationText(prose+'Before '+inline(body)+' after.');
  assert.equal(abstractOutcome(s),'truncated',body.slice(0,110));
  assert.match(s,/Before .+ after\./);
  assert.equal(needsAbstractRecovery(s),true);
  assert.equal(reviewableAbstract(s),false);
  assert.deepEqual(abstractEvidenceUnits(s),[]);
 }
});

test('a journal issue synopsis is not the authors’ abstract, while citations and perspective research are allowed',()=>{
 const notice=prose+'Smith et al. (p. 442 ; see the Perspective by Jones ) report their results.';
 assert.equal(isAbstractPlaceholder(notice),true);
 assert.equal(reviewableAbstract(notice),false);
 assert.deepEqual(abstractEvidenceUnits(notice),[]);
 for(const normal of [prose+'See Smith et al. (p. 442) for a derivation.',prose+'We test the perspective by Lee et al. (pp. 1–10).',prose+'Smith et al. (2020) consider an alternative.',prose+'See the Perspective by Lee for motivation.']){
  assert.equal(reviewableAbstract(normal),true);
  assert.ok(abstractEvidenceUnits(normal).length);
 }
});

test('an inline quantity keeps its script and stays separate from the surrounding sentence',()=>{
 const label=publicationText('scale with<italic>t</italic><sub>obs</sub> as'+inline(math(square)));
 assert.equal(label,'scale with \\(t_{\\mathrm{obs}}\\) as \\(x^{2}\\)');
 assert.match(html(label),/<msub>/);
 assert.equal(publicationText('10<sup>−14</sup>at 1 year<sup>–1</sup>.'),'10⁻¹⁴ at 1 year⁻¹.');
 assert.equal(publicationText('H<sub>2</sub>O and <i>f</i> <sub> <i>c</i> </sub>'),'H₂O and \\(f_{c}\\)');
});

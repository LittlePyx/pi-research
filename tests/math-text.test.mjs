import assert from 'node:assert/strict';
import test from 'node:test';
import { renderMathText, plainMathText } from '../lib/math-text.ts';
import { publicationText } from '../lib/publication-text.ts';

test('paper title renders the supplied KLS formula without changing its source identity', () => {
  const title = String.raw`The KLS constant is $O(\log^{1/4} n)$`;
  const parts = renderMathText(title);
  assert.equal(parts.map(p => p.source).join(''), title);
  assert.match(parts.map(p => p.html || '').join(''), /class="katex"/);
  assert.match(parts.map(p => p.html || '').join(''), /<math/);
  assert.match(parts.map(p => p.html || '').join(''), /<msup>/);
});

test('all supported delimiters work and currency, escaped dollars and code remain text', () => {
  assert.equal(renderMathText(String.raw`$x^2$ $$y_1$$ \(a+b\) \[c=d\]`).filter(p => p.html).length, 4);
  for (const text of [String.raw`Cost $5 and $10`, String.raw`\$x\$`, '`$x^2$`', '$unfinished', 'plain title']) {
    const parts = renderMathText(text);
    assert.equal(parts.some(p => p.html), false);
    assert.equal(parts.map(p => p.source).join(''), text);
  }
});

test('invalid and hostile expressions fail safely with bounded isolated expansion', () => {
  for (const text of [String.raw`$\notACommand{x}$`, String.raw`$\def\a{\a}\a$`, '$' + 'x'.repeat(4097) + '$']) {
    assert.equal(renderMathText(text).some(p => p.html), false);
    assert.equal(renderMathText(text).map(p => p.source).join(''), text);
  }
  const html = renderMathText(String.raw`$\href{javascript:alert(1)}{x}$ $\includegraphics{https://example.org/evil}$`).map(p => p.html || '').join('');
  assert.doesNotMatch(html, /<a\b|<img\b|href="javascript:/);
  renderMathText(String.raw`$\gdef\secretmacro{x}$`);
  assert.equal(renderMathText(String.raw`$\secretmacro$`).some(p => p.html), false);
});

test('title context renders display delimiters inline while body retains display math', () => {
  const title = String.raw`Sharp inequalities in $$\mathcal{P}_2(\mathbb{R}^d)$$ and \[x^2\]`;
  const inline = renderMathText(title, { inline: true });
  assert.equal(inline.map(p => p.source).join(''), title);
  assert.equal(inline.filter(p => p.html).length, 2);
  assert.ok(inline.filter(p => p.html).every(p => p.display === false));
  assert.doesNotMatch(inline.map(p => p.html || '').join(''), /katex-display/);
  assert.ok(renderMathText(title).filter(p => p.html).every(p => p.display === true));
});

test('arXiv MathML and its TeX annotation represent one formula each', () => {
  const markup = '<p>A metacheck <math alttext="m_{1}"><semantics><msub><mi>m</mi><mn>1</mn></msub><annotation encoding="application/x-tex">m_{1}</annotation></semantics></math>, followed by <math alttext="m_{1}=f_{1}+f_{2}+f_{3}"><semantics><mrow><mi>m</mi><mn>1</mn></mrow><annotation encoding="application/x-tex">m_{1}=f_{1}+f_{2}+f_{3}</annotation></semantics></math>.</p>';
  const source = publicationText(markup);
  assert.equal(source, String.raw`A metacheck \(m_{1}\), followed by \(m_{1}=f_{1}+f_{2}+f_{3}\).`);
  assert.equal(renderMathText(source).filter(part => part.html).length, 2);
  assert.equal(plainMathText(markup), 'A metacheck m₁, followed by m₁=f₁+f₂+f₃.');
});

test('publisher XML alternatives, angle brackets and display environments retain their math source', () => {
  assert.equal(publicationText('<p>Assume <inline-formula><alternatives><tex-math><![CDATA[$x<2$]]></tex-math><mml:math><mml:mi>duplicate</mml:mi></mml:math></alternatives></inline-formula>.</p>'), 'Assume $x<2$.');
  assert.equal(publicationText('<p>Assume $x<2$ and $y>3$.</p>'), 'Assume $x<2$ and $y>3$.');
  assert.equal(publicationText('<p>Input \u00000\u0000 before <tex-math>x</tex-math></p>'), 'Input 0 before \\(x\\)');
  const display = renderMathText(String.raw`Proof: \begin{equation}f_1=x^2\end{equation}`).find(part => part.html);
  assert.equal(display?.display, true);
  assert.match(display?.html || '', /katex-display/);
  assert.equal(plainMathText(String.raw`Bound $x^2+y_1$`), 'Bound x²+y₁');
});
test('a stray apostrophe in a citation year does not hide the following mathematical condition',()=>{
  const source="As in [Author et al. `22], for Schatten $p$-norms with $p>1$.";
  const parts=renderMathText(source);
  assert.equal(parts.map(p=>p.source).join(""),source);
  assert.deepEqual(parts.filter(p=>p.html).map(p=>p.source),["$p$","$p>1$"]);
  assert.equal(renderMathText("Code `$x$` and $y$").filter(p=>p.html).length,1);
  assert.equal(renderMathText("Code\n```ts\nformula = '$x$'").some(p=>p.html),false);
});

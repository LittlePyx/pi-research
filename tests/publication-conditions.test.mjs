import assert from "node:assert/strict";
import test from "node:test";
import {publicationText} from "../lib/publication-text.ts";
import {parseArxivAtom,arxivIdFromUrl} from "../lib/discovery/arxiv.ts";
import {parseDataCiteArxivRecords} from "../lib/discovery/datacite.ts";
import {parsePublisherAbstract} from "../lib/publisher-abstract.ts";

const deposit=(abstract)=>({data:[{id:"10.48550/arxiv.2505.12345",attributes:{
  titles:[{title:"Bounds for $n<k$ and $m>k$"}],
  descriptions:[{descriptionType:"Abstract",description:abstract}]
}}]});
const variants=[
  "Assume $0 < \\epsilon < 1$ and $r > k$.",
  "We require 0 < ε < 1 and r > k for this result.",
  "This holds for n<k and r>k with probability > 0.9.",
  "This holds for $n<k$ and $r>k$.",
  "A < B and C > D do not imply a bound on D.",
  "Keep $u_i < v_i$ only when $p > q$.",
  "Rank < 50 at n = 200, p > 0.05. Use <x> for the mean.",
];
test("the same inequality survives publisher text, both arXiv feeds, and repeated cleaning",()=>{
 for(const text of variants){
   const escaped=text.replaceAll("<","&lt;").replaceAll(">","&gt;");
   const xml='<feed><entry><id>https://arxiv.org/abs/2505.12345v2</id><title>Bounds</title><summary>'+escaped+'</summary></entry></feed>';
   const publisher='<meta name="citation_doi" content="10.1007/example"><section data-title="Abstract"><p>'+escaped+'</p></section>';
   for(const actual of [
     publicationText(text),publicationText('<jats:p id="s1">'+text+'</jats:p>'),publicationText('<p>'+escaped+'</p>'),
     parseDataCiteArxivRecords(deposit(text))[0].abstract,parseArxivAtom(xml,true)[0].abstract,
     parsePublisherAbstract(publisher,"10.1007/example")
   ]){
     assert.equal(actual,text);
     assert.equal(publicationText(publicationText(actual)),text);
   }
 }
 assert.equal(parseDataCiteArxivRecords(deposit("A result."))[0].title,"Bounds for $n<k$ and $m>k$");
});

test("a publisher can supply real markup around or inside a condition",()=>{
 assert.equal(publicationText('<jats:p>Only <italic>if</italic> $n<k$.</jats:p><p>Next.</p>'),"Only if $n<k$. Next.");
 assert.equal(publicationText('<p>Rate <b class="r">r</b> &gt; 1<br/>and &lt; 3.</p>'),"Rate r > 1 and < 3.");
 assert.equal(publicationText('<jats:inline-formula><tex-math><![CDATA[$x<y$]]></tex-math></jats:inline-formula>'),"$x<y$");
 assert.equal(publicationText('<p>For <mml:math alttext="n &lt; m"><mml:mi>bad</mml:mi></mml:math>.</p>'),"For \\(n < m\\).");
});

test("legacy arXiv paths stay together and identifiers must belong to the repository",()=>{
 assert.equal(arxivIdFromUrl("https://arxiv.org/abs/hep-th/9711200v3"),"hep-th/9711200");
 assert.equal(arxivIdFromUrl("https://export.arxiv.org/pdf/math/0601001v2.pdf?x"),"math/0601001");
 assert.equal(arxivIdFromUrl("https://notarxiv.org/abs/2505.12345v2"),"");
 assert.equal(arxivIdFromUrl("https://example.org/arxiv.org/abs/2505.12345"),"");
});

test("publisher scripts keep exponents, subscripts and reference numbers distinct",()=>{
 const examples=[
   ['using the HadCRUT.5 dataset<sup><xref ref-type="bibr" rid="CR5">5</xref></sup>.',"using the HadCRUT.5 dataset [5]."],
   ['codes<sup><xref ref-type="bibr">2</xref>–<xref ref-type="bibr">8</xref></sup>',"codes [2–8]"],
   ["data<jats:sup><jats:xref ref-type='bibr'>[4]</jats:xref></jats:sup>", "data [4]"],
   ['Table<sup><a href="#fn1">*</a></sup>, <b>n</b><sup>2</sup> = 16.',"Table [*], n² = 16."],
   ["p &lt; 10<sup>&minus;4</sup>, CO<jats:sub>2</jats:sub> and the 95<sup>th</sup> percentile.","p < 10⁻⁴, CO₂ and the 95th percentile."],
   ['SAOD<sub>NHET</sub>, F<sub><italic>χ</italic></sub> and e<sup>−<italic>t</italic>/<italic>τ</italic></sup>',"SAOD_{NHET}, F_χ and e^{−t/τ}"],
   ["$10^{-4}$ and $k_i$.", "$10^{-4}$ and $k_i$."],
 ];
 for(const [source,plain] of examples){
   assert.equal(publicationText(source),plain);
   assert.equal(publicationText('<p>'+plain+'</p>'),plain);
   assert.equal(parseDataCiteArxivRecords(deposit(source))[0].abstract,plain);
 }
});

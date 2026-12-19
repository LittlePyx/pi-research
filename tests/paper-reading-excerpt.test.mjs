import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { quantumEditorial, quantumPapers } from "../lib/quantum-experiment-preview.mjs";

const bundle = await build({ entryPoints:["lib/paper-reading-excerpt.ts"], bundle:true, write:false, platform:"node", format:"esm" });
const { isCoreReadingExcerpt, selectReadingExcerpt } = await import("data:text/javascript;base64,"+Buffer.from(bundle.outputFiles[0].text).toString("base64"));
const paper = (abstractText, fields={}) => ({
  abstractText, doi:"10.9999/excerpt-fixture", url:"https://doi.org/10.9999/excerpt-fixture", source:"crossref",
  verificationStatus:"", verificationJson:"{}", methodZh:"", methodEn:"", contributionZh:"", contributionEn:"", ...fields,
});
const quote = (abstract, fields) => selectReadingExcerpt(paper(abstract, fields), "", []);
const method = "We use cross-validation to evaluate the classifier on unseen data.";
const result = "The measurements show that latency fell from 12.7 to 8.4 milliseconds.";

test("a journal record with a verified preprint abstract attributes its excerpt to that manuscript",()=>{
  const url="https://arxiv.org/abs/2501.00005";
  const excerpt=selectReadingExcerpt(paper(method+" "+result),url,[]);
  assert.equal(excerpt.zh,result);
  assert.equal(excerpt.sourceUrl,url);
  assert.equal(excerpt.locatorZh,"预印本摘要 · 结果");
  assert.equal(excerpt.locatorEn,"Preprint abstract · Result");
});

test("a decimal separated by typesetting spaces stays in one sentence and known background is not the finding",()=>{
  const background="It is well known that the constant for this family is bounded above by 4 . 714 .";
  const claim="Our main result shows that 4 . 714 remains a valid upper bound in the second setting.";
  assert.equal(quote(background),undefined);
  const definition="The standard estimate is achieved by a length 8 code in the reference setting.";
  assert.equal(quote(definition+" "+background+" "+claim).zh,claim);
  assert.equal(quote(background+" "+claim).zh,claim);
  assert.equal(quote(background+" "+claim).locatorZh,"摘要 · 结果");
  assert.equal(quote("We show that the value is bounded above by 3 . 146 under these assumptions.").zh,
    "We show that the value is bounded above by 3 . 146 under these assumptions.");
  assert.equal(quote("We show that the population was measured in 2024. 714 people entered the survey.").zh,
    "We show that the population was measured in 2024.");
  assert.equal(quote("We show that the estimate is bounded above by 4 ."),undefined);
  assert.equal(quote("Earlier studies have shown that latency is lower than the baseline."),undefined);
  assert.equal(quote("It was previously shown that the risk is lower than this limit."),undefined);
  const measured=quote("The measurements show that latency fell from 12.7 to 8 . 4 milliseconds.");
  assert.match(measured.zh,/8 \. 4 milliseconds/);
  assert.doesNotMatch(measured.contextZh,/从 12\.7 到 8(?! \.)/);
  const relation=quote("We find a weak correlation between pressure and radiation, and an even weaker correlation between radiation and luminosity.");
  assert.match(relation.contextZh,/相关性/);
  assert.doesNotMatch(relation.contextZh,/「.*between.*」/);
});

test("a complete result outranks a method and retains the numbers and source", () => {
  const excerpt=quote(`Previous studies showed that latency could be reduced by 30 percent. ${method} ${result} We also demonstrate that the`);
  assert.equal(excerpt.zh,result);
  assert.equal(excerpt.locatorZh,"摘要 · 结果");
  assert.equal(excerpt.sourceUrl,"https://doi.org/10.9999/excerpt-fixture");
  assert.match(excerpt.contextZh,/从 12\.7 到 8\.4/);
  assert.match(excerpt.contextZh,/时延从 12\.7 到 8\.4毫秒/);
  assert.equal(excerpt.contextKind,"reading-note");
  assert.equal(excerpt.expandAbstract,true);
});

test("abbreviations stay with their sentence and only complete methods are used", () => {
  const complete="We use a model described by Smith et al. to estimate measurement uncertainty.";
  const excerpt=quote(complete+" We show that the median error");
  assert.equal(excerpt.zh,complete);
  assert.equal(excerpt.locatorZh,"摘要 · 方法");
  assert.match(quote(method).contextZh,/交叉验证/);
  assert.equal(quote("We show that the new method improves the"),undefined);
  assert.equal(quote("The abstract is missing. "+result),undefined);
  assert.equal(quote(result,{source:"research-route"}),undefined);
});

test("an explicit result outranks an announcement of what the paper determines", () => {
  const formula="For the stated conditions, the optimal success probability is equal to one half.";
  const excerpt=quote("We determine the optimal success probability for a fixed simulation scenario. "+formula);
  assert.equal(excerpt.zh,formula);
  assert.match(excerpt.contextZh,/结果的等式/);
});

test("numeric input ranges are not described as a change in the reported metric", () => {
  const excerpt=quote("We find a stable error rate for sample sizes ranging from 50 to 200.");
  assert.match(excerpt.contextZh,/sample sizes/);
  assert.doesNotMatch(excerpt.contextZh,/错误率从 50 到 200/);
});

test("audited Chinese interpretation is reused only when its anchored words match the selected sentence", () => {
  const contributionEn="The fitted latency falls under the tested conditions.";
  const contributionZh="拟合结果显示测试条件下的时延有所下降。";
  const audit=quoteText=>JSON.stringify({claimChecks:[{field:"contribution",grounded:true,verdict:"supported",evidenceQuote:quoteText,claimExcerpt:contributionEn}]});
  const fields={contributionEn,contributionZh,verificationStatus:"revised",verificationJson:audit(result)};
  const excerpt=quote(result,fields);
  assert.equal(excerpt.contextZh,contributionZh);
  assert.equal(excerpt.contextKind,"interpretation");
  assert.equal(quote(result,{...fields,verificationJson:audit("The fabricated evidence is unrelated to the paper.")}).contextKind,"reading-note");
});

test("a located full-text result takes priority and preserves its original locator", () => {
  const text="We observe a consistent decrease in error across all three test sites.";
  const fulltext={kind:"result",quote:text,claimZh:"三个测试地点的误差均呈下降趋势。",claimEn:"Error decreased across the three test sites.",section:"Results",locator:"p. 6 · Fig. 2",url:"https://example.test/paper.pdf#page=6"};
  const excerpt=selectReadingExcerpt(paper(result),"",[fulltext]);
  assert.equal(excerpt.zh,text);
  assert.equal(excerpt.contextZh,fulltext.claimZh);
  assert.equal(excerpt.locatorZh,"Results · p. 6 · Fig. 2");
  assert.equal(excerpt.sourceUrl,fulltext.url);
  assert.equal(selectReadingExcerpt(paper(result),"",[{...fulltext,quote:"in error across all three test sites."}]).zh,result);
  assert.equal(selectReadingExcerpt(paper(result),"",[{...fulltext,kind:"method",quote:method}]).zh,result);
});

test("background and future benefits cannot borrow a result label from a stored review or full-text claim", () => {
  const background="Coherently controlling the motion of single atoms in optical tweezers would enable new applications in quantum information science.";
  const legacy={verificationStatus:"verified",verificationJson:JSON.stringify({claimChecks:[{field:"contribution",grounded:true,
    verdict:"supported",evidenceQuote:background,claimExcerpt:background}]})};
  assert.equal(quote(background,legacy),undefined);
  assert.equal(quote(background+" "+result,legacy).zh,result);
  assert.equal(quote("Existing work relies on better sample quality to reduce error rates."),undefined);
  const mislabeled={kind:"result",quote:background,claimZh:"这句话是研究背景。",claimEn:"Motivation.",section:"Abstract",locator:"Opening sentence",url:"https://example.test/paper"};
  assert.equal(selectReadingExcerpt(paper(method,legacy),"",[mislabeled]).locatorZh,"摘要 · 方法");
});

test("the optical-tweezer paper gets a located experimental comparison and specific Chinese explanation", () => {
  const excerpt=quote("Coherently controlling the motion of single atoms in optical tweezers would enable new applications in quantum information science.", {doi:"10.1126/science.adn2618"});
  assert.match(excerpt.zh,/outperforms/);
  assert.equal(excerpt.locatorEn,"Erasure correction cooling · Fig. 2F");
  assert.equal(excerpt.sourceUrl,"https://arxiv.org/html/2311.15580v3#S0.F2");
  assert.match(excerpt.contextZh,/较低陷阱频率/);
  assert.equal(excerpt.contextKind,"interpretation");
});

test("curated excerpts also satisfy the shared completeness and contribution gate", () => {
  for (const { doi } of quantumPapers) assert.ok(isCoreReadingExcerpt(quantumEditorial(doi).readingExcerpt.text), doi);
});

test("an interrupted equation prevents a confident highlight from an earlier sentence",()=>{
 const fragment=result+" Using $n$ samples, we show the effect only holds when $k";
 assert.equal(quote(fragment),undefined);
 assert.equal(quote(fragment+"<n$.").zh,result);
});

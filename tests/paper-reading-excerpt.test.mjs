import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";

const bundle = await build({ entryPoints:["lib/paper-reading-excerpt.ts"], bundle:true, write:false, platform:"node", format:"esm" });
const { selectReadingExcerpt } = await import("data:text/javascript;base64,"+Buffer.from(bundle.outputFiles[0].text).toString("base64"));
const paper = (abstractText, fields={}) => ({
  abstractText, doi:"10.9999/excerpt-fixture", url:"https://doi.org/10.9999/excerpt-fixture", source:"crossref",
  verificationStatus:"", verificationJson:"{}", methodZh:"", methodEn:"", contributionZh:"", contributionEn:"", ...fields,
});
const quote = (abstract, fields) => selectReadingExcerpt(paper(abstract, fields), "", []);
const method = "We use cross-validation to evaluate the classifier on unseen data.";
const result = "The measurements show that latency fell from 12.7 to 8.4 milliseconds.";

test("a complete result outranks a method and retains the numbers and source", () => {
  const excerpt=quote(`Previous studies showed that latency could be reduced by 30 percent. ${method} ${result} We also demonstrate that the`);
  assert.equal(excerpt.zh,result);
  assert.equal(excerpt.locatorZh,"摘要 · 结果");
  assert.equal(excerpt.sourceUrl,"https://doi.org/10.9999/excerpt-fixture");
  assert.match(excerpt.contextZh,/从 12\.7 到 8\.4/);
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

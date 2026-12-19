import assert from "node:assert/strict";
import { test } from "node:test";
import { readDraftReviews, ReviewDraftError } from "../lib/review-draft.ts";

const id = "doi:10.1000/abc<12:34>5.1.CO;2-S";
const omit = {canonicalId:"a", isPaper:true, recommended:false, relevanceScore:40, qualityScore:90};
const valid = {
  ...Object.fromEntries(["summary","whyRead","problem","method","contribution","limitations","readingFocus"]
    .flatMap(key => ["Zh","En"].map(lang => [key+lang, (key+lang+" evidence ").repeat(5)]))),
  researchQuestionsZh:["第一条","第二条"], researchQuestionsEn:["First?", "Second?"],
  ...omit, canonicalId:id, recommended:true, relevanceScore:84,
};
const read = (reviews,expected=[id]) => readDraftReviews(JSON.stringify({reviews}), expected, 72);
function failure(work) {
  let error;
  try { work(); } catch (e) { error = e; }
  assert.ok(error instanceof ReviewDraftError);
  assert.doesNotMatch(error.progress, /响应较慢/);
  assert.doesNotMatch([error.message,error.retryHint,error.progress].join(" "), /10\.1000|UNTRUSTED|Authorization/);
  return error;
}

test("a draft preserves opaque article IDs, the input order and an explicit rejection", () => {
  assert.deepEqual(read([valid,omit],["a",id]), {reviews:[omit,valid],scale:"percent"});
  assert.deepEqual(readDraftReviews("\x60\x60\x60json\n"+JSON.stringify({reviews:[omit]})+"\n\x60\x60\x60", ["a"], 72).reviews,[omit]);
});

test("missing, duplicate, unknown and conflicting rows fail before they can affect a score scale", () => {
  for (const rows of [[], [null], [{...valid, canonicalId:id+" "}], [{...valid,canonicalId:"UNTRUSTED"}],
    [valid,{...valid,recommended:false}],[valid,valid],[{...omit,canonicalId:"UNTRUSTED"},valid]]) {
    assert.match(failure(()=>read(rows)).retryHint,/exactly one/);
  }
  assert.throws(()=>read([omit],["a",id]), ReviewDraftError);
});

test("malformed response feedback never echoes any previous model prose", () => {
  for (const value of ["",undefined,"null","[]",{},'{"UNTRUSTED":', '{"Authorization":"UNTRUSTED"}',
    JSON.stringify({reviews:[{...valid,recommended:"yes"}]}), JSON.stringify({reviews:[{...valid,isPaper:1}]})]) {
    assert.match(failure(()=>readDraftReviews(value,[id],72)).retryHint,/JSON/);
  }
});

test("an incomplete recommendation asks only for the missing fields by input index", () => {
  const bad = {...valid,whyReadZh:"UNTRUSTED", researchQuestionsEn:["UNTRUSTED"]};
  const error = failure(()=>read([bad,omit],["a",id]));
  assert.match(error.retryHint,/2 \(whyReadZh, researchQuestionsEn\)/);
  assert.match(error.progress,/缺少/);
  assert.deepEqual(read([valid]).reviews, [valid]);
});

test("fractional scores retain the same strict draft requirement and threshold", () => {
  const paper = {...valid, qualityScore:.65, relevanceScore:.72};
  assert.equal(read([paper]).scale,"unit");
  assert.match(failure(()=>read([{...paper,summaryEn:""}])).retryHint,/summaryEn/);
  for (const key of Object.keys(valid).filter(k=>/Zh$|En$/.test(k))) {
    const error = failure(()=>read([{...valid,[key]:null}]));
    assert.ok(error.retryHint.includes(key));
  }
});

import assert from "node:assert/strict";
import test from "node:test";
import { excerptFigures, findingFigure } from "../lib/synthesis-figures.ts";
const source={paperId:"a", sourceUrl:"https://arxiv.org/html/2301.12345v2", evidenceLevel:"fulltext", locator:"Results",
  evidenceQuote:"Figures 1–3 show the response."};

test("an explicit finding selects only its cited figure and preserves alternatives",()=>{
  assert.equal(findingFigure([source],"图 2 的测量","",true).ref.label,"2");
  assert.deepEqual(excerptFigures(source,false).map(ref=>ref.label),["1","2","3"]);
  assert.equal(findingFigure([source],"","",true),undefined);
  assert.equal(findingFigure([source],"图 4","",true),undefined);
  const unlocated={...source,evidenceQuote:"A measurement is reported."};
  assert.equal(findingFigure([unlocated],"图 4","",true).ref.linkOnly,true);
  assert.equal(findingFigure([source,{...source,paperId:"b",sourceUrl:"https://example.com/b"}],"图 1","",true),undefined);
});
test("supplementary and extended-data references retain their numbering",()=>{
  assert.deepEqual(excerptFigures({...source,evidenceQuote:"补充图 1 和 2；扩展数据图 4"},true).map(ref=>ref.label),["S1","S2","ED4"]);
  assert.deepEqual(excerptFigures({...source,evidenceLevel:"metadata"},true),[]);
});

import assert from "node:assert/strict";
import test from "node:test";
import {paperOverview} from "../lib/paper-overview.ts";

test("the quantum teleportation overview preserves the experiment conditions and measured result",()=>{
  const overview=paperOverview({doi:"10.1038/S41467-025-65911-9"},"zh");
  for(const fact of ["光量子网络实验","应变和磁场","贝尔态测量","270 米","30 皮秒","0.80 ± 0.04","2/3"]){
    assert.ok(overview.includes(fact));
  }
  assert.doesNotMatch(overview,/\n/);
});

test("other papers use verified saved evidence and avoid repetitive or unsupported claims",()=>{
  const fields={problemZh:"当前工作研究速率问题",methodZh:"分析高斯情形",contributionZh:"分析高斯情形",summaryZh:"来源不明"};
  assert.equal(paperOverview({...fields,verificationStatus:"verified"},"zh"),"当前工作研究速率问题。分析高斯情形。");
  assert.equal(paperOverview({...fields,verificationStatus:"pending"},"zh"),null);
  assert.equal(paperOverview(null,"zh"),null);
});

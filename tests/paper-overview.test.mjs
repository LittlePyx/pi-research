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

test("a short verified measurement stays visible with its conditions, in either language",()=>{
  const fields={
    verificationStatus:"revised",citedMeasurement:true,
    problemZh:"研究的是离共振测量。",methodZh:"使用光学读出。",contributionZh:"作者将灵敏度与参考值进行了比较。",
    summaryZh:"在离共振条件下，力灵敏度低于参考值 1.8 分贝。",
    problemEn:"We study sensing.",methodEn:"We use optical readout.",contributionEn:"The authors compare sensitivities.",
    summaryEn:"Off resonance, force sensitivity is 1.8 dB below the reference.",
  };
  for(const locale of ["zh","en"]){
    const text=paperOverview(fields,locale);
    const summary=locale==="zh"?fields.summaryZh:fields.summaryEn;
    assert.ok(text.includes(summary));
    assert.equal(text.split("1.8").length,2);
    assert.ok(text.includes(locale==="zh"?fields.methodZh:fields.methodEn));
    assert.equal(paperOverview({...fields,citedMeasurement:false},locale).includes("1.8"),false);
    assert.equal(paperOverview({...fields,verificationStatus:"degraded"},locale),null);
  }
});

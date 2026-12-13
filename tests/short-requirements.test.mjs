import { test } from "node:test";
import assert from "node:assert/strict";
import { checkScopeEvidence, requiredScopeClauses } from "../lib/recommendation-scope.ts";
import { positiveResearchScope } from "../lib/discovery/scope-language.ts";

test("a short query with a cutoff or an evaluation split still needs a citation", () => {
  for (const q of [
    "H₂O ≥ 5σ", "水汽显著性超过 5σ", "Latency under 50 ms", "25 ms latency or less",
    "整张留出图上的分类性能", "实验在未见过的图上完成", "模型在训练集以外的新图上测试",
    "Node classification on held-out graphs", "Experiments on graphs not used in training",
    "相对误差上界与复杂度保证", "随机块 Krylov 低秩近似及其收敛保证",
    "Randomized block Krylov with provable convergence rates.",
    "无需人工标注即可训练的模型", "不需要监督信号的算法", "无需预训练就能迁移到图上的工具",
  ]) {
    assert.equal(requiredScopeClauses(q).length, 1, q);
    assert.equal(checkScopeEvidence(q, [], []).passed, false, q);
  }
  for (const q of [
    "应用数学、概率论与统计", "图神经网络和节点分类", "推荐系统", "Machine learning",
    "不需要开源", "不排除综述，也不强求开源", "Open access is optional.",
    "Ideally at least 1,000 samples.", "Prefer open code, not mandatory.",
  ]) assert.deepEqual(requiredScopeClauses(q), [], q);
});

test("a preference must not erase the following requirement or become a search target", () => {
  for (const [query, part] of [
    ["优先开放数据，至少覆盖 1000 年。", "至少覆盖 1000 年"],
    ["最好有源码，也要比较预测误差。", "也要比较预测误差"],
    ["最好近两年，但要给出误差界。", "但要给出误差界"],
    ["找低秩矩阵分解，不需要误差界。", "找低秩矩阵分解"],
    ["只看前馈网络，不要求推理延迟。", "只看前馈网络"],
    ["开源不是硬性要求，至少有两个数据集。", "至少有两个数据集"],
    ["Prefer open datasets, at least 1,000 samples.", "at least 1,000 samples."],
    ["Ideally released code, but a formal proof is required.", "but a formal proof is required."],
    ["No need for a comparison, but require one quantitative result.", "but require one quantitative result."],
  ]) {
    assert.deepEqual(requiredScopeClauses(query), [part], query);
    assert.equal(positiveResearchScope(query), part, query);
  }
  for (const [query, part] of [
    ["排除综述，至少有三个独立重复。", "至少有三个独立重复"],
    ["Exclude editorials, but include original observations.", "but include original observations."],
    ["Exclude surveys, at least a two-year follow-up.", "at least a two-year follow-up."],
  ]) {
    assert.equal(requiredScopeClauses(query).length, 2, query);
    assert.equal(positiveResearchScope(query), part, query);
  }
});

// Deliberately positive simulated reviewer with a verbatim quotation.
// These checks must reject unsupported claims even with both present.
const passes = (q, text) => {
  assert.equal(requiredScopeClauses(q).length, 1, q);
  const unit = { id: "abstract:1", text };
  return checkScopeEvidence(q, [{ criterion: 1, verdict: "supported", evidenceId: unit.id,
    quote: text.slice(0, 118) }], [unit]).passed;
};

test("a short threshold belongs to its named target, even without a detection verb", () => {
  for (const q of ["H2O at ≥ 5σ", "H₂O ≥ 5σ", "水蒸气至少 5σ", "Water vapour at least 5 sigma."]) {
    assert.equal(passes(q, "We detect H2O at 5σ and CO2 at 2σ."), true, q);
    for (const text of [
      "We detect CO2 at 5σ.", "We detect CO2 at 8.2σ and H2O at 2σ.",
      "We find no evidence for H2O but detect CO2 at 5σ.",
      "We measure an average continuum signal at 9σ.",
      "We detect H2O at a signal-to-noise ratio of 8.",
    ]) assert.equal(passes(q, text), false, q + text);
  }
  for (const q of ["H₂O 与 CO₂ 的独立检出，二者置信度均 ≥ 5σ", "H2O & CO2 ≥ 5σ", "H2O and CO2 each at least 5 sigma."]) {
    assert.equal(passes(q, "We detect H2O at 6σ and CO2 at 5.4σ."), true, q);
    assert.equal(passes(q, "We detect CO2 at 8σ and H2O at 3σ."), false, q);
    assert.equal(passes(q, "We detect CO2 at 8σ."), false, q);
  }
});

test("preserve ordering, both range endpoints and the stated unit of significance", () => {
  const paired = "The spectrum reveals signatures of CO and NH3 at 6.1-7.4σ and 3.1-5.2σ confidence, respectively.";
  assert.equal(passes("CO ≥ 6σ", paired), true);
  assert.equal(passes("CO ≥ 7σ", paired), false);
  assert.equal(passes("NH3 ≥ 3.1σ", paired), true);
  assert.equal(passes("NH3 ≥ 4σ", paired), false);
  assert.equal(passes("CO ≥ 5σ", paired.replace(", respectively", "")), false);
  const shared = "We report detections of CO, SO2 and HCN with statistical significance of 5 to 8 standard deviations per molecule.";
  assert.equal(passes("SO2 ≥ 5σ", shared), true);
  assert.equal(passes("HCN ≥ 6σ", shared), false);
  assert.equal(passes("NH3 ≥ 5σ", shared), false);
  assert.equal(passes("SO2 ≥ 5σ", shared.replace("per molecule", "combined")), false);
  assert.equal(passes("SO2 ≥ 5σ", shared.replace("per molecule", "in total")), false);
  assert.equal(passes("CO ≥ 5σ", shared.replace("detections", "joint detections")), false);
  assert.equal(passes("CO ≥ 5σ", shared.replace("significance", "sensitivity")), false);
});

test("distinguish a current result from background, estimates and a neighboring tentative signal", () => {
  const q="CO was detected";
  for (const text of [
    "The method has led to detections of H2O and CO in distant galaxies.",
    "Models with CO emission show a weak anti-correlation of low significance.",
    "Evidence of weak CO signals is found in the spectra.",
    "Our observations show no evidence of absorption or emission from CO.",
  ]) assert.equal(passes(q, text), false, text);
  assert.equal(passes("CO 未检出", "We found no evidence of absorption or emission from CO."), true);
  const contrast = "The non-detection of CO in this study is surprising in light of a previous CO detection.";
  assert.equal(passes("Non-detection of CO", contrast), true);
  assert.equal(passes("CO was detected", contrast), false);
  const mixed = "We detect HCN emission in one source (J1234+5678, 5.6σ), with a tentative HCO+ detection in another (J4567+1234, 3.6σ).";
  assert.equal(passes("HCN ≥ 5σ", mixed), true);
  assert.equal(passes("HCN ≥ 6σ", mixed), false);
  assert.equal(passes("HCO+ ≥ 3σ", mixed), false);
});

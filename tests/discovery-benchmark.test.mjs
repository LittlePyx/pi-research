import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import {
  DISCOVERY_BENCHMARK_GATES,
  DISCOVERY_GOLD_SETS,
  benchmarkTitleSimilarity,
  buildBenchmarkReplayRecords,
  benchmarkMatch,
  rankBenchmarkRecords,
  evaluateDiscoveryRanking,
} from "../lib/discovery/benchmark.mjs";
import { discoveryCalibrationSignals, mergeDomainQueryCoverage, domainCoveragePrompt, DOMAIN_PROFILES } from "../lib/discovery/domain-coverage.mjs";
import { protectProblemQueries } from "../lib/problem-query-plan.ts";

test("live gold checks contain only source-verifiable paper titles", () => {
  const titles = DISCOVERY_GOLD_SETS.information_theory.positives.map((item) => item.title);
  assert.ok(!titles.includes("Semantic Compression with Side Information: A Rate-Distortion Perspective"));
  assert.ok(titles.includes("Rate-Distortion Limits for Task-Oriented Compression with Side Information"));
  assert.ok(DISCOVERY_GOLD_SETS.information_theory.positives.filter((item) => item.liveCheck).length >= 4);
});

test("benchmark title matching is stable across academic punctuation", () => {
  const similarity = benchmarkTitleSimilarity(
    "On the Computation of the Gaussian Rate–Distortion–Perception Function",
    "On the Computation of the Gaussian Rate-Distortion-Perception Function",
  );
  assert.equal(similarity, 1);
});

test("known production drift is demoted while protected mathematical facets survive", () => {
  const wrong = discoveryCalibrationSignals("applied_mathematics", {
    title: "Lowland tapir transport: a veterinary case report",
    abstract: "Clinical transport protocol for a veterinary patient.",
  });
  assert.equal(wrong.likelyWrongType, true);
  assert.ok(wrong.priorityBoost <= -200);

  const relevant = discoveryCalibrationSignals("applied_mathematics", {
    title: "A Wasserstein stability estimate for a parabolic equation",
    abstract: "We prove a functional inequality for the Fokker-Planck gradient flow.",
  });
  assert.equal(relevant.likelyWrongType, false);
  assert.ok(relevant.facetIds.length >= 2);
  assert.ok(relevant.priorityBoost > 0);
});

test("only a matching identifier or unambiguous normalized title counts in lookup diagnostics", () => {
  const target = { title: "The CEO problem", doi: "10.1109/18.490552" };
  const different = { title: "The Byzantine CEO problem" };
  assert.ok(benchmarkTitleSimilarity(target.title, different.title) > 0.9);
  assert.equal(benchmarkMatch(target, different), "none");
  assert.equal(benchmarkMatch(target, { ...different, title: "The CEO problem", doi: "10.1109/ISIT.2008.4594945" }), "none");
  assert.equal(benchmarkMatch(target, { title: "The CEO problem [multiterminal source coding]", doi: "https://doi.org/10.1109/18.490552" }), "doi");
  assert.equal(benchmarkMatch(target, { title: "The CEO problem." }), "title");
});

test("focus and active problems stay ahead of rotating queries, including cached older plans", () => {
  const profile = "applied_mathematics";
  const specific = "randomized block Krylov error";
  const [baseline] = DOMAIN_PROFILES[profile].baselineQueries.days;
  const covered = mergeDomainQueryCoverage(profile, { days: [baseline, specific], months: [], years: [] }, "sample", 2);
  assert.deepEqual(covered.days,[specific]);
  assert.equal(covered.months.length, 1);
  assert.equal(covered.years.length, 1);
  const direct = {problemId:"problem", trackId:"track", days:"SVD approximation error", months:"spectral error", years:"subspace iteration"};
  assert.deepEqual(protectProblemQueries(covered,direct,2).days, [direct.days, specific]);
  const focused = mergeDomainQueryCoverage("information_theory", {days:["low delay channel coding"]}, "day", 2);
  assert.equal(focused.days[0], "low delay channel coding");
  assert.match(focused.days[1],/channel coding/i);
  assert.deepEqual(mergeDomainQueryCoverage("unknown",{days:["First route","first route"]}).days,["First route"]);
});

test("title vocabulary, punctuation, word boundaries and ambiguous acronyms", () => {
  const math = record => discoveryCalibrationSignals("applied_mathematics",record);
  assert.deepEqual(math({title:"Poincaré inequalities in stratified domains"}).facetIds,["functional_inequalities"]);
  assert.equal(math({title:"Optimal",abstract:"Transport studies",venue:"Wasserstein"}).priorityBoost,0);
  assert.equal(math({title:"KLS in patients: case reports"}).likelyWrongType,true);
  assert.equal(math({title:"Spectral gap, gradient flows, log-concave measures and optimal transport"}).priorityBoost,90);
  assert.equal(math({title:"A KLS conjecture",abstract:"medical imaging"}).likelyWrongType,false);
  assert.equal(math({title:"Stochastic localization and optical images"}).priorityBoost,
    math({title:"Stochastic localization, stochastic localization"}).priorityBoost);
});

for (const profileKey of ["information_theory", "applied_mathematics"]) {
  const records = buildBenchmarkReplayRecords(profileKey);
  test(profileKey + " keeps titles and judgments out of calibration and generated summaries", () => {
    assert.equal(new Set(records.map(record=>record.doi)).size,records.length);
    assert.ok(records.every(record => /^10\./.test(record.doi) && record.venue && !record.abstract && !record.abstractText && !record.reason && !record.sourceScore));
    const act = input => rankBenchmarkRecords(profileKey,input).map(({title,benchmarkScore,benchmarkSignals})=>[title,benchmarkScore,benchmarkSignals]);
    const swapped = records.map(record=>({...record, expected:record.expected==="wrong_type"?"relevant":"wrong_type",
      expectedFacet:"unrelated", doi:"10.1111/unrelated", reason:"a wrong category"})).reverse();
    assert.deepEqual(act(records),act(swapped));
    const runtime=JSON.stringify(DOMAIN_PROFILES[profileKey])+domainCoveragePrompt(profileKey);
    for(const record of records) {
      assert.equal(runtime.includes(record.title),false);
      assert.equal(runtime.includes(record.doi),false);
      const hints = discoveryCalibrationSignals(profileKey,record);
      assert.ok(!("goldLabel" in hints) && hints.priorityBoost<=90);
      assert.deepEqual(hints,discoveryCalibrationSignals(profileKey,{title:"Another perspective on "+record.title+" in a new setting"}));
    }
  });
  for (const stress of [false,true]) {
    test(profileKey + (stress?" adverse source scores":" neutral source scores") + " clear all original thresholds", () => {
      const input = buildBenchmarkReplayRecords(profileKey,{stress});
      if (stress) {
        const scoresFor = expected => input.filter(record=>record.expected===expected).map(record=>record.sourceScore);
        assert.ok(Math.min(...scoresFor("wrong_type"))>Math.max(...scoresFor("relevant")));
      }
      const result=evaluateDiscoveryRanking(profileKey,input,{k:10});
      assert.equal(result.passed,true,JSON.stringify(result.metrics));
      assert.equal(result.metrics.labelCoverage,1);
      assert.ok(result.metrics.recallAtK>=DISCOVERY_BENCHMARK_GATES.recallAtK);
      assert.ok(result.metrics.precisionAt10>=DISCOVERY_BENCHMARK_GATES.precisionAt10);
      assert.ok(result.metrics.wrongTypeRate<=DISCOVERY_BENCHMARK_GATES.wrongTypeRate);
      assert.ok(result.metrics.facetCoverage>=DISCOVERY_BENCHMARK_GATES.facetCoverage);
    });
  }
  test(profileKey+" uses a fixed denominator and refuses incomplete or duplicated evaluation pools",()=>{
    const one = evaluateDiscoveryRanking(profileKey,records,{k:1});
    assert.equal(one.metrics.recallAtK,0.1);
    assert.equal(one.metrics.precisionAt10,1);
    assert.equal(one.metrics.facetCoverage,0.25);
    const incomplete = records.filter(record=>record.expected==="relevant").slice(0,1);
    assert.equal(evaluateDiscoveryRanking(profileKey,incomplete).metrics.precisionAt10,0.1);
    for(const invalid of [[],incomplete,records.slice(1),[...records,...incomplete],
      [{...records[0],expected:undefined},...records.slice(1)],[{...records[0],title:""},...records.slice(1)]]) {
      assert.equal(evaluateDiscoveryRanking(profileKey,invalid).passed,false);
    }
    assert.throws(()=>evaluateDiscoveryRanking(profileKey,records,{k:NaN}),RangeError);
  });
}

test("monitor retrieval and both review passes import only runtime domain profiles", async () => {
  const [monitor, liveBenchmark, runtime] = await Promise.all([
    readFile(new URL("../app/api/monitor/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../scripts/run-discovery-benchmark.mjs", import.meta.url), "utf8"),
    readFile(new URL("../lib/discovery/domain-coverage.mjs",import.meta.url),"utf8"),
  ]);
  assert.match(monitor,/mergeDomainQueryCoverage/);
  assert.match(monitor,/discoveryCalibrationSignals/);
  assert.ok((monitor.match(/domainCoveragePrompt/g)||[]).length>=3);
  assert.doesNotMatch(monitor + runtime,/discovery-gold|discovery\/benchmark|DISCOVERY_GOLD_SETS|matchingGoldTitle|goldLabel/);
  assert.match(liveBenchmark,/knownTitleLookupRate/);
  assert.match(liveBenchmark,/domainTermHitRate/);
  assert.doesNotMatch(liveBenchmark,/best\.similarity >=|precisionAt10: directFit|recallAtK: retrieval/);
  assert.match(monitor, /continuous-recommendation-v17-core-evidence/);
  assert.match(liveBenchmark, /response\.headers\.get\("retry-after"\)/);
  assert.match(liveBenchmark, /pacedOpenAlexRequest/);
  assert.match(liveBenchmark, /openAlexBlockedUntil/);
  assert.match(liveBenchmark, /Promise\.allSettled\(\[openAlexSearch\(query, 10\), crossrefSearch\(query, 10\)\]\)/);
});

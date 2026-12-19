import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import {
  DISCOVERY_BENCHMARK_VERSION,
  DISCOVERY_GOLD_SETS,
  buildBenchmarkReplayRecords,
  rankBenchmarkRecords,
} from "../lib/discovery/benchmark.mjs";
import { diffDryRunRankings, materializeResearchTimeline } from "../lib/research-event-log.ts";

function parseArgs(argv) {
  const args = { k: 10, baseline: "", candidate: "", known: "" };
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === "--k" && argv[i + 1]) args.k = Math.max(1, Number(argv[++i]) || 10);
    else if (token === "--baseline" && argv[i + 1]) args.baseline = argv[++i];
    else if (token === "--candidate" && argv[i + 1]) args.candidate = argv[++i];
    else if (token === "--known" && argv[i + 1]) args.known = argv[++i];
  }
  return args;
}

function loadIdList(filePath) {
  const parsed = JSON.parse(readFileSync(filePath, "utf8"));
  if (Array.isArray(parsed)) {
    return parsed.map((item) => (typeof item === "string" ? item : item?.id || item?.title || "")).filter(Boolean);
  }
  if (parsed && Array.isArray(parsed.top10)) {
    return parsed.top10.map((item) => item?.id || item?.title || "").filter(Boolean);
  }
  throw new Error(`Expected JSON array or { top10: [...] } in ${filePath}`);
}

export function runOfflineRankingDryRun({ k = 10 } = {}) {
  const profiles = Object.keys(DISCOVERY_GOLD_SETS).map((profileKey) => {
    const ranked = rankBenchmarkRecords(profileKey, buildBenchmarkReplayRecords(profileKey));
    const baseline = ranked.map((record) => record.title);
    // Simulate a researcher having mastered the top-1 paper and dismissed rank #2 in the event log
    const events = [
      { id: "e1", timestamp: 1000, type: "paper_discovered", paperId: baseline[0] || "p0" },
      { id: "e2", timestamp: 1100, type: "reading_status_changed", paperId: baseline[0] || "p0", readingStatus: "mastered" },
      { id: "e3", timestamp: 1200, type: "paper_feedback", paperId: baseline[1] || "p1", feedback: "not_relevant", reasonCode: "duplicate_known" },
    ];
    const snapshot = materializeResearchTimeline(events);
    const knownIds = Object.values(snapshot.papers)
      .filter((paper) => paper.readingStatus === "mastered" || paper.feedback === "not_relevant")
      .map((paper) => paper.paperId);
    const knownSet = new Set(knownIds);
    // Use domain signals at selection time. Read reference labels only after ranking.
    const selected = ranked.filter(row => !knownSet.has(row.title) &&
      row.benchmarkSignals.facetIds.length > 0 && !row.benchmarkSignals.likelyWrongType).slice(0,k);
    const candidate = selected.map(row => row.title);
    const wrongTypeCount = selected.filter(row => row.expected === "wrong_type").length;
    const eligiblePositives = ranked.filter(row => row.expected === "relevant" && !knownSet.has(row.title)).length;
    const diff = diffDryRunRankings(baseline, candidate, { k, knownIds });
    return {
      profileKey,
      asOf: snapshot.asOf,
      appliedEvents: snapshot.appliedEvents,
      knownExcludedCount: knownIds.length,
      wrongTypeCount,
      unfilled: Math.max(0, k - candidate.length),
      passed: diff.knownLeakCount === 0 && wrongTypeCount === 0 && candidate.length === Math.min(k,eligiblePositives),
      diff,
    };
  });

  return {
    benchmarkVersion: DISCOVERY_BENCHMARK_VERSION,
    mode: "offline-dry-run-diff",
    k,
    passed: profiles.every((item) => item.passed),
    profiles,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = parseArgs(process.argv.slice(2));
  if (args.baseline && args.candidate) {
    const baselineIds = loadIdList(args.baseline);
    const candidateIds = loadIdList(args.candidate);
    const knownIds = args.known ? loadIdList(args.known) : [];
    const diff = diffDryRunRankings(baselineIds, candidateIds, { k: args.k, knownIds });
    process.stdout.write(`${JSON.stringify({ mode: "snapshot-diff", k: args.k, passed: diff.knownLeakCount === 0, diff }, null, 2)}\n`);
    if (diff.knownLeakCount > 0) process.exitCode = 1;
  } else {
    const report = runOfflineRankingDryRun({ k: args.k });
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
    if (!report.passed) process.exitCode = 1;
  }
}

import { readResearchAppSource } from "./helpers/source-bundles.mjs";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { emptyResearchMapState } from "../lib/research-map.ts";

test("an unavailable target workspace starts from an isolated empty research state", async () => {
  const first = emptyResearchMapState();
  const second = emptyResearchMapState();
  first.tracks.push({ id: "previous-space-route" });
  first.paperNetwork.coveredPaperIds.push("previous-space-paper");

  assert.equal(second.generated, false);
  assert.deepEqual(second.tracks, []);
  assert.deepEqual(second.paperNetwork.coveredPaperIds, []);
  assert.deepEqual(second.routePortfolio, {
    formalEvidenceCount: 0, structuralPaperCount: 0, discoveredCount: 0, queuedCount: 0, reviewingCount: 0,
    deepReviewedCount: 0, recommendedCount: 0, acceptedCount: 0,
    pendingEvidenceCount: 0, readyRouteCount: 0, degradedRouteCount: 0, pausedRouteCount: 0,
  });

  const client = await readResearchAppSource();
  const switchSpace = client.match(/const switchSpace = \(space: Space\) => \{([\s\S]*?)\n {2}\};/)?.[1] || "";
  assert.match(switchSpace, /setResearchMap\(emptyResearchMapState\(\)\)/);
  assert.match(switchSpace, /setSelectedThread\(null\)/);
  assert.match(switchSpace, /setResearchSynthesis\(null\)/);
  assert.match(switchSpace, /setResearchProblemState\(null\)/);
  assert.match(switchSpace, /setMonitor\(null\)/);
});

test("research-map API exposes one deduplicated route portfolio contract", async () => {
  const route = await readFile(new URL("../app/api/research-map/route.ts", import.meta.url), "utf8");

  assert.match(route, /RESEARCH_ROUTE_PORTFOLIO_COUNTS_SQL/);
  assert.match(route, /\.bind\(spaceId, spaceId, spaceId, spaceId\)\.first<RoutePortfolioCountRow>\(\)/);
  assert.match(route, /formalEvidenceCount:\s*routeCount\(routePortfolioCounts\?\.confirmed_evidence_count\)/);
  assert.match(route, /structuralPaperCount:\s*uniquePaperCount/);
  assert.match(route, /degradedRouteCount:\s*activeTracks\.filter\(\(track\) => \["partial", "retryable", "empty", "failed"\]/);
  assert.match(route, /pausedRouteCount:\s*tracks\.filter\(\(track\) => track\.monitoringStatus === "paused"\)/);
});

test("the route list keeps its next action and only offers maintenance when needed", async () => {
  const client = await readResearchAppSource();

  assert.equal(client.match(/<RoutePortfolioOverview attentionKind=/g)?.length, 1);
  assert.match(client, /onAction=\{handleRouteAttention\}/);
  assert.match(client, /下一步研究/);
  assert.match(client, /onClick=\{onAction\}/);
  assert.match(client, /const monitorReadyLabel = demo \?[\s\S]*? : monitorScanCompletionLabel\(monitor, locale\);/);
  assert.match(client, /monitor\?\.status === "ready" \? monitorReadyLabel : t\.neverScanned/);
  const routeList = client.slice(client.indexOf("<ResearchLeads tracks="),client.indexOf("routeBrowseTrack && <section"));
  assert.doesNotMatch(routeList, /更新记录|RouteUpdateRecords|评估队列/);
  assert.match(routeList, /secondaryAction=\{routeStructureAction\}/);
  assert.match(client, /const routeStructureAction = !demo && activeSpaceSupportsLearning && researchMap\.needsStructure \? \([\s\S]*?organizeResearchRoutes\("structure"\)/);
});

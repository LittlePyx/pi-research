import type { DiscoveryCalibration } from "./domain-coverage.mjs";

export type BenchmarkRecord = {
  title: string;
  doi?: string;
  expectedFacet?: string;
  abstract?: string;
  abstractText?: string;
  venue?: string;
  expected?: "relevant" | "wrong_type" | "adjacent";
  sourceScore?: number;
};

export declare function normalizeBenchmarkText(value: unknown): string;
export declare function benchmarkTitleSimilarity(left: unknown, right: unknown): number;
export declare function benchmarkMatch(target: { title: string; doi?: string; aliases?: string[] }, candidate: BenchmarkRecord): "doi" | "title" | "none";
export declare function buildBenchmarkReplayRecords(profileKey: string, options?: { stress?: boolean }): BenchmarkRecord[];
export declare function rankBenchmarkRecords(profileKey: string, records: BenchmarkRecord[]): Array<BenchmarkRecord & { benchmarkSignals: DiscoveryCalibration; benchmarkScore: number }>;
export declare function evaluateDiscoveryRanking(profileKey: string, records: BenchmarkRecord[], options?: { k?: number }): {
  profileKey: string;
  benchmarkVersion: string;
  k: number;
  metrics: { recallAtK: number; precisionAt10: number; wrongTypeRate: number; facetCoverage: number; labelCoverage: number };
  gates: Record<string, boolean>;
  passed: boolean;
  ranked: Array<BenchmarkRecord & { benchmarkSignals: DiscoveryCalibration; benchmarkScore: number }>;
};

export declare const DISCOVERY_BENCHMARK_GATES: Readonly<{ recallAtK: number; precisionAt10: number; wrongTypeRate: number; facetCoverage: number }>;
export declare const DISCOVERY_BENCHMARK_VERSION: string;
export declare const DISCOVERY_GOLD_SETS: Record<string, unknown>;

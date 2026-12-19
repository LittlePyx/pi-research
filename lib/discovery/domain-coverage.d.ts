export type Horizon = "days" | "months" | "years";
export type DomainProfile = {
  label: string;
  facets: { id: string; label: string; terms: string[] }[];
  baselineQueries: Record<Horizon, string[]>;
  exclusionSignals: string[];
};
export declare const DOMAIN_PROFILES: Readonly<Record<string, DomainProfile>>;
export type DiscoveryCalibration = {
  facetIds: string[];
  facetScore: number;
  exclusionSignals: string[];
  likelyWrongType: boolean;
  priorityBoost: number;
};
export declare function discoveryCalibrationSignals(profileKey: string, record: {
  title?: string; abstract?: string; abstractText?: string; venue?: string;
}): DiscoveryCalibration;
export declare function domainPriority(score: number, signals: DiscoveryCalibration): number;
export declare function mergeDomainQueryCoverage(profileKey: string, queries: Partial<Record<Horizon, string[]>>, selector?: string, limit?: number): Record<Horizon, string[]>;
export declare function domainCoveragePrompt(profileKey: string): string;

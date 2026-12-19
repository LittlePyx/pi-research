export type ResearchActionSchema = {
  type: "object";
  properties: Record<string, Record<string, unknown>>;
  required: readonly string[];
};

export type ResearchActionSpec = {
  name: string;
  description: string;
  transport: "http_get" | "offline";
  httpPath?: string;
  inputSchema: ResearchActionSchema;
  buildQuery?: (args: Record<string, unknown>) => Record<string, string | undefined>;
};

export function requireNonEmptyString(args: Record<string, unknown>, key: string) {
  const value = typeof args[key] === "string" ? args[key].trim() : "";
  if (!value) throw new Error(`Missing required string argument: ${key}`);
  return value;
}

/**
 * Single source of truth for read-only & offline Pi Research actions,
 * shared by the MCP Server and HTTP client adapters so schemas never drift.
 */
export const RESEARCH_ACTIONS_REGISTRY: readonly ResearchActionSpec[] = [
  {
    name: "pi_search_library",
    description:
      "Search papers in a Pi Research space across title, authors, DOI, venue, abstract insights, and reading notes.",
    transport: "http_get",
    httpPath: "/api/library/search",
    inputSchema: {
      type: "object",
      properties: {
        spaceId: { type: "string", description: "Target Pi Research space ID." },
        query: { type: "string", description: "Search text (title, author, DOI, keyword, or note)." },
        filter: { type: "string", enum: ["all", "inbox", "accepted", "dismissed"] },
        sort: { type: "string", enum: ["priority", "newest", "quality"] },
        page: { type: "number", minimum: 1 },
      },
      required: ["spaceId"],
    },
    buildQuery: (args) => ({
      spaceId: requireNonEmptyString(args, "spaceId"),
      q: typeof args.query === "string" ? args.query.trim() : undefined,
      filter: typeof args.filter === "string" ? args.filter : undefined,
      sort: typeof args.sort === "string" ? args.sort : undefined,
      page: typeof args.page === "number" && Number.isFinite(args.page) ? String(Math.max(1, Math.floor(args.page))) : undefined,
    }),
  },
  {
    name: "pi_get_today_brief",
    description:
      "Retrieve the latest frozen Today research brief, query plan summary, and verified paper recommendations for a space.",
    transport: "http_get",
    httpPath: "/api/task-brief",
    inputSchema: {
      type: "object",
      properties: {
        spaceId: { type: "string", description: "Target Pi Research space ID." },
        editionId: { type: "string", description: "Optional historical edition snapshot ID." },
      },
      required: ["spaceId"],
    },
    buildQuery: (args) => {
      const spaceId = requireNonEmptyString(args, "spaceId");
      const editionId = typeof args.editionId === "string" ? args.editionId.trim() : undefined;
      return { spaceId, ...(editionId ? { archive: "1", editionId } : {}) };
    },
  },
  {
    name: "pi_get_research_memory",
    description:
      "Retrieve explicit user preference signals, scope boundaries, and active inferred signals for a Pi Research space.",
    transport: "http_get",
    httpPath: "/api/preference-signals",
    inputSchema: {
      type: "object",
      properties: {
        spaceId: { type: "string", description: "Target Pi Research space ID." },
      },
      required: ["spaceId"],
    },
    buildQuery: (args) => ({ spaceId: requireNonEmptyString(args, "spaceId") }),
  },
  {
    name: "pi_expand_citations",
    description:
      "Inspect bounded provider-backed references and citations for a library paper in a Pi Research space.",
    transport: "http_get",
    httpPath: "/api/library-graph",
    inputSchema: {
      type: "object",
      properties: {
        spaceId: { type: "string", description: "Target Pi Research space ID." },
        paperId: { type: "string", description: "Monitored paper ID in the space." },
      },
      required: ["spaceId", "paperId"],
    },
    buildQuery: (args) => ({
      spaceId: requireNonEmptyString(args, "spaceId"),
      paperId: requireNonEmptyString(args, "paperId"),
    }),
  },
  {
    name: "pi_verify_abstract_evidence",
    description:
      "Run deterministic abstract evidence splitting and preflight readiness checks offline against a paper title and abstract.",
    transport: "offline",
    inputSchema: {
      type: "object",
      properties: {
        title: { type: "string", description: "Paper title." },
        abstractText: { type: "string", description: "Raw paper abstract text." },
        availableFields: {
          type: "array",
          items: { type: "string" },
          description: "Optional list of populated recommendation fields to check against required fields.",
        },
      },
      required: ["title", "abstractText"],
    },
  },
];

export function findResearchAction(name: string) {
  return RESEARCH_ACTIONS_REGISTRY.find((action) => action.name === name);
}

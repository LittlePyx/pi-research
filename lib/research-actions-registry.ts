export type ResearchActionSchema = {
  type: "object";
  properties: Record<string, Record<string, unknown>>;
  required: readonly string[];
};

export type ResearchActionSpec = {
  name: string;
  description: string;
  transport: "http_get" | "http_text_get" | "http_post" | "http_patch" | "offline";
  httpPath?: string;
  inputSchema: ResearchActionSchema;
  buildQuery?: (args: Record<string, unknown>) => Record<string, string | undefined>;
  buildBody?: (args: Record<string, unknown>) => Record<string, unknown>;
};

export function requireNonEmptyString(args: Record<string, unknown>, key: string) {
  const value = typeof args[key] === "string" ? args[key].trim() : "";
  if (!value) throw new Error(`Missing required string argument: ${key}`);
  return value;
}

function feedbackKind(args: Record<string, unknown>) {
  const kind = requireNonEmptyString(args, "feedback");
  if (!["save","later","relevant","not_relevant"].includes(kind)) throw Error("Invalid feedback");
  return kind;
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
        sort: { type: "string", enum: ["priority", "newest", "published", "quality"] },
        page: { type: "integer", minimum: 1 },
      },
      required: ["spaceId"],
    },
    buildQuery: (args) => ({
      spaceId: requireNonEmptyString(args, "spaceId"),
      q: typeof args.query === "string" ? args.query.trim() : undefined,
      filter: typeof args.filter === "string" ? args.filter : undefined,
      sort: typeof args.sort === "string" ? args.sort : undefined,
      offset: typeof args.page === "number" && Number.isSafeInteger(args.page) ? String(Math.max(0,args.page-1)*60) : undefined,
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
    name: "pi_get_paper_sections",
    description:
      "Fetch live bounded full-text section excerpts (Introduction, Method, Experiments, Limitations) from arXiv HTML for a paper in a Pi Research space without persisting full text.",
    transport: "http_get",
    httpPath: "/api/paper-sections",
    inputSchema: {
      type: "object",
      properties: {
        spaceId: { type: "string", description: "Target Pi Research space ID." },
        paperId: { type: "string", description: "Monitored paper ID or canonical ID in the space." },
      },
      required: ["spaceId", "paperId"],
    },
    buildQuery: (args) => ({
      spaceId: requireNonEmptyString(args, "spaceId"),
      paperId: requireNonEmptyString(args, "paperId"),
    }),
  },
  {
    name: "pi_export_library",
    description:
      "Export papers and reading notes from a Pi Research space as Obsidian Markdown cards, BibTeX, RIS, or JSON.",
    transport: "http_text_get",
    httpPath: "/api/library",
    inputSchema: {
      type: "object",
      properties: {
        spaceId: { type: "string", description: "Target Pi Research space ID." },
        format: { type: "string", enum: ["markdown", "bibtex", "ris", "json"] },
        scope: { type: "string", enum: ["accepted", "all"] },
      },
      required: ["spaceId"],
    },
    buildQuery: (args) => ({
      spaceId: requireNonEmptyString(args, "spaceId"),
      format: typeof args.format === "string" ? args.format : "markdown",
      scope: typeof args.scope === "string" ? args.scope : "accepted",
    }),
  },
  {
    name: "pi_save_reading_note",
    description:
      "Update a paper's reading status and reading note inside a Pi Research space without affecting other spaces.",
    transport: "http_patch",
    httpPath: "/api/library",
    inputSchema: {
      type: "object",
      properties: {
        spaceId: { type: "string", description: "Target Pi Research space ID." },
        paperId: { type: "string", description: "Monitored paper ID in the space." },
        status: { type: "string", enum: ["unread", "queued", "reading", "read", "mastered", "cited"] },
        note: { type: "string", description: "Omit to preserve an existing note. Supply an empty string to clear it. Maximum 3000 characters." },
        analyze: { type: "boolean", description: "Whether to trigger Pi reading-memory distillation." },
      },
      required: ["spaceId", "paperId", "status"],
    },
    buildBody: (args) => ({
      spaceId: requireNonEmptyString(args, "spaceId"),
      paperId: requireNonEmptyString(args, "paperId"),
      status: requireNonEmptyString(args, "status"),
      ...(typeof args.note === "string" ? { note: args.note.slice(0, 3000) } : {}),
      ...(typeof args.analyze === "boolean" ? { analyze: args.analyze } : {}),
    }),
  },
  {
    name: "pi_record_paper_feedback",
    description:
      "Record explicit researcher relevance feedback (relevant, not_relevant, later, or save) for a paper in a space.",
    transport: "http_post",
    httpPath: "/api/feedback",
    inputSchema: {
      type: "object",
      properties: {
        spaceId: { type: "string", description: "Target Pi Research space ID." },
        paperId: { type: "string", description: "Monitored paper ID in the space." },
        feedback: { type: "string", enum: ["relevant", "not_relevant", "later", "save"] },
        reasonCode: { type: "string", description: "Optional structured feedback reason code." },
        note: { type: "string", description: "Optional short explanation." },
      },
      required: ["spaceId", "paperId", "feedback"],
    },
    buildBody: (args) => ({
      spaceId: requireNonEmptyString(args, "spaceId"),
      paperId: requireNonEmptyString(args, "paperId"),
      kind: feedbackKind(args),
      value: true,
      ...(typeof args.reasonCode === "string" && args.reasonCode.trim() ? { reasonCode: args.reasonCode.trim() } : {}),
      ...(typeof args.note === "string" && args.note.trim() ? { note: args.note.trim().slice(0, 500) } : {}),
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

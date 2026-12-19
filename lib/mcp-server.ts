import {
  abstractEvidenceUnits,
  recommendationEvidencePreflight,
  RECOMMENDATION_VERIFICATION_FIELDS,
} from "./evidence-verification.ts";

export type McpJsonRpcRequest = {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
};

export type McpJsonRpcResponse = {
  jsonrpc: "2.0";
  id: string | number | null;
  result?: unknown;
  error?: { code: number; message: string };
};

export type PiMcpClient = {
  getJson: (path: string, params?: Record<string, string | undefined>) => Promise<unknown>;
};

export const PI_MCP_SERVER_INFO = {
  name: "pi-research-mcp",
  version: "0.1.0",
};

export const PI_MCP_TOOLS = [
  {
    name: "pi_search_library",
    description:
      "Search papers in a Pi Research space across title, authors, DOI, venue, abstract insights, and reading notes.",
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
  },
  {
    name: "pi_get_today_brief",
    description:
      "Retrieve the latest frozen Today research brief, query plan summary, and verified paper recommendations for a space.",
    inputSchema: {
      type: "object",
      properties: {
        spaceId: { type: "string", description: "Target Pi Research space ID." },
        editionId: { type: "string", description: "Optional historical edition snapshot ID." },
      },
      required: ["spaceId"],
    },
  },
  {
    name: "pi_get_research_memory",
    description:
      "Retrieve explicit user preference signals, scope boundaries, and active inferred signals for a Pi Research space.",
    inputSchema: {
      type: "object",
      properties: {
        spaceId: { type: "string", description: "Target Pi Research space ID." },
      },
      required: ["spaceId"],
    },
  },
  {
    name: "pi_expand_citations",
    description:
      "Inspect bounded provider-backed references and citations for a library paper in a Pi Research space.",
    inputSchema: {
      type: "object",
      properties: {
        spaceId: { type: "string", description: "Target Pi Research space ID." },
        paperId: { type: "string", description: "Monitored paper ID in the space." },
      },
      required: ["spaceId", "paperId"],
    },
  },
  {
    name: "pi_verify_abstract_evidence",
    description:
      "Run deterministic abstract evidence splitting and preflight readiness checks offline against a paper title and abstract.",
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
] as const;

function textResult(payload: unknown, isError = false) {
  return {
    content: [{ type: "text", text: typeof payload === "string" ? payload : JSON.stringify(payload, null, 2) }],
    ...(isError ? { isError: true } : {}),
  };
}

function requiredString(args: Record<string, unknown>, key: string) {
  const value = typeof args[key] === "string" ? args[key].trim() : "";
  if (!value) throw new Error(`Missing required string argument: ${key}`);
  return value;
}

export function createPiMcpDispatcher(client: PiMcpClient) {
  return async function handleMcpRequest(request: McpJsonRpcRequest): Promise<McpJsonRpcResponse | null> {
    if (!request || typeof request !== "object" || request.jsonrpc !== "2.0" || typeof request.method !== "string") {
      return { jsonrpc: "2.0", id: request?.id ?? null, error: { code: -32600, message: "Invalid JSON-RPC 2.0 request" } };
    }
    const id = request.id ?? null;
    const isNotification = request.id === undefined;

    if (request.method === "notifications/initialized" || request.method === "notifications/cancelled") {
      return null;
    }
    if (request.method === "ping") {
      return isNotification ? null : { jsonrpc: "2.0", id, result: {} };
    }
    if (request.method === "initialize") {
      return {
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: "2025-03-26",
          capabilities: { tools: { listChanged: false } },
          serverInfo: PI_MCP_SERVER_INFO,
        },
      };
    }
    if (request.method === "tools/list") {
      return { jsonrpc: "2.0", id, result: { tools: PI_MCP_TOOLS } };
    }
    if (request.method === "tools/call") {
      const params = request.params && typeof request.params === "object" ? request.params : {};
      const name = typeof params.name === "string" ? params.name : "";
      const args = params.arguments && typeof params.arguments === "object" && !Array.isArray(params.arguments)
        ? params.arguments as Record<string, unknown>
        : {};
      try {
        if (name === "pi_search_library") {
          const spaceId = requiredString(args, "spaceId");
          const data = await client.getJson("/api/library/search", {
            spaceId,
            q: typeof args.query === "string" ? args.query.trim() : undefined,
            filter: typeof args.filter === "string" ? args.filter : undefined,
            sort: typeof args.sort === "string" ? args.sort : undefined,
            page: typeof args.page === "number" && Number.isFinite(args.page) ? String(Math.max(1, Math.floor(args.page))) : undefined,
          });
          return { jsonrpc: "2.0", id, result: textResult(data) };
        }
        if (name === "pi_get_today_brief") {
          const spaceId = requiredString(args, "spaceId");
          const editionId = typeof args.editionId === "string" ? args.editionId.trim() : undefined;
          const data = await client.getJson("/api/task-brief", {
            spaceId,
            ...(editionId ? { archive: "1", editionId } : {}),
          });
          return { jsonrpc: "2.0", id, result: textResult(data) };
        }
        if (name === "pi_get_research_memory") {
          const spaceId = requiredString(args, "spaceId");
          const data = await client.getJson("/api/preference-signals", { spaceId });
          return { jsonrpc: "2.0", id, result: textResult(data) };
        }
        if (name === "pi_expand_citations") {
          const spaceId = requiredString(args, "spaceId");
          const paperId = requiredString(args, "paperId");
          const data = await client.getJson("/api/library-graph", { spaceId, paperId });
          return { jsonrpc: "2.0", id, result: textResult(data) };
        }
        if (name === "pi_verify_abstract_evidence") {
          const title = requiredString(args, "title");
          const abstractText = requiredString(args, "abstractText");
          const units = abstractEvidenceUnits(abstractText);
          const availableFields = Array.isArray(args.availableFields)
            ? args.availableFields.filter((item): item is string => typeof item === "string")
            : [...RECOMMENDATION_VERIFICATION_FIELDS];
          const preflight = recommendationEvidencePreflight({
            title,
            availableFields,
            requiredFields: ["summary", "whyRead", "contribution"],
            evidenceUnits: units,
          });
          return { jsonrpc: "2.0", id, result: textResult({ preflight, evidenceUnits: units }) };
        }
        return { jsonrpc: "2.0", id, error: { code: -32601, message: `Unknown tool: ${name}` } };
      } catch (error) {
        const message = error instanceof Error ? error.message : "Tool execution failed";
        return { jsonrpc: "2.0", id, result: textResult({ error: message }, true) };
      }
    }
    return isNotification ? null : { jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${request.method}` } };
  };
}

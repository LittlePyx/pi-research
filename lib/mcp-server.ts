import {
  abstractEvidenceUnits,
  recommendationEvidencePreflight,
  RECOMMENDATION_VERIFICATION_FIELDS,
} from "./evidence-verification.ts";
import {
  findResearchAction,
  requireNonEmptyString,
  RESEARCH_ACTIONS_REGISTRY,
} from "./research-actions-registry.ts";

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
  getText?: (path: string, params?: Record<string, string | undefined>) => Promise<string>;
  postJson?: (path: string, body: Record<string, unknown>) => Promise<unknown>;
  patchJson?: (path: string, body: Record<string, unknown>) => Promise<unknown>;
};

export const PI_MCP_SERVER_INFO = {
  name: "pi-research-mcp",
  version: "0.1.0",
};

export const PI_MCP_TOOLS = RESEARCH_ACTIONS_REGISTRY.map((action) => ({
  name: action.name,
  description: action.description,
  inputSchema: action.inputSchema,
}));

function textResult(payload: unknown, isError = false) {
  return {
    content: [{ type: "text", text: typeof payload === "string" ? payload : JSON.stringify(payload, null, 2) }],
    ...(isError ? { isError: true } : {}),
  };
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
      const action = findResearchAction(name);
      if (!action) {
        return { jsonrpc: "2.0", id, error: { code: -32601, message: `Unknown tool: ${name}` } };
      }
      try {
        if (action.transport === "http_get" && action.httpPath && action.buildQuery) {
          const data = await client.getJson(action.httpPath, action.buildQuery(args));
          return { jsonrpc: "2.0", id, result: textResult(data) };
        }
        if (action.transport === "http_text_get" && action.httpPath && action.buildQuery) {
          if (!client.getText) throw new Error(`Text export client is not configured for ${action.name}`);
          const text = await client.getText(action.httpPath, action.buildQuery(args));
          return { jsonrpc: "2.0", id, result: textResult(text) };
        }
        if (action.transport === "http_post" && action.httpPath && action.buildBody) {
          if (!client.postJson) throw new Error(`Write client is not configured for ${action.name}`);
          const data = await client.postJson(action.httpPath, action.buildBody(args));
          return { jsonrpc: "2.0", id, result: textResult(data) };
        }
        if (action.transport === "http_patch" && action.httpPath && action.buildBody) {
          if (!client.patchJson) throw new Error(`Write client is not configured for ${action.name}`);
          const data = await client.patchJson(action.httpPath, action.buildBody(args));
          return { jsonrpc: "2.0", id, result: textResult(data) };
        }
        if (action.name === "pi_verify_abstract_evidence") {
          const title = requireNonEmptyString(args, "title");
          const abstractText = requireNonEmptyString(args, "abstractText");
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
        return { jsonrpc: "2.0", id, error: { code: -32601, message: `Unsupported action: ${name}` } };
      } catch (error) {
        const message = error instanceof Error ? error.message : "Tool execution failed";
        return { jsonrpc: "2.0", id, result: textResult({ error: message }, true) };
      }
    }
    return isNotification ? null : { jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${request.method}` } };
  };
}

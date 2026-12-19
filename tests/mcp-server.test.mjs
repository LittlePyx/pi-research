import assert from "node:assert/strict";
import test from "node:test";
import { createPiMcpDispatcher, PI_MCP_TOOLS } from "../lib/mcp-server.ts";

test("MCP server initializes, lists all Pi Research tools, and handles ping", async () => {
  const calls = [];
  const dispatch = createPiMcpDispatcher({
    async getJson(path, params) {
      calls.push({ path, params });
      return { ok: true };
    },
  });

  const init = await dispatch({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} });
  assert.equal(init.result.serverInfo.name, "pi-research-mcp");
  assert.equal(await dispatch({ jsonrpc: "2.0", method: "notifications/initialized" }), null);

  const listed = await dispatch({ jsonrpc: "2.0", id: 2, method: "tools/list" });
  assert.equal(listed.result.tools.length, PI_MCP_TOOLS.length);
  assert.deepEqual(
    listed.result.tools.map((tool) => tool.name),
    ["pi_search_library", "pi_get_today_brief", "pi_get_research_memory", "pi_expand_citations", "pi_verify_abstract_evidence"],
  );

  const ping = await dispatch({ jsonrpc: "2.0", id: 3, method: "ping" });
  assert.deepEqual(ping.result, {});
  assert.equal(calls.length, 0);
});

test("MCP server routes space-scoped library, brief, memory, and citation queries cleanly", async () => {
  const calls = [];
  const dispatch = createPiMcpDispatcher({
    async getJson(path, params) {
      calls.push({ path, params });
      return { path, params };
    },
  });

  const search = await dispatch({
    jsonrpc: "2.0",
    id: 10,
    method: "tools/call",
    params: { name: "pi_search_library", arguments: { spaceId: "space-1", query: "erasure", filter: "accepted", page: 2 } },
  });
  assert.equal(search.result.isError, undefined);
  assert.deepEqual(calls[0], { path: "/api/library/search", params: { spaceId: "space-1", q: "erasure", filter: "accepted", sort: undefined, page: "2" } });

  await dispatch({
    jsonrpc: "2.0",
    id: 11,
    method: "tools/call",
    params: { name: "pi_get_today_brief", arguments: { spaceId: "space-1", editionId: "ed-9" } },
  });
  assert.deepEqual(calls[1], { path: "/api/task-brief", params: { spaceId: "space-1", archive: "1", editionId: "ed-9" } });

  await dispatch({
    jsonrpc: "2.0",
    id: 12,
    method: "tools/call",
    params: { name: "pi_get_research_memory", arguments: { spaceId: "space-1" } },
  });
  assert.deepEqual(calls[2], { path: "/api/preference-signals", params: { spaceId: "space-1" } });

  await dispatch({
    jsonrpc: "2.0",
    id: 13,
    method: "tools/call",
    params: { name: "pi_expand_citations", arguments: { spaceId: "space-1", paperId: "p-42" } },
  });
  assert.deepEqual(calls[3], { path: "/api/library-graph", params: { spaceId: "space-1", paperId: "p-42" } });
});

test("pi_verify_abstract_evidence runs offline deterministic preflight and returns error for missing args", async () => {
  const dispatch = createPiMcpDispatcher({
    async getJson() { throw new Error("Offline tool must not call API"); },
  });

  const valid = await dispatch({
    jsonrpc: "2.0",
    id: 20,
    method: "tools/call",
    params: {
      name: "pi_verify_abstract_evidence",
      arguments: {
        title: "Quantum Erasure Bounds",
        abstractText: "We prove finite-blocklength capacity bounds for the quantum erasure channel with classical feedback under explicit regularity assumptions.",
      },
    },
  });
  const parsed = JSON.parse(valid.result.content[0].text);
  assert.equal(parsed.preflight.ready, true);
  assert.ok(parsed.evidenceUnits.length >= 1);

  const missing = await dispatch({
    jsonrpc: "2.0",
    id: 21,
    method: "tools/call",
    params: { name: "pi_search_library", arguments: {} },
  });
  assert.equal(missing.result.isError, true);
  assert.match(missing.result.content[0].text, /spaceId/);
});

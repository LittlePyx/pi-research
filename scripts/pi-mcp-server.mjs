#!/usr/bin/env node
import readline from "node:readline";
import { createPiMcpDispatcher } from "../lib/mcp-server.ts";

const baseUrl = (process.env.PI_RESEARCH_URL || "http://127.0.0.1:3000").replace(/\/+$/, "");
const workspaceCookie = process.env.PI_WORKSPACE_COOKIE || "";

const dispatch = createPiMcpDispatcher({
  async getJson(path, params = {}) {
    const url = new URL(path, baseUrl + "/");
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== "") url.searchParams.set(key, value);
    }
    const headers = { Accept: "application/json" };
    if (workspaceCookie) headers.Cookie = workspaceCookie;
    const response = await fetch(url, { headers, signal: AbortSignal.timeout(20_000) });
    if (!response.ok) throw new Error(`Pi Research API ${path} returned HTTP ${response.status}`);
    return response.json();
  },
  async getText(path, params = {}) {
    const url = new URL(path, baseUrl + "/");
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== "") url.searchParams.set(key, value);
    }
    const headers = { Accept: "text/markdown, text/plain, application/json" };
    if (workspaceCookie) headers.Cookie = workspaceCookie;
    const response = await fetch(url, { headers, signal: AbortSignal.timeout(20_000) });
    if (!response.ok) throw new Error(`Pi Research API ${path} returned HTTP ${response.status}`);
    return response.text();
  },
  async postJson(path, body) {
    const url = new URL(path, baseUrl + "/");
    const headers = { "Content-Type": "application/json", Accept: "application/json" };
    if (workspaceCookie) headers.Cookie = workspaceCookie;
    const response = await fetch(url, { method: "POST", headers, body: JSON.stringify(body), signal: AbortSignal.timeout(20_000) });
    if (!response.ok) throw new Error(`Pi Research API POST ${path} returned HTTP ${response.status}`);
    return response.json();
  },
  async patchJson(path, body) {
    const url = new URL(path, baseUrl + "/");
    const headers = { "Content-Type": "application/json", Accept: "application/json" };
    if (workspaceCookie) headers.Cookie = workspaceCookie;
    const response = await fetch(url, { method: "PATCH", headers, body: JSON.stringify(body), signal: AbortSignal.timeout(20_000) });
    if (!response.ok) throw new Error(`Pi Research API PATCH ${path} returned HTTP ${response.status}`);
    return response.json();
  },
});

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on("line", async (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  try {
    const request = JSON.parse(trimmed);
    const response = await dispatch(request);
    if (response) process.stdout.write(JSON.stringify(response) + "\n");
  } catch {
    process.stdout.write(
      JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }) + "\n",
    );
  }
});

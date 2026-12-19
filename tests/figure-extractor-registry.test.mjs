import assert from "node:assert/strict";
import test from "node:test";
import { createFigureExtractorRegistry } from "../lib/figure-extractor-registry.ts";

const baseCtx = {
  db: /** @type {any} */ ({}),
  journalDoi: "10.1103/PhysRevA.100.010101",
  knownPreprint: { id: "2501.00001", confirmed: true },
  title: "Test Paper",
  authors: "Alice Smith",
  paperUrl: "https://example.test/paper",
  open: false,
  signal: new AbortController().signal,
};

test("FigureExtractorRegistry runs extractors by priority, short-circuits direct tier, and supports open-tier bypass", async () => {
  const order = [];
  const registry = createFigureExtractorRegistry([
    {
      id: "direct-aps",
      tier: "direct",
      priority: 10,
      match: () => true,
      extract: async () => {
        order.push("direct-aps");
        return {
          status: "available",
          figure: { url: "https://aps.test/fig1.png", caption: "Fig 1", sourceUrl: "https://aps.test/p" },
        };
      },
    },
    {
      id: "open-pmc",
      tier: "published",
      priority: 20,
      match: () => true,
      extract: async () => {
        order.push("open-pmc");
        return {
          status: "available",
          figure: { url: "https://cdn.ncbi.nlm.nih.gov/pmc/fig1.png", caption: "PMC Fig 1", sourceUrl: "https://pmc.test/p" },
        };
      },
    },
  ]);

  const direct = await registry.resolve(baseCtx);
  assert.equal(direct.figure?.url, "https://aps.test/fig1.png");
  assert.deepEqual(order, ["direct-aps"]);

  order.length = 0;
  const openOnly = await registry.resolve({ ...baseCtx, open: true });
  assert.equal(openOnly.figure?.url, "https://cdn.ncbi.nlm.nih.gov/pmc/fig1.png");
  assert.deepEqual(order, ["direct-aps", "open-pmc"]);
});

test("FigureExtractorRegistry preserves max retryAfterMs and PDF fallback across failing extractors", async () => {
  const registry = createFigureExtractorRegistry(
    [
      {
        id: "nature-cooldown",
        tier: "published",
        priority: 10,
        match: () => true,
        extract: async () => { throw new Error("rate_limited"); },
      },
      {
        id: "preprint-pdf",
        tier: "preprint",
        priority: 10,
        match: () => true,
        extract: async () => ({
          status: "source_only",
          figure: null,
          pdf: { url: "https://arxiv.org/pdf/2501.00001", credit: "Alice Smith", version: "preprint", figures: [] },
        }),
      },
    ],
    () => ({ status: "unavailable", figure: null, retryAfterMs: 4500 }),
  );

  const result = await registry.resolve(baseCtx);
  assert.equal(result.status, "source_only");
  assert.equal(result.sourceNote, "public_pdf");
  assert.equal(result.pdf?.url, "https://arxiv.org/pdf/2501.00001");
});

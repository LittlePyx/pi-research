import test from "node:test";
import assert from "node:assert/strict";
import { createCrossrefReader } from "../lib/discovery/crossref-reader.ts";
import { discoverOnlineJournalWorks } from "../lib/discovery/journal-online.ts";

const page = (items, total = items.length) => Response.json({message: {items, "total-results": total}});
test("journal pagination retries its exact second page and recovers an online-today match", async () => {
  const topic = "planet transit velocity mass";
  const journal = {"container-title": ["Journal"], ISSN: ["1234-567X"], title: [topic]};
  const today = {DOI: "online-today", title: [topic], "published-online": {"date-parts": [[2026,12,9]]}};
  const offsets = [];
  const reader = createCrossrefReader(async url => {
    if (url.pathname === "/works") return page(["seed-a", "seed-b"].map(DOI => ({...journal, DOI})));
    const offset = Number(url.searchParams.get("offset"));
    offsets.push(offset);
    if (!offset) return page(Array(80).fill({}), 81);
    if (offsets.length === 2) return new Response(null, {status: 429, headers: {"Retry-After": "0.4"}});
    return page([today], 81);
  });
  const result = await discoverOnlineJournalWorks([topic], "2026-12-09", url => reader.read(url, "directory", Date.now() + 5000));
  assert.deepEqual(offsets, [0,80,80]);
  assert.equal(result.feeds[0].todayReviewed, 1);
  assert.equal(result.feeds[0].todayMatched, 1);
  assert.equal(result.feeds[0].works[0].DOI, today.DOI);
  assert.equal(result.feeds[0].error, undefined);
  assert.equal(reader.metrics.directory429s, 1);
});
test("search and directory share start spacing, concurrency, and long Retry-After", async () => {
  const starts = [];
  let active = 0, max = 0;
  const reader = createCrossrefReader(async url => {
    starts.push(Date.now()); max = Math.max(max, ++active);
    await new Promise(resolve => setTimeout(resolve, 1250)); active--;
    return url.pathname === "/last" ? new Response(null, {status: 429, headers: {"Retry-After": "120"}}) : page([]);
  });
  const deadline = Date.now() + 9000;
  const settled = await Promise.allSettled(["a","b","c","last"].map((id,i) =>
    reader.read(new URL("https://example.org/" + id), i % 2 ? "search" : "directory", deadline)));
  assert.equal(max, 3);
  assert.deepEqual(settled.map(r => r.status), ["fulfilled","fulfilled","fulfilled","rejected"]);
  assert.ok(starts.slice(1).every((time,i) => time - starts[i] >= 470));
  await assert.rejects(reader.read(new URL("https://example.org/new"), "directory", deadline), /rate limiting/);
  assert.equal(starts.length,4);
});
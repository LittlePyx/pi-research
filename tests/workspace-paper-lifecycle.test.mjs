import test from "node:test";
import assert from "node:assert/strict";
import {workbookLookup} from "../lib/workbook-lookup.ts";
import {getEventListeners} from "node:events";
import {workspaceFetch, watchWorkspaceReads} from "../lib/workspace-request.ts";

test("leaving cancels pending reads and always detaches the listener", async () => {
  const previous = {window: globalThis.window, fetch: globalThis.fetch};
  const win = Object.assign(new EventTarget(), {location: {pathname: "/"}});
  globalThis.window = win;
  const listeners = () => getEventListeners(win, "beforeunload").length;
  const pending = [];
  globalThis.fetch = (url, options) => new Promise((resolve, reject) => {
    pending.push({url, signal: options?.signal, finish: () => resolve(new Response("{}"))});
    const signal = options?.signal;
    if (signal?.aborted) reject(signal.reason);
    else signal?.addEventListener("abort", () => reject(signal.reason), {once: true});
  });
  const stop = watchWorkspaceReads();
  try {
    const read = workspaceFetch("/api/paper-reading?paperId=p");
    const status = workspaceFetch("/api/paper-review-refresh?paperId=p");
    const figure = workspaceFetch("/api/paper-figure?paperId=p", {method: "get"});
    const workbookStart = pending.length;
    const saved = workspaceFetch("/api/research-workbook?spaceId=s&trackId=t&workbookId=w");
    const lookup = (signal = new AbortController().signal) => workspaceFetch(...workbookLookup({
      spaceId:"s", trackId:"t", mode:"selection", canonicalIds:["x","y"], focus:"this question"
    }, signal));
    const selection = lookup();
    const retainedStart = pending.length;
    const writes = ["paper-reading","paper-review-refresh","paper-figure","monitor","task-brief","research-workbook"].map(key =>
      workspaceFetch("/api/"+key, {method:"POST",body:"{}"}));
    const unrelated = [
      workspaceFetch("/api/paper-reading-history?paperId=p"),
      workspaceFetch("/api/spaces"),
      workspaceFetch("https://example.invalid/api/paper-reading")
    ];
    const retained = pending.slice(retainedStart);
    const polling = workspaceFetch("/api/monitor?spaceId=s");
    const live = workspaceFetch("/api/task-brief?spaceId=s&live=1");
    const edition = workspaceFetch("/api/task-brief?spaceId=s&archive=1&editionId=d");
    const count = pending.length;
    assert.equal(listeners(), 1);
    win.dispatchEvent(new Event("visibilitychange"));
    const cancelled = new Event("beforeunload", {cancelable:true});
    cancelled.preventDefault();
    win.dispatchEvent(cancelled);
    assert.equal(pending.some(req => req.signal?.aborted), false);
    pending[2].finish();
    assert.equal((await figure).ok, true);
    assert.equal(listeners(), 1);
    win.dispatchEvent(new Event("beforeunload"));
    const cancelledReads = [read,status,polling,live,edition,saved,selection].map(p => assert.rejects(p, {name:"AbortError"}));
    assert.ok(pending[workbookStart].signal?.aborted, "old workbook GET stopped before leaving");
    assert.ok(pending[workbookStart+1].signal?.aborted, "old selection lookup stopped before leaving");
    await Promise.all(cancelledReads);
    assert.equal(listeners(), 1);
    await assert.rejects(workspaceFetch("/api/paper-reading?paperId=late"), {name:"AbortError"});
    await assert.rejects(workspaceFetch("/api/task-brief?spaceId=s&live=1"), {name:"AbortError"});
    await assert.rejects(lookup(), {name:"AbortError"});
    assert.equal(count,pending.length);
    for (const req of retained) {
      assert.ok(!req.signal?.aborted);
      req.finish();
    }
    await Promise.all([...writes,...unrelated]);
    win.dispatchEvent(new Event("pagehide"));
    await assert.rejects(workspaceFetch("/api/monitor"), {name:"AbortError"});
    await assert.rejects(lookup(), {name:"AbortError"});
    win.dispatchEvent(new Event("pageshow"));
    const local = new AbortController();
    const pendingLookup = lookup(local.signal);
    local.abort();
    await assert.rejects(pendingLookup, {name:"AbortError"});
    const restored = lookup();
    pending.at(-1).finish();
    assert.equal((await restored).ok, true);
    const controller = new AbortController();
    const another = workspaceFetch("/api/paper-reading", {signal:controller.signal});
    controller.abort();
    await assert.rejects(another,{name:"AbortError"});
    assert.equal(listeners(), 1);
    const subsequent = workspaceFetch("/api/paper-review-refresh");
    pending.at(-1).finish();
    assert.equal((await subsequent).ok,true);
    assert.equal(listeners(),1);
  } finally {
    stop();
    assert.equal(listeners(),0);
    assert.equal(getEventListeners(win,"pagehide").length,0);
    assert.equal(getEventListeners(win,"pageshow").length,0);
    globalThis.fetch = previous.fetch;
    if (previous.window === undefined) delete globalThis.window;
    else globalThis.window = previous.window;
  }
});

test("a hash change retires background reads before React removes the previous workspace", async () => {
  const previous = {window: globalThis.window, fetch: globalThis.fetch};
  const location = {pathname:"/", hash:"#today?space=own"};
  globalThis.window = Object.assign(new EventTarget(), {location});
  const calls = [];
  globalThis.fetch = async (url, options) => { calls.push([url,options?.method || "GET"]); return new Response("{}"); };
  const stop = watchWorkspaceReads();
  try {
    const entry = "/api/research-entry?spaceId=own&goalId=";
    const map = "/api/research-map?pendingRevisions=1&spaceId=own";
    const live = "/api/task-brief?spaceId=own&live=1";
    const edition = "/api/task-brief?archive=1&editionId=&spaceId=own";
    const covers = "/api/library-thumbnail?spaceId=own&coverId=p";
    const continuation = "/api/workspace-continuation?spaceId=own&location=saved";
    const figure = "/api/paper-figure?spaceId=own&paperId=p";
    await workspaceFetch(entry);
    location.hash = "#paper/p?space=%6Fther";
    for (const url of [entry,map,live,edition,covers,continuation,figure]) await assert.rejects(workspaceFetch(url),{name:"AbortError"});
    await workspaceFetch(entry,{method:"POST",body:"{}"});
    await workspaceFetch("/api/spaces");
    location.hash = "#today?space=own";
    await workspaceFetch(map);
    await workspaceFetch(edition);
    await workspaceFetch(covers);
    await workspaceFetch(continuation);
    location.hash = "#today";
    await workspaceFetch(entry);
    assert.deepEqual(calls, [[entry,"GET"],[entry,"POST"],["/api/spaces","GET"],[map,"GET"],[edition,"GET"],[covers,"GET"],["/api/workspace-continuation?lookup=1","POST"],[entry,"GET"]]);
  } finally {
    stop();
    Object.assign(globalThis,previous);
  }
});

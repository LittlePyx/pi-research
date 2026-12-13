import test from "node:test";
import assert from "node:assert/strict";
import {getEventListeners} from "node:events";
import {workspaceFetch, watchWorkspaceReads} from "../lib/workspace-request.ts";

test("leaving only cancels pending paper, bulletin and monitor reads and always detaches the listener", async () => {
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
    const retainedStart = pending.length;
    const writes = ["paper-reading","paper-review-refresh","paper-figure","monitor","task-brief"].map(key =>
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
    await Promise.all([read,status,polling,live,edition].map(p => assert.rejects(p, {name:"AbortError"})));
    assert.equal(listeners(), 1);
    await assert.rejects(workspaceFetch("/api/paper-reading?paperId=late"), {name:"AbortError"});
    await assert.rejects(workspaceFetch("/api/task-brief?spaceId=s&live=1"), {name:"AbortError"});
    assert.equal(count,pending.length);
    for (const req of retained) {
      assert.ok(!req.signal?.aborted);
      req.finish();
    }
    await Promise.all([...writes,...unrelated]);
    win.dispatchEvent(new Event("pagehide"));
    await assert.rejects(workspaceFetch("/api/monitor"), {name:"AbortError"});
    win.dispatchEvent(new Event("pageshow"));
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

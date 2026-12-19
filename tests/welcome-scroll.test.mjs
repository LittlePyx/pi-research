import assert from "node:assert/strict";
import test from "node:test";
import {runInNewContext} from "node:vm";
import {firstVisitDraftScript} from "../lib/first-visit-script.ts";

function keyboard() {
  const events = {}, tasks = new Map();
  const listen = (key, fn) => {events[key] = fn};
  const view = {height: 568, offsetTop: 0, scale: 1, addEventListener: listen};
  const window = {scrollY: 160, visualViewport: view};
  const field = {matches: () => true, getBoundingClientRect: () => ({top: 390 - window.scrollY, height: 60})};
  const document = {activeElement: field, readyState: "complete", addEventListener: listen};
  runInNewContext(firstVisitDraftScript, {
    window, document, navigator: {maxTouchPoints: 1}, addEventListener: listen,
    setTimeout(fn, delay) {tasks.set(delay, fn); return delay},
    clearTimeout(delay) {tasks.delete(delay)},
    scrollBy({top}) {window.scrollY += top},
  });
  return {events, view, window, tick: delay => tasks.get(delay)?.()};
}

test("typing in a visible field never pulls the user back after scrolling away", () => {
  const {events, view, window, tick} = keyboard();
  view.height = 302;
  events.input({});
  window.scrollY = 0;
  tick(50);
  assert.equal(window.scrollY, 0);
});

test("keyboard shrink reveals the field but a later manual scroll wins over a pending correction", () => {
  const {events, view, window, tick} = keyboard();
  window.scrollY = 0;
  events.focusin({});
  view.height = 302;
  events.resize();
  tick(50);
  assert.equal(window.scrollY, 156);
  window.scrollY = 0;
  tick(96);
  assert.equal(window.scrollY, 0);
});

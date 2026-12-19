"use client";

import {useSyncExternalStore} from "react";
import {hasPublicationMath, publicationText} from "../../lib/publication-text";

type Renderer = typeof import("./typeset-text");
type Listener = () => void;

// The initial space, dropdowns and SVG labels all share this one download.
// Keep only the code here. No paper text or user values enter the cache.
let renderer: Renderer | null | undefined;
let started = false;
const listeners = new Set<Listener>();

function finish(result: Renderer | null) {
  renderer = result;
  for (const update of listeners) update();
}

function subscribe(update: Listener) {
  listeners.add(update);
  if (!started) {
    started = true;
    void import("./typeset-text").then(finish, () => finish(null));
  }
  return () => { listeners.delete(update); };
}
const idle = () => () => {};
const snapshot = () => renderer;
const pending = () => undefined;

function source(value?: string | null) {
  return value && hasPublicationMath(value) ? publicationText(value) : value || "";
}

// This is only a download hint. The regular parser keeps responsibility
// for code spans, currency, escaped delimiters and untrusted commands.
function needsMath(value: string) {
  return value.length <= 100_000 && /\$|\\(?:\(|\[|begin\{)/.test(value);
}

// Native attributes cannot hold markup or a React component.
export function usePlainMathText(value?: string | null) {
  const text = source(value);
  const needed = needsMath(text);
  const engine = useSyncExternalStore(needed ? subscribe : idle, needed ? snapshot : pending, pending);
  return needed && engine ? engine.plainMathText(value) : text;
}

type Props = {children: string | null | undefined; inline?: boolean; plain?: boolean};

function Formula({children,inline,plain,fallback}:Props & {fallback:string}) {
  const engine = useSyncExternalStore(subscribe, snapshot, pending);
  if (!engine) {
    // Leave the exact source readable and React-escaped. Never suspend the
    // editor, refresh over unsaved text or drop the surrounding statement.
    if (engine === null && !plain) return <span title={document.documentElement.lang.startsWith("zh")
      ? "公式排版暂不可用，显示原文" : "Showing the source while math formatting is unavailable"}>{fallback}</span>;
    return fallback;
  }
  return plain ? engine.plainMathText(children) : <engine.MathText inline={inline}>{children}</engine.MathText>;
}

export function MathText({children,inline,plain}:Props) {
  if (!children) return null;
  const text = source(children);
  return needsMath(text) ? <Formula inline={inline} plain={plain} fallback={text}>{children}</Formula> : text;
}

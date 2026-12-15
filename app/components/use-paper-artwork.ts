import { useEffect, useState } from "react";

type Sources = typeof import("./paper-artwork");
let available: Sources | undefined;
let loading: Promise<Sources | null> | undefined;

export function loadPaperArtwork() {
  return loading ??= import("./paper-artwork").then(module => available = module, () => null);
}

// This module contains only public code and the published editorial
// collection. Never cache a reader's lookup, document or workspace here.
export function usePaperArtwork(needed: boolean) {
  const [sources, setSources] = useState<Sources | null | undefined>(available);
  useEffect(() => {
    if (!needed || sources !== undefined) return;
    let active = true;
    void loadPaperArtwork().then(module => { if (active) setSources(module); });
    return () => { active = false; };
  }, [needed, sources]);
  return sources;
}

import {useEffect, useRef} from "react";
import {workspaceFetch} from "../../lib/workspace-request";

export type PublicationDisplay = {
  journalDoi: string;
  journalPublishedOnline: string;
  publishedAt: string;
  doi?: string | null;
  url: string;
  venue: string;
  preprintUrl?: string | null;
  preprintPublishedAt?: string | null;
};
type VersionCandidate = {
  id?: string;
  paperId?: string | null;
  preprintPublishedAt?: string | null;
  preprintUrl?: string | null;
  doi?: string | null;
  url?: string;
  venue?: string;
  journalPublishedOnline?: string | null;
};

export function usePublicationVersions(
  spaceId: string, candidates: VersionCandidate[], focusedId: string | undefined, enabled: boolean,
  onUpdate: (versions: Map<string, PublicationDisplay>) => void,
) {
  const updated = useRef(onUpdate);
  useEffect(() => { updated.current = onUpdate; }, [onUpdate]);
  const attempted = useRef(new Map<string, number>());
  // Verify ambiguous repository-only metadata when the reader opens that paper.
  const ids = [...new Set(candidates.filter(p => {
    const focused = Boolean(focusedId && (p.paperId || p.id) === focusedId);
    if (p.journalPublishedOnline) return focused && (!p.preprintUrl || !p.preprintPublishedAt);
    if (focused && p.doi && /^10\.\d{4,9}\//i.test(p.doi)) return true;
    const repository = Boolean(p.preprintUrl) || /^https?:\/\/(?:www\.|export\.)?arxiv\.org\/(?:abs|pdf|html)\//i.test(p.url || "") ||
      /^arxiv\b/i.test(p.venue || "") || /^10\.48550\/arxiv\./i.test(p.doi || "");
    const hasPublisherDoi = Boolean(p.doi && !/^10\.48550\/arxiv\./i.test(p.doi));
    return repository && (hasPublisherDoi || focused);
  })
    .map(p => p.paperId || p.id).filter((id): id is string => Boolean(id)))].sort().join("|");

  useEffect(() => {
    if (!enabled || !ids) return;
    let disposed = false;
    async function repair() {
      const pending = ids.split("|").filter(id => (attempted.current.get(spaceId + "/" + id) || 0) <= Date.now());
      for (let i = 0; i < pending.length && !disposed; i += 6) {
        const paperIds = pending.slice(i, i + 6);
        for (const id of paperIds) attempted.current.set(spaceId + "/" + id, Date.now() + 60_000);
        try {
          const response = await workspaceFetch("/api/publication-versions", {method:"POST",
            headers:{"Content-Type":"application/json"}, body:JSON.stringify({spaceId, paperIds})});
          if (!response.ok || disposed) return;
          const data = await response.json() as {results: (Partial<PublicationDisplay> & {paperId:string;status:string})[]};
          const verified = new Map<string, PublicationDisplay>();
          for (const item of data.results) {
            if ((item.status === "current" || item.status === "repaired") && item.journalDoi &&
                item.journalPublishedOnline && item.url && item.venue && item.publishedAt) {
              verified.set(item.paperId, {journalDoi:item.journalDoi, doi:item.journalDoi,
                journalPublishedOnline:item.journalPublishedOnline, publishedAt:item.publishedAt, url:item.url, venue:item.venue,
                preprintUrl:item.preprintUrl, preprintPublishedAt:item.preprintPublishedAt});
            }
          }
          if (!disposed && verified.size) updated.current(verified);
        } catch { return; }
      }
    }
    // Defer until after initial rendering, including the development StrictMode remount.
    const timer = window.setTimeout(() => { void repair(); }, 0);
    return () => { disposed = true; window.clearTimeout(timer); };
  }, [spaceId, ids, enabled]);
}

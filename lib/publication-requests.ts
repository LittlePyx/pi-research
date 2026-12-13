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
export type VersionCandidate = {
  id?: string;
  paperId?: string | null;
  preprintPublishedAt?: string | null;
  preprintUrl?: string | null;
  doi?: string | null;
  url?: string;
  venue?: string;
  journalPublishedOnline?: string | null;
};

export function publicationRequestIds(candidates:VersionCandidate[],focusedId?:string) {
  const ids=[...new Set(candidates.filter(p => {
    const focused = Boolean(focusedId && (p.paperId || p.id) === focusedId);
    if (p.journalPublishedOnline) return focused && (!p.preprintUrl || !p.preprintPublishedAt);
    if (focused && p.doi && /^10\.\d{4,9}\//i.test(p.doi)) return true;
    const repository = Boolean(p.preprintUrl) || /^https?:\/\/(?:www\.|export\.)?arxiv\.org\/(?:abs|pdf|html)\//i.test(p.url || "") ||
      /^arxiv\b/i.test(p.venue || "") || /^10\.48550\/arxiv\./i.test(p.doi || "");
    const hasPublisherDoi = Boolean(p.doi && !/^10\.48550\/arxiv\./i.test(p.doi));
    return repository && (hasPublisherDoi || focused);
  })
    .map(p => p.paperId || p.id).filter((id): id is string => Boolean(id)))].sort();
  if (focusedId && ids.includes(focusedId)) return [focusedId,...ids.filter(id=>id!==focusedId)];
  return ids;
}

type Read = (paperIds:string[],signal:AbortSignal)=>Promise<unknown>;

function isJournalVersion(value:unknown):value is PublicationDisplay & {paperId:string} {
  if (!value || typeof value!=="object") return false;
  const item=value as Record<string,unknown>;
  return (item.status==="current" || item.status==="repaired") && typeof item.paperId==="string" &&
    typeof item.journalDoi==="string" && /^10\.\d{4,9}\/\S+$/i.test(item.journalDoi) &&
    typeof item.journalPublishedOnline==="string" && !!item.journalPublishedOnline && item.publishedAt===item.journalPublishedOnline &&
    typeof item.url==="string" && /^https?:\/\//i.test(item.url) && typeof item.venue==="string" && !!item.venue &&
    (item.preprintUrl==null || (typeof item.preprintUrl==="string" && /^https?:\/\//i.test(item.preprintUrl))) &&
    (item.preprintPublishedAt==null || typeof item.preprintPublishedAt==="string");
}

// One queue per active workspace. Changing the list supersedes unsent batches,
// but a pending response can still serve papers that remain visible.
export function publicationRequests(read:Read,update:(versions:Map<string,PublicationDisplay>)=>void) {
  const lifetime=new AbortController();
  const attempted=new Map<string,number>();
  let visible=new Set<string>();

  function select(ids:string[]) {
    const selection=new Set(ids);
    visible=selection;
    return async function load() {
      const pending=[...selection].filter(id=>(attempted.get(id)||0)<=Date.now());
      for (let i=0;i<pending.length && visible===selection && !lifetime.signal.aborted;i+=6) {
        const paperIds=pending.slice(i,i+6);
        for (const id of paperIds) attempted.set(id,Date.now()+60_000);
        try {
          const results=await read(paperIds,lifetime.signal);
          if (lifetime.signal.aborted || !Array.isArray(results)) return;
          const verified=new Map<string,PublicationDisplay>();
          for (const item of results) {
            if (!isJournalVersion(item) || !paperIds.includes(item.paperId)) continue;
            // On a quick return to a paper whose response we discarded,
            // allow the persisted version to be read without a minute's wait.
            if (!visible.has(item.paperId)) {attempted.delete(item.paperId);continue;}
            verified.set(item.paperId, {journalDoi:item.journalDoi, doi:item.journalDoi,
              journalPublishedOnline:item.journalPublishedOnline, publishedAt:item.publishedAt, url:item.url, venue:item.venue,
              preprintUrl:item.preprintUrl, preprintPublishedAt:item.preprintPublishedAt});
          }
          if (verified.size) update(verified);
        } catch { return; }
      }
    };
  }
  return {select,close:()=>lifetime.abort()};
}

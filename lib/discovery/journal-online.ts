import { queryEvidenceScorer } from "./query-evidence.ts";
import { crossrefPublicationDate } from "./crossref.ts";

type DateParts = { "date-parts"?: number[][] };
type JournalWork = {
  DOI?: string; ISSN?: string[]; "container-title"?: string[]; title?: string[]; abstract?: string;
  "published-online"?: DateParts; "published-print"?: DateParts; published?: DateParts;
};
type Page = { items: JournalWork[]; "total-results": number; partial?: string };
type ReadPage = (url: URL) => Promise<Page>;
type PublicPageWriter = (url: URL, page: Page, observed?: number) => Promise<void>;
type Feed = { issn: string; venue: string; works: JournalWork[]; todayReviewed: number; todayMatched: number; recoveredPages: number; error?: string };
const pageSize = 80;
function dayBefore(day: string, days: number) {
  return new Date(Date.parse(day) - days * 86400000).toISOString().slice(0, 10);
}
function url(path: string, params: Record<string, string>) {
  const result = new URL(path, "https://api.crossref.org");
  result.search = new URLSearchParams({ ...params, mailto: "pi-research@qiudao-pika.chatgpt.site" }).toString();
  return result;
}
function message(error: unknown) {
  return error instanceof Error ? error.message.slice(0, 140) : "Crossref request failed";
}
function selectJournals(samples: JournalWork[], score: (text: string) => number) {
  const groups = new Map<string, { issn: string; venue: string; works: Map<string, number> }>();
  for (const work of samples) {
    const venue = work["container-title"]?.[0]?.replace(/&amp;/gi, "&").trim();
    const issn = work.ISSN?.filter(id => /^\d{4}-\d{3}[\dX]$/i.test(id)).sort()[0];
    if (!venue || !issn || !work.DOI) continue;
    const fit = score((work.title?.[0] || "") + " " + (work.abstract || "").replace(/<[^>]*>/g, " "));
    if (fit < 0.25) continue;
    const group = groups.get(issn) || { venue, issn, works: new Map<string, number>() };
    const doi = work.DOI.toLowerCase();
    group.works.set(doi, Math.max(group.works.get(doi) || 0, fit));
    groups.set(issn, group);
  }
  return [...groups.values()].filter(group => group.works.size >= 2)
    .map(group => ({ ...group, weight: [...group.works.values()].reduce((sum, fit) => sum + fit * fit, 0) }))
    .sort((a, b) => b.weight - a.weight).slice(0, 5);
}

const directorySelect = "DOI,URL,title,type,abstract,author,container-title,published,published-online,published-print,is-referenced-by-count";
function directoryUrl(issn: string, from: string, day: string, offset: number) {
  return url(`/journals/${issn}/works`, {filter: `type:journal-article,from-online-pub-date:${from},until-online-pub-date:${day}`,
    sort: "published-online", order: "desc", rows: String(pageSize), offset: String(offset), select: directorySelect});
}

// Only a complete, attributable live result may replace the individual directories.
// If the query is too broad, a page moved during pagination or the provider is busy,
// the caller runs the regular paginated reads with their existing partial-page recovery.
async function combinedDirectories(ids: string[], from: string, day: string, read: ReadPage) {
  const buckets = new Map(ids.map(id => [id, [] as JournalWork[]]));
  const seen = new Set<string>();
  const rows = 3 * pageSize;
  let total: number | undefined;
  for (let offset = 0; offset < 2 * rows; offset += rows) {
    const response = await read(url("/works", {
      filter: [...ids.map(id => "issn:" + id), "type:journal-article", "from-online-pub-date:" + from, "until-online-pub-date:" + day].join(","),
      sort: "published-online", order: "desc", rows: String(rows), offset: String(offset), select: "ISSN," + directorySelect,
    }));
    const count = response["total-results"];
    if (!Number.isSafeInteger(count) || count < 0 || count > 2 * rows || (total !== undefined && total !== count)
        || response.partial || response.items.length !== Math.min(rows, count - offset)) return;
    total = count;
    for (const work of response.items) {
      const doi = work.DOI?.toLowerCase();
      const matched = (work.ISSN || []).filter(id => buckets.has(id));
      if (!doi || seen.has(doi) || !matched.length) return;
      seen.add(doi);
      for (const id of new Set(matched)) buckets.get(id)!.push(work);
    }
    if (seen.size === count) return buckets;
  }
}

// Historic works select serials only. All candidates come from a separate online-date directory.
export async function discoverOnlineJournalWorks(queries: string[], day: string, read: ReadPage, remember?: PublicPageWriter) {
  const topics = [...new Set(queries.map(q => q.trim()).filter(Boolean))].slice(0, 2);
  const from = dayBefore(day, 2);
  const samples: JournalWork[] = [], seedErrors: string[] = [];
  const seeds = await Promise.allSettled(topics.map(query => read(url("/works", {
    "query.bibliographic": query, sort: "relevance", rows: "48",
    filter: `type:journal-article,from-pub-date:${dayBefore(day, 730)},until-pub-date:${dayBefore(from, 1)}`,
    select: "DOI,ISSN,container-title,title,abstract",
  }))));
  for (const seed of seeds) {
    if (seed.status === "fulfilled") samples.push(...seed.value.items);
    else seedErrors.push(message(seed.reason));
  }
  const score = queryEvidenceScorer(topics);
  const journals = selectJournals(samples, score);
  const observed = Date.now();
  const combined = remember && journals.length > 1
    ? await combinedDirectories(journals.map(j => j.issn), from, day, read).catch(() => undefined) : undefined;
  const feeds: Feed[] = [];
  let nextJournal = 0;
  async function readJournals() {
    while (nextJournal < journals.length) {
      const index = nextJournal++;
      const {issn,venue} = journals[index];
      const feed: Feed = { issn, venue, works: [], todayReviewed: 0, todayMatched: 0, recoveredPages: 0 };
      const hits = new Map<string, { work: JournalWork; fit: number }>();
      try {
        for (let page = 0; page < 3; page++) {
          const offset = page * pageSize;
          const endpoint = directoryUrl(issn, from, day, offset);
          const group = combined?.get(issn);
          const result: Page = group ? {items: group.slice(offset, offset + pageSize), "total-results": group.length} : await read(endpoint);
          if (group && remember) await remember(endpoint, result, observed);
          if (result.partial) { feed.error = result.partial; feed.recoveredPages++; }
          for (const work of result.items) {
            const title = work.title?.[0], firstPublication = crossrefPublicationDate(work);
            if (!title || !work.DOI || !firstPublication || firstPublication < from || firstPublication > day) continue;
            if (firstPublication === day) feed.todayReviewed++;
            const abstract = (work.abstract || "").replace(/<[^>]*>/g, " ");
            const fit = score(title + " " + abstract);
            if (fit >= (abstract.trim().length >= 120 ? 0.5 : 0.75)) hits.set(work.DOI.toLowerCase(), { work, fit });
          }
          if (offset + result.items.length >= result["total-results"] || result.items.length < pageSize) break;
          if (page === 2) feed.error = "Online-date directory exceeded three pages; coverage is partial";
        }
      } catch (error) { feed.error = message(error); }
      feed.works = [...hits.values()].sort((a, b) => b.fit - a.fit).slice(0, 12).map(hit => hit.work);
      feed.todayMatched = feed.works.filter(work => crossrefPublicationDate(work) === day).length;
      feeds[index] = feed;
    }
  }
  await Promise.all([readJournals(), readJournals()]);
  return { feeds, seedErrors };
}

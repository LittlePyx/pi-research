import { schemaInitializer } from "../schema-initialization.ts";

type Head<T> = {items:T[]; "total-results":number};
type Snapshot = {issn:string; endpoint:string; observed_ms:number; page_json:string};
const ensureHeads = schemaInitializer(async db => {
  await db.prepare(`CREATE TABLE IF NOT EXISTS public_crossref_venue_heads
    (issn TEXT PRIMARY KEY NOT NULL, endpoint TEXT NOT NULL, observed_ms INTEGER NOT NULL, page_json TEXT NOT NULL)`).run();
}, "public-crossref-venue-heads-v1");

export function publicVenueHeads<T extends {ISSN?:string[]}>(db: D1Database, ids: string[],
    live: (url: URL, label: string, attempts?: number) => Promise<Head<T>>, metrics: Record<string, number>) {
  const issuers = [...new Set(ids.filter(id => /^\d{4}-\d{3}[\dX]$/i.test(id)))];
  let snapshots: Promise<Map<string, Snapshot>> | undefined;
  async function validate(example: URL) {
    const usable = new Map<string, Snapshot>();
    if (issuers.length < 2) return usable;
    await ensureHeads(db);
    const rows = (await db.prepare(`SELECT issn, endpoint, observed_ms, page_json FROM public_crossref_venue_heads
      WHERE issn IN (${issuers.map(()=>"?").join(",")}) AND observed_ms >= ?`)
      .bind(...issuers, Date.now() - 30 * 60_000).all<Snapshot>()).results.filter(r => {
        const peer = new URL(example.href);
        peer.pathname = "/journals/" + r.issn + "/works";
        return r.endpoint === peer.href;
      });
    if (rows.length < 2) return usable;
    const since = Math.min(...rows.map(r => r.observed_ms)) - 10 * 60_000;
    // Index time catches late deposits and corrections even when their publication date is older.
    const probe = new URL("https://api.crossref.org/works");
    probe.search = new URLSearchParams({filter:[...rows.map(r=>"issn:"+r.issn),
      "from-index-date:"+new Date(since).toISOString().slice(0,19)].join(","),rows:"100",select:"ISSN",
      mailto:"pi-research@qiudao-pika.chatgpt.site"}).toString();
    const delta = await live(probe, "journal:index-check", 1);
    if (!Array.isArray(delta.items) || delta.items.length !== delta["total-results"]) return usable;
    const changed = new Set<string>();
    for (const item of delta.items) {
      if (!item.ISSN?.some(id=>issuers.includes(id))) return usable;
      for (const id of item.ISSN) changed.add(id);
    }
    for (const row of rows) if (!changed.has(row.issn)) usable.set(row.issn, row);
    return usable;
  }
  return async (endpoint:URL, label:string) => {
    const id = /^\/journals\/(\d{4}-\d{3}[\dX])\/works$/i.exec(endpoint.pathname)?.[1];
    const params = endpoint.searchParams;
    // Only topic-independent, public first pages belong in this cross-workspace store.
    if (!id || !issuers.includes(id) || endpoint.origin !== "https://api.crossref.org" || params.get("offset") !== "0"
        || params.get("sort") !== "published" || params.get("order") !== "desc"
        || [...params.keys()].some(k=>!["filter","rows","offset","sort","order","mailto","select"].includes(k))) return live(endpoint,label);
    snapshots ??= validate(endpoint).catch(()=>new Map<string,Snapshot>());
    const saved = (await snapshots).get(id);
    if (saved?.endpoint === endpoint.href) {
      try {
        const data = JSON.parse(saved.page_json) as Head<T>;
        if (Array.isArray(data.items)) {
          metrics["validated:" + id] = (metrics["validated:" + id] || 0) + 1;
          return data;
        }
      } catch { /* Invalid snapshots are replaced by a live read. */ }
    }
    const observed = Date.now();
    const page = await live(endpoint,label);
    try {
      const payload = JSON.stringify(page);
      if (new TextEncoder().encode(payload).length < 900_000) {
        await ensureHeads(db);
        await db.prepare(`INSERT INTO public_crossref_venue_heads(issn,endpoint,observed_ms,page_json) VALUES(?,?,?,?)
          ON CONFLICT(issn) DO UPDATE SET endpoint=excluded.endpoint, observed_ms=excluded.observed_ms, page_json=excluded.page_json
          WHERE excluded.observed_ms >= public_crossref_venue_heads.observed_ms`).bind(id,endpoint.href,observed,payload).run();
      }
    } catch { /* A storage failure leaves the successful live result usable. */ }
    return page;
  };
}
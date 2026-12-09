import { schemaInitializer } from "../schema-initialization.ts";
// Public Crossref journal listings only. Topic searches, workspace preferences and
// recommendations never enter this table. Each journal has at most three page slots.
const table = "public_crossref_journal_pages";
export const journalPageSchema = `CREATE TABLE IF NOT EXISTS public_crossref_journal_pages (
  issn TEXT NOT NULL, page_offset INTEGER NOT NULL, window_end TEXT NOT NULL,
  observed_ms INTEGER NOT NULL, page_json TEXT NOT NULL, PRIMARY KEY(issn, page_offset)
)`;
const ensurePageStore = schemaInitializer(async db => { await db.prepare(journalPageSchema).run(); }, "public-journal-pages-v1");
type DirectoryPage<T> = { items: T[]; "total-results": number; partial?: string };
export function journalPageReader<T>(db: D1Database, day: string, live: (url: URL) => Promise<DirectoryPage<T>>) {
  async function remember(url: URL, page: DirectoryPage<T>, observed = Date.now()) {
    const issn = /^\/journals\/(\d{4}-\d{3}[\dX])\/works$/i.exec(url.pathname)?.[1];
    if (!issn || url.origin !== "https://api.crossref.org") return;
    const offset = Number(url.searchParams.get("offset"));
    const payload = JSON.stringify(page);
    if (await ensurePageStore(db).then(() => true, () => false) && new TextEncoder().encode(payload).length < 900_000) {
      await db.prepare(`INSERT INTO ${table} (issn, page_offset, window_end, observed_ms, page_json) VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(issn, page_offset) DO UPDATE SET window_end=excluded.window_end, observed_ms=excluded.observed_ms,
          page_json=excluded.page_json WHERE excluded.observed_ms >= ${table}.observed_ms`)
        .bind(issn, offset, day, observed, payload).run().catch(() => {});
    }
  }
  async function read(url: URL): Promise<DirectoryPage<T>> {
    const issn = /^\/journals\/(\d{4}-\d{3}[\dX])\/works$/i.exec(url.pathname)?.[1];
    if (!issn || url.origin !== "https://api.crossref.org") return live(url);
    const offset = Number(url.searchParams.get("offset"));
    const available = ensurePageStore(db).then(() => true, () => false);
    const observed = Date.now();
    let page: DirectoryPage<T>;
    try {
      page = await live(url);
    } catch (error) {
      if (!await available) throw error;
      const cached = await db.prepare(`SELECT page_json FROM ${table} WHERE issn = ? AND page_offset = ? AND window_end = ?`)
        .bind(issn, offset, day).first<{page_json: string}>().catch(() => null);
      if (cached) {
        try {
          const saved = JSON.parse(cached.page_json) as DirectoryPage<T>;
          if (Array.isArray(saved.items)) return {...saved, partial: `Current journal page unavailable (${error instanceof Error ? error.message : "network error"}); reused last observed public page`};
        } catch { /* An invalid stored page cannot replace the live error. */ }
      }
      throw error;
    }
    await remember(url, page, observed);
    return page;
  }
  async function load(issns: string[]): Promise<T[]> {
    if (!issns.length) return [];
    try {
      await ensurePageStore(db);
      const rows = await db.prepare(`SELECT page_json FROM public_crossref_journal_pages
        WHERE window_end = ? AND issn IN (${issns.map(() => "?").join(",")})`).bind(day, ...issns).all<{page_json:string}>();
      return rows.results.flatMap(row => (JSON.parse(row.page_json) as DirectoryPage<T>).items || []);
    } catch { return []; }
  }
  return Object.assign(read, {remember, load});
}

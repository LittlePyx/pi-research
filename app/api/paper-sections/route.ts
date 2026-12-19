import { ensureSchema, getApiUser, getDatabase } from "../../../db/repository";
import { fetchBoundedArxivSections } from "../../../lib/arxiv-sections";

type PaperRow = {
  id: string;
  canonical_id: string;
  title: string;
  authors: string;
  venue: string;
  published_at: string | null;
  url: string;
  doi: string | null;
};

/**
 * Live, bounded, non-persisting full-text section extraction for arXiv HTML papers.
 * Raw paper text is never written to D1.
 */
export async function GET(request: Request) {
  const user = getApiUser(request);
  if (!user) return Response.json({ error: "Anonymous workspace is not initialized" }, { status: 401 });

  const params = new URL(request.url).searchParams;
  const spaceId = params.get("spaceId")?.trim() || "";
  const paperId = params.get("paperId")?.trim() || "";
  if (!spaceId || !paperId) {
    return Response.json({ error: "spaceId and paperId are required" }, { status: 400 });
  }

  const database = getDatabase();
  await ensureSchema(database);
  const space = await database
    .prepare("SELECT id FROM research_spaces WHERE id = ? AND owner_user_id = ? LIMIT 1")
    .bind(spaceId, user.userId)
    .first<{ id: string }>();
  if (!space) return Response.json({ error: "Research space not found" }, { status: 404 });

  const paper = await database
    .prepare(
      `SELECT id, canonical_id, title, authors, venue, published_at, url, doi
       FROM monitored_papers
       WHERE space_id = ? AND (id = ? OR canonical_id = ?)
       LIMIT 1`,
    )
    .bind(space.id, paperId, paperId)
    .first<PaperRow>();
  if (!paper) return Response.json({ error: "Paper not found" }, { status: 404 });

  const sections = await fetchBoundedArxivSections({
    url: paper.url,
    doi: paper.doi,
    canonicalId: paper.canonical_id,
  });

  return Response.json(
    {
      ok: true,
      paper: {
        id: paper.id,
        canonicalId: paper.canonical_id,
        title: paper.title,
        authors: paper.authors,
        venue: paper.venue,
        publishedAt: paper.published_at,
        url: paper.url,
        doi: paper.doi,
      },
      evidenceDepth: sections ? "fulltext_sections" : "abstract_only",
      persisted: false,
      sections,
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

import { arxivSectionFetch } from "../../../lib/arxiv-section-request";
import {publicationBlocked} from "../../../lib/verified-abstract-claims";
import { ensureSchema, getApiUser, getDatabase } from "../../../db/repository";
import { fetchBoundedArxivSections } from "../../../lib/arxiv-sections";

type PaperRow = {
  abstract_text:string;verification_json:string|null;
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
      `SELECT p.id, p.canonical_id, p.title, p.authors, p.venue, p.published_at, p.url, p.doi,
              coalesce(i.abstract_text,'') abstract_text,i.verification_json
       FROM monitored_papers p LEFT JOIN paper_insights i ON i.paper_id=p.id AND i.space_id=p.space_id
       WHERE p.space_id = ? AND (p.id = ? OR p.canonical_id = ?)
       LIMIT 1`,
    )
    .bind(space.id, paperId, paperId)
    .first<PaperRow>();
  if (!paper) return Response.json({ error: "Paper not found" }, { status: 404 });

  if(publicationBlocked(paper.title,paper.abstract_text,paper.verification_json??""))
    return Response.json({error:"Publication under review"},{status:409});
  const sections = await fetchBoundedArxivSections({
    url: paper.url,
    doi: paper.doi,
    canonicalId: paper.canonical_id,
  }, { fetchImpl: arxivSectionFetch(database) });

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

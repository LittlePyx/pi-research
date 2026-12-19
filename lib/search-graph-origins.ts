import { normalizeOriginQuery, type GraphOrigin } from './graph-origin-search';

// A route or discovery record can supply an alternate title or identifier for a saved paper.
// Cross records only by their recorded canonical identity or DOI.
export async function searchGraphOrigins(db: D1Database, spaceId: string, query: string) {
  const term = normalizeOriginQuery(query);
  if (term.length < 2) return [];
  const matches = `instr(lower(title),?1)>0 OR instr(lower(canonical_id),?1)>0 OR
    instr(lower(coalesce(doi,'')),?1)>0 OR instr(lower(coalesce(url,'')),?1)>0`;
  const rows = await db.prepare(`WITH aliases AS (
    SELECT lower(canonical_id) AS canonical, lower(coalesce(doi,'')) AS doi FROM research_track_papers
      WHERE space_id=?2 AND (${matches})
    UNION
    SELECT lower(canonical_id),lower(coalesce(doi,'')) FROM research_network_candidates
      WHERE space_id=?2 AND (${matches})
  ), ids AS (
    SELECT canonical AS identifier FROM aliases WHERE canonical<>''
    UNION SELECT 'doi:'||doi FROM aliases WHERE doi<>''
  ) SELECT id, canonical_id AS canonicalId, title, authors, coalesce(substr(published_at,1,4),'') AS year
    FROM monitored_papers WHERE space_id=?2 AND ((${matches}) OR lower(canonical_id) IN (SELECT identifier FROM ids)
      OR 'doi:'||lower(doi) IN (SELECT identifier FROM ids))
    ORDER BY (lower(canonical_id)=?1 OR lower(doi)=?1 OR lower(title)=?1) DESC, instr(lower(title),?1)>0 DESC,
      published_at DESC, id LIMIT 12`).bind(term,spaceId).all<GraphOrigin>();
  return rows.results;
}

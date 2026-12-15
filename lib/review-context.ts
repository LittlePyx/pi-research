/** Keep confirmed question routes inside the same bounded review context. */
export async function prioritizedReviewTracks<T>(database: D1Database, spaceId: string, activeTrackIds: string[]) {
  const ids = [...new Set(activeTrackIds.filter(Boolean))].slice(0, 6);
  return database.prepare(`SELECT id, title_zh, title_en, summary_en, search_queries, intelligence_json, intelligence_updated_at
    FROM research_tracks WHERE space_id = ? AND COALESCE(monitoring_status, 'active') = 'active'
    ORDER BY CASE WHEN id IN (${ids.length ? ids.map(() => '?').join(',') : 'NULL'}) THEN 0 ELSE 1 END, position, id
    LIMIT 6`).bind(spaceId, ...ids).all<T>();
}

type ActiveProblem = {
  id: string;
  track_id: string;
  question: string;
  objective: string;
  updated_at: string;
  uncertainty_en: string;
  next_decision_en: string;
};

// Use the same space, track and confirmation checks as the evidence stage.
// A removed question can still exist in the database for restoration.
export async function readReviewContext<Track>(database:D1Database, spaceId:string) {
  const activeProblems = await database.prepare(
    `SELECT problem.id, problem.track_id, problem.question, problem.objective, problem.updated_at,
      COALESCE((SELECT assessment.uncertainty_en FROM research_problem_assessments assessment
        WHERE assessment.problem_id = problem.id AND assessment.space_id = problem.space_id
          AND assessment.track_id = problem.track_id ORDER BY assessment.created_at DESC, assessment.rowid DESC LIMIT 1), '') AS uncertainty_en,
      COALESCE((SELECT assessment.next_decision_en FROM research_problem_assessments assessment
        WHERE assessment.problem_id = problem.id AND assessment.space_id = problem.space_id
          AND assessment.track_id = problem.track_id ORDER BY assessment.created_at DESC, assessment.rowid DESC LIMIT 1), '') AS next_decision_en
     FROM research_problems problem JOIN research_tracks track
       ON track.id = problem.track_id AND track.space_id = problem.space_id
     WHERE problem.space_id = ? AND problem.status = 'active' AND problem.confirmed_at IS NOT NULL
       AND COALESCE(track.monitoring_status, 'active') = 'active'
       AND NOT EXISTS(SELECT 1 FROM research_entry_removals r WHERE r.space_id = problem.space_id AND r.problem_id = problem.id)
     ORDER BY problem.updated_at DESC, problem.id LIMIT 6`,
  ).bind(spaceId).all<ActiveProblem>();
  const mapTracks = await prioritizedReviewTracks<Track>(database, spaceId, activeProblems.results.map(problem => problem.track_id));
  return { activeProblems, mapTracks };
}

// Exclude statement metadata, which changes on every D1 read. Compare the
// actual ordered rows only within this invocation, never cache them in a job.
export function sameReviewContext<Track>(a: Awaited<ReturnType<typeof readReviewContext<Track>>>,
  b: Awaited<ReturnType<typeof readReviewContext<Track>>>) {
  return JSON.stringify(a.activeProblems.results) === JSON.stringify(b.activeProblems.results) &&
    JSON.stringify(a.mapTracks.results) === JSON.stringify(b.mapTracks.results);
}

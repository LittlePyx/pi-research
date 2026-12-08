// Explicit user choices take precedence over the initial site configuration.
export async function applyInitialSearchPauses(database, configuredIds, onlySpaceId) {
  const ids = [...new Set((configuredIds || "").split(",").map(id => id.trim()).filter(Boolean))];
  const selected = onlySpaceId ? ids.filter(id => id === onlySpaceId) : ids;
  if (selected.length) await database.batch(selected.map(id => database.prepare(
    "UPDATE monitor_runs SET auto_search_enabled = 0 WHERE space_id = ? AND auto_search_enabled IS NULL"
  ).bind(id)));
}

export const SET_SPACE_SEARCH_SQL = `INSERT INTO monitor_runs (id, space_id, auto_search_enabled)
 VALUES (?, ?, ?) ON CONFLICT(space_id) DO UPDATE SET auto_search_enabled = excluded.auto_search_enabled`;

export const AUTOMATIC_CLAIM_GUARD = " AND auto_search_enabled IS NOT 0 AND automation_pause_reason <> 'model_unavailable'";

// Explicit user choices take precedence over the initial site configuration.
export async function applyInitialSearchPauses(database, configuredIds, onlySpaceId) {
  const ids = [...new Set((configuredIds || "").split(",").map(id => id.trim()).filter(Boolean))];
  const selected = onlySpaceId ? ids.filter(id => id === onlySpaceId) : ids;
  if (selected.length) await database.batch(selected.map(id => database.prepare(
    "UPDATE monitor_runs SET auto_search_enabled = 0 WHERE space_id = ? AND auto_search_enabled IS NULL"
  ).bind(id)));
}

export const SET_SPACE_SEARCH_SQL = `INSERT INTO monitor_runs (id, space_id, auto_search_enabled)
 VALUES (?, ?, ?) ON CONFLICT(space_id) DO UPDATE SET auto_search_enabled = excluded.auto_search_enabled,
 automation_paused_at = CASE WHEN excluded.auto_search_enabled=1 AND automation_pause_reason IN ('inactive','unattended_runs') THEN NULL ELSE automation_paused_at END,
 automation_pause_reason = CASE WHEN excluded.auto_search_enabled=1 AND automation_pause_reason IN ('inactive','unattended_runs') THEN '' ELSE automation_pause_reason END,
 next_run_at = CASE WHEN excluded.auto_search_enabled=1 AND automation_pause_reason IN ('inactive','unattended_runs')
   THEN CURRENT_TIMESTAMP ELSE next_run_at END`;

export const AUTOMATIC_CLAIM_GUARD = " AND auto_search_enabled IS NOT 0 AND automation_pause_reason <> 'model_unavailable'";

// The scheduler uses the site's model credential. Only release a held run after that
// credential succeeds, and only if the failed run is still the one we checked.
export const RESUME_VERIFIED_SEARCH_SQL = `UPDATE monitor_runs SET auto_search_enabled = 1,
 automation_paused_at = NULL, automation_pause_reason = '', status = 'idle', error = NULL,
 next_run_at = CURRENT_TIMESTAMP, last_user_activity_at = CURRENT_TIMESTAMP, scheduled_runs_since_activity = 0,
 updated_at = CURRENT_TIMESTAMP WHERE space_id = ? AND lease_generation = ?
 AND status = ? AND automation_pause_reason = ? AND error IS ? AND auto_search_enabled IS ?
 AND updated_at = ? AND active_job_id IS NULL AND (lock_token IS NULL OR datetime(lock_expires_at) <= CURRENT_TIMESTAMP)`;

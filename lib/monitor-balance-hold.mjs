// v522 saved balance failures as retryable jobs. Reconcile idle errors before
// selecting work, without touching user-paused spaces or live job leases.
const balanceError = "lower(trim(error)) IN ('deepseek_insufficient_balance', 'insufficient_balance', 'insufficient balance', '余额不足')";
const eligible = `status = 'error' AND active_job_id IS NULL AND auto_search_enabled IS NOT 0
 AND automation_paused_at IS NULL AND (lock_token IS NULL OR datetime(lock_expires_at) <= CURRENT_TIMESTAMP)
 AND ${balanceError}`;

export async function holdSavedBalanceFailures(db) {
  const spaces = await db.prepare(`SELECT space_id FROM monitor_runs WHERE ${eligible} LIMIT 50`).all();
  if (!spaces.results.length) return;
  const updates = spaces.results.flatMap(({ space_id }) => [
    db.prepare(`UPDATE monitor_scan_jobs SET next_retry_at = NULL, failure_kind = 'insufficient_balance'
      WHERE id = (SELECT id FROM monitor_scan_jobs WHERE space_id = ? ORDER BY datetime(started_at) DESC, rowid DESC LIMIT 1)
      AND status = 'error' AND ${balanceError} AND EXISTS (SELECT 1 FROM monitor_runs WHERE space_id = ? AND ${eligible})`).bind(space_id, space_id),
    db.prepare(`UPDATE monitor_runs SET next_run_at = NULL, automation_paused_at = CURRENT_TIMESTAMP,
      automation_pause_reason = 'model_unavailable', updated_at = CURRENT_TIMESTAMP WHERE space_id = ? AND ${eligible}`).bind(space_id),
  ]);
  await db.batch(updates);
}

export const MONITOR_AUTOMATION_LIMITS = Object.freeze({
  scheduledRunsWithoutActivity: 3,
  inactiveDays: 7,
  dailyRequests: 36,
  dailyTokens: 80_000,
});

export const MONITOR_VISIT_ACTIVITY_HEARTBEAT_MINUTES = 5;

function timestamp(value) {
  if (!value) return Number.NaN;
  const normalized = /(?:Z|[+-]\d\d:\d\d)$/.test(value) ? value : `${value.replace(" ", "T")}Z`;
  return Date.parse(normalized);
}

export function shanghaiDateKey(date) {
  return new Date(date.getTime() + 8 * 60 * 60_000).toISOString().slice(0, 10);
}

export function sourceScanCoversToday(lastRunAt, now) {
  const last = timestamp(lastRunAt);
  return Number.isFinite(last) && shanghaiDateKey(new Date(last)) === shanghaiDateKey(now);
}

export function todayMonitorWakeAt(monitor, now = Date.now()) {
  if (!monitor || monitor.automation?.userEnabled === false || monitor.automation?.pauseReason === "space_deleted") return null;
  if (monitor.automation?.pauseReason === "model_unavailable") return null;
  if (monitor.analysisBudget?.backgroundAvailable === false || monitor.automationDeferred) {
    const reset = timestamp(monitor.analysisBudget?.resetsAt || monitor.nextRunAt);
    return Number.isFinite(reset) && reset > now ? reset : now + 60_000;
  }
  if (monitor.status === "error") {
    const retry = timestamp(monitor.scanJob?.nextRetryAt);
    return Number.isFinite(retry) ? Math.max(now, retry) : null;
  }
  if (!["idle", "ready"].includes(monitor.status)) return now;
  if (!sourceScanCoversToday(monitor.lastRunAt, new Date(now))) return now;
  if (monitor.qualityQueue?.pendingCount > 0 || monitor.scanJob?.verificationPendingCount > 0 || monitor.scanJob?.deepDeferredCount > 0) {
    const next = timestamp(monitor.nextRunAt);
    return Number.isFinite(next) ? Math.max(now, next) : now;
  }
  const abstractRetry = monitor.qualityQueue?.abstractRetryAt;
  return abstractRetry && abstractRetry > now ? abstractRetry : null;
}

export function monitorAutomationPauseReason(input) {
  const limits = input.limits || MONITOR_AUTOMATION_LIMITS;
  const lastActivityAt = timestamp(input.lastUserActivityAt);
  const inactiveMs = limits.inactiveDays * 86_400_000;
  if (!input.explicitlyEnabled && (!Number.isFinite(lastActivityAt) || input.now - lastActivityAt >= inactiveMs)) {
    return input.scheduledRunsSinceActivity >= limits.scheduledRunsWithoutActivity ? "unattended_runs" : "inactive";
  }
  if (input.dailyRequests >= limits.dailyRequests || input.dailyTokens >= limits.dailyTokens) return "daily_budget";
  return null;
}

export function monitorAutomationPauseCopy(reason) {
  if (reason === "user_paused") return {
    zh: "这个空间已暂停自动搜索。你仍可手动扫描，也可在今日设置里重新开启。",
    en: "Automatic search is paused for this space. Scan manually or enable it in Today settings.",
  };
  if (reason === "space_deleted") return {
    zh: "空间恢复后，自动处理仍保持暂停；可继续评审已有候选，或点击「立即扫描」重新检索。",
    en: "Automatic processing stays paused after restoration. Continue candidate review, or select Scan now to discover new material.",
  };
  if (reason === "unattended_runs") return {
    zh: "这个研究空间已 7 天没有访问，期间后台至少触发了 3 轮扫描。下次打开后恢复。",
    en: "This space has been unvisited for seven days with at least three scheduled starts. Opening it resumes automation.",
  };
  if (reason === "inactive") return {
    zh: "这个研究空间已 7 天没有访问，自动扫描已待机；下次打开后恢复。",
    en: "This research space has not been visited for seven days. Automatic scanning resumes on the next visit.",
  };
  if (reason === "daily_budget") return {
    zh: "今天的后台智能分析预算已用完；Pi 会在额度刷新后自动继续，无需手动恢复。",
    en: "Today's background analysis budget has been used. Pi resumes automatically after the budget resets; no manual action is needed.",
  };
  if (reason === "model_unavailable") return {
    zh: "后台模型暂不可用，自动扫描已待机；连接可用模型后手动恢复。",
    en: "The background model is unavailable. Connect a working model and resume manually.",
  };
  return { zh: "自动扫描正常运行。", en: "Automatic scanning is active." };
}

/**
 * A browser visit is real user activity. It may resume only pauses caused by
 * absence; budget and model-availability safeguards remain authoritative.
 * The heartbeat is throttled because an active scan polls this endpoint.
 */
export async function recordMonitorVisitActivity(database, spaceId) {
  return database.prepare(
    `UPDATE monitor_runs SET
      last_user_activity_at = CURRENT_TIMESTAMP,
      scheduled_runs_since_activity = 0,
      next_run_at = CASE
       WHEN automation_pause_reason IN ('inactive', 'unattended_runs')
        AND status IN ('idle', 'ready', 'error') THEN CURRENT_TIMESTAMP
       ELSE next_run_at END,
      automation_paused_at = CASE
       WHEN automation_pause_reason IN ('inactive', 'unattended_runs') THEN NULL
       ELSE automation_paused_at END,
      automation_pause_reason = CASE
       WHEN automation_pause_reason IN ('inactive', 'unattended_runs') THEN ''
       ELSE automation_pause_reason END,
      updated_at = CASE
       WHEN automation_pause_reason IN ('inactive', 'unattended_runs') THEN CURRENT_TIMESTAMP
       ELSE updated_at END
     WHERE space_id = ? AND (
      automation_pause_reason IN ('inactive', 'unattended_runs')
      OR last_user_activity_at IS NULL
      OR datetime(last_user_activity_at) <= datetime('now', '-${MONITOR_VISIT_ACTIVITY_HEARTBEAT_MINUTES} minutes')
     )`,
  ).bind(spaceId).run();
}

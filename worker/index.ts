import {runWithRequestModel} from "../lib/request-model-context";
import {entryDocument} from "../lib/entry-document";
import {startEntryRead, withEntryTime} from "../lib/entry-timing";
import { retryMissingEntry } from "../lib/missing-entry";
import { runInWorkerScope } from "../lib/worker-scope";
import { holdSavedBalanceFailures } from "../lib/monitor-balance-hold.mjs";
import { applyInitialSearchPauses } from "../lib/monitor-search-setting.mjs";
/** Cloudflare Worker entry point for the vinext-starter template. */
import { handleImageOptimization, DEFAULT_DEVICE_SIZES, DEFAULT_IMAGE_SIZES } from "vinext/server/image-optimization";
import nativeHandler from "vinext/server/app-router-entry";
import {deletedSpaceRequest} from '../lib/space-deletion';
import {workspaceLocked} from '../lib/workspace-binding';
import {checkGuestSpaces} from '../lib/guest-spaces';
import {accountCookie,anonymousWorkspaceId,platformUser} from '../lib/workspace-identity';
import {workspaceOverloadResponse} from '../lib/workspace-overload';
import {MONITOR_YIELD_RUN_LEASE_SQL} from "../lib/monitor-runtime-control.mjs";
import {
  MONITOR_SCHEDULER_BUCKET_MS,
  SCHEDULED_MONITOR_INCIDENT_SPACE_SQL,
  SCHEDULED_MONITOR_ERROR_SPACE_SQL,
  RECORD_MONITOR_ERROR_ATTEMPT_SQL,
  scheduledMonitorProgressSnapshot,
  SCHEDULED_MONITOR_RECOVERY_SPACE_SQL,
  SCHEDULED_MONITOR_SPACE_SQL,
  mergeScheduledMonitorSpaces,
  monitorSchedulerBucketId,
  monitorSchedulerSecretMatches,
  shouldWakeMonitorScheduler,
  VISIT_SCHEDULER_ORDINAL_SQL,
  visitSchedulerTaskOrder,
  ROUTE_SCHEDULER_ORDINAL_SQL,
  scheduledRouteTaskOrder,
} from "../lib/monitor-scheduler.mjs";
import {
  MONITOR_OPERATIONAL_SENTINEL_TARGET_SQL,
  recordMonitorOperationalSentinel,
} from "../lib/monitor-operational-sentinel";
import { readMonitorReliabilityHealth } from "../lib/monitor-reliability-health";
import { recordResearchRouteSentinel } from "../lib/research-route-sentinel";
import { scheduledResearchRouteRetrySql } from "../lib/research-map-reliability";
import { SCHEDULED_RESEARCH_TRACK_INTELLIGENCE_SQL } from "../lib/research-map-intelligence";
import { SCHEDULED_RESEARCH_ROUTE_EVOLUTION_SQL } from "../lib/research-route-evolution";
import { developmentUnboundedEnabled } from "../lib/development-policy.mjs";
import { runLearningStageScheduler } from "../lib/learning-stage-scheduler";
import { runEmailDigests } from "../lib/email-digest";
import { autoConfirmReviewedRouteEvidence } from "../lib/research-map-evidence";
import { ensureRouteMaintenanceSchema } from "../db/research-maintenance-schema";
import { runResearchMaintenance } from "../lib/research-maintenance";
import { reviewGraphEvidence } from "../lib/graph-relevance-review";
import { preparePaperThumbnail, type ThumbnailPaper } from "../lib/prepare-paper-thumbnail";
import { curatedPaperThumbnail, workspaceFigureKey, pdfCropKey, paperThumbnailKey, reusableThumbnailUrl } from "../lib/paper-thumbnail";
import type { PaperFigureResult } from "../lib/paper-figure";
import {
  claimResearchGapDiscovery,
  completeResearchGapDiscovery,
  materializeStoredDirectionGapDiscovery,
  supersedeResearchGapDiscovery,
} from "../lib/research-gap-discovery";

const handler={fetch:workspaceHandler};
async function workspaceHandler(request:Request,env:Env,ctx:ExecutionContext){
 try {
  if(env.DB&&await deletedSpaceRequest(request,env.DB))return Response.json({error:'Space is deleted; restore it from space management',code:'space_deleted'},{status:410,headers:{'Cache-Control':'private, no-store'}});
 } catch(error) {
  const busy=workspaceOverloadResponse(error);
  if(busy)return busy;
  throw error;
 }
 const url = new URL(request.url);
 const pending = url.pathname.startsWith("/api/") && request.method!=="GET" && url.pathname!=="/api/model-settings"
   ? runWithRequestModel(request,async()=>nativeHandler.fetch(request,env,ctx))
   : nativeHandler.fetch(request,env,ctx);
 // A quick navigation can disconnect the caller while the bounded PDF fetch
 // holds a source lease. Finish it in this invocation so the lease is released.
 if(request.method==='GET'&&url.pathname==='/api/paper-figure'&&url.searchParams.get('pdf')==='1')
   ctx.waitUntil(Promise.resolve(pending).then(()=>undefined,()=>undefined));
 const response = await pending;
 if (env.IMAGES && request.method === "POST" && url.pathname === "/api/shares" && response.status === 201) {
   const copy = response.clone();
   ctx.waitUntil((async () => {
     const { token } = await copy.json() as { token: string };
     const { getShareSnapshot } = await import("../db/share-snapshots");
     const snapshot = await getShareSnapshot(token, env.DB);
     if (!snapshot) return;
     const ids = snapshot.payload.papers.map(paper => paper.id);
     const { results } = await env.DB.prepare(`SELECT id,doi,url,canonical_id AS canonicalId FROM monitored_papers
       WHERE space_id=? AND id IN (${ids.map(()=>"?").join(",")})`).bind(snapshot.spaceId,...ids).all<ThumbnailPaper>();
     const byId = new Map(results.map(paper => [paper.id, paper]));
     await warmPaperThumbnails(env,ctx,snapshot.spaceId,ids.flatMap(id => byId.get(id) || []),request.headers);
   })().catch(()=>console.error("Share thumbnail preparation deferred")));
 }
 if (request.method === "GET" && response.ok && url.pathname === "/api/paper-figure" && !url.searchParams.has("pdf")) {
   const copy = response.clone();
   ctx.waitUntil((async () => {
     const result = await copy.json() as PaperFigureResult;
     if (!reusableThumbnailUrl(result.figure)) return;
     const spaceId = url.searchParams.get("spaceId") || "";
     const paper = await env.DB.prepare("SELECT id,doi,url,canonical_id AS canonicalId FROM monitored_papers WHERE space_id=? AND id=?")
       .bind(spaceId,url.searchParams.get("paperId")||"").first<ThumbnailPaper>();
     if (paper) await preparePaperThumbnail(env.DB,spaceId,paper,async()=>result,env.IMAGES,true);
   })().catch(()=>console.error("Paper thumbnail preparation deferred")));
 }
 if(url.pathname.startsWith("/share/")){
   const headers=new Headers(response.headers);headers.set("Cache-Control","private, no-store");
   return new Response(response.body,{status:response.status,headers});
 }
 return response;
}

interface Env {
  ASSETS: Fetcher;
  DB: D1Database;
  DEEPSEEK_API_KEY?: string;
  DEEPSEEK_MODEL?: string;
  RESEND_API_KEY?: string;
  EMAIL_FROM?: string;
  EMAIL_SITE_URL?: string;
  PI_INITIAL_PAUSED_SEARCH_SPACES?: string;
  PI_DEVELOPMENT_UNBOUNDED?: string;
  MONITOR_SCHEDULER_SECRET?: string;
  MONITOR_INDEPENDENT_SCHEDULER_SECRET?: string;
  IMAGES?: ImagesBinding;
}

interface ExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
}

type SchedulerTrigger = "cloudflare_cron" | "external_watchdog" | "visit_backstop";

const SCHEDULED_SPACE_BATCH_SIZE = 1;
const SCHEDULED_ADVANCE_STEPS = 1;
const SCHEDULED_ROUTE_RETRY_BATCH_SIZE = 1;
const SCHEDULED_ROUTE_INTELLIGENCE_BATCH_SIZE = 1;
const SCHEDULED_ROUTE_EVOLUTION_BATCH_SIZE = 1;
const SCHEDULER_LEASE_MS = MONITOR_SCHEDULER_BUCKET_MS - 60_000;
const VISIT_BACKSTOP_LEASE_MS = 35_000;
const HARD_STALE_JOB_HOURS = 6;
const VISIT_BACKSTOP_GAP_MS = 25 * 60 * 1000;

async function warmLibraryThumbnails(env: Env, ctx: ExecutionContext, spaceId: string, headers: HeadersInit) {
  if (!env.IMAGES) return;
  const { results } = await env.DB.prepare(`SELECT p.id,p.doi,p.url,p.canonical_id AS canonicalId
    FROM monitored_papers p JOIN paper_insights i ON i.paper_id=p.id
    LEFT JOIN paper_reading_progress r ON r.paper_id=p.id AND r.space_id=p.space_id
    WHERE p.space_id=? AND (i.ever_recommended=1 OR r.status IN ('reading','queued'))
    ORDER BY CASE WHEN r.status='reading' THEN 0 ELSE 1 END, datetime(i.last_recommended_at) DESC LIMIT 16`)
    .bind(spaceId).all<ThumbnailPaper>();
  await warmPaperThumbnails(env,ctx,spaceId,results,headers);
}

async function warmPaperThumbnails(env: Env, ctx: ExecutionContext, spaceId: string, papers: ThumbnailPaper[], headers: HeadersInit) {
  const eligible=papers.filter(paper=>!curatedPaperThumbnail(paper));
  if (!eligible.length) return;
  const keysFor=(paper:ThumbnailPaper)=>[paperThumbnailKey(spaceId,paper),workspaceFigureKey(spaceId,paper.id),pdfCropKey(spaceId,paper)];
  const keys=eligible.flatMap(keysFor);
  const cache=await env.DB.prepare(`SELECT paper_key FROM paper_thumbnails
    WHERE ((state='ready' AND length(image)>0) OR next_attempt_at>?) AND paper_key IN (${keys.map(()=>"?").join(",")})`)
    .bind(new Date().toISOString(),...keys).all<{paper_key:string}>();
  const excluded=new Set(cache.results.map(row=>row.paper_key));
  for(const paper of eligible.filter(paper=>!keysFor(paper).some(key=>excluded.has(key))).slice(0,2)){
    await preparePaperThumbnail(env.DB,spaceId,paper,async()=>{
      const response=await nativeHandler.fetch(new Request("https://pi-research.internal/api/paper-figure?"+
        new URLSearchParams({spaceId,paperId:paper.id}),{headers}),env,ctx);
      if(!response.ok){await response.body?.cancel();return null;}
      return await response.json() as PaperFigureResult;
    },env.IMAGES);
  }
}

type ContinuationState = {
  status?: string;
  alreadyAdvancing?: boolean;
  leaseOwner?: boolean;
  leaseToken?: string | null;
  leaseGeneration?: number;
  automationDeferred?: boolean;
  automation?: { paused?: boolean };
  scanJob?: { id?: string; checkpoint?: string; scanMode?: string } | null;
};

async function continueReadyReview(env: Env, ctx: ExecutionContext, completed: string, headers: HeadersInit, deadline: number) {
  const [spaceId, completedJobId] = JSON.parse(completed) as [string, string];
  let previousJobId = completedJobId;
  while (Date.now() < deadline) {
    const due = await env.DB.prepare(`SELECT 1 FROM monitor_runs r JOIN monitor_scan_jobs j ON j.space_id=r.space_id
      WHERE r.space_id=? AND j.id=? AND j.checkpoint='complete' AND r.status='ready' AND r.active_job_id IS NULL
      AND r.automation_paused_at IS NULL AND r.auto_search_enabled IS NOT 0 AND r.next_run_at<=?
      AND j.id=(SELECT id FROM monitor_scan_jobs WHERE space_id=r.space_id ORDER BY datetime(started_at) DESC,rowid DESC LIMIT 1)`)
      .bind(spaceId,previousJobId,new Date().toISOString()).first();
    if (!due) return;
    const call = async (payload: Record<string, unknown>) => handler.fetch(new Request("https://pi-research.internal/api/monitor?pipeline=1", {
      method:"POST", headers, body:JSON.stringify({spaceId,...payload}),
    }),env,ctx);
    const started=await call({trigger:"scheduled",action:"start",idempotencyKey:`quality-continuation:${previousJobId}`});
    let state=((await started.json().catch(()=>null)) as {monitor?:ContinuationState}|null)?.monitor;
    const jobId=state?.scanJob?.id, leaseToken=state?.leaseToken, leaseGeneration=state?.leaseGeneration;
    if (!started.ok||!jobId||!leaseToken||leaseGeneration===undefined||state?.leaseOwner!==true) return;
    try {
      if(state?.scanJob?.scanMode!=="quality_queue")return;
      for(let step=0;step<16&&state.status!=="ready"&&state.status!=="error"&&Date.now()<deadline;step++){
        const advanced=await call({action:"advance",jobId,leaseToken,leaseGeneration});
        state=((await advanced.json().catch(()=>null)) as {monitor?:ContinuationState}|null)?.monitor;
        if(!advanced.ok||!state||state.leaseOwner===false||state.alreadyAdvancing||state.automationDeferred||state.automation?.paused)return;
      }
      if(state.status!=="ready"||state.scanJob?.checkpoint!=="main_complete"||Date.now()>=deadline)return;
      const enhanced=await call({action:"enhance",jobId});
      await enhanced.body?.cancel();
      if(!enhanced.ok||!enhanced.headers.has("X-Pi-Completed-Review"))return;
      previousJobId=jobId;
    } finally {
      if(state?.status!=="ready"&&state?.status!=="error")
        await env.DB.prepare(MONITOR_YIELD_RUN_LEASE_SQL).bind(spaceId,jobId,leaseToken,leaseGeneration).run();
    }
  }
}

async function reconcileExpiredSchedulerTicks(env: Env) {
  await env.DB.prepare(
    `UPDATE monitor_scheduler_ticks SET
      completed_at = COALESCE(lease_expires_at, started_at),
      lease_token = NULL,
      lease_expires_at = NULL,
      failed_count = CASE WHEN failed_count > 0 THEN failed_count ELSE 1 END,
      error = CASE WHEN error = '' THEN 'scheduler_lease_expired' ELSE error END,
      health_status = 'recovered_timeout'
     WHERE completed_at IS NULL
      AND lease_expires_at IS NOT NULL
      AND datetime(lease_expires_at) <= CURRENT_TIMESTAMP`,
  ).run();
}

async function visitBackstopIsDue(env: Env) {
  const last = await env.DB.prepare(
    `SELECT completed_at FROM monitor_scheduler_ticks
     WHERE completed_at IS NOT NULL ORDER BY datetime(completed_at) DESC LIMIT 1`,
  ).first<{ completed_at: string | null }>();
  const completedAt = last?.completed_at ? Date.parse(last.completed_at) : 0;
  return !completedAt || Date.now() - completedAt >= VISIT_BACKSTOP_GAP_MS;
}

async function acquireSchedulerLease(env: Env, trigger: SchedulerTrigger) {
  const now = new Date();
  const tickId = monitorSchedulerBucketId(now.getTime());
  const leaseToken = crypto.randomUUID();
  const leaseExpiresAt = new Date(now.getTime()
    + (trigger === "visit_backstop" ? VISIT_BACKSTOP_LEASE_MS : SCHEDULER_LEASE_MS)).toISOString();
  const previousTick = await env.DB.prepare(
    `SELECT completed_at AS heartbeat_at FROM monitor_scheduler_ticks
     WHERE id != ? AND completed_at IS NOT NULL ORDER BY datetime(completed_at) DESC LIMIT 1`,
  ).bind(tickId).first<{ heartbeat_at: string | null }>();
  const previousHeartbeatAt = previousTick?.heartbeat_at || null;
  const previousHeartbeatMs = previousHeartbeatAt ? Date.parse(previousHeartbeatAt) : 0;
  const gapMinutes = previousHeartbeatMs ? Math.max(0, Math.floor((now.getTime() - previousHeartbeatMs) / 60_000)) : 0;
  const healthStatus = gapMinutes > 25 ? "recovered_gap" : "healthy";
  const inserted = await env.DB.prepare(
    `INSERT OR IGNORE INTO monitor_scheduler_ticks
     (id, started_at, due_space_count, started_count, advanced_count, completed_count, paused_count,
      failed_count, trigger_source, lease_token, lease_expires_at, recovered_job_count,
      previous_tick_at, gap_minutes, health_status)
     VALUES (?, ?, 0, 0, 0, 0, 0, 0, ?, ?, ?, 0, ?, ?, ?)`,
  ).bind(tickId, now.toISOString(), trigger, leaseToken, leaseExpiresAt,
    previousHeartbeatAt, gapMinutes, healthStatus).run();
  if (Number(inserted.meta?.changes || 0)) return { acquired: true as const, tickId, leaseToken };

  const recovered = await env.DB.prepare(
    `UPDATE monitor_scheduler_ticks SET started_at = ?, completed_at = NULL, trigger_source = ?,
      lease_token = ?, lease_expires_at = ?, due_space_count = 0, started_count = 0, advanced_count = 0,
      completed_count = 0, paused_count = 0, failed_count = 0, recovered_job_count = 0,
      previous_tick_at = ?, gap_minutes = ?, health_status = ?, error = ''
     WHERE id = ? AND completed_at IS NULL
      AND (lease_token IS NULL OR lease_expires_at IS NULL OR datetime(lease_expires_at) <= CURRENT_TIMESTAMP)`,
  ).bind(now.toISOString(), trigger, leaseToken, leaseExpiresAt,
    previousHeartbeatAt, gapMinutes, healthStatus, tickId).run();
  return {
    acquired: Boolean(Number(recovered.meta?.changes || 0)),
    tickId,
    leaseToken,
  };
}

async function recoverStaleMonitorJobs(env: Env) {
  let recoveredJobCount = 0;
  const hardStale = await env.DB.prepare(
    `SELECT j.id AS job_id, j.space_id FROM monitor_scan_jobs j
     JOIN monitor_runs r ON r.space_id = j.space_id
     WHERE j.status NOT IN ('ready', 'error')
      AND (r.active_job_id IS NULL OR r.active_job_id = j.id)
      AND datetime(j.updated_at) <= datetime('now', ?)
      AND (r.lock_expires_at IS NULL OR datetime(r.lock_expires_at) <= CURRENT_TIMESTAMP)
     ORDER BY j.updated_at ASC LIMIT 8`,
  ).bind(`-${HARD_STALE_JOB_HOURS} hours`).all<{ job_id: string; space_id: string }>();

  for (const stale of hardStale.results) {
    const recoveredAt = new Date().toISOString();
    await env.DB.batch([
      env.DB.prepare(
        `UPDATE monitor_scan_jobs SET status = 'error', checkpoint = 'retry_pending',
          current_source = '后台已回收长时间停滞任务，准备从保存点继续',
          failure_kind = 'stale_scheduler_recovery', failure_source = 'background-scheduler',
          retry_count = retry_count + 1, next_retry_at = CURRENT_TIMESTAMP,
          error = 'stale_scheduler_recovery', completed_at = COALESCE(completed_at, ?), updated_at = CURRENT_TIMESTAMP
         WHERE id = ? AND status NOT IN ('ready', 'error')`,
      ).bind(recoveredAt, stale.job_id),
      env.DB.prepare(
        `UPDATE monitor_runs SET status = 'error', next_run_at = CURRENT_TIMESTAMP,
          lock_token = NULL, lock_expires_at = NULL, active_job_id = NULL,
          error = 'stale_scheduler_recovery', updated_at = CURRENT_TIMESTAMP
         WHERE space_id = ? AND (active_job_id IS NULL OR active_job_id = ?)`,
      ).bind(stale.space_id, stale.job_id),
    ]);
    recoveredJobCount += 1;
  }

  const releasedAdvances = await env.DB.prepare(
    `UPDATE monitor_scan_jobs SET advance_lock_token = NULL, advance_lock_expires_at = NULL
     WHERE advance_lock_token IS NOT NULL
      AND (advance_lock_expires_at IS NULL OR datetime(advance_lock_expires_at) <= CURRENT_TIMESTAMP)`,
  ).run();
  const resumedRuns = await env.DB.prepare(
    `UPDATE monitor_runs SET next_run_at = CURRENT_TIMESTAMP, lock_token = NULL, lock_expires_at = NULL,
      updated_at = CURRENT_TIMESTAMP
     WHERE status NOT IN ('ready', 'error', 'idle')
      AND datetime(updated_at) <= datetime('now', '-20 minutes')
      AND (lock_expires_at IS NULL OR datetime(lock_expires_at) <= CURRENT_TIMESTAMP)`,
  ).run();
  recoveredJobCount += Number(releasedAdvances.meta?.changes || 0) + Number(resumedRuns.meta?.changes || 0);
  return recoveredJobCount;
}

type ScheduledRouteRetryRow = {
  track_id: string;
  space_id: string;
  owner_user_id: string;
  build_attempt_count: number;
  recovery_from_shared_queue: number;
};

async function recordScheduledRouteRetryEvent(env: Env, row: ScheduledRouteRetryRow, outcome: "success" | "degraded" | "failed", metadata: Record<string, unknown>) {
  try {
    await env.DB.prepare(
      `INSERT INTO monitor_reliability_events
       (id, space_id, kind, stage, source, outcome, message, metadata_json)
       VALUES (?, ?, 'research_route_retry', 'scheduled', 'research-route', ?, ?, ?)`,
    ).bind(
      crypto.randomUUID(), row.space_id, outcome, `Scheduled research route retry ${outcome}`,
      JSON.stringify({ trackId: row.track_id, attemptCountBefore: row.build_attempt_count, ...metadata }),
    ).run();
  } catch {
    // Retry telemetry must not prevent later scheduled work.
  }
}

async function runScheduledResearchRouteRetry(env: Env, ctx: ExecutionContext) {
  const due = await env.DB.prepare(scheduledResearchRouteRetrySql(developmentUnboundedEnabled(env.PI_DEVELOPMENT_UNBOUNDED)))
    .bind(SCHEDULED_ROUTE_RETRY_BATCH_SIZE).first<ScheduledRouteRetryRow>();
  if (!due) return { attempted: false as const, spaceId: null as string | null };

  const workspaceId = due.owner_user_id.startsWith("anonymous:") ? due.owner_user_id.slice("anonymous:".length) : "";
  if (!workspaceId) return { attempted: false as const, spaceId: due.space_id };
  const response = await handler.fetch(new Request("https://pi-research.internal/api/research-map", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: `pi_anonymous_workspace=${workspaceId}`,
      "x-pi-scheduled-route-retry": "1",
    },
    body: JSON.stringify({
      spaceId: due.space_id,
      action: "hydrate",
      trackId: due.track_id,
      force: due.recovery_from_shared_queue === 1,
    }),
  }), env, ctx);
  const state = await response.json().catch(() => ({})) as {
    routeBuildStatus?: string | null;
    reviewQueuedCount?: number;
    discoveredRouteCandidateCount?: number;
    tracks?: Array<{ id?: string; buildStatus?: string; papers?: unknown[] }>;
  };
  const track = state.tracks?.find((item) => item.id === due.track_id);
  const buildStatus = state.routeBuildStatus || track?.buildStatus || "unknown";
  const outcome = response.ok && (buildStatus === "ready" || buildStatus === "partial") ? "success"
    : response.ok ? "degraded" : "failed";
  await recordScheduledRouteRetryEvent(env, due, outcome, {
    httpStatus: response.status,
    buildStatus,
    visiblePaperCount: track?.papers?.length || 0,
    discoveredCandidateCount: state.discoveredRouteCandidateCount || 0,
    queuedForReviewCount: state.reviewQueuedCount || 0,
    recoveryFromSharedQueue: due.recovery_from_shared_queue === 1,
  });
  return { attempted: true as const, spaceId: due.space_id, trackId: due.track_id, outcome, buildStatus };
}

type ScheduledRouteIntelligenceRow = {
  track_id: string;
  space_id: string;
  owner_user_id: string;
  intelligence_status: string;
  intelligence_attempt_count: number;
  refresh_requested: number;
};

async function recordScheduledRouteIntelligenceEvent(
  env: Env,
  row: ScheduledRouteIntelligenceRow,
  outcome: "success" | "degraded" | "failed" | "info",
  metadata: Record<string, unknown>,
) {
  try {
    await env.DB.prepare(
      `INSERT INTO monitor_reliability_events
       (id, space_id, kind, stage, source, outcome, message, metadata_json)
       VALUES (?, ?, 'research_route_intelligence', 'scheduled', 'research-route', ?, ?, ?)`,
    ).bind(
      crypto.randomUUID(), row.space_id, outcome, `Scheduled research route intelligence ${outcome}`,
      JSON.stringify({
        trackId: row.track_id,
        statusBefore: row.intelligence_status,
        attemptCountBefore: row.intelligence_attempt_count,
        refreshRequested: row.refresh_requested === 1,
        ...metadata,
      }),
    ).run();
  } catch {
    // Intelligence telemetry must not prevent the durable job from retrying.
  }
}

async function runScheduledResearchRouteIntelligence(env: Env, ctx: ExecutionContext) {
  const due = await env.DB.prepare(SCHEDULED_RESEARCH_TRACK_INTELLIGENCE_SQL)
    .bind(SCHEDULED_ROUTE_INTELLIGENCE_BATCH_SIZE).first<ScheduledRouteIntelligenceRow>();
  if (!due) return { attempted: false as const, spaceId: null as string | null };

  const workspaceId = due.owner_user_id.startsWith("anonymous:") ? due.owner_user_id.slice("anonymous:".length) : "";
  if (!workspaceId) return { attempted: false as const, spaceId: due.space_id };
  const response = await handler.fetch(new Request("https://pi-research.internal/api/research-map", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: `pi_anonymous_workspace=${workspaceId}`,
      "x-pi-scheduled-route-intelligence": "1",
    },
    body: JSON.stringify({
      spaceId: due.space_id,
      action: "advance-intelligence",
      trackId: due.track_id,
    }),
  }), env, ctx);
  const state = await response.json().catch(() => ({})) as {
    error?: string;
    intelligenceAdvance?: {
      status?: string;
      trackId?: string;
      retryAt?: string;
      errorCode?: string;
    };
  };
  const advance = state.intelligenceAdvance;
  const status = advance?.status || (response.ok ? "unknown" : "failed");
  const outcome = response.ok && status === "ready" ? "success"
    : response.ok && ["idle", "superseded"].includes(status) ? "info"
      : response.ok ? "degraded" : "failed";
  await recordScheduledRouteIntelligenceEvent(env, due, outcome, {
    httpStatus: response.status,
    status,
    retryAt: advance?.retryAt || null,
    errorCode: advance?.errorCode || state.error || null,
  });
  return {
    attempted: true as const,
    spaceId: due.space_id,
    trackId: due.track_id,
    outcome,
    status,
    retryAt: advance?.retryAt || null,
  };
}

type ScheduledRouteEvolutionRow = {
  track_id: string;
  space_id: string;
  owner_user_id: string;
  evidence_updated_at: string;
};

async function recordScheduledRouteEvolutionEvent(
  env: Env,
  row: ScheduledRouteEvolutionRow,
  outcome: "success" | "degraded" | "failed" | "info",
  metadata: Record<string, unknown>,
) {
  try {
    await env.DB.prepare(
      `INSERT INTO monitor_reliability_events
       (id, space_id, kind, stage, source, outcome, message, metadata_json)
       VALUES (?, ?, 'research_route_evolution', 'scheduled', 'research-route', ?, ?, ?)`,
    ).bind(
      crypto.randomUUID(), row.space_id, outcome, `Scheduled research route evolution ${outcome}`,
      JSON.stringify({ trackId: row.track_id, evidenceUpdatedAt: row.evidence_updated_at, ...metadata }),
    ).run();
  } catch {
    // Proposal telemetry must not hide or mutate confirmed route evidence.
  }
}

async function runScheduledResearchRouteEvolution(env: Env, ctx: ExecutionContext) {
  const due = await env.DB.prepare(SCHEDULED_RESEARCH_ROUTE_EVOLUTION_SQL)
    .bind(SCHEDULED_ROUTE_EVOLUTION_BATCH_SIZE).first<ScheduledRouteEvolutionRow>();
  if (!due) return { attempted: false as const, spaceId: null as string | null };

  const workspaceId = due.owner_user_id.startsWith("anonymous:") ? due.owner_user_id.slice("anonymous:".length) : "";
  if (!workspaceId) return { attempted: false as const, spaceId: due.space_id };
  const response = await handler.fetch(new Request("https://pi-research.internal/api/research-map", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: `pi_anonymous_workspace=${workspaceId}`,
      "x-pi-scheduled-route-evolution": "1",
    },
    body: JSON.stringify({
      spaceId: due.space_id,
      action: "propose-evolution",
      trackId: due.track_id,
    }),
  }), env, ctx);
  const state = await response.json().catch(() => ({})) as {
    error?: string;
    routeEvolutionProposed?: boolean;
    routeScopeRetained?: boolean;
    routeEvolutionRevisionId?: string;
    cached?: boolean;
  };
  const noMaterialChange = response.status === 422 || (response.ok && state.routeScopeRetained === true);
  const outcome = response.ok && state.routeEvolutionProposed ? "success"
    : noMaterialChange ? "info" : response.ok ? "info" : "degraded";
  const status = response.ok && state.routeEvolutionProposed ? "proposed"
    : noMaterialChange ? "no_material_change" : "retryable";
  await recordScheduledRouteEvolutionEvent(env, due, outcome, {
    httpStatus: response.status,
    status,
    revisionId: state.routeEvolutionRevisionId || null,
    cached: state.cached === true,
    error: state.error || null,
  });
  return {
    attempted: true as const,
    spaceId: due.space_id,
    trackId: due.track_id,
    outcome,
    status,
    revisionId: state.routeEvolutionRevisionId || null,
  };
}

async function runScheduledResearchGapDiscovery(env: Env, ctx: ExecutionContext, mode: "due" | "stalled" = "due") {
  if (mode === "due") await materializeStoredDirectionGapDiscovery(env.DB);
  const unboundedRetries = developmentUnboundedEnabled(env.PI_DEVELOPMENT_UNBOUNDED);
  const claim = await claimResearchGapDiscovery(env.DB, new Date(), unboundedRetries, mode);
  if (!claim) return { attempted: false as const, spaceId: null as string | null, mode };
  const workspaceId = claim.ownerUserId.startsWith("anonymous:") ? claim.ownerUserId.slice("anonymous:".length) : "";
  if (!workspaceId) {
    const completion = await completeResearchGapDiscovery(env.DB, {
      id: claim.id,
      lockToken: claim.lockToken,
      degraded: true,
      discoveredCount: 0,
      queuedCount: 0,
      sourceStatuses: [],
      error: "workspace_identity_unavailable",
      unboundedRetries,
    });
    return { attempted: true as const, spaceId: claim.spaceId, trackId: claim.trackId, status: completion.status, mode };
  }
  const response = await handler.fetch(new Request("https://pi-research.internal/api/research-map", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: `pi_anonymous_workspace=${workspaceId}`,
      "x-pi-scheduled-gap-discovery": "1",
    },
    body: JSON.stringify({
      spaceId: claim.spaceId,
      trackId: claim.trackId,
      action: "expand-auto-gap",
      gapJobId: claim.id,
      gapJobToken: claim.lockToken,
    }),
  }), env, ctx);
  const state = await response.json().catch(() => ({})) as {
    error?: string;
    automaticGapSuperseded?: boolean;
    reviewQueuedCount?: number;
    discoveredRouteCandidateCount?: number;
    routeSourceStatuses?: Array<{ source?: string; status?: string; candidateCount?: number; error?: string }>;
  };
  if (state.automaticGapSuperseded) {
    await supersedeResearchGapDiscovery(env.DB, {
      id: claim.id,
      lockToken: claim.lockToken,
      error: state.error || "signal_superseded",
    });
    return {
      attempted: true as const,
      spaceId: claim.spaceId,
      trackId: claim.trackId,
      origin: claim.origin,
      status: "superseded" as const,
      queuedForReviewCount: 0,
      sourceDegraded: false,
      mode,
    };
  }
  const sourceStatuses = state.routeSourceStatuses || [];
  const sourceDegraded = !response.ok || sourceStatuses.some((source) => source.status === "failed");
  const completion = await completeResearchGapDiscovery(env.DB, {
    id: claim.id,
    lockToken: claim.lockToken,
    degraded: sourceDegraded,
    discoveredCount: state.discoveredRouteCandidateCount || 0,
    queuedCount: state.reviewQueuedCount || 0,
    sourceStatuses,
    error: !response.ok ? state.error || `automatic_gap_http_${response.status}` : sourceDegraded ? "source_unavailable" : undefined,
    unboundedRetries,
  });
  try {
    await env.DB.prepare(
      `INSERT INTO monitor_reliability_events
       (id, space_id, kind, stage, source, outcome, message, metadata_json)
       VALUES (?, ?, 'research_gap_discovery', 'scheduled', ?, ?, ?, ?)`,
    ).bind(
      crypto.randomUUID(), claim.spaceId, `research-route:${claim.origin}`,
      completion.status === "ready" || completion.status === "empty" ? "success" : completion.status === "retryable" ? "degraded" : "failed",
      `Automatic research gap discovery resolved ${completion.status}`,
      JSON.stringify({
        trackId: claim.trackId,
        origin: claim.origin,
        signalRevision: claim.signalRevision,
        attemptCount: claim.attemptCount,
        httpStatus: response.status,
        discoveredCandidateCount: state.discoveredRouteCandidateCount || 0,
        queuedForReviewCount: state.reviewQueuedCount || 0,
        sourceStatuses,
        retryAt: completion.retryAt,
        claimMode: mode,
      }),
    ).run();
  } catch {
    // Automatic gap telemetry must not prevent future scheduler work.
  }
  return {
    attempted: true as const,
    spaceId: claim.spaceId,
    trackId: claim.trackId,
    origin: claim.origin,
    status: completion.status,
    queuedForReviewCount: state.reviewQueuedCount || 0,
    sourceDegraded,
    mode,
  };
}

async function runScheduledResearchRouteSentinel(env: Env, preferredSpaceId?: string | null) {
  const selected = preferredSpaceId ? { id: preferredSpaceId } : await env.DB.prepare(
    `SELECT space.id FROM research_spaces space
     JOIN monitor_runs run ON run.space_id = space.id
     WHERE space.owner_user_id LIKE 'anonymous:%' AND run.automation_paused_at IS NULL AND run.auto_search_enabled IS NOT 0
      AND run.last_user_activity_at IS NOT NULL
      AND datetime(run.last_user_activity_at) > datetime('now', '-7 days')
     ORDER BY datetime(run.last_user_activity_at) DESC LIMIT 1`,
  ).first<{ id: string }>();
  if (!selected?.id) return null;
  try {
    return {
      spaceId: selected.id,
      ...await recordResearchRouteSentinel(env.DB, selected.id, developmentUnboundedEnabled(env.PI_DEVELOPMENT_UNBOUNDED)),
    };
  } catch {
    return { spaceId: selected.id, outcome: "failed" as const, issues: ["sentinel_query_failed"] };
  }
}

async function runScheduledMonitorOperationalSentinel(
  env: Env,
  spaceId: string | null | undefined,
  routeSentinel: Awaited<ReturnType<typeof runScheduledResearchRouteSentinel>>,
) {
  if (!spaceId) return null;
  try {
    const result = await recordMonitorOperationalSentinel(env.DB, spaceId, routeSentinel);
    if (result?.issues.length) {
      console.warn("Pi monitor operational sentinel", JSON.stringify({
        spaceId,
        outcome: result.outcome,
        issues: result.issues,
        recoveredIssues: result.recoveredIssues,
        emittedEventCount: result.emittedEventCount,
      }));
    } else if (result?.recoveredIssues.length) {
      console.info("Pi monitor operational sentinel recovered", JSON.stringify({
        spaceId,
        recoveredIssues: result.recoveredIssues,
        emittedEventCount: result.emittedEventCount,
      }));
    }
    return result ? {
      outcome: result.outcome,
      issues: result.issues,
      recoveredIssues: result.recoveredIssues,
      emittedEventCount: result.emittedEventCount,
    } : null;
  } catch (error) {
    console.error("Pi monitor operational sentinel failed", error);
    return { outcome: "failed" as const, issues: ["operational_sentinel_failed"], recoveredIssues: [], emittedEventCount: 0 };
  }
}

async function runScheduledMonitorSweep(env: Env, ctx: ExecutionContext, trigger: SchedulerTrigger) {
  await reconcileExpiredSchedulerTicks(env);
  const lease = await acquireSchedulerLease(env, trigger);
  if (!lease.acquired) return { acquired: false, trigger };
  await holdSavedBalanceFailures(env.DB);
  if (env.PI_INITIAL_PAUSED_SEARCH_SPACES) await applyInitialSearchPauses(env.DB, env.PI_INITIAL_PAUSED_SEARCH_SPACES);
  if (env.RESEND_API_KEY && env.EMAIL_FROM) ctx.waitUntil(runEmailDigests(env).catch(() => { console.error('Email digest dispatch failed'); }));
  const routeModelKey = env.DEEPSEEK_API_KEY?.trim();
  const maintenanceWork = trigger !== "visit_backstop" ? ensureRouteMaintenanceSchema(env.DB).then(() => runResearchMaintenance(env.DB, routeModelKey ? input =>
    reviewGraphEvidence(env.DB,input.spaceId,input.question,input.papers,routeModelKey)
   : undefined, Date.now(), async input => {
    const response=await handler.fetch(new Request("https://pi-research.internal/api/library-graph",{
      method:'POST',headers:{'Content-Type':'application/json',Cookie:`pi_anonymous_workspace=${input.workspaceId}`},
      body:JSON.stringify({spaceId:input.spaceId,paperId:input.paperId,action:'refresh'}),
    }),env,ctx);
    if(!response.ok)throw new Error('graph_unavailable');
    const result=await response.json() as {status:string;items?:unknown[];updated?:boolean};
    return {status:response.status===202?'busy':result.status,relations:result.items?.length||0,updated:result.updated===true};
  }, env.DEEPSEEK_API_KEY ? async input => {
    const response=await handler.fetch(new Request("https://pi-research.internal/api/research-map",{
      method:'POST',headers:{'Content-Type':'application/json',Cookie:`pi_anonymous_workspace=${input.workspaceId}`},
      body:JSON.stringify({spaceId:input.spaceId,action:'audit-precision'}),
    }),env,ctx);
    if(!response.ok)throw new Error('role_review_unavailable');
  } : undefined, spaceId => autoConfirmReviewedRouteEvidence(env.DB, spaceId))).catch(() => {console.error('Research maintenance could not complete');}) : Promise.resolve();
  const { tickId, leaseToken } = lease;
  let dueSpaceCount = 0;
  let startedCount = 0;
  let advancedCount = 0;
  let completedCount = 0;
  let pausedCount = 0;
  let failedCount = 0;
  let recoveredJobCount = 0;
  let routeRetry: Awaited<ReturnType<typeof runScheduledResearchRouteRetry>> | null = null;
  let routeIntelligence: Awaited<ReturnType<typeof runScheduledResearchRouteIntelligence>> | null = null;
  let routeEvolution: Awaited<ReturnType<typeof runScheduledResearchRouteEvolution>> | null = null;
  let gapDiscovery: Awaited<ReturnType<typeof runScheduledResearchGapDiscovery>> | null = null;
  let gapRecovery: Awaited<ReturnType<typeof runScheduledResearchGapDiscovery>> | null = null;
  let routeSentinel: Awaited<ReturnType<typeof runScheduledResearchRouteSentinel>> | null = null;
  let operationalSentinel: Awaited<ReturnType<typeof runScheduledMonitorOperationalSentinel>> | null = null;
  let tickError = "";
  // Independent of the browser and of slow discovery sources. Reuse the API's
  // owned-space checks and existing per-input model lease; never copy credentials.
  const learningStageWork = trigger !== "visit_backstop" && env.DEEPSEEK_API_KEY
    ? runLearningStageScheduler({ database: env.DB, dispatch: async item => {
      const response = await handler.fetch(new Request("https://pi-research.internal/api/learning-path", {
        method: "POST", headers: { "Content-Type": "application/json", Cookie: `pi_anonymous_workspace=${item.workspaceId}` },
        body: JSON.stringify({ spaceId: item.spaceId, pathId: item.pathId, action: "review-stage" }),
      }), env, ctx);
      const body = await response.json().catch(() => ({})) as { stageReview?: { status?: string } };
      return { ok: response.ok, status: body.stageReview?.status };
    } }).catch(() => ({ attempted: false, status: "unavailable" }))
    : Promise.resolve({ attempted: false, status: "idle" });

  try {
    recoveredJobCount = await recoverStaleMonitorJobs(env);
    if (trigger !== "visit_backstop") {
      const ordinal = await env.DB.prepare(ROUTE_SCHEDULER_ORDINAL_SQL).first<{count:number}>();
      for (const lane of scheduledRouteTaskOrder(ordinal?.count)) {
        if(lane === 'routeIntelligence') {routeIntelligence = await runScheduledResearchRouteIntelligence(env, ctx); if(routeIntelligence.attempted) break;}
        if(lane === 'routeEvolution') {routeEvolution = await runScheduledResearchRouteEvolution(env, ctx); if(routeEvolution.attempted) break;}
        if(lane === 'routeRetry') {routeRetry = await runScheduledResearchRouteRetry(env, ctx); if(routeRetry.attempted) break;}
      }
      gapDiscovery = await runScheduledResearchGapDiscovery(env, ctx, "due");
      gapRecovery = await runScheduledResearchGapDiscovery(env, ctx, "stalled");
    }
    const due = await env.DB.prepare(SCHEDULED_MONITOR_SPACE_SQL)
      .bind(SCHEDULED_SPACE_BATCH_SIZE).all<{ id: string; owner_user_id: string }>();
    const incidentRecoverySpace = await env.DB.prepare(SCHEDULED_MONITOR_INCIDENT_SPACE_SQL)
      .first<{ id: string; owner_user_id: string }>();
    const savedErrorRecoverySpace = incidentRecoverySpace ? null : await env.DB
      .prepare(SCHEDULED_MONITOR_ERROR_SPACE_SQL).first<{ id: string; owner_user_id: string }>();
    const stalledRecoverySpace = trigger === "visit_backstop" ? null : await env.DB
      .prepare(SCHEDULED_MONITOR_RECOVERY_SPACE_SQL)
      .first<{ id: string; owner_user_id: string }>();
    const scheduledSpaces = mergeScheduledMonitorSpaces(
      mergeScheduledMonitorSpaces(due.results, stalledRecoverySpace),
      incidentRecoverySpace || savedErrorRecoverySpace,
    );
    dueSpaceCount = scheduledSpaces.length;
    let monitorSpaces = scheduledSpaces;
    if (trigger === "visit_backstop") {
      const ordinal = await env.DB.prepare(VISIT_SCHEDULER_ORDINAL_SQL).first<{ count: number }>();
      monitorSpaces = [];
      for (const lane of visitSchedulerTaskOrder(ordinal?.count)) {
        let attempted = false;
        switch (lane) {
          case "gapDiscovery":
            gapDiscovery = await runScheduledResearchGapDiscovery(env, ctx, "due");
            attempted = gapDiscovery.attempted;
            break;
          case "gapRecovery":
            gapRecovery = await runScheduledResearchGapDiscovery(env, ctx, "stalled");
            attempted = gapRecovery.attempted;
            break;
          case "routeIntelligence":
            routeIntelligence = await runScheduledResearchRouteIntelligence(env, ctx);
            attempted = routeIntelligence.attempted;
            break;
          case "routeEvolution":
            routeEvolution = await runScheduledResearchRouteEvolution(env, ctx);
            attempted = routeEvolution.attempted;
            break;
          case "routeRetry":
            routeRetry = await runScheduledResearchRouteRetry(env, ctx);
            attempted = routeRetry.attempted;
            break;
          case "monitor":
            monitorSpaces = scheduledSpaces;
            attempted = monitorSpaces.length > 0;
            break;
        }
        if (attempted) break;
      }
    }
    const results = await Promise.allSettled(monitorSpaces.map(async (space) => {
      if (space.id === savedErrorRecoverySpace?.id) {
        // Persist before attempting, so even a failed start yields to another
        // saved error next time. Never mark the monitor row recovered here.
        await env.DB.prepare(RECORD_MONITOR_ERROR_ATTEMPT_SQL)
          .bind(`monitor-error-attempt:${tickId}:${space.id}`, space.id).run();
      }
      const recordProgress = async (phase: string, job: unknown) => {
        const snapshot = scheduledMonitorProgressSnapshot(job);
        if (!snapshot) return;
        await env.DB.prepare(`INSERT INTO monitor_reliability_events
          (id, space_id, kind, stage, source, outcome, metadata_json)
          VALUES (?, ?, 'monitor_scheduled_progress', ?, 'background-scheduler', 'info', ?)`)
          .bind(crypto.randomUUID(), space.id, phase, JSON.stringify({ tickId, trigger, ...snapshot }))
          .run().catch(() => undefined);
      };
      const workspaceId = space.owner_user_id.startsWith("anonymous:") ? space.owner_user_id.slice("anonymous:".length) : "";
      if (!workspaceId) throw new Error("Scheduled workspace identity is unavailable");
      const headers = { "Content-Type": "application/json", Cookie: `pi_anonymous_workspace=${workspaceId}` };
      const unpublished=await env.DB.prepare(`SELECT j.id FROM monitor_scan_jobs j JOIN monitor_runs r ON r.space_id=j.space_id
        WHERE j.space_id=? AND r.status='ready' AND r.active_job_id IS NULL AND j.checkpoint='main_complete'
          AND j.id=(SELECT id FROM monitor_scan_jobs WHERE space_id=j.space_id ORDER BY datetime(started_at) DESC,rowid DESC LIMIT 1)`)
        .bind(space.id).first<{id:string}>();
      if(unpublished){
        const publication=await handler.fetch(new Request("https://pi-research.internal/api/monitor?pipeline=1",{
          method:"POST", headers, body:JSON.stringify({spaceId:space.id,action:"enhance",jobId:unpublished.id}),
        }),env,ctx);
        await publication.body?.cancel();
        if(publication.status===202)return {paused:false,deferred:false,advanced:0,completed:false,following:true};
        if(!publication.ok)throw new Error(`Saved monitor publication returned ${publication.status}`);
      }
      let response = await handler.fetch(new Request("https://pi-research.internal/api/monitor?pipeline=1", {
        method: "POST",
        headers,
        body: JSON.stringify({ spaceId: space.id, trigger: "scheduled", action: "start",
          ...(unpublished?{idempotencyKey:`quality-continuation:${unpublished.id}`}:{}) }),
      }), env, ctx);
      let state = await response.json().catch(() => ({})) as {
        monitor?: {
          status?: string;
          automationDeferred?: boolean;
          manualScanRequired?:boolean;
          alreadyRunning?: boolean;
          alreadyAdvancing?: boolean;
          leaseOwner?: boolean;
          leaseToken?: string | null;
          leaseGeneration?: number;
          automation?: { paused?: boolean; dailySearchEnabled?: boolean };
          scanJob?: { id?: string; checkpoint?: string; scanMode?: string } | null;
        };
      };
      if (!state.monitor) throw new Error(`Scheduled monitor start returned ${response.status}`);
      if (state.monitor.manualScanRequired) return {paused:false,deferred:false,advanced:0,completed:false};
      await recordProgress("start", state.monitor.scanJob);
      if (state.monitor.automation?.paused || state.monitor.automationDeferred) {
        return { paused: Boolean(state.monitor.automation?.paused), deferred: Boolean(state.monitor.automationDeferred), advanced: 0, completed: false };
      }
      if (!response.ok) throw new Error(`Scheduled monitor start returned ${response.status}`);
      if (state.monitor.leaseOwner === false || state.monitor.alreadyRunning) {
        return { paused: false, deferred: false, advanced: 0, completed: false, following: true };
      }
      startedCount += 1;
      let advanced = 0;
      const claimedJobId = state.monitor.scanJob?.id;
      const claimedToken = state.monitor.leaseToken;
      const claimedGeneration = state.monitor.leaseGeneration;
      try {
        const startedAt = Date.now();
        const advanceDeadline = startedAt + (trigger === "visit_backstop" ? 18_000 : 160_000);
        const qualityPass = state.monitor.scanJob?.scanMode === "quality_queue";
        // A daily discovery used to pay a ten-minute wake interval between
        // planning, each horizon and deduplication, even for an empty result.
        // Keep visits and legacy spaces on their existing single-step policy.
        const dailyPass = trigger !== "visit_backstop" && state.monitor.automation?.dailySearchEnabled === true
          && state.monitor.scanJob?.scanMode === "full" && state.monitor.leaseOwner === true
          && Boolean(claimedJobId && claimedToken && claimedGeneration !== undefined);
        const stepLimit = qualityPass ? 16 : dailyPass ? 5 : SCHEDULED_ADVANCE_STEPS;
        const stepDeadline = dailyPass ? startedAt + 70_000 : advanceDeadline;
        for (let step = 0; step < stepLimit && state.monitor && !["ready", "error"].includes(state.monitor.status || ""); step += 1) {
          if (step > 0 && (Date.now() >= stepDeadline || state.monitor.scanJob?.id !== claimedJobId ||
              state.monitor.leaseToken !== claimedToken || state.monitor.leaseGeneration !== claimedGeneration ||
              (dailyPass && !state.monitor.automation?.dailySearchEnabled))) break;
          response = await handler.fetch(new Request("https://pi-research.internal/api/monitor?pipeline=1", {
            method: "POST",
            headers,
            body: JSON.stringify({
              spaceId: space.id,
              action: "advance",
              jobId: state.monitor.scanJob?.id,
              leaseToken: state.monitor.leaseToken,
              leaseGeneration: state.monitor.leaseGeneration,
            }),
          }), env, ctx);
          state = await response.json().catch(() => ({})) as typeof state;
          if (!response.ok || !state.monitor) throw new Error(`Scheduled monitor advance returned ${response.status}`);
          if (state.monitor.automation?.paused || state.monitor.automationDeferred) {
            return { paused: Boolean(state.monitor.automation?.paused), deferred: Boolean(state.monitor.automationDeferred), advanced, completed: false };
          }
          await recordProgress("advance", state.monitor.scanJob);
          if (state.monitor.leaseOwner === false || state.monitor.alreadyAdvancing) {
            return { paused: false, deferred: false, advanced, completed: false, following: true };
          }
          advanced += 1;
        }
        if (state.monitor?.status === "ready" && state.monitor.scanJob?.checkpoint === "main_complete") {
          const enhanceResponse = await handler.fetch(new Request("https://pi-research.internal/api/monitor?pipeline=1", {
            method: "POST",
            headers,
            body: JSON.stringify({ spaceId: space.id, action: "enhance", jobId: state.monitor.scanJob.id }),
          }), env, ctx);
          if (!enhanceResponse.ok) throw new Error(`Scheduled monitor enhancement returned ${enhanceResponse.status}`);
          const completed=enhanceResponse.headers.get("X-Pi-Completed-Review");
          await enhanceResponse.body?.cancel();
          ctx.waitUntil(warmLibraryThumbnails(env,ctx,space.id,headers).catch(()=>console.error("Library thumbnail prefetch deferred")));
          if(completed)await continueReadyReview(env,ctx,completed,headers,advanceDeadline);
        }
        return { paused: false, deferred: false, advanced, completed: state.monitor?.status === "ready" };
      } finally {
        if (claimedJobId && claimedToken && claimedGeneration !== undefined && !["ready", "error"].includes(state.monitor?.status || "")) {
          await env.DB.prepare(MONITOR_YIELD_RUN_LEASE_SQL)
            .bind(space.id, claimedJobId, claimedToken, claimedGeneration).run();
        }
      }
    }));
    for (const result of results) {
      if (result.status === "rejected") {
        failedCount += 1;
        continue;
      }
      if (result.value.paused) pausedCount += 1;
      advancedCount += result.value.advanced;
      if (result.value.completed) completedCount += 1;
    }
    const unresolvedOperationalSpace = await env.DB.prepare(MONITOR_OPERATIONAL_SENTINEL_TARGET_SQL)
      .first<{ space_id: string }>();
    const sentinelSpaceId = unresolvedOperationalSpace?.space_id || stalledRecoverySpace?.id || due.results[0]?.id
      || gapRecovery?.spaceId || gapDiscovery?.spaceId || routeEvolution?.spaceId || routeIntelligence?.spaceId || routeRetry?.spaceId || null;
    routeSentinel = await runScheduledResearchRouteSentinel(env, sentinelSpaceId);
    operationalSentinel = await runScheduledMonitorOperationalSentinel(
      env,
      sentinelSpaceId,
      routeSentinel,
    );
  } catch (error) {
    tickError = error instanceof Error ? error.message.slice(0, 300) : "Scheduled monitor sweep failed";
    failedCount += 1;
  } finally {
    await learningStageWork;
    await maintenanceWork;
    await env.DB.prepare(
      `UPDATE monitor_scheduler_ticks SET completed_at = ?, due_space_count = ?, started_count = ?, advanced_count = ?,
       completed_count = ?, paused_count = ?, failed_count = ?, recovered_job_count = ?, error = ?,
       lease_token = NULL, lease_expires_at = NULL WHERE id = ? AND lease_token = ?`,
    ).bind(new Date().toISOString(), dueSpaceCount, startedCount, advancedCount, completedCount, pausedCount,
      failedCount, recoveredJobCount, tickError, tickId, leaseToken).run().catch(() => undefined);
  }
  return { acquired: true, trigger, dueSpaceCount, startedCount, advancedCount, completedCount, pausedCount, failedCount, recoveredJobCount, routeRetry, routeIntelligence, routeEvolution, gapDiscovery, gapRecovery, routeSentinel, operationalSentinel, tickError };
}

// Image security config. SVG sources with .svg extension auto-skip the
// optimization endpoint on the client side (served directly, no proxy).
// To route SVGs through the optimizer (with security headers), set
// dangerouslyAllowSVG: true in next.config.js and uncomment below:
// const imageConfig: ImageConfig = { dangerouslyAllowSVG: true };

const worker = {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const entryStart = startEntryRead(request,url);
    if (request.method==="GET" && url.pathname==="/" && !url.search && !request.headers.has("rsc")) {
      entryDocument().startInHead = true;
    }

    if (url.pathname === "/api/internal/scheduler" && request.method === "POST") {
      if (!env.MONITOR_SCHEDULER_SECRET && !env.MONITOR_INDEPENDENT_SCHEDULER_SECRET) return Response.json({ error: "scheduler_not_configured" }, { status: 503 });
      if (!monitorSchedulerSecretMatches(request.headers.get("Authorization"), env.MONITOR_SCHEDULER_SECRET)
        && !monitorSchedulerSecretMatches(request.headers.get("Authorization"), env.MONITOR_INDEPENDENT_SCHEDULER_SECRET)) {
        return Response.json({ error: "unauthorized" }, { status: 401 });
      }
      const result = await runScheduledMonitorSweep(env, ctx, "external_watchdog");
      return Response.json(result);
    }

    if (url.pathname === "/api/internal/reliability" && request.method === "POST") {
      if (!env.MONITOR_SCHEDULER_SECRET) return Response.json({ error: "scheduler_not_configured" }, { status: 503 });
      if (!monitorSchedulerSecretMatches(request.headers.get("Authorization"), env.MONITOR_SCHEDULER_SECRET)) {
        return Response.json({ error: "unauthorized" }, { status: 401 });
      }
      try {
        return Response.json(await readMonitorReliabilityHealth(env.DB), {
          headers: { "Cache-Control": "no-store" },
        });
      } catch (error) {
        console.error("Pi monitor reliability health query failed", error);
        return Response.json({
          healthy: false,
          status: "critical",
          blockingReasons: ["reliability_health_query_failed"],
        }, { status: 503, headers: { "Cache-Control": "no-store" } });
      }
    }

    const workspaceId = anonymousWorkspaceId(request);
    // Authenticate external API traffic before it can wake a scheduler or read private state.
    // Trusted in-process jobs dispatch directly to handler.fetch.
    let apiPath:string;
    try{apiPath=decodeURIComponent(url.pathname).replace(/\/+$/, "")}catch{return new Response("Invalid path",{status:400})}
    if (env.DB && workspaceId && apiPath.startsWith("/api/") && !["/api/workspace-session", "/api/share-figure", "/api/email-subscription/unsubscribe"].includes(apiPath)) {
      try {
        const guestList = request.method === "GET" && url.pathname === "/api/spaces" && !url.search &&
          !platformUser(request) && !accountCookie(request);
        const locked = guestList ? await checkGuestSpaces(env.DB,workspaceId) : undefined;
        if (locked ?? await workspaceLocked(request, env.DB, workspaceId)) return Response.json({error:"Sign in with the connected account",code:"workspace_locked"},{status:401,headers:{"Cache-Control":"private, no-store"}});
      } catch {
        return Response.json({error:"Workspace access unavailable"},{status:503,headers:{"Cache-Control":"private, no-store"}});
      }
    }
    if(apiPath.startsWith("/api/")){
      const headers=new Headers(request.headers);
      // Only the server supplies this decision. Private account bindings were checked above.
      const connected=Boolean(workspaceId && platformUser(request)?.id && accountCookie(request)===platformUser(request)?.id);
      headers.set("X-Pi-Hosted-Model",connected?"available":"connect");
      request=new Request(request,{headers});
    }
    if (env.DB && anonymousWorkspaceId(request) && shouldWakeMonitorScheduler(request.method, url.pathname)) {
      ctx.waitUntil((async () => {
        if (await visitBackstopIsDue(env)) await runScheduledMonitorSweep(env, ctx, "visit_backstop");
      })());
    }

    if (url.pathname === "/_vinext/image") {
      const allowedWidths = [...DEFAULT_DEVICE_SIZES, ...DEFAULT_IMAGE_SIZES];
      const images=env.IMAGES;
      return handleImageOptimization(request, {
        fetchAsset: (path) => env.ASSETS.fetch(new Request(new URL(path, request.url))),
        transformImage: images ? async (body, { width, format, quality }) => {
          const result = await images.input(body).transform(width > 0 ? { width } : {})
            .output({ format: format as ImageOutputOptions["format"], quality });
          return result.response();
        } : undefined,
      }, allowedWidths);
    }

    if(url.pathname==="/api/monitor"&&request.method==="POST"){
      const response=await handler.fetch(request,env,ctx);
      const completed=response.headers.get("X-Pi-Completed-Review"), ready=response.headers.get("X-Pi-Ready-To-Publish");
      if(completed||ready){
        const headers=new Headers(request.headers);
        headers.delete("content-length");
        const deadline=Date.now()+18_000;
        const [spaceId,jobId]=JSON.parse((completed||ready)!) as [string,string];
        ctx.waitUntil((async()=>{
          if(!completed){
            const publication=await handler.fetch(new Request("https://pi-research.internal/api/monitor?pipeline=1",{
              method:"POST",headers,body:JSON.stringify({spaceId,jobId,action:"enhance"}),
            }),env,ctx);
            await publication.body?.cancel();
            if(!publication.ok||!publication.headers.has("X-Pi-Completed-Review"))return;
          }
          ctx.waitUntil(warmLibraryThumbnails(env,ctx,spaceId,headers).catch(()=>console.error("Library thumbnail prefetch deferred")));
          await continueReadyReview(env,ctx,JSON.stringify([spaceId,jobId]),headers,deadline);
        })().catch(()=>console.error("Review continuation deferred to the scheduler")));
        const publicHeaders=new Headers(response.headers);
        publicHeaders.delete("X-Pi-Completed-Review");
        publicHeaders.delete("X-Pi-Ready-To-Publish");
        return new Response(response.body,{status:response.status,headers:publicHeaders});
      }
      return response;
    }
    const response=await handler.fetch(request, env, ctx);
    return withEntryTime(retryMissingEntry(request,response),entryStart,request);
  },
  async scheduled(controller: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(runScheduledMonitorSweep(env, ctx, "cloudflare_cron"));
    if (env.DB && new Date(controller.scheduledTime).getUTCMinutes() === 0) {
      ctx.waitUntil(env.DB.prepare(`DELETE FROM paper_figure_resolutions WHERE lookup_key IN
        (SELECT lookup_key FROM paper_figure_resolutions WHERE expires_at<=? ORDER BY expires_at LIMIT 200)`)
        .bind(controller.scheduledTime).run().catch(()=>console.error("Figure cache cleanup deferred")));
    }
  },
};

export default {
  fetch(request: Request, env: Env, ctx: ExecutionContext) {
    return runInWorkerScope(() => worker.fetch(request, env, ctx));
  },
  scheduled(controller: ScheduledController, env: Env, ctx: ExecutionContext) {
    return runInWorkerScope(() => worker.scheduled(controller, env, ctx));
  },
};

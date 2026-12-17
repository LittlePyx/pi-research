import { cleanText } from "./candidate-normalization";
import { isPublishedRecommendation, type PaperReview } from "./types";

export async function upsertResearchNotification(database: D1Database, input: {
  spaceId: string;
  dedupeKey: string;
  kind: string;
  priority?: "normal" | "high";
  titleZh: string;
  titleEn: string;
  bodyZh: string;
  bodyEn: string;
  actionView: "today" | "library" | "threads" | "memory";
  entityId?: string | null;
}) {
  await database.prepare(
    `INSERT INTO research_notifications
     (id, space_id, dedupe_key, kind, priority, title_zh, title_en, body_zh, body_en, action_view, entity_id, expires_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now', '+45 days'))
     ON CONFLICT(space_id, dedupe_key) DO UPDATE SET priority = excluded.priority,
      title_zh = excluded.title_zh, title_en = excluded.title_en, body_zh = excluded.body_zh,
      body_en = excluded.body_en, action_view = excluded.action_view, entity_id = excluded.entity_id,
      expires_at = excluded.expires_at, updated_at = CURRENT_TIMESTAMP`,
  ).bind(
    crypto.randomUUID(), input.spaceId, input.dedupeKey, input.kind, input.priority || "normal",
    cleanText(input.titleZh).slice(0, 240), cleanText(input.titleEn).slice(0, 320),
    cleanText(input.bodyZh).slice(0, 700), cleanText(input.bodyEn).slice(0, 900),
    input.actionView, input.entityId || null,
  ).run();
}

export async function createScanNotifications(
  database: D1Database,
  spaceId: string,
  briefDate: string,
  reviews: PaperReview[],
  metrics: { scanned: number; newCandidates: number; duplicates: number; reviewed: number; screened?: number; deepReviewed?: number; deepDeferred?: number; recommended: number; rejected: number },
  resumed: boolean,
) {
  const brief = await database.prepare(
    "SELECT headline_zh, headline_en, overview_zh, overview_en FROM monitor_daily_briefs WHERE space_id = ? AND brief_date = ? LIMIT 1",
  ).bind(spaceId, briefDate).first<{ headline_zh: string; headline_en: string; overview_zh: string; overview_en: string }>();
  await upsertResearchNotification(database, {
    spaceId, dedupeKey: `daily:${briefDate}`, kind: "daily_brief", priority: metrics.recommended ? "high" : "normal",
    titleZh: brief?.headline_zh || `今日扫描完成：${metrics.recommended} 篇入选`,
    titleEn: brief?.headline_en || `Today's scan is complete: ${metrics.recommended} selected`,
    bodyZh: brief?.overview_zh || `快速筛选 ${metrics.screened || metrics.reviewed} 篇，深度解读 ${metrics.deepReviewed || metrics.reviewed} 篇，避免 ${metrics.duplicates} 次重复分析。`,
    bodyEn: brief?.overview_en || `${metrics.screened || metrics.reviewed} fast-screened, ${metrics.deepReviewed || metrics.reviewed} deeply reviewed, and ${metrics.duplicates} duplicate analyses avoided.`,
    actionView: "today",
  });
  const mustRead = reviews.filter((review) => isPublishedRecommendation(review) && review.recommendationTier === "must_read");
  if (mustRead.length) {
    await upsertResearchNotification(database, {
      spaceId, dedupeKey: `must-read:${briefDate}`, kind: "must_read", priority: "high",
      titleZh: `${mustRead.length} 篇论文被列为今日必读`, titleEn: `${mustRead.length} papers are must-reads today`,
      bodyZh: "这些论文与当前研究问题直接相关，Pi 已给出具体阅读重点和建议顺序。",
      bodyEn: "These papers directly match the current research questions, with concrete reading priorities and order.",
      actionView: "today",
    });
  }
  const confirmedTrackRows = await database.prepare(
    `SELECT DISTINCT ep.track_id FROM research_map_evidence_proposals ep
     JOIN monitor_daily_briefs b ON b.space_id = ep.space_id AND b.scan_job_id = ep.scan_job_id
     WHERE ep.space_id = ? AND b.brief_date = ? AND ep.status = 'confirmed'`,
  ).bind(spaceId, briefDate).all<{ track_id: string }>();
  const changedTracks = new Set(confirmedTrackRows.results.map((row) => row.track_id));
  if (changedTracks.size) {
    await upsertResearchNotification(database, {
      spaceId, dedupeKey: `route-change:${briefDate}`, kind: "route_change", priority: "high",
      titleZh: `${changedTracks.size} 条研究路线获得了新证据`, titleEn: `${changedTracks.size} research routes gained new evidence`,
      bodyZh: "新入选论文已经补充到研究地图，可查看它们改变了哪些方向、节点和后续问题。",
      bodyEn: "Newly selected papers have been added to the research map. See which directions, milestones, and next questions changed.",
      actionView: "threads",
    });
  }
  if (resumed) {
    await upsertResearchNotification(database, {
      spaceId, dedupeKey: `recovered:${briefDate}`, kind: "scan_recovered",
      titleZh: "中断的扫描已经自动续跑完成", titleEn: "The interrupted scan resumed successfully",
      bodyZh: "已复用保存的探索游标和待评审池，没有重新分析已经处理过的论文。",
      bodyEn: "Saved exploration cursors and the pending review pool were reused without re-analyzing processed papers.",
      actionView: "today",
    });
  }
}

export async function saveWeeklyReview(database: D1Database, input: {
  spaceId: string;
  weekKey: string;
  status: "ready" | "degraded";
  titleZh: string;
  titleEn: string;
  overviewZh: string;
  overviewEn: string;
  gainsZh: string[];
  gainsEn: string[];
  gapsZh: string[];
  gapsEn: string[];
  nextStepsZh: string[];
  nextStepsEn: string[];
  sourceDays: number;
  model: string;
  error?: string | null;
}) {
  await database.prepare(
    `INSERT INTO monitor_weekly_reviews
     (id, space_id, week_key, status, title_zh, title_en, overview_zh, overview_en, gains_zh, gains_en,
      gaps_zh, gaps_en, next_steps_zh, next_steps_en, source_days, model, error)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(space_id, week_key) DO UPDATE SET status = excluded.status, title_zh = excluded.title_zh,
      title_en = excluded.title_en, overview_zh = excluded.overview_zh, overview_en = excluded.overview_en,
      gains_zh = excluded.gains_zh, gains_en = excluded.gains_en, gaps_zh = excluded.gaps_zh,
      gaps_en = excluded.gaps_en, next_steps_zh = excluded.next_steps_zh, next_steps_en = excluded.next_steps_en,
      source_days = excluded.source_days, model = excluded.model, error = excluded.error, updated_at = CURRENT_TIMESTAMP`,
  ).bind(
    crypto.randomUUID(), input.spaceId, input.weekKey, input.status, input.titleZh, input.titleEn,
    input.overviewZh, input.overviewEn, JSON.stringify(input.gainsZh), JSON.stringify(input.gainsEn),
    JSON.stringify(input.gapsZh), JSON.stringify(input.gapsEn), JSON.stringify(input.nextStepsZh),
    JSON.stringify(input.nextStepsEn), input.sourceDays, input.model, input.error || null,
  ).run();
}

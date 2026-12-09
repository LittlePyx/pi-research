import { sql } from "drizzle-orm";
import { check, foreignKey, index, integer, primaryKey, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const researchSpaces = sqliteTable(
  "research_spaces",
  {
    id: text("id").primaryKey(),
    ownerUserId: text("owner_user_id").notNull(),
    name: text("name").notNull(),
    memberName: text("member_name").notNull(),
    description: text("description").notNull().default(""),
    accent: text("accent").notNull().default("blue"),
    preferredLocale: text("preferred_locale").notNull().default("zh"),
    createdAt: text("created_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
    updatedAt: text("updated_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
  },
  (table) => [
    index("idx_research_spaces_owner").on(table.ownerUserId),
    uniqueIndex("idx_research_spaces_owner_name").on(table.ownerUserId, table.name),
  ],
);

export const workspaceAccounts = sqliteTable('workspace_accounts', {
  accountId: text('account_id').primaryKey().notNull(),
  ownerUserId: text('owner_user_id').notNull(),
  createdAt: text('created_at').notNull().default(sql.raw('CURRENT_TIMESTAMP')),
}, table => [uniqueIndex('idx_workspace_accounts_owner').on(table.ownerUserId)]);

export const researchSpaceDeletions=sqliteTable('research_space_deletions',{
 spaceId:text('space_id').primaryKey().notNull().references(()=>researchSpaces.id,{onDelete:'cascade'}),
 deletedAt:text('deleted_at').notNull().default(sql.raw('CURRENT_TIMESTAMP')),
});

export const researchThreads = sqliteTable(
  "research_threads",
  {
    id: text("id").primaryKey(),
    spaceId: text("space_id").notNull().references(() => researchSpaces.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    researchQuestion: text("research_question").notNull().default(""),
    status: text("status").notNull().default("active"),
    priority: text("priority").notNull().default("medium"),
    createdAt: text("created_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
    updatedAt: text("updated_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
  },
  (table) => [index("idx_research_threads_space").on(table.spaceId)],
);

export const paperFeedback = sqliteTable(
  "paper_feedback",
  {
    id: text("id").primaryKey(),
    spaceId: text("space_id").notNull().references(() => researchSpaces.id, { onDelete: "cascade" }),
    paperId: text("paper_id").notNull(),
    feedback: text("feedback"),
    reasonCode: text("reason_code"),
    note: text("note").notNull().default(""),
    saved: integer("saved", { mode: "boolean" }).notNull().default(false),
    createdAt: text("created_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
    updatedAt: text("updated_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
  },
  (table) => [
    uniqueIndex("idx_paper_feedback_space_paper").on(table.spaceId, table.paperId),
  ],
);

export const researchConversations = sqliteTable(
  "research_conversations",
  {
    id: text("id").primaryKey(),
    spaceId: text("space_id").notNull().references(() => researchSpaces.id, { onDelete: "cascade" }),
    question: text("question").notNull(),
    answer: text("answer").notNull(),
    locale: text("locale").notNull().default("zh"),
    model: text("model"),
    createdAt: text("created_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
  },
  (table) => [index("idx_research_conversations_space").on(table.spaceId, table.createdAt)],
);

export const aiUsageDaily = sqliteTable(
  "ai_usage_daily",
  {
    id: text("id").primaryKey(),
    scope: text("scope").notNull(),
    usageDate: text("usage_date").notNull(),
    requestCount: integer("request_count").notNull().default(0),
    inputTokens: integer("input_tokens").notNull().default(0),
    outputTokens: integer("output_tokens").notNull().default(0),
    updatedAt: text("updated_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
  },
  (table) => [
    uniqueIndex("idx_ai_usage_daily_scope_date").on(table.scope, table.usageDate),
    index("idx_ai_usage_daily_date").on(table.usageDate),
  ],
);

export const semanticScholarThrottles = sqliteTable(
  "semantic_scholar_throttles",
  {
    id: text("id").primaryKey(),
    scopeKey: text("scope_key").notNull(),
    failureCount: integer("failure_count").notNull().default(0),
    nextAllowedAt: text("next_allowed_at"),
    lastStatus: integer("last_status").notNull().default(0),
    updatedAt: text("updated_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
  },
  (table) => [
    uniqueIndex("idx_semantic_scholar_throttles_scope").on(table.scopeKey),
    index("idx_semantic_scholar_throttles_next").on(table.nextAllowedAt),
  ],
);

export const externalSourceThrottles = sqliteTable(
  "external_source_throttles",
  {
    sourceKey: text("source_key").primaryKey(),
    failureCount: integer("failure_count").notNull().default(0),
    nextAllowedAt: text("next_allowed_at"),
    lastStatus: integer("last_status").notNull().default(0),
    leaseToken: text("lease_token"),
    leaseExpiresAt: text("lease_expires_at"),
    updatedAt: text("updated_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
  },
);

export const monitorRuns = sqliteTable(
  "monitor_runs",
  {
    id: text("id").primaryKey(),
    spaceId: text("space_id").notNull().references(() => researchSpaces.id, { onDelete: "cascade" }),
    status: text("status").notNull().default("idle"),
    lastRunAt: text("last_run_at"),
    nextRunAt: text("next_run_at"),
    newCount: integer("new_count").notNull().default(0),
    scannedCount: integer("scanned_count").notNull().default(0),
    discoveryRound: integer("discovery_round").notNull().default(0),
    lockToken: text("lock_token"),
    lockExpiresAt: text("lock_expires_at"),
    activeJobId: text("active_job_id"),
    leaseGeneration: integer("lease_generation").notNull().default(0),
    lastTrigger: text("last_trigger").notNull().default("visit"),
    lastUserActivityAt: text("last_user_activity_at"),
    scheduledRunsSinceActivity: integer("scheduled_runs_since_activity").notNull().default(0),
    autoSearchEnabled: integer("auto_search_enabled"),
    automationPausedAt: text("automation_paused_at"),
    automationPauseReason: text("automation_pause_reason").notNull().default(""),
    error: text("error"),
    updatedAt: text("updated_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
  },
  (table) => [
    uniqueIndex("idx_monitor_runs_space").on(table.spaceId),
    index("idx_monitor_runs_automation_due").on(table.automationPausedAt, table.status, table.nextRunAt),
  ],
);

export const monitorSchedulerTicks = sqliteTable(
  "monitor_scheduler_ticks",
  {
    id: text("id").primaryKey(),
    startedAt: text("started_at").notNull(),
    completedAt: text("completed_at"),
    dueSpaceCount: integer("due_space_count").notNull().default(0),
    startedCount: integer("started_count").notNull().default(0),
    advancedCount: integer("advanced_count").notNull().default(0),
    completedCount: integer("completed_count").notNull().default(0),
    pausedCount: integer("paused_count").notNull().default(0),
    failedCount: integer("failed_count").notNull().default(0),
    triggerSource: text("trigger_source").notNull().default("cloudflare_cron"),
    leaseToken: text("lease_token"),
    leaseExpiresAt: text("lease_expires_at"),
    recoveredJobCount: integer("recovered_job_count").notNull().default(0),
    previousTickAt: text("previous_tick_at"),
    gapMinutes: integer("gap_minutes").notNull().default(0),
    healthStatus: text("health_status").notNull().default("healthy"),
    error: text("error").notNull().default(""),
    createdAt: text("created_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
  },
  (table) => [index("idx_monitor_scheduler_ticks_created").on(table.createdAt)],
);

export const monitorDiscoveryPages = sqliteTable(
  "monitor_discovery_pages",
  {
    id: text("id").primaryKey(),
    spaceId: text("space_id").notNull().references(() => researchSpaces.id, { onDelete: "cascade" }),
    horizon: text("horizon").notNull(),
    queryKey: text("query_key").notNull(),
    nextOffset: integer("next_offset").notNull().default(0),
    updatedAt: text("updated_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
  },
  (table) => [
    uniqueIndex("idx_monitor_discovery_space_horizon_query").on(table.spaceId, table.horizon, table.queryKey),
  ],
);

export const monitorScanJobs = sqliteTable(
  "monitor_scan_jobs",
  {
    id: text("id").primaryKey(),
    spaceId: text("space_id").notNull().references(() => researchSpaces.id, { onDelete: "cascade" }),
    status: text("status").notNull().default("queued"),
    currentHorizon: text("current_horizon").notNull().default(""),
    currentSource: text("current_source").notNull().default(""),
    progress: integer("progress").notNull().default(0),
    discoveredCount: integer("discovered_count").notNull().default(0),
    newCandidateCount: integer("new_candidate_count").notNull().default(0),
    duplicateCount: integer("duplicate_count").notNull().default(0),
    reviewedCount: integer("reviewed_count").notNull().default(0),
    recommendedCount: integer("recommended_count").notNull().default(0),
    rejectedCount: integer("rejected_count").notNull().default(0),
    attempt: integer("attempt").notNull().default(1),
    triggerSource: text("trigger_source").notNull().default("manual"),
    resumeOfJobId: text("resume_of_job_id"),
    checkpoint: text("checkpoint").notNull().default("queued"),
    workQueueJson: text("work_queue_json").notNull().default("{}"),
    firstRecommendationAt: text("first_recommendation_at"),
    advanceLockToken: text("advance_lock_token"),
    advanceLockExpiresAt: text("advance_lock_expires_at"),
    requestKey: text("request_key"),
    failureKind: text("failure_kind").notNull().default(""),
    failureSource: text("failure_source").notNull().default(""),
    retryCount: integer("retry_count").notNull().default(0),
    nextRetryAt: text("next_retry_at"),
    lastSuccessStage: text("last_success_stage").notNull().default(""),
    lastSuccessSource: text("last_success_source").notNull().default(""),
    error: text("error"),
    startedAt: text("started_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
    completedAt: text("completed_at"),
    updatedAt: text("updated_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
  },
  (table) => [
    index("idx_monitor_scan_jobs_space_updated").on(table.spaceId, table.updatedAt),
    uniqueIndex("idx_monitor_scan_jobs_request_key").on(table.spaceId, table.requestKey)
      .where(sql`${table.requestKey} IS NOT NULL`),
    index("idx_monitor_scan_jobs_retry_due").on(table.status, table.nextRetryAt, table.spaceId),
  ],
);

export const monitorReliabilityEvents = sqliteTable(
  "monitor_reliability_events",
  {
    id: text("id").primaryKey(),
    spaceId: text("space_id").notNull().references(() => researchSpaces.id, { onDelete: "cascade" }),
    scanJobId: text("scan_job_id").references(() => monitorScanJobs.id, { onDelete: "set null" }),
    kind: text("kind").notNull(),
    stage: text("stage").notNull().default(""),
    source: text("source").notNull().default(""),
    outcome: text("outcome").notNull().default("info"),
    durationMs: integer("duration_ms").notNull().default(0),
    errorCode: text("error_code").notNull().default(""),
    message: text("message").notNull().default(""),
    metadataJson: text("metadata_json").notNull().default("{}"),
    createdAt: text("created_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
  },
  (table) => [
    index("idx_monitor_reliability_space_created").on(table.spaceId, table.createdAt),
    index("idx_monitor_reliability_job_created").on(table.scanJobId, table.createdAt),
    index("idx_monitor_reliability_space_source_created").on(table.spaceId, table.source, table.createdAt),
    index("idx_monitor_reliability_kind_outcome_created").on(table.kind, table.outcome, table.createdAt),
  ],
);

export const monitorDailyBriefs = sqliteTable(
  "monitor_daily_briefs",
  {
    id: text("id").primaryKey(),
    spaceId: text("space_id").notNull().references(() => researchSpaces.id, { onDelete: "cascade" }),
    briefDate: text("brief_date").notNull(),
    scanJobId: text("scan_job_id"),
    status: text("status").notNull().default("pending"),
    headlineZh: text("headline_zh").notNull().default(""),
    headlineEn: text("headline_en").notNull().default(""),
    overviewZh: text("overview_zh").notNull().default(""),
    overviewEn: text("overview_en").notNull().default(""),
    signalsZh: text("signals_zh").notNull().default("[]"),
    signalsEn: text("signals_en").notNull().default("[]"),
    readingPlanZh: text("reading_plan_zh").notNull().default("[]"),
    readingPlanEn: text("reading_plan_en").notNull().default("[]"),
    watchlistZh: text("watchlist_zh").notNull().default("[]"),
    watchlistEn: text("watchlist_en").notNull().default("[]"),
    paperIds: text("paper_ids").notNull().default("[]"),
    metricsJson: text("metrics_json").notNull().default("{}"),
    model: text("model").notNull().default(""),
    error: text("error"),
    createdAt: text("created_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
    updatedAt: text("updated_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
  },
  (table) => [
    uniqueIndex("idx_monitor_daily_briefs_space_date").on(table.spaceId, table.briefDate),
    index("idx_monitor_daily_briefs_space_updated").on(table.spaceId, table.updatedAt),
  ],
);

export const monitorTaskBriefs = sqliteTable('monitor_task_briefs', {
 id:text('id').primaryKey(),
 spaceId:text('space_id').notNull().references(()=>researchSpaces.id,{onDelete:'cascade'}),
 scanJobId:text('scan_job_id').notNull().references(()=>monitorScanJobs.id,{onDelete:'cascade'}),
 payloadJson:text('payload_json').notNull(),
 createdAt:text('created_at').notNull().default(sql.raw('CURRENT_TIMESTAMP')),
},table=>[index('idx_monitor_task_briefs_space_job').on(table.spaceId,table.scanJobId,table.createdAt)]);

export const monitorWeeklyReviews = sqliteTable(
  "monitor_weekly_reviews",
  {
    id: text("id").primaryKey(),
    spaceId: text("space_id").notNull().references(() => researchSpaces.id, { onDelete: "cascade" }),
    weekKey: text("week_key").notNull(),
    status: text("status").notNull().default("pending"),
    titleZh: text("title_zh").notNull().default(""),
    titleEn: text("title_en").notNull().default(""),
    overviewZh: text("overview_zh").notNull().default(""),
    overviewEn: text("overview_en").notNull().default(""),
    gainsZh: text("gains_zh").notNull().default("[]"),
    gainsEn: text("gains_en").notNull().default("[]"),
    gapsZh: text("gaps_zh").notNull().default("[]"),
    gapsEn: text("gaps_en").notNull().default("[]"),
    nextStepsZh: text("next_steps_zh").notNull().default("[]"),
    nextStepsEn: text("next_steps_en").notNull().default("[]"),
    sourceDays: integer("source_days").notNull().default(0),
    model: text("model").notNull().default(""),
    error: text("error"),
    createdAt: text("created_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
    updatedAt: text("updated_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
  },
  (table) => [
    uniqueIndex("idx_monitor_weekly_reviews_space_week").on(table.spaceId, table.weekKey),
    index("idx_monitor_weekly_reviews_space_updated").on(table.spaceId, table.updatedAt),
  ],
);

export const researchNotifications = sqliteTable(
  "research_notifications",
  {
    id: text("id").primaryKey(),
    spaceId: text("space_id").notNull().references(() => researchSpaces.id, { onDelete: "cascade" }),
    dedupeKey: text("dedupe_key").notNull(),
    kind: text("kind").notNull(),
    priority: text("priority").notNull().default("normal"),
    titleZh: text("title_zh").notNull(),
    titleEn: text("title_en").notNull(),
    bodyZh: text("body_zh").notNull().default(""),
    bodyEn: text("body_en").notNull().default(""),
    actionView: text("action_view").notNull().default("today"),
    entityId: text("entity_id"),
    readAt: text("read_at"),
    expiresAt: text("expires_at"),
    createdAt: text("created_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
    updatedAt: text("updated_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
  },
  (table) => [
    uniqueIndex("idx_research_notifications_space_dedupe").on(table.spaceId, table.dedupeKey),
    index("idx_research_notifications_space_read_created").on(table.spaceId, table.readAt, table.createdAt),
  ],
);

export const monitorDiscoveryCoverage = sqliteTable(
  "monitor_discovery_coverage",
  {
    id: text("id").primaryKey(),
    spaceId: text("space_id").notNull().references(() => researchSpaces.id, { onDelete: "cascade" }),
    horizon: text("horizon").notNull(),
    sourceKey: text("source_key").notNull(),
    channel: text("channel").notNull(),
    queryKey: text("query_key").notNull(),
    queryText: text("query_text").notNull().default(""),
    routeId: text("route_id"),
    explorationRole: text("exploration_role").notNull().default("core"),
    adaptiveScore: integer("adaptive_score").notNull().default(55),
    nextCursor: integer("next_cursor").notNull().default(0),
    attemptCount: integer("attempt_count").notNull().default(0),
    candidateCount: integer("candidate_count").notNull().default(0),
    totalCandidateCount: integer("total_candidate_count").notNull().default(0),
    newCandidateCount: integer("new_candidate_count").notNull().default(0),
    zeroYieldStreak: integer("zero_yield_streak").notNull().default(0),
    branchStatus: text("branch_status").notNull().default("exploring"),
    cooldownUntil: text("cooldown_until"),
    firstScannedAt: text("first_scanned_at"),
    lastScannedAt: text("last_scanned_at"),
    lastError: text("last_error"),
    updatedAt: text("updated_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
  },
  (table) => [
    uniqueIndex("idx_monitor_coverage_scope").on(table.spaceId, table.horizon, table.sourceKey, table.queryKey),
    index("idx_monitor_coverage_space_scanned").on(table.spaceId, table.lastScannedAt),
    index("idx_monitor_coverage_space_route").on(table.spaceId, table.routeId, table.lastScannedAt),
  ],
);

export const monitoredPapers = sqliteTable(
  "monitored_papers",
  {
    id: text("id").primaryKey(),
    spaceId: text("space_id").notNull().references(() => researchSpaces.id, { onDelete: "cascade" }),
    canonicalId: text("canonical_id").notNull(),
    doi: text("doi"),
    title: text("title").notNull(),
    authors: text("authors").notNull().default(""),
    venue: text("venue").notNull().default(""),
    url: text("url").notNull().default(""),
    publishedAt: text("published_at"),
    source: text("source").notNull().default("crossref"),
    horizon: text("horizon").notNull(),
    citationCount: integer("citation_count").notNull().default(0),
    relevanceScore: integer("relevance_score").notNull().default(0),
    discoveredAt: text("discovered_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
    lastSeenAt: text("last_seen_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
  },
  (table) => [
    uniqueIndex("idx_monitored_papers_space_canonical").on(table.spaceId, table.canonicalId),
    index("idx_monitored_papers_space_discovered").on(table.spaceId, table.discoveredAt),
  ],
);

export const paperPublicationVersions = sqliteTable("paper_publication_versions", {
  paperId: text("paper_id").primaryKey().references(() => monitoredPapers.id, { onDelete: "cascade" }),
  spaceId: text("space_id").notNull().references(() => researchSpaces.id, { onDelete: "cascade" }),
  journalDoi: text("journal_doi"), journalVenue: text("journal_venue"), journalUrl: text("journal_url"),
  journalPublishedOnline: text("journal_published_online"), journalPublishedAt: text("journal_published_at"),
  preprintUrl: text("preprint_url"), preprintPublishedAt: text("preprint_published_at"),
}, table => [
  index("idx_publication_versions_doi").on(table.spaceId, table.journalDoi),
  index("idx_publication_versions_preprint").on(table.spaceId, table.preprintUrl),
]);

export const paperRegistryDois = sqliteTable("paper_registry_dois", {
  spaceId:text("space_id").notNull().references(() => researchSpaces.id,{onDelete:"cascade"}),
  paperId:text("paper_id").notNull().references(() => monitoredPapers.id,{onDelete:"cascade"}),
  doi:text("doi").notNull(), kind:text("kind").notNull(), title:text("title").notNull(),
  authors:text("authors").notNull(), identicalTo:text("identical_to"),
}, table => [primaryKey({columns:[table.spaceId,table.doi]}),index("idx_registry_doi_target").on(table.spaceId,table.identicalTo)]);

export const paperRegistryLocations = sqliteTable("paper_registry_locations", {
  spaceId:text("space_id").notNull(),doi:text("doi").notNull(),titleKey:text("title_key").notNull(),
  member:text("member").notNull(),url:text("url").notNull(),digest:text("digest"),byline:text("byline"),checkedAt:integer("checked_at"),
}, table => [primaryKey({columns:[table.spaceId,table.doi]}), index("idx_registry_title_key").on(table.spaceId,table.titleKey),
  foreignKey({columns:[table.spaceId,table.doi],foreignColumns:[paperRegistryDois.spaceId,paperRegistryDois.doi]}).onDelete("cascade")]);

export const paperDeliveryState = sqliteTable(
  "paper_delivery_state",
  {
    id: text("id").primaryKey(),
    spaceId: text("space_id").notNull().references(() => researchSpaces.id, { onDelete: "cascade" }),
    paperId: text("paper_id").notNull().references(() => monitoredPapers.id, { onDelete: "cascade" }),
    showCount: integer("show_count").notNull().default(0),
    firstShownAt: text("first_shown_at"),
    lastShownAt: text("last_shown_at"),
    openedAt: text("opened_at"),
    snoozedUntil: text("snoozed_until"),
    createdAt: text("created_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
    updatedAt: text("updated_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
  },
  (table) => [
    uniqueIndex("idx_paper_delivery_space_paper").on(table.spaceId, table.paperId),
    index("idx_paper_delivery_space_last_shown").on(table.spaceId, table.lastShownAt),
  ],
);

export const paperEngagementEvents = sqliteTable(
  "paper_engagement_events",
  {
    id: text("id").primaryKey(),
    spaceId: text("space_id").notNull().references(() => researchSpaces.id, { onDelete: "cascade" }),
    paperId: text("paper_id").notNull().references(() => monitoredPapers.id, { onDelete: "cascade" }),
    eventKey: text("event_key").notNull(),
    kind: text("kind").notNull(),
    weight: integer("weight").notNull().default(0),
    dwellMs: integer("dwell_ms").notNull().default(0),
    context: text("context").notNull().default("today"),
    routeId: text("route_id"),
    occurredAt: text("occurred_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
    createdAt: text("created_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
  },
  (table) => [
    uniqueIndex("idx_paper_engagement_space_event").on(table.spaceId, table.eventKey),
    index("idx_paper_engagement_space_paper_time").on(table.spaceId, table.paperId, table.occurredAt),
    index("idx_paper_engagement_space_route_time").on(table.spaceId, table.routeId, table.occurredAt),
  ],
);

export const paperReadingProgress = sqliteTable(
  "paper_reading_progress",
  {
    id: text("id").primaryKey(),
    spaceId: text("space_id").notNull().references(() => researchSpaces.id, { onDelete: "cascade" }),
    paperId: text("paper_id").notNull().references(() => monitoredPapers.id, { onDelete: "cascade" }),
    status: text("status").notNull().default("unread"),
    note: text("note").notNull().default(""),
    startedAt: text("started_at"),
    completedAt: text("completed_at"),
    updatedAt: text("updated_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
  },
  (table) => [
    uniqueIndex("idx_paper_reading_space_paper").on(table.spaceId, table.paperId),
    index("idx_paper_reading_space_status").on(table.spaceId, table.status, table.updatedAt),
  ],
);

export const paperReadingMemories = sqliteTable(
  "paper_reading_memories",
  {
    id: text("id").primaryKey(),
    spaceId: text("space_id").notNull().references(() => researchSpaces.id, { onDelete: "cascade" }),
    paperId: text("paper_id").notNull().references(() => monitoredPapers.id, { onDelete: "cascade" }),
    noteHash: text("note_hash").notNull(),
    analysisStatus: text("analysis_status").notNull().default("pending"),
    takeawayZh: text("takeaway_zh").notNull().default(""),
    takeawayEn: text("takeaway_en").notNull().default(""),
    methodsZh: text("methods_zh").notNull().default("[]"),
    methodsEn: text("methods_en").notNull().default("[]"),
    questionsZh: text("questions_zh").notNull().default("[]"),
    questionsEn: text("questions_en").notNull().default("[]"),
    connectionsZh: text("connections_zh").notNull().default("[]"),
    connectionsEn: text("connections_en").notNull().default("[]"),
    topicsZh: text("topics_zh").notNull().default("[]"),
    topicsEn: text("topics_en").notNull().default("[]"),
    trackId: text("track_id"),
    model: text("model").notNull().default(""),
    error: text("error"),
    analyzedAt: text("analyzed_at"),
    updatedAt: text("updated_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
  },
  (table) => [
    uniqueIndex("idx_reading_memories_space_paper").on(table.spaceId, table.paperId),
    index("idx_reading_memories_space_updated").on(table.spaceId, table.updatedAt),
  ],
);

export const monitorPreferences = sqliteTable(
  "monitor_preferences",
  {
    id: text("id").primaryKey(),
    spaceId: text("space_id").notNull().references(() => researchSpaces.id, { onDelete: "cascade" }),
    profileKey: text("profile_key").notNull(),
    priorityVenues: text("priority_venues").notNull().default("[]"),
    trackedAuthors: text("tracked_authors").notNull().default("[]"),
    explorationMode: text("exploration_mode").notNull().default("balanced"),
    userModified: integer("user_modified", { mode: "boolean" }).notNull().default(false),
    updatedAt: text("updated_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
  },
  (table) => [uniqueIndex("idx_monitor_preferences_space").on(table.spaceId)],
);

export const researchPreferenceSignals = sqliteTable(
  "research_preference_signals",
  {
    id: text("id").primaryKey(),
    spaceId: text("space_id").notNull().references(() => researchSpaces.id, { onDelete: "cascade" }),
    layer: text("layer").notNull(),
    kind: text("kind").notNull(),
    labelZh: text("label_zh").notNull(),
    labelEn: text("label_en").notNull(),
    evidence: text("evidence").notNull().default(""),
    confidence: integer("confidence").notNull().default(50),
    weight: integer("weight").notNull().default(50),
    sourceType: text("source_type").notNull(),
    sourceId: text("source_id").notNull(),
    active: integer("active", { mode: "boolean" }).notNull().default(true),
    observedAt: text("observed_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
    expiresAt: text("expires_at"),
    updatedAt: text("updated_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
  },
  (table) => [
    uniqueIndex("idx_preference_signals_source").on(table.spaceId, table.sourceType, table.sourceId, table.kind, table.labelEn),
    index("idx_preference_signals_space_layer").on(table.spaceId, table.layer, table.active),
  ],
);

export const monitorQueryPlans = sqliteTable(
  "monitor_query_plans",
  {
    id: text("id").primaryKey(),
    spaceId: text("space_id").notNull().references(() => researchSpaces.id, { onDelete: "cascade" }),
    planDate: text("plan_date").notNull(),
    explorationMode: text("exploration_mode").notNull(),
    queriesJson: text("queries_json").notNull().default("{}"),
    rationaleZh: text("rationale_zh").notNull().default(""),
    rationaleEn: text("rationale_en").notNull().default(""),
    model: text("model").notNull().default(""),
    error: text("error"),
    createdAt: text("created_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
  },
  (table) => [
    uniqueIndex("idx_monitor_query_plans_space_date").on(table.spaceId, table.planDate),
    index("idx_monitor_query_plans_space_created").on(table.spaceId, table.createdAt),
  ],
);

export const researchMapChanges = sqliteTable(
  "research_map_changes",
  {
    id: text("id").primaryKey(),
    spaceId: text("space_id").notNull().references(() => researchSpaces.id, { onDelete: "cascade" }),
    trackId: text("track_id").notNull().references(() => researchTracks.id, { onDelete: "cascade" }),
    paperId: text("paper_id").notNull().references(() => monitoredPapers.id, { onDelete: "cascade" }),
    kind: text("kind").notNull().default("new_evidence"),
    titleZh: text("title_zh").notNull(),
    titleEn: text("title_en").notNull(),
    summaryZh: text("summary_zh").notNull().default(""),
    summaryEn: text("summary_en").notNull().default(""),
    confidence: integer("confidence").notNull().default(0),
    createdAt: text("created_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
  },
  (table) => [
    uniqueIndex("idx_research_map_changes_paper_track_kind").on(table.paperId, table.trackId, table.kind),
    index("idx_research_map_changes_space_created").on(table.spaceId, table.createdAt),
  ],
);

export const paperInsights = sqliteTable(
  "paper_insights",
  {
    paperId: text("paper_id").primaryKey().references(() => monitoredPapers.id, { onDelete: "cascade" }),
    spaceId: text("space_id").notNull().references(() => researchSpaces.id, { onDelete: "cascade" }),
    abstractText: text("abstract_text").notNull().default(""),
    summaryZh: text("summary_zh").notNull().default(""),
    summaryEn: text("summary_en").notNull().default(""),
    whyReadZh: text("why_read_zh").notNull().default(""),
    whyReadEn: text("why_read_en").notNull().default(""),
    qualityScore: integer("quality_score").notNull().default(0),
    priorityVenue: integer("priority_venue", { mode: "boolean" }).notNull().default(false),
    analysisSource: text("analysis_source").notNull().default("metadata"),
    analysisModel: text("analysis_model").notNull().default(""),
    llmRecommended: integer("llm_recommended", { mode: "boolean" }).notNull().default(false),
    llmRelevanceScore: integer("llm_relevance_score").notNull().default(0),
    screeningReason: text("screening_reason").notNull().default(""),
    proposedRecommendationTier: text("proposed_recommendation_tier").notNull().default("browse"),
    recommendationTier: text("recommendation_tier").notNull().default("browse"),
    readMinutes: integer("read_minutes").notNull().default(12),
    readDepth: text("read_depth").notNull().default("focused"),
    problemZh: text("problem_zh").notNull().default(""),
    problemEn: text("problem_en").notNull().default(""),
    methodZh: text("method_zh").notNull().default(""),
    methodEn: text("method_en").notNull().default(""),
    contributionZh: text("contribution_zh").notNull().default(""),
    contributionEn: text("contribution_en").notNull().default(""),
    limitationsZh: text("limitations_zh").notNull().default(""),
    limitationsEn: text("limitations_en").notNull().default(""),
    readingFocusZh: text("reading_focus_zh").notNull().default(""),
    readingFocusEn: text("reading_focus_en").notNull().default(""),
    researchQuestionsZh: text("research_questions_zh").notNull().default("[]"),
    researchQuestionsEn: text("research_questions_en").notNull().default("[]"),
    researchProblemId: text("research_problem_id"),
    problemFitScore: integer("problem_fit_score").notNull().default(0),
    uncertaintyReductionScore: integer("uncertainty_reduction_score").notNull().default(0),
    actionabilityScore: integer("actionability_score").notNull().default(0),
    researchProblemImpactZh: text("research_problem_impact_zh").notNull().default(""),
    researchProblemImpactEn: text("research_problem_impact_en").notNull().default(""),
    researchDecisionZh: text("research_decision_zh").notNull().default(""),
    researchDecisionEn: text("research_decision_en").notNull().default(""),
    verificationStatus: text("verification_status").notNull().default("not_required"),
    verificationCoverageScore: integer("verification_coverage_score").notNull().default(0),
    verificationJson: text("verification_json").notNull().default("{}"),
    verificationModel: text("verification_model").notNull().default(""),
    everRecommended: integer("ever_recommended", { mode: "boolean" }).notNull().default(false),
    firstRecommendedAt: text("first_recommended_at"),
    lastRecommendedAt: text("last_recommended_at"),
    updatedAt: text("updated_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
  },
  (table) => [
    index("idx_paper_insights_space_quality").on(table.spaceId, table.qualityScore),
    index("idx_paper_insights_space_recommended_quality").on(table.spaceId, table.llmRecommended, table.qualityScore),
    index("idx_paper_insights_space_recommendation_history").on(table.spaceId, table.everRecommended, table.lastRecommendedAt),
  ],
);

export const paperEvidenceDocuments = sqliteTable(
  "paper_evidence_documents",
  {
    id: text("id").primaryKey(),
    spaceId: text("space_id").notNull().references(() => researchSpaces.id, { onDelete: "cascade" }),
    paperId: text("paper_id").notNull().references(() => monitoredPapers.id, { onDelete: "cascade" }),
    status: text("status").notNull().default("queued"),
    evidenceLevel: text("evidence_level").notNull().default("metadata"),
    sourceKind: text("source_kind").notNull().default("metadata"),
    sourceUrl: text("source_url").notNull().default(""),
    license: text("license").notNull().default(""),
    textHash: text("text_hash").notNull().default(""),
    extractedChars: integer("extracted_chars").notNull().default(0),
    sectionCount: integer("section_count").notNull().default(0),
    claimCount: integer("claim_count").notNull().default(0),
    groundedClaimCount: integer("grounded_claim_count").notNull().default(0),
    unsupportedClaimCount: integer("unsupported_claim_count").notNull().default(0),
    coverageScore: integer("coverage_score").notNull().default(0),
    model: text("model").notNull().default(""),
    error: text("error"),
    lockToken: text("lock_token"),
    lockExpiresAt: text("lock_expires_at"),
    fetchedAt: text("fetched_at"),
    analyzedAt: text("analyzed_at"),
    updatedAt: text("updated_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
  },
  (table) => [
    uniqueIndex("idx_paper_evidence_documents_space_paper").on(table.spaceId, table.paperId),
    index("idx_paper_evidence_documents_space_status").on(table.spaceId, table.status, table.updatedAt),
  ],
);

export const paperEvidenceClaims = sqliteTable(
  "paper_evidence_claims",
  {
    id: text("id").primaryKey(),
    documentId: text("document_id").notNull().references(() => paperEvidenceDocuments.id, { onDelete: "cascade" }),
    spaceId: text("space_id").notNull().references(() => researchSpaces.id, { onDelete: "cascade" }),
    paperId: text("paper_id").notNull().references(() => monitoredPapers.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    claimZh: text("claim_zh").notNull().default(""),
    claimEn: text("claim_en").notNull().default(""),
    evidenceQuote: text("evidence_quote").notNull().default(""),
    sectionLabel: text("section_label").notNull().default(""),
    locator: text("locator").notNull().default(""),
    sourceUrl: text("source_url").notNull().default(""),
    confidence: integer("confidence").notNull().default(0),
    grounded: integer("grounded", { mode: "boolean" }).notNull().default(false),
    position: integer("position").notNull().default(0),
    createdAt: text("created_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
  },
  (table) => [
    uniqueIndex("idx_paper_evidence_claims_document_position").on(table.documentId, table.position),
    index("idx_paper_evidence_claims_paper_kind").on(table.paperId, table.kind),
  ],
);

export const paperEvidenceAudits = sqliteTable(
  "paper_evidence_audits",
  {
    id: text("id").primaryKey(),
    documentId: text("document_id").notNull().references(() => paperEvidenceDocuments.id, { onDelete: "cascade" }),
    spaceId: text("space_id").notNull().references(() => researchSpaces.id, { onDelete: "cascade" }),
    paperId: text("paper_id").notNull().references(() => monitoredPapers.id, { onDelete: "cascade" }),
    evidenceLevel: text("evidence_level").notNull().default("metadata"),
    groundingRate: integer("grounding_rate").notNull().default(0),
    locatorCoverage: integer("locator_coverage").notNull().default(0),
    unsupportedClaims: integer("unsupported_claims").notNull().default(0),
    abstractConflictCount: integer("abstract_conflict_count").notNull().default(0),
    model: text("model").notNull().default(""),
    createdAt: text("created_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
  },
  (table) => [
    uniqueIndex("idx_paper_evidence_audits_document").on(table.documentId),
    index("idx_paper_evidence_audits_space_level").on(table.spaceId, table.evidenceLevel, table.createdAt),
  ],
);

export const researchSyntheses = sqliteTable(
  "research_syntheses",
  {
    id: text("id").primaryKey(),
    spaceId: text("space_id").notNull().references(() => researchSpaces.id, { onDelete: "cascade" }),
    trackId: text("track_id").notNull().references(() => researchTracks.id, { onDelete: "cascade" }),
    status: text("status").notNull().default("empty"),
    inputRevision: text("input_revision").notNull().default(""),
    questionZh: text("question_zh").notNull().default(""),
    questionEn: text("question_en").notNull().default(""),
    overviewZh: text("overview_zh").notNull().default(""),
    overviewEn: text("overview_en").notNull().default(""),
    changeSummaryZh: text("change_summary_zh").notNull().default(""),
    changeSummaryEn: text("change_summary_en").notNull().default(""),
    nextSearchQuery: text("next_search_query").notNull().default(""),
    confidence: integer("confidence").notNull().default(0),
    sourcePaperCount: integer("source_paper_count").notNull().default(0),
    fulltextPaperCount: integer("fulltext_paper_count").notNull().default(0),
    claimCount: integer("claim_count").notNull().default(0),
    model: text("model").notNull().default(""),
    error: text("error"),
    lockToken: text("lock_token"),
    lockExpiresAt: text("lock_expires_at"),
    analyzedAt: text("analyzed_at"),
    updatedAt: text("updated_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
  },
  (table) => [
    uniqueIndex("idx_research_syntheses_space_track").on(table.spaceId, table.trackId),
    index("idx_research_syntheses_space_updated").on(table.spaceId, table.updatedAt),
  ],
);

export const researchSynthesisStatements = sqliteTable(
  "research_synthesis_statements",
  {
    id: text("id").primaryKey(),
    synthesisId: text("synthesis_id").notNull().references(() => researchSyntheses.id, { onDelete: "cascade" }),
    spaceId: text("space_id").notNull().references(() => researchSpaces.id, { onDelete: "cascade" }),
    trackId: text("track_id").notNull().references(() => researchTracks.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    titleZh: text("title_zh").notNull(),
    titleEn: text("title_en").notNull(),
    textZh: text("text_zh").notNull(),
    textEn: text("text_en").notNull(),
    confidence: integer("confidence").notNull().default(0),
    sourceClaimIds: text("source_claim_ids").notNull().default("[]"),
    sourcePaperIds: text("source_paper_ids").notNull().default("[]"),
    position: integer("position").notNull().default(0),
    createdAt: text("created_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
  },
  (table) => [
    uniqueIndex("idx_research_synthesis_statements_position").on(table.synthesisId, table.position),
    index("idx_research_synthesis_statements_track_kind").on(table.trackId, table.kind),
  ],
);

export const researchSynthesisRevisions = sqliteTable(
  "research_synthesis_revisions",
  {
    id: text("id").primaryKey(),
    synthesisId: text("synthesis_id").notNull().references(() => researchSyntheses.id, { onDelete: "cascade" }),
    spaceId: text("space_id").notNull().references(() => researchSpaces.id, { onDelete: "cascade" }),
    trackId: text("track_id").notNull().references(() => researchTracks.id, { onDelete: "cascade" }),
    inputRevision: text("input_revision").notNull(),
    changeSummaryZh: text("change_summary_zh").notNull().default(""),
    changeSummaryEn: text("change_summary_en").notNull().default(""),
    snapshotJson: text("snapshot_json").notNull().default("{}"),
    sourcePaperCount: integer("source_paper_count").notNull().default(0),
    createdAt: text("created_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
  },
  (table) => [
    uniqueIndex("idx_research_synthesis_revisions_identity").on(table.synthesisId, table.inputRevision),
    index("idx_research_synthesis_revisions_track_created").on(table.trackId, table.createdAt),
  ],
);

export const researchSynthesisBootstrapSql = [
  "CREATE TABLE IF NOT EXISTS research_syntheses (id TEXT PRIMARY KEY NOT NULL, space_id TEXT NOT NULL REFERENCES research_spaces(id) ON DELETE CASCADE, track_id TEXT NOT NULL REFERENCES research_tracks(id) ON DELETE CASCADE, status TEXT NOT NULL DEFAULT 'empty', input_revision TEXT NOT NULL DEFAULT '', question_zh TEXT NOT NULL DEFAULT '', question_en TEXT NOT NULL DEFAULT '', overview_zh TEXT NOT NULL DEFAULT '', overview_en TEXT NOT NULL DEFAULT '', change_summary_zh TEXT NOT NULL DEFAULT '', change_summary_en TEXT NOT NULL DEFAULT '', next_search_query TEXT NOT NULL DEFAULT '', confidence INTEGER NOT NULL DEFAULT 0, source_paper_count INTEGER NOT NULL DEFAULT 0, fulltext_paper_count INTEGER NOT NULL DEFAULT 0, claim_count INTEGER NOT NULL DEFAULT 0, model TEXT NOT NULL DEFAULT '', error TEXT, lock_token TEXT, lock_expires_at TEXT, analyzed_at TEXT, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)",
  "CREATE UNIQUE INDEX IF NOT EXISTS idx_research_syntheses_space_track ON research_syntheses(space_id, track_id)",
  "CREATE INDEX IF NOT EXISTS idx_research_syntheses_space_updated ON research_syntheses(space_id, updated_at)",
  "CREATE TABLE IF NOT EXISTS research_synthesis_statements (id TEXT PRIMARY KEY NOT NULL, synthesis_id TEXT NOT NULL REFERENCES research_syntheses(id) ON DELETE CASCADE, space_id TEXT NOT NULL REFERENCES research_spaces(id) ON DELETE CASCADE, track_id TEXT NOT NULL REFERENCES research_tracks(id) ON DELETE CASCADE, kind TEXT NOT NULL, title_zh TEXT NOT NULL, title_en TEXT NOT NULL, text_zh TEXT NOT NULL, text_en TEXT NOT NULL, confidence INTEGER NOT NULL DEFAULT 0, source_claim_ids TEXT NOT NULL DEFAULT '[]', source_paper_ids TEXT NOT NULL DEFAULT '[]', position INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)",
  "CREATE UNIQUE INDEX IF NOT EXISTS idx_research_synthesis_statements_position ON research_synthesis_statements(synthesis_id, position)",
  "CREATE INDEX IF NOT EXISTS idx_research_synthesis_statements_track_kind ON research_synthesis_statements(track_id, kind)",
  "CREATE TABLE IF NOT EXISTS research_synthesis_revisions (id TEXT PRIMARY KEY NOT NULL, synthesis_id TEXT NOT NULL REFERENCES research_syntheses(id) ON DELETE CASCADE, space_id TEXT NOT NULL REFERENCES research_spaces(id) ON DELETE CASCADE, track_id TEXT NOT NULL REFERENCES research_tracks(id) ON DELETE CASCADE, input_revision TEXT NOT NULL, change_summary_zh TEXT NOT NULL DEFAULT '', change_summary_en TEXT NOT NULL DEFAULT '', snapshot_json TEXT NOT NULL DEFAULT '{}', source_paper_count INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)",
  "CREATE UNIQUE INDEX IF NOT EXISTS idx_research_synthesis_revisions_identity ON research_synthesis_revisions(synthesis_id, input_revision)",
  "CREATE INDEX IF NOT EXISTS idx_research_synthesis_revisions_track_created ON research_synthesis_revisions(track_id, created_at)",
] as const;

export const researchProblems = sqliteTable(
  "research_problems",
  {
    id: text("id").primaryKey(),
    spaceId: text("space_id").notNull().references(() => researchSpaces.id, { onDelete: "cascade" }),
    trackId: text("track_id").notNull().references(() => researchTracks.id, { onDelete: "cascade" }),
    status: text("status").notNull().default("draft"),
    workingLanguage: text("working_language").notNull().default("zh"),
    question: text("question").notNull().default(""),
    objective: text("objective").notNull().default(""),
    scope: text("scope").notNull().default(""),
    successCriteria: text("success_criteria").notNull().default(""),
    stage: text("stage").notNull().default("literature"),
    model: text("model").notNull().default(""),
    sourceRevision: text("source_revision").notNull().default(""),
    confirmedAt: text("confirmed_at"),
    createdAt: text("created_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
    updatedAt: text("updated_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
  },
  (table) => [
    uniqueIndex("idx_research_problems_space_track").on(table.spaceId, table.trackId),
    index("idx_research_problems_space_status").on(table.spaceId, table.status, table.updatedAt),
    check("research_problems_status_check", sql`${table.status} in ('draft', 'active', 'paused', 'resolved')`),
    check("research_problems_stage_check", sql`${table.stage} in ('literature', 'theory', 'method', 'experiment', 'writing')`),
  ],
);

export const researchProblemHypotheses = sqliteTable(
  "research_problem_hypotheses",
  {
    id: text("id").primaryKey(),
    problemId: text("problem_id").notNull().references(() => researchProblems.id, { onDelete: "cascade" }),
    spaceId: text("space_id").notNull().references(() => researchSpaces.id, { onDelete: "cascade" }),
    trackId: text("track_id").notNull().references(() => researchTracks.id, { onDelete: "cascade" }),
    statement: text("statement").notNull(),
    rationale: text("rationale").notNull().default(""),
    status: text("status").notNull().default("proposed"),
    confidence: integer("confidence").notNull().default(0),
    sourceStatementIds: text("source_statement_ids").notNull().default("[]"),
    position: integer("position").notNull().default(0),
    createdAt: text("created_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
    updatedAt: text("updated_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
  },
  (table) => [
    uniqueIndex("idx_research_problem_hypotheses_position").on(table.problemId, table.position),
    index("idx_research_problem_hypotheses_track_status").on(table.trackId, table.status, table.updatedAt),
    check("research_problem_hypotheses_status_check", sql`${table.status} in ('proposed', 'confirmed', 'rejected')`),
  ],
);

export const researchProblemAssessments = sqliteTable(
  "research_problem_assessments",
  {
    id: text("id").primaryKey(),
    problemId: text("problem_id").notNull().references(() => researchProblems.id, { onDelete: "cascade" }),
    spaceId: text("space_id").notNull().references(() => researchSpaces.id, { onDelete: "cascade" }),
    trackId: text("track_id").notNull().references(() => researchTracks.id, { onDelete: "cascade" }),
    inputRevision: text("input_revision").notNull(),
    summaryZh: text("summary_zh").notNull().default(""),
    summaryEn: text("summary_en").notNull().default(""),
    changeZh: text("change_zh").notNull().default(""),
    changeEn: text("change_en").notNull().default(""),
    uncertaintyZh: text("uncertainty_zh").notNull().default(""),
    uncertaintyEn: text("uncertainty_en").notNull().default(""),
    nextDecisionZh: text("next_decision_zh").notNull().default(""),
    nextDecisionEn: text("next_decision_en").notNull().default(""),
    nextSearchQuery: text("next_search_query").notNull().default(""),
    hypothesisImpactsJson: text("hypothesis_impacts_json").notNull().default("[]"),
    sourceStatementIds: text("source_statement_ids").notNull().default("[]"),
    confidence: integer("confidence").notNull().default(0),
    model: text("model").notNull().default(""),
    createdAt: text("created_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
  },
  (table) => [
    uniqueIndex("idx_research_problem_assessments_revision").on(table.problemId, table.inputRevision),
    index("idx_research_problem_assessments_track_created").on(table.trackId, table.createdAt),
  ],
);

export const researchProblemActions = sqliteTable(
  "research_problem_actions",
  {
    id: text("id").primaryKey(),
    problemId: text("problem_id").notNull().references(() => researchProblems.id, { onDelete: "cascade" }),
    assessmentId: text("assessment_id").references(() => researchProblemAssessments.id, { onDelete: "set null" }),
    spaceId: text("space_id").notNull().references(() => researchSpaces.id, { onDelete: "cascade" }),
    trackId: text("track_id").notNull().references(() => researchTracks.id, { onDelete: "cascade" }),
    kind: text("kind").notNull().default("verify"),
    titleZh: text("title_zh").notNull(),
    titleEn: text("title_en").notNull(),
    rationaleZh: text("rationale_zh").notNull().default(""),
    rationaleEn: text("rationale_en").notNull().default(""),
    status: text("status").notNull().default("proposed"),
    position: integer("position").notNull().default(0),
    completedAt: text("completed_at"),
    createdAt: text("created_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
    updatedAt: text("updated_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
  },
  (table) => [
    index("idx_research_problem_actions_problem_status").on(table.problemId, table.status, table.position),
    index("idx_research_problem_actions_space_updated").on(table.spaceId, table.updatedAt),
    check("research_problem_actions_status_check", sql`${table.status} in ('proposed', 'accepted', 'done', 'dismissed')`),
  ],
);

export const researchActionRuns = sqliteTable(
  "research_action_runs",
  {
    id: text("id").primaryKey(),
    actionId: text("action_id").notNull().references(() => researchProblemActions.id, { onDelete: "cascade" }),
    problemId: text("problem_id").notNull().references(() => researchProblems.id, { onDelete: "cascade" }),
    assessmentId: text("assessment_id").references(() => researchProblemAssessments.id, { onDelete: "set null" }),
    spaceId: text("space_id").notNull().references(() => researchSpaces.id, { onDelete: "cascade" }),
    trackId: text("track_id").notNull().references(() => researchTracks.id, { onDelete: "cascade" }),
    status: text("status").notNull().default("queued"),
    progress: integer("progress").notNull().default(0),
    stage: text("stage").notNull().default("queued"),
    inputRevision: text("input_revision").notNull().default(""),
    headlineZh: text("headline_zh").notNull().default(""),
    headlineEn: text("headline_en").notNull().default(""),
    resultZh: text("result_zh").notNull().default(""),
    resultEn: text("result_en").notNull().default(""),
    decisionZh: text("decision_zh").notNull().default(""),
    decisionEn: text("decision_en").notNull().default(""),
    limitationsZh: text("limitations_zh").notNull().default(""),
    limitationsEn: text("limitations_en").notNull().default(""),
    searchQuery: text("search_query").notNull().default(""),
    deliverableJson: text("deliverable_json").notNull().default("{}"),
    sourcePaperIds: text("source_paper_ids").notNull().default("[]"),
    sourceClaimIds: text("source_claim_ids").notNull().default("[]"),
    model: text("model").notNull().default(""),
    inputTokens: integer("input_tokens").notNull().default(0),
    outputTokens: integer("output_tokens").notNull().default(0),
    verificationStatus: text("verification_status").notNull().default("pending"),
    verificationCoverageScore: integer("verification_coverage_score").notNull().default(0),
    verificationJson: text("verification_json").notNull().default("{}"),
    verificationModel: text("verification_model").notNull().default(""),
    verificationInputTokens: integer("verification_input_tokens").notNull().default(0),
    verificationOutputTokens: integer("verification_output_tokens").notNull().default(0),
    error: text("error"),
    startedAt: text("started_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
    completedAt: text("completed_at"),
    updatedAt: text("updated_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
  },
  (table) => [
    index("idx_research_action_runs_action_created").on(table.actionId, table.startedAt),
    index("idx_research_action_runs_problem_created").on(table.problemId, table.startedAt),
    index("idx_research_action_runs_space_status").on(table.spaceId, table.status, table.updatedAt),
    check("research_action_runs_status_check", sql`${table.status} in ('queued', 'running', 'ready', 'failed')`),
  ],
);

export const researchProblemBootstrapSql = [
  "CREATE TABLE IF NOT EXISTS research_problems (id TEXT PRIMARY KEY NOT NULL, space_id TEXT NOT NULL REFERENCES research_spaces(id) ON DELETE CASCADE, track_id TEXT NOT NULL REFERENCES research_tracks(id) ON DELETE CASCADE, status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'active', 'paused', 'resolved')), working_language TEXT NOT NULL DEFAULT 'zh', question TEXT NOT NULL DEFAULT '', objective TEXT NOT NULL DEFAULT '', scope TEXT NOT NULL DEFAULT '', success_criteria TEXT NOT NULL DEFAULT '', stage TEXT NOT NULL DEFAULT 'literature' CHECK (stage IN ('literature', 'theory', 'method', 'experiment', 'writing')), model TEXT NOT NULL DEFAULT '', source_revision TEXT NOT NULL DEFAULT '', confirmed_at TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)",
  "CREATE UNIQUE INDEX IF NOT EXISTS idx_research_problems_space_track ON research_problems(space_id, track_id)",
  "CREATE INDEX IF NOT EXISTS idx_research_problems_space_status ON research_problems(space_id, status, updated_at)",
  "CREATE TABLE IF NOT EXISTS research_problem_hypotheses (id TEXT PRIMARY KEY NOT NULL, problem_id TEXT NOT NULL REFERENCES research_problems(id) ON DELETE CASCADE, space_id TEXT NOT NULL REFERENCES research_spaces(id) ON DELETE CASCADE, track_id TEXT NOT NULL REFERENCES research_tracks(id) ON DELETE CASCADE, statement TEXT NOT NULL, rationale TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'proposed' CHECK (status IN ('proposed', 'confirmed', 'rejected')), confidence INTEGER NOT NULL DEFAULT 0, source_statement_ids TEXT NOT NULL DEFAULT '[]', position INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)",
  "CREATE UNIQUE INDEX IF NOT EXISTS idx_research_problem_hypotheses_position ON research_problem_hypotheses(problem_id, position)",
  "CREATE INDEX IF NOT EXISTS idx_research_problem_hypotheses_track_status ON research_problem_hypotheses(track_id, status, updated_at)",
  "CREATE TABLE IF NOT EXISTS research_problem_assessments (id TEXT PRIMARY KEY NOT NULL, problem_id TEXT NOT NULL REFERENCES research_problems(id) ON DELETE CASCADE, space_id TEXT NOT NULL REFERENCES research_spaces(id) ON DELETE CASCADE, track_id TEXT NOT NULL REFERENCES research_tracks(id) ON DELETE CASCADE, input_revision TEXT NOT NULL, summary_zh TEXT NOT NULL DEFAULT '', summary_en TEXT NOT NULL DEFAULT '', change_zh TEXT NOT NULL DEFAULT '', change_en TEXT NOT NULL DEFAULT '', uncertainty_zh TEXT NOT NULL DEFAULT '', uncertainty_en TEXT NOT NULL DEFAULT '', next_decision_zh TEXT NOT NULL DEFAULT '', next_decision_en TEXT NOT NULL DEFAULT '', next_search_query TEXT NOT NULL DEFAULT '', hypothesis_impacts_json TEXT NOT NULL DEFAULT '[]', source_statement_ids TEXT NOT NULL DEFAULT '[]', confidence INTEGER NOT NULL DEFAULT 0, model TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)",
  "CREATE UNIQUE INDEX IF NOT EXISTS idx_research_problem_assessments_revision ON research_problem_assessments(problem_id, input_revision)",
  "CREATE INDEX IF NOT EXISTS idx_research_problem_assessments_track_created ON research_problem_assessments(track_id, created_at)",
  "CREATE TABLE IF NOT EXISTS research_problem_actions (id TEXT PRIMARY KEY NOT NULL, problem_id TEXT NOT NULL REFERENCES research_problems(id) ON DELETE CASCADE, assessment_id TEXT REFERENCES research_problem_assessments(id) ON DELETE SET NULL, space_id TEXT NOT NULL REFERENCES research_spaces(id) ON DELETE CASCADE, track_id TEXT NOT NULL REFERENCES research_tracks(id) ON DELETE CASCADE, kind TEXT NOT NULL DEFAULT 'verify', title_zh TEXT NOT NULL, title_en TEXT NOT NULL, rationale_zh TEXT NOT NULL DEFAULT '', rationale_en TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'proposed' CHECK (status IN ('proposed', 'accepted', 'done', 'dismissed')), position INTEGER NOT NULL DEFAULT 0, completed_at TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)",
  "CREATE INDEX IF NOT EXISTS idx_research_problem_actions_problem_status ON research_problem_actions(problem_id, status, position)",
  "CREATE INDEX IF NOT EXISTS idx_research_problem_actions_space_updated ON research_problem_actions(space_id, updated_at)",
  "CREATE TABLE IF NOT EXISTS research_action_runs (id TEXT PRIMARY KEY NOT NULL, action_id TEXT NOT NULL REFERENCES research_problem_actions(id) ON DELETE CASCADE, problem_id TEXT NOT NULL REFERENCES research_problems(id) ON DELETE CASCADE, assessment_id TEXT REFERENCES research_problem_assessments(id) ON DELETE SET NULL, space_id TEXT NOT NULL REFERENCES research_spaces(id) ON DELETE CASCADE, track_id TEXT NOT NULL REFERENCES research_tracks(id) ON DELETE CASCADE, status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'running', 'ready', 'failed')), progress INTEGER NOT NULL DEFAULT 0, stage TEXT NOT NULL DEFAULT 'queued', input_revision TEXT NOT NULL DEFAULT '', headline_zh TEXT NOT NULL DEFAULT '', headline_en TEXT NOT NULL DEFAULT '', result_zh TEXT NOT NULL DEFAULT '', result_en TEXT NOT NULL DEFAULT '', decision_zh TEXT NOT NULL DEFAULT '', decision_en TEXT NOT NULL DEFAULT '', limitations_zh TEXT NOT NULL DEFAULT '', limitations_en TEXT NOT NULL DEFAULT '', search_query TEXT NOT NULL DEFAULT '', deliverable_json TEXT NOT NULL DEFAULT '{}', source_paper_ids TEXT NOT NULL DEFAULT '[]', source_claim_ids TEXT NOT NULL DEFAULT '[]', model TEXT NOT NULL DEFAULT '', input_tokens INTEGER NOT NULL DEFAULT 0, output_tokens INTEGER NOT NULL DEFAULT 0, verification_status TEXT NOT NULL DEFAULT 'pending', verification_coverage_score INTEGER NOT NULL DEFAULT 0, verification_json TEXT NOT NULL DEFAULT '{}', verification_model TEXT NOT NULL DEFAULT '', verification_input_tokens INTEGER NOT NULL DEFAULT 0, verification_output_tokens INTEGER NOT NULL DEFAULT 0, error TEXT, started_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, completed_at TEXT, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)",
  "CREATE INDEX IF NOT EXISTS idx_research_action_runs_action_created ON research_action_runs(action_id, started_at)",
  "CREATE INDEX IF NOT EXISTS idx_research_action_runs_problem_created ON research_action_runs(problem_id, started_at)",
  "CREATE INDEX IF NOT EXISTS idx_research_action_runs_space_status ON research_action_runs(space_id, status, updated_at)",
] as const;

export const monitorCandidateSources = sqliteTable(
  "monitor_candidate_sources",
  {
    id: text("id").primaryKey(),
    spaceId: text("space_id").notNull().references(() => researchSpaces.id, { onDelete: "cascade" }),
    paperId: text("paper_id").notNull().references(() => monitoredPapers.id, { onDelete: "cascade" }),
    sourceKey: text("source_key").notNull(),
    channel: text("channel").notNull(),
    queryKey: text("query_key").notNull(),
    appearances: integer("appearances").notNull().default(1),
    firstSeenAt: text("first_seen_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
    lastSeenAt: text("last_seen_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
  },
  (table) => [
    uniqueIndex("idx_monitor_candidate_source_identity").on(table.paperId, table.sourceKey, table.queryKey),
    index("idx_monitor_candidate_sources_space").on(table.spaceId, table.lastSeenAt),
    index("idx_monitor_candidate_sources_route_recovery").on(table.spaceId, table.sourceKey, table.queryKey, table.firstSeenAt),
  ],
);

export const recommendationAuditEvents = sqliteTable(
  "recommendation_audit_events",
  {
    id: text("id").primaryKey(),
    spaceId: text("space_id").notNull().references(() => researchSpaces.id, { onDelete: "cascade" }),
    scanJobId: text("scan_job_id").notNull().references(() => monitorScanJobs.id, { onDelete: "cascade" }),
    paperId: text("paper_id").notNull().references(() => monitoredPapers.id, { onDelete: "cascade" }),
    decision: text("decision").notNull(),
    isPaper: integer("is_paper", { mode: "boolean" }).notNull().default(true),
    recommended: integer("recommended", { mode: "boolean" }).notNull().default(false),
    horizon: text("horizon").notNull(),
    model: text("model").notNull().default(""),
    relevanceScore: integer("relevance_score").notNull().default(0),
    qualityScore: integer("quality_score").notNull().default(0),
    recommendationTier: text("recommendation_tier").notNull().default("browse"),
    screeningReason: text("screening_reason").notNull().default(""),
    provenanceJson: text("provenance_json").notNull().default("[]"),
    appearanceCount: integer("appearance_count").notNull().default(1),
    allocatedInputTokens: integer("allocated_input_tokens").notNull().default(0),
    allocatedOutputTokens: integer("allocated_output_tokens").notNull().default(0),
    verificationStatus: text("verification_status").notNull().default("not_required"),
    verificationCoverageScore: integer("verification_coverage_score").notNull().default(0),
    verificationJson: text("verification_json").notNull().default("{}"),
    verificationInputTokens: integer("verification_input_tokens").notNull().default(0),
    verificationOutputTokens: integer("verification_output_tokens").notNull().default(0),
    reviewedAt: text("reviewed_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
  },
  (table) => [
    uniqueIndex("idx_recommendation_audit_job_paper").on(table.scanJobId, table.paperId),
    index("idx_recommendation_audit_space_reviewed").on(table.spaceId, table.reviewedAt),
    index("idx_recommendation_audit_space_paper_reviewed").on(table.spaceId, table.paperId, table.reviewedAt),
    index("idx_recommendation_audit_space_decision_reviewed").on(table.spaceId, table.decision, table.reviewedAt),
  ],
);

export const shareSnapshots = sqliteTable(
  "share_snapshots",
  {
    id: text("id").primaryKey(),
    token: text("token").notNull(),
    spaceId: text("space_id").notNull().references(() => researchSpaces.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    locale: text("locale").notNull().default("zh"),
    title: text("title").notNull(),
    payload: text("payload").notNull(),
    createdAt: text("created_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
  },
  (table) => [
    uniqueIndex("idx_share_snapshots_token").on(table.token),
    index("idx_share_snapshots_space_created").on(table.spaceId, table.createdAt),
  ],
);

export const researchImports = sqliteTable(
  "research_imports",
  {
    id: text("id").primaryKey(),
    spaceId: text("space_id").notNull().references(() => researchSpaces.id, { onDelete: "cascade" }),
    sourceKind: text("source_kind").notNull(),
    fileNames: text("file_names").notNull().default("[]"),
    contentHash: text("content_hash").notNull(),
    status: text("status").notNull().default("draft"),
    safetyAttested: integer("safety_attested", { mode: "boolean" }).notNull().default(false),
    analysisJson: text("analysis_json").notNull(),
    analysisModel: text("analysis_model").notNull().default(""),
    inputChars: integer("input_chars").notNull().default(0),
    createdAt: text("created_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
    confirmedAt: text("confirmed_at"),
  },
  (table) => [
    uniqueIndex("idx_research_imports_space_hash").on(table.spaceId, table.contentHash),
    index("idx_research_imports_space_status_created").on(table.spaceId, table.status, table.createdAt),
  ],
);

export const researchTracks = sqliteTable(
  "research_tracks",
  {
    id: text("id").primaryKey(),
    spaceId: text("space_id").notNull().references(() => researchSpaces.id, { onDelete: "cascade" }),
    titleZh: text("title_zh").notNull(),
    titleEn: text("title_en").notNull(),
    summaryZh: text("summary_zh").notNull().default(""),
    summaryEn: text("summary_en").notNull().default(""),
    searchQueries: text("search_queries").notNull().default("[]"),
    position: integer("position").notNull().default(0),
    expansionCount: integer("expansion_count").notNull().default(0),
    buildStatus: text("build_status").notNull().default("ready"),
    buildAttemptCount: integer("build_attempt_count").notNull().default(0),
    buildSourceStatusJson: text("build_source_status_json").notNull().default("[]"),
    buildError: text("build_error"),
    buildRetryAt: text("build_retry_at"),
    userRole: text("user_role").notNull().default("explore"),
    monitoringStatus: text("monitoring_status").notNull().default("active"),
    depthScore: integer("depth_score").notNull().default(0),
    supportScore: integer("support_score").notNull().default(0),
    interactionScore: integer("interaction_score").notNull().default(0),
    intelligenceJson: text("intelligence_json").notNull().default("{}"),
    intelligenceModel: text("intelligence_model").notNull().default(""),
    intelligenceUpdatedAt: text("intelligence_updated_at"),
    intelligenceStatus: text("intelligence_status").notNull().default("pending"),
    intelligenceAttemptCount: integer("intelligence_attempt_count").notNull().default(0),
    intelligenceError: text("intelligence_error"),
    intelligenceRetryAt: text("intelligence_retry_at"),
    intelligenceLockToken: text("intelligence_lock_token"),
    intelligenceLockExpiresAt: text("intelligence_lock_expires_at"),
    intelligenceRefreshRequestedAt: text("intelligence_refresh_requested_at"),
    createdAt: text("created_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
    updatedAt: text("updated_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
  },
  (table) => [
    index("idx_research_tracks_space_position").on(table.spaceId, table.position),
    index("idx_research_tracks_retry_due").on(table.buildStatus, table.buildRetryAt, table.buildAttemptCount, table.spaceId),
    index("idx_research_tracks_intelligence_due").on(table.spaceId, table.intelligenceStatus, table.intelligenceRetryAt, table.intelligenceLockExpiresAt, table.position),
  ],
);

export const researchGapDiscoveryJobs = sqliteTable(
  "research_gap_discovery_jobs",
  {
    id: text("id").primaryKey(),
    spaceId: text("space_id").notNull().references(() => researchSpaces.id, { onDelete: "cascade" }),
    trackId: text("track_id").notNull().references(() => researchTracks.id, { onDelete: "cascade" }),
    purpose: text("purpose").notNull().default("route"),
    origin: text("origin").notNull(),
    signalRevision: text("signal_revision").notNull(),
    queryText: text("query_text").notNull(),
    status: text("status").notNull().default("pending"),
    attemptCount: integer("attempt_count").notNull().default(0),
    queuedCount: integer("queued_count").notNull().default(0),
    sourceStatusJson: text("source_status_json").notNull().default("[]"),
    error: text("error"),
    nextRetryAt: text("next_retry_at"),
    lockToken: text("lock_token"),
    lockExpiresAt: text("lock_expires_at"),
    completedAt: text("completed_at"),
    createdAt: text("created_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
    updatedAt: text("updated_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
  },
  (table) => [
    uniqueIndex("idx_research_gap_discovery_signal").on(table.spaceId, table.trackId, table.purpose, table.signalRevision),
    index("idx_research_gap_discovery_due").on(table.status, table.nextRetryAt, table.lockExpiresAt, table.attemptCount),
    index("idx_research_gap_discovery_track_created").on(table.trackId, table.createdAt),
    check("research_gap_discovery_origin_check", sql`${table.origin} in ('direction', 'synthesis', 'problem')`),
    check("research_gap_discovery_status_check", sql`${table.status} in ('pending', 'running', 'retryable', 'ready', 'empty', 'degraded', 'superseded')`),
  ],
);

export const researchGapDiscoveryBootstrapSql = [
  "CREATE TABLE IF NOT EXISTS research_gap_discovery_jobs (id TEXT PRIMARY KEY NOT NULL, space_id TEXT NOT NULL REFERENCES research_spaces(id) ON DELETE CASCADE, track_id TEXT NOT NULL REFERENCES research_tracks(id) ON DELETE CASCADE, purpose TEXT NOT NULL DEFAULT 'route', origin TEXT NOT NULL CHECK (origin IN ('direction', 'synthesis', 'problem')), signal_revision TEXT NOT NULL, query_text TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'running', 'retryable', 'ready', 'empty', 'degraded', 'superseded')), attempt_count INTEGER NOT NULL DEFAULT 0, queued_count INTEGER NOT NULL DEFAULT 0, source_status_json TEXT NOT NULL DEFAULT '[]', error TEXT, next_retry_at TEXT, lock_token TEXT, lock_expires_at TEXT, completed_at TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)",
  "CREATE UNIQUE INDEX IF NOT EXISTS idx_research_gap_discovery_signal ON research_gap_discovery_jobs(space_id, track_id, purpose, signal_revision)",
  "CREATE INDEX IF NOT EXISTS idx_research_gap_discovery_due ON research_gap_discovery_jobs(status, next_retry_at, lock_expires_at, attempt_count)",
  "CREATE INDEX IF NOT EXISTS idx_research_gap_discovery_track_created ON research_gap_discovery_jobs(track_id, created_at)",
] as const;

export const researchTrackEdges = sqliteTable(
  "research_track_edges",
  {
    id: text("id").primaryKey(),
    spaceId: text("space_id").notNull().references(() => researchSpaces.id, { onDelete: "cascade" }),
    sourceTrackId: text("source_track_id").notNull().references(() => researchTracks.id, { onDelete: "cascade" }),
    targetTrackId: text("target_track_id").notNull().references(() => researchTracks.id, { onDelete: "cascade" }),
    kind: text("kind").notNull().default("builds_on"),
    relationshipZh: text("relationship_zh").notNull().default(""),
    relationshipEn: text("relationship_en").notNull().default(""),
    strength: integer("strength").notNull().default(50),
    createdAt: text("created_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
  },
  (table) => [
    uniqueIndex("idx_research_track_edges_pair_kind").on(table.sourceTrackId, table.targetTrackId, table.kind),
    index("idx_research_track_edges_space").on(table.spaceId),
  ],
);

export const researchTrackPapers = sqliteTable(
  "research_track_papers",
  {
    id: text("id").primaryKey(),
    trackId: text("track_id").notNull().references(() => researchTracks.id, { onDelete: "cascade" }),
    spaceId: text("space_id").notNull().references(() => researchSpaces.id, { onDelete: "cascade" }),
    canonicalId: text("canonical_id").notNull(),
    doi: text("doi"),
    title: text("title").notNull(),
    authors: text("authors").notNull().default(""),
    venue: text("venue").notNull().default(""),
    url: text("url").notNull().default(""),
    publishedAt: text("published_at"),
    citationCount: integer("citation_count").notNull().default(0),
    role: text("role").notNull(),
    summaryZh: text("summary_zh").notNull().default(""),
    summaryEn: text("summary_en").notNull().default(""),
    rationaleZh: text("rationale_zh").notNull().default(""),
    rationaleEn: text("rationale_en").notNull().default(""),
    curationStatus: text("curation_status").notNull().default("active"),
    curationReasonCode: text("curation_reason_code"),
    curationReasonZh: text("curation_reason_zh").notNull().default(""),
    curationReasonEn: text("curation_reason_en").notNull().default(""),
    curationSource: text("curation_source").notNull().default(""),
    curationEvidenceJson: text("curation_evidence_json").notNull().default("[]"),
    curationUpdatedAt: text("curation_updated_at"),
    position: integer("position").notNull().default(0),
    createdAt: text("created_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
  },
  (table) => [
    uniqueIndex("idx_research_track_papers_track_canonical").on(table.trackId, table.canonicalId),
    index("idx_research_track_papers_track_position").on(table.trackId, table.position),
    index("idx_research_track_papers_space_curation").on(table.spaceId, table.curationStatus, table.trackId),
    check("research_track_papers_curation_status_check", sql`${table.curationStatus} in ('active', 'deactivated')`),
  ],
);

export const researchTrackPaperCurationEvents = sqliteTable(
  "research_track_paper_curation_events",
  {
    id: text("id").primaryKey(),
    spaceId: text("space_id").notNull().references(() => researchSpaces.id, { onDelete: "cascade" }),
    trackId: text("track_id").notNull().references(() => researchTracks.id, { onDelete: "cascade" }),
    trackPaperId: text("track_paper_id").notNull().references(() => researchTrackPapers.id, { onDelete: "cascade" }),
    action: text("action").notNull(),
    reasonCode: text("reason_code").notNull(),
    reasonZh: text("reason_zh").notNull().default(""),
    reasonEn: text("reason_en").notNull().default(""),
    source: text("source").notNull().default(""),
    actorKind: text("actor_kind").notNull().default("system"),
    evidenceJson: text("evidence_json").notNull().default("[]"),
    createdAt: text("created_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
  },
  (table) => [
    index("idx_track_paper_curation_events_paper_created").on(table.trackPaperId, table.createdAt),
    index("idx_track_paper_curation_events_space_created").on(table.spaceId, table.createdAt),
    check("track_paper_curation_events_action_check", sql`${table.action} in ('deactivated', 'reactivated')`),
  ],
);

export const researchTrackPaperPrecisionAudits = sqliteTable(
  "research_track_paper_precision_audits",
  {
    id: text("id").primaryKey(),
    spaceId: text("space_id").notNull().references(() => researchSpaces.id, { onDelete: "cascade" }),
    trackId: text("track_id").notNull().references(() => researchTracks.id, { onDelete: "cascade" }),
    trackPaperId: text("track_paper_id").notNull().references(() => researchTrackPapers.id, { onDelete: "cascade" }),
    gateVersion: text("gate_version").notNull(),
    verdict: text("verdict").notNull(),
    confidence: integer("confidence").notNull().default(0),
    reasonZh: text("reason_zh").notNull().default(""),
    reasonEn: text("reason_en").notNull().default(""),
    evidenceJson: text("evidence_json").notNull().default("[]"),
    model: text("model").notNull().default(""),
    status: text("status").notNull().default("shadow"),
    createdAt: text("created_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
    appliedAt: text("applied_at"),
  },
  (table) => [
    index("idx_track_paper_precision_audits_paper_created").on(table.trackPaperId, table.createdAt),
    index("idx_track_paper_precision_audits_space_status").on(table.spaceId, table.status, table.createdAt),
    check("track_paper_precision_audits_verdict_check", sql`${table.verdict} in ('direct', 'borderline', 'off_topic')`),
    check("track_paper_precision_audits_status_check", sql`${table.status} in ('shadow', 'applied', 'superseded')`),
  ],
);

export const researchMapEvidenceProposals = sqliteTable(
  "research_map_evidence_proposals",
  {
    id: text("id").primaryKey(),
    spaceId: text("space_id").notNull().references(() => researchSpaces.id, { onDelete: "cascade" }),
    trackId: text("track_id").notNull().references(() => researchTracks.id, { onDelete: "cascade" }),
    paperId: text("paper_id").notNull().references(() => monitoredPapers.id, { onDelete: "cascade" }),
    scanJobId: text("scan_job_id").references(() => monitorScanJobs.id, { onDelete: "set null" }),
    mapRole: text("map_role").notNull().default("frontier"),
    rationaleZh: text("rationale_zh").notNull().default(""),
    rationaleEn: text("rationale_en").notNull().default(""),
    confidence: integer("confidence").notNull().default(0),
    status: text("status").notNull().default("pending"),
    decidedAt: text("decided_at"),
    createdAt: text("created_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
    updatedAt: text("updated_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
  },
  (table) => [
    uniqueIndex("idx_research_map_evidence_proposals_identity").on(table.spaceId, table.trackId, table.paperId),
    index("idx_research_map_evidence_proposals_space_status").on(table.spaceId, table.status, table.updatedAt),
    index("idx_research_map_evidence_proposals_paper_status").on(table.paperId, table.status),
    check("research_map_evidence_proposals_status_check", sql`${table.status} in ('pending', 'confirmed', 'dismissed')`),
  ],
);

// Keep the runtime bootstrap idempotent with migration 0026. Sites can execute
// application startup before a pending migration on an existing D1 database,
// so both paths must be able to create the same table safely.
export const researchMapEvidenceProposalBootstrapSql = [
  "CREATE TABLE IF NOT EXISTS research_map_evidence_proposals (id TEXT PRIMARY KEY NOT NULL, space_id TEXT NOT NULL REFERENCES research_spaces(id) ON DELETE CASCADE, track_id TEXT NOT NULL REFERENCES research_tracks(id) ON DELETE CASCADE, paper_id TEXT NOT NULL REFERENCES monitored_papers(id) ON DELETE CASCADE, scan_job_id TEXT REFERENCES monitor_scan_jobs(id) ON DELETE SET NULL, map_role TEXT NOT NULL DEFAULT 'frontier', rationale_zh TEXT NOT NULL DEFAULT '', rationale_en TEXT NOT NULL DEFAULT '', confidence INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'dismissed')), decided_at TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)",
  "CREATE UNIQUE INDEX IF NOT EXISTS idx_research_map_evidence_proposals_identity ON research_map_evidence_proposals(space_id, track_id, paper_id)",
  "CREATE INDEX IF NOT EXISTS idx_research_map_evidence_proposals_space_status ON research_map_evidence_proposals(space_id, status, updated_at)",
  "CREATE INDEX IF NOT EXISTS idx_research_map_evidence_proposals_paper_status ON research_map_evidence_proposals(paper_id, status)",
] as const;

export const researchRouteRevisions = sqliteTable(
  "research_route_revisions",
  {
    id: text("id").primaryKey(),
    spaceId: text("space_id").notNull().references(() => researchSpaces.id, { onDelete: "cascade" }),
    trackId: text("track_id").notNull().references(() => researchTracks.id, { onDelete: "cascade" }),
    version: integer("version").notNull(),
    status: text("status").notNull().default("proposed"),
    inputRevision: text("input_revision").notNull(),
    titleZh: text("title_zh").notNull(),
    titleEn: text("title_en").notNull(),
    summaryZh: text("summary_zh").notNull().default(""),
    summaryEn: text("summary_en").notNull().default(""),
    rationaleZh: text("rationale_zh").notNull().default(""),
    rationaleEn: text("rationale_en").notNull().default(""),
    previousTitleZh: text("previous_title_zh").notNull(),
    previousTitleEn: text("previous_title_en").notNull(),
    previousSummaryZh: text("previous_summary_zh").notNull().default(""),
    previousSummaryEn: text("previous_summary_en").notNull().default(""),
    previousSearchQueriesJson: text("previous_search_queries_json").notNull().default("[]"),
    searchQueriesJson: text("search_queries_json").notNull().default("[]"),
    sourcePaperIdsJson: text("source_paper_ids_json").notNull().default("[]"),
    sourceStatementIdsJson: text("source_statement_ids_json").notNull().default("[]"),
    sourcePapersJson: text("source_papers_json").notNull().default("[]"),
    sourceStatementsJson: text("source_statements_json").notNull().default("[]"),
    confidence: integer("confidence").notNull().default(0),
    model: text("model").notNull().default(""),
    decidedAt: text("decided_at"),
    createdAt: text("created_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
    updatedAt: text("updated_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
  },
  (table) => [
    uniqueIndex("idx_research_route_revisions_track_version").on(table.trackId, table.version),
    uniqueIndex("idx_research_route_revisions_track_input").on(table.trackId, table.inputRevision),
    index("idx_research_route_revisions_space_status").on(table.spaceId, table.status, table.updatedAt),
    index("idx_research_route_revisions_track_created").on(table.trackId, table.createdAt),
    check("research_route_revisions_status_check", sql`${table.status} in ('proposed', 'confirmed', 'dismissed', 'superseded')`),
  ],
);

export const researchRouteRevisionBootstrapSql = [
  "CREATE TABLE IF NOT EXISTS research_route_revisions (id TEXT PRIMARY KEY NOT NULL, space_id TEXT NOT NULL REFERENCES research_spaces(id) ON DELETE CASCADE, track_id TEXT NOT NULL REFERENCES research_tracks(id) ON DELETE CASCADE, version INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'proposed' CHECK (status IN ('proposed', 'confirmed', 'dismissed', 'superseded')), input_revision TEXT NOT NULL, title_zh TEXT NOT NULL, title_en TEXT NOT NULL, summary_zh TEXT NOT NULL DEFAULT '', summary_en TEXT NOT NULL DEFAULT '', rationale_zh TEXT NOT NULL DEFAULT '', rationale_en TEXT NOT NULL DEFAULT '', previous_title_zh TEXT NOT NULL, previous_title_en TEXT NOT NULL, previous_summary_zh TEXT NOT NULL DEFAULT '', previous_summary_en TEXT NOT NULL DEFAULT '', previous_search_queries_json TEXT NOT NULL DEFAULT '[]', search_queries_json TEXT NOT NULL DEFAULT '[]', source_paper_ids_json TEXT NOT NULL DEFAULT '[]', source_statement_ids_json TEXT NOT NULL DEFAULT '[]', source_papers_json TEXT NOT NULL DEFAULT '[]', source_statements_json TEXT NOT NULL DEFAULT '[]', confidence INTEGER NOT NULL DEFAULT 0, model TEXT NOT NULL DEFAULT '', decided_at TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)",
  "CREATE UNIQUE INDEX IF NOT EXISTS idx_research_route_revisions_track_version ON research_route_revisions(track_id, version)",
  "CREATE UNIQUE INDEX IF NOT EXISTS idx_research_route_revisions_track_input ON research_route_revisions(track_id, input_revision)",
  "CREATE INDEX IF NOT EXISTS idx_research_route_revisions_space_status ON research_route_revisions(space_id, status, updated_at)",
  "CREATE INDEX IF NOT EXISTS idx_research_route_revisions_track_created ON research_route_revisions(track_id, created_at)",
] as const;

export const researchPaperEdges = sqliteTable(
  "research_paper_edges",
  {
    id: text("id").primaryKey(),
    spaceId: text("space_id").notNull().references(() => researchSpaces.id, { onDelete: "cascade" }),
    sourcePaperId: text("source_paper_id").notNull().references(() => researchTrackPapers.id, { onDelete: "cascade" }),
    targetPaperId: text("target_paper_id").notNull().references(() => researchTrackPapers.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    relationKind: text("relation_kind").notNull().default("related"),
    relationshipZh: text("relationship_zh").notNull().default(""),
    relationshipEn: text("relationship_en").notNull().default(""),
    confidence: integer("confidence").notNull().default(0),
    evidenceSource: text("evidence_source").notNull().default(""),
    createdAt: text("created_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
  },
  (table) => [
    uniqueIndex("idx_research_paper_edges_pair_kind_relation").on(table.sourcePaperId, table.targetPaperId, table.kind, table.relationKind),
    index("idx_research_paper_edges_space_kind").on(table.spaceId, table.kind),
  ],
);

export const researchPaperEdgeSources = sqliteTable("research_paper_edge_sources", {
  edgeId:text("edge_id").primaryKey().references(()=>researchPaperEdges.id,{onDelete:"cascade"}),
  sharedCount:integer("shared_count").notNull(),
  worksJson:text("works_json").notNull(),
});

export const researchPaperNetworkStates = sqliteTable(
  "research_paper_network_states",
  {
    spaceId: text("space_id").primaryKey().references(() => researchSpaces.id, { onDelete: "cascade" }),
    status: text("status").notNull().default("idle"),
    builtPaperCount: integer("built_paper_count").notNull().default(0),
    model: text("model").notNull().default(""),
    sourcesJson: text("sources_json").notNull().default("[]"),
    error: text("error"),
    updatedAt: text("updated_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
  },
  (table) => [index("idx_research_paper_network_states_status").on(table.status, table.updatedAt)],
);

export const researchNetworkCandidates = sqliteTable(
  "research_network_candidates",
  {
    id: text("id").primaryKey(),
    spaceId: text("space_id").notNull().references(() => researchSpaces.id, { onDelete: "cascade" }),
    canonicalId: text("canonical_id").notNull(),
    s2PaperId: text("s2_paper_id"),
    openalexId: text("openalex_id"),
    doi: text("doi"),
    title: text("title").notNull(),
    authors: text("authors").notNull().default(""),
    venue: text("venue").notNull().default(""),
    url: text("url").notNull().default(""),
    publishedAt: text("published_at"),
    citationCount: integer("citation_count").notNull().default(0),
    abstractText: text("abstract_text").notNull().default(""),
    status: text("status").notNull().default("ghost"),
    metadataSource: text("metadata_source").notNull().default("semantic-scholar"),
    score: integer("score").notNull().default(0),
    discoveredAt: text("discovered_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
    lastSeenAt: text("last_seen_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
    expiresAt: text("expires_at"),
  },
  (table) => [
    uniqueIndex("idx_research_network_candidates_space_canonical").on(table.spaceId, table.canonicalId),
    index("idx_research_network_candidates_space_status_seen").on(table.spaceId, table.status, table.lastSeenAt),
    index("idx_research_network_candidates_space_s2").on(table.spaceId, table.s2PaperId),
  ],
);

export const researchNetworkCandidateEdges = sqliteTable(
  "research_network_candidate_edges",
  {
    id: text("id").primaryKey(),
    spaceId: text("space_id").notNull().references(() => researchSpaces.id, { onDelete: "cascade" }),
    seedPaperId: text("seed_paper_id").notNull().references(() => researchTrackPapers.id, { onDelete: "cascade" }),
    candidateId: text("candidate_id").notNull().references(() => researchNetworkCandidates.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    direction: text("direction").notNull(),
    isInfluential: integer("is_influential", { mode: "boolean" }).notNull().default(false),
    intentsJson: text("intents_json").notNull().default("[]"),
    contextsJson: text("contexts_json").notNull().default("[]"),
    expansionKey: text("expansion_key").notNull().default(""),
    seedSetJson: text("seed_set_json").notNull().default("[]"),
    score: integer("score").notNull().default(0),
    evidenceSource: text("evidence_source").notNull().default("semantic-scholar"),
    firstSeenAt: text("first_seen_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
    lastSeenAt: text("last_seen_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
    expiresAt: text("expires_at"),
  },
  (table) => [
    uniqueIndex("idx_research_network_candidate_edges_unique").on(table.seedPaperId, table.candidateId, table.kind),
    index("idx_research_network_candidate_edges_space_seed_seen").on(table.spaceId, table.seedPaperId, table.lastSeenAt),
    index("idx_research_network_candidate_edges_space_candidate_seen").on(table.spaceId, table.candidateId, table.lastSeenAt),
  ],
);

export const researchNetworkSeedExpansionStates = sqliteTable(
  "research_network_seed_expansion_states",
  {
    id: text("id").primaryKey(),
    spaceId: text("space_id").notNull().references(() => researchSpaces.id, { onDelete: "cascade" }),
    seedPaperId: text("seed_paper_id").notNull().references(() => researchTrackPapers.id, { onDelete: "cascade" }),
    referenceOffset: integer("reference_offset").notNull().default(0),
    citationOffset: integer("citation_offset").notNull().default(0),
    openAlexNeighborOffset: integer("openalex_neighbor_offset").notNull().default(0),
    openAlexCitationPage: integer("openalex_citation_page").notNull().default(1),
    status: text("status").notNull().default("idle"),
    error: text("error"),
    lastExpandedAt: text("last_expanded_at"),
    expiresAt: text("expires_at"),
  },
  (table) => [
    uniqueIndex("idx_research_network_seed_expansion_unique").on(table.spaceId, table.seedPaperId),
    index("idx_research_network_seed_expansion_fresh").on(table.spaceId, table.expiresAt),
  ],
);

export const researchNetworkExpansionStates = sqliteTable(
  "research_network_expansion_states",
  {
    id: text("id").primaryKey(),
    spaceId: text("space_id").notNull().references(() => researchSpaces.id, { onDelete: "cascade" }),
    expansionKey: text("expansion_key").notNull(),
    seedCanonicalIds: text("seed_canonical_ids").notNull().default("[]"),
    recommendationOffset: integer("recommendation_offset").notNull().default(0),
    status: text("status").notNull().default("idle"),
    error: text("error"),
    similarityJson: text("similarity_json").notNull().default("[]"),
    similarityStatus: text("similarity_status").notNull().default("idle"),
    similarityExpiresAt: text("similarity_expires_at"),
    lockToken: text("lock_token"),
    lockExpiresAt: text("lock_expires_at"),
    lastExpandedAt: text("last_expanded_at"),
    expiresAt: text("expires_at"),
  },
  (table) => [
    uniqueIndex("idx_research_network_expansion_state_unique").on(table.spaceId, table.expansionKey),
    index("idx_research_network_expansion_state_fresh").on(table.spaceId, table.expiresAt),
  ],
);

export const learningPlanPreviews = sqliteTable("learning_plan_previews", {
  id: text("id").primaryKey(),
  spaceId: text("space_id").notNull().references(() => researchSpaces.id, { onDelete: "cascade" }),
  trackId: text("track_id"), target: text("target").notNull(), goal: text("goal").notNull(),
  background: text("background").notNull().default(""), sourceRevision: text("source_revision").notNull(),
  draftJson: text("draft_json").notNull(), model: text("model").notNull(),
  basePathId: text("base_path_id"), appliedPathId: text("applied_path_id"),
  createdAt: text("created_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
}, table => [uniqueIndex("idx_learning_preview_applied_path").on(table.appliedPathId)]);

export const learningPaths = sqliteTable(
  "learning_paths",
  {
    id: text("id").primaryKey(),
    spaceId: text("space_id").notNull().references(() => researchSpaces.id, { onDelete: "cascade" }),
    target: text("target").notNull(),
    targetTrackId: text("target_track_id").references(() => researchTracks.id, { onDelete: "set null" }),
    parentPathId: text("parent_path_id"),
    revision: integer("revision").notNull().default(1),
    sourceRevision: text("source_revision").notNull().default(""),
    titleZh: text("title_zh").notNull(),
    titleEn: text("title_en").notNull(),
    rationaleZh: text("rationale_zh").notNull().default(""),
    rationaleEn: text("rationale_en").notNull().default(""),
    status: text("status").notNull().default("draft"),
    analysisModel: text("analysis_model").notNull().default(""),
    estimatedMinutes: integer("estimated_minutes").notNull().default(0),
    createdAt: text("created_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
    updatedAt: text("updated_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
  },
  (table) => [
    index("idx_learning_paths_space_updated").on(table.spaceId, table.updatedAt),
    index("idx_learning_paths_space_target_updated").on(table.spaceId, table.targetTrackId, table.updatedAt),
  ],
);

export const learningStageDispatches = sqliteTable("learning_stage_dispatches", {
  pathId: text("path_id").primaryKey().references(() => learningPaths.id),
  spaceId: text("space_id").notNull().references(() => researchSpaces.id),
  nextAt: integer("next_at").notNull().default(0),
  leaseUntil: integer("lease_until").notNull().default(0),
  lockToken: text("lock_token"),
  status: text("status").notNull().default("pending"),
  updatedAt: text("updated_at").notNull().default(""),
}, table => [index("idx_learning_stage_dispatch_due").on(table.nextAt, table.leaseUntil)]);

export const learningStageReviews = sqliteTable("learning_stage_reviews", {
  id: text("id").primaryKey(),
  spaceId: text("space_id").notNull().references(() => researchSpaces.id),
  pathId: text("path_id").notNull().references(() => learningPaths.id),
  stepId: text("step_id").notNull(),
  status: text("status").notNull().default("pending"),
  lockToken: text("lock_token"),
  leaseUntil: integer("lease_until").notNull().default(0),
  retryAt: integer("retry_at").notNull().default(0),
  resultJson: text("result_json").notNull().default("{}"),
  updatedAt: text("updated_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
});

export const learningPathSteps = sqliteTable(
  "learning_path_steps",
  {
    id: text("id").primaryKey(),
    pathId: text("path_id").notNull().references(() => learningPaths.id, { onDelete: "cascade" }),
    spaceId: text("space_id").notNull().references(() => researchSpaces.id, { onDelete: "cascade" }),
    kind: text("kind").notNull().default("foundation"),
    titleZh: text("title_zh").notNull(),
    titleEn: text("title_en").notNull(),
    goalZh: text("goal_zh").notNull().default(""),
    goalEn: text("goal_en").notNull().default(""),
    whyZh: text("why_zh").notNull().default(""),
    whyEn: text("why_en").notNull().default(""),
    readFocusZh: text("read_focus_zh").notNull().default(""),
    readFocusEn: text("read_focus_en").notNull().default(""),
    checkpointZh: text("checkpoint_zh").notNull().default(""),
    checkpointEn: text("checkpoint_en").notNull().default(""),
    estimatedMinutes: integer("estimated_minutes").notNull().default(0),
    status: text("status").notNull().default("pending"),
    position: integer("position").notNull().default(0),
    resourcesJson: text("resources_json").notNull().default("[]"),
    evidenceQuery: text("evidence_query").notNull().default(""),
    discoveryJobId: text("discovery_job_id"),
    completedAt: text("completed_at"),
    createdAt: text("created_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
    updatedAt: text("updated_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
  },
  (table) => [
    index("idx_learning_path_steps_path_position").on(table.pathId, table.position),
    index("idx_learning_path_steps_space_status").on(table.spaceId, table.status),
  ],
);

export const researchComparisonWorkbooks = sqliteTable("research_comparison_workbooks", {
  id: text("id").primaryKey(),
  spaceId: text("space_id").notNull().references(() => researchSpaces.id, { onDelete: "cascade" }),
  trackId: text("track_id").notNull().references(() => researchTracks.id, { onDelete: "cascade" }),
  question: text("question").notNull(),
  sourceRevision: text("source_revision").notNull(),
  sourceIdsJson: text("source_ids_json").notNull(),
  policy: text("policy").notNull(),
  draftJson: text("draft_json").notNull().default(""),
  contentJson: text("content_json").notNull().default(""),
  reviewJson: text("review_json").notNull().default(""),
  status: text("status").notNull().default("draft"),
  lockToken: text("lock_token"),
  leaseUntil: integer("lease_until").notNull().default(0),
  retryAt: integer("retry_at").notNull().default(0),
  createdAt: text("created_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
  updatedAt: text("updated_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
}, table => [index("idx_research_workbooks_track").on(table.spaceId, table.trackId, table.createdAt)]);

export const researchComparisonArtifacts = sqliteTable("research_comparison_artifacts", {
  id: text("id").primaryKey(),
  workbookId: text("workbook_id").notNull().references(() => researchComparisonWorkbooks.id, { onDelete: "cascade" }),
  spaceId: text("space_id").notNull().references(() => researchSpaces.id, { onDelete: "cascade" }),
  revision: integer("revision").notNull(),
  valueJson: text("value_json").notNull(),
  createdAt: text("created_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
}, table => [uniqueIndex("idx_research_artifact_revision").on(table.workbookId, table.revision)]);

export const researchWorkbookAttempts = sqliteTable("research_workbook_attempts", {
  id: text("id").primaryKey(),
  workbookId: text("workbook_id").notNull().references(() => researchComparisonWorkbooks.id, { onDelete: "cascade" }),
  spaceId: text("space_id").notNull(),
  stage: text("stage").notNull(), code: text("code").notNull(),
  providerStatus: integer("provider_status").notNull().default(0),
  finishReason: text("finish_reason").notNull().default(""),
  elapsedMs: integer("elapsed_ms").notNull().default(0),
  createdAt: text("created_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
}, table => [index("idx_workbook_attempts").on(table.workbookId, table.createdAt)]);

export const researchWorkbookBootstrapSql = [
  "CREATE TABLE IF NOT EXISTS research_workbook_attempts (id TEXT PRIMARY KEY NOT NULL, workbook_id TEXT NOT NULL REFERENCES research_comparison_workbooks(id) ON DELETE CASCADE, space_id TEXT NOT NULL, stage TEXT NOT NULL, code TEXT NOT NULL, provider_status INTEGER NOT NULL DEFAULT 0, finish_reason TEXT NOT NULL DEFAULT '', elapsed_ms INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)",
  "CREATE INDEX IF NOT EXISTS idx_workbook_attempts ON research_workbook_attempts(workbook_id, created_at)",
  "CREATE TABLE IF NOT EXISTS research_comparison_workbooks (id TEXT PRIMARY KEY NOT NULL, space_id TEXT NOT NULL REFERENCES research_spaces(id) ON DELETE CASCADE, track_id TEXT NOT NULL REFERENCES research_tracks(id) ON DELETE CASCADE, question TEXT NOT NULL, source_revision TEXT NOT NULL, source_ids_json TEXT NOT NULL, policy TEXT NOT NULL, draft_json TEXT NOT NULL DEFAULT '', content_json TEXT NOT NULL DEFAULT '', review_json TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'draft', lock_token TEXT, lease_until INTEGER NOT NULL DEFAULT 0, retry_at INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)",
  "CREATE INDEX IF NOT EXISTS idx_research_workbooks_track ON research_comparison_workbooks(space_id, track_id, created_at)",
  "CREATE TABLE IF NOT EXISTS research_comparison_artifacts (id TEXT PRIMARY KEY NOT NULL, workbook_id TEXT NOT NULL REFERENCES research_comparison_workbooks(id) ON DELETE CASCADE, space_id TEXT NOT NULL REFERENCES research_spaces(id) ON DELETE CASCADE, revision INTEGER NOT NULL, value_json TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)",
  "CREATE UNIQUE INDEX IF NOT EXISTS idx_research_artifact_revision ON research_comparison_artifacts(workbook_id, revision)",
];

export const researchRouteLibrary = sqliteTable("research_route_library", {
  id:text('id').primaryKey(),spaceId:text('space_id').notNull().references(()=>researchSpaces.id,{onDelete:'cascade'}),trackId:text('track_id').notNull().references(()=>researchTracks.id,{onDelete:'cascade'}),paperId:text('paper_id').notNull().references(()=>monitoredPapers.id,{onDelete:'cascade'}),status:text('status').notNull(),category:text('category').notNull().default('related'),updatedAt:text('updated_at').notNull().default(sql.raw('CURRENT_TIMESTAMP')),
},t=>[uniqueIndex('idx_route_library_track_paper').on(t.trackId,t.paperId),index('idx_route_library_space').on(t.spaceId,t.trackId)]);
export const libraryGraphChecks = sqliteTable('library_graph_checks', {
  autoNextAt:integer('auto_next_at').notNull().default(0),
  paperId:text('paper_id').primaryKey().references(()=>monitoredPapers.id,{onDelete:'cascade'}),spaceId:text('space_id').notNull().references(()=>researchSpaces.id,{onDelete:'cascade'}),status:text('status').notNull().default('pending'),resultJson:text('result_json').notNull().default('{}'),checkedAt:text('checked_at'),retryAt:integer('retry_at').notNull().default(0),leaseUntil:integer('lease_until').notNull().default(0),lockToken:text('lock_token'),
},t=>[index('idx_library_graph_space').on(t.spaceId)]);
export const emailSubscriptions = sqliteTable('email_subscriptions', {
  id:text('id').primaryKey(),spaceId:text('space_id').notNull().references(()=>researchSpaces.id,{onDelete:'cascade'}),email:text('email').notNull(),enabled:integer('enabled').notNull().default(0),verifiedAt:text('verified_at'),sendTime:text('send_time').notNull().default('10:00'),timezone:text('timezone').notNull().default('Asia/Shanghai'),locale:text('locale').notNull().default('zh'),codeHash:text('code_hash').notNull().default(''),codeExpires:integer('code_expires').notNull().default(0),codeAttempts:integer('code_attempts').notNull().default(0),verificationDay:text('verification_day').notNull().default(''),verificationCount:integer('verification_count').notNull().default(0),verificationSentAt:integer('verification_sent_at').notNull().default(0),unsubscribeToken:text('unsubscribe_token').notNull(),nextSendAt:integer('next_send_at').notNull().default(0),updatedAt:text('updated_at').notNull().default(sql.raw('CURRENT_TIMESTAMP')),
},t=>[uniqueIndex('idx_email_subscription_space').on(t.spaceId),index('idx_email_subscription_due').on(t.enabled,t.nextSendAt)]);
export const emailDeliveries = sqliteTable('email_deliveries', {
  id:text('id').primaryKey(),subscriptionId:text('subscription_id').notNull().references(()=>emailSubscriptions.id,{onDelete:'cascade'}),deliveryDate:text('delivery_date').notNull(),status:text('status').notNull().default('pending'),payloadJson:text('payload_json').notNull(),attempts:integer('attempts').notNull().default(0),leaseUntil:integer('lease_until').notNull().default(0),retryAt:integer('retry_at').notNull().default(0),providerId:text('provider_id'),error:text('error').notNull().default(''),createdAt:integer('created_at').notNull(),sentAt:integer('sent_at'),
},t=>[uniqueIndex('idx_email_delivery_date').on(t.subscriptionId,t.deliveryDate)]);

export const paperAbstractRecovery = sqliteTable("paper_abstract_recovery", {
  paperId: text("paper_id").primaryKey().references(() => monitoredPapers.id, { onDelete: "cascade" }),
  spaceId: text("space_id").notNull().references(() => researchSpaces.id, { onDelete: "cascade" }),
  status: text("status").notNull().default("pending"),
  sourceUrl: text("source_url").notNull().default(""),
  resultJson: text("result_json").notNull().default(""),
  attemptedJson: text("attempted_json").notNull().default("[]"),
  retryAt: integer("retry_at").notNull().default(0),
  leaseUntil: integer("lease_until").notNull().default(0),
  lockToken: text("lock_token"),
  updatedAt: text("updated_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
});

export const researchMaintenance = sqliteTable('research_maintenance', {
  spaceId:text('space_id').primaryKey().references(()=>researchSpaces.id,{onDelete:'cascade'}),
  attempts:integer('attempts').notNull().default(0), nextAt:integer('next_at').notNull().default(0),
  leaseUntil:integer('lease_until').notNull().default(0), lockToken:text('lock_token'),
  lastAttemptAt:integer('last_attempt_at').notNull().default(0),lastSuccessAt:integer('last_success_at').notNull().default(0),
  status:text('status').notNull().default('pending'),lane:text('lane').notNull().default('graph'),
  resultJson:text('result_json').notNull().default('{}'),
},t=>[index('idx_research_maintenance_due').on(t.nextAt,t.leaseUntil)]);

export const researchRouteLibraryReviews = sqliteTable('research_route_library_reviews', {
  id:text('id').primaryKey(),spaceId:text('space_id').notNull().references(()=>researchSpaces.id,{onDelete:'cascade'}),
  trackId:text('track_id').notNull().references(()=>researchTracks.id,{onDelete:'cascade'}),
  paperId:text('paper_id').notNull().references(()=>monitoredPapers.id,{onDelete:'cascade'}),
  paperTitle:text('paper_title').notNull(),abstractText:text('abstract_text').notNull(),routeTitle:text('route_title').notNull(),
  relevance:text('relevance').notNull().default('insufficient'),assessmentJson:text('assessment_json').notNull().default('{}'),
  retryAt:integer('retry_at').notNull().default(0),checkedAt:integer('checked_at').notNull(),
},t=>[uniqueIndex('idx_route_library_review_pair').on(t.trackId,t.paperId),index('idx_route_library_review_space').on(t.spaceId,t.trackId)]);

export const readingCalendarEvents = sqliteTable("reading_calendar_events", {
  id: text("id").primaryKey(),
  spaceId: text("space_id").notNull().references(() => researchSpaces.id, { onDelete: "cascade" }),
  paperId: text("paper_id").notNull().references(() => monitoredPapers.id, { onDelete: "cascade" }),
  day: text("day").notNull(),
  kind: text("kind").notNull(),
  occurredAt: text("occurred_at").notNull().default(sql.raw("CURRENT_TIMESTAMP")),
}, table => [uniqueIndex("idx_reading_calendar_daily").on(table.spaceId, table.day, table.paperId, table.kind)]);

// Isolated, bounded experiment records. No links to user research data.
export const personalizationPilotRuns = sqliteTable('personalization_pilot_runs', {
  id:text('id').primaryKey(),experimentHash:text('experiment_hash').notNull(),
  sourceCommit:text('source_commit').notNull(),caseId:text('case_id').notNull(),variant:text('variant').notNull(),
  status:text('status').notNull().default('pending'),resultJson:text('result_json').notNull().default('{}'),
  createdAt:integer('created_at').notNull(),
});

export const publicCrossrefJournalPages = sqliteTable("public_crossref_journal_pages", {
  issn: text("issn").notNull(),
  pageOffset: integer("page_offset").notNull(),
  windowEnd: text("window_end").notNull(),
  observedMs: integer("observed_ms").notNull(),
  pageJson: text("page_json").notNull(),
}, page => [primaryKey({columns: [page.issn, page.pageOffset]})]);

export const publicCrossrefVenueHeads = sqliteTable("public_crossref_venue_heads", {
  issn: text("issn").primaryKey().notNull(),
  endpoint: text("endpoint").notNull(),
  observedMs: integer("observed_ms").notNull(),
  pageJson: text("page_json").notNull(),
});

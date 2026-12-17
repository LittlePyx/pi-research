import { paperUserStateView } from "../../../lib/paper-user-state.mjs";
import { citationDiscoveryDescription } from "../../../lib/citation-scan-seeds";
import { ABSTRACT_BLOCK_REASON } from "../../../lib/abstract-recovery";
import { LATEST_AUDIT_ROUTE_ORIGIN_SUBQUERY, PRE_REVIEW_ROUTE_ORIGIN_SUBQUERY, monitorRouteOriginKind } from "../../../lib/monitor-route-planning";
import type { EvidenceVerificationStatus } from "../../../lib/evidence-verification";
import { cleanText, databaseTime, parseVenues } from "./candidate-normalization";
import type { PaperRow } from "./types";

function parseJsonObject(content: string) {
  try {
    const parsed = JSON.parse(content);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed as Record<string, unknown> : {};
  } catch {
    return {};
  }
}

export function paperUserState(paper: PaperRow, now: number) {
  return paperUserStateView({feedback:paper.feedback,saved:paper.saved,readingStatus:paper.reading_status,snoozedUntil:paper.snoozed_until,openedAt:paper.opened_at,showCount:paper.show_count},now);
}


export function isPaperDue(paper: PaperRow, now: number) {
  const state = paperUserState(paper, now);
  if (state === "accepted" || state === "dismissed" || state === "snoozed") return false;
  if (!paper.last_shown_at || paper.show_count <= 0) return true;
  const reminderDays = paper.show_count === 1 ? 1 : paper.show_count === 2 ? 3 : 14;
  return now - databaseTime(paper.last_shown_at) >= reminderDays * 24 * 60 * 60 * 1000;
}

export function monitorDiscoverySources(provider: string, channels: string, citationOrigin = "") {
  const sourceKinds = new Set(channels.split(",").map((item) => cleanText(item).toLocaleLowerCase()).filter(Boolean));
  const sources: Array<{ key: string; labelZh: string; labelEn: string }> = [];
  const add = (key: string, labelZh: string, labelEn: string) => {
    if (!sources.some((source) => source.key === key)) sources.push({ key, labelZh, labelEn });
  };
  if (sourceKinds.has("citation")) {
    const origin = citationDiscoveryDescription(citationOrigin);
    add("citation", origin?.zh || "重点论文引用追踪", origin?.en || "Citation tracking");
  }
  if (sourceKinds.has("journal")) add("journal", "重点期刊前向扫描", "Priority-journal scan");
  if (sourceKinds.has("author")) add("author", "作者与团队追踪", "Author and team tracking");
  if (provider === "datacite") add("datacite-arxiv", "DataCite 核验的 arXiv 元数据", "DataCite-verified arXiv metadata");
  else if (sourceKinds.has("preprint") || provider === "arxiv") add("preprint", "arXiv 预印本扫描", "arXiv preprint scan");
  if (sourceKinds.has("semantic") || provider === "openalex" || provider === "semantic_scholar") add("database", "学术数据库检索", "Scholarly database search");
  if (sourceKinds.has("topic") || provider === "crossref") add("topic", "主题与关键词检索", "Topic and keyword search");
  return sources.slice(0, 3);
}

export function monitorVerificationPhase(status: EvidenceVerificationStatus, rawReport: string) {
  if (status === "verified") return "verified" as const;
  if (status === "revised") return "revised" as const;
  if (status === "degraded") return "withheld" as const;
  if (status !== "pending") return "not_required" as const;
  const report = parseJsonObject(rawReport || "{}");
  if (report.correctionQueued === true) return "awaiting_recheck" as const;
  if (report.correctionRequested === true) return "awaiting_correction" as const;
  return "awaiting_audit" as const;
}

export function toPaper(paper: PaperRow, now: number) {
  const originKind = monitorRouteOriginKind(paper.discovery_source_key, paper.discovery_route_id);
  const discoveryType = originKind === "route_gap" ? "gap" as const
    : originKind === "route_synthesis" ? "synthesis" as const
    : originKind === "route_network" ? "citation_network" as const
      : originKind ? "route_search" as const : null;
  const sourceLabels = originKind === "route_gap"
    ? { zh: "研究路线缺口深挖", en: "Research-route gap discovery" }
    : originKind === "route_synthesis"
      ? { zh: "研究综合后续发现", en: "Research-synthesis follow-up" }
      : originKind === "route_network"
      ? { zh: "论文引用网络扩展", en: "Citation-network expansion" }
      : originKind === "route_version_shadow"
        ? { zh: "上一版路线受控对照", en: "Prior-version route control" }
      : originKind === "route_learning"
        ? { zh: "学习路径缺口补证", en: "Learning-path evidence search" }
      : originKind === "route_classic"
        ? { zh: "经典文献定向补证", en: "Classical evidence rescue" }
      : originKind === "route_foundation"
        ? { zh: "研究路线奠基补读", en: "Research-route foundation catch-up" }
        : originKind === "route_frontier"
          ? { zh: "研究路线前沿追踪", en: "Research-route frontier tracking" }
          : originKind === "route_milestone"
            ? { zh: "研究路线转折追踪", en: "Research-route milestone tracking" }
      : originKind
        ? { zh: "研究路线定向检索", en: "Research-route discovery" }
        : null;
  return {
    id: paper.id,
    doi: paper.doi,
    title: paper.title,
    authors: paper.authors,
    venue: paper.venue,
    url: paper.url,
    publishedAt: paper.published_at,
    horizon: paper.horizon,
    citationCount: paper.citation_count,
    relevanceScore: paper.llm_relevance_score,
    discoveredAt: paper.discovered_at,
    recommendedAt: paper.last_recommended_at,
    recommendationOrigin: paper.last_recommended_at
      && databaseTime(paper.last_recommended_at) - databaseTime(paper.discovered_at) >= 24 * 60 * 60 * 1000
      ? "backlog_review" : "current_discovery",
    summaryZh: paper.summary_zh,
    summaryEn: paper.summary_en,
    whyReadZh: paper.why_read_zh,
    whyReadEn: paper.why_read_en,
    qualityScore: paper.quality_score,
    priorityVenue: Boolean(paper.priority_venue),
    analysisSource: paper.analysis_source,
    screeningReason: paper.screening_reason,
    discoverySources: monitorDiscoverySources(paper.discovery_provider, paper.discovery_channels, paper.citation_origin),
    userState: paperUserState(paper, now),
    showCount: paper.show_count,
    saved: Boolean(paper.saved),
    feedback: paper.feedback,
    firstShownAt: paper.first_shown_at,
    lastShownAt: paper.last_shown_at,
    openedAt: paper.opened_at,
    snoozedUntil: paper.snoozed_until,
    readingStatus: paper.reading_status,
    readingNote: paper.reading_note,
    proposedRecommendationTier: paper.proposed_recommendation_tier,
    recommendationTier: paper.recommendation_tier,
    readMinutes: paper.read_minutes,
    readDepth: paper.read_depth,
    problemZh: paper.problem_zh,
    problemEn: paper.problem_en,
    methodZh: paper.method_zh,
    methodEn: paper.method_en,
    contributionZh: paper.contribution_zh,
    contributionEn: paper.contribution_en,
    limitationsZh: paper.limitations_zh,
    limitationsEn: paper.limitations_en,
    readingFocusZh: paper.reading_focus_zh,
    readingFocusEn: paper.reading_focus_en,
    researchQuestionsZh: parseVenues(paper.research_questions_zh),
    researchQuestionsEn: parseVenues(paper.research_questions_en),
    researchProblemId: paper.research_problem_id,
    problemFitScore: paper.problem_fit_score,
    uncertaintyReductionScore: paper.uncertainty_reduction_score,
    actionabilityScore: paper.actionability_score,
    researchProblemImpactZh: paper.research_problem_impact_zh,
    researchProblemImpactEn: paper.research_problem_impact_en,
    researchDecisionZh: paper.research_decision_zh,
    researchDecisionEn: paper.research_decision_en,
    verificationStatus: paper.verification_status,
    verificationCoverageScore: paper.verification_coverage_score,
    verificationPhase: monitorVerificationPhase(paper.verification_status, paper.verification_json),
    trackId: paper.track_id || null,
    qualityStage: paper.quality_stage === "reviewed" && paper.screening_reason.includes(ABSTRACT_BLOCK_REASON) ? "awaiting_evidence" : paper.quality_stage,
    ...(originKind && paper.discovery_route_id && sourceLabels ? {
      discoveryOrigin: {
        kind: originKind,
        trackId: paper.discovery_route_id,
        trackTitleZh: paper.discovery_track_title_zh,
        trackTitleEn: paper.discovery_track_title_en,
        sourceLabelZh: sourceLabels.zh,
        sourceLabelEn: sourceLabels.en,
        impactZh: paper.discovery_route_impact_zh,
        impactEn: paper.discovery_route_impact_en,
      },
      discoveryType,
      discoveryTrack: {
        id: paper.discovery_route_id,
        titleZh: paper.discovery_track_title_zh,
        titleEn: paper.discovery_track_title_en,
      },
    } : {}),
  };
}

export const LIBRARY_PAPER_SELECT = `SELECT p.id, p.canonical_id, p.doi, p.title, p.authors, p.venue, p.url, p.published_at, p.horizon,
       p.source AS discovery_provider,
       COALESCE((SELECT group_concat(DISTINCT candidate_source.channel) FROM monitor_candidate_sources candidate_source
        WHERE candidate_source.space_id = p.space_id AND candidate_source.paper_id = p.id), '') AS discovery_channels,
       COALESCE((SELECT coverage.query_text FROM monitor_candidate_sources cs
        JOIN monitor_discovery_coverage coverage ON coverage.space_id=cs.space_id AND coverage.source_key=cs.source_key AND coverage.query_key=cs.query_key
        WHERE cs.space_id=p.space_id AND cs.paper_id=p.id AND cs.channel='citation'
        ORDER BY coverage.last_scanned_at DESC LIMIT 1),'') AS citation_origin,
       p.citation_count, p.relevance_score, p.discovered_at, i.last_recommended_at, COALESCE(i.abstract_text, '') AS abstract_text,
       COALESCE(i.summary_zh, '') AS summary_zh, COALESCE(i.summary_en, '') AS summary_en,
       COALESCE(i.why_read_zh, '') AS why_read_zh, COALESCE(i.why_read_en, '') AS why_read_en,
       COALESCE(i.quality_score, 0) AS quality_score, COALESCE(i.priority_venue, 0) AS priority_venue,
       COALESCE(i.analysis_source, 'metadata') AS analysis_source, COALESCE(i.analysis_model, '') AS analysis_model,
       COALESCE(i.screening_reason, '') AS screening_reason,
       COALESCE(i.llm_recommended, 0) AS llm_recommended, COALESCE(i.ever_recommended, 0) AS ever_recommended,
       MAX(COALESCE(i.llm_relevance_score, 0), COALESCE((
         SELECT MAX(history.relevance_score) FROM recommendation_audit_events history
         WHERE history.space_id = p.space_id AND history.paper_id = p.id
          AND (history.recommended = 1 OR history.decision = 'verification_pending'
           OR (history.verification_status = 'degraded' AND (
             lower(history.screening_reason) LIKE '%timeout%' OR lower(history.screening_reason) LIKE '%aborted%'
             OR lower(history.screening_reason) LIKE '%draft is empty%' OR lower(history.screening_reason) LIKE '%empty draft%'
             OR lower(history.screening_reason) LIKE '%no populated substantive fields%'
             OR lower(history.screening_reason) LIKE '%draft incomplete%'
           )))
       ), 0)) AS llm_relevance_score,
       COALESCE(i.proposed_recommendation_tier, i.recommendation_tier, 'browse') AS proposed_recommendation_tier,
       COALESCE(i.proposed_recommendation_tier, i.recommendation_tier, 'browse') AS recommendation_tier, COALESCE(i.read_minutes, 12) AS read_minutes,
       COALESCE(i.read_depth, 'focused') AS read_depth, COALESCE(i.problem_zh, '') AS problem_zh,
       COALESCE(i.problem_en, '') AS problem_en, COALESCE(i.method_zh, '') AS method_zh,
       COALESCE(i.method_en, '') AS method_en, COALESCE(i.contribution_zh, '') AS contribution_zh,
       COALESCE(i.contribution_en, '') AS contribution_en, COALESCE(i.limitations_zh, '') AS limitations_zh,
       COALESCE(i.limitations_en, '') AS limitations_en, COALESCE(i.reading_focus_zh, '') AS reading_focus_zh,
       COALESCE(i.reading_focus_en, '') AS reading_focus_en, COALESCE(i.research_questions_zh, '[]') AS research_questions_zh,
       COALESCE(i.research_questions_en, '[]') AS research_questions_en,
       COALESCE(i.research_problem_id, '') AS research_problem_id,
       COALESCE(i.problem_fit_score, 0) AS problem_fit_score,
       COALESCE(i.uncertainty_reduction_score, 0) AS uncertainty_reduction_score,
       COALESCE(i.actionability_score, 0) AS actionability_score,
       COALESCE(i.research_problem_impact_zh, '') AS research_problem_impact_zh,
       COALESCE(i.research_problem_impact_en, '') AS research_problem_impact_en,
       COALESCE(i.research_decision_zh, '') AS research_decision_zh,
       COALESCE(i.research_decision_en, '') AS research_decision_en,
       COALESCE(i.verification_status, 'not_required') AS verification_status,
       COALESCE(i.verification_coverage_score, 0) AS verification_coverage_score,
       COALESCE(i.verification_json, '{}') AS verification_json,
       COALESCE((SELECT tp.track_id FROM research_track_papers tp
         WHERE tp.space_id = p.space_id AND tp.canonical_id = p.canonical_id AND tp.curation_status = 'active'
         ORDER BY tp.position LIMIT 1),
         (SELECT ep.track_id FROM research_map_evidence_proposals ep
          WHERE ep.space_id = p.space_id AND ep.paper_id = p.id AND ep.status IN ('pending', 'confirmed')
          ORDER BY CASE ep.status WHEN 'confirmed' THEN 0 ELSE 1 END, ep.updated_at DESC LIMIT 1), '') AS track_id,
       COALESCE(audit_route_origin.source_key, fallback_route_origin.source_key, '') AS discovery_source_key,
       COALESCE(audit_route_origin.route_id, fallback_route_origin.route_id, '') AS discovery_route_id,
       COALESCE(route_track.interaction_score,
         (SELECT t.interaction_score FROM research_track_papers tp JOIN research_tracks t ON t.id = tp.track_id AND t.space_id = tp.space_id
          WHERE tp.space_id = p.space_id AND tp.canonical_id = p.canonical_id AND tp.curation_status = 'active' ORDER BY tp.position LIMIT 1), 0)
       + COALESCE((
         SELECT MIN(18, COALESCE(SUM(event.weight), 0)) FROM paper_engagement_events event
         WHERE event.space_id = p.space_id AND event.occurred_at >= datetime('now', '-90 days')
          AND event.route_id = COALESCE(audit_route_origin.route_id, fallback_route_origin.route_id,
            (SELECT tp.track_id FROM research_track_papers tp
             WHERE tp.space_id = p.space_id AND tp.canonical_id = p.canonical_id AND tp.curation_status = 'active' ORDER BY tp.position LIMIT 1))
          AND NOT EXISTS (
            SELECT 1 FROM research_preference_signals disabled
            WHERE disabled.space_id = event.space_id AND disabled.source_type = 'passive_engagement'
             AND disabled.source_id = event.route_id AND disabled.active = 0
          )
       ), 0) AS discovery_route_interaction,
       COALESCE(route_track.title_zh, '') AS discovery_track_title_zh,
       COALESCE(route_track.title_en, '') AS discovery_track_title_en,
       COALESCE(
        (SELECT proposal.rationale_zh FROM research_map_evidence_proposals proposal
         WHERE proposal.space_id = p.space_id AND proposal.paper_id = p.id
          AND proposal.track_id = COALESCE(audit_route_origin.route_id, fallback_route_origin.route_id)
          AND proposal.status IN ('pending', 'confirmed')
         ORDER BY CASE proposal.status WHEN 'confirmed' THEN 0 ELSE 1 END, proposal.updated_at DESC LIMIT 1),
        (SELECT route_paper.rationale_zh FROM research_track_papers route_paper
         WHERE route_paper.space_id = p.space_id AND route_paper.canonical_id = p.canonical_id
          AND route_paper.curation_status = 'active'
          AND route_paper.track_id = COALESCE(audit_route_origin.route_id, fallback_route_origin.route_id)
         ORDER BY route_paper.position LIMIT 1), '') AS discovery_route_impact_zh,
       COALESCE(
        (SELECT proposal.rationale_en FROM research_map_evidence_proposals proposal
         WHERE proposal.space_id = p.space_id AND proposal.paper_id = p.id
          AND proposal.track_id = COALESCE(audit_route_origin.route_id, fallback_route_origin.route_id)
          AND proposal.status IN ('pending', 'confirmed')
         ORDER BY CASE proposal.status WHEN 'confirmed' THEN 0 ELSE 1 END, proposal.updated_at DESC LIMIT 1),
        (SELECT route_paper.rationale_en FROM research_track_papers route_paper
         WHERE route_paper.space_id = p.space_id AND route_paper.canonical_id = p.canonical_id
          AND route_paper.curation_status = 'active'
          AND route_paper.track_id = COALESCE(audit_route_origin.route_id, fallback_route_origin.route_id)
         ORDER BY route_paper.position LIMIT 1), '') AS discovery_route_impact_en,
       CASE
        WHEN i.llm_recommended = 1 AND i.analysis_source = 'deepseek' THEN 'recommended'
        WHEN i.ever_recommended = 1 AND i.analysis_source = 'manual_editorial' AND i.verification_status = 'verified' THEN 'recommended'
        WHEN EXISTS (
          SELECT 1 FROM recommendation_audit_events history
          WHERE history.space_id = p.space_id AND history.paper_id = p.id
           AND history.id = (SELECT latest.id FROM recommendation_audit_events latest
             WHERE latest.space_id = p.space_id AND latest.paper_id = p.id
             ORDER BY datetime(latest.reviewed_at) DESC, latest.rowid DESC LIMIT 1)
           AND history.relevance_score >= 72 AND history.quality_score >= 70
           AND (history.decision = 'verification_pending'
            OR (history.verification_status = 'degraded' AND (
              lower(history.screening_reason) LIKE '%timeout%' OR lower(history.screening_reason) LIKE '%aborted%'
              OR lower(history.screening_reason) LIKE '%draft is empty%' OR lower(history.screening_reason) LIKE '%empty draft%'
              OR lower(history.screening_reason) LIKE '%no populated substantive fields%'
              OR lower(history.screening_reason) LIKE '%draft incomplete%'
            )))
        ) THEN 'reviewing'
        WHEN i.analysis_source = 'deepseek_verification_pending' THEN 'reviewing'
        WHEN i.analysis_source = 'deepseek_screened'
          OR (i.analysis_source = 'deepseek_rejected' AND i.verification_status = 'degraded' AND (
            lower(i.screening_reason) LIKE '%timeout%' OR lower(i.screening_reason) LIKE '%aborted%'
            OR lower(i.screening_reason) LIKE '%temporarily unavailable%'
          )) THEN 'queued'
        WHEN i.analysis_source LIKE 'deepseek%' OR EXISTS (
          SELECT 1 FROM recommendation_audit_events review
          WHERE review.space_id = p.space_id AND review.paper_id = p.id AND review.is_paper = 1
        ) THEN 'reviewed'
        ELSE 'discovered'
       END AS quality_stage,
       COALESCE(d.show_count, 0) AS show_count, d.first_shown_at, d.last_shown_at, d.opened_at, d.snoozed_until,
       COALESCE(f.saved, 0) AS saved, f.feedback, f.reason_code AS feedback_reason_code, COALESCE(f.note,'') AS feedback_note, r.started_at AS reading_started_at,r.completed_at AS reading_completed_at,r.updated_at AS reading_updated_at, COALESCE(r.status, 'unread') AS reading_status,
       COALESCE(r.note, '') AS reading_note
       FROM monitored_papers p LEFT JOIN paper_insights i ON i.paper_id = p.id AND i.space_id=p.space_id
       LEFT JOIN paper_delivery_state d ON d.paper_id = p.id AND d.space_id = p.space_id
       LEFT JOIN paper_feedback f ON f.paper_id = p.id AND f.space_id = p.space_id
       LEFT JOIN paper_reading_progress r ON r.paper_id = p.id AND r.space_id = p.space_id
       LEFT JOIN ${LATEST_AUDIT_ROUTE_ORIGIN_SUBQUERY} audit_route_origin
        ON audit_route_origin.space_id = p.space_id AND audit_route_origin.paper_id = p.id
       LEFT JOIN ${PRE_REVIEW_ROUTE_ORIGIN_SUBQUERY} fallback_route_origin
        ON fallback_route_origin.space_id = p.space_id AND fallback_route_origin.paper_id = p.id
       LEFT JOIN research_tracks route_track
        ON route_track.id = COALESCE(audit_route_origin.route_id, fallback_route_origin.route_id)
        AND route_track.space_id = p.space_id`;


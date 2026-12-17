"use client";
import { type ReactNode, Suspense, useState } from "react";
import { WorkspacePanelBoundary } from "./workspace-panel-boundary";
import { MathText } from "./math-text";
import { InterfaceIcon, type InterfaceIconName } from "./interface-icon";
import { SynthesisReading } from "./synthesis-reading";
import { SynthesisPreparation } from "./synthesis-preparation";
import { SectionNavigation } from "./section-navigation";
import { DraftRecovery } from "./draft-recovery";
import { copy } from "./research-app-copy";
import { writeSessionDraft } from "../../lib/session-draft";
import { workspaceFetch as fetch } from "../../lib/workspace-request";
import { researchRouteLearningSignal, researchRouteOperationalStatus, type ResearchDirectionRole, type ResearchMapState, type ResearchRouteAttentionKind, type ResearchTrack, type ResearchTrackPaper } from "../../lib/research-map";
import { routeDiscoveryPresentation } from "../../lib/discovery-archive-semantics.mjs";
import { shouldReclaimMonitorLease } from "../../lib/monitor-follower-control.mjs";
import { modelConnectionFailureState } from "../../lib/model-connection-state";
import type { ExplorationBranch, Locale, Localized, MonitorPaper, MonitorState, MonitorStatus, PaperNetworkBuildPhase, ResearchProblemAction, ResearchProblemAssessment, ResearchProblemStage, ResearchProblemState, ResearchSynthesis, ResearchSynthesisSource, ResearchSynthesisStatement, RouteDiscoveryKind, RouteDiscoveryType } from "./research-app-types";

export function DeferredWorkspacePanel({ locale, children, loadingLabel }: { locale: "zh" | "en"; children: ReactNode; loadingLabel?: string }) {
  return <WorkspacePanelBoundary locale={locale}><Suspense fallback={<section className="pi-deferred-surface" role="status"><span aria-hidden="true">◌</span>{loadingLabel ?? (locale === "zh" ? "正在载入工作区…" : "Loading workspace…")}</section>}>{children}</Suspense></WorkspacePanelBoundary>;
}


export function initials(value: string) {
  return value.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase();
}

export function defaultSpaceName(name: string, locale: Locale) {
  if (locale === "en") return name;
  const names: Record<string, string> = {
    "Information Theory": "信息论",
    "Applied Mathematics": "应用数学",
    "ML Reading": "机器学习阅读",
  };
  return names[name] || name;
}

export function formatMonitorDate(value: string | null, locale: Locale) {
  if (!value) return copy[locale].neverScanned;
  return new Intl.DateTimeFormat(locale === "zh" ? "zh-CN" : "en", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

export function formatPaperDate(value: string | null, locale: Locale) {
  if (!value) return locale === "zh" ? "日期未提供" : "Date unavailable";
  return new Intl.DateTimeFormat(locale === "zh" ? "zh-CN" : "en", {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(new Date(value));
}

export function formatTodayDate(locale: Locale) {
  return new Intl.DateTimeFormat(locale === "zh" ? "zh-CN" : "en", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "long",
    day: "numeric",
    weekday: "long",
  }).format(new Date());
}

export function formatNotificationTime(value: string, locale: Locale) {
  const timestamp = new Date(value).getTime();
  const elapsedMinutes = Math.max(0, Math.floor((Date.now() - timestamp) / 60_000));
  if (elapsedMinutes < 1) return locale === "zh" ? "刚刚" : "Just now";
  if (elapsedMinutes < 60) return locale === "zh" ? `${elapsedMinutes} 分钟前` : `${elapsedMinutes}m ago`;
  if (elapsedMinutes < 24 * 60) return locale === "zh" ? `${Math.floor(elapsedMinutes / 60)} 小时前` : `${Math.floor(elapsedMinutes / 60)}h ago`;
  return formatMonitorDate(value, locale);
}

export function notificationActionLabel(kind: string, locale: Locale) {
  if (kind === "must_read") return locale === "zh" ? "开始阅读" : "Start reading";
  if (kind === "route_change") return locale === "zh" ? "查看地图" : "Open map";
  if (kind === "weekly_review") return locale === "zh" ? "查看回顾" : "Open review";
  return locale === "zh" ? "立即处理" : "Open";
}

export function directionRoleLabel(role: ResearchDirectionRole, locale: Locale) {
  const labels: Record<ResearchDirectionRole, Localized> = {
    core: { zh: "主攻", en: "Core" },
    support: { zh: "辅助", en: "Support" },
    explore: { zh: "探索", en: "Explore" },
  };
  return labels[role][locale];
}

export function confirmedRouteEvidenceCount(track: ResearchTrack) {
  return (track as ResearchTrack & { confirmedEvidenceCount?: number }).confirmedEvidenceCount ?? track.papers.length;
}

export type RouteQualityPipeline = {
  queued: number;
  reviewing: number;
  recommended: number;
  hasCounts: boolean;
  lastQueuedAt: string | null;
};

export function routeQualityPipeline(track: ResearchTrack): RouteQualityPipeline {
  const value = track as ResearchTrack & {
    queuedForReviewCount?: number;
    reviewingForReviewCount?: number;
    recommendedCandidateCount?: number;
    lastQueuedAt?: string | null;
  };
  return {
    queued: Math.max(0, value.queuedForReviewCount ?? 0),
    reviewing: Math.max(0, value.reviewingForReviewCount ?? 0),
    recommended: Math.max(0, value.recommendedCandidateCount ?? 0),
    hasCounts: [value.queuedForReviewCount, value.reviewingForReviewCount, value.recommendedCandidateCount].some((count) => typeof count === "number"),
    lastQueuedAt: value.lastQueuedAt || null,
  };
}

export function routeDiscoveryKindLabel(paper: MonitorPaper, locale: Locale) {
  const labels: Record<RouteDiscoveryKind | RouteDiscoveryType, Localized> = {
    route_foundation: { zh: "奠基文献", en: "Foundation" },
    route_milestone: { zh: "里程碑", en: "Milestone" },
    route_frontier: { zh: "前沿进展", en: "Frontier" },
    route_gap: { zh: "证据缺口", en: "Evidence gap" },
    route_synthesis: { zh: "研究综合", en: "Research synthesis" },
    route_network: { zh: "引用网络", en: "Citation network" },
    route_version_shadow: { zh: "上一版路线对照", en: "Prior-version control" },
    route_learning: { zh: "学习路径补证", en: "Learning evidence" },
    route_classic: { zh: "经典文献补证", en: "Classical evidence" },
    route_search: { zh: "路线定向检索", en: "Route search" },
    gap: { zh: "证据缺口", en: "Evidence gap" },
    synthesis: { zh: "研究综合", en: "Research synthesis" },
    citation_network: { zh: "引用网络", en: "Citation network" },
  };
  const originLabel = locale === "zh" ? paper.discoveryOrigin?.sourceLabelZh : paper.discoveryOrigin?.sourceLabelEn;
  const kind = paper.discoveryOrigin?.kind || paper.discoveryType;
  return kind ? labels[kind][locale] : originLabel?.trim() || (locale === "zh" ? "路线发现" : "Route discovery");
}

export function monitorPaperRouteDiscovery(paper: MonitorPaper, locale: Locale) {
  const origin = paper.discoveryOrigin;
  const track = paper.discoveryTrack;
  if (!origin && !(track && paper.discoveryType)) return null;
  const title = locale === "zh"
    ? (origin?.trackTitleZh || track?.titleZh)
    : (origin?.trackTitleEn || track?.titleEn);
  if (!title) return null;
  const source = locale === "zh" ? origin?.sourceLabelZh : origin?.sourceLabelEn;
  const impact = locale === "zh" ? origin?.impactZh : origin?.impactEn;
  return { title, kind: routeDiscoveryKindLabel(paper, locale), source: source || (locale === "zh" ? "研究路线供稿" : "Research-route lead"), impact: impact?.trim() || "" };
}

export function RouteImpactNote({ paper, locale, detail = false }: { paper: MonitorPaper; locale: Locale; detail?: boolean }) {
  const discovery = monitorPaperRouteDiscovery(paper, locale);
  if (!discovery?.impact) return null;
  const presentation = routeDiscoveryPresentation(paper.qualityStage, locale);
  return <section className={detail ? "v2-content-section v2-route-impact-note detail" : "v2-route-impact-note"}>
    <strong><MathText inline>{presentation.impactHeading}</MathText> “<MathText inline>{discovery.title}</MathText>”</strong>
    <p>{discovery.impact}</p>
    <small>{presentation.impactFooter}</small>
  </section>;
}

export function recommendationVerificationLabel(paper: MonitorPaper, locale: Locale) {
  return paper.verificationStatus === "verified"
    ? (locale === "zh" ? "推荐内容已核验" : "Recommendation verified")
    : paper.verificationStatus === "revised"
      ? (locale === "zh" ? "核验后已修订" : "Verified and revised") : "";
}

export function RecommendationVerificationBadge({ paper, locale }: { paper: MonitorPaper; locale: Locale }) {
  const verificationLabel = recommendationVerificationLabel(paper, locale);
  return verificationLabel ? <span className={`v2-verification-badge ${paper.verificationStatus}`} title={locale === "zh" ? `关键表述证据覆盖 ${paper.verificationCoverageScore}%` : `${paper.verificationCoverageScore}% evidence coverage for substantive statements`}><i />{verificationLabel}</span> : null;
}

export function recommendationAuditPhaseLabel(paper: MonitorPaper, locale: Locale) {
  if (paper.verificationPhase === "awaiting_correction") return locale === "zh" ? "正在核对并修正" : "Checking and correcting";
  return locale === "zh" ? "正在核对" : "Checking evidence";
}

export function RecommendationSources({ paper, locale, children }: { paper: MonitorPaper; locale: Locale; children: ReactNode }) {
  const zh = locale === "zh";
  const discovery = monitorPaperRouteDiscovery(paper, locale);
  const sources = paper.discoverySources || [];
  const labels = (citation: boolean) => [...new Set(sources
    .filter(source => (source.key === "citation") === citation)
    .map(source => (zh ? source.labelZh : source.labelEn)?.trim()).filter(Boolean))];
  const channels = labels(false);
  const citations = labels(true);
  const verification = recommendationVerificationLabel(paper, locale);
  const hasDetails = discovery || channels.length > 0 || citations.length > 0 || verification;
  return <details className="pi-recommendation-sources">
    <summary>
      <span className="pi-recommendation-sources-arrow" aria-hidden="true" />
      <span>{hasDetails ? (zh ? "来源与评审" : "Sources & review") : (zh ? "推荐相关信息" : "Recommendation context")}</span>
      {verification && <span className="pi-recommendation-sources-status"><InterfaceIcon name="check" />
        {paper.verificationStatus === "revised" ? (zh ? "已核验修订" : "Verified and revised") : (zh ? "已核验" : "Verified")}
      </span>}
    </summary>
    <div className="pi-recommendation-sources-body">
      {hasDetails && <dl>
        {(discovery || channels.length > 0) && <div><dt>{zh ? "发现来源" : "Discovery"}</dt>
          <dd>
            {discovery && <div className="pi-recommendation-origin"><strong>{discovery.kind}</strong><span><MathText inline>{discovery.title}</MathText></span></div>}
            {channels.length > 0 && <div className={discovery ? "pi-recommendation-source-note" : undefined}>{channels.join(zh ? "、" : ", ")}</div>}
          </dd>
        </div>}
        {citations.length > 0 && <div><dt>{zh ? "引用关系" : "Citation links"}</dt>
          <dd><ul>{citations.map(label => <li key={label}><MathText inline>{label}</MathText></li>)}</ul></dd>
        </div>}
        {verification && <div><dt>{zh ? "内容核验" : "Verification"}</dt>
          <dd><div className="pi-recommendation-verification"><span>{verification}</span>
            {paper.verificationCoverageScore > 0 && <span className="pi-recommendation-source-note">
              {zh ? `关键表述证据覆盖 ${paper.verificationCoverageScore}%` : `${paper.verificationCoverageScore}% evidence coverage for key statements`}
            </span>}
          </div></dd>
        </div>}
      </dl>}
      {children}
    </div>
  </details>;
}

export function monitorPaperHorizonLabel(paper: MonitorPaper, locale: Locale) {
  if (paper.discoveryOrigin?.kind === "route_foundation") {
    return locale === "zh" ? "历史奠基文献" : "Historical foundation";
  }
  if (paper.horizon === "days") return locale === "zh" ? "近 14 天" : "Past 14 days";
  if (paper.horizon === "months") return locale === "zh" ? "近 6 个月" : "Past 6 months";
  if (paper.horizon === "years") return locale === "zh" ? "近 5 年" : "Past 5 years";
  return "";
}

export function RouteOperationalBadge({ track, locale }: { track: ResearchTrack; locale: Locale }) {
  const status = researchRouteOperationalStatus(track);
  const labels = {
    paused: { zh: "已暂停自动发现", en: "Automatic discovery paused" },
    retryable: { zh: "等待可靠来源补齐", en: "Awaiting source recovery" },
    degraded: { zh: "部分可用，保留现有证据", en: "Partially available; evidence retained" },
    learning: { zh: "质量队列与路线学习中", en: "Quality review and route learning" },
    healthy: { zh: "持续供稿", en: "Continuously supplying" },
    scheduled: { zh: "等待下一轮", en: "Scheduled for next cycle" },
  } satisfies Record<ReturnType<typeof researchRouteOperationalStatus>, Localized>;
  return <span className={`v2-route-operational ${status}`}><i />{labels[status][locale]}</span>;
}

export function RoutePipelineFunnel({ track, locale }: { track: ResearchTrack; locale: Locale }) {
  const pipeline = routeQualityPipeline(track);
  const stages = [
    { key: "discovered", label: locale === "zh" ? "发现" : "Found", count: track.discoveryEffect.discoveredCount },
    { key: "queue", label: locale === "zh" ? "队列中" : "In queue", count: pipeline.queued + pipeline.reviewing },
    { key: "reviewed", label: locale === "zh" ? "已深评" : "Reviewed", count: track.discoveryEffect.deepReviewedCount },
    { key: "recommended", label: locale === "zh" ? "已推荐" : "Recommended", count: track.discoveryEffect.recommendedCount },
    { key: "confirmed", label: locale === "zh" ? "已确认" : "Confirmed", count: confirmedRouteEvidenceCount(track) },
  ];
  return <div className="v2-route-pipeline" aria-label={locale === "zh" ? "本路线发现到正式证据漏斗" : "This route's discovery-to-evidence funnel"}>{stages.map((stage, index) => <span className={stage.key} key={stage.key}><small>{String(index + 1).padStart(2, "0")} · {stage.label}</small><strong>{stage.count}</strong>{index < stages.length - 1 && <i>→</i>}</span>)}</div>;
}

export function RouteLearningNote({ track, locale }: { track: ResearchTrack; locale: Locale }) {
  const signal = researchRouteLearningSignal(track);
  const copy = {
    paused: { zh: "自动扫描已停；历史节点、候选和反馈全部保留，恢复后继续参与排序。", en: "Automatic scans are stopped. Historical nodes, candidates, and feedback remain and rejoin ranking after resume." },
    reinforcing: { zh: "已有接受或完成阅读的结果作为正向证据，正在参与这条路线下一轮检索排序。", en: "Accepted or completed-reading outcomes now provide positive evidence for this route's next query ranking." },
    awaiting_feedback: { zh: "通过质量评估的论文正在等待路线核对。依据充分的直接相关论文会自动收录。", en: "Papers passed quality review and await a route check. Directly relevant papers with sufficient evidence are added automatically." },
    rebalancing: { zh: "多篇候选进入深评但尚未通过，下一轮会降低相似低产分支，同时保留有限探索。", en: "Several candidates reached deep review without passing, so similar low-yield branches are down-ranked while bounded exploration remains." },
    observing: { zh: "已有发现或候选进入质量流程；样本尚少，当前保持中性探索。", en: "Discoveries have entered the quality flow; the sample is still small, so exploration remains neutral." },
    neutral: { zh: "还没有足够结果改变路线预算；下一轮按当前主攻、辅助或探索定位运行。", en: "There are not enough outcomes to change route budget; the next cycle follows its current core, support, or explore role." },
  } satisfies Record<ReturnType<typeof researchRouteLearningSignal>, Localized>;
  return <p className={`v2-route-learning-note ${signal}`}><InterfaceIcon name="route" /><strong>{locale === "zh" ? "路线学习" : "Route learning"}</strong><small>{copy[signal][locale]}</small></p>;
}

export function ResearchGapDiscoveryStatus({ track, locale }: { track: ResearchTrack; locale: Locale }) {
  const job = track.gapDiscovery;
  const status = job?.status || "pending";
  const title = !job
    ? (locale === "zh" ? "等待后台补证" : "Waiting for background discovery")
    : status === "running"
      ? (locale === "zh" ? "正在查找缺失文献" : "Finding missing papers")
      : status === "retryable"
        ? job?.reason === "no_candidates"
          ? (locale === "zh" ? "本轮未找到候选，正在扩大范围" : "No candidates yet; broadening the search")
          : (locale === "zh" ? "来源暂不可用，任务已保留" : "Sources are unavailable; the task is retained")
        : status === "ready"
          ? job.queuedCount > 0
            ? (locale === "zh" ? `${job.queuedCount} 篇候选已进入质量评估` : `${job.queuedCount} candidates entered quality review`)
            : (locale === "zh" ? "本轮补证完成，暂未新增候选" : "Evidence search finished with no new candidates")
          : status === "empty"
            ? (locale === "zh" ? "已完成多轮检索，暂未找到合格候选" : "Multiple searches completed without a qualified candidate")
          : status === "degraded"
            ? (locale === "zh" ? "来源持续不可用，可稍后重试" : "Sources remain unavailable; retry later")
            : status === "superseded"
              ? (locale === "zh" ? "研究判断已更新，旧任务已停止" : "The research judgment changed; the old task stopped")
              : (locale === "zh" ? "已排入后台补证" : "Queued for background discovery");
  const detail = job?.status === "retryable" && job.nextRetryAt
    ? (locale === "zh" ? `${formatNotificationTime(job.nextRetryAt, locale)} 后重试` : `Retry after ${formatNotificationTime(job.nextRetryAt, locale)}`)
    : job?.status === "running"
      ? (locale === "zh" ? `第 ${job.attemptCount} 次尝试` : `Attempt ${job.attemptCount}`)
      : job?.updatedAt
        ? formatNotificationTime(job.updatedAt, locale)
        : (locale === "zh" ? "无需手动操作" : "No action required");
  return <div className={`v2-gap-discovery-status ${status}`} role="status"><i /><span><strong>{title}</strong><small>{detail}</small></span></div>;
}

export function RoutePortfolioOverview({ attentionKind, attentionTrack, locale, onAction, secondaryAction }: {
  attentionKind: ResearchRouteAttentionKind;
  attentionTrack: ResearchTrack; locale: Locale; onAction: () => void; secondaryAction?: ReactNode;
}) {
  const zh = locale === "zh";
  const reading = attentionKind === "read_material";
  const recommended = attentionKind === "today" || attentionKind === "confirm_evidence";
  const actionLabel = recommended ? (zh ? "查看推荐" : "View recommendations")
    : reading ? (zh ? "查看路线材料" : "Explore materials")
    : (zh ? "了解路线" : "Explore route");
  const body = recommended ? (zh ? "从推荐理由和摘要开始，选一篇阅读。" : "Use the rationale and abstract to choose a paper.")
    : reading ? (zh ? `已有 ${attentionTrack.papers.length} 篇材料，可对照方法和证据。` : `Compare methods and evidence across ${attentionTrack.papers.length} collected papers.`)
    : (zh ? "查看研究范围与参考材料。" : "Review the research scope and reference material.");

  return <section className="pi-route-next" aria-label={zh ? "下一步研究" : "Next research action"}>
    <div className="pi-route-next-main">
      <span className="pi-route-next-icon"><InterfaceIcon name={recommended || reading ? "reading" : "route"} /></span>
      <div className="pi-route-next-content">
        <h2><MathText inline>{zh ? attentionTrack.titleZh : attentionTrack.titleEn}</MathText></h2>
        <p>{body}</p>
      </div>
    </div>
    <div className="pi-route-next-controls">
      <button type="button" className="pi-route-next-primary" onClick={onAction}>{actionLabel}<span aria-hidden="true">→</span></button>
      {secondaryAction}
    </div>
  </section>;
}

export function RouteDiscoveryLoop({ track, locale }: { track: ResearchTrack; locale: Locale }) {
  const effect = track.discoveryEffect;
  const taskLabels = {
    frontier: locale === "zh" ? "前沿追踪" : "Frontier",
    foundation: locale === "zh" ? "奠基补齐" : "Foundations",
    gap: locale === "zh" ? "证据缺口" : "Evidence gaps",
    network: locale === "zh" ? "引用网络" : "Citation network",
  };
  const tasks = (Object.keys(taskLabels) as Array<keyof typeof taskLabels>).map((key) => ({ key, label: taskLabels[key], ...effect.tasks[key] }));
  return <section className={`v2-route-discovery-loop ${track.monitoringStatus}`}>
    <header><div><small>{locale === "zh" ? "路线自动供稿" : "AUTOMATIC ROUTE DISCOVERY"}</small><strong>{track.monitoringStatus === "paused" ? (locale === "zh" ? "自动发现已暂停，历史与队列继续保留" : "Automatic discovery is paused; history and queue remain") : (locale === "zh" ? "四条发现通道共同服务今日推荐" : "Four discovery channels feed Today's recommendations")}</strong></div><RouteOperationalBadge track={track} locale={locale} />{effect.lastScannedAt && <time>{locale === "zh" ? "最近扫描 " : "Last scan "}{formatNotificationTime(effect.lastScannedAt, locale)}</time>}</header>
    <div className="v2-route-discovery-tasks">{tasks.map((task) => <span className={task.status} key={task.key}><i /> <strong>{task.label}</strong><small>{task.attempts > 0 ? (locale === "zh" ? `${task.attempts} 轮` : `${task.attempts} runs`) : (locale === "zh" ? "下轮启用" : "Starts next scan")}</small></span>)}</div>
    <RoutePipelineFunnel track={track} locale={locale} />
    <dl><div><dt>{locale === "zh" ? "路线发现" : "Discovered"}</dt><dd>{effect.discoveredCount}</dd></div><div><dt>{locale === "zh" ? "进入深评" : "Deep reviewed"}</dt><dd>{effect.deepReviewedCount}<small>{effect.discoveredCount ? `${effect.deepReviewRate}%` : "—"}</small></dd></div><div><dt>{locale === "zh" ? "推到今日" : "Recommended"}</dt><dd>{effect.recommendedCount}<small>{effect.deepReviewedCount ? `${effect.recommendationRate}%` : "—"}</small></dd></div><div><dt>{locale === "zh" ? "你已接受" : "Accepted"}</dt><dd>{effect.acceptedCount}<small>{effect.recommendedCount ? `${effect.acceptanceRate}%` : "—"}</small></dd></div></dl>
    <RouteLearningNote track={track} locale={locale} />
    <footer><span>{locale === "zh" ? "你的“适合 / 不相关 / 已掌握 / 稍后”会分别调整这条路线和四类发现通道的下一轮预算。" : "Useful, not relevant, mastered, and later feedback separately tune this route and its four channel budgets."}</span>{track.monitoringStatus !== "paused" && effect.staleDays !== null && effect.staleDays >= 7 && <b>{locale === "zh" ? `${effect.staleDays} 天未获得新扫描，下一轮优先补充` : `No new scan for ${effect.staleDays} days; prioritized next`}</b>}</footer>
  </section>;
}

export function routeManagementNeedsAttention(track: ResearchTrack) {
  const operational = researchRouteOperationalStatus(track);
  return Boolean((track.routeRevisions || []).some((revision) => revision.status === "proposed") || track.monitoringStatus === "paused" || ["retryable", "degraded"].includes(operational));
}

export function RouteManagementDrawer({ track, locale, children }: { track: ResearchTrack; locale: Locale; children: ReactNode }) {
  const proposed = (track.routeRevisions || []).find((revision) => revision.status === "proposed") || null;
  const currentFormal = (track.routeRevisions || []).find((revision) => revision.status === "confirmed") || null;
  const operational = researchRouteOperationalStatus(track);
  const needsAttention = routeManagementNeedsAttention(track);
  const [open, setOpen] = useState(Boolean(proposed || track.monitoringStatus === "paused"));
  const summary = proposed
    ? (locale === "zh" ? `v${proposed.version} 路线提案等待确认` : `Route proposal v${proposed.version} awaits confirmation`)
    : track.monitoringStatus === "paused"
      ? (locale === "zh" ? "路线已暂停；历史和已保存结果仍保留" : "Route paused; history and saved results remain available")
      : ["retryable", "degraded"].includes(operational)
        ? (locale === "zh" ? "来源或模型阶段需要恢复，已有结果仍保留" : "A source or model stage needs recovery; existing results are retained")
        : (locale === "zh" ? "低频设置与运行记录，不影响当前研究工作" : "Low-frequency controls and run history, separate from current research work");
  return <details className={`v2-route-management ${needsAttention ? "attention" : ""}`} open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
    <summary><span><small>{locale === "zh" ? "路线管理" : "ROUTE MANAGEMENT"}</small><strong>{locale === "zh" ? "定位、运行与版本" : "Role, operations, and versions"}</strong><p><MathText>{summary}</MathText></p></span><div><em>{directionRoleLabel(track.userRole, locale)}</em><RouteOperationalBadge track={track} locale={locale} />{currentFormal && <em>v{currentFormal.version}</em>}{proposed && <em className="attention">{locale === "zh" ? "待确认" : "Pending"}</em>}<b>{open ? (locale === "zh" ? "收起 ↑" : "Collapse ↑") : (locale === "zh" ? "管理路线 ↓" : "Manage route ↓")}</b></div></summary>
    <div className="v2-route-management-body">{children}</div>
  </details>;
}



export function routePaperCurationSourceLabel(paper: ResearchTrackPaper, locale: Locale) {
  if (paper.curationSource === "system_model_selection_guard") return locale === "zh" ? "Pi 选择一致性守卫" : "Pi selection consistency guard";
  if (paper.curationSource === "system_semantic_precision_guard") return locale === "zh" ? "Pi 独立语义精度守卫" : "Pi independent semantic precision guard";
  if (paper.curationSource === "user_evidence_confirmation") return locale === "zh" ? "用户证据确认" : "User evidence confirmation";
  if (paper.curationSource === "user_network_acceptance") return locale === "zh" ? "引用网络确认" : "Citation-network confirmation";
  return locale === "zh" ? "路线人工复核" : "Route curation review";
}

export function timeValue(value: string | null | undefined) {
  if (!value) return 0;
  const normalized = value.includes("T") ? value : value.replace(" ", "T") + "Z";
  const parsed = Date.parse(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function recommendationTierLabel(tier: MonitorPaper["recommendationTier"], locale: Locale) {
  if (tier === "must_read") return locale === "zh" ? "今日必读" : "Must read";
  if (tier === "browse") return locale === "zh" ? "重点浏览" : "Browse";
  return locale === "zh" ? "储备线索" : "Reserve";
}

export function readDepthLabel(depth: MonitorPaper["readDepth"], locale: Locale) {
  if (depth === "deep") return locale === "zh" ? "精读" : "Deep read";
  if (depth === "focused") return locale === "zh" ? "定向阅读" : "Focused read";
  return locale === "zh" ? "概览" : "Overview";
}

export function explorationStatusLabel(status: ExplorationBranch["status"], locale: Locale) {
  if (status === "cooling") return locale === "zh" ? "暂时降频" : "Cooling";
  if (status === "revisit") return locale === "zh" ? "一轮完成" : "Round complete";
  if (status === "error") return locale === "zh" ? "来源异常" : "Source error";
  return locale === "zh" ? "继续深挖" : "Exploring";
}

export function historyCountsFor(papers: MonitorPaper[], previous?: MonitorState["historyCounts"], before?:MonitorPaper[]):NonNullable<MonitorState['historyCounts']> {
  const recommendationPapers = papers.filter((paper) => paper.qualityStage === "recommended" || paper.qualityStage === "reviewing"
    || paper.saved || Boolean(paper.feedback) || paper.readingStatus !== "unread");
  const unresolved = recommendationPapers.filter((paper) => !["accepted", "dismissed"].includes(paper.userState));
  const next = {
    all: papers.length,
    inbox: unresolved.length,
    unseen: unresolved.filter((paper) => paper.userState === "unseen").length,
    seen: unresolved.filter((paper) => paper.userState === "seen").length,
    snoozed: unresolved.filter((paper) => paper.userState === "snoozed").length,
    accepted: recommendationPapers.filter((paper) => paper.userState === "accepted").length,
    saved: recommendationPapers.filter((paper) => paper.saved).length,
    dismissed: recommendationPapers.filter((paper) => paper.userState === "dismissed").length,
    reading: recommendationPapers.reduce<Record<string, number>>((counts, paper) => {
      const status = paper.readingStatus || "unread";
      counts[status] = (counts[status] || 0) + 1;
      return counts;
    }, {}),
  };
  if(!previous||previous.all<=papers.length||!before)return next;
  const old=historyCountsFor(before);
  const fields=['inbox','unseen','seen','snoozed','accepted','saved','dismissed'] as const;
  return {...previous,...Object.fromEntries(fields.map(key=>[key,Math.max(0,previous[key]+next[key]-old[key])])),reading:Object.fromEntries([...new Set([...Object.keys(previous.reading||{}),...Object.keys(next.reading),...Object.keys(old.reading||{})])].map(key=>[key,Math.max(0,(previous.reading?.[key]||0)+(next.reading[key]||0)-(old.reading?.[key]||0))]))};
}

export const monitorProgressByStatus: Record<MonitorStatus, number> = {
  idle: 0,
  scanning: 4,
  discovering_days: 12,
  discovering_months: 24,
  discovering_years: 38,
  deduplicating: 48,
  screening: 56,
  deep_reviewing: 76,
  reviewing: 58,
  saving: 88,
  briefing: 94,
  ready: 100,
  error: 0,
};

export function isMonitorScanning(status: MonitorStatus | undefined) {
  return Boolean(status && !["idle", "ready", "error"].includes(status));
}

export function monitorPhaseLabel(status: MonitorStatus | undefined, locale: Locale) {
  const labels: Record<MonitorStatus, { zh: string; en: string }> = {
    idle: { zh: "准备扫描", en: "Preparing the scan" },
    scanning: { zh: "正在准备研究范围", en: "Preparing the research scope" },
    discovering_days: { zh: "正在检索近 14 天的新论文", en: "Searching the latest 14 days" },
    discovering_months: { zh: "正在检索近 6 个月的高质量论文", en: "Searching the latest 6 months" },
    discovering_years: { zh: "正在回溯近 5 年的重要论文", en: "Reviewing the last 5 years" },
    deduplicating: { zh: "正在去重并排除已评审记录", en: "Deduplicating previously reviewed records" },
    screening: { zh: "正在筛选候选论文", en: "Screening candidates" },
    deep_reviewing: { zh: "高潜力论文正在并行深度解读", en: "High-potential papers are being interpreted in parallel" },
    reviewing: { zh: "DeepSeek 正在逐篇筛选并撰写", en: "DeepSeek is screening and writing each brief" },
    saving: { zh: "正在保存推荐与淘汰记录", en: "Saving recommendations and rejected records" },
    briefing: { zh: "Pi 正在生成今日研究简报", en: "Pi is writing today's research brief" },
    ready: { zh: "扫描完成", en: "Scan complete" },
    error: { zh: "扫描暂时失败", en: "Scan temporarily failed" },
  };
  return labels[status || "idle"][locale];
}

export function monitorErrorText(error: unknown) {
  return error instanceof Error ? error.message : String(error || "");
}

export function isModelCredentialFailure(error: unknown) {
  return ["invalid", "balance"].includes(modelConnectionFailureState(error));
}

export function monitorFailureMessage(error: unknown, locale: Locale) {
  const message = monitorErrorText(error);
  if (/deepseek_insufficient_balance|insufficient\s+balance|余额不足/i.test(message)) {
    return locale === "zh"
      ? "DeepSeek 账户余额不足。候选论文和已完成的筛选进度都已保存；充值或更换可用 Key 后可以从断点继续。"
      : "The DeepSeek account has insufficient balance. Candidates and completed screening progress are saved; top up or use another key to resume.";
  }
  if (modelConnectionFailureState(error) === "invalid") {
    return locale === "zh"
      ? "当前 DeepSeek API Key 已失效。更换可用 Key 后可以从已保存的断点继续。"
      : "The current DeepSeek API key is no longer valid. Replace it to resume from the saved checkpoint.";
  }
  if (/monitor_analysis_budget_insufficient|budget reached/i.test(message)) {
    return locale === "zh"
      ? "今日剩余额度不足以完成下一批智能筛选，Pi 已停止重复检索。现有论文与进度都已保留，明日额度刷新后可直接继续。"
      : "Today's remaining budget cannot complete the next screening batch, so Pi stopped before repeating retrieval. Existing papers and progress are preserved for tomorrow.";
  }
  if (/timeout|aborted|temporarily unavailable|status\s*5\d\d/i.test(message)) {
    return locale === "zh" ? "DeepSeek 或论文来源暂时响应超时，当前进度已保存，可以稍后从断点继续。" : "DeepSeek or a paper source timed out. Progress is saved and can be resumed later.";
  }
  return locale === "zh" ? "本轮扫描暂停了，当前进度已经保存。可以点击“从断点继续”重试。" : "This scan paused, but its progress is saved. Select “Resume from checkpoint” to try again.";
}

export function pilotCriterionLabel(id: string, locale: Locale) {
  const labels: Record<string, { zh: string; en: string }> = {
    reliability: { zh: "扫描可靠性", en: "Scan reliability" },
    paperQuality: { zh: "非论文误报", en: "Non-paper false positives" },
    usefulness: { zh: "推荐有用性", en: "Recommendation usefulness" },
    continuity: { zh: "每日持续运行", en: "Daily continuity" },
    horizons: { zh: "三层时间覆盖", en: "Three-horizon coverage" },
    deduplication: { zh: "重复分析保护", en: "Duplicate-analysis protection" },
  };
  return (labels[id] || { zh: id, en: id })[locale];
}

export function routeChangeKindLabel(kind: string): { zh: string; en: string; symbol: InterfaceIconName } {
  const labels: Record<string, { zh: string; en: string; symbol: InterfaceIconName }> = {
    new_evidence: { zh: "新增证据", en: "New evidence", symbol: "add" },
    route_initialized: { zh: "新建路线", en: "Route created", symbol: "route" },
    node_added: { zh: "节点扩展", en: "Nodes added", symbol: "route" },
    evidence_refined: { zh: "证据补强", en: "Evidence refined", symbol: "document" },
  };
  return labels[kind] || { zh: "路线更新", en: "Route update", symbol: "add" };
}

export function researchSynthesisKindLabel(kind: ResearchSynthesisStatement["kind"], locale: Locale) {
  const labels: Record<ResearchSynthesisStatement["kind"], Localized> = {
    consensus: { zh: "当前共识", en: "Current consensus" },
    disagreement: { zh: "真实分歧", en: "Substantive disagreement" },
    qualification: { zh: "条件差异", en: "Conditional difference" },
    method_lineage: { zh: "方法演进", en: "Method lineage" },
    evidence_gap: { zh: "证据缺口", en: "Evidence gap" },
  };
  return labels[kind][locale];
}

export function startMonitorPolling(spaceId: string, onUpdate: (monitor: MonitorState) => void, immediate = true) {
  let stopped = false;
  let polling = false;
  const poll = async () => {
    if (stopped || polling || document.visibilityState === "hidden") return;
    polling = true;
    try {
      const response = await fetch("/api/monitor?spaceId=" + encodeURIComponent(spaceId), { signal: AbortSignal.timeout(20_000) });
      const data = await response.json() as { monitor?: MonitorState };
      if (!stopped && response.ok && data.monitor) onUpdate(data.monitor);
    } catch {
      // The long-running scan remains authoritative; the next poll can recover.
    } finally {
      polling = false;
    }
  };
  if (immediate) void poll();
  const timer = window.setInterval(() => void poll(), 5000);
  return () => {
    stopped = true;
    window.clearInterval(timer);
  };
}

export async function followMonitorPipeline(
  spaceId: string,
  initialMonitor: MonitorState,
  onUpdate: (monitor: MonitorState) => void,
  isCancelled: () => boolean = () => false,
): Promise<MonitorState> {
  let current = initialMonitor;
  let lastReclaimAttemptAt = 0;
  for (let step = 0; step < 400 && !isCancelled() && !["ready", "error"].includes(current.status); step += 1) {
    await new Promise((resolve) => window.setTimeout(resolve, 5000));
    if (isCancelled()||current.automation?.paused) break;
    try {
      const response = await fetch("/api/monitor?spaceId=" + encodeURIComponent(spaceId), { cache: "no-store", signal: AbortSignal.timeout(20_000) });
      const data = await response.json().catch(() => ({})) as { monitor?: MonitorState };
      if (response.ok && data.monitor) {
        current = data.monitor;
        if (!isCancelled()) onUpdate(current);
      }
    } catch {
      // The elected owner remains authoritative; a later read can catch up.
    }
    if (current.automation?.paused || current.automationDeferred || !isMonitorScanning(current.status)) break;
    const now = Date.now();
    if (!isCancelled() && shouldReclaimMonitorLease(current, { now, lastAttemptAt: lastReclaimAttemptAt })) {
      lastReclaimAttemptAt = now;
      try {
        const response = await fetch("/api/monitor", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ spaceId, trigger: "visit", action: "start", jobId: current.scanJob?.id }),
          signal: AbortSignal.timeout(45_000),
        });
        const data = await response.json().catch(() => ({})) as { monitor?: MonitorState };
        if (data.monitor) {
          current = data.monitor;
          if (!isCancelled()) onUpdate(current);
        }
        if (response.ok && data.monitor?.leaseOwner && !data.monitor.alreadyRunning
          && !data.monitor.automationDeferred && !data.monitor.throttled && isMonitorScanning(data.monitor.status)) {
          return advanceMonitorPipeline(spaceId, data.monitor, onUpdate, isCancelled);
        }
      } catch {
        // A later read will retry after the bounded reclaim interval.
      }
    }
  }
  return current;
}

export async function advanceMonitorPipeline(
  spaceId: string,
  initialMonitor: MonitorState,
  onUpdate: (monitor: MonitorState) => void,
  isCancelled: () => boolean = () => false,
): Promise<MonitorState> {
  let current = initialMonitor;
  for (let step = 0; step < 64 && !isCancelled(); step += 1) {
    if (["ready", "error"].includes(current.status)||current.automation?.paused) break;
    let response: Response;
    let data: { monitor?: MonitorState; error?: string };
    try {
      response = await fetch("/api/monitor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          spaceId,
          action: "advance",
          jobId: current.scanJob?.id,
          leaseToken: current.leaseToken,
          leaseGeneration: current.leaseGeneration,
        }),
        signal: AbortSignal.timeout(120_000),
      });
      data = await response.json().catch(() => ({})) as typeof data;
    } catch {
      if (isCancelled()) return current;
      // A disconnected response does not tell us whether the stage persisted.
      // Read the authoritative job and use the existing lease-reclaim cadence.
      return followMonitorPipeline(spaceId, current, onUpdate, isCancelled);
    }
    if (data.monitor) {
      current = data.monitor;
      if (!isCancelled()) onUpdate(current);
    }
    if (!data.monitor && (response.ok || response.status === 408 || response.status === 429 || response.status >= 500)) {
      return followMonitorPipeline(spaceId, current, onUpdate, isCancelled);
    }
    if (!response.ok || !data.monitor) throw new Error(data.error || data.monitor?.error || data.monitor?.scanJob?.error || "scan stage unavailable");
    // Another tab or scheduler owns this checkpoint. Stop issuing POSTs and let
    // the read-only poll follow the authoritative job instead of creating a request storm.
    if (data.monitor.alreadyAdvancing || data.monitor.leaseOwner === false) {
      return followMonitorPipeline(spaceId, current, onUpdate, isCancelled);
    }
  }
  if (!isCancelled() && current.status === "ready" && current.scanJob?.checkpoint === "main_complete") {
    void fetch("/api/monitor", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ spaceId, action: "enhance", jobId: current.scanJob.id }),
    }).then(async (response) => {
      const data = await response.json().catch(() => ({})) as { monitor?: MonitorState };
      if (!isCancelled() && response.ok && data.monitor) onUpdate(data.monitor);
    }).catch(() => undefined);
  }
  return current;
}

export function modelDisplayName(model: string | null | undefined) {
  if (model === "deepseek-flash") return "DeepSeek V4.1 Flash";
  if (model === "deepseek-v4-pro") return "DeepSeek V4 Pro";
  if (model === "evidence-summary") return "Evidence-first";
  return model || "DeepSeek";
}

export function displayQualityScore(score: number) {
  return Math.min(100, Math.max(0, Math.round(score || 0)));
}

export function compactNavCount(count: number) {
  return count > 99 ? "99+" : String(Math.max(0, count));
}

export function feedbackEffectCopy(kind: "save" | "relevant" | "not_relevant" | "later", value: boolean, reasonCode: string | undefined, locale: Locale) {
  const copy = !value
    ? { zh: "已撤回这项反馈；收藏、阅读记录与笔记分别保留。", en: "This feedback was withdrawn; other saved and reading records remain." }
    : kind === "later"
      ? { zh: "已推迟 3 天，不会降低研究偏好。", en: "Snoozed for three days without lowering your preferences." }
      : reasonCode === "duplicate_known"
        ? { zh: "已掌握：减少同类入门内容，继续寻找更深或更新的论文。", en: "Mastered: Pi will seek deeper or newer work instead of similar introductions." }
        : kind === "not_relevant"
          ? { zh: "已记录排除反馈，供后续检索参考；当前推荐未重新计算。", en: "Exclusion recorded for future discovery; current recommendations have not been recalculated." }
          : kind === "relevant"
            ? { zh: "已记录相关主题、方法或问题，供后续检索参考。", en: "The related topic, method, or question will guide the next scan." }
            : { zh: "已保存，并用于改进后续检索。", en: "Saved and added to future discovery guidance." };
  return locale === "zh" ? copy.zh : copy.en;
}

export const materialNameWarning = /(?:confidential|do[\s_-]*not[\s_-]*distribute|under[\s_-]*review|reviewer[\s_-]*copy|unpublished|submission|draft|机密|绝密|保密|未公开|未发表|投稿稿|送审稿)/i;
export const MATERIAL_FILE_LIMIT = 12;
export const MATERIAL_CHAR_LIMIT = 50_000;

export function readablePart(value: unknown) {
  if (typeof value === "string") return value;
  if (value && typeof value === "object") return JSON.stringify(value);
  return "";
}

export function flattenConversationJson(raw: string) {
  try {
    const parsed = JSON.parse(raw) as unknown;
    const conversations = Array.isArray(parsed) ? parsed : [parsed];
    const output: string[] = [];
    for (const conversation of conversations) {
      if (!conversation || typeof conversation !== "object") continue;
      const record = conversation as Record<string, unknown>;
      const title = typeof record.title === "string" ? record.title : "Imported conversation";
      const mapping = record.mapping && typeof record.mapping === "object" ? record.mapping as Record<string, unknown> : null;
      if (!mapping) continue;
      const messages = Object.values(mapping).map((node) => {
        if (!node || typeof node !== "object") return null;
        const message = (node as Record<string, unknown>).message;
        if (!message || typeof message !== "object") return null;
        const value = message as Record<string, unknown>;
        const author = value.author && typeof value.author === "object" ? value.author as Record<string, unknown> : {};
        const content = value.content && typeof value.content === "object" ? value.content as Record<string, unknown> : {};
        const parts = Array.isArray(content.parts) ? content.parts.map(readablePart).filter(Boolean).join("\n") : "";
        return { role: String(author.role || "unknown"), text: parts, time: Number(value.create_time || 0) };
      }).filter((message): message is { role: string; text: string; time: number } => Boolean(message?.text)).sort((first, second) => first.time - second.time);
      if (!messages.length) continue;
      output.push(`# ${title}`, ...messages.map((message) => `${message.role.toUpperCase()}: ${message.text}`));
      if (output.join("\n").length >= MATERIAL_CHAR_LIMIT) break;
    }
    return output.length ? output.join("\n\n") : JSON.stringify(parsed, null, 2);
  } catch {
    return raw;
  }
}

export async function extractPdfText(file: File) {
  const moduleUrl = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs";
  const pdfjs = await import(/* @vite-ignore */ moduleUrl) as {
    GlobalWorkerOptions: { workerSrc: string };
    getDocument(input: { data: ArrayBuffer }): { promise: Promise<{ numPages: number; getPage(page: number): Promise<{ getTextContent(): Promise<{ items: Array<{ str?: string; hasEOL?: boolean }> }> }> }> };
  };
  pdfjs.GlobalWorkerOptions.workerSrc = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs";
  const document = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  const pages: string[] = [];
  for (let pageNumber = 1; pageNumber <= Math.min(document.numPages, 120); pageNumber += 1) {
    const page = await document.getPage(pageNumber);
    const content = await page.getTextContent();
    pages.push(content.items.map((item) => (item.str || "") + (item.hasEOL ? "\n" : " ")).join("").trim());
    if (pages.join("\n").length >= MATERIAL_CHAR_LIMIT) break;
  }
  return pages.join("\n\n");
}

export async function loadMammoth() {
  const browser = window as typeof window & { mammoth?: { extractRawText(input: { arrayBuffer: ArrayBuffer }): Promise<{ value: string }> } };
  if (browser.mammoth) return browser.mammoth;
  await new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-pi-mammoth="true"]');
    if (existing) {
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener("error", () => reject(new Error("DOCX parser unavailable")), { once: true });
      return;
    }
    const script = document.createElement("script");
    script.src = "https://cdn.jsdelivr.net/npm/mammoth@1.11.0/mammoth.browser.min.js";
    script.dataset.piMammoth = "true";
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("DOCX parser unavailable"));
    document.head.appendChild(script);
  });
  if (!browser.mammoth) throw new Error("DOCX parser unavailable");
  return browser.mammoth;
}

export async function extractMaterialText(file: File) {
  const extension = file.name.split(".").pop()?.toLowerCase() || "";
  if (extension === "pdf") return extractPdfText(file);
  if (extension === "docx") {
    const mammoth = await loadMammoth();
    return (await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })).value;
  }
  const raw = await file.text();
  if (extension === "json") return flattenConversationJson(raw);
  if (extension === "html" || extension === "htm") return new DOMParser().parseFromString(raw, "text/html").body.textContent || "";
  if (["txt", "md", "markdown", "csv"].includes(extension) || file.type.startsWith("text/")) return raw;
  throw new Error("Unsupported file type");
}

export async function readResearchMapState(spaceId: string, signal = AbortSignal.timeout(20_000)) {
  const response = await fetch("/api/research-map", {
    method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({ spaceId, action: "read" }), signal,
  });
  if (!response.ok) {
    if (response.status === 503) throw new Error("workspace_busy");
    throw new Error("research map unavailable");
  }
  return await response.json() as ResearchMapState;
}

export async function requestPaperNetworkBuildPhase(spaceId: string, phase: Exclude<PaperNetworkBuildPhase, null>, force: boolean) {
  const response = await fetch("/api/research-map", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ spaceId, action: "network", force, networkPhase: phase }),
  });
  const data = await response.json() as ResearchMapState & { error?: string };
  if (!response.ok) throw new Error(data.error || "paper network unavailable");
  return data;
}

export function ResearchSynthesisWorkbench({
  synthesis, loading, error, locale, onRefresh, onScanGap, onPaper, onMaterials, reviewStages,
}: {
  track: ResearchTrack;
  synthesis: ResearchSynthesis | null;
  loading: boolean;
  error: string;
  locale: Locale;
  onRefresh: () => void;
  onScanGap: () => void;
  onExplain: () => void;
  onPaper: (id: string) => void;
  onMaterials: () => void;
  reviewStages: Record<string, string|null|undefined>;
}) {
  const ready = Boolean(synthesis && ["ready", "partial"].includes(synthesis.status) && synthesis.statements.length);
  const availablePapers = synthesis?.availablePaperCount || 0;
  return <section className="v2-route-workspace-panel v2-research-synthesis" role="tabpanel">
    <header><div><p className="v2-kicker">{locale === "zh" ? "跨论文" : "CROSS-PAPER"}</p><h2>{locale === "zh" ? "共识、分歧与缺口" : "Consensus, conflicts, and gaps"}</h2><span className="v2-sr-only">这条路线目前可以怎样判断</span></div><div><button type="button" onClick={onRefresh} disabled={loading || !synthesis?.canGenerate}>{loading ? (locale === "zh" ? "正在综合…" : "Synthesizing…") : ready ? (locale === "zh" ? "按最新证据更新" : "Refresh from evidence") : (locale === "zh" ? "生成跨论文综合" : "Build synthesis")}</button></div></header>
    {!ready && !loading && synthesis && <SynthesisPreparation reviewStages={reviewStages} papers={synthesis.preparation || []} available={availablePapers} locale={locale} onPaper={onPaper} onMaterials={onMaterials} />}
    {ready ? <SynthesisReading synthesis={synthesis!} locale={locale} onScanGap={onScanGap} /> : loading ? <div className="v2-route-panel-empty v2-synthesis-loading"><InterfaceIcon name="loading" className="pi-state-mark" /><div><strong>{locale === "zh" ? "正在核对论文证据" : "Checking paper evidence"}</strong><p>{locale === "zh" ? "比较结论、适用条件、冲突和方法演进。" : "Comparing conclusions, conditions, conflicts, and method lineage."}</p></div></div> : synthesis && availablePapers < 2 ? (error ? <p role="alert">{error}</p> : null) : <div className="v2-route-panel-empty v2-synthesis-empty"><InterfaceIcon name="synthesis" className="pi-state-mark" /><div><strong>{availablePapers < 2 ? (locale === "zh" ? "至少需要两篇已确认、可核验的论文" : "At least two confirmed, grounded papers are needed") : (locale === "zh" ? "尚无跨论文综合" : "No cross-paper synthesis yet")}</strong><p>{availablePapers < 2 ? (locale === "zh" ? `现有可核验证据：${availablePapers} 篇。` : `Grounded evidence available: ${availablePapers} paper(s).`) : (locale === "zh" ? "现有证据可用于生成带来源的综合。" : "The available evidence can support a source-linked synthesis.")}</p>{error && <em>{error}</em>}</div>{availablePapers >= 2 ? <button type="button" onClick={onRefresh}>{locale === "zh" ? "开始综合" : "Build synthesis"} →</button> : <button type="button" onClick={onMaterials}>{locale === "zh" ? "查看材料" : "View materials"} →</button>}</div>}
  </section>;
}

export function researchProblemStageLabel(stage: ResearchProblemStage, locale: Locale) {
  const labels = {
    literature: { zh: "文献界定", en: "Literature framing" }, theory: { zh: "理论推导", en: "Theory" },
    method: { zh: "方法设计", en: "Method design" }, experiment: { zh: "实验验证", en: "Experiment" }, writing: { zh: "论文写作", en: "Writing" },
  };
  return labels[stage][locale];
}

export function researchProblemRelationLabel(relation: ResearchProblemAssessment["hypothesisImpacts"][number]["relation"], locale: Locale) {
  const labels = {
    supports: { zh: "支持", en: "Supports" }, challenges: { zh: "挑战", en: "Challenges" },
    qualifies: { zh: "限定", en: "Qualifies" }, method: { zh: "方法支撑", en: "Method support" }, gap: { zh: "仍有缺口", en: "Evidence gap" },
  };
  return labels[relation][locale];
}

export function researchEvidenceLevelLabel(level: ResearchSynthesisSource["evidenceLevel"], locale: Locale) {
  if (level === "abstract") return locale === "zh" ? "摘要证据" : "Abstract evidence";
  if (level === "metadata") return locale === "zh" ? "结构化元数据" : "Structured metadata";
  return locale === "zh" ? "已保存历史证据" : "Saved legacy evidence";
}

export function ResearchStatementTrace({ statementIds, synthesis, locale, userDefined = false }: {
  statementIds: string[];
  synthesis: ResearchSynthesis | null;
  locale: Locale;
  userDefined?: boolean;
}) {
  const statementById = new Map((synthesis?.statements || []).map((statement) => [statement.id, statement]));
  const statements = Array.from(new Set(statementIds)).flatMap((id) => {
    const statement = statementById.get(id);
    return statement ? [statement] : [];
  });
  if (!statements.length) return <small className="v2-problem-trace-missing">{userDefined
    ? (locale === "zh" ? "用户定义假设 · 未绑定综合证据" : "User-defined hypothesis · no synthesis evidence linked")
    : (locale === "zh" ? "来源已变化，请重新研判" : "Sources changed; refresh the assessment")}</small>;
  const sourcePaperCount = new Set(statements.flatMap((statement) => statement.sources.map((source) => source.paperId))).size;
  return <details className="v2-problem-statement-trace"><summary>{locale === "zh"
    ? `追溯 ${statements.length} 条综合判断 · ${sourcePaperCount} 篇论文`
    : `Trace ${statements.length} synthesis statement(s) · ${sourcePaperCount} paper(s)`} ＋</summary><div>{statements.map((statement) => <article key={statement.id}><header><span>{researchSynthesisKindLabel(statement.kind, locale)}</span><strong><MathText inline>{locale === "zh" ? statement.titleZh : statement.titleEn}</MathText></strong><small>{statement.confidence}%</small></header><p><MathText>{locale === "zh" ? statement.textZh : statement.textEn}</MathText></p><footer>{statement.sources.map(source => <div className="pi-problem-source" key={source.claimId}><strong><MathText inline>{source.title}</MathText></strong><small>{researchEvidenceLevelLabel(source.evidenceLevel, locale)} · {source.locator || (locale === "zh" ? "位置待核对" : "Location needs checking")}</small>{source.evidenceQuote && <blockquote><MathText>{source.evidenceQuote}</MathText></blockquote>}{/^https?:\/\//.test(source.sourceUrl) && <a href={source.sourceUrl} target="_blank" rel="noreferrer">{locale === "zh" ? "打开来源" : "Open source"} ↗</a>}</div>)}</footer></article>)}</div></details>;
}

export function researchActionStageLabel(stage: string, locale: Locale) {
  const labels: Record<string, Localized> = {
    queued: { zh: "正在排队", en: "Queued" },
    collecting_evidence: { zh: "正在整理证据", en: "Collecting evidence" },
    reasoning: { zh: "正在深入研判", en: "Reasoning" },
    verifying_sources: { zh: "正在核对来源", en: "Verifying sources" },
    ready: { zh: "研究产物已完成", en: "Deliverable ready" },
    interrupted: { zh: "上次执行已中断", en: "Previous run interrupted" },
    failed: { zh: "本次执行未完成", en: "Run failed" },
  };
  return (labels[stage] || labels.reasoning)[locale];
}

export function ResearchActionRunOutput({ item, locale, busy, completed, onExecute, onDone }: {
  item: ResearchProblemAction;
  locale: Locale;
  busy: boolean;
  completed: boolean;
  onExecute: () => void;
  onDone: () => void;
}) {
  const run = item.run;
  if (!run) return <button className="v2-action-execute" type="button" disabled={busy} onClick={onExecute}>{locale === "zh" ? "让 Pi 执行" : "Ask Pi to execute"} →</button>;
  if (run.status === "queued" || run.status === "running") return <section className="v2-action-run-progress" role="status" aria-live="polite"><div><InterfaceIcon name="loading" className="pi-state-mark" /><strong>{researchActionStageLabel(run.stage, locale)}</strong><b>{Math.max(8, run.progress)}%</b></div><i><b style={{ width: `${Math.max(8, run.progress)}%` }} /></i><small>{locale === "zh" ? "执行状态已保存；离开页面后回来仍可继续查看。" : "Progress is saved and remains available after you leave this page."}</small></section>;
  if (run.status === "failed") return <section className="v2-action-run-failed"><div><strong>{researchActionStageLabel(run.stage, locale)}</strong><p>{run.error || (locale === "zh" ? "已有研究内容没有受到影响。" : "Existing research content was not affected.")}</p></div><button type="button" disabled={busy} onClick={onExecute}>{locale === "zh" ? "重新执行" : "Retry"}</button></section>;
  const steps = run.deliverable.steps || [];
  const rows = run.deliverable.comparisonRows || [];
  const trustworthy = run.verificationStatus === "verified" || run.verificationStatus === "revised";
  const verificationLabel = run.verificationStatus === "verified" ? (locale === "zh" ? "内容已逐条核验" : "Evidence verified")
    : run.verificationStatus === "revised" ? (locale === "zh" ? "核验后已自动修订" : "Verified after revision")
      : (locale === "zh" ? "证据不足，原结论未发布" : "Insufficient evidence; draft withheld");
  return <section className={`v2-action-run-ready verification-${run.verificationStatus}`}><header><div><small>{locale === "zh" ? "Pi 已执行" : "PI EXECUTED"} · {verificationLabel}</small><h4><MathText inline>{locale === "zh" ? run.headlineZh : run.headlineEn}</MathText></h4></div><span>{trustworthy ? "✓" : "!"}</span></header><p><MathText>{locale === "zh" ? run.resultZh : run.resultEn}</MathText></p>{rows.length > 0 && <div className="v2-action-comparison">{rows.map((row, index) => <article key={`${row.dimensionEn}:${index}`}><strong>{locale === "zh" ? row.dimensionZh : row.dimensionEn}</strong><p><MathText>{locale === "zh" ? row.findingZh : row.findingEn}</MathText></p><small>{row.paperIds.length} {locale === "zh" ? "篇论文" : "papers"} · {row.claimIds.length} {locale === "zh" ? "条证据" : "claims"}</small></article>)}</div>}{steps.length > 0 && <ol className="v2-action-steps">{steps.map((step, index) => <li key={`${step.titleEn}:${index}`}><span>{String(index + 1).padStart(2, "0")}</span><div><strong><MathText inline>{locale === "zh" ? step.titleZh : step.titleEn}</MathText></strong><p><MathText>{locale === "zh" ? step.detailZh : step.detailEn}</MathText></p></div></li>)}</ol>}<div className="v2-action-run-judgment"><article><small>{locale === "zh" ? "现在可以作出的判断" : "DECISION NOW"}</small><strong><MathText inline>{locale === "zh" ? run.decisionZh : run.decisionEn}</MathText></strong></article><article><small>{locale === "zh" ? "证据边界" : "EVIDENCE BOUNDARY"}</small><p><MathText>{locale === "zh" ? run.limitationsZh : run.limitationsEn}</MathText></p></article></div>{run.searchQuery && <code className="v2-action-query">{run.searchQuery}</code>}{run.sourcePapers.length > 0 && <details className="v2-action-sources"><summary>{locale === "zh" ? `${run.sourcePapers.length} 篇来源论文` : `${run.sourcePapers.length} source papers`} ＋</summary><div>{run.sourcePapers.map((paper) => <a href={paper.url || "#"} target={paper.url ? "_blank" : undefined} rel="noreferrer" key={paper.id}><strong><MathText inline>{paper.title}</MathText></strong><small>{[paper.authors, paper.publishedAt?.slice(0, 4), paper.venue].filter(Boolean).join(" · ")}</small></a>)}</div></details>}<footer>{completed ? <em>✓ {locale === "zh" ? "已形成长期研究记录" : "Saved to research history"}</em> : trustworthy && <button type="button" disabled={busy} onClick={onDone}>{locale === "zh" ? "确认完成" : "Mark complete"}</button>}{!completed && <button type="button" disabled={busy} onClick={onExecute}>{trustworthy ? (locale === "zh" ? "按最新证据重做" : "Rerun with latest evidence") : (locale === "zh" ? "补证据后重试" : "Retry after adding evidence")}</button>}</footer></section>;
}

export function ResearchProblemWorkbench({
  state, synthesis, loading, action, error, locale, draftStorageKey, onDraft, onConfirm, onAssess, onScanProblem, onUpdateAction, onExecuteAction, onSynthesis,
}: {
  draftStorageKey: string;
  state: ResearchProblemState | null;
  synthesis: ResearchSynthesis | null;
  loading: boolean;
  action: string | null;
  error: string;
  locale: Locale;
  onDraft: () => void;
  onSynthesis: () => void;
  onConfirm: (draft: { question: string; objective: string; scope: string; successCriteria: string; stage: ResearchProblemStage; hypotheses: Array<{ statement: string; rationale: string; confidence: number; sourceStatementIds: string[] }> }) => void;
  onAssess: () => void;
  onScanProblem: () => void;
  onUpdateAction: (actionId: string, status: "accepted" | "done" | "dismissed") => void;
  onExecuteAction: (action: ResearchProblemAction) => void;
}) {
  const [draftStorageError, setDraftStorageError] = useState(false);
  const [draft, setDraft] = useState(() => ({
    question: state?.problem?.question || "",
    objective: state?.problem?.objective || "",
    scope: state?.problem?.scope || "",
    successCriteria: state?.problem?.successCriteria || "",
    stage: state?.problem?.stage || "literature" as "literature" | "theory" | "method" | "experiment" | "writing",
  }));
  const [hypotheses, setHypotheses] = useState<Array<{ statement: string; rationale: string; confidence: number; sourceStatementIds: string[] }>>(() =>
    state?.hypotheses.filter((item) => item.status !== "rejected").map((item) => ({
      statement: item.statement,
      rationale: item.rationale,
      confidence: item.confidence,
      sourceStatementIds: item.sourceStatementIds,
    })) || [],
  );
  const editDraft = (update: (previous: typeof draft) => typeof draft) => {
    const next = update(draft); setDraft(next);
    setDraftStorageError(!writeSessionDraft(draftStorageKey, JSON.stringify(state?.problem || null), JSON.stringify({ draft: next, hypotheses })));
  };
  const editHypotheses = (update: (previous: typeof hypotheses) => typeof hypotheses) => {
    const next = update(hypotheses); setHypotheses(next);
    setDraftStorageError(!writeSessionDraft(draftStorageKey, JSON.stringify(state?.problem || null), JSON.stringify({ draft, hypotheses: next })));
  };
  if (loading && !state) return <section className="v2-route-workspace-panel v2-route-panel-empty v2-problem-loading" role="tabpanel"><InterfaceIcon name="loading" className="pi-state-mark" /><div><strong>{locale === "zh" ? "正在读取研究问题" : "Loading the research problem"}</strong><p>{locale === "zh" ? "核对问题、假设和最新证据。" : "Checking the problem, hypotheses, and latest evidence."}</p></div></section>;
  const active = state?.problem?.status === "active";
  if (!active || !state?.problem) return <section className="v2-route-workspace-panel v2-research-problem pi-problem-reading" role="tabpanel">
    <header><div><p className="v2-kicker">{locale === "zh" ? "待核实的工作问题" : "WORKING QUESTION · NOT YET CONFIRMED"}</p><h2><MathText>{draft.question || (locale === "zh" ? "这条路线，接下来要回答什么？" : "What should this route answer next?")}</MathText></h2></div></header>
    {error && <p role="alert">{error}</p>}
    <section className="pi-problem-section"><h3>{locale === "zh" ? "还需要核实什么" : "What needs checking"}</h3>{hypotheses.length ? hypotheses.map((item, index) => <article key={index}><p><MathText>{item.statement}</MathText></p>{item.rationale && <p><MathText>{item.rationale}</MathText></p>}<ResearchStatementTrace statementIds={item.sourceStatementIds} synthesis={synthesis} locale={locale} userDefined={!item.sourceStatementIds.length} /></article>) : <p>{locale === "zh" ? "尚未定义具体假设。需要明确研究对象、适用条件和可检验的结果；材料未收集齐不等于领域存在空白。" : "No specific hypothesis has been defined. Specify the object, conditions and testable result; missing materials do not establish a research gap."}</p>}</section>
    <section className="pi-problem-section"><h3>{locale === "zh" ? "下一步" : "Next step"}</h3><p>{locale === "zh" ? "写下你想回答的一个问题，并说明用什么结果判断是否推进。确认后才用于后续研究。" : "Write one question and the result that would count as progress. It guides research only after confirmation."}</p>{state?.evidence.canDraft ? <button type="button" disabled={Boolean(action)} onClick={onDraft}>{action === "draft" ? (locale === "zh" ? "正在起草…" : "Drafting…") : (locale === "zh" ? "根据材料起草问题" : "Draft from evidence")}</button> : <button type="button" onClick={onSynthesis}>{locale === "zh" ? "核对现有材料" : "Inspect materials"} →</button>}</section>
    <SectionNavigation label={locale === "zh" ? "继续推进" : "Continue"} items={[{ label: locale === "zh" ? "填写或修改问题" : "Define or edit question", target: ".pi-problem-edit" }]} /><details className="pi-problem-edit"><summary>{locale === "zh" ? (draft.question ? "编辑问题" : "写下研究问题") : (draft.question ? "Edit question" : "Write a question")}</summary>{draftStorageError && <p role="alert">{locale === "zh" ? "草稿无法暂存，请复制保留后再离开。" : "Draft storage unavailable. Copy your work before leaving."}</p>}<DraftRecovery key={draftStorageKey} storageKey={draftStorageKey} current={JSON.stringify({ draft, hypotheses })} base={JSON.stringify(state?.problem || null)} locale={locale} onRestore={value => { try { const local = JSON.parse(value); if (local.draft && ["question", "objective", "scope", "successCriteria", "stage"].every(field => typeof local.draft[field] === "string") && Array.isArray(local.hypotheses)) { setDraft(local.draft); setHypotheses(local.hypotheses); } } catch { /* Preserve the server-backed form. */ } }} /><div className="v2-problem-editor"><label className="question"><span>{locale === "zh" ? "当前要回答的问题" : "Question to answer"}</span><textarea placeholder={locale === "zh" ? "明确研究对象、条件和你想回答的关系" : "Name the object, conditions and relationship you want to understand"} value={draft.question} maxLength={520} onChange={(event) => editDraft((current) => ({ ...current, question: event.target.value }))} /></label><label><span>{locale === "zh" ? "研究目标" : "Objective"}</span><textarea value={draft.objective} maxLength={700} onChange={(event) => editDraft((current) => ({ ...current, objective: event.target.value }))} /></label><label><span>{locale === "zh" ? "范围与边界" : "Scope and boundary"}</span><textarea value={draft.scope} maxLength={700} onChange={(event) => editDraft((current) => ({ ...current, scope: event.target.value }))} /></label><label><span>{locale === "zh" ? "怎样才算推进" : "Success criterion"}</span><textarea placeholder={locale === "zh" ? "例如：完成一次有出处的条件比较，或验证一个具体边界情形" : "For example: a sourced comparison of assumptions, or a checked boundary case"} value={draft.successCriteria} maxLength={700} onChange={(event) => editDraft((current) => ({ ...current, successCriteria: event.target.value }))} /></label><label className="stage"><span>{locale === "zh" ? "当前阶段" : "Current stage"}</span><select value={draft.stage} onChange={(event) => editDraft((current) => ({ ...current, stage: event.target.value as typeof current.stage }))}>{(["literature", "theory", "method", "experiment", "writing"] as const).map((stage) => <option value={stage} key={stage}>{researchProblemStageLabel(stage, locale)}</option>)}</select></label></div><section className="v2-problem-hypotheses"><header><strong>{locale === "zh" ? "待确认假设" : "Hypotheses to confirm"}</strong><small>{locale === "zh" ? "你可以直接修改；Pi 只保留提案身份" : "Edit freely; Pi keeps these as proposals until confirmation"}</small></header>{hypotheses.map((hypothesis, index) => <article key={index}><span>H{index + 1}</span><div><textarea value={hypothesis.statement} maxLength={520} onChange={(event) => editHypotheses((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, statement: event.target.value } : item))} /><p><MathText>{hypothesis.rationale}</MathText></p></div><button type="button" onClick={() => editHypotheses((current) => current.filter((_, itemIndex) => itemIndex !== index))}>×</button></article>)}<button className="add" type="button" onClick={() => editHypotheses((current) => [...current, { statement: "", rationale: "", confidence: 0, sourceStatementIds: [] }])}>＋ {locale === "zh" ? "增加一个自己的假设" : "Add your own hypothesis"}</button></section><footer className="v2-problem-confirm"><div><strong>{locale === "zh" ? "确认后才会指导扫描" : "Guides discovery only after confirmation"}</strong><p>{locale === "zh" ? "之后 Pi 可以提出证据影响和修改建议，但不会自动改写这些内容。" : "Pi may suggest evidence impacts and revisions later, but never silently rewrites these fields."}</p></div><button type="button" disabled={Boolean(action) || !draft.question.trim() || !draft.objective.trim() || !draft.scope.trim() || !draft.successCriteria.trim()} onClick={() => onConfirm({ ...draft, hypotheses: hypotheses.filter((item) => item.statement.trim()) })}>{action === "confirm" ? (locale === "zh" ? "正在确认…" : "Confirming…") : (locale === "zh" ? "确认并用于研究" : "Confirm for research")} →</button></footer></details></section>;
  const assessment = state.assessment;
  const acceptedActions = state.actions.filter((item) => item.status === "accepted");
  return <section className="v2-route-workspace-panel v2-research-problem active pi-problem-reading" role="tabpanel">
    <header><div><p className="v2-kicker">{locale === "zh" ? "用户确认的研究问题" : "USER-CONFIRMED RESEARCH PROBLEM"}</p><h2><MathText inline>{state.problem.question}</MathText></h2></div><span><MathText inline>{researchProblemStageLabel(state.problem.stage, locale)}</MathText></span></header>
    {assessment ? <section className={`v2-problem-assessment ${assessment.stale ? "stale" : ""}`}><header><div><small>{locale === "zh" ? "最新证据对问题的影响" : "LATEST EVIDENCE IMPACT"}</small><strong>{assessment.confidence}% {locale === "zh" ? "当前判断置信度" : "current confidence"}</strong></div><button type="button" disabled={Boolean(action)} onClick={onAssess}>{action === "assess" ? (locale === "zh" ? "Pi 正在研判…" : "Assessing…") : assessment.stale ? (locale === "zh" ? "按最新证据更新" : "Refresh from evidence") : (locale === "zh" ? "重新研判" : "Reassess")}</button></header><p><MathText>{locale === "zh" ? assessment.summaryZh : assessment.summaryEn}</MathText></p>{(locale === "zh" ? assessment.changeZh : assessment.changeEn) && <blockquote><b>↗</b><span><strong>{locale === "zh" ? "本次改变" : "What changed"}</strong>{locale === "zh" ? assessment.changeZh : assessment.changeEn}</span></blockquote>}<ResearchStatementTrace statementIds={assessment.sourceStatementIds} synthesis={synthesis} locale={locale} /><div><article><small>{locale === "zh" ? "最关键的不确定性" : "KEY UNCERTAINTY"}</small><p>{locale === "zh" ? assessment.uncertaintyZh : assessment.uncertaintyEn}</p></article><article><small>{locale === "zh" ? "下一项需要作出的判断" : "NEXT DECISION"}</small><p>{locale === "zh" ? assessment.nextDecisionZh : assessment.nextDecisionEn}</p></article></div>{assessment.nextSearchQuery && <section className="v2-problem-next-search"><div><small>{locale === "zh" ? "由当前研判生成的定向检索" : "TARGETED SEARCH FROM THIS ASSESSMENT"}</small><code>{assessment.nextSearchQuery}</code><p>{assessment.stale ? (locale === "zh" ? "证据已经变化，请先更新研判；旧检索不会继续供稿。" : "Evidence has changed. Refresh the assessment before this query can supply candidates.") : (locale === "zh" ? "Pi 已自动安排一次有上限的补证；此按钮可提前执行。候选进入今日共用的质量评估队列，不会直接改写路线或假设。" : "Pi has automatically scheduled one bounded evidence search; this button runs it early. Candidates enter Today's shared quality queue and do not directly rewrite the route or hypotheses.")}</p></div><button type="button" disabled={Boolean(action) || assessment.stale} onClick={onScanProblem}>{action === "scan-problem" ? (locale === "zh" ? "正在寻找论文…" : "Discovering papers…") : (locale === "zh" ? "立即提前检索" : "Run search now")} →</button></section>}</section> : <section className="v2-problem-assessment empty"><div><strong>{locale === "zh" ? "问题已经确认，等待第一次证据研判" : "The problem is confirmed and ready for its first evidence assessment"}</strong><p>{locale === "zh" ? "Pi 会把跨论文证据映射到你的假设，只提出影响，不修改问题。" : "Pi maps cross-paper evidence to your hypotheses and suggests impacts without changing the problem."}</p></div><button type="button" disabled={Boolean(action) || !state.evidence.canAssess} onClick={onAssess}>{action === "assess" ? (locale === "zh" ? "Pi 正在研判…" : "Assessing…") : (locale === "zh" ? "开始证据研判" : "Assess evidence")} →</button></section>}
    <section className="v2-problem-actions" id="route-research-actions"><header><div><strong>{locale === "zh" ? "接下来推进什么" : "What moves the problem forward"}</strong><small>{locale === "zh" ? "接受后由 Pi 执行；结果带来源并长期保存" : "Pi executes accepted actions and saves source-linked results"}</small></div><span>{acceptedActions.length} {locale === "zh" ? "进行中" : "active"}</span></header>
      {state.actions.map((item, index) => <article id={item.id===acceptedActions[0]?.id?"route-current-research-action":undefined} className={`${item.status} ${item.run?.status || "not-run"}`} key={item.id}><span>{item.status === "done" ? "✓" : String(index + 1).padStart(2, "0")}</span><div className="v2-action-body"><small>{({ read: locale === "zh" ? "阅读核查" : "Read", compare: locale === "zh" ? "比较论文" : "Compare", verify: locale === "zh" ? "验证条件" : "Verify", search: locale === "zh" ? "补充检索" : "Search", decide: locale === "zh" ? "形成判断" : "Decide" })[item.kind]}</small><strong><MathText inline>{locale === "zh" ? item.titleZh : item.titleEn}</MathText></strong><p><MathText>{locale === "zh" ? item.rationaleZh : item.rationaleEn}</MathText></p>{item.status !== "proposed" && <ResearchActionRunOutput item={item} locale={locale} busy={Boolean(action)} completed={item.status === "done"} onExecute={() => onExecuteAction(item)} onDone={() => onUpdateAction(item.id, "done")} />}</div>{item.status === "proposed" && <footer><button type="button" disabled={Boolean(action)} onClick={() => onExecuteAction(item)}>{locale === "zh" ? "接受并让 Pi 执行" : "Accept & execute"}</button><button type="button" disabled={Boolean(action)} onClick={() => onUpdateAction(item.id, "dismissed")}>{locale === "zh" ? "暂不做" : "Dismiss"}</button></footer>}</article>)}
      {!state.actions.length && <p className="v2-problem-no-actions">{locale === "zh" ? "完成一次证据研判后，Pi 会提出 1–3 项具体行动。" : "After an evidence assessment, Pi will propose 1–3 concrete moves."}</p>}
    </section>
    <details className="v2-problem-context"><summary><span><small>{locale === "zh" ? "已确认的问题上下文" : "CONFIRMED PROBLEM CONTEXT"}</small><strong>{locale === "zh" ? `目标、边界、推进标准与 ${state.hypotheses.filter((item) => item.status === "confirmed").length} 个假设` : `Objective, scope, success criterion, and ${state.hypotheses.filter((item) => item.status === "confirmed").length} hypotheses`}</strong></span><b>{locale === "zh" ? "展开查看 ↓" : "Inspect context ↓"}</b></summary><div className="v2-problem-definition"><article><small>{locale === "zh" ? "当前目标" : "OBJECTIVE"}</small><p><MathText>{state.problem.objective}</MathText></p></article><article><small>{locale === "zh" ? "范围边界" : "SCOPE"}</small><p><MathText>{state.problem.scope}</MathText></p></article><article><small>{locale === "zh" ? "推进标准" : "SUCCESS CRITERION"}</small><p><MathText>{state.problem.successCriteria}</MathText></p></article></div><section className="v2-problem-confirmed-hypotheses"><header><strong>{locale === "zh" ? "当前假设" : "Current hypotheses"}</strong><span>{state.hypotheses.filter((item) => item.status === "confirmed").length}</span></header>{state.hypotheses.filter((item) => item.status === "confirmed").map((hypothesis, index) => { const impacts = assessment?.hypothesisImpacts.filter((item) => item.hypothesisId === hypothesis.id) || []; return <article key={hypothesis.id}><span>H{index + 1}</span><div><h3><MathText inline>{hypothesis.statement}</MathText></h3><p><MathText>{hypothesis.rationale}</MathText></p><ResearchStatementTrace statementIds={hypothesis.sourceStatementIds} synthesis={synthesis} locale={locale} userDefined={!hypothesis.sourceStatementIds.length} />{impacts.map((impact) => <aside className={impact.relation} key={`${impact.hypothesisId}:${impact.relation}`}><b>{researchProblemRelationLabel(impact.relation, locale)}</b><span><MathText inline>{locale === "zh" ? impact.explanationZh : impact.explanationEn}</MathText></span><em>{impact.confidence}%</em><ResearchStatementTrace statementIds={impact.sourceStatementIds} synthesis={synthesis} locale={locale} /></aside>)}</div></article>; })}</section></details>
    {error && <div className="v2-problem-error">{error}</div>}
  </section>;
}


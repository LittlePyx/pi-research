"use client";

import "./route-scope-review.css";
import {MathText} from "./math-text";
import type { ResearchTrack } from "../../lib/research-map";
import { routeScopeRevisionPrefix } from "../../lib/research-route-evolution";

type Locale = "zh" | "en";

export function RouteEvolutionWorkbench({
  track,
  locale,
  action,
  onPropose,
  onDecision,
  onPaper,
  notice,
  formatNotificationTime,
}: {
  track: ResearchTrack;
  locale: Locale;
  action: string | null;
  notice?: {message:string; error?:boolean};
  onPaper?: (id:string)=>void;
  onPropose: () => void;
  onDecision: (revisionId: string, decision: "confirm" | "dismiss") => void;
  formatNotificationTime: (value: string, locale: Locale) => string;
}) {
  const revisions = track.routeRevisions || [];
  const proposed = revisions.find((revision) => revision.status === "proposed") || null;
  const history = revisions.filter((revision) => revision.status !== "proposed");
  const currentFormal = revisions.find((revision) => revision.status === "confirmed") || null;
  const effectiveness = currentFormal?.effectiveness || null;
  const shadowExperiment = effectiveness?.shadowExperiment || null;
  const busy = Boolean(action?.startsWith("evolution-"));
  const statusLabel = (revision: (typeof revisions)[number]) => revision.model === "system-baseline"
    ? (locale === "zh" ? "初始正式基线" : "Initial formal baseline")
    : revision.status === "confirmed"
      ? (locale === "zh" ? "当前正式版本" : "Current formal version")
      : revision.status === "dismissed"
      ? (locale === "zh" ? "已驳回" : "Dismissed")
      : revision.status === "superseded"
        ? (locale === "zh" ? "历史版本" : "Historical version")
        : (locale === "zh" ? "待确认" : "Awaiting confirmation");
  const zh = locale === "zh";
  const legacy = Boolean(proposed && !proposed.inputRevision?.startsWith(routeScopeRevisionPrefix));
  const draftTitle = proposed && (zh ? proposed.titleZh : proposed.titleEn);
  return <section className="v2-route-evolution pi-scope-review">
    <div className="pi-scope-heading">
      <h2>{zh ? "路线调整建议" : "Route suggestions"}</h2>
      <button type="button" className="pi-scope-check" onClick={onPropose} disabled={busy || track.confirmedEvidenceCount < 1}>
        {action === `evolution-propose:${track.id}` ? (zh ? "正在评估…" : "Reviewing…")
          : legacy ? (zh ? "重新评估范围" : "Reassess scope") : (zh ? "评估当前范围" : "Review scope")}
      </button>
    </div>
    {notice && <p className={notice.error ? "pi-route-inline-notice" : "pi-route-inline-status"} role={notice.error ? "alert" : "status"}>{notice.message}</p>}
    {proposed && legacy ? <article className="pi-scope-draft">
      <div className="pi-scope-lead">
        <span className="pi-scope-meta">{zh ? "当前路线" : "Current direction"}</span>
        <h3><MathText inline>{zh ? track.titleZh : track.titleEn}</MathText></h3>
        <p>{zh ? "旧建议需要重新评估。你可以继续沿当前方向阅读。" : "The earlier suggestion needs reassessment. You can continue reading in this direction."}</p>
      </div>
      <div className="pi-scope-details"><details>
        <summary>{zh ? "查看旧建议" : "View earlier suggestion"} · v{proposed.version}</summary>
        <h4><MathText inline>{draftTitle}</MathText></h4>
        <p><MathText>{zh ? proposed.summaryZh : proposed.summaryEn}</MathText></p>
        <p><MathText>{zh ? proposed.rationaleZh : proposed.rationaleEn}</MathText></p>
      </details></div>
      <div className="pi-scope-actions"><button type="button" className="pi-scope-secondary" onClick={()=>onDecision(proposed.id,"dismiss")} disabled={busy}>{zh ? "保持现状" : "Keep current route"}</button></div>
    </article> : proposed ? <article className="pi-scope-draft">
      <div className="pi-scope-lead">
        <span className="pi-scope-meta">{zh ? "待你确认" : "Awaiting your decision"} · v{proposed.version}</span>
        <h3><MathText inline>{draftTitle}</MathText></h3>
        <p><MathText>{zh ? proposed.summaryZh : proposed.summaryEn}</MathText></p>
      </div>
      <div className="pi-scope-current">
        <span>{zh ? "当前路线" : "Current route"}</span>
        <strong><MathText inline>{zh ? proposed.previousTitleZh : proposed.previousTitleEn}</MathText></strong>
      </div>
      <section className="pi-scope-reason"><h4>{zh ? "调整理由" : "Reason for the change"}</h4>
        <p><MathText>{zh ? proposed.rationaleZh : proposed.rationaleEn}</MathText></p></section>
      <div className="pi-scope-actions">
        <button type="button" className="pi-scope-secondary" onClick={()=>onDecision(proposed.id,"dismiss")} disabled={busy}>{zh ? "保持现状" : "Keep current route"}</button>
        <button className="pi-scope-primary" type="button" onClick={()=>onDecision(proposed.id,"confirm")} disabled={busy}>{zh ? "采用这项调整" : "Apply suggestion"}</button>
      </div>
      <div className="pi-scope-details">
        <details><summary>{zh ? "已确认论文证据" : "Confirmed paper evidence"} <small>{proposed.sourcePapers.length}</small></summary>
          <ul>{proposed.sourcePapers.map(paper=><li key={paper.paperId}>
            {onPaper ? <button type="button" className="pi-scope-paper" onClick={()=>onPaper(paper.paperId)}><MathText inline>{paper.title}</MathText></button> :
              <strong><MathText inline>{paper.title}</MathText></strong>}
            <span>{[paper.venue,paper.publishedAt?.slice(0,4),paper.authors].filter(Boolean).join(" · ")}</span></li>)}</ul>
        </details>
        {proposed.sourceStatements.length>0 && <details><summary>{zh ? "Pi 跨论文综合（推断）" : "Pi cross-paper synthesis (inferred)"} <small>{proposed.sourceStatements.length}</small></summary>
          <ul>{proposed.sourceStatements.map(item=><li key={item.statementId}><strong><MathText inline>{zh ? item.titleZh : item.titleEn}</MathText></strong>
            <p><MathText>{zh ? item.textZh : item.textEn}</MathText></p></li>)}</ul></details>}
        <details><summary>{zh ? "对照原说明与检索词" : "Compare scope and searches"}</summary>
          <h4>{zh ? "原路线说明" : "Previous scope"}</h4><p><MathText>{zh ? proposed.previousSummaryZh : proposed.previousSummaryEn}</MathText></p>
          {[[zh?"当前检索词":"Current searches",proposed.previousSearchQueries],[zh?"建议检索词":"Proposed searches",proposed.searchQueries]].map(([label,queries])=>
            Array.isArray(queries) && queries.length>0 && <section key={String(label)}><h4>{label}</h4><ul>{queries.map(query=><li key={query}>{query}</li>)}</ul></section>)}
        </details>
      </div>
    </article> : <div className="pi-scope-empty"><strong>{track.confirmedEvidenceCount ? (zh ? "当前没有待采用的建议" : "No pending suggestion") :
        (zh ? "还没有足够的正式证据" : "More verified evidence is needed")}</strong>
      <p>{zh ? "如果经常收到偏题论文，或漏掉想跟踪的一类工作，可以评估路线范围。" : "Review the scope if unrelated papers keep appearing or a relevant area is missing."}</p></div>}
    {effectiveness && <details className="pi-scope-outcomes"><summary>{zh ? "采用后的效果" : "Results after adoption"}</summary><section className={`v2-route-effectiveness ${effectiveness.verdict}`}>
      <header><div><small>{locale === "zh" ? `v${effectiveness.version} · 正式版本成效` : `v${effectiveness.version} · FORMAL VERSION OUTCOME`}</small><strong>{effectiveness.verdict === "retain" ? (locale === "zh" ? "建议保留当前版本" : "Retain the current version") : effectiveness.verdict === "reconsider" ? (locale === "zh" ? "建议人工考虑上一版本" : "Consider the prior version") : (locale === "zh" ? "继续观察，不下结论" : "Keep observing")}</strong></div></header>
      <div className="v2-route-effectiveness-window"><span>{locale === "zh" ? "观察窗口" : "Observation window"}</span><time>{formatNotificationTime(effectiveness.windowStartedAt, locale)}</time><i>→</i><time>{effectiveness.windowEndedAt ? formatNotificationTime(effectiveness.windowEndedAt, locale) : (locale === "zh" ? "现在" : "now")}</time></div>
      <dl>
        <div><dt>{locale === "zh" ? "路线候选" : "Candidates"}</dt><dd>{effectiveness.candidateCount}</dd><small>{locale === "zh" ? "按首次发现归属版本" : "attributed at first discovery"}</small></div>
        <div><dt>{locale === "zh" ? "进入深评" : "Deep reviewed"}</dt><dd>{effectiveness.deepReviewedCount}</dd><small>{effectiveness.candidateCount ? `${effectiveness.deepReviewRate}%` : "—"}</small></div>
        <div><dt>{locale === "zh" ? "正式推荐" : "Recommended"}</dt><dd>{effectiveness.recommendedCount}</dd><small>{effectiveness.deepReviewedCount ? `${effectiveness.recommendationRate}%` : "—"}{effectiveness.recommendationRateDelta !== null ? ` · ${effectiveness.recommendationRateDelta > 0 ? "+" : ""}${effectiveness.recommendationRateDelta}pp` : ""}</small></div>
        <div><dt>{locale === "zh" ? "接受 / 完读" : "Accepted / completed"}</dt><dd>{effectiveness.acceptedCount} / {effectiveness.readingCompletedCount}</dd><small>{effectiveness.recommendedCount ? `${effectiveness.acceptanceRate}% ${locale === "zh" ? "接受率" : "acceptance"}` : "—"}</small></div>
        <div><dt>{locale === "zh" ? "正式路线证据" : "Formal evidence"}</dt><dd>{effectiveness.formalEvidenceCount}</dd><small>{effectiveness.readingStartedCount} {locale === "zh" ? "篇开始阅读" : "started reading"}</small></div>
        <div><dt>{locale === "zh" ? "研究判断变化" : "Research changes"}</dt><dd>{effectiveness.problemAssessmentCount + effectiveness.synthesisUpdateCount}</dd><small>{locale === "zh" ? `${effectiveness.problemAssessmentCount} 次问题评估 · ${effectiveness.synthesisUpdateCount} 次综合` : `${effectiveness.problemAssessmentCount} problem · ${effectiveness.synthesisUpdateCount} synthesis`}</small></div>
      </dl>
      {shadowExperiment && <section className={`v2-route-shadow-experiment ${shadowExperiment.status}`}>
        <header><div><small>{locale === "zh" ? "上一版受控对照" : "PRIOR-VERSION CONTROL"}</small><strong>{shadowExperiment.verdict === "retain_current" ? (locale === "zh" ? "对照支持保留当前版" : "Control supports the current version") : shadowExperiment.verdict === "consider_previous" ? (locale === "zh" ? "建议人工复核上一版" : "Manually review the prior version") : (locale === "zh" ? "样本积累中，不下结论" : "Collecting evidence; no conclusion")}</strong></div><span>{locale === "zh" ? `上限 ${shadowExperiment.maxShadowAttempts} 轮 × ${shadowExperiment.maxResultsPerAttempt} 条` : `Cap ${shadowExperiment.maxShadowAttempts} runs × ${shadowExperiment.maxResultsPerAttempt}`}</span></header>
        <div className="v2-route-shadow-arms">{[
          { key: "current", label: locale === "zh" ? `当前正式版 v${shadowExperiment.current.version}` : `Current formal v${shadowExperiment.current.version}`, arm: shadowExperiment.current },
          { key: "shadow", label: locale === "zh" ? `上一版对照 v${shadowExperiment.shadow.version}` : `Prior control v${shadowExperiment.shadow.version}`, arm: shadowExperiment.shadow },
        ].map(({ key, label, arm }) => <article className={key} key={key}><header><strong>{label}</strong><small>{arm.attemptCount} {locale === "zh" ? "轮发现" : "discovery runs"}</small></header><dl><div><dt>{locale === "zh" ? "候选" : "Candidates"}</dt><dd>{arm.candidateCount}</dd></div><div><dt>{locale === "zh" ? "深评" : "Reviewed"}</dt><dd>{arm.deepReviewedCount}</dd></div><div><dt>{locale === "zh" ? "推荐" : "Recommended"}</dt><dd>{arm.recommendedCount}</dd></div><div><dt>{locale === "zh" ? "接受 / 完读" : "Accepted / read"}</dt><dd>{arm.acceptedCount} / {arm.readingCompletedCount}</dd></div></dl></article>)}</div>
        <footer><p><MathText>{locale === "zh" ? shadowExperiment.summaryZh : shadowExperiment.summaryEn}</MathText></p>{shadowExperiment.recommendationRateDelta !== null && <small>{locale === "zh" ? `上一版相对当前版推荐率：${shadowExperiment.recommendationRateDelta > 0 ? "+" : ""}${shadowExperiment.recommendationRateDelta}pp` : `Prior-versus-current recommendation rate: ${shadowExperiment.recommendationRateDelta > 0 ? "+" : ""}${shadowExperiment.recommendationRateDelta}pp`}</small>}</footer>
      </section>}
      {effectiveness.sourceFailureCount > 0 && <aside><b>!</b><p>{locale === "zh" ? `窗口内记录到 ${effectiveness.sourceFailureCount} 次路线来源降级；Pi 不会把低产出误判成路线质量下降。` : `${effectiveness.sourceFailureCount} route-source degradations occurred in this window. Pi will not mistake low yield for lower route quality.`}</p></aside>}
      <footer><p><MathText>{locale === "zh" ? effectiveness.summaryZh : effectiveness.summaryEn}</MathText></p><small>{locale === "zh" ? "建议只依据真实候选、质量审计、反馈、阅读和正式证据；不会自动回退，也不会降低质量门槛。" : "The recommendation uses real candidates, quality audits, feedback, reading and formal evidence only. It never rolls back automatically or lowers the quality gate."}</small></footer>
    </section></details>}
    {history.length > 0 && <details className="v2-route-evolution-history"><summary><span><strong>{locale === "zh" ? "路线版本历史" : "Route version history"}</strong><small>{locale === "zh" ? "所有确认、驳回和旧版本均保留" : "Confirmed, dismissed, and prior versions are retained"}</small></span><b>{history.length}</b></summary><div>{history.map((revision) => <article className={`${revision.status} ${revision.model === "system-baseline" ? "baseline" : ""}`} key={revision.id}><header><span>v{revision.version}</span><strong>{statusLabel(revision)}</strong><time>{formatNotificationTime(revision.decidedAt || revision.updatedAt, locale)}</time></header><h3><MathText inline>{locale === "zh" ? revision.titleZh : revision.titleEn}</MathText></h3><p><MathText>{locale === "zh" ? revision.rationaleZh : revision.rationaleEn}</MathText></p><small>{revision.model === "system-baseline" ? (locale === "zh" ? "原样快照 · 未改写路线" : "Exact snapshot · route unchanged") : <>{revision.sourcePaperIds.length} {locale === "zh" ? "篇论文证据" : "paper sources"} · {revision.sourceStatementIds.length} {locale === "zh" ? "条 Pi 综合" : "Pi synthesis statements"}{revision.effectiveness ? ` · ${revision.effectiveness.recommendedCount} ${locale === "zh" ? "篇正式推荐" : "recommended"}` : ""}</>}</small></article>)}</div></details>}
  </section>;
}

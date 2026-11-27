"use client";

import type { ReactNode } from "react";
import type { GraphTaskContext } from "../../lib/graph-task";
import { quantumEditorial } from "../../lib/quantum-experiment-preview.mjs";
import { focusWorkspaceSection } from "../../lib/workspace-section-navigation";
import type { ResearchTrack } from "../../lib/research-map";
import type { RouteComparison, RouteOverview } from "../../lib/route-overview";
import { MathText } from "./math-text";
import { SynthesisSourceDetails, type SynthesisReadingData } from "./synthesis-reading";
import "./route-assessment.css";

const deployedFibrePair = ["10.1038/s41467-022-33919-0", "10.1038/s41586-025-08801-w"];

export function RouteAssessment({ track, locale, question, overview, continuation, failed, history, synthesis,
  onPaper, onMaterials, onReadBasics, onEditQuestion, onCompare, onResume, onRetry, evidence, children }: {
  track: ResearchTrack; locale: "zh" | "en"; question?: string; overview?: RouteOverview | null;
  continuation?: RouteComparison; failed: boolean; history: ReadonlyMap<string, string>;
  synthesis: SynthesisReadingData | null;
  onPaper: (id: string, question: string) => void; onMaterials: () => void; onReadBasics: () => void; onEditQuestion: () => void;
  onCompare: (task: GraphTaskContext) => void; onResume: (id: string, check: boolean) => void; onRetry: () => void;
  evidence: ReactNode; children?: ReactNode;
}) {
  const zh = locale === "zh";
  const deployedPapers = deployedFibrePair.map(doi => track.papers.find(paper => paper.doi?.toLowerCase() === doi));
  const hasDeployedPair = deployedPapers.every(paper => paper !== undefined);
  const materials = new Map((overview?.materials || []).map(item => [item.canonicalId.toLowerCase(), item]));
  const papers = hasDeployedPair ? deployedPapers : [...track.papers].sort((a, b) =>
    Number(materials.get(b.canonicalId.toLowerCase())?.eligibility === "eligible") -
    Number(materials.get(a.canonicalId.toLowerCase())?.eligibility === "eligible")).slice(0, 2);
  const guide = papers.flatMap(paper => {
    if (!paper) return [];
    const canonical = paper.canonicalId.toLowerCase();
    const material = materials.get(canonical);
    const editorial = quantumEditorial(paper.doi);
    return [{ ...paper, paperId: material?.paperId || history.get(canonical),
      eligible: material?.eligibility === "eligible",
      reason: (zh ? paper.rationaleZh : paper.rationaleEn) || (zh ? editorial?.reason : editorial?.readingExcerpt?.contextEn),
      focus: zh ? editorial?.focus : editorial?.readingExcerpt?.locatorEn }];
  });
  const suggestedQuestion = hasDeployedPair ? (zh ? "几项在用光纤实验报告的速率，在哪些条件下可以直接比较？" :
    "Under what conditions can the rates reported by deployed-fibre experiments be compared?") :
    (zh ? synthesis?.questionZh : synthesis?.questionEn);
  const routeQuestion = question || overview?.question;
  const readingQuestion = routeQuestion || suggestedQuestion ||
    (zh ? "这条路线的研究问题是什么，现有论文能回答到哪一步？" : "What can the papers on this route establish?");
  const firstCheck = hasDeployedPair && !routeQuestion ?
    (zh ? "分别记下探测到的光子对速率与生成的密钥速率，再核对链路损耗和统计区间。" :
      "Record detected pair rates and generated key rates separately, then check link loss and the measurement window.") :
    (zh ? "记录每篇的研究对象、测量条件和指标定义，再核对哪些结果可以放在一起比较。" :
      "Record the research object, conditions, and metric definitions before comparing the results.");
  const saved = overview?.savedJudgment;
  const conclusions = (synthesis?.statements || []).filter(item => item.sources.some(source => source.evidenceQuote && source.evidenceLevel !== "metadata"));
  const gap = conclusions.find(item => item.id === synthesis?.nextSearchSourceStatementId && item.kind === "evidence_gap")
    || conclusions.find(item => item.kind === "evidence_gap");
  const canCompare = Boolean(overview && guide.length === 2 && guide.every(paper => paper.eligible));
  const showComparisonAction = !children && (continuation || canCompare || track.papers.length > 0);
  const comparisonAction = continuation?.stale ? (zh ? "复核上次比较" : "Review previous comparison") :
    continuation?.unresolved ? (zh ? "继续核查" : "Continue checking") :
    continuation?.status === "ready" && !continuation.savedRevision ? (zh ? "记录这次判断" : "Record a judgment") :
    continuation ? (zh ? "继续上次比较" : "Resume comparison") :
    canCompare ? (zh ? "比较这两篇" : "Compare these papers") : (zh ? "去材料选论文" : "Choose papers");
  const comparisonStep = saved?.unresolved || (gap && !synthesis?.stale ? (zh ? gap.textZh : gap.textEn) : "") || firstCheck;
  return <div className="pi-route-assessment" id="route-follow-up">
    <section className="pi-assessment-question" aria-labelledby="route-assessment-question">
      <header><p>{routeQuestion ? (zh ? "当前研究问题" : "Research question") : (zh ? "建议从这个问题读起" : "A question to start with")}</p>
        <div>
          {(saved || continuation || children) && <button type="button" className="pi-assessment-secondary" onClick={() => focusWorkspaceSection("#route-assessment-check")}>
            {zh ? "跳到下一步核查" : "Jump to the next check"}</button>}
          <button type="button" className="pi-assessment-secondary" onClick={onEditQuestion}>{routeQuestion ?
            (zh ? "编辑研究问题" : "Edit research question") : (zh ? "设置研究问题" : "Set research question")}</button>
        </div>
      </header>
      <h2 id="route-assessment-question" data-long={readingQuestion.length > 85}><MathText inline>{readingQuestion}</MathText></h2>
    </section>
    <section className="pi-assessment-reading" aria-labelledby="route-assessment-reading">
      <header><h2 id="route-assessment-reading">{zh ? "从哪开始" : "Where to start"}</h2>
        <button type="button" id="route-reading-link" onClick={onReadBasics}>{zh ? "补充基础阅读" : "Build foundations with reading"}</button></header>
      {guide.length ? <div className="pi-assessment-paper-grid">{guide.map((paper, index) => <article key={paper.canonicalId}>
        <p className="pi-assessment-paper-role">{index === 0 ? (zh ? "起读论文" : "Starting paper") : (zh ? "对照论文" : "Paper to compare")}</p>
        <h3>{paper.paperId ? <button type="button" onClick={() => onPaper(paper.paperId!, readingQuestion)}><MathText inline>{paper.title}</MathText></button> :
          /^https?:\/\//i.test(paper.url) ? <a href={paper.url} target="_blank" rel="noreferrer"><MathText inline>{paper.title}</MathText></a> : <MathText inline>{paper.title}</MathText>}</h3>
        {(paper.venue || paper.publishedAt) && <p className="pi-assessment-byline">{[paper.venue, paper.publishedAt?.slice(0, 4)].filter(Boolean).join(" · ")}</p>}
        {paper.reason && <p><MathText inline>{paper.reason}</MathText></p>}
        {paper.focus && <p className="pi-assessment-focus"><MathText inline>{paper.focus}</MathText></p>}
      </article>)}</div> : <p className="pi-assessment-empty">{zh ? "路线收录材料后，这里会给出起读论文和对照论文。" : "Starting and comparison papers appear here as this route collects material."}</p>}
      {!guide.length && <button type="button" className="pi-assessment-secondary" onClick={onMaterials}>{zh ? "查看路线材料" : "Browse route materials"}</button>}
    </section>
    <section className="pi-assessment-judgment" aria-labelledby="route-assessment-judgment">
      <div className="pi-assessment-check" id="route-assessment-check">
        <h2 id="route-assessment-judgment">{zh ? "下一步核查" : "Next check"}</h2>
        {!children && hasDeployedPair && !routeQuestion && comparisonStep === firstCheck &&
          <h3>{zh ? "核对两篇论文的速率口径" : "Check how the two papers define rate"}</h3>}
        {!children && <p><MathText>{comparisonStep}</MathText></p>}
        {gap && !saved?.unresolved && !synthesis?.stale && !children && <SynthesisSourceDetails sources={gap.sources} locale={locale} />}
        {children}
        {showComparisonAction && <button type="button" className="pi-research-primary" onClick={() => {
          if (continuation) onResume(continuation.id, Boolean(continuation.unresolved && !continuation.stale));
          else if (canCompare && overview) onCompare({ spaceId: overview.spaceId, question: readingQuestion,
            papers: guide.map(({ canonicalId, title }) => ({ canonicalId, title })) });
          else onMaterials();
        }}>{comparisonAction}</button>}
        {failed && !children && <p role="status"><button type="button" className="pi-assessment-secondary" onClick={onRetry}>{zh ? "重试读取比较记录" : "Retry comparison records"}</button></p>}
      </div>
    </section>
    <details className="pi-assessment-evidence" id="route-synthesis-details" open={Boolean(saved?.decision)}>
      <summary>{zh ? "判断与依据" : "Judgments and evidence"}</summary>
      {saved?.decision && <article className="pi-assessment-saved">
        <header><h3>{zh ? "已保存判断" : "Saved judgment"}</h3>
          {saved.savedAt && <time dateTime={saved.savedAt}>{new Date(saved.savedAt).toLocaleDateString(locale)}</time>}</header>
        {saved.stale && <p className="pi-assessment-attention">{zh ? "比较问题或来源有变化，建议按现有依据复核。" : "The comparison question or sources changed. Review the current evidence."}</p>}
        {saved.question && saved.question !== readingQuestion && <p className="pi-assessment-byline"><MathText inline>{saved.question}</MathText></p>}
        <p><MathText>{saved.decision}</MathText></p>
        <button type="button" className="pi-assessment-secondary" onClick={() => onResume(saved.id, false)}>{zh ? "查看比较与依据" : "View comparison and evidence"}</button>
      </article>}
      {evidence}
    </details>
  </div>;
}

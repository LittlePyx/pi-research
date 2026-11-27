"use client";

import type { ReactNode } from "react";
import type { GraphTaskContext } from "../../lib/graph-task";
import { editorialPaperFigure } from "../../lib/editorial-paper-figure";
import { RoutePaperFigure } from "./paper-figure";
import { quantumEditorial } from "../../lib/quantum-experiment-preview.mjs";
import { focusWorkspaceSection } from "../../lib/workspace-section-navigation";
import type { ResearchTrack } from "../../lib/research-map";
import type { RouteComparison, RouteOverview } from "../../lib/route-overview";
import { MathText } from "./math-text";
import type { SynthesisReadingData } from "./synthesis-reading";
import "./route-assessment.css";

const deployedFibrePair = ["10.1038/s41467-022-33919-0", "10.1038/s41586-025-08801-w"];

export function RouteAssessment({ track, locale, figureSpaceId, question, overview, continuation, failed, history, synthesis,
  onPaper, onMaterials, onReadBasics, onEditQuestion, onCompare, onResume, onRetry, readingLinks, children }: {
  track: ResearchTrack; locale: "zh" | "en"; figureSpaceId?: string; question?: string; overview?: RouteOverview | null;
  continuation?: RouteComparison; failed: boolean; history: ReadonlyMap<string, string>;
  synthesis: SynthesisReadingData | null;
  onPaper: (id: string, question: string) => void; onMaterials: () => void; onReadBasics: () => void; onEditQuestion: () => void;
  onCompare: (task: GraphTaskContext) => void; onResume: (id: string, check: boolean) => void; onRetry: () => void;
  readingLinks: ReactNode; children?: ReactNode;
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
    const doi = paper.doi?.toLowerCase();
    const isStart = doi === deployedFibrePair[0];
    const isComparison = doi === deployedFibrePair[1];
    const focus = zh ? editorial?.focus : editorial?.readingExcerpt?.locatorEn;
    const figureLabel = isStart || isComparison ? "1" :
      editorial?.focus?.match(/图\s*(S?\d+)\b/i)?.[1]?.toUpperCase();
    const originals = editorialPaperFigure(paper.doi, paper.url);
    const figures = [originals?.figure, ...(originals?.moreFigures || [])];
    return [{ ...paper, paperId: material?.paperId || history.get(canonical),
      eligible: material?.eligibility === "eligible",
      reason: (zh ? paper.rationaleZh : paper.rationaleEn) || (zh ? editorial?.reason : editorial?.readingExcerpt?.contextEn),
      focus: isStart || isComparison ? undefined : focus,
      figureLabel,
      figure: figureLabel ? figures.find(item => item?.label === figureLabel) : originals?.figure,
      figureLink: originals?.linkedFigures?.find(item => item.label === figureLabel),
      followUpFigure: isStart ? figures.find(item => item?.label === "2") : undefined,
      cue: isStart ? (zh ? "从维也纳的光源往两边看，找到通向两座接收站的 129 公里与 119 公里光纤。" :
        "Trace the 129 km and 119 km fibers from the source in Vienna to the two receiver stations.") :
        isComparison ? (zh ? "从两端发送站沿光纤追到中间接收站，对照经典服务链路和量子链路。" :
          "Trace both transmitters to the central receiver and compare the service and quantum fibers.") : undefined }];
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
      <header><h2 id="route-assessment-reading">{zh ? "建议先读" : "Where to start"}</h2>
        <button type="button" id="route-reading-link" onClick={onReadBasics}>{zh ? "补充基础阅读" : "Build foundations with reading"}</button></header>
      {guide.length ? <div className="pi-assessment-paper-grid">{guide.map((paper, index) => <article key={paper.canonicalId}>
        <header><p className="pi-assessment-paper-role">{index === 0 ? (zh ? "起读论文" : "Starting paper") : (zh ? "对照论文" : "Paper to compare")}</p>
        <h3>{paper.paperId ? <button type="button" onClick={() => onPaper(paper.paperId!, readingQuestion)}><MathText inline>{paper.title}</MathText></button> :
          /^https?:\/\//i.test(paper.url) ? <a href={paper.url} target="_blank" rel="noreferrer"><MathText inline>{paper.title}</MathText></a> : <MathText inline>{paper.title}</MathText>}</h3>
        {(paper.venue || paper.publishedAt) && <p className="pi-assessment-byline">{[paper.venue, paper.publishedAt?.slice(0, 4)].filter(Boolean).join(" · ")}</p>}
        {paper.reason && <p><MathText inline>{paper.reason}</MathText></p>}
        {paper.focus && <p className="pi-assessment-focus"><MathText inline>{paper.focus}</MathText></p>}</header>
        <div>
          {(index === 0 || paper.figureLabel) && <RoutePaperFigure spaceId={figureSpaceId} paperId={paper.paperId} locale={locale}
            initial={paper.figure} readingCue={paper.cue}
            reference={paper.figureLabel ? { label: paper.figureLabel, sourceUrl: paper.doi ? "https://doi.org/" + paper.doi : paper.url } : undefined} />}
          {!paper.figure && paper.figureLink && <a className="pi-assessment-figure-source" target="_blank" rel="noreferrer"
            href={paper.figureLink.sourceUrl}>{zh ? "到原文查看图 " : "View original figure "}{paper.figureLink.label} ↗</a>}
          {paper.followUpFigure && <details className="pi-assessment-followup-figure">
            <summary>{zh ? "图 2 · 长时间运行" : "Fig. 2 · Long-term operation"}</summary>
            <RoutePaperFigure initial={paper.followUpFigure} locale={locale}
              readingCue={zh ? "沿时间轴看误码率何时上升，再核对偏振校准前后的符合计数。" :
                "Follow the error rate over time, then check the coincidence counts before and after polarization alignment."} />
          </details>}
        </div>
      </article>)}</div> : <p className="pi-assessment-empty">{zh ? "路线收录材料后，这里会给出起读论文和对照论文。" : "Starting and comparison papers appear here as this route collects material."}</p>}
      {!guide.length && <button type="button" className="pi-assessment-secondary" onClick={onMaterials}>{zh ? "查看路线材料" : "Browse route materials"}</button>}
    </section>
    <section className="pi-assessment-judgment" aria-labelledby="route-assessment-judgment">
      <div className="pi-assessment-check" id="route-assessment-check">
        <h2 id="route-assessment-judgment">{zh ? "下一步核查" : "Next check"}</h2>
        {!children && hasDeployedPair && !routeQuestion && comparisonStep === firstCheck &&
          <h3>{zh ? "核对两篇论文的速率口径" : "Check how the two papers define rate"}</h3>}
        {!children && <p><MathText>{comparisonStep}</MathText></p>}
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
    {readingLinks}
  </div>;
}

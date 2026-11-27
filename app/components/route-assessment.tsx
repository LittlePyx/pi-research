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

export function RouteAssessment({ track, locale, question, overview, continuation, failed, history, synthesis, synthesisLoading,
  synthesisError, onPaper, onMaterials, onReadBasics, onEditQuestion, onCompare, onResume, onRetry, onSynthesis, onSynthesisDetails, children }: {
  track: ResearchTrack; locale: "zh" | "en"; question?: string; overview?: RouteOverview | null;
  continuation?: RouteComparison; failed: boolean; history: ReadonlyMap<string, string>;
  synthesis: (SynthesisReadingData & { canGenerate: boolean }) | null; synthesisLoading: boolean; synthesisError: boolean;
  onPaper: (id: string, question: string) => void; onMaterials: () => void; onReadBasics: () => void; onEditQuestion: () => void;
  onCompare: (task: GraphTaskContext) => void; onResume: (id: string, check: boolean) => void; onRetry: () => void;
  onSynthesis: () => void; onSynthesisDetails: () => void; children?: ReactNode;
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
  const findings = ["consensus", "qualification", "disagreement", "method_lineage"].flatMap(kind =>
    conclusions.find(item => item.kind === kind) || []).slice(0, 3);
  const gap = conclusions.find(item => item.id === synthesis?.nextSearchSourceStatementId && item.kind === "evidence_gap")
    || conclusions.find(item => item.kind === "evidence_gap");
  const canCompare = Boolean(overview && guide.length === 2 && guide.every(paper => paper.eligible));
  const showComparisonAction = !children && (continuation || canCompare || track.papers.length > 0);
  const comparisonAction = continuation?.stale ? (zh ? "复核上次比较" : "Review previous comparison") :
    continuation?.unresolved ? (zh ? "继续核查" : "Continue checking") :
    continuation?.status === "ready" && !continuation.savedRevision ? (zh ? "记录这次判断" : "Record a judgment") :
    continuation ? (zh ? "继续上次比较" : "Resume comparison") :
    canCompare ? (zh ? "比较这两篇" : "Compare these papers") : (zh ? "去材料选论文" : "Choose papers");
  const showSynthesisAction = Boolean(synthesis?.canGenerate && (!conclusions.length || synthesis.stale));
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
      <header><h2 id="route-assessment-judgment">{zh ? "读完怎么判断" : "What to check as you read"}</h2></header>
      {saved?.decision && <article className="pi-assessment-saved">
        <header><h3>{zh ? "已保存判断" : "Saved judgment"}</h3>
          {saved.savedAt && <time dateTime={saved.savedAt}>{new Date(saved.savedAt).toLocaleDateString(locale)}</time>}</header>
        {saved.stale && <p className="pi-assessment-attention">{zh ? "比较问题或来源有变化，建议按现有依据复核。" : "The comparison question or sources changed. Review the current evidence."}</p>}
        {saved.question && saved.question !== readingQuestion && <p className="pi-assessment-byline"><MathText inline>{saved.question}</MathText></p>}
        <p><MathText>{saved.decision}</MathText></p>
        <button type="button" className="pi-assessment-secondary" onClick={() => onResume(saved.id, false)}>{zh ? "查看比较与依据" : "View comparison and evidence"}</button>
      </article>}
      {findings.length > 0 && <div className="pi-assessment-draft">
        <h3>{synthesis?.stale ? (zh ? "上一版综合 · 待复核" : "Previous synthesis · review needed") :
          (zh ? "Pi 综合草案 · 待核查" : "Pi synthesis draft · to check")}</h3>
        {findings.map(item => <article key={item.id}>
          <h4><MathText inline>{zh ? item.titleZh : item.titleEn}</MathText></h4>
          <p><MathText>{zh ? item.textZh : item.textEn}</MathText></p>
          <SynthesisSourceDetails sources={item.sources} locale={locale} />
        </article>)}
      </div>}
      <div className="pi-assessment-check" id="route-assessment-check">
        <h3>{zh ? "下一步核查" : "Next check"}</h3>
        <p><MathText>{saved?.unresolved || (gap && !synthesis?.stale ? (zh ? gap.textZh : gap.textEn) : "") || firstCheck}</MathText></p>
        {gap && !saved?.unresolved && !synthesis?.stale && <SynthesisSourceDetails sources={gap.sources} locale={locale} />}
        {children}
        <div className="pi-assessment-actions">
          {showComparisonAction && <button type="button" className="pi-research-primary" onClick={() => {
            if (continuation) onResume(continuation.id, Boolean(continuation.unresolved && !continuation.stale));
            else if (canCompare && overview) onCompare({ spaceId: overview.spaceId, question: readingQuestion,
              papers: guide.map(({ canonicalId, title }) => ({ canonicalId, title })) });
            else onMaterials();
          }}>{comparisonAction}</button>}
          {showSynthesisAction && <button type="button" className="pi-assessment-secondary" disabled={synthesisLoading} onClick={onSynthesis}>
            {synthesisLoading ? (zh ? "正在整理依据…" : "Gathering evidence…") : (zh ? "生成带依据的研判草案" : "Draft a source-linked assessment")}</button>}
          {conclusions.length > 0 && <button type="button" className="pi-assessment-secondary" onClick={onSynthesisDetails}>{zh ? "展开完整综合" : "Open full synthesis"}</button>}
          {failed && <button type="button" className="pi-assessment-secondary" onClick={onRetry}>{zh ? "重试读取比较记录" : "Retry comparison records"}</button>}
        </div>
        {(synthesisError || synthesisLoading && !synthesis) && <p className="pi-assessment-byline" role="status">
          {synthesisError ? (zh ? "跨论文综合暂未载入。" : "Synthesis is temporarily unavailable.") :
            (zh ? "正在读取跨论文依据…" : "Loading cross-paper evidence…")}</p>}
      </div>
    </section>
  </div>;
}

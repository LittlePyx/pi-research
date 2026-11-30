"use client";

import { useState } from "react";
import { plainMathText } from "../../lib/math-text";
import { MathText } from "./math-text";
import { RoutePaperFigure } from "./paper-figure";
import "./synthesis-reading.css";

type Source = { claimId: string; paperId: string; title: string; authors: string; venue: string; publishedAt: string | null; evidenceQuote: string; locator: string; sourceUrl: string; evidenceLevel: string };
type Statement = { id: string; kind: string; titleZh: string; titleEn: string; textZh: string; textEn: string; confidence: number; sources: Source[] };
export type SynthesisReadingData = { questionZh: string; questionEn: string; overviewZh: string; overviewEn: string; changeSummaryZh: string; changeSummaryEn: string; statements: Statement[]; stale: boolean; status: string; sourcePaperCount: number; nextSearchQuery: string; nextSearchSourceStatementId: string | null };

function excerptFigure(source: Source, zh: boolean) {
  if (!source.evidenceQuote || source.evidenceLevel === "metadata") return;
  // Fig. 2 plots the same 110-hour run using a specified coincidence window.
  if (/^https:\/\/(?:(?:www\.)?nature\.com\/articles\/s41467-022-33919-0|doi\.org\/10\.1038\/s41467-022-33919-0|pmc\.ncbi\.nlm\.nih\.gov\/articles\/PMC9576737)(?:[/?#]|$)/i.test(source.sourceUrl) &&
      /stable\s+detected\s+pair\s+rates\b.{0,25}\bover\s+110\s*h\b/i.test(source.evidenceQuote.replace(/<[^>]*>/g, "").replace(/\s+/g, " "))) {
    return { label: "2", sourceUrl: source.sourceUrl, cue: zh ?
      "核对 110 小时运行记录。图中采用 114 ps 符合窗，计数约为每秒 7.7 次。" :
      "Check the 110-hour run. The figure uses a 114 ps coincidence window and shows around 7.7 counts per second." };
  }
  if (source.evidenceLevel !== "fulltext") return;
  const text = source.locator + " " + source.evidenceQuote;
  const labels = new Set(Array.from(text.matchAll(/(?:\bfig(?:ure)?\.?\s+|图\s*)(S?\d{1,3})(?:[a-z])?(?![\w]|\s*(?:[–—,-]|\band\b|及|和|、)\s*S?\d)/gi),
    match => match[1].toUpperCase()));
  const [label] = labels;
  if (labels.size === 1) return { label, sourceUrl: source.sourceUrl, cue: undefined };
}

export function SynthesisSourceDetails({ sources, locale, figureSpaceId }: { sources: Source[]; locale: "zh" | "en"; figureSpaceId?: string }) {
  const zh = locale === "zh";
  const [expanded, setExpanded] = useState(false);
  const byPaper = new Map<string, Source[]>();
  for (const source of sources) {
    const entries = byPaper.get(source.paperId);
    if (entries) entries.push(source);
    else byPaper.set(source.paperId, [source]);
  }
  return <details className="pi-synthesis-source-disclosure" onToggle={event => setExpanded(event.currentTarget.open)}>
    <summary>{zh ? `核对出处 · ${byPaper.size} 篇论文` : `Check sources · ${byPaper.size} papers`}</summary>
    <div className="pi-synthesis-source-list">{Array.from(byPaper.values(), ([paper, ...otherExcerpts]) =>
      <article key={paper.paperId}>
        <h4><MathText inline>{paper.title}</MathText></h4>
        <p className="pi-synthesis-bibliography">{[paper.venue, paper.publishedAt?.slice(0, 4)].filter(Boolean).join(" · ")}</p>
        {[paper, ...otherExcerpts].map(source => {
          const reference = expanded && figureSpaceId ? excerptFigure(source, zh) : undefined;
          const level = source.evidenceLevel === "abstract" ? (zh ? "摘要" : "Abstract") :
            source.evidenceLevel === "fulltext" ? (zh ? "正文" : "Full text") : (zh ? "已存证据" : "Saved evidence");
          const locator = source.locator?.trim();
          return <div className="pi-synthesis-excerpt" key={source.claimId}>
            <div className="pi-synthesis-excerpt-origin">
              <span>{level}{locator && !/^(?:abstract|摘要|full text|正文)$/i.test(locator) && <> · <MathText inline>{locator}</MathText></>}</span>
              {/^https?:\/\//i.test(source.sourceUrl) && <a href={source.sourceUrl} target="_blank" rel="noreferrer">{zh ? "打开来源" : "Open source"} ↗</a>}
            </div>
            {source.evidenceQuote && <blockquote><MathText>{source.evidenceQuote}</MathText></blockquote>}
            {reference && <RoutePaperFigure spaceId={figureSpaceId} paperId={source.paperId} locale={locale}
              reference={reference} readingCue={reference.cue} />}
          </div>;
        })}
      </article>
    )}</div>
  </details>;
}

export function SynthesisReading({ synthesis: s, locale, figureSpaceId, scope, onScanGap }: {
  synthesis: SynthesisReadingData; locale: "zh" | "en"; figureSpaceId?: string; scope: string; onScanGap: () => void;
}) {
  const zh = locale === "zh";
  const [selected, setSelected] = useState("");
  const active = s.statements.find(item => item.id === selected) || s.statements[0];
  if (!active) return null;
  const previousFocus = zh ? s.questionZh : s.questionEn;
  const overview = zh ? s.overviewZh : s.overviewEn;
  const changeSummary = zh ? s.changeSummaryZh : s.changeSummaryEn;
  const labels: Record<string, string> = zh ?
    { consensus: "共同结论", disagreement: "分歧", qualification: "适用条件", method_lineage: "方法联系", evidence_gap: "证据缺口" } :
    { consensus: "Shared findings", disagreement: "Disagreement", qualification: "Conditions", method_lineage: "Method connections", evidence_gap: "Evidence gap" };
  const statementTitle = (item: Statement) => zh ? item.titleZh : item.titleEn;
  const next = s.statements.find(item => item.id === s.nextSearchSourceStatementId && item.kind === "evidence_gap");
  const search = s.nextSearchQuery && <div className="pi-synthesis-next-step">
    <button type="button" className="pi-route-control" disabled={s.stale} onClick={onScanGap}>{zh ? "检索相关材料" : "Search related material"}</button>
    <details><summary>{zh ? "查看检索式" : "View search query"}</summary><code>{s.nextSearchQuery}</code></details>
  </div>;

  return <div className="pi-synthesis-reading">
    {s.stale && <p className="pi-route-inline-notice" role="status">{zh ? "材料已变化，请按当前证据重新核对上一版判断。" : "Materials changed. Review the previous findings against current evidence."}</p>}
    <section className="pi-synthesis-overview" aria-labelledby="synthesis-overview-title">
      <h2 id="synthesis-overview-title">{zh ? "路线证据概览" : "Evidence across this route"}</h2>
      {overview && <p><MathText>{overview}</MathText></p>}
      {scope && <p className="pi-synthesis-scope"><MathText>{scope}</MathText></p>}
    </section>
    <section className="pi-synthesis-findings" aria-label={zh ? "证据判断与来源" : "Findings and sources"} data-multiple={s.statements.length > 1}>
      {s.statements.length > 1 && <>
        <div className="pi-synthesis-picker" role="group" aria-label={zh ? "选择判断" : "Choose a finding"}>
          {s.statements.map(item => <button type="button" key={item.id} aria-pressed={active.id === item.id} onClick={() => setSelected(item.id)}>
            <small>{labels[item.kind] || item.kind}</small>
            <MathText inline>{statementTitle(item)}</MathText>
          </button>)}
        </div>
        <label className="pi-synthesis-select">{zh ? "选择判断" : "Choose a finding"}
          <select value={active.id} onChange={event => setSelected(event.target.value)}>
            {s.statements.map(item => <option key={item.id} value={item.id}>{labels[item.kind] || item.kind} · {plainMathText(statementTitle(item))}</option>)}
          </select>
        </label>
      </>}
      <article className="pi-synthesis-finding" key={active.id}>
        <p className="pi-synthesis-kind">{labels[active.kind] || active.kind}</p>
        <h3><MathText inline>{statementTitle(active)}</MathText></h3>
        <div className="pi-synthesis-finding-body">
          <p><MathText>{zh ? active.textZh : active.textEn}</MathText></p>
          {active.sources.length > 0 && <SynthesisSourceDetails sources={active.sources} locale={locale} figureSpaceId={figureSpaceId} />}
          {active.id === next?.id && search}
        </div>
      </article>
    </section>
    {!next && search && <details className="pi-synthesis-context"><summary>{zh ? "补查依据" : "Find additional evidence"}</summary>{search}</details>}
    <footer className="pi-synthesis-meta">
      {changeSummary || previousFocus ? <details className="pi-synthesis-context">
        <summary>{zh ? `小结版本 · ${s.sourcePaperCount} 篇论文` : `Summary version · ${s.sourcePaperCount} papers`}</summary>
        {changeSummary && <p><MathText>{changeSummary}</MathText></p>}
        {previousFocus && <p><strong>{zh ? "上一版小结的切入点（Pi 生成）" : "Focus chosen by Pi for the previous summary"}</strong><br />
          <MathText inline>{previousFocus}</MathText></p>}
      </details> : <span>{zh ? `综合 ${s.sourcePaperCount} 篇论文` : `Based on ${s.sourcePaperCount} papers`}</span>}
      <span>{zh ? "Pi 整理 · 引用前请核对原文" : "Summarized by Pi · Check original sources before citing"}</span>
    </footer>
  </div>;
}

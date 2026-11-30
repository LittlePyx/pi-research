"use client";

import { useState } from "react";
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
        <h4>{/^https?:\/\//i.test(paper.sourceUrl)
          ? <a href={paper.sourceUrl} target="_blank" rel="noreferrer"><MathText inline>{paper.title}</MathText></a>
          : <MathText inline>{paper.title}</MathText>}</h4>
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

export function SynthesisReading({ synthesis: s, locale, figureSpaceId, onScanGap }: {
  synthesis: SynthesisReadingData; locale: "zh" | "en"; figureSpaceId?: string; onScanGap: () => void;
}) {
  const zh = locale === "zh";
  const overview = zh ? s.overviewZh : s.overviewEn;
  const changeSummary = zh ? s.changeSummaryZh : s.changeSummaryEn;
  const sources = s.statements.flatMap(statement => statement.sources);
  const paperIds = new Set(sources.map(source => source.paperId));
  const fullTexts = new Set(sources.filter(source => source.evidenceLevel === "fulltext").map(source => source.paperId));
  const datedPapers = new Map(sources.filter(source => /^\d{4}(?:-|$)/.test(source.publishedAt || ""))
    .map(source => [source.paperId, source.publishedAt!.slice(0, 4)]));
  const years = Array.from(datedPapers.values()).sort();
  const yearRange = years[0] === years[years.length - 1] ? years[0] : years[0] + "–" + years[years.length - 1];
  const coverage = [
    zh ? `本次引用 ${paperIds.size} 篇论文` : `Papers cited: ${paperIds.size}`,
    years.length && (datedPapers.size < paperIds.size ? (zh ? "已知年份 " : "Known years: ") : "") + yearRange,
    zh ? `${fullTexts.size} 篇核对到正文` : `Checked against full text: ${fullTexts.size}`,
  ].filter(Boolean).join(" · ");

  const findings = s.statements.filter(item => !["qualification", "evidence_gap", "disagreement"].includes(item.kind));
  const conditions = s.statements.filter(item => item.kind === "qualification");
  const linked = new Map<string, Statement[]>();
  const separate: Statement[] = [];
  for (const condition of conditions) {
    // Older summaries store conditions separately. Only attach one when its exact citations
    // identify a single finding. Shared paper titles alone do not establish that relationship.
    const matches = findings.filter(finding => condition.sources.length > 0 && condition.sources.every(source =>
      finding.sources.some(citation => citation.claimId === source.claimId)));
    if (matches.length === 1) {
      const id = matches[0].id;
      linked.set(id, [...(linked.get(id) || []), condition]);
    } else separate.push(condition);
  }
  const groups = [
    { id: "progress", title: zh ? "主要进展" : "Key findings", findings: [...findings, ...separate] },
    { id: "questions", title: zh ? "还有哪些问题" : "What remains open", findings:
      s.statements.filter(item => item.kind === "evidence_gap" || item.kind === "disagreement") },
  ];
  const next = s.statements.find(item => item.id === s.nextSearchSourceStatementId && item.kind === "evidence_gap");
  const search = s.nextSearchQuery && <div className="pi-synthesis-next-step">
    <button type="button" className="pi-route-control" disabled={s.stale} onClick={onScanGap}>{zh ? "检索相关材料" : "Search related material"}</button>
    <details><summary>{zh ? "查看检索式" : "View search query"}</summary><code>{s.nextSearchQuery}</code></details>
  </div>;

  return <div className="pi-synthesis-reading">
    {s.stale && <p className="pi-route-inline-notice" role="status">{zh ? "材料已变化，请按当前证据重新核对上一版判断。" : "Materials changed. Review the previous findings against current evidence."}</p>}
    <section className="pi-synthesis-overview" aria-labelledby="synthesis-overview-title">
      <h2 id="synthesis-overview-title">{zh ? "从这些论文看" : "What these papers show"}</h2>
      <p className="pi-synthesis-scope">{coverage}</p>
      {overview && <p><MathText>{overview}</MathText></p>}

    </section>
    <div className="pi-synthesis-findings" role="region" aria-label={zh ? "证据判断与来源" : "Findings and sources"}>
      {groups.filter(group => group.findings.length).map(group => <section className="pi-synthesis-group" key={group.id} aria-labelledby={"synthesis-" + group.id}>
        <h2 id={"synthesis-" + group.id}>{group.title}</h2>
        {group.findings.map(item => <article className="pi-synthesis-finding" key={item.id}>
          {item.kind === "disagreement" && <small>{zh ? "论文结果有分歧" : "Conflicting findings"}</small>}
          {item.kind === "evidence_gap" && <small>{zh ? "当前材料待补查" : "To check in this collection"}</small>}
          {item.kind === "qualification" && <small>{zh ? "适用条件" : "Conditions"}</small>}
          <h3><MathText inline>{zh ? item.titleZh : item.titleEn}</MathText></h3>
          <div className="pi-synthesis-finding-body">
            <p><MathText>{zh ? item.textZh : item.textEn}</MathText></p>
            {item.sources.length > 0 && <SynthesisSourceDetails sources={item.sources} locale={locale} figureSpaceId={figureSpaceId} />}
            {linked.get(item.id)?.map(condition => <section className="pi-finding-condition" key={condition.id} aria-label={zh ? "适用条件" : "Conditions"}>
              <h4>{zh ? "适用条件" : "Conditions"} · <MathText inline>{zh ? condition.titleZh : condition.titleEn}</MathText></h4>
              <p><MathText>{zh ? condition.textZh : condition.textEn}</MathText></p>
              <SynthesisSourceDetails sources={condition.sources} locale={locale} figureSpaceId={figureSpaceId} />
            </section>)}
            {item.id === next?.id && search}
          </div>
        </article>)}
      </section>)}
    </div>
    {!next && search && <details className="pi-synthesis-context"><summary>{zh ? "补查依据" : "Find additional evidence"}</summary>{search}</details>}
    <footer className="pi-synthesis-meta">
      {changeSummary && <details className="pi-synthesis-context">
        <summary>{zh ? "本次更新" : "Version notes"}</summary>
        <p><MathText>{changeSummary}</MathText></p>
      </details>}
      <span>{zh ? "Pi 整理 · 引用前请核对原文" : "Summarized by Pi · Check original sources before citing"}</span>
    </footer>
  </div>;
}

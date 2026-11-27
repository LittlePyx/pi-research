"use client";

import { useState } from "react";
import { plainMathText } from "../../lib/math-text";
import { MathText } from "./math-text";
import "./synthesis-reading.css";

type Source = { claimId: string; paperId: string; title: string; authors: string; venue: string; publishedAt: string | null; evidenceQuote: string; locator: string; sourceUrl: string; evidenceLevel: string };
type Statement = { id: string; kind: string; titleZh: string; titleEn: string; textZh: string; textEn: string; confidence: number; sources: Source[] };
export type SynthesisReadingData = { questionZh: string; questionEn: string; overviewZh: string; overviewEn: string; changeSummaryZh: string; changeSummaryEn: string; statements: Statement[]; stale: boolean; status: string; sourcePaperCount: number; confidence: number; nextSearchQuery: string; nextSearchSourceStatementId: string | null };

export function SynthesisSourceDetails({ sources, locale }: { sources: Source[]; locale: "zh" | "en" }) {
  const zh = locale === "zh";
  const byPaper = new Map<string, Source[]>();
  for (const source of sources) {
    const entries = byPaper.get(source.paperId);
    if (entries) entries.push(source);
    else byPaper.set(source.paperId, [source]);
  }
  return <details className="pi-synthesis-source-disclosure">
    <summary>{zh ? `核对出处 · ${byPaper.size} 篇论文` : `Check sources · ${byPaper.size} papers`}</summary>
    <div className="pi-synthesis-source-list">{Array.from(byPaper.values(), ([paper, ...otherExcerpts]) =>
      <article key={paper.paperId}>
        <h4><MathText inline>{paper.title}</MathText></h4>
        <p className="pi-synthesis-bibliography">{[paper.venue, paper.publishedAt?.slice(0, 4)].filter(Boolean).join(" · ")}</p>
        {[paper, ...otherExcerpts].map(source => <div className="pi-synthesis-excerpt" key={source.claimId}>
          {source.evidenceQuote && <blockquote><MathText>{source.evidenceQuote}</MathText></blockquote>}
          <footer>
            <span>{[
              source.evidenceLevel === "abstract" ? (zh ? "摘要" : "Abstract") :
                source.evidenceLevel === "fulltext" ? (zh ? "正文" : "Full text") : (zh ? "已存证据" : "Saved evidence"),
              source.locator,
            ].filter(Boolean).join(" · ")}</span>
            {/^https?:\/\//i.test(source.sourceUrl) && <a href={source.sourceUrl} target="_blank" rel="noreferrer">{zh ? "打开来源" : "Open source"} ↗</a>}
          </footer>
        </div>)}
      </article>
    )}</div>
  </details>;
}

export function SynthesisReading({ synthesis: s, locale, onScanGap }: { synthesis: SynthesisReadingData; locale: "zh" | "en"; onScanGap: () => void }) {
  const zh = locale === "zh";
  const [selected, setSelected] = useState("");
  const active = s.statements.find(item => item.id === selected) || s.statements[0];
  if (!active) return null;
  const labels: Record<string, string> = zh ?
    { consensus: "共同结论", disagreement: "分歧", qualification: "适用条件", method_lineage: "方法联系", evidence_gap: "证据缺口" } :
    { consensus: "Shared findings", disagreement: "Disagreement", qualification: "Conditions", method_lineage: "Method connections", evidence_gap: "Evidence gap" };
  const statementTitle = (item: Statement) => zh ? item.titleZh : item.titleEn;
  const next = s.statements.find(item => item.id === s.nextSearchSourceStatementId && item.kind === "evidence_gap");
  const search = s.nextSearchQuery && <div className="pi-synthesis-next-step">
    <details><summary>{zh ? "查看检索式" : "View search query"}</summary><code>{s.nextSearchQuery}</code></details>
    <button type="button" className="pi-route-text-action" disabled={s.stale} onClick={onScanGap}>{zh ? "检索相关材料" : "Search related material"}</button>
  </div>;

  return <div className="pi-synthesis-reading">
    {s.stale && <p className="pi-route-inline-notice" role="status">{zh ? "材料已变化，请按当前证据重新核对上一版判断。" : "Materials changed. Review the previous findings against current evidence."}</p>}
    {s.status === "partial" && <p className="pi-route-inline-notice">{zh ? "以下为本次草案已完成的部分。" : "Showing the completed parts of this draft."}</p>}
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
          {active.sources.length > 0 && <SynthesisSourceDetails sources={active.sources} locale={locale} />}
          {active.id === next?.id && search}
        </div>
      </article>
    </section>
    {!next && search && <details className="pi-synthesis-context"><summary>{zh ? "补查依据" : "Find additional evidence"}</summary>{search}</details>}
    <details className="pi-synthesis-context">
      <summary>{zh ? `综合范围与版本 · ${s.sourcePaperCount} 篇论文` : `Scope and version · ${s.sourcePaperCount} papers`}</summary>
      <p><strong><MathText inline>{zh ? s.questionZh : s.questionEn}</MathText></strong></p>
      <p><MathText>{zh ? s.overviewZh : s.overviewEn}</MathText></p>
      {(zh ? s.changeSummaryZh : s.changeSummaryEn) && <p><MathText>{zh ? s.changeSummaryZh : s.changeSummaryEn}</MathText></p>}
      <p>{zh ? `Pi 综合置信度 ${s.confidence}%（模型评估）` : `Pi synthesis confidence: ${s.confidence}% (model assessment)`}</p>
    </details>
  </div>;
}

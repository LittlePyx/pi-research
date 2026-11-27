import { MathText } from "./math-text";
import "./synthesis-reading.css";

type Source = { claimId: string; paperId: string; title: string; authors: string; venue: string; publishedAt: string | null; evidenceQuote: string; locator: string; sourceUrl: string; evidenceLevel: string };
type Statement = { id: string; kind: string; titleZh: string; titleEn: string; textZh: string; textEn: string; confidence: number; sources: Source[] };
export type SynthesisReadingData = { questionZh: string; questionEn: string; overviewZh: string; overviewEn: string; changeSummaryZh: string; changeSummaryEn: string; statements: Statement[]; stale: boolean; status: string; sourcePaperCount: number; confidence: number; nextSearchQuery: string; nextSearchSourceStatementId: string | null };

export function SynthesisSourceDetails({ sources, locale }: { sources: Source[]; locale: "zh" | "en" }) {
  const zh = locale === "zh";
  return <details className="pi-synthesis-source-disclosure"><summary>{zh ? `核对出处 · ${new Set(sources.map(source => source.paperId)).size} 篇论文` : `Check sources · ${new Set(sources.map(source => source.paperId)).size} papers`}</summary>
    <div className="pi-synthesis-source-list">{sources.map(source => <article key={source.claimId}>
      <p className="pi-synthesis-eyebrow">{source.evidenceLevel === "abstract" ? (zh ? "摘要片段" : "Abstract excerpt") :
        source.evidenceLevel === "fulltext" ? (zh ? "正文片段" : "Full-text excerpt") : (zh ? "已保存的证据片段" : "Saved evidence excerpt")}</p>
      <h4><MathText inline>{source.title}</MathText></h4><p className="pi-synthesis-bibliography">{[source.authors, source.publishedAt?.slice(0, 4), source.venue].filter(Boolean).join(" · ")}</p>
      {source.evidenceQuote && <blockquote><MathText>{source.evidenceQuote}</MathText></blockquote>}
      <footer><span>{source.locator || (zh ? "具体位置待核对" : "Exact location needs checking")}</span>{/^https?:\/\//i.test(source.sourceUrl) && <a href={source.sourceUrl} target="_blank" rel="noreferrer">{zh ? "打开来源" : "Open source"} ↗</a>}</footer>
    </article>)}</div>
  </details>;
}

export function SynthesisReading({ synthesis: s, locale, onScanGap }: { synthesis: SynthesisReadingData; locale: "zh" | "en"; onScanGap: () => void }) {
  const zh = locale === "zh";
  const labels: Record<string, string> = zh ?
    { consensus: "共同结论", disagreement: "分歧", qualification: "适用条件", method_lineage: "方法联系", evidence_gap: "证据缺口" } :
    { consensus: "Shared findings", disagreement: "Disagreement", qualification: "Conditions", method_lineage: "Method connections", evidence_gap: "Evidence gap" };
  const next = s.statements.find(item => item.id === s.nextSearchSourceStatementId && item.kind === "evidence_gap");
  const search = s.nextSearchQuery && <div className="pi-synthesis-next-step">
    <details><summary>{zh ? "查看检索式" : "View search query"}</summary><code>{s.nextSearchQuery}</code></details>
    <button type="button" disabled={s.stale} onClick={onScanGap}>{zh ? "检索相关材料" : "Search related material"}</button>
  </div>;

  return <div className="pi-synthesis-reading">
    {s.stale && <p className="pi-synthesis-notice" role="status">{zh ? "材料已变化，请按当前证据重新核对上一版判断。" : "Materials changed. Review the previous findings against current evidence."}</p>}
    {s.status === "partial" && <p className="pi-synthesis-notice">{zh ? "本次综合尚未完成，以下是目前保留的判断。" : "This synthesis is incomplete. These are the findings retained so far."}</p>}
    <details className="pi-synthesis-question">
      <summary>{zh ? `综合范围 · ${s.sourcePaperCount} 篇论文` : `Scope · ${s.sourcePaperCount} papers`}</summary>
      <p><strong><MathText inline>{zh ? s.questionZh : s.questionEn}</MathText></strong></p>
      <p><MathText>{zh ? s.overviewZh : s.overviewEn}</MathText></p>
    </details>
    <section className="pi-synthesis-findings" aria-label={zh ? "证据判断与来源" : "Findings and sources"}>
      {s.statements.map(item => <article className="pi-synthesis-finding" key={item.id}>
        <p className="pi-synthesis-eyebrow">{labels[item.kind] || item.kind}</p>
        <h4><MathText inline>{zh ? item.titleZh : item.titleEn}</MathText></h4>
        <div className="pi-synthesis-finding-body">
          <p><MathText>{zh ? item.textZh : item.textEn}</MathText></p>
          {item.sources.length > 0 && <SynthesisSourceDetails sources={item.sources} locale={locale} />}
          {item.id === next?.id && search}
        </div>
      </article>)}
    </section>
    {!next && search && <section className="pi-synthesis-finding"><h4>{zh ? "补查依据" : "Find additional evidence"}</h4>{search}</section>}
    <details className="pi-synthesis-version">
      <summary>{zh ? "版本变化与评估信息" : "Revision and assessment information"}</summary>
      <p>{(zh ? s.changeSummaryZh : s.changeSummaryEn) || (zh ? "暂无版本变化说明。" : "No revision note available.")}</p>
      <p>{zh ? `Pi 综合置信度 ${s.confidence}%（模型评估）` : `Pi synthesis confidence: ${s.confidence}% (model assessment)`}</p>
    </details>
  </div>;
}

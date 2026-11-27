import { preparationReviewState, type synthesisPreparation } from "../../lib/synthesis-preparation";
import { MathText } from "./math-text";

export function SynthesisPreparation({ papers, available, locale, onPaper, onMaterials, reviewStages = {} }: {
  papers: ReturnType<typeof synthesisPreparation>; available: number; locale: "zh" | "en";
  onPaper: (id: string) => void; onMaterials: () => void;
  reviewStages?: Record<string, string|null|undefined>;
}) {
  const zh = locale === "zh";
  const states: Record<string, string> = {
    awaiting_abstract: zh ? "待补摘要" : "Abstract needed",
    not_selected: zh ? "评审未入选" : "Not selected in review",
    awaiting_review: zh ? "待质量评审" : "Awaiting review",
    reviewing: zh ? "正在评审" : "Under review",
    ready: zh ? "可用于综合" : "Ready for synthesis",
    needs_confirmation: zh ? "待确认用于路线" : "Needs confirmation",
    needs_evidence: zh ? "待整理可追溯证据" : "Needs traceable evidence",
  };
  return <section className="pi-synthesis-preparation">
    <p>{zh ? `已有 ${available} 篇可用于综合。需要至少 2 篇有可追溯证据的论文。` : `${available} papers qualify. At least two papers with traceable evidence are needed.`}</p>
    <button className="pi-route-text-action" type="button" onClick={onMaterials}>{zh ? "查看路线材料" : "View route materials"}</button>
    {papers.length > 0 && <details className="pi-synthesis-context">
      <summary>{zh ? `查看材料状态 · ${papers.length} 篇` : `Check material status · ${papers.length} papers`}</summary>
      <ul>{papers.map(paper => {
        const state = preparationReviewState(paper.state, reviewStages[paper.id]);
        return <li key={paper.id}>
          <button className="pi-route-text-action" type="button" onClick={() => onPaper(paper.id)}><MathText inline>{paper.title}</MathText></button>
          <p>{states[state] || states.needs_evidence}{state === "needs_confirmation" && !paper.hasGroundedEvidence ? (zh ? " · 证据待整理" : " · Evidence pending") : ""}</p>
        </li>;
      })}</ul>
    </details>}
  </section>;
}

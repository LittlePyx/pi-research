"use client";
import type { ReactNode } from "react";
import type { ResearchTrack } from "../../lib/research-map";
import { routeMaterialState } from "../../lib/route-material-state";
import { MathText } from "./math-text";
import "./research-workspace.css";

export function ResearchLeads({ tracks, locale, query, onQuery, onOpen, discoveryControl }: {
  tracks: ResearchTrack[]; locale: "zh" | "en";
  discoveryControl?: (track: ResearchTrack) => ReactNode;
  query: string;
  onQuery: (value: string) => void;
  onOpen: (track: ResearchTrack) => void;
}) {
  const zh = locale === "zh";
  const matching = tracks.filter(track => `${track.titleZh} ${track.titleEn} ${track.summaryZh} ${track.summaryEn}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  return <section className="pi-research-leads" aria-label={zh ? "研究线索" : "Research leads"}>
    <div className="pi-lead-filter"><input aria-label={zh ? "查找研究线索" : "Find a research lead"} value={query} maxLength={160} onChange={event => onQuery(event.target.value)} placeholder={zh ? "按方向、方法或问题查找线索" : "Find a direction, method or question"} /><span>{matching.length} {zh ? "条线索" : "leads"}</span>{query && <button type="button" onClick={() => onQuery("")}>{zh ? "清除" : "Clear"}</button>}</div>
    {!matching.length && <p className="v2-monitor-empty">{zh ? "没有匹配的线索，请换一个关键词。" : "No matching leads. Try another keyword."}</p>}
    {(["core", "support", "explore"] as const).map(role => {
      const group = matching.filter(t => t.userRole === role);
      if (!group.length) return null;
      const enabled = group.filter(track => track.monitoringStatus !== "paused").length;
      return <section key={role}><header><h2>{role === "core" ? (zh ? "主要研究" : "Main research") : role === "support" ? (zh ? "相关方法与工具" : "Related methods & tools") : (zh ? "待探索线索" : "Exploratory leads")}</h2><span>{group.length} {zh ? "条路线" : group.length === 1 ? "route" : "routes"}{discoveryControl && (zh ? ` · ${enabled} 条已纳入每日扫描` : ` · ${enabled} in the daily scan`)}</span></header>
        {group.map(track => {
          const material = routeMaterialState(track);
          const automatic = Math.min(material.pendingConfirmationCount, track.automaticEvidencePendingCount || 0);
          const manual = material.pendingConfirmationCount - automatic;
          const titleId = `route-lead-title-${track.id}`;
          return <article key={track.id} className="pi-lead-row">
            <h3 aria-labelledby={titleId}><button type="button" className="pi-lead-open" onClick={() => onOpen(track)} aria-label={`${zh ? "进入研究：" : "Open research: "}${zh ? track.titleZh : track.titleEn}`}>
              <span id={titleId}><MathText inline>{zh ? track.titleZh : track.titleEn}</MathText></span>
              <span className="pi-lead-arrow" aria-hidden="true">→</span>
            </button></h3>
            <p className="pi-lead-summary"><MathText>{zh ? track.summaryZh : track.summaryEn}</MathText></p>
            <div className="pi-lead-meta">
              <span className="pi-lead-collection">
                <strong>{zh ? `已收录 ${material.paperIds.length} 篇` : `${material.paperIds.length} collected`}</strong>
                {!!track.automaticEvidenceConfirmedCount && <span>{zh ? `其中 ${track.automaticEvidenceConfirmedCount} 篇自动收录` : `(${track.automaticEvidenceConfirmedCount} added automatically)`}</span>}
              </span>
              {automatic > 0 && <span>{automatic} {zh ? "篇待后台复核" : "awaiting automatic review"}</span>}
              {manual > 0 && <span>{manual} {zh ? "篇可选论文" : "available to add"}</span>}
              {discoveryControl ? discoveryControl(track) : track.monitoringStatus === "paused" && <span>{zh ? "未纳入每日扫描" : "Excluded from daily scan"}</span>}
            </div>
          </article>;
        })}
      </section>;
    })}
  </section>;
}

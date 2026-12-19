import type { ReactNode } from "react";
import type { RouteOverview } from "../../lib/route-overview";
import { activityDay } from "../../lib/workspace-time";
import type { ResearchRouteSubview } from "../../lib/workspace-navigation";
import { InterfaceIcon, type InterfaceIconName } from "./interface-icon";
import { MathText } from "./math-text";
import "./route-secondary-pages.css";

const pages = {
  judgment: { zh: "研究进展", en: "Research progress", icon: "document" },
  tasks: { zh: "下一步研究", en: "Next research steps", icon: "list" },
  question: { zh: "研究问题", en: "Research question", icon: "question" },
  related: { zh: "延伸路线", en: "Related routes", icon: "route" },
  manage: { zh: "调整路线", en: "Adjust route", icon: "settings" },
} satisfies Record<ResearchRouteSubview, { zh: string; en: string; icon: InterfaceIconName }>;

export function RouteSecondaryLinks({ related, attention, active, locale, onOpen }: {
  related: boolean;
  active: ResearchRouteSubview | null | undefined;
  attention: string;
  locale: "zh" | "en";
  onOpen: (page: ResearchRouteSubview) => void;
}) {
  const links = related ? ["related", "manage"] as const : ["manage"] as const;
  return <nav className="pi-route-secondary-links" aria-label={locale === "zh" ? "路线工具" : "Route tools"}>
    {links.map(page => <button type="button" key={page} aria-current={active===page?"page":undefined} id={`route-tool-${page}`} onClick={() => onOpen(page)}>
      <InterfaceIcon name={pages[page].icon} />
      <span>{pages[page][locale]}</span>
      {page === "manage" && attention && <small>{attention}</small>}
    </button>)}
  </nav>;
}

export function RouteSecondaryPage({page,locale,children}:{
  page:ResearchRouteSubview;locale:"zh"|"en";children:ReactNode;
}) {
  return <section className="pi-route-secondary-page" aria-labelledby="route-subpage-title">
    <h2 id="route-subpage-title">{pages[page][locale]}</h2>
    {children}
  </section>;
}

export function RouteSavedJudgment({ saved, locale, onOpen }: {
  saved: NonNullable<RouteOverview["savedJudgment"]>;
  locale: "zh" | "en";
  onOpen: () => void;
}) {
  const zh = locale === "zh";
  return <article className="pi-route-saved-judgment">
    <header><h2>{zh ? "我的判断" : "My judgment"}</h2>
      {saved.savedAt && <time dateTime={activityDay(saved.savedAt) || undefined}>{activityDay(saved.savedAt) || "—"}</time>}
    </header>
    {saved.stale && <p role="status" className="pi-route-inline-notice">{zh ? "比较问题或来源有变化，请按现有依据复核。" : "The question or sources changed. Review the current evidence."}</p>}
    {saved.question && <p className="pi-route-saved-question"><MathText inline>{saved.question}</MathText></p>}
    <p><MathText>{saved.decision}</MathText></p>
    <button type="button" className="pi-route-text-action" onClick={onOpen}>{zh ? "查看比较与依据" : "View comparison and evidence"}</button>
  </article>;
}

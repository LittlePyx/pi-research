import type { ReactNode } from "react";
import type { RouteOverview } from "../../lib/route-overview";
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

export function RouteReadingLinks({ locale, onOpen }: {
  locale: "zh" | "en";
  onOpen: (page: "judgment" | "tasks") => void;
}) {
  const zh = locale === "zh";
  const descriptions = {
    judgment: zh ? "看已收录论文的发现、适用条件和待解问题" : "Explore findings, conditions, and open questions in the collected papers",
    tasks: zh ? "查看接下来要查什么，以及已保存的结果" : "See what to check next and review saved results",
  };
  return <nav className="pi-route-reading-links" aria-label={zh ? "阅读与核查" : "Reading and checks"}>
    {(["judgment", "tasks"] as const).map(page => <button type="button" key={page} onClick={() => onOpen(page)} aria-label={pages[page][locale]}>
      <InterfaceIcon name={pages[page].icon} />
      <span><strong>{pages[page][locale]}</strong><small>{descriptions[page]}</small></span>
      <span className="pi-route-link-chevron" aria-hidden="true" />
    </button>)}
  </nav>;
}

export function RouteSecondaryLinks({ related, attention, locale, onOpen }: {
  related: boolean;
  attention: string;
  locale: "zh" | "en";
  onOpen: (page: ResearchRouteSubview) => void;
}) {
  const links = related ? ["related", "manage"] as const : ["manage"] as const;
  return <nav className="pi-route-secondary-links" aria-label={locale === "zh" ? "路线工具" : "Route tools"}>
    {links.map(page => <button type="button" key={page} id={`route-tool-${page}`} onClick={() => onOpen(page)}>
      <InterfaceIcon name={pages[page].icon} />
      <span>{pages[page][locale]}</span>
      {page === "manage" && attention && <small>{attention}</small>}
      <span className="pi-route-link-chevron" aria-hidden="true" />
    </button>)}
  </nav>;
}

export function RouteSecondaryPage({ page, route, assessment, locale, onBack, children }: {
  page: ResearchRouteSubview;
  route: string;
  assessment: boolean;
  locale: "zh" | "en";
  onBack: () => void;
  children: ReactNode;
}) {
  return <section className="pi-route-secondary-page" aria-labelledby="route-subpage-title">
    <button className="pi-route-return" type="button" onClick={onBack}>
      <span aria-hidden="true">←</span> {assessment ? (locale === "zh" ? "返回阅读指南" : "Back to reading guide") :
        (locale === "zh" ? "返回材料" : "Back to materials")}
    </button>
    <header className="pi-route-subpage-head">
      <p><MathText inline>{route}</MathText></p>
      <h1 id="route-subpage-title">{pages[page][locale]}</h1>
    </header>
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
      {saved.savedAt && <time dateTime={saved.savedAt}>{new Date(saved.savedAt).toLocaleDateString(locale)}</time>}
    </header>
    {saved.stale && <p role="status" className="pi-route-inline-notice">{zh ? "比较问题或来源有变化，请按现有依据复核。" : "The question or sources changed. Review the current evidence."}</p>}
    {saved.question && <p className="pi-route-saved-question"><MathText inline>{saved.question}</MathText></p>}
    <p><MathText>{saved.decision}</MathText></p>
    <button type="button" className="pi-route-text-action" onClick={onOpen}>{zh ? "查看比较与依据" : "View comparison and evidence"}</button>
  </article>;
}

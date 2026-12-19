import { WorkspaceDocumentLink } from "../../components/workspace-document-link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { getDatabase } from "../../../db/repository";
import { getShareSnapshot, type SharePaper } from "../../../db/share-snapshots";
import { readSharePaperFigures, shareFigureLookupUrl, type ShareFigure } from "../../../lib/share-paper-figures";
import { MathText } from "../../components/typeset-text";
import { plainMathText } from "../../../lib/math-text";
import ShareActions from "./share-actions";
import SharedFigure from "./share-figure";
import "../../workspace-theme.css";
import "./share-page.css";

export const dynamic = "force-dynamic";

type SharePageProps = { params: Promise<{ token: string }> };
type Locale = "zh" | "en";

const readSharePage = cache(async (token: string) => {
  const snapshot = await getShareSnapshot(token);
  if (!snapshot) return null;
  return { snapshot, figures: await readSharePaperFigures(getDatabase(), snapshot) };
});

function originalLink(paper: SharePaper) {
  if (/^https?:\/\//i.test(paper.url)) return paper.url;
  return paper.doi ? `https://doi.org/${paper.doi}` : undefined;
}

function dateLabel(value: string | null, locale: Locale) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? "" : new Intl.DateTimeFormat(locale === "zh" ? "zh-CN" : "en", {
    year: "numeric", month: "short", day: "numeric", timeZone: locale === "zh" ? "Asia/Shanghai" : "UTC",
  }).format(date);
}

function paperCopy(paper: SharePaper, locale: Locale) {
  return locale === "zh"
    ? { summary: paper.summaryZh, rationale: paper.whyReadZh, focus: paper.focusZh, limit: paper.limitZh }
    : { summary: paper.summaryEn, rationale: paper.whyReadEn, focus: paper.focusEn, limit: paper.limitEn };
}

export async function generateMetadata({ params }: SharePageProps): Promise<Metadata> {
  const { token } = await params;
  const page = await readSharePage(token);
  const robots = { index: false, follow: false };
  if (!page) return { title: "Snapshot not found · Pi Research", robots };
  const { snapshot: { payload, locale, title }, figures } = page;
  const zh = locale === "zh", first = payload.papers[0];
  const { summary, rationale } = paperCopy(first, locale);
  const text = payload.kind === "daily"
    ? (zh ? `${payload.spaceName} · ${payload.papers.length} 篇论文 · 主推《${first.title}》` : `${payload.papers.length} papers from ${payload.spaceName} · Lead paper: ${first.title}`)
    : summary || rationale || [first.authors, first.venue].filter(Boolean).join(" · ") || first.title;
  const normalized = plainMathText(text).replace(/\s+/g, " ").trim();
  const description = normalized.length > 180 ? normalized.slice(0, 177) + "…" : normalized;
  const coverPaper = payload.papers.find(paper => {
    const image = figures.get(paper.id);
    return image && !image.url.startsWith("data:") && !/\.svg(?:[?#]|$)/i.test(image.url);
  });
  const cover = (coverPaper && figures.get(coverPaper.id)?.url) || "/pi-research-social.png";
  const displayTitle = plainMathText(title);
  return {
    title: displayTitle, description, robots,
    openGraph: { title: displayTitle, description, type: "article", images: [{ url: cover, alt: plainMathText(coverPaper?.title) || "Pi Research" }] },
    twitter: { card: cover === "/pi-research-social.png" ? "summary_large_image" : "summary", title: displayTitle, description, images: [cover] },
  };
}

function SharedPaper({ paper, token, locale, lead, single, image }: {
  paper: SharePaper; token: string; locale: Locale; lead: boolean; single: boolean; image?: ShareFigure;
}) {
  const zh = locale === "zh";
  const date = dateLabel(paper.publishedAt, locale);
  const original = originalLink(paper);
  const Heading = lead ? "h2" : "h3";
  const { summary, rationale, focus, limit } = paperCopy(paper, locale);
  return <article className="share-story" data-lead={lead || undefined} id={single ? undefined : `paper-${paper.id}`}>
    <header className="share-story-heading">
      {!single && <Heading><MathText inline>{paper.title}</MathText></Heading>}
      <p className="share-byline">{[paper.authors, paper.venue, date].filter(Boolean).join(" · ")}</p>
    </header>
    <SharedFigure key={paper.id} image={image} lookupUrl={shareFigureLookupUrl(token, paper)} locale={locale} lead={lead} />
    <div className="share-story-copy">
      {summary && summary.trim() !== rationale?.trim() && <p><MathText>{summary}</MathText></p>}
      {rationale && <p><strong>{zh ? "为什么读" : "Why read"}</strong> <MathText inline>{rationale}</MathText></p>}
      {(focus || limit) && <details className="share-reading-note">
        <summary>{zh ? "阅读要点" : "Reading notes"}</summary>
        {focus && <p><strong>{zh ? "先看" : "Start with"}</strong> <MathText inline>{focus}</MathText></p>}
        {limit && <p><strong>{zh ? "适用边界" : "Limits"}</strong> <MathText inline>{limit}</MathText></p>}
      </details>}
      {original && <a className="share-original" href={original} target="_blank" rel="noreferrer">{zh ? "查看论文原文" : "Read the original"}</a>}
    </div>
  </article>;
}

export default async function SharePage({ params }: SharePageProps) {
  const { token } = await params;
  const page = await readSharePage(token);
  if (!page) notFound();
  const { snapshot: { locale, payload, token: shareToken }, figures } = page;
  const zh = locale === "zh", single = payload.kind === "paper";
  const date = dateLabel(payload.editionPublishedAt || payload.createdAt, locale);
  const title = single ? payload.papers[0].title : (zh ? `${payload.spaceName} · 研究快报` : `${payload.spaceName} · Research brief`);

  return <main className="share-page" lang={zh ? "zh-CN" : "en"}>
    <div className="share-shell">
      <header className="share-header">
        <WorkspaceDocumentLink className="share-brand"><img src="/pi-research-mark.png" width="29" height="25" alt="" /> Pi Research</WorkspaceDocumentLink>
        <ShareActions locale={locale} />
      </header>
      <section className="share-intro">
        <p>{zh ? (single ? "论文快照" : "快报快照") : (single ? "Paper snapshot" : "Briefing snapshot")}</p>
        <h1><MathText inline>{title}</MathText></h1>
        <div>{single && <span>{payload.spaceName}</span>}{date && <time dateTime={payload.editionPublishedAt || payload.createdAt}>{date}</time>}
          {!single && <span>{payload.papers.length} {zh ? "篇论文" : payload.papers.length === 1 ? "paper" : "papers"}</span>}</div>
      </section>
      <div className="share-paper-list">
        <SharedPaper paper={payload.papers[0]} token={shareToken} locale={locale} lead single={single} image={figures.get(payload.papers[0].id)} />
        {!single && payload.papers.length > 1 && <section className="share-more" aria-labelledby="share-more-title">
          <h2 id="share-more-title">{zh ? "本期其他论文" : "More in this edition"}</h2>
          {payload.papers.slice(1).map(paper => <SharedPaper key={paper.id} paper={paper} token={shareToken} locale={locale} lead={false} single={false} image={figures.get(paper.id)} />)}
        </section>}
      </div>
      <footer className="share-page-footer">
        <img src="/pi-lab-logo.png" width="88" height="28" alt="P&I Lab" />
        <WorkspaceDocumentLink>{zh ? "打开研究工作区" : "Open research workspace"}</WorkspaceDocumentLink>
      </footer>
    </div>
  </main>;
}

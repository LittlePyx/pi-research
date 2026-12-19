import {resolveArxivHtmlUrl, type ArxivFullTextSections} from "../../lib/arxiv-sections";
import {arxivSectionKeyLabel} from "../../lib/ask-evidence-presentation";
import { readSavedJson, SavedReadError } from "../../lib/saved-read";
import { PaperReviewRefresh, type ReviewRefreshStatus } from "./paper-review-refresh";
import { hasMissingFormula, needsAbstractRecovery, isPossiblyTruncatedAbstract, isAbstractPlaceholder } from "../../lib/abstract-integrity";
import { abstractRecoverySummary } from "../../lib/abstract-recovery-presentation";
import { workspaceFetch as fetch } from "../../lib/workspace-request";
import { useEffect, useState } from "react";
import { MathText } from "./math-text";
import {preprintDoi} from "../../lib/registry-doi";
import type { ReadingCriterion } from "../../lib/scope-citations";
import type { ReadingGap } from "../../lib/reading-gap";
import "./paper-reading.css";

type ReadingSummary = { zh: string; en: string; sourceUrl: string } & (
  { kind: "overview" | "abstract-summary" } |
  { kind: "source-excerpt"; locatorZh: string; locatorEn: string; contextZh: string; contextEn: string;
    quoteLanguage?: "zh"; contextKind?: "interpretation" | "reading-note"; expandAbstract?: true }
);
type ProblemGuidance={impactZh?:string|null;impactEn?:string|null;decisionZh?:string|null;decisionEn?:string|null};
type ReadingResponse = { review?: ReviewRefreshStatus; paper?: { publicationRestricted?: boolean; abstractText?: string; abstractPreprintUrl?: string; analysisSource?: string; readingSummary?: ReadingSummary; criteria?:ReadingCriterion[]; guidance?:ProblemGuidance; gap?:ReadingGap }; recovery?: { status: string; attempted_json?: string; source_url: string; retry_at: number; related?: { abstractText: string; sourceUrl: string; doi: string } | null } | null };
function SelectionGap({gap,locale}:{gap?:ReadingGap;locale:"zh"|"en"}) {
  if(!gap?.[locale]) return null;
  return <p className="pi-reading-gap"><strong>{locale==="zh"?"暂未推荐":"Not selected"}</strong> {gap[locale]}</p>;
}
const showsStoredAbstract = (summary?: ReadingSummary | null) => !summary || (summary.kind === "source-excerpt" && summary.expandAbstract === true);

// Preserve every criterion and its role. Only share an identical ordered
// list of located passages. Keep separate questions and nonadjacent scope
// checks distinct, even if a user has revisited the same evidence.
function citationGroups(criteria:ReadingCriterion[]) {
  const groups:{question?:string; spaces:string[]; citations:ReadingCriterion["citations"]}[]=[];
  for (const {label,forQuestion,citations} of criteria) {
    const same=citations.length && groups.find(group=>
      (forQuestion ? !group.question : !group.spaces.length || group===groups.at(-1)) &&
      group.citations.length===citations.length &&
      citations.every(({quote,context,sourceUrl,recordDoi},i)=>{
        const ref=group.citations[i];
        return (sourceUrl||recordDoi) && sourceUrl===ref.sourceUrl && recordDoi===ref.recordDoi &&
          quote===ref.quote && context===ref.context;
      }));
    if (!same) groups.push({question:forQuestion?label:undefined,spaces:forQuestion?[]:[label],citations});
    else if (forQuestion) same.question=label;
    else same.spaces.push(label);
  }
  return groups;
}

// Keep each source separate. When two phrases point into the
// same sentence, show it once with both locations. Never split math markup.
function citationPassages(citations:ReadingCriterion["citations"]) {
  const rows:{sourceUrl?:string;recordDoi?:string;text:string;quotes:string[]}[]=[];
  for (const {quote,context,sourceUrl,recordDoi} of citations) {
    const text=context||quote;
    let row=rows.find(r=>r.sourceUrl===sourceUrl&&r.recordDoi===recordDoi&&r.text===text);
    if (!row) rows.push(row={sourceUrl,recordDoi,text,quotes:[]});
    if (context && context.includes(quote)) row.quotes.push(quote);
  }
  return rows;
}

function highlightedPassage(text:string,quotes:string[]) {
  if (!quotes.length || /[\\$]/u.test(text)) return <MathText inline>{text}</MathText>;
  const ranges:{start:number;end:number}[]=[];
  for (const quote of [...quotes].sort((a,b)=>text.indexOf(a)-text.indexOf(b))) {
    const start=text.indexOf(quote),end=start+quote.length;
    const last=ranges.at(-1);
    if (last&&start<last.end) last.end=Math.max(last.end,end);
    else ranges.push({start,end});
  }
  return <>{ranges.flatMap(({start,end},i)=>[
    text.slice(ranges[i-1]?.end||0,start),<mark key={start}>{text.slice(start,end)}</mark>
  ])}{text.slice(ranges.at(-1)?.end)}</>;
}

export function PaperEvidenceCitation({spaceId,paperId,locale,originalUrl,figureLink}:{
  spaceId:string; paperId:string; locale:"zh"|"en"; originalUrl?:string; figureLink?:{sourceUrl:string;label?:string};
}) {
  const [summary,setSummary]=useState<ReadingSummary|null|undefined>(undefined);
  const [criteria,setCriteria]=useState<ReadingCriterion[]>([]);
  const [guidance,setGuidance]=useState<ProblemGuidance>();
  const [gap,setGap]=useState<ReadingGap>();
  const [attempt,setAttempt]=useState(0);
  const [failed,setFailed]=useState(false);
  useEffect(()=>{
    const controller=new AbortController();
    const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(12000)]);
    fetch("/api/paper-reading?"+new URLSearchParams({spaceId,paperId}),{signal})
      .then(async response=>{
        if(!response.ok)throw new Error("read_failed");
        const data=await response.json() as ReadingResponse;
        if(!controller.signal.aborted){
          setSummary(data.paper?.readingSummary||null);
          setCriteria(data.paper?.criteria||[]);
          setGuidance(data.paper?.guidance);
          setGap(data.paper?.gap);
        }
      })
      .catch(()=>{if(!controller.signal.aborted){setFailed(true);setSummary(null)}});
    return ()=>controller.abort();
  },[spaceId,paperId,attempt]);
  const zh=locale==="zh";
  const excerpt=summary?.kind==="source-excerpt"?summary:null;
  const guide=summary && !excerpt ? summary : null;
  const journal=(url?:string)=>url?.startsWith("https://pmc.ncbi.nlm.nih.gov/articles/");
  const impact=(zh?guidance?.impactZh:guidance?.impactEn)?.trim();
  const decision=(zh?guidance?.decisionZh:guidance?.decisionEn)?.trim();
  const hasPassages=criteria.some(c=>c.citations.length>0);
  const hasJournal=criteria.some(c=>c.citations.some(ref=>journal(ref.sourceUrl)));
  return <section className="pi-paper-evidence-section" aria-labelledby="pi-paper-citation-title">
    <h2 id="pi-paper-citation-title">{zh?"原文依据":"Source evidence"}</h2>
    <SelectionGap gap={gap} locale={locale}/>
    {excerpt?<blockquote cite={excerpt.sourceUrl} lang={excerpt.quoteLanguage||"en"}><MathText>{zh?excerpt.zh:excerpt.en}</MathText></blockquote>:
      hasPassages?<p>{guide&&(zh?"导读为转述。":"The guide paraphrases the source. ")}{zh?"下方按推荐条件列出原句。":"Source passages are grouped by selection criterion."}</p>:
      guide?<p>{zh?"导读为转述，未摘录原文。可在下方核对出处。":"The guide paraphrases the source. No direct quotation is saved."}</p>:
      <p role={summary===undefined?"status":undefined}>{summary===undefined?(zh?"正在读取已保存的出处…":"Loading saved evidence…"):
        failed?(zh?"暂时无法读取已保存的出处。":"Saved evidence is temporarily unavailable."):(zh?"当前记录暂无可定位的原文节选。":"No located source excerpt is saved for this paper.")}</p>}
    {failed&&<button type="button" onClick={()=>{setFailed(false);setSummary(undefined);setAttempt(n=>n+1)}}>{zh?"重新读取出处":"Retry loading evidence"}</button>}
    {criteria.some(c=>c.forQuestion)&&(impact||decision)&&<dl>
      {impact&&<div><dt>{zh?"与研究问题的关系":"Research question"}</dt><dd><MathText inline>{impact}</MathText></dd></div>}
      {decision&&<div><dt>{zh?"读后核对":"Check after reading"}</dt><dd><MathText inline>{decision}</MathText></dd></div>}
    </dl>}
    {criteria.length>0&&<details className="pi-scope-citations">
      <summary>{zh?"核对推荐条件":"Check selection criteria"}</summary>
      <dl>{citationGroups(criteria).map(({question,spaces,citations},i)=><div key={i} data-question-evidence={question?true:undefined}>
        {question&&<dt>{zh?"研究问题 · ":"Research question · "}<MathText inline>{question}</MathText></dt>}
        {spaces.map((space,k)=><dt key={k} data-space-evidence="true">{question&&(zh?"研究方向 · ":"Research scope · ")}<MathText inline>{space}</MathText></dt>)}
        {citationPassages(citations).map(({quotes,sourceUrl,recordDoi,text},j)=><dd key={j}>
          {sourceUrl?<a href={sourceUrl} target="_blank" rel="noreferrer">{journal(sourceUrl)?
            (zh?"期刊正文 · PMC":"Journal · PMC"):sourceUrl.startsWith("https://arxiv.org/abs/")?
              (zh?"预印本摘要":"Preprint abstract"):(zh?"预印本正文":"Preprint")} ↗</a>:
            recordDoi?<a href={"https://doi.org/"+recordDoi} target="_blank" rel="noreferrer">{preprintDoi(recordDoi)?
              (zh?"预印本记录 · DOI":"Preprint record · DOI"):(zh?"摘要 · DOI":"Abstract · DOI")} ↗</a>:
            <span>{zh?"摘要":"Abstract"}</span>}
          <q className={/^\\\[[\s\S]+\\\]$/u.test(text)?"pi-cited-equation":undefined}>{highlightedPassage(text,quotes)}</q>
        </dd>)}
      </div>)}</dl>
      {hasJournal&&<p>{zh?"本文作者的期刊正文节选，取自 PMC 存档第 1 版，已去除排版和引文编号。":
        "Excerpts by the paper’s authors from PMC archive v1. Formatting and reference numbers removed."}{" "}
        <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0 ↗</a></p>}
    </details>}
    <div className="pi-paper-evidence-links">
      {excerpt?<a href={excerpt.sourceUrl} target="_blank" rel="noreferrer">{zh?excerpt.locatorZh:excerpt.locatorEn} ↗</a>:
        guide?<a href={guide.sourceUrl} target="_blank" rel="noreferrer">{zh?"核对导读出处":"Check the guide’s source"} ↗</a>:originalUrl&&<a href={originalUrl} target="_blank" rel="noreferrer">{zh?"打开论文原文":"Open paper"} ↗</a>}
      {guide&&originalUrl&&originalUrl!==guide.sourceUrl&&<a href={originalUrl} target="_blank" rel="noreferrer">{zh?"打开论文原文":"Open paper"} ↗</a>}
      {figureLink&&<a href={figureLink.sourceUrl} target="_blank" rel="noreferrer">
        {figureLink.label?(zh?"查看原文图 ":"View original figure ")+figureLink.label:(zh?"查看原文图":"View original figure")} ↗
      </a>}
    </div>
  </section>;
}

function LiveSections({spaceId,paperId,zh}:{spaceId:string;paperId:string;zh:boolean}) {
  const [state,setState]=useState<"idle"|"loading"|"unavailable"|ArxivFullTextSections>("idle");
  const load=async()=>{
    setState("loading");
    try {
      const response=await fetch("/api/paper-sections?"+new URLSearchParams({spaceId,paperId}),{signal:AbortSignal.timeout(12000)});
      if(!response.ok)throw Error("Unavailable");
      const data=await response.json() as {sections?:ArxivFullTextSections};
      setState(data.sections?.sections.length?data.sections:"unavailable");
    } catch {setState("unavailable")}
  };
  return <section className="pi-live-sections">{typeof state==="string"?<>
    <button type="button" disabled={state==="loading"} onClick={()=>void load()}>{state==="loading"?(zh?"正在读取…":"Loading…"):(zh?"读取 arXiv 正文节选":"Read arXiv excerpts")}</button>
    {state==="unavailable"&&<p role="status">{zh?"暂时无法读取正文节选，可稍后重试。":"Excerpts unavailable. Try again later."}</p>}
  </>:<>
    <a href={state.htmlUrl} target="_blank" rel="noreferrer">{zh?"arXiv 正文节选":"Live arXiv excerpts"}</a>
    {state.sections.map(section=><details key={section.key}><summary>{arxivSectionKeyLabel(section.key,zh?"zh":"en")} · {section.heading}</summary><p>{section.excerpt}</p></details>)}
  </>}</section>;
}

export function PaperReadingContent({ spaceId, paperId, demo, paperUrl, doi, savedAbstract, locale, stage, reason, onReviewStage, onReviewUpdated, figureTarget, showReview=true }: {
  spaceId: string; paperId: string; demo?:boolean;paperUrl?:string;doi?:string|null;savedAbstract?: string; locale: "zh" | "en"; stage?: string|null; reason: string; onReviewStage?: (paperId: string, stage: "queued") => void; onReviewUpdated?: () => Promise<void>; showReview?:boolean; figureTarget?:string;
}) {
  const [readingPending,setReadingPending] = useState(true);
  const [abstract, setAbstract] = useState<string | null>(savedAbstract || null);
  const [gap,setGap]=useState<ReadingGap>();
  const [summary, setSummary] = useState<ReadingSummary | null>(null);
  const [reviewCurrent, setReviewCurrent] = useState(false);
  const wantReview = Boolean(onReviewUpdated);
  const [reviewStatus, setReviewStatus] = useState<ReviewRefreshStatus>();
  const [publicationRestricted, setPublicationRestricted] = useState(false);
  const [analysisSource, setAnalysisSource] = useState<string>();
  const [limitedEvidence, setLimitedEvidence] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [abstractPreprintUrl,setAbstractPreprintUrl]=useState<string>();
  const [recovery, setRecovery] = useState<{ status: string; attempted_json?: string; source_url: string; retry_at: number; related?: { abstractText: string; sourceUrl: string; doi: string } | null } | null>(null);
  const [searching, setSearching] = useState(false);
  const [now,setNow]=useState(()=>Date.now());
  const [identity,setIdentity]=useState(`${spaceId}:${paperId}`);
  if(identity!==`${spaceId}:${paperId}`){setIdentity(`${spaceId}:${paperId}`);setAbstract(savedAbstract || null);setReadingPending(true);setGap(undefined);setSummary(null);setRecovery(null);setAbstractPreprintUrl(undefined);setFailed(false);setLimitedEvidence(false);setReviewCurrent(false);setAnalysisSource(undefined);setPublicationRestricted(false);setReviewStatus(undefined);setSearching(false)}
  useEffect(()=>{
    if(!recovery?.retry_at)return;
    const timer=setTimeout(()=>setNow(Date.now()),Math.max(0,Math.min(2147483647,recovery.retry_at-Date.now()+50)));
    return()=>clearTimeout(timer);
  },[recovery?.retry_at]);
  useEffect(() => {
    const controller = new AbortController(); let cancelled = false;
    const timer = setTimeout(() => controller.abort(), 35000);
    void (async () => {
      const url = `/api/paper-reading?spaceId=${encodeURIComponent(spaceId)}&paperId=${encodeURIComponent(paperId)}${wantReview ? "&review=1" : ""}`;
      let data = await readSavedJson(url, value => {
        if (!value || typeof value !== "object" || !("paper" in value) || !value.paper) throw new SavedReadError("invalid");
        return value as ReadingResponse;
      }, controller.signal, true);
      if (cancelled) return;
      setReadingPending(false);setFailed(false);setNow(Date.now());
      setAnalysisSource(data.paper?.analysisSource);setPublicationRestricted(!!data.paper?.publicationRestricted);setReviewStatus(data.review);
      setGap(data.paper?.gap);
      setLimitedEvidence(showsStoredAbstract(data.paper?.readingSummary) && (isPossiblyTruncatedAbstract(data.paper?.abstractText || "") || Boolean(data.recovery?.attempted_json?.includes('"legacy_truncated"'))));
      setSummary(data.paper?.readingSummary || null); setAbstract(data.paper?.abstractText || ""); setRecovery(data.recovery || null);setAbstractPreprintUrl(data.paper?.abstractPreprintUrl);
      if (!data.paper?.publicationRestricted && data.paper?.analysisSource === "deepseek_screened") onReviewStage?.(paperId, "queued");
      if (!data.paper?.publicationRestricted && showsStoredAbstract(data.paper?.readingSummary) && needsAbstractRecovery(data.paper?.abstractText || "") && (data.recovery?.status !== "found" || isPossiblyTruncatedAbstract(data.paper?.abstractText || "") || isAbstractPlaceholder(data.paper?.abstractText || "")) && (!data.recovery?.retry_at || data.recovery.retry_at <= Date.now())) {
        setSearching(true);
        const recovered = await fetch("/api/paper-reading", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ spaceId, paperId, review: wantReview }), signal: controller.signal });
        if (!recovered.ok) throw new Error("recovery_failed");
        data = await recovered.json() as ReadingResponse;
        if (!cancelled) { setAnalysisSource(data.paper?.analysisSource);setPublicationRestricted(!!data.paper?.publicationRestricted);setReviewStatus(data.review);setGap(data.paper?.gap);setSummary(data.paper?.readingSummary || null); setAbstract(data.paper?.abstractText || ""); setRecovery(data.recovery || null);setAbstractPreprintUrl(data.paper?.abstractPreprintUrl);
      if (!data.paper?.publicationRestricted && data.paper?.analysisSource === "deepseek_screened") onReviewStage?.(paperId, "queued"); }
      }
    })().catch(error => {
      if (cancelled) return;
      if (error instanceof SavedReadError && (error.kind==="access" || error.kind==="missing")) {
        setAbstract(null); setSummary(null); setGap(undefined); setRecovery(null);setAbstractPreprintUrl(undefined); setReviewStatus(undefined);
      }
      setFailed(true);
    })
      .finally(() => { clearTimeout(timer); if (!cancelled) setSearching(false); });
    return () => { cancelled = true; clearTimeout(timer); controller.abort(); };
  }, [spaceId, paperId, attempt, onReviewStage, wantReview]);
  const zh = locale === "zh";
  const placeholder=Boolean(abstract&&isAbstractPlaceholder(abstract)),coolingDown=Boolean(recovery?.retry_at&&recovery.retry_at>now);
  const diagnostics=abstractRecoverySummary(recovery?.attempted_json||'',locale);
  const awaitingAbstract = stage === "awaiting_evidence" || (stage === "reviewed" && reason.includes("Abstract evidence unavailable after bounded enrichment"));
  const sourceExcerpt=summary?.kind==="source-excerpt"?summary:null;
  const showAbstract=showsStoredAbstract(summary);
  const abstractSource=abstractPreprintUrl || recovery?.source_url;
  const abstractLink=abstractSource && abstractSource!==sourceExcerpt?.sourceUrl && /^https?:\/\//.test(abstractSource) && <a href={abstractSource} target="_blank" rel="noreferrer">{zh ? "摘要出处" : "Abstract source"}{abstractSource.startsWith("https://arxiv.org/abs/") && (zh ? " · arXiv 预印本" : " · arXiv preprint")} ↗</a>;
  const truncated = isPossiblyTruncatedAbstract(abstract || "");
  // The status endpoint uses the saved evidence revision. Wait for the
  // current paper and any recovery before mounting the status component.
  const checkReview = !publicationRestricted && showAbstract && !searching && !failed && analysisSource==="deepseek" &&
    !!abstract && abstract.length>=120 && !placeholder && !truncated;
  return <>
    {stage!=="recommended"&&!reviewCurrent&&<SelectionGap gap={gap} locale={locale}/>}
    <section className="pi-paper-abstract" data-waiting={figureTarget&&readingPending&&!failed?"true":undefined}>
      {figureTarget&&<button type="button" className="pi-source-figures-link" aria-controls={figureTarget}
        onClick={()=>{
          const target=document.getElementById(figureTarget);
          target?.setAttribute("data-jumped","true");
          target?.focus({preventScroll:true});
          target?.scrollIntoView({block:"start",behavior:"instant"});
        }}>{zh?"图表":"Figures"} <span aria-hidden="true">↓</span></button>}
      <h2>{sourceExcerpt ? (zh ? "原文节选" : "Source excerpt") : summary ? (summary.kind === "overview" ? (zh ? "文献简介" : "Paper overview") : (zh ? "摘要概述" : "Abstract summary")) : !placeholder && abstract && needsAbstractRecovery(abstract) && (recovery?.status !== "found" || truncated) ? (zh ? "已保存的简介 · 待核对" : "Saved description · needs checking") : (zh ? "论文摘要" : "Abstract")}</h2>
      {!summary&&abstractLink}
      {sourceExcerpt ? <div className="pi-source-excerpt">
        <a className="pi-source-excerpt-location" href={sourceExcerpt.sourceUrl} target="_blank" rel="noreferrer">{zh ? sourceExcerpt.locatorZh : sourceExcerpt.locatorEn} ↗</a>
        <blockquote cite={sourceExcerpt.sourceUrl}><p lang={sourceExcerpt.quoteLanguage||"en"}><MathText>{zh ? sourceExcerpt.zh : sourceExcerpt.en}</MathText></p></blockquote>
        <p className="pi-source-excerpt-context"><strong>{zh
          ? (sourceExcerpt.contextKind==="reading-note" ? "阅读提示" : "中文解读")
          : (sourceExcerpt.contextKind==="reading-note" ? "Reading note" : "Interpretation")}</strong>{" "}<MathText inline>{zh ? sourceExcerpt.contextZh : sourceExcerpt.contextEn}</MathText></p>
      </div> : summary ? <><p><MathText>{zh ? summary.zh : summary.en}</MathText></p><a href={summary.sourceUrl} target="_blank" rel="noreferrer">{zh ? "查看来源" : "View source"} ↗</a></> : abstract && !placeholder ? <p><MathText>{abstract}</MathText></p> : <p className="pi-paper-muted" role="status">{searching || recovery?.status === "searching" ? (zh ? "正在查找可核验摘要…" : "Looking for a verifiable abstract…") : failed ? (zh ? "摘要读取失败，已保留现有内容，可重试。" : "Reading failed. Saved content is retained; you can retry.") : recovery?.status === "source_error" ? (zh ? "尚未获取原始摘要；部分来源暂不可访问。" : "No source abstract was obtained; some sources are unavailable.") : recovery?.status === "not_found" ? (zh ? "已核对可访问来源，暂未找到匹配摘要。" : "No matching abstract was found in the accessible sources.") : abstract === null ? (zh ? "正在读取已保存摘要…" : "Loading the saved abstract…") : (zh ? "尚未获取可核验的原始摘要，可通过上方原文入口查看。" : "No verifiable source abstract is saved. Use the source link above to read the paper.")}</p>}
      {sourceExcerpt?.expandAbstract&&abstract&&!placeholder&&<details className="pi-paper-saved-description">
        <summary>{zh?"展开已保存的摘要":"Expand saved abstract"}</summary>{abstractLink}<p><MathText>{abstract}</MathText></p>
      </details>}
      {summary&&!showAbstract&&abstractLink}
      {placeholder&&<details className="pi-paper-saved-description"><summary>{zh?'查看已保存的文献简介':'View saved paper description'}</summary><p className="pi-paper-muted">{zh?'这段内容是旧简介，未核验为原始摘要。':'This is a legacy description, not a verified source abstract.'}</p><p><MathText>{abstract!}</MathText></p></details>}
      {(truncated || (limitedEvidence && !reviewCurrent && recovery?.status === "found" && abstract && !placeholder)) && <p className="pi-paper-muted" role="status">{hasMissingFormula(abstract || "")
        ? (zh ? "⟦…⟧ 处的公式不完整。这段摘要暂不用于评审，请到原文核对。" : "A formula is missing at ⟦…⟧. Check the original paper. This abstract is excluded from review.")
        : truncated ? (zh ? "这段摘要可能被截断，暂不用于评审。请查看原文核对结论与适用条件。" : "This abstract appears incomplete and is excluded from review. Check the paper for the claims and their scope.")
        : (zh ? "已重新取得摘要。此前的评审可能依据残缺的摘要，请核对结论与适用条件。" : "The abstract was retrieved again. Prior reviews may rely on an incomplete version. Check the claims and their scope.")}</p>}
      {abstract && !placeholder && searching && <p className="pi-paper-muted" role="status">{zh ? "正在查找更完整的摘要与出处…" : "Checking for a fuller abstract and its source…"}</p>}
      {abstract && !placeholder && !searching && !recovery?.related && (failed || recovery?.status === "source_error" || recovery?.status === "not_found") && <p className="pi-paper-muted" role="status">{failed || recovery?.status === "source_error" ? (zh ? "更完整摘要的来源暂时无法访问，已保留当前简介。" : "Sources for a fuller abstract are unavailable. The saved description is retained.") : (zh ? "暂未找到更完整的匹配摘要，已保留当前简介。" : "No fuller matching abstract was found. The saved description is retained.")}</p>}
      {showAbstract&&diagnostics&&(!abstract||placeholder||recovery?.status!=='found')&&<p className="pi-paper-source-status">{diagnostics}</p>}
      {recovery?.related && <section className="pi-related-abstract"><h3>{zh ? "找到另一 DOI 版本的摘要" : "Abstract found under another DOI"}</h3><p className="pi-paper-muted">{zh ? "题名及全部作者一致，但 DOI 不同。以下摘要单独提供核对，尚未用于这条记录的评审。" : "The title and all authors match, but the DOI differs. This abstract is provided separately and has not been used to review this record."}</p><p><MathText>{recovery.related.abstractText}</MathText></p><a href={recovery.related.sourceUrl} target="_blank" rel="noreferrer">{zh ? "核对摘要出处" : "Check abstract source"} · {recovery.related.doi} ↗</a></section>}
      {showAbstract&&(failed||(!publicationRestricted&&!searching&&abstract!==null&&needsAbstractRecovery(abstract)&&(recovery?.status!=='found'||truncated||placeholder)))&&<div className="pi-paper-abstract-actions"><button type="button" disabled={searching||(coolingDown&&!failed)} onClick={()=>{setFailed(false);setSearching(true);setAttempt(value=>value+1)}}>{searching?(zh?'正在读取…':'Reading…'):coolingDown&&!failed?(zh?'等待来源恢复':'Waiting for sources'):(zh?'重试读取':'Retry')}</button>{coolingDown&&<span>{zh?'可重试时间：':'Retry after: '}{new Date(recovery!.retry_at).toLocaleString(zh?'zh-CN':'en-US')}</span>}</div>}
    </section>
    {!demo && !publicationRestricted && resolveArxivHtmlUrl({url:paperUrl,doi}) && <LiveSections key={spaceId+":"+paperId} spaceId={spaceId} paperId={paperId} zh={zh}/>}
    {checkReview && onReviewUpdated && <PaperReviewRefresh key={`${spaceId}:${paperId}:${attempt}`} spaceId={spaceId} paperId={paperId} locale={locale} onUpdated={onReviewUpdated} onReady={setReviewCurrent} initialStatus={reviewStatus} />}
    {showReview && !publicationRestricted && showAbstract && stage !== "recommended" && <section className="pi-paper-review"><h2>{zh ? "评审情况" : "Review status"}</h2>
      <p>{awaitingAbstract ? (abstract && !placeholder && !truncated && abstract.trim().length >= 120 ? (zh ? "摘要已补到，等待重新评审" : "Abstract recovered; awaiting review") : (zh ? "材料不足，暂无法完成评审" : "Materials incomplete; review cannot finish yet")) : stage === "reviewed" ? (zh ? "未通过本空间的推荐评审" : "Not selected for this workspace") : stage === "reviewing" ? (zh ? "正在核对评审结果" : "Review results are being checked") : stage === "queued" ? (zh ? "等待质量评审" : "Awaiting quality review") : (zh ? "尚未形成推荐评审结果" : "No recommendation review result yet")}</p>
      {reason ? <div><small>{zh ? "已保存的评审记录" : "SAVED REVIEW RECORD"}</small><p><MathText>{reason}</MathText></p></div> : <p className="pi-paper-muted">{zh ? "当前记录未提供具体评审原因。" : "No specific review reason is available in this record."}</p>}
    </section>}
  </>;
}

// Both tabs are part of this module. Reuse one lazy component so changing
// tabs cannot suspend a second time for code already in memory. Each child
// still reads its own authorized record and cancels it on unmount.
type PanelProps =
  | ({panel:"reading"} & Parameters<typeof PaperReadingContent>[0])
  | ({panel:"source"} & Parameters<typeof PaperEvidenceCitation>[0]);

export default function PaperReadingPanel(props:PanelProps) {
  return props.panel==="reading" ? <PaperReadingContent {...props}/> : <PaperEvidenceCitation {...props}/>;
}

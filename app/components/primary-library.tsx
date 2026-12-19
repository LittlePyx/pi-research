"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { archiveQualityStagePresentation, isRecommendationQualityStage } from "../../lib/discovery-archive-semantics.mjs";
import { LibraryAdd } from "./library-add";
import { LibraryExport } from "./library-export";
import { InterfaceIcon } from "./interface-icon";
import { MathText } from "./math-text";
import { publicationDateLabel } from "../../lib/workspace-time";
import type {RouteSelection} from './use-route-selection';
import {comparisonEligibilityText,type ComparisonEligibility} from '../../lib/comparison-eligibility';
import {usePaperArtwork} from "./use-paper-artwork";
import type {PaperThumbnail} from "../../lib/paper-thumbnail";
import {useLibraryReturn} from './use-library-return';
import {useLibraryThumbnails} from './use-library-thumbnails';

type Locale = "zh" | "en";
type LibraryFilter = "inbox" | "accepted" | "all" | "dismissed";
type LibrarySort = "priority" | "newest" | "published" | "quality";
type LibraryTag = "all" | "saved" | "notes";
type ReadingStatus = "unread" | "queued" | "reading" | "read" | "mastered" | "cited";

type LibraryPaper = {
  id: string;
  canonicalId?: string;
  doi?: string | null;
  url?: string;
  thumbnail?: PaperThumbnail;
  comparisonEligibility?: ComparisonEligibility;
  routeMembership?: {status:'included'|'excluded';category:string};
  title: string;
  authors: string;
  venue: string;
  publishedAt: string | null;
  userState: "unseen" | "seen" | "snoozed" | "accepted" | "dismissed";
  analysisSource?: string;
  publicationWarning?: {zh:string; en:string};
  qualityStage?: "awaiting_evidence" | "queued" | "discovered" | "reviewed" | "reviewing" | "recommended" | null;
  recommendationTier: "must_read" | "browse" | "reserve";
  verificationPhase?: "not_required" | "awaiting_audit" | "awaiting_correction" | "awaiting_recheck" | "verified" | "revised" | "withheld";
  readingStatus: ReadingStatus;
  saved: boolean;
  feedback?: string | null;
  snoozedUntil?: string | null;
  readingNote: string;
  whyReadZh: string;
  whyReadEn: string;
  discoverySources?: Array<{ key: string; labelZh: string; labelEn: string }>;
};

type LibraryPageState = {
  data: { total: number; offset: number; nextOffset: number | null } | null;
  busy: boolean;
  error: boolean;
  offset: number;
  retry: () => void;
  setOffset: (offset: number) => void;
};

type PrimaryLibraryProps<Paper extends LibraryPaper> = {
  userId: string;
  visible: boolean;
  comparisonSelection?: RouteSelection;
  comparisonControls?: ReactNode;
  comparisonTrackId?: string;
  collection?: { pending:string; error:string; onSave:(paper:Paper,status:'included'|'excluded',category:string)=>void; onBack?:()=>void };
  demo: boolean;
  locale: Locale;
  spaceId: string;
  spaceName: string;
  monitorReadNotice: ReactNode;
  labels: {
    inbox: string; accepted: string; ignored: string; unseen: string; snoozed: string; seenPending: string;
    historySearch: string; sortPriority: string; sortNewest: string; sortQuality: string;
    viewAnalysis: string; citations: string; relevant: string; readLater: string; notRelevant: string;
    returnPending: string; sharePaper: string; whySuitable: string;
  };
  filter: LibraryFilter;
  allFilterActive: boolean;
  sort: LibrarySort;
  tag: LibraryTag;
  search: string;
  counts?: { inbox?: number; accepted?: number; dismissed?: number; total: number } | null;
  papers: Paper[];
  total?: number;
  page: LibraryPageState;
  readingSaving: boolean;
  remainingDemoCount: number;
  onFilter: (filter: LibraryFilter) => void;
  onSearch: (query: string, history: "push" | "replace") => void;
  onSort: (sort: LibrarySort) => void;
  onTag: (tag: LibraryTag) => void;
  onClearAll: () => void;
  onOpen: (paper: Paper) => void;
  canAdd:boolean;
  adding:boolean;
  onAdding:(open:boolean)=>void;
  onLibraryAdded:()=>void;
  onExploreGraph: (paper: Paper, mode?: 'similarity') => void;
  onReadingStatus: (paper: Paper, status: ReadingStatus) => void;
  onRelevant: (paper: Paper) => void;
  onLater: (paper: Paper) => void;
  onNotRelevant: (paper: Paper) => void;
  onReturnInbox: (paper: Paper) => void;
  onCancelSnooze: (paper: Paper) => void;
  onShare?: (paper: Paper) => void;
  onLoadMore: () => void;
};

function recommendationTierLabel(tier: LibraryPaper["recommendationTier"], locale: Locale) {
  if (tier === "must_read") return locale === "zh" ? "今日必读" : "Must read";
  if (tier === "browse") return locale === "zh" ? "重点浏览" : "Browse";
  return locale === "zh" ? "储备线索" : "Reserve";
}

function recommendationAuditPhaseLabel(paper: LibraryPaper, locale: Locale) {
  if (paper.verificationPhase === "awaiting_correction") return locale === "zh" ? "正在核对并修正" : "Checking and correcting";
  return locale === "zh" ? "正在核对" : "Checking evidence";
}

function readingStatusLabel(status: ReadingStatus, locale: Locale) {
  const labels: Record<ReadingStatus, { zh: string; en: string }> = {
    unread: { zh: "未加入阅读", en: "Not queued" }, queued: { zh: "待读", en: "Queued" },
    reading: { zh: "阅读中", en: "Reading" }, read: { zh: "已读", en: "Read" },
    mastered: { zh: "已掌握", en: "Mastered" }, cited: { zh: "已引用", en: "Cited" },
  };
  return labels[status][locale];
}

function LibraryDiscoverySources({ paper, locale }: { paper: LibraryPaper; locale: Locale }) {
  const sources = paper.discoverySources || [];
  if (!sources.length) return null;
  const labels = sources.map((source) => locale === "zh" ? source.labelZh : source.labelEn);
  return <p className="pi-library-source-line"><strong>{locale === "zh" ? "来源" : "Sources"}</strong> {labels.join(" · ")}</p>;
}

function LibraryThumbnail({thumbnail,locale,onOpen,onUnavailable}:{thumbnail:PaperThumbnail;locale:Locale;onOpen:()=>void;onUnavailable:()=>void}) {
  const [failed,setFailed]=useState(false);
  if(failed)return null;
  const label=thumbnail.label==="GA"?(locale==="zh"?"查看图文摘要":"View graphical abstract"):thumbnail.label?(locale==="zh"?`查看原文图 ${thumbnail.label}`:`Read original figure ${thumbnail.label}`)
    :(locale==="zh"?"查看论文配图":"Read the paper figure");
  return <button type="button" className="pi-library-thumbnail" aria-label={label} title={[label,thumbnail.credit].filter(Boolean).join(" · ")} onClick={onOpen}>
    <img src={thumbnail.url} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={()=>{setFailed(true);onUnavailable()}}/>
  </button>;
}

export function PrimaryLibrary<Paper extends LibraryPaper>(props: PrimaryLibraryProps<Paper>) {
  const { locale, labels, page } = props;
  const searchInput=useRef<HTMLInputElement>(null);
  const opener=useRef<HTMLButtonElement>(null),additionId=useId();
  const canAdd=props.canAdd&&!props.demo&&!!props.spaceId, addingHere=canAdd&&props.adding;
  const trulyEmpty=canAdd&&!props.collection&&!props.search.trim()&&props.allFilterActive&&props.tag==="all";
  const openAdd=()=>{
    props.onAdding(true);
    if(addingHere)document.getElementById(additionId)?.querySelector("input")?.focus();
  };
  const zh=locale==="zh",total=props.total,offset=props.demo?page.offset:page.data?.offset??page.offset;
  const start=offset+1,end=Math.min(offset+props.papers.length,total??0);
  const resultCount=total===undefined
    ? page.error?(zh?"全库查询暂未成功":"Library search unavailable"):(zh?"正在查询全库…":"Searching the library…")
    : total===0?(zh?"0 篇论文":"0 papers")
    : !props.papers.length?(zh?`本页无论文 · 共 ${total} 篇`:`No papers on this page · ${total} total`)
    : total===1?(zh?"1 篇论文":"1 paper")
    : zh?`第 ${start}–${end} 篇 / 共 ${total} 篇`:`${start}–${end} of ${total} papers`;
  // An in-place refresh must not disable a valid page button between
  // pointerdown and click. Lock only while changing the displayed range.
  const changingPage=page.busy && offset!==page.offset;
  const changePage=(target:number)=>{
    if (page.error && target===page.offset) page.retry();
    else page.setOffset(target);
  };
  const comparing=Boolean(props.comparisonTrackId&&props.comparisonSelection);
  const [comparisonPanel,setComparisonPanel]=useState<{spaceId:string;open:boolean}|null>(null);
  const comparisonPanelId=useId();
  const comparisonOpen=comparisonPanel?.spaceId===props.spaceId?comparisonPanel.open:comparing;
  const [openManagement, setOpenManagement] = useState('');
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const deadlines = props.papers.map(p => Date.parse(p.snoozedUntil || "")).filter(time => time > now);
    if (!deadlines.length) return;
    const timer = setTimeout(() => setNow(Date.now()), Math.min(2_147_483_647, Math.max(1, Math.min(...deadlines) - Date.now())));
    return () => clearTimeout(timer);
  }, [props.papers, now]);
  // The library endpoint resolves editorial covers for saved papers.
  // Only the demo builds its page entirely from local records.
  const artwork=usePaperArtwork(props.demo && props.visible);
  const figureRows=JSON.stringify(props.papers.map(paper=>[paper.id,Boolean(paper.thumbnail)]));
  const {list,thumbnails,recover}=useLibraryThumbnails(props.spaceId,props.visible&&!props.demo,figureRows);
  const rememberReading=useLibraryReturn(props.userId,props.spaceId,props.visible,!page.busy&&!page.error&&Boolean(page.data&&page.data.offset===page.offset),JSON.stringify([props.search,props.filter,props.sort,props.tag,page.offset,props.papers.map(p=>p.id)]));
  return <main hidden={!props.visible} className="v2-page v2-library-page pi-library-workspace">
    <section className="v2-page-head pi-library-heading"><div><p className="v2-kicker">{props.spaceName}</p><h1>{locale === "zh" ? "论文库" : "Library"}</h1></div>
      <div className="pi-library-actions">
        {canAdd&&<button type="button" className="pi-library-add-trigger" ref={opener} aria-label={zh?"添加论文":"Add paper"}
          aria-expanded={addingHere} aria-controls={addingHere?additionId:undefined} onClick={openAdd}>
          <span aria-hidden="true">＋ </span>{zh?"添加":"Add"}<span className="pi-library-add-suffix">{zh?"论文":" paper"}</span></button>}
        <LibraryExport key={props.spaceId} spaceId={props.spaceId} locale={locale} figureAudit={!props.demo}/>
      </div>
    </section>
    {props.visible&&addingHere&&<LibraryAdd<Paper> key={props.spaceId} id={additionId} spaceId={props.spaceId} locale={locale}
      query={props.search} onOpen={props.onOpen} onSaved={props.onLibraryAdded}
      onClose={()=>{props.onAdding(false);opener.current?.focus({preventScroll:true});}}/>}
    {props.collection&&<section className="pi-content-loading" aria-label={locale==='zh'?'补充路线材料':'Add route materials'}>
      <strong>{locale==='zh'?'从论文库补充路线材料':'Add material from the library'}</strong>
      {props.collection.onBack&&<button type="button" onClick={props.collection.onBack}>{locale==='zh'?'返回路线材料':'Back to route materials'}</button>}
      {props.collection.error&&<p role="alert">{props.collection.error}</p>}
    </section>}
    <div className="pi-library-command">
      <div className="v2-library-tabs" role="group" aria-label={zh?"论文状态":"Paper status"}>
        {([
          {id:"all",text:zh?"全部发现":"All discoveries",count:props.counts?.total,active:props.allFilterActive},
          {id:"inbox",text:labels.inbox,count:props.counts?.inbox,active:props.filter==="inbox"},
          {id:"accepted",text:labels.accepted,count:props.counts?.accepted,active:props.filter==="accepted"},
          {id:"dismissed",text:labels.ignored,count:props.counts?.dismissed,active:props.filter==="dismissed"},
        ] as const).map(item=><button key={item.id} className={item.active?"active":""} aria-pressed={item.active} type="button"
          onClick={()=>props.onFilter(item.id)}>{item.text}<span>{item.count??"—"}</span></button>)}
      </div>
      <div className="v2-library-toolbar">
        <div className="pi-library-search">
          <label><InterfaceIcon name="search"/><input ref={searchInput} enterKeyHint="search" maxLength={240} value={props.search}
            onChange={event=>props.onSearch(event.target.value,"replace")} placeholder={zh?"题名、作者、DOI、链接或笔记":"Title, author, DOI or notes"}
            aria-label={labels.historySearch}/></label>
          {props.search&&<button className="pi-clear-search" type="button" onClick={()=>{props.onSearch("","push");searchInput.current?.focus({preventScroll:true});}}>{zh?"清除搜索":"Clear search"}</button>}
        </div>
        <div className="pi-library-filters">
          <select value={props.sort} onChange={event=>props.onSort(event.target.value as LibrarySort)} aria-label={zh?"历史记录排序":"Sort history"}><option value="priority">{labels.sortPriority}</option><option value="published">{zh?"最新发表":"Recently published"}</option><option value="newest">{labels.sortNewest}</option><option value="quality">{labels.sortQuality}</option></select>
          <select value={props.tag} onChange={event=>props.onTag(event.target.value as LibraryTag)} aria-label={zh?"资料筛选":"Filter records"}><option value="all">{zh?"所有资料":"All records"}</option><option value="saved">{zh?"仅收藏":"Saved"}</option><option value="notes">{zh?"有笔记":"With notes"}</option></select>
        </div>
      </div>
    </div>
    <div className="pi-library-results-bar">
      <p className="pi-library-result-count" role="status">{resultCount}{!props.demo&&total!==undefined&&page.busy&&(zh?" · 正在更新":" · Updating")}</p>
      {props.comparisonControls&&<button type="button" className="pi-library-compare-trigger" aria-expanded={comparisonOpen} aria-controls={comparisonPanelId}
        onClick={()=>setComparisonPanel({spaceId:props.spaceId,open:!comparisonOpen})}>{zh?"比较选材":"Compare papers"}</button>}
    </div>
    {props.comparisonControls&&<div id={comparisonPanelId} hidden={!comparisonOpen}>{comparisonOpen&&props.comparisonControls}</div>}
    {props.monitorReadNotice}
    {!props.demo&&page.error&&<div className="pi-library-query-error" role="alert">{(total!==undefined||props.papers.length>0)&&(zh?"查询暂未更新，当前显示上次的结果。":"Showing results from the last successful query.")}<button type="button" onClick={page.retry}>{zh?"重试查询":"Retry search"}</button></div>}
    <div className="v2-library-list" ref={list}>
      {props.papers.map((paper) => {
        const managementId = `library-management-${props.spaceId}-${paper.id}`;
        const managing = openManagement === managementId;
        const snoozed = paper.userState === "snoozed" || Date.parse(paper.snoozedUntil || "") > now;
        const savedThumbnail = paper.thumbnail || (props.demo ? artwork?.curatedPaperThumbnail(paper) : undefined);
        const foundThumbnail = thumbnails?.get(paper.id);
        const thumbnail = !savedThumbnail || foundThumbnail?.replaces === savedThumbnail.url
          ? foundThumbnail?.thumbnail || savedThumbnail : savedThumbnail;
        const selectedForComparison = props.comparisonSelection?.value.papers.some(selected =>
          selected.canonicalId.toLowerCase() === paper.canonicalId?.toLowerCase()) || false;
        const canCompare = Boolean(comparing && paper.canonicalId &&
          paper.comparisonEligibility === "eligible" && (props.comparisonSelection?.value.papers.length || 0) < 3);
        const compareHint = comparisonEligibilityText(paper.comparisonEligibility, zh);
        const openPaper = () => { rememberReading(paper.id); props.onOpen(paper); };
        return <article className={`v2-library-paper ${paper.userState}`} key={paper.id} data-library-paper={paper.id}
          data-find-thumbnail={!thumbnail&&(paper.url||paper.doi||paper.canonicalId)?'':undefined}>
          <div className="pi-library-paper-content" data-comparison={comparing}>
            {comparing&&<label className="pi-library-compare-toggle" title={compareHint}>
              <input type="checkbox" aria-label={`${locale==="zh"?"选择比较":"Select for comparison"} ${paper.title}`}
                aria-describedby={compareHint?managementId+'-comparison-hint':undefined} checked={selectedForComparison} disabled={!selectedForComparison&&!canCompare}
                onChange={()=>{if(paper.canonicalId)props.comparisonSelection?.toggle({canonicalId:paper.canonicalId,title:paper.title});}}/>
              {compareHint&&<span id={managementId+'-comparison-hint'} className="v2-sr-only">{compareHint}</span>}
            </label>}
            <button className="v2-library-paper-main" type="button" onClick={openPaper}><h2><MathText inline>{paper.title}</MathText></h2><p className="v2-library-paper-meta">{[paper.authors, paper.venue].filter(Boolean).join(" · ")}{(paper.authors || paper.venue) && " · "}<span className="pi-publication-date">{publicationDateLabel(paper.publishedAt, locale)}</span></p><div className="v2-library-paper-flags"><span className={`v2-history-state ${paper.userState}`}>{paper.userState === "unseen" ? labels.unseen : paper.userState === "accepted" ? labels.accepted : paper.userState === "dismissed" ? labels.ignored : paper.userState === "snoozed" ? labels.snoozed : labels.seenPending}</span><span className={`v2-tier-badge ${paper.qualityStage === "recommended" ? paper.recommendationTier || "browse" : paper.qualityStage === "reviewing" ? "reserve" : "browse"}`}>{paper.publicationWarning ? (zh ? "暂停推荐" : "Recommendation paused") : props.demo ? (zh ? "演示文献" : "Sample paper") : paper.analysisSource === "manual_editorial" ? (zh ? "人工选编" : "Editorial selection") : paper.qualityStage === "recommended" ? recommendationTierLabel(paper.recommendationTier || "browse", locale) : paper.qualityStage === "reviewing" ? recommendationAuditPhaseLabel(paper, locale) : archiveQualityStagePresentation(paper.analysisSource==="library"?"library":paper.qualityStage, locale).label}</span><span>{readingStatusLabel(paper.readingStatus || "unread", locale)}</span></div></button>
          </div>
          <div className="pi-library-row-actions">
            <button type="button" className="pi-library-manage-button" aria-expanded={managing} aria-controls={managementId}
              aria-label={zh ? "更多" : "More"} title={zh ? "更多操作、说明与来源" : "More actions, rationale and sources"}
              onClick={() => setOpenManagement(managing ? '' : managementId)}><InterfaceIcon name="more" /></button>
            {thumbnail&&<LibraryThumbnail key={thumbnail.url} thumbnail={thumbnail} locale={locale} onOpen={openPaper}
              onUnavailable={()=>recover(paper.id,thumbnail.url)}/>}
          </div>
          {props.collection&&<div className="pi-library-management" role="group" aria-label={locale==='zh'?'路线收录':'Route collection'}>
            <select aria-label={locale==='zh'?'归类并加入文献集合':'Classify and add to collection'} disabled={Boolean(props.collection.pending)} value={paper.routeMembership?.status==='included'?paper.routeMembership.category:''}
              onChange={event=>{if(event.target.value)props.collection?.onSave(paper,'included',event.target.value);}}>
              <option value="">{locale==='zh'?'加入文献集合…':'Add to collection…'}</option>
              <option value="related">{locale==='zh'?'相关研究':'Related work'}</option><option value="method">{locale==='zh'?'方法':'Method'}</option>
              <option value="background">{locale==='zh'?'背景':'Background'}</option><option value="evidence">{locale==='zh'?'待核对证据':'Evidence to examine'}</option>
            </select>
            {paper.routeMembership?.status==='included'&&<button type="button" disabled={Boolean(props.collection.pending)} onClick={()=>props.collection?.onSave(paper,'excluded',paper.routeMembership!.category)}>{locale==='zh'?'从集合排除':'Exclude from collection'}</button>}
          </div>}
          <div className="pi-library-management" id={managementId} hidden={!managing} role="group" aria-label={locale === "zh" ? "论文管理操作" : "Paper management actions"}>
            <button type="button" onClick={() => {rememberReading(paper.id);props.onExploreGraph(paper);}}>{locale === "zh" ? "在图谱中探索" : "Explore in graph"}</button>
            <button type="button" onClick={() => {rememberReading(paper.id);props.onExploreGraph(paper,'similarity');}}>{locale === "zh" ? "找相似论文" : "Find similar papers"}</button>
            <select disabled={props.readingSaving} value={paper.readingStatus || "unread"} onChange={(event) => props.onReadingStatus(paper, event.target.value as ReadingStatus)} aria-label={locale === "zh" ? "阅读状态" : "Reading status"}>{(["unread", "queued", "reading", "read", "mastered", "cited"] as ReadingStatus[]).map((status) => <option value={status} key={status}>{readingStatusLabel(status, locale)}</option>)}</select>
            {!["accepted", "dismissed"].includes(paper.userState) && <>
              <button type="button" onClick={() => props.onRelevant(paper)}>✓ {labels.relevant}</button>
              {!snoozed&&<button type="button" onClick={() => props.onLater(paper)}>◷ {labels.readLater}</button>}
              <button type="button" onClick={() => props.onNotRelevant(paper)}>× {labels.notRelevant}</button>
            </>}
            {snoozed ? (
              <button type="button" onClick={() => props.onCancelSnooze(paper)}>↶ {zh?"取消推迟":"Cancel snooze"}</button>
            ) : (paper.feedback || paper.saved) && (
              <button type="button" onClick={() => props.onReturnInbox(paper)}>↶ {
                paper.feedback ? (zh?"撤回判断":"Withdraw feedback") : (zh?"取消收藏":"Remove bookmark")
              }</button>
            )}
            {props.onShare&&<button type="button" onClick={() => props.onShare?.(paper)}>{labels.sharePaper}</button>}
            <div className="pi-library-context">
              <p className="v2-library-paper-why">
                <b>{paper.publicationWarning ? (zh ? "暂停推荐" : "Recommendation paused") : props.demo ? (zh ? "演示文献" : "Sample paper") : paper.analysisSource === "manual_editorial" ? (zh ? "人工选编" : "Editorial selection") : isRecommendationQualityStage(paper.qualityStage) ? labels.whySuitable : zh ? "归档说明" : "Archive note"}</b>
                <MathText>{paper.publicationWarning ? paper.publicationWarning[locale] : props.demo || paper.analysisSource === "manual_editorial"
                  ? (zh ? paper.whyReadZh : paper.whyReadEn) || (props.demo ? (zh ? "演示记录未运行自动评审。" : "No automated review runs in the demo.") : (zh ? "来自预置阅读清单。" : "From the curated reading list."))
                  : isRecommendationQualityStage(paper.qualityStage)
                  ? (zh ? paper.whyReadZh : paper.whyReadEn) || (zh ? "正在共享质量队列中核对，尚未形成正式推荐。" : "This candidate is still being checked in the shared quality queue and is not yet a formal recommendation.")
                  : archiveQualityStagePresentation(paper.analysisSource==="library"?"library":paper.qualityStage, locale).note}</MathText>
              </p>
              <LibraryDiscoverySources paper={paper} locale={locale} />
            </div>
          </div>
        </article>;
      })}
      {props.demo && props.remainingDemoCount > 0 && <button className="v2-library-load-more" type="button" onClick={props.onLoadMore}>{locale === "zh" ? `继续显示（剩余 ${props.remainingDemoCount} 篇）` : `Show more (${props.remainingDemoCount} remaining)`}</button>}
      {(props.demo || page.data && !page.busy && !page.error) && props.total === 0 && (trulyEmpty ?
        !addingHere&&<p className="v2-monitor-empty">{zh?"论文库还是空的。可以用 DOI 或 arXiv 编号添加一篇论文，记笔记或导出引文。":"Your library is empty. Add a paper by DOI or arXiv ID to take notes or export a citation."}
          <button type="button" onClick={openAdd}>{zh?"添加第一篇论文":"Add your first paper"} →</button></p>
        : <p className="v2-monitor-empty">{locale === "zh" ? "当前筛选没有匹配论文。可清除搜索并查看全部发现。" : "No papers match these filters. Clear the search and view all discoveries."}<button type="button" onClick={props.onClearAll}>{locale === "zh" ? "查看全部发现" : "View all discoveries"} →</button></p>)}
    </div>
    {!props.demo && page.data && (page.data.offset > 0 || page.data.nextOffset !== null) && <nav className="pi-library-pagination" aria-label={locale === "zh" ? "文献分页" : "Library pagination"}><button type="button" disabled={changingPage || page.data.offset === 0} onClick={() => changePage(Math.max(0, page.data!.offset - 60))}>{locale === "zh" ? "上一页" : "Previous"}</button><span>{locale === "zh" ? `第 ${Math.floor(page.data.offset / 60) + 1} 页 · 每页 60 篇` : `Page ${Math.floor(page.data.offset / 60) + 1} · 60 per page`}</span><button type="button" disabled={changingPage || page.data.nextOffset === null} onClick={() => changePage(page.data!.nextOffset!)}>{locale === "zh" ? "下一页" : "Next"}</button></nav>}
  </main>;
}

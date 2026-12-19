"use client";
import './workspace-access.css';
import './space-management.css';
import "./today-focus.css";
import "./components/share-snapshot-dialog.css";
import "./dialog-workspace.css";
import "./navigation-workspace.css";
import "./components/research-memory-sources.css";
import "./components/graph-research-desk.css";
import "./learning-workspace.css";
import "./paper-workspace.css";
import "./comparison-workspace.css";
import "./memory-workspace.css";
import "./components/problem-reading.css";
import "./components/learning-planning.css";
import "./route-reading.css";
import "./product-design.css";
import { WorkspaceWelcome } from "./components/workspace-welcome";
import { readWorkspaceLocation, workspaceHash } from "../lib/workspace-navigation";
import { lazy } from "react";
import Image from "next/image";
import { MathText } from "./components/math-text";
import { InterfaceIcon } from "./components/interface-icon";
import { LibraryComparisonControls } from "./components/library-comparison-controls";
import { RouteSelectionBar } from "./components/route-selection-bar";
import { WorkbookPractice } from "./components/workbook-practice";
import { PrimaryLibrary } from "./components/primary-library";
import type { User } from "./components/research-app-types";
import { DeferredWorkspacePanel, initials, defaultSpaceName, compactNavCount } from "./components/research-app-support";
const ResearchWorkbook = lazy(() => import("./components/research-workbook").then(module => ({ default: module.ResearchWorkbook })));
import { useResearchAppController } from "./components/use-research-app-controller";
import { ResearchAppTodayView } from "./components/research-app-today-view";
import { ResearchAppThreadsView, ResearchAppThreadDetailView } from "./components/research-app-threads-view";
import { ResearchAppLearnView, ResearchAppMemoryView, ResearchAppPaperDetailView } from "./components/research-app-paper-memory-view";
import { ResearchAppDialogs } from "./components/research-app-dialogs";

export default function ResearchApp({ user, demo = false }: { user: User; demo?: boolean }) {
  const ctx = useResearchAppController(user, demo);
  const { activeNav, activeSpace, changeSpaceList, collectionSave, comparisonPractice, deletedSpaces, historyPapers, libraryCollection, libraryComparisonTrackId, libraryCounts, libraryFilter, libraryPage, libraryPapers, librarySearch, librarySelection, librarySort, libraryStageFilter, libraryTag, libraryTotal, linkedSpace, locale, mobileNav, modelConnectionCopy, modelConnectionState, monitor, monitorReadNotice, navItems, navigate, navigatePrimary, navigationIssue, openContextualAsk, openMonitorPaper, openTodaySurface, openWorkbook, openWorkbookPaper, paperNetworkNavigation, paperReturnView, pendingActionNotifications, readingSaving, recoveryHash, rememberCurrentLocation, rememberVersion, requestLocationRestore, requestPaperDecision, requestedLocation, returnFromWorkbook, returnPaperToInbox, routeSelection, routeSelectionTrackId, saveFeedback, saveLibraryCollection, selectedThread, setComparisonPractice, setGraphReturnView, setGraphSurface, setInboxFilter, setLibraryComparisonScope, setLibraryFilter, setLibraryGraphPaperId, setLibraryPageNumber, setLibrarySearch, setLibrarySort, setLibraryStageFilter, setLibraryTag, setLibraryViewState, setLibraryVisibleCount, setLocale, setMobileNav, setModelSettingsOpen, setPaperNetworkMode, setResearchMapMode, setSpaceDialog, setSpaceSection, setSpaces, setWorkbookRefreshKey, setWorkbookViewState, setWorkspaceEmpty, sharePaperSnapshot, switchSpace, t, todayNavigationCount, updateReadingProgress, updateWorkspaceHash, view, visibleLibraryPapers, workbookRefreshKey, workbookReturnView, workbookTask, workbookTrackId, workbookVersionId, workbookViewState, workspaceEmpty, workspaceLoadFailed, workspaceReady, workspaceSession } = ctx;
  if(!workspaceReady&&!workspaceLoadFailed)return <main className="pi-workspace-welcome"><header><div className="pi-welcome-brand"><span className="pi-welcome-mark" aria-hidden="true"/><strong>Pi Research</strong></div></header><section className="pi-welcome-layout" role="status"><div className="pi-welcome-heading"><h1>{locale==='zh'?'正在读取你的工作区':'Loading your workspace'}</h1><p>{locale==='zh'?'先核对访问身份与已有空间。':'Checking workspace access and saved spaces.'}</p></div></section></main>;
  if(workspaceReady&&workspaceEmpty)return <WorkspaceWelcome locale={locale} onLocale={setLocale} session={workspaceSession} demo={demo} returnHash={recoveryHash} deletedSpaces={deletedSpaces} onRestored={space=>changeSpaceList(space,false)} onCreated={space=>{setSpaces(current=>[...current,space]);setWorkspaceEmpty(false);switchSpace(space)}}/>;
  return (
    <div className="v2-app pi-workspace pi-product">
      <a className="pi-skip-link" href="#workspace-content" onClick={event => { event.preventDefault(); document.getElementById("workspace-content")?.focus(); }}>{locale === "zh" ? "跳到主要内容" : "Skip to content"}</a>
      <aside className={"v2-sidebar " + (mobileNav ? "open" : "")} data-pi-dialog={mobileNav ? "mobile" : undefined} role={mobileNav ? "dialog" : undefined} aria-modal={mobileNav ? true : undefined} aria-label={locale === "zh" ? "功能导航" : "Workspace navigation"} tabIndex={-1}>
        <div className="v2-logo"><span className="v2-product-mark"><Image src="/pi-research-mark.png" width={38} height={32} alt="Pi Research logo" priority /></span><div><strong>Pi Research</strong><small>RESEARCH AGENT</small></div><button type="button" aria-label={t.close} onClick={() => setMobileNav(false)}>×</button></div>
        <button className="v2-space-switch" type="button" onClick={() => { setMobileNav(false); setSpaceDialog(true); }}>
          <span className={"v2-space-avatar " + activeSpace.accent}>{initials(activeSpace.name)}</span>
          <span><small>{t.currentSpace}</small><strong>{defaultSpaceName(activeSpace.name, locale)}</strong><em>{activeSpace.memberName}</em></span>
          <b>⌄</b>
        </button>
        <nav className="v2-nav" aria-label="Primary navigation">
          <p>{t.researchRadar}</p>
          {navItems.slice(0, 2).map((item) => (
            <button type="button" key={item.id} className={activeNav === item.id ? "active" : ""} aria-current={activeNav === item.id ? "page" : undefined} onClick={() => navigatePrimary(item.id)}>
              <InterfaceIcon name={item.mark} />{item.label}{item.id === "today" && Boolean(todayNavigationCount) && <b>{Math.min(99, todayNavigationCount)}</b>}
            </button>
          ))}
          <p>{t.knowledge}</p>
          {navItems.slice(2).map((item) => (
            <button type="button" key={item.id} className={activeNav === item.id ? "active" : ""} aria-current={activeNav === item.id ? "page" : undefined} onClick={() => navigatePrimary(item.id)}>
              <InterfaceIcon name={item.mark} />{item.label}{item.id === "library" && Boolean(monitor?.knownCount) && <b title={locale === "zh" ? `${monitor?.knownCount} 篇已发现论文` : `${monitor?.knownCount} discovered papers`}>{compactNavCount(monitor?.knownCount ?? historyPapers.length)}</b>}
            </button>
          ))}
        </nav>

        <div className="v2-sidebar-bottom">
          {demo ? <button type="button" className="v2-demo-entry" onClick={() => window.location.assign("/")}><InterfaceIcon name="workspace" /><strong>返回正式工作区</strong><b>↗</b></button> : <a className="v2-demo-entry" href="/demo"><InterfaceIcon name="demo" /><strong>{locale === "zh" ? "演示空间" : "Demo workspace"}</strong><b>↗</b></a>}
          <button className={`v2-openai-state ${modelConnectionState}`} type="button" onClick={() => { setMobileNav(false); setModelSettingsOpen(true); }} aria-label={locale === "zh" ? "打开 AI 模型设置" : "Open AI model settings"}><i /><span><strong>{demo ? (locale === "zh" ? "演示模式" : "Demo mode") : modelConnectionState === "connected" ? modelConnectionCopy.detail : modelConnectionCopy.title}</strong><small>{demo ? (locale === "zh" ? "查看模型设置" : "View model settings") : modelConnectionState === "connected" ? (locale === "zh" ? "模型设置 · 已连接" : "Model settings · Connected") : modelConnectionCopy.detail}</small></span><b>›</b></button>
          <button className="v2-account" type="button" onClick={() => { setMobileNav(false); setSpaceDialog(true); }}><InterfaceIcon name="workspace" /><span><strong>{locale === "zh" ? "管理研究空间" : "Manage workspaces"}</strong><small>{activeSpace.memberName}</small></span><b>→</b></button>
        </div>
      </aside>

      <div className="v2-main" id="workspace-content" tabIndex={-1} data-workspace-link-blocked={navigationIssue==="space"||undefined}>
        {navigationIssue && <section className="pi-navigation-notice" role="alert" tabIndex={-1}>
          <strong>{navigationIssue==="space"?(linkedSpace?(locale==="zh"?"打开另一个研究空间":"Open another workspace"):(locale==="zh"?"当前工作区无法访问这个链接":"This link is unavailable in your current workspace")):
            navigationIssue==="missing"?(locale==="zh"?"暂时找不到这条研究路线":"This research route is unavailable"):(locale==="zh"?"论文暂时无法读取":"This paper could not be loaded")}</strong>
          <p>{navigationIssue==="space"?(linkedSpace?(locale==="zh"?`切换到「${linkedSpace.name}」后即可打开此链接。`:`Switch to “${linkedSpace.name}” to open this link.`):
            (locale==="zh"?"不同浏览器可能使用不同的工作区。请用原账号登录或恢复已连接的工作区。":"Different browsers may use different workspaces. Sign in with the original account or restore the connected workspace.")):
            (locale==="zh"?"已有内容保留，你可以重试或返回当前空间。":"Saved content is preserved. Retry or return to your workspace.")}</p>
          {navigationIssue==="space"?(linkedSpace?<button type="button" onClick={()=>{
            if(!requestedLocation)return;
            const destination=workspaceHash(requestedLocation);
            switchSpace(linkedSpace);
            window.history.replaceState(null,"",destination);
            requestLocationRestore();
          }}>{locale==="zh"?"切换并打开链接":"Switch and open link"}</button>:!demo&&<button type="button" onClick={()=>{setSpaceSection("identity");setSpaceDialog(true)}}>{locale==="zh"?"访问与恢复":"Access & recovery"}</button>):
          <button type="button" onClick={()=>{
            if(navigationIssue==="missing")navigate("threads");
            else if(requestedLocation){window.history.pushState(null,"",workspaceHash(requestedLocation));requestLocationRestore();}
          }}>{navigationIssue==="missing"?(locale==="zh"?"查看路线总览":"View routes"):(locale==="zh"?"重试":"Retry")}</button>}
          <button type="button" onClick={()=>navigate("today")}>{locale==="zh"?"返回当前空间":"Return to current workspace"}</button>
        </section>}

        <header className="v2-topbar">
          <button className="v2-mobile-menu" type="button" aria-label="Menu" onClick={() => setMobileNav(true)}>≡</button>
          <div className="v2-breadcrumb"><span>{defaultSpaceName(activeSpace.name, locale)}</span><b>/</b><strong>{navItems.find((item) => item.id === activeNav)?.label}</strong>{["paper-detail", "thread-detail", "workbook"].includes(view) && <><b>/</b><span className="pi-breadcrumb-detail"><MathText inline>{view === "paper-detail" ? (locale === "zh" ? "论文详情" : "Paper details") : view === "workbook" ? (locale === "zh" ? "论文比较" : "Paper comparison") : (locale === "zh" ? selectedThread?.titleZh : selectedThread?.titleEn)}</MathText></span></>}</div>
          <div className="v2-top-actions">
            <button className="v2-ask-trigger v2-command-trigger" type="button" aria-label={t.askPi} title={`${t.askPi} · Ctrl+K / ⌘K`} onClick={openContextualAsk}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M5 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-5 3v-3H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z"/><path d="M8 9h8M8 13h5"/></svg><span className="v2-command-copy"><strong>{t.askPi}</strong></span><kbd aria-hidden="true">Ctrl K</kbd></button>
            {pendingActionNotifications.length > 0 && <button className="v2-alert-link" type="button" aria-label={`${locale === "zh" ? "待处理研究提醒" : "Pending research alerts"}: ${pendingActionNotifications.length}`} onClick={() => openTodaySurface("records")}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9ZM10 21h4"/></svg><span>{locale === "zh" ? "提醒" : "Alerts"}</span><b>{pendingActionNotifications.length > 99 ? "99+" : pendingActionNotifications.length}</b></button>}
            <div className="v2-language" role="group" aria-label={locale === "zh" ? "界面语言" : "Interface language"}><button className={locale === "zh" ? "active" : ""} aria-pressed={locale === "zh"} type="button" onClick={() => setLocale("zh")}>中文</button><button className={locale === "en" ? "active" : ""} aria-pressed={locale === "en"} type="button" onClick={() => setLocale("en")}>EN</button></div>
          </div>
        </header>


        <ResearchAppTodayView ctx={ctx} />

        <ResearchAppThreadsView ctx={ctx} />

        {!demo && libraryComparisonTrackId && (view === "library" || view === "paper-detail" && paperReturnView === "library") && <RouteSelectionBar userId={user.userId} onResumeDraft={draft=>openWorkbook(libraryComparisonTrackId,draft,{view:"library",hash:readWorkspaceLocation(window.location.hash).returnTo||window.location.hash})} onResume={id=>openWorkbook(libraryComparisonTrackId,undefined,{view:"library",hash:readWorkspaceLocation(window.location.hash).returnTo||window.location.hash},id)} requireQuestion key={`library:${user.userId}:${activeSpace.id}:${libraryComparisonTrackId}`} spaceId={activeSpace.id} trackId={libraryComparisonTrackId} locale={locale} selection={librarySelection} onMaterials={()=>{if(view!=="library")navigate("library");else{const input=document.querySelector<HTMLInputElement>(".v2-library-toolbar input");input?.scrollIntoView({block:"center"});input?.focus();}}} onCompare={()=>{const location=readWorkspaceLocation(window.location.hash);const origin=view==="paper-detail"?location.returnTo:window.location.hash;openWorkbook(libraryComparisonTrackId,librarySelection.value,{view:"library",hash:origin||workspaceHash({view:"library",space:activeSpace.id,track:libraryComparisonTrackId})});}} />}
        {routeSelectionTrackId && (view === "paper-detail" && paperReturnView === "thread-detail") && <RouteSelectionBar userId={user.userId} showSavedWithoutSelection={false} onResumeDraft={draft=>openWorkbook(routeSelectionTrackId,draft,{view:"thread-detail",hash:readWorkspaceLocation(window.location.hash).returnTo||window.location.hash})} onResume={id=>openWorkbook(routeSelectionTrackId,undefined,{view:"thread-detail",hash:readWorkspaceLocation(window.location.hash).returnTo||window.location.hash},id)} key={`${user.userId}:${activeSpace.id}:${routeSelectionTrackId}:${view}`} spaceId={activeSpace.id} trackId={routeSelectionTrackId} locale={locale} selection={routeSelection} onMaterials={()=>navigate("thread-detail")} onCompare={()=>{const location=readWorkspaceLocation(window.location.hash);const origin=view==="paper-detail"?location.returnTo:window.location.hash;openWorkbook(routeSelectionTrackId,routeSelection.value,{view:"thread-detail",hash:origin||workspaceHash({view:"thread-detail",space:activeSpace.id,id:routeSelectionTrackId,tab:"evidence"})});}} />}
        <ResearchAppThreadDetailView ctx={ctx} />

        <ResearchAppLearnView ctx={ctx} />

        {(view === "library" || view === "paper-detail" && paperReturnView === "library" || view === "workbook" && workbookReturnView === "library" || view === "paper-detail" && paperReturnView === "workbook" && workbookReturnView === "library") && (
          <PrimaryLibrary
            userId={user.userId}
            visible={view === "library"}
            comparisonSelection={demo?undefined:librarySelection}
            comparisonTrackId={libraryComparisonTrackId}
            collection={libraryCollection?{pending:collectionSave.key===activeSpace.id+":"+libraryCollection?collectionSave.paper:"",
              error:collectionSave.key===activeSpace.id+":"+libraryCollection?collectionSave.error:"",
              onSave:(paper,status,category)=>void saveLibraryCollection(paper,status,category),
              onBack:()=>{const origin=readWorkspaceLocation(window.location.hash).returnTo;if(origin)navigate("thread-detail");else{
                window.location.hash=workspaceHash({view:"thread-detail",id:libraryCollection,tab:"evidence",space:activeSpace.id});
              }}
            }:undefined}
            comparisonControls={demo?undefined:<LibraryComparisonControls spaceId={activeSpace.id} trackId={libraryComparisonTrackId} locale={locale} selection={librarySelection} onTrack={trackId=>{setLibraryComparisonScope({spaceId:activeSpace.id,trackId});updateWorkspaceHash({track:trackId||undefined},"push");}} onResearch={()=>navigatePrimary("threads")} />}
            demo={demo}
            locale={locale}
            spaceId={activeSpace.id}
            spaceName={defaultSpaceName(activeSpace.name, locale)}
            monitorReadNotice={monitorReadNotice}
            labels={t}
            filter={libraryFilter}
            allFilterActive={libraryFilter === "all" && libraryStageFilter === "all"}
            sort={librarySort}
            tag={libraryTag as "all" | "saved" | "notes"}
            search={librarySearch}
            counts={libraryCounts}
            papers={visibleLibraryPapers}
            total={libraryTotal}
            page={libraryPage}
            readingSaving={readingSaving}
            remainingDemoCount={Math.max(0, libraryPapers.length - visibleLibraryPapers.length)}
            onFilter={(filter) => {
              setLibraryFilter(filter);
              setLibraryStageFilter("all");
              if (filter === "inbox") setInboxFilter("all");
              setLibraryPageNumber(1);
              updateWorkspaceHash({
                libraryFilter: filter === "all" ? undefined : filter,
                libraryStage: undefined,
                libraryInbox: undefined,
                libraryPage: undefined,
              }, "push");
            }}
            onSearch={(query, history) => {
              setLibrarySearch(query);
              setLibraryPageNumber(1);
              updateWorkspaceHash({ libraryQuery: query || undefined, libraryPage: undefined }, history);
            }}
            onSort={(sort) => {
              setLibrarySort(sort);
              setLibraryPageNumber(1);
              updateWorkspaceHash({ librarySort: sort === "priority" ? undefined : sort, libraryPage: undefined }, "push");
            }}
            onTag={(tag) => {
              setLibraryTag(tag);
              setLibraryPageNumber(1);
              updateWorkspaceHash({ libraryTag: tag === "all" ? undefined : tag, libraryPage: undefined }, "push");
            }}
            onClearAll={() => {
              setLibrarySearch("");
              setLibraryFilter("all");
              setLibraryStageFilter("all");
              setInboxFilter("all");
              setLibraryTag("all");
              setLibraryPageNumber(1);
              updateWorkspaceHash({ libraryQuery: undefined, libraryFilter: undefined, libraryStage: undefined, libraryInbox: undefined, libraryTag: undefined, libraryPage: undefined }, "push");
            }}
            onOpen={openMonitorPaper}
            onExploreGraph={(paper) => {
              setLibraryGraphPaperId(paper.id);
              setLibraryViewState(current=>({...current,focusId:paper.id,neighbor:undefined,display:undefined}));
              paperNetworkNavigation.setCompareTrack(libraryComparisonTrackId||'');
              setGraphSurface("library");
              setPaperNetworkMode("citations");
              setGraphReturnView("library");
              setResearchMapMode("papers");
              navigate("threads", workbookTrackId, { graph: paper.id, graphMode: "citations", graphSurface: undefined, graphFrom: "library", graphCompareTrack:libraryComparisonTrackId||undefined, libraryFocus: paper.id, libraryNeighbor:undefined,libraryDisplay:undefined,returnTo: window.location.hash });
            }}
            onReadingStatus={(paper, status) => void updateReadingProgress(paper, status)}
            onRelevant={(paper) => requestPaperDecision(paper, "relevant")}
            onLater={(paper) => saveFeedback(paper, "later")}
            onNotRelevant={(paper) => requestPaperDecision(paper, "not_relevant")}
            onReturnInbox={returnPaperToInbox}
            onShare={demo ? undefined : sharePaperSnapshot}
            onLoadMore={() => setLibraryVisibleCount((count) => count + 60)}
          />
        )}
        <ResearchAppMemoryView ctx={ctx} />

        {comparisonPractice?.workbookId&&comparisonPractice.track&&<div hidden={view!=="learn"}><WorkbookPractice active={view==="learn"} key={`${activeSpace.id}:${comparisonPractice.workbookId}`} userId={user.userId} spaceId={activeSpace.id} trackId={comparisonPractice.track} workbookId={comparisonPractice.workbookId} practiceId={comparisonPractice.practiceId} locale={locale} onSaved={()=>setWorkbookRefreshKey(n=>n+1)} onSelect={practiceId=>{setComparisonPractice(current=>current?{...current,practiceId}:current);if(readWorkspaceLocation(window.location.hash).view==="learn")updateWorkspaceHash({practiceId},"replace");}} onOpenPaper={(source,focus)=>void openWorkbookPaper(source,focus,"learn")} onBack={focusResults=>{rememberCurrentLocation();const origin=comparisonPractice.returnTo?readWorkspaceLocation(comparisonPractice.returnTo):null;window.location.hash=origin?.view==="workbook"?(focusResults?workspaceHash({...origin,workbookPanel:"task",workbookFocus:"practice-results"}):comparisonPractice.returnTo!):workspaceHash({view:"workbook",id:comparisonPractice.track,space:activeSpace.id,workbookId:comparisonPractice.workbookId,workbookPanel:"task",...(focusResults?{workbookFocus:"practice-results"}:{}),from:"today",returnTo:workspaceHash({view:"today",space:activeSpace.id})});requestLocationRestore();}}/></div>}
        {workbookTrackId && <div hidden={view !== "workbook"}><DeferredWorkspacePanel locale={locale}><ResearchWorkbook active={view === "workbook"} refreshKey={workbookRefreshKey} onStartPractice={practiceId=>{const current=readWorkspaceLocation(window.location.hash);if(current.workbookId)navigate("learn",undefined,{workbookId:current.workbookId,track:workbookTrackId||undefined,practiceId,from:"workbook",returnTo:window.location.hash});}} initialWorkbookId={workbookVersionId} onWorkbookChange={id=>{rememberVersion(workbookTrackId,id);const current=readWorkspaceLocation(window.location.hash);if(current.view==="workbook"&&current.id===workbookTrackId)updateWorkspaceHash({workbookId:id},"replace");}} userId={user.userId} key={`${activeSpace.id}:${workbookTrackId}:${JSON.stringify(workbookTask || null)}`} taskContext={workbookTask?.spaceId === activeSpace.id ? workbookTask : undefined} spaceId={activeSpace.id} trackId={workbookTrackId} locale={locale} initialDimension={workbookViewState.dimension} onDimensionChange={dimension=>{setWorkbookViewState(current=>({...current,dimension}));updateWorkspaceHash({workbookDimension:dimension||undefined},'replace');}} initialPanel={workbookViewState.panel} initialFocus={workbookViewState.focus} onViewChange={(panel,focus,history)=>{const back=updateWorkspaceHash({workbookPanel:panel,workbookFocus:focus||undefined},history);if(!back)setWorkbookViewState(current=>({...current,panel,focus}));return back;}} onOpenPaper={(source, focus) => void openWorkbookPaper(source, focus)} onBack={() => void returnFromWorkbook()} /></DeferredWorkspacePanel></div>}

        <ResearchAppPaperDetailView ctx={ctx} />
      </div>

      <ResearchAppDialogs ctx={ctx} />
    </div>
  );
}

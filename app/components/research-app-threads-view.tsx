"use client";
import { plainMathText } from "../../lib/math-text";
import { sessionDraftKey, writeSessionDraft } from "../../lib/session-draft";
import { ResearchMaintenance } from "./research-maintenance";
import { focusWorkspaceSection } from "../../lib/workspace-section-navigation";
import { lazy } from "react";
import { MathText } from "./math-text";
import { InterfaceIcon } from "./interface-icon";
import { LibraryComparisonControls } from "./library-comparison-controls";
import { RouteSelectionBar } from "./route-selection-bar";
import { GraphTaskNavigation } from "./graph-task-navigation";
import { type ResearchDirectionRole } from "../../lib/research-map";
import { type MultiOriginIntent } from "../../lib/paper-network";
import { RouteComparisonQuestion, RouteMaterials } from "./route-materials";
import { RouteSimilarityExplorer } from "./route-similarity-explorer";
import { CitationFlowWorkbench } from "./citation-flow-workbench";
import { researchPaperYear, researchRoleLabel } from "../../lib/research-workspace-presentation";
import { networkCandidateFitLabel, currentOriginEvidenceCount, researchNetworkSourceLabel, researchNetworkHasNoNewCandidates, researchNetworkIssueSummary, networkRelationLabel, networkEvidenceLabel, paperNetworkSourceNotice, type PaperDiscoveryTab } from "./paper-network-graph";
import { DeferredWorkspacePanel, defaultSpaceName, formatNotificationTime, directionRoleLabel, ResearchGapDiscoveryStatus, RoutePortfolioOverview, RouteDiscoveryLoop, routeManagementNeedsAttention, RouteManagementDrawer, routePaperCurationSourceLabel, routeChangeKindLabel, ResearchSynthesisWorkbench, ResearchProblemWorkbench } from "./research-app-support";
const GraphResearchDesk = lazy(() => import("./graph-research-desk").then(module => ({ default: module.GraphResearchDesk })));
const LibraryExplorer = lazy(() => import("./library-explorer").then(module => ({ default: module.LibraryExplorer })));
const ResearchLeads = lazy(() => import("./research-leads").then(module => ({ default: module.ResearchLeads })));
const RouteReferenceViews = lazy(() => import("./route-reference-views").then(module => ({ default: module.RouteReferenceViews })));
const RouteStart = lazy(() => import("./route-start").then(module => ({ default: module.RouteStart })));
const RouteEvolutionWorkbench = lazy(() => import("./route-evolution-workbench").then(module => ({ default: module.RouteEvolutionWorkbench })));
import type { ResearchAppController } from "./use-research-app-controller";

export function ResearchAppThreadsView({ ctx }: { ctx: ResearchAppController }) {
  const { activeSpace, addMultiNetworkOrigin, allNetworkPaperNodes, askAboutNetworkPaper, changeNetworkFocus, changeNetworkMode, changeNetworkScope, changeRouteListFilter, currentGraphTask, decideResearchNetworkCandidate, demo, effectiveNetworkOriginCanonicalIds, effectiveNetworkOriginIds, effectiveNetworkOriginNodes, eligibleNetworkPaperNodes, expandResearchNetwork, explicitNetworkOriginNodes, externalResearchNetworkEdges, focusRouteGraphPaper, generateResearchNetworkFrom, graphCompareTrack, graphComparisonSelection, graphDeskOrigin, graphDeskOrigins, graphDeskPapers, graphDetailsOpen, graphReturnView, graphSurface, handleRouteAttention, libraryGraphPaperId, libraryViewState, locale, mapAction, mapLoading, mapReadIssue, mapReadSpaceId, multiOriginIntent, navigate, navigatePrimary, networkDiscoveryNodes, networkDiscoveryNodesByTab, openLibraryForExploration, openRoutePaper, openThread, openWorkbook, organizeResearchRoutes, paperDiscoveryTab, paperNetworkBuildPhase, paperNetworkContext, paperNetworkLoading, paperNetworkMode, paperNetworkNavigation, paperNetworkScope, paperNetworkTrackId, paperReturnView, recordMapPaperOpen, refreshPaperNetwork, removeNetworkOrigin, researchMap, researchMapMode, researchNetworkDecisions, researchNetworkError, researchNetworkIsPartial, researchNetworkLoading, researchNetworkResponse, resetResearchNetworkExpansion, routeAttention, routeAttentionTrack, routeBrowseTrack, routeStructureAction, selectedModeNetworkRelations, selectedNetworkNode, selectedNetworkPaperId, selectedRouteQuery, selectedVerifiableOneHopCount, setGraphDetailsOpen, setLibraryViewState, setMapReadRevision, setMultiOriginIntent, setPaperDiscoveryTab, setPaperNetworkOriginCanonicalIds, setResearchMapMode, setResearchNetworkError, setSelectedNetworkPaperId, setSingleNetworkOrigin, showNetworkPaperDrawer, t, updateWorkspaceHash, user, view, workbookReturnView, workbookTrackId } = ctx;
  return (
    <>
        {(view === "threads" || view === "paper-detail" && paperReturnView === "threads" || view === "workbook" && workbookReturnView === "threads" || view === "paper-detail" && paperReturnView === "workbook" && workbookReturnView === "threads") && (
          <main hidden={view !== "threads"} className={`v2-page v2-map-page ${researchMapMode === "directions" ? "pi-leads-page" : "pi-graph-explorer-page"}`}>
              <section className="v2-page-head v2-map-head v2-route-page-head"><div><p className="v2-kicker">{defaultSpaceName(activeSpace.name, locale)}</p><h1>{researchMapMode === "directions" ? (locale === "zh" ? "研究路线" : "Research routes") : (locale === "zh" ? "文献探索" : "Literature explorer")}</h1><p className="pi-page-purpose">{researchMapMode === "directions" ? (locale === "zh" ? "选择一条线索，核对材料，再推进比较、研究问题或学习。" : "Choose a lead, inspect its materials, then compare, investigate or study.") : (locale === "zh" ? "从一篇论文和一个具体问题出发，查找、筛选并比较相关工作。" : "Start with a paper and a question to discover, examine and compare related work.")}</p></div><div className="v2-map-head-actions">{researchMapMode === "papers" ? <button className="v2-route-back-overview" type="button" onClick={() => { setResearchMapMode("directions"); setSelectedNetworkPaperId(null); if (graphReturnView !== "threads") navigate(graphReturnView); else navigate("threads", workbookTrackId, { graph: undefined }); }}>{graphReturnView === "library" ? (locale === "zh" ? "← 返回论文库" : "← Back to library") : graphReturnView === "thread-detail" ? (locale === "zh" ? "← 返回路线材料" : "← Back to route materials") : (locale === "zh" ? "← 返回路线总览" : "← Back to route overview")}</button> : <><span className="v2-map-total"><strong>{researchMap.tracks.length}</strong>{locale === "zh" ? "条研究路线" : "research routes"}</span><button className="v2-route-head-explorer" type="button" onClick={openLibraryForExploration}>{locale === "zh" ? "去论文库选论文探索" : "Choose a paper to explore"}</button></>}</div></section>
            {researchMapMode==="papers"&&researchMap.tracks.length>0&&<label className="pi-explorer-scope">
              <span>{locale==="zh"?"探索范围":"Explore papers from"}</span>
              <select value={routeBrowseTrack?.id||""} onChange={event=>{
                if(!event.target.value){openLibraryForExploration();return;}
                paperNetworkNavigation.changeTrack(event.target.value);
                setPaperNetworkOriginCanonicalIds([]);
                resetResearchNetworkExpansion([]);
                setGraphDetailsOpen(false);
                setLibraryViewState(current=>({...current,neighbor:undefined}));
              }}>
                <option value="">{locale==="zh"?"论文库焦点":"Library focus"}</option>
                {researchMap.tracks.map(track=><option key={track.id} value={track.id}>{plainMathText(locale==="zh"?track.titleZh:track.titleEn)}</option>)}
              </select>
            </label>}
            {researchMapMode === "papers" && graphSurface==="library" && <LibraryComparisonControls graph spaceId={activeSpace.id} trackId={graphCompareTrack} locale={locale} selection={graphComparisonSelection} onTrack={paperNetworkNavigation.changeCompareTrack} onResearch={()=>navigatePrimary("threads")} />}
            {researchMapMode === "papers" && graphSurface === "library" && <DeferredWorkspacePanel locale={locale}>
              <LibraryExplorer spaceId={activeSpace.id} locale={locale} active={view==="threads"}
                graphMode={paperNetworkMode} onGraphMode={changeNetworkMode} onLibrary={openLibraryForExploration}
                controlledSelection={graphCompareTrack?graphComparisonSelection:undefined}
                location={{focusId:libraryViewState.focusId||libraryGraphPaperId||undefined,neighbor:libraryViewState.neighbor,display:libraryViewState.display}}
                onStateChange={(state,history)=>{
                  setLibraryViewState(current=>({...current,...state,focusId:"focusId" in state?state.focusId||"":current.focusId}));
                  updateWorkspaceHash({ ...("focusId" in state?{libraryFocus:state.focusId}:{}),
                    ...("neighbor" in state?{libraryNeighbor:state.neighbor}:{}),...("display" in state?{libraryDisplay:state.display}:{}) },history);
                }} onOpen={id => void openRoutePaper(id,"threads")} />
            </DeferredWorkspacePanel>}
            {view==="threads" && researchMapMode==="papers" && graphCompareTrack && currentGraphTask.papers.length>0 &&
              <RouteSelectionBar userId={user.userId} spaceId={activeSpace.id} trackId={graphCompareTrack} locale={locale} selection={graphComparisonSelection} requireQuestion
                onMaterials={()=>document.querySelector('.pi-library-citation-start, .pi-route-evidence-map, .pi-library-explorer')?.scrollIntoView({block:'start'})}
                onCompare={()=>openWorkbook(graphCompareTrack,currentGraphTask,{view:"threads",hash:window.location.hash})}
                onResume={id=>openWorkbook(graphCompareTrack,undefined,{view:"threads",hash:window.location.hash},id)} />
            }
            <section className="pi-route-graph-legacy" hidden={researchMapMode === "papers" && graphSurface !== "routes"}>
            {mapReadIssue && <section className="pi-content-loading" role="alert">
              <strong>{mapReadIssue === "busy" ? (locale === "zh" ? "研究数据暂时繁忙" : "Research storage is busy") : (locale === "zh" ? "研究路线暂未载入" : "Research routes could not load")}</strong>
              <button type="button" onClick={() => setMapReadRevision(value => value + 1)}>{locale === "zh" ? "重试读取路线" : "Retry loading routes"}</button>
            </section>}
            {mapLoading && mapReadSpaceId !== activeSpace.id ? (
              <section className="v2-map-loading" role="status"><InterfaceIcon name="loading" className="pi-state-mark" /><strong>{locale === "zh" ? "正在读取研究路线…" : "Loading research routes…"}</strong></section>
            ) : researchMap.tracks.length ? (
              <>
                {researchMapMode === "directions" ? <>
                  <DeferredWorkspacePanel locale={locale}><ResearchLeads tracks={researchMap.tracks} locale={locale} query={selectedRouteQuery} onQuery={changeRouteListFilter} onOpen={openThread} /></DeferredWorkspacePanel>

                  {routeAttention && routeAttentionTrack
                    ? <RoutePortfolioOverview attentionKind={routeAttention.kind} attentionTrack={routeAttentionTrack} locale={locale}
                        onAction={handleRouteAttention} secondaryAction={routeStructureAction} />
                    : routeStructureAction}
                </> : routeBrowseTrack && <section className="pi-route-material-workbench">
                  {view==="threads"&&<RouteComparisonQuestion key={activeSpace.id+":"+routeBrowseTrack.id}
                    source={{spaceId:activeSpace.id,trackId:routeBrowseTrack.id}} locale={locale}
                    selection={graphComparisonSelection} showEditor={currentGraphTask.papers.length>0} />}
                  <GraphTaskNavigation mode={paperNetworkMode} onMode={changeNetworkMode} locale={locale} />
                  <section className="pi-route-evidence-map" aria-label={locale==="zh"?"论文关系":"Paper relations"}>
                    {eligibleNetworkPaperNodes.some(node=>!node.external)&&<div className="pi-route-evidence-picker">
                      <label>{locale==="zh"?"焦点论文":"Focus paper"}<select
                        value={eligibleNetworkPaperNodes.some(node=>!node.external&&node.paper.id===selectedNetworkPaperId)?selectedNetworkPaperId||"":graphDeskOrigin?.paper.id||""}
                        onChange={event=>{const node=eligibleNetworkPaperNodes.find(item=>item.paper.id===event.target.value);if(node)focusRouteGraphPaper(node);}}>
                        {eligibleNetworkPaperNodes.filter(node=>!node.external).map(node=><option key={node.paper.id} value={node.paper.id}>{plainMathText(node.paper.title)}</option>)}
                      </select></label>
                    </div>}
                    {view==="threads"&&<>{paperNetworkMode==="similarity"?<RouteSimilarityExplorer nodes={eligibleNetworkPaperNodes}
                      edges={[...researchMap.paperEdges,...externalResearchNetworkEdges]} focusId={selectedNetworkPaperId||graphDeskOrigin?.paper.id||null}
                      neighborId={libraryViewState.neighbor?.startsWith("route-similar:")?libraryViewState.neighbor.slice(14):""}
                      locale={locale} selection={graphCompareTrack?graphComparisonSelection:undefined} onOpen={id=>void openRoutePaper(id,"threads")}
                      onNeighbor={id=>{const neighbor="route-similar:"+id;setLibraryViewState(current=>({...current,neighbor}));updateWorkspaceHash({libraryNeighbor:neighbor},"push");}}
                      onFocus={id=>{const node=eligibleNetworkPaperNodes.find(item=>item.paper.id===id);if(node)focusRouteGraphPaper(node);}} />
                      : <CitationFlowWorkbench map={researchMap} spaceId={activeSpace.id} trackFilter={paperNetworkTrackId}
                        locale={locale} demo={demo} selectedPaperId={selectedNetworkPaperId} onSelect={changeNetworkFocus}
                        selection={graphCompareTrack?graphComparisonSelection:undefined} onRead={id=>void openRoutePaper(id,"threads")}
                        onAgenda={()=>openThread(routeBrowseTrack,"problem","tasks")} />}</>}
                    {paperNetworkMode==="similarity"&&<div className="pi-route-evidence-actions">
                      <button type="button" onClick={()=>void refreshPaperNetwork("verified")} disabled={paperNetworkLoading||researchMap.paperNetwork.paperCount<2}>
                        {paperNetworkLoading?(locale==="zh"?"核验中…":"Verifying…"):(locale==="zh"?"核验路线关系":"Verify route links")}
                      </button>
                      <button type="button" onClick={()=>void expandResearchNetwork(undefined, true)} disabled={researchNetworkLoading||!effectiveNetworkOriginNodes.length}>
                        {researchNetworkLoading?(locale==="zh"?"检索中…":"Searching…"):(locale==="zh"?"检索更多论文":"Discover more papers")}
                      </button>
                    </div>}
                  </section>
                  {paperNetworkMode === "similarity" && <>
                  <details className="pi-graph-secondary"><summary>{locale==="zh"?"检索与摘要核对":"Discovery and abstract review"}</summary><DeferredWorkspacePanel locale={locale}><GraphResearchDesk key={`${activeSpace.id}:${paperNetworkTrackId}:${graphDeskOrigin?.paper.canonicalId || ""}`} spaceId={activeSpace.id} mode={paperNetworkMode} papers={graphDeskPapers} origins={graphDeskOrigins} originId={graphDeskOrigin?.paper.id || ""} context={currentGraphTask} onContext={value=>{if(graphCompareTrack)graphComparisonSelection.change(value)}} locale={locale} expanding={researchNetworkLoading} discoveryNotice={researchNetworkError || (researchNetworkResponse?.status === "partial" || researchNetworkResponse?.status === "unavailable" || researchNetworkResponse?.status === "rate_limited" ? (locale === "zh" ? "部分来源尚未完成，已有结果仍可查看。具体情况见下方来源与运行状态。" : "Some sources are incomplete; available results remain usable. See source status below.") : "")} onOrigin={id=>{const node=eligibleNetworkPaperNodes.find(n=>n.paper.id===id);if(node)setSingleNetworkOrigin(node);}} onFocus={id=>{changeNetworkFocus(id);setGraphDetailsOpen(true);}} onExpand={()=>void expandResearchNetwork(undefined,true,true)} comparisonEnabled={Boolean(graphCompareTrack)} /></DeferredWorkspacePanel></details>
                  <details className="pi-graph-diagnostics"><summary>{locale === "zh" ? "检索来源与运行状态" : "Sources and processing status"}</summary>
                    <div className="v2-paper-network-filters">{paperNetworkMode === "similarity" && <div className="v2-paper-network-scope" role="group" aria-label={locale === "zh" ? "网络范围" : "Network scope"}><button type="button" className={paperNetworkScope === "all" ? "active" : ""} onClick={() => changeNetworkScope("all")}>{locale === "zh" ? "完整图谱" : "Full graph"}</button><button type="button" className={paperNetworkScope === "one-hop" ? "active" : ""} disabled={!selectedNetworkPaperId} onClick={() => changeNetworkScope("one-hop")}>{locale === "zh" ? "可核验一跳" : "Verified one-hop"}</button>{explicitNetworkOriginNodes.length >= 2 && <button type="button" className={paperNetworkScope === "multi-seed" ? "active" : ""} onClick={() => changeNetworkScope("multi-seed")}>{locale === "zh" ? "联合种子" : "Multi-origin"}</button>}</div>}</div>
                  {paperNetworkMode === "similarity" && <div className={`v2-paper-network-context ${paperNetworkMode} ${paperNetworkScope}`}><strong><MathText inline>{paperNetworkContext.title}</MathText></strong><span><MathText inline>{paperNetworkContext.body}</MathText></span></div>}
                  {paperNetworkMode === "similarity" && <><div className="v2-network-origin-bar"><span>{locale === "zh" ? "起始论文" : "Origin papers"}<b>{effectiveNetworkOriginNodes.length}/3</b></span><div>{effectiveNetworkOriginNodes.map((node, index) => <span className="v2-network-origin-chip" key={node.paper.canonicalId}><button className="v2-network-origin-select" type="button" aria-pressed={selectedNetworkPaperId === node.paper.id} onClick={() => changeNetworkFocus(node.paper.id)}><b>{index + 1}</b><span><MathText inline>{node.paper.title}</MathText></span></button>{explicitNetworkOriginNodes.length > 0 && <button className="v2-network-origin-remove" type="button" onClick={() => removeNetworkOrigin(node.paper.canonicalId)} aria-label={locale === "zh" ? `移除种子：${node.paper.title}` : `Remove origin: ${node.paper.title}`}>×</button>}</span>)}</div><small>{locale === "zh" ? "金环只表示起始论文；深绿外环表示当前聚焦。点击只查看，生成新图是独立操作。" : "Gold rings only mark origins; a dark-green outer ring marks the current focus. Selection only inspects; rebuilding is separate."}</small></div>{explicitNetworkOriginNodes.length >= 2 && <div className="v2-multi-origin-intents" role="group" aria-label={locale === "zh" ? "多种子意图" : "Multi-origin intent"}>{(["shared", "union"] as MultiOriginIntent[]).map((intent) => <button type="button" key={intent} className={multiOriginIntent === intent ? "active" : ""} onClick={() => { setMultiOriginIntent(intent); changeNetworkScope("multi-seed"); }}>{intent === "shared" ? (locale === "zh" ? "共同邻居" : "Shared neighbors") : intent === "bridge" ? (locale === "zh" ? "跨域桥接" : "Bridges") : (locale === "zh" ? "分别探索" : "Explore each origin")}</button>)}</div>}</>}
                  {(paperNetworkLoading || researchMap.paperNetwork.status === "building") && <div className="v2-paper-network-progress" role="status"><span><i /></span><div><strong>{paperNetworkBuildPhase === "pi" ? (locale === "zh" ? "真实关系已可浏览" : "Verified links are ready") : (locale === "zh" ? "正在核验真实引用" : "Verifying real citations")}</strong><p>{paperNetworkBuildPhase === "pi" ? (locale === "zh" ? `Pi 正在逐条补充语义关系；当前已有 ${researchMap.paperNetwork.citationEdgeCount + researchMap.paperNetwork.similarityEdgeCount} 条真实关系。建议阅读顺序由已保存的学习路径独立维护。` : `Pi is adding semantic links; ${researchMap.paperNetwork.citationEdgeCount + researchMap.paperNetwork.similarityEdgeCount} verified links are already visible. Reading order is maintained by the saved learning path.`) : (locale === "zh" ? "真实引用与文献耦合一旦核验完成，就会先出现在图上。" : "Verified citations and coupling links will appear before Pi analysis finishes.")}</p></div></div>}
                  {!paperNetworkLoading && ["partial", "error"].includes(researchMap.paperNetwork.status) && (() => { const notice = paperNetworkSourceNotice(researchMap.paperNetwork, locale); return notice ? <div className="v2-paper-network-note" role="status"><span /><div><strong><MathText inline>{notice.title}</MathText></strong><p><MathText>{notice.body}</MathText></p></div><button type="button" onClick={() => void refreshPaperNetwork("verified")}>{notice.action}</button></div> : null; })()}
                  {paperNetworkMode === "similarity" && researchNetworkLoading && <div className="v2-paper-network-progress v2-external-network-progress" role="status"><span><i /></span><div><strong>{locale === "zh" ? "正在围绕起始论文寻找新邻域" : "Discovering a new neighborhood around the origins"}</strong><p>{locale === "zh" ? "现有图谱仍可浏览；候选返回后会作为浅色节点加入。" : "The current graph remains usable; candidates will arrive as lightweight ghost nodes."}</p></div></div>}
                  {paperNetworkMode === "similarity" && researchNetworkResponse && (() => {
                    const issueSummary = researchNetworkIssueSummary(researchNetworkResponse, locale);
                    const savedDatabaseRelationCount = researchMap.paperNetwork.citationEdgeCount + researchMap.paperNetwork.similarityEdgeCount;
                    const batchCandidateCount = researchNetworkResponse.candidates.length;
                    const directEvidenceCandidateCount = researchNetworkResponse.candidates.filter((candidate) => candidate.relations.some((relation) => relation.kind === "citation" || relation.kind === "reference")).length;
                    const batchHasNoNewCandidates = researchNetworkHasNoNewCandidates(researchNetworkResponse);
                    const discoveryUnavailable = researchNetworkResponse.status === "unavailable";
                    const emptyPartialBatch = researchNetworkResponse.status === "partial" && batchCandidateCount === 0;
                    const discoveryTitle = researchNetworkResponse.status === "rate_limited" ? (locale === "zh" ? "来源短暂限流，已保留本批结果" : "Source temporarily rate-limited; this batch is preserved") : discoveryUnavailable ? (locale === "zh" ? "本次来源暂不可用" : "Sources are unavailable for this discovery") : batchHasNoNewCandidates ? (locale === "zh" ? "本轮没有新的可推荐论文" : "No new papers to recommend in this pass") : emptyPartialBatch ? (locale === "zh" ? "本批部分来源完成" : "Some sources completed for this batch") : researchNetworkResponse.stale ? (locale === "zh" ? "本批使用过期缓存，建议刷新" : "This batch uses stale cache; refresh recommended") : researchNetworkResponse.cached ? (locale === "zh" ? "本批复用仍有效的发现缓存" : "This batch reused a valid discovery cache") : researchNetworkIsPartial ? (locale === "zh" ? "本批部分来源完成" : "Some sources completed for this batch") : (locale === "zh" ? "本批外部发现已完成" : "External discovery completed for this batch");
                    const candidateEvidenceSummary = batchCandidateCount > 0 ? (locale === "zh" ? `${directEvidenceCandidateCount}/${batchCandidateCount} 篇候选有直接引用 / 参考文献证据` : `${directEvidenceCandidateCount}/${batchCandidateCount} candidates have direct citation / reference evidence`) : batchHasNoNewCandidates ? (locale === "zh" ? "已完成当前起点周边检查，现有图谱保持不变" : "The neighborhood was checked; the current map is unchanged") : (locale === "zh" ? "本批暂无可用候选" : "No usable candidates in this batch");
                    const similaritySummary = researchNetworkResponse.similarityEdges.length > 0 ? (locale === "zh" ? `${researchNetworkResponse.similarityEdges.length} 条可计算关系` : `${researchNetworkResponse.similarityEdges.length} computable links`) : (locale === "zh" ? "暂无可计算关系" : "No computable links yet");
                    return <div className={`v2-research-network-source-state ${researchNetworkResponse.stale ? "stale" : batchHasNoNewCandidates ? "empty" : researchNetworkIsPartial ? "partial" : "ready"}`} role="status">
                      <section className="v2-research-network-saved-state">
                        <small>{locale === "zh" ? "已保存研究地图" : "Saved research map"}</small>
                        <strong>{locale === "zh" ? `地图累计 ${savedDatabaseRelationCount} 条数据库关系` : `${savedDatabaseRelationCount} database links saved in the map`}</strong>
                        <span>{locale === "zh" ? `${researchMap.paperNetwork.paperCount} 篇已收录论文` : `${researchMap.paperNetwork.paperCount} papers in the map`}</span>
                      </section>
                      <section className="v2-research-network-current-state">
                        <div><small>{locale === "zh" ? "本次外部发现" : "This external discovery"}</small><strong>{discoveryTitle}</strong><span><MathText inline>{candidateEvidenceSummary}</MathText></span></div>
                        <dl><div><dt>Semantic Scholar</dt><dd>{researchNetworkSourceLabel(researchNetworkResponse.sourceStatus.semanticScholar, locale)}</dd></div>{researchNetworkResponse.sourceStatus.openAlex !== "not_attempted" && <div><dt>OpenAlex</dt><dd>{researchNetworkSourceLabel(researchNetworkResponse.sourceStatus.openAlex, locale)}</dd></div>}<div><dt>{locale === "zh" ? "相似性" : "Similarity"}</dt><dd><MathText>{similaritySummary}</MathText></dd></div></dl>
                      </section>
                      {issueSummary && <p className="v2-research-network-issue"><MathText>{issueSummary}</MathText></p>}
                    </div>;
                  })()}
                  {paperNetworkMode === "similarity" && researchNetworkError && <div className="v2-paper-network-note" role="status"><span /><div><strong>{locale === "zh" ? "外部论文发现暂时不可用" : "External discovery is temporarily unavailable"}</strong><p>{researchNetworkError}</p></div><button type="button" onClick={() => setResearchNetworkError("")}>{locale === "zh" ? "关闭" : "Dismiss"}</button></div>}
                  </details>
                  <details className="pi-graph-secondary" open={graphDetailsOpen} onToggle={event=>setGraphDetailsOpen(event.currentTarget.open)}><summary>{locale==="zh"?"发现候选与论文详情":"Discovery candidates and paper details"}</summary>
                  <div className={`v2-paper-network-stage ${paperNetworkMode === "similarity" ? "discovery-mode" : "analysis-mode"} ${showNetworkPaperDrawer ? "has-drawer" : ""}`}>
                    {paperNetworkMode === "similarity" && <aside className="v2-paper-discovery-list" aria-label={locale === "zh" ? "论文发现列表" : "Paper discovery list"}>
                      <div className="v2-paper-discovery-tabs" role="group" aria-label={locale === "zh" ? "发现类型" : "Discovery type"}>{(["similar", "prior", "derivative"] as PaperDiscoveryTab[]).map((tab) => <button type="button" key={tab} aria-pressed={paperDiscoveryTab === tab} className={paperDiscoveryTab === tab ? "active" : ""} onClick={() => setPaperDiscoveryTab(tab)}><span>{tab === "similar" ? (locale === "zh" ? "相似论文" : "Similar") : tab === "prior" ? (locale === "zh" ? "前置奠基" : "Prior") : (locale === "zh" ? "后续发展" : "Derivative")}</span><b>{networkDiscoveryNodesByTab[tab].length}</b></button>)}</div>
                      <div className="v2-paper-discovery-scroll">{networkDiscoveryNodes.length ? networkDiscoveryNodes.map((node) => { const candidate = node.external; const decision = candidate ? researchNetworkDecisions[candidate.canonicalId] : undefined; const origin = effectiveNetworkOriginIds.includes(node.paper.id); const evidenceCount = candidate ? currentOriginEvidenceCount(candidate, effectiveNetworkOriginCanonicalIds) : 0; return <article key={node.paper.id} className={`${selectedNetworkPaperId === node.paper.id ? "selected" : ""} ${candidate ? "ghost" : "saved"}`}><button type="button" className="v2-paper-discovery-select" onClick={() => changeNetworkFocus(node.paper.id)}><span>{origin ? (locale === "zh" ? "起点" : "Origin") : candidate ? decision === "accepted" ? (locale === "zh" ? "已收录" : "Added") : (locale === "zh" ? "待收录" : "Candidate") : (locale === "zh" ? "地图内" : "In map")}</span><strong><MathText inline>{node.paper.title}</MathText></strong><small>{[node.paper.authors, researchPaperYear(node.paper), node.paper.venue].filter(Boolean).join(" · ")}</small>{candidate && <em>{networkCandidateFitLabel(candidate.score, locale)} · {locale === "zh" ? `${evidenceCount} 个当前起点有独立关系证据` : `${evidenceCount} active origin(s) with independent relation evidence`}</em>}</button>{candidate && decision !== "accepted" && <footer><button type="button" disabled={decision === "saving"} onClick={() => void decideResearchNetworkCandidate(candidate, "accept")}>{decision === "saving" ? "…" : (locale === "zh" ? "收录" : "Add")}</button><button type="button" disabled={decision === "saving"} onClick={() => void decideResearchNetworkCandidate(candidate, "dismiss")}>{locale === "zh" ? "忽略" : "Dismiss"}</button></footer>}</article>; }) : <div className="v2-paper-discovery-empty"><strong>{researchNetworkResponse && researchNetworkHasNoNewCandidates(researchNetworkResponse) ? (locale === "zh" ? "本轮没有新的可推荐论文" : "No new papers to recommend in this pass") : paperDiscoveryTab === "prior" ? (locale === "zh" ? "暂无共同前置工作" : "No common prior works yet") : paperDiscoveryTab === "derivative" ? (locale === "zh" ? "暂无共同后续工作" : "No common derivative works yet") : (locale === "zh" ? "尚未发现外部候选" : "No external candidates yet")}</strong><p>{researchNetworkResponse && researchNetworkHasNoNewCandidates(researchNetworkResponse) ? (locale === "zh" ? "Pi 已检查当前起点周边；现有图谱和历史论文不会因此丢失。" : "Pi checked the current neighborhood; saved map papers remain available.") : (locale === "zh" ? "可以从起始论文继续发现，现有论文不会丢失。" : "Discover from an origin; saved papers remain intact.")}</p></div>}</div>
                    </aside>}
                    {showNetworkPaperDrawer && selectedNetworkNode && <aside className="v2-paper-network-drawer" aria-label={locale === "zh" ? "论文详情" : "Paper details"}>
                      <button className="v2-paper-drawer-close" type="button" onClick={() => changeNetworkFocus(null)} aria-label={t.close}>×</button>
                      <p className="v2-kicker">{selectedNetworkNode.external ? (locale === "zh" ? "外部候选 · 尚未收入地图" : "External candidate · not in map") : researchRoleLabel(selectedNetworkNode.paper.role, locale)} · {researchPaperYear(selectedNetworkNode.paper)}</p>
                      <div className="v2-paper-drawer-state"><span className="focused">{locale === "zh" ? "当前聚焦" : "Current focus"}</span>{effectiveNetworkOriginIds.includes(selectedNetworkNode.paper.id) && <span className="origin">{locale === "zh" ? "起始论文" : "Origin paper"}</span>}{paperNetworkScope === "one-hop" && <span>{selectedVerifiableOneHopCount} {locale === "zh" ? "条可核验一跳" : "verified one-hop"}</span>}</div>
                      <h2><MathText inline>{selectedNetworkNode.paper.title}</MathText></h2>
                      <small>{[selectedNetworkNode.paper.authors, selectedNetworkNode.paper.venue, `${selectedNetworkNode.paper.citationCount} ${t.citations}`].filter(Boolean).join(" · ")}</small>
                      <div className="v2-paper-drawer-copy"><b>{t.introLabel}</b><p><MathText>{locale === "zh" ? selectedNetworkNode.paper.summaryZh : selectedNetworkNode.paper.summaryEn}</MathText></p><b>{locale === "zh" ? "路线位置" : "Place in the route"}</b><p><MathText>{locale === "zh" ? selectedNetworkNode.paper.rationaleZh : selectedNetworkNode.paper.rationaleEn}</MathText></p></div>
                      {selectedNetworkNode.external && <div className="v2-paper-candidate-decision"><span>{networkCandidateFitLabel(selectedNetworkNode.external.score, locale)} · {locale === "zh" ? `${currentOriginEvidenceCount(selectedNetworkNode.external, effectiveNetworkOriginCanonicalIds)} 个当前起点有独立关系证据` : `${currentOriginEvidenceCount(selectedNetworkNode.external, effectiveNetworkOriginCanonicalIds)} active origin(s) with independent relation evidence`}</span><div><button type="button" disabled={researchNetworkDecisions[selectedNetworkNode.external.canonicalId] === "saving" || researchNetworkDecisions[selectedNetworkNode.external.canonicalId] === "accepted"} onClick={() => void decideResearchNetworkCandidate(selectedNetworkNode.external!, "accept")}>{researchNetworkDecisions[selectedNetworkNode.external.canonicalId] === "accepted" ? (locale === "zh" ? "已收录" : "Added") : (locale === "zh" ? "收录到地图" : "Add to map")}</button><button type="button" disabled={researchNetworkDecisions[selectedNetworkNode.external.canonicalId] === "saving"} onClick={() => void decideResearchNetworkCandidate(selectedNetworkNode.external!, "dismiss")}>{locale === "zh" ? "忽略" : "Dismiss"}</button></div></div>}
                      {selectedModeNetworkRelations.length > 0 && <div className="v2-paper-drawer-relations"><b>{locale === "zh" ? "关键关系" : "Key relationships"}</b>{selectedModeNetworkRelations.map((edge) => { const outgoingCitation = edge.kind === "citation" && edge.sourcePaperId === selectedNetworkNode.paper.id; const otherId = edge.sourcePaperId === selectedNetworkNode.paper.id ? edge.targetPaperId : edge.sourcePaperId; const other = allNetworkPaperNodes.find((node) => node.paper.id === otherId); if (!other) return null; const relationLabel = edge.kind === "citation" ? outgoingCitation ? (locale === "zh" ? "本论文引用了" : "This paper cites") : (locale === "zh" ? "后续论文引用了本论文" : "Later paper cites this work") : networkRelationLabel(edge, locale); return <button type="button" key={edge.id} onClick={() => changeNetworkFocus(other.paper.id)}><span>{relationLabel} · {networkEvidenceLabel(edge, locale)}</span><strong><MathText inline>{other.paper.title}</MathText></strong><small>{locale === "zh" ? edge.relationshipZh : edge.relationshipEn}</small></button>; })}</div>}
                      {paperNetworkMode === "similarity" && <div className="v2-paper-origin-actions"><button type="button" className={paperNetworkScope === "one-hop" ? "active" : ""} onClick={() => changeNetworkScope(paperNetworkScope === "one-hop" ? "all" : "one-hop")}>{paperNetworkScope === "one-hop" ? (locale === "zh" ? "返回完整图谱" : "Back to full graph") : (locale === "zh" ? "查看可核验一跳" : "View verified one-hop")}</button><button type="button" onClick={() => void generateResearchNetworkFrom(selectedNetworkNode)} disabled={researchNetworkLoading || Boolean(selectedNetworkNode.external && researchNetworkDecisions[selectedNetworkNode.external.canonicalId] !== "accepted")}>{selectedNetworkNode.external && researchNetworkDecisions[selectedNetworkNode.external.canonicalId] !== "accepted" ? (locale === "zh" ? "收录后可生成新图" : "Add before rebuilding") : (locale === "zh" ? "以此生成新图" : "Build new graph from this")}</button><button type="button" onClick={() => addMultiNetworkOrigin(selectedNetworkNode)} disabled={effectiveNetworkOriginIds.includes(selectedNetworkNode.paper.id) || explicitNetworkOriginNodes.length >= 3 || Boolean(selectedNetworkNode.external && researchNetworkDecisions[selectedNetworkNode.external.canonicalId] !== "accepted")}>{effectiveNetworkOriginIds.includes(selectedNetworkNode.paper.id) ? (locale === "zh" ? "已是起点" : "Already an origin") : (locale === "zh" ? "加入联合种子" : "Add as origin")}</button></div>}
                      <footer><a href={selectedNetworkNode.paper.url || (selectedNetworkNode.paper.doi ? "https://doi.org/" + selectedNetworkNode.paper.doi : "#")} target="_blank" rel="noreferrer" onClick={() => recordMapPaperOpen(selectedNetworkNode.track.id)}>{t.openOriginal} ↗</a><button type="button" onClick={() => askAboutNetworkPaper(selectedNetworkNode)}>{locale === "zh" ? "让 Pi 解释" : "Ask Pi"}</button></footer>
                    </aside>}
                  </div>
                  </details>
                  </>}
                </section>}
              </>
            ) : mapReadIssue ? null : <section className="v2-map-empty"><InterfaceIcon name="route" className="pi-state-mark" />
              <h2>{locale === "zh" ? "还没有研究路线" : "No research routes yet"}</h2>
              <p>{locale === "zh" ? "从一个研究问题开始，也可以按当前研究空间生成路线。" : "Start from a research question or generate routes for this workspace."}</p>
              <button type="button" onClick={() => navigatePrimary("today")}>{locale === "zh" ? "从研究问题开始" : "Start with a question"}</button>
              {!demo && <button type="button" disabled={Boolean(mapAction)} onClick={() => void organizeResearchRoutes("initialize")}>{mapAction === "initialize" ? (locale === "zh" ? "正在生成…" : "Generating…") : (locale === "zh" ? "生成研究路线" : "Generate research routes")}</button>}
            </section>}
            </section>
          </main>
        )}
    </>
  );
}

export function ResearchAppThreadDetailView({ ctx }: { ctx: ResearchAppController }) {
  const { activeResearchTask, activeSpace, askAboutResearchRoute, assessResearchProblem, collectFromLibrary, confirmResearchProblem, curateResearchTrackPaperNode, decideResearchRouteEvolution, demo, draftResearchProblem, executeResearchProblemAction, expandResearchTrack, exploreRoutePaper, historyPapers, locale, mapAction, materialLocation, navigatePrimary, openRouteLearningPath, openRoutePaper, openThread, openWorkbook, paperReturnView, proposeResearchRouteEvolution, refreshDirectionIntelligence, refreshResearchSynthesis, researchMap, researchProblemAction, researchProblemError, researchProblemLoading, researchProblemState, researchRouteTab, researchSynthesis, researchSynthesisError, researchSynthesisLoading, resumeRouteComparison, routeComparison, routeFocus, routeMaterialRelationIds, routeMaterialsKey, routeSelection, savedRouteJudgment, scanResearchProblemGap, scanResearchRouteGap, selectedThread, selectedThreadChanges, setMaterialLocation, setResearchDirectionMonitoring, setResearchDirectionRole, setResearchRouteTab, updateResearchProblemAction, updateWorkspaceHash, user, view, workbookReturnView } = ctx;
  return (
    <>
        {(view === "thread-detail" || view === "paper-detail" && paperReturnView === "thread-detail" || view === "workbook" && workbookReturnView === "thread-detail" || view === "paper-detail" && paperReturnView === "workbook" && workbookReturnView === "thread-detail") && (
          <main hidden={view !== "thread-detail"} className="v2-page v2-detail-page v2-map-detail v2-route-workspace">
            <button className="v2-back" type="button" onClick={() => navigatePrimary("threads")}>← {locale === "zh" ? "返回路线列表" : "Back to research routes"}</button>
            {selectedThread ? <>
              <header className="v2-route-workspace-head">
                <p className="v2-kicker">{defaultSpaceName(activeSpace.name, locale)}</p>
                <h1><MathText inline>{locale==="zh"?selectedThread.titleZh:selectedThread.titleEn}</MathText></h1>
                {(locale==="zh"?selectedThread.summaryZh:selectedThread.summaryEn)&&
                  <p className="pi-route-scope"><MathText inline>{locale==="zh"?selectedThread.summaryZh:selectedThread.summaryEn}</MathText></p>}
              </header>

              <DeferredWorkspacePanel locale={locale}>
                <RouteStart key={selectedThread.id} task={routeComparison} selection={routeSelection} locale={locale}
                  question={researchProblemState?.problem?.status==="active"?researchProblemState.problem.question:undefined}
                  taskTitle={activeResearchTask?locale==="zh"?activeResearchTask.titleZh:activeResearchTask.titleEn:undefined}
                  onMaterials={()=>{
                    if(researchRouteTab!=="evidence")setResearchRouteTab("evidence");
                    requestAnimationFrame(()=>requestAnimationFrame(()=>document.querySelector<HTMLInputElement>(".pi-materials-search input")?.focus()));
                  }}
                  onTasks={()=>{
                    if(researchRouteTab!=="problem"||routeFocus!=="tasks"){
                      setResearchRouteTab("problem","tasks");
                    }else if(!focusWorkspaceSection("#route-current-research-action")){
                      focusWorkspaceSection("#route-research-actions");
                    }
                  }}
                  onCompare={context=>openWorkbook(selectedThread.id,context)}
                  onResume={(id,check)=>resumeRouteComparison(selectedThread.id,id,check)}/>
              </DeferredWorkspacePanel>
              <nav className="v2-route-workspace-tabs pi-route-navigation" aria-label={locale === "zh" ? "路线工作台" : "Route workspace"}>
                {(["evidence","problem"] as const).map(tab=><button type="button" aria-current={researchRouteTab===tab?"page":undefined}
                  className={researchRouteTab===tab?"active":""} key={tab} onClick={()=>{if(researchRouteTab!==tab)setResearchRouteTab(tab);}}>
                  <strong>{tab==="evidence"?(locale==="zh"?"材料":"Materials"):(locale==="zh"?"结论":"Findings")}</strong>
                </button>)}
              </nav>
              {researchRouteTab==="problem"&&<section className="v2-route-workspace-panel pi-route-saved-judgment" aria-labelledby="route-findings-title">
                <h2 id="route-findings-title">{locale==="zh"?"研究结论":"Findings"}</h2>
                {savedRouteJudgment?.decision?<div className="pi-route-verdict">
                  <p><MathText>{savedRouteJudgment.decision}</MathText></p>
                  {savedRouteJudgment.unresolved&&<div><h3>{locale==="zh"?"还要核查":"To verify"}</h3><p><MathText inline>{savedRouteJudgment.unresolved}</MathText></p></div>}
                  <button type="button" onClick={()=>resumeRouteComparison(selectedThread.id,savedRouteJudgment.id,false)}>{locale==="zh"?"查看论文比较与依据":"View comparison and evidence"}</button>
                </div>:routeComparison.failed?<p role="status">{locale==="zh"?"暂时无法读取已保存的结论。":"Could not load saved findings."}</p>
                  :routeComparison.overview?<div className="pi-route-verdict">
                    <p>{locale==="zh"?"暂无已保存结论。比较 2–3 篇论文并核对依据后，保存的结论会出现在这里。":"Compare 2–3 papers, check the evidence, and save your findings here."}</p>
                    {!routeSelection.value.papers.length&&<button type="button" onClick={()=>setResearchRouteTab("evidence")}>{locale==="zh"?"去材料选论文":"Choose papers from Materials"}</button>}
                  </div>:<p role="status">{locale==="zh"?"正在读取已保存的结论…":"Loading saved findings…"}</p>}
              </section>}
              <details className="pi-route-analysis" hidden={researchRouteTab!=="problem"} key={selectedThread.id}>
                <summary>{locale==="zh"?"研究问题与核查":"Research question and checks"}</summary>
              <div hidden={researchRouteTab !== "problem"}><ResearchProblemWorkbench draftStorageKey={sessionDraftKey(user.userId, activeSpace.id, `problem:${selectedThread.id}`)} key={`${selectedThread.id}:${researchProblemState?.problem?.id || "empty"}:${researchProblemState?.problem?.updatedAt || "pending"}`} state={researchProblemState} synthesis={researchSynthesis} loading={researchProblemLoading} action={researchProblemAction || (mapAction === `problem:${selectedThread.id}` ? "scan-problem" : null)} error={researchProblemError} locale={locale} onSynthesis={() => { setResearchRouteTab("problem"); requestAnimationFrame(() => focusWorkspaceSection(".v2-research-synthesis")); }} onDraft={() => void draftResearchProblem()} onConfirm={(draft) => void confirmResearchProblem(draft)} onAssess={() => void assessResearchProblem()} onScanProblem={() => void scanResearchProblemGap(selectedThread)} onUpdateAction={(actionId, status) => void updateResearchProblemAction(actionId, status)} onExecuteAction={(item) => void executeResearchProblemAction(item)} /></div>
              {researchRouteTab === "problem" && <ResearchSynthesisWorkbench reviewStages={Object.fromEntries(historyPapers.map(p => [p.id, p.qualityStage]))} track={selectedThread} synthesis={researchSynthesis} loading={researchSynthesisLoading} error={researchSynthesisError} locale={locale} onMaterials={() => setResearchRouteTab("evidence")} onPaper={(id) => void openRoutePaper(id)} onRefresh={() => void refreshResearchSynthesis(selectedThread)} onScanGap={() => void scanResearchRouteGap(selectedThread)} onExplain={() => askAboutResearchRoute(selectedThread, "gap")} />}
              </details>

              {researchRouteTab === "evidence" && <section className="v2-route-workspace-panel v2-route-evidence-panel pi-route-material-workbench" role="tabpanel">
                <header><h2>{locale === "zh" ? "路线材料" : "Route materials"}</h2></header>
                <details className="pi-materials-supplement" key={activeSpace.id+":"+selectedThread.id} open={Boolean(materialLocation.materialSearch)}
                  onToggle={event=>{
                    const value=event.currentTarget.open?true:undefined;
                    if(value===materialLocation.materialSearch||view!=="thread-detail")return;
                    setMaterialLocation(current=>({...current,materialSearch:value}));
                    updateWorkspaceHash({materialSearch:value},"replace");
                    writeSessionDraft(routeMaterialsKey(selectedThread.id),"",window.location.hash);
                  }}>
                  <summary>{locale === "zh" ? "查找更多论文" : "Find more papers"}</summary>
                  <div className="pi-materials-supplement-body">
                    <form className="pi-route-paper-search" action="https://arxiv.org/search/" method="get" target="_blank" rel="noopener noreferrer">
                      <label>{locale==="zh"?"论文标题或英文关键词":"Title or English keywords"}
                        <input name="query" type="search" required maxLength={250} defaultValue={selectedThread.titleEn||selectedThread.titleZh}/>
                      </label>
                      <input name="searchtype" type="hidden" value="all"/>
                      <button type="submit">{locale==="zh"?"在 arXiv 搜索":"Search arXiv"}</button>
                    </form>
                    {selectedThread.intelligence?.nextSearchQuery&&<details className="v2-gap-query">
                      <summary>{locale==="zh"?"按证据缺口检索":"Search for missing evidence"}</summary>
                      <p><MathText>{locale==="zh"?selectedThread.intelligence.evidenceGapZh:selectedThread.intelligence.evidenceGapEn}</MathText></p>
                      <code>{selectedThread.intelligence.nextSearchQuery}</code>
                      {selectedThread.gapDiscovery&&<ResearchGapDiscoveryStatus track={selectedThread} locale={locale}/>}
                      <button type="button" onClick={()=>void scanResearchRouteGap(selectedThread)} disabled={Boolean(mapAction||selectedThread.monitoringStatus==="paused")}>
                        {mapAction==="gap:"+selectedThread.id?(locale==="zh"?"正在检索…":"Searching…"):(locale==="zh"?"检索并送入评估":"Search and queue for review")}
                      </button>
                    </details>}
                  </div>
                </details>
                {view==="thread-detail"&&routeSelection.value.papers.length>0&&<RouteComparisonQuestion
                  key={activeSpace.id+":"+selectedThread.id} locale={locale} selection={routeSelection}/>}
                {routeSelection.value.papers.length>0&&<details className="pi-route-picked">
                  <summary>{locale==="zh"?"查看已选论文":"Review selected papers"} · {routeSelection.value.papers.length}/3</summary>
                  <ul>{routeSelection.value.papers.map(paper=><li key={paper.canonicalId}>
                    <span><MathText inline>{paper.title}</MathText></span>
                    <button type="button" aria-label={(locale==="zh"?"移除 ":"Remove ")+paper.title} onClick={()=>routeSelection.toggle(paper)}>{locale==="zh"?"移除":"Remove"}</button>
                  </li>)}</ul>
                </details>}
                <RouteMaterials key={activeSpace.id+":"+selectedThread.id} spaceId={activeSpace.id} track={selectedThread}
                  locale={locale} selection={routeSelection} location={materialLocation} active={view==="thread-detail"}
                  onLocation={(patch,history)=>{
                    setMaterialLocation(current=>({...current,...patch}));
                    updateWorkspaceHash(patch,history);
                    writeSessionDraft(routeMaterialsKey(selectedThread.id),"",window.location.hash);
                  }}
                  onLibrary={()=>collectFromLibrary(selectedThread.id)}
                  onRead={id=>void openRoutePaper(id)}
                  onRelations={id=>exploreRoutePaper(selectedThread,id)} relationPaperIds={routeMaterialRelationIds}
                  onDeactivate={paper=>void curateResearchTrackPaperNode(selectedThread,paper,"deactivated")} curationBusy={Boolean(mapAction)} demo={demo}/>
                {(selectedThread.deactivatedPapers || []).length > 0 && <details className="v2-route-deactivated-nodes"><summary><span><small>{locale === "zh" ? "保留在审计历史中" : "RETAINED IN AUDIT HISTORY"}</small><strong>{locale === "zh" ? "已停用路线节点" : "Deactivated route nodes"}</strong></span><b>{selectedThread.deactivatedPapers?.length || 0}</b></summary><div>{(selectedThread.deactivatedPapers || []).map((paper) => <article key={paper.id}><header><span>{locale === "zh" ? "不参与路线供稿" : "Excluded from active route supply"}</span><small>{paper.curationUpdatedAt ? formatNotificationTime(paper.curationUpdatedAt, locale) : ""}</small></header><h3><MathText inline>{paper.title}</MathText></h3><p>{locale === "zh" ? paper.curationReasonZh : paper.curationReasonEn}</p><footer><span>{routePaperCurationSourceLabel(paper, locale)} · {(paper.curationEvidence || []).length} {locale === "zh" ? "条审计证据" : "audit signals"}</span><button type="button" disabled={Boolean(mapAction)} onClick={() => void curateResearchTrackPaperNode(selectedThread, paper, "active")}>{mapAction === `curate:${paper.id}` ? "…" : (locale === "zh" ? "恢复节点" : "Restore node")}</button></footer></article>)}</div></details>}
              </section>}

              {researchRouteTab==="problem"&&<section className="v2-route-workspace-panel pi-route-follow-up" id="route-follow-up">
                <h2>{locale==="zh"?"后续研究":"Follow-up work"}</h2>
                <div className="pi-study-path-links">
                  <button type="button" id="route-reading-link" onClick={() => openRouteLearningPath(selectedThread)}>{locale === "zh" ? "补充基础阅读" : "Build foundations with reading"}</button>
                </div>
                {selectedThreadChanges.length > 0 && <section className="v2-route-change-log"><header><strong>{locale === "zh" ? "最近确认的变化" : "Recent confirmed changes"}</strong><span>{selectedThreadChanges.length}</span></header>{selectedThreadChanges.map((change) => <article key={change.id}><InterfaceIcon name={routeChangeKindLabel(change.kind).symbol} /><div><small>{formatNotificationTime(change.createdAt, locale)}</small><strong><MathText inline>{change.kind === "new_evidence" ? change.paperTitle : (locale === "zh" ? change.titleZh : change.titleEn)}</MathText></strong><p><MathText>{locale === "zh" ? change.summaryZh : change.summaryEn}</MathText></p></div></article>)}</section>}
              </section>}

              <details className="pi-route-connections"><summary>{locale === "zh" ? "相关研究路线" : "Related research routes"}<span>{locale === "zh" ? "方向联系与延伸阅读" : "Connections and further reading"}</span></summary><DeferredWorkspacePanel locale={locale}><RouteReferenceViews selectedTrack={selectedThread} mode="connections" tracks={researchMap.tracks} edges={researchMap.edges} locale={locale} onPaper={id => void openRoutePaper(id)} onMaterials={track => openThread(track, "evidence")} /></DeferredWorkspacePanel></details>
              <RouteManagementDrawer key={`${selectedThread.id}:${routeManagementNeedsAttention(selectedThread) ? "attention" : "quiet"}`} track={selectedThread} locale={locale}>
                <ResearchMaintenance key={activeSpace.id+selectedThread.id} spaceId={activeSpace.id} trackId={selectedThread.id} locale={locale} />
                <section className={`v2-route-role-strip ${selectedThread.userRole} ${selectedThread.monitoringStatus}`}><div><small>{locale === "zh" ? "当前定位" : "CURRENT ROLE"}</small><strong>{directionRoleLabel(selectedThread.userRole, locale)}</strong><p>{locale === "zh" ? "定位会改变后续扫描预算和路线优先级；暂停只停止新发现，不清除任何历史。" : "This role changes future discovery budget and priority; pausing only stops new discovery and clears no history."}</p></div><div className="v2-direction-role-control" role="group" aria-label={locale === "zh" ? "设置方向定位" : "Set direction role"}>{(["core", "support", "explore"] as ResearchDirectionRole[]).map((role) => <button type="button" className={selectedThread.userRole === role ? "active" : ""} key={role} onClick={() => void setResearchDirectionRole(selectedThread, role)} disabled={Boolean(mapAction)}>{directionRoleLabel(role, locale)}</button>)}<button type="button" className={`monitor-toggle ${selectedThread.monitoringStatus}`} onClick={() => void setResearchDirectionMonitoring(selectedThread, selectedThread.monitoringStatus === "paused" ? "active" : "paused")} disabled={Boolean(mapAction)}>{mapAction === `monitoring:${selectedThread.id}` ? "…" : selectedThread.monitoringStatus === "paused" ? (locale === "zh" ? "恢复路线" : "Resume route") : (locale === "zh" ? "暂停路线" : "Pause route")}</button></div><dl><div><dt>{locale === "zh" ? "研究深度" : "Depth"}</dt><dd>{selectedThread.depthScore}</dd></div><div><dt>{locale === "zh" ? "辅助价值" : "Support"}</dt><dd>{selectedThread.supportScore}</dd></div><div><dt>{locale === "zh" ? "近期证据" : "Recent"}</dt><dd>{selectedThread.recentPaperCount}</dd></div></dl></section>
                <div className="v2-route-management-actions"><button type="button" onClick={() => askAboutResearchRoute(selectedThread)}>{locale === "zh" ? "让 Pi 解释这条路线" : "Ask Pi about this route"}</button><button type="button" onClick={() => void expandResearchTrack(selectedThread)} disabled={Boolean(mapAction || selectedThread.monitoringStatus === "paused")}>{mapAction === selectedThread.id ? (locale === "zh" ? "正在补充…" : "Filling…") : selectedThread.monitoringStatus === "paused" ? (locale === "zh" ? "已暂停自动发现" : "Automatic discovery paused") : ["queued", "retryable", "empty", "failed"].includes(selectedThread.buildStatus) ? (locale === "zh" ? "重试补充这条路线" : "Retry this route") : selectedThread.buildStatus === "partial" ? (locale === "zh" ? "补全这条路线" : "Complete this route") : (locale === "zh" ? "继续填充这条路线" : "Continue this route")} ＋</button></div>
                {!selectedThread.intelligence?.nextSearchQuery&&selectedThread.papers.length>0&&
                  <button type="button" disabled={Boolean(mapAction||selectedThread.monitoringStatus==="paused")} onClick={()=>void refreshDirectionIntelligence(selectedThread)}>
                    {locale==="zh"?"更新定向检索建议":"Refresh targeted search suggestions"}
                  </button>}
                <RouteDiscoveryLoop track={selectedThread} locale={locale} />
                <DeferredWorkspacePanel locale={locale}><RouteEvolutionWorkbench track={selectedThread} locale={locale} action={mapAction} formatNotificationTime={formatNotificationTime} onPropose={() => void proposeResearchRouteEvolution(selectedThread)} onDecision={(revisionId, decision) => void decideResearchRouteEvolution(selectedThread, revisionId, decision)} /></DeferredWorkspacePanel>
              </RouteManagementDrawer>
            </> : <section className="v2-map-loading"><InterfaceIcon name="loading" className="pi-state-mark" /><div><strong>{locale === "zh" ? "正在载入研究路线" : "Loading the research route"}</strong></div></section>}
          </main>
        )}
    </>
  );
}

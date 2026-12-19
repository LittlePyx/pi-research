"use client";
import { PaperPanelNavigation } from "./paper-panel-navigation";
import { RecommendationMemoryLink } from "./recommendation-memory-link";
import { ResearchPreferencesPanel } from "./research-preferences-panel";
import { MemoryResume } from "./memory-resume";
import { DraftRecovery } from "./draft-recovery";
import { workspaceHash } from "../../lib/workspace-navigation";
import { lazy } from "react";
import Image from "next/image";
import { MathText } from "./math-text";
import { InterfaceIcon } from "./interface-icon";
import { LearningGoalPlanner, LearningPathHeader } from "./learning-goal-planner";
import { LearningStageNavigation } from "./learning-stage-navigation";
import { LearningStageWorkspace } from "./learning-stage-workspace";
import { LearningSessionEntry } from "./learning-session-entry";
import { canChangeLearningStep } from "../../lib/learning-browse";
import { learningPathResultMessage, learningResourcePaperId, type LearningPathStep } from "../../lib/learning-path";
import { archiveQualityStagePresentation, isRecommendationQualityStage } from "../../lib/discovery-archive-semantics.mjs";
import { learningEvidenceLabel, learningResourceSignals, learningTime, readingStatusLabel } from "../../lib/research-workspace-presentation";
import type { MonitorPaper } from "./research-app-types";
import { DeferredWorkspacePanel, formatPaperDate, RouteImpactNote, RecommendationVerificationBadge, recommendationAuditPhaseLabel, recommendationTierLabel, readDepthLabel, displayQualityScore } from "./research-app-support";
const PaperReadingContent = lazy(() => import("./paper-reading-content").then(module => ({ default: module.PaperReadingContent })));
const PaperEvidenceCitation = lazy(() => import("./paper-reading-content").then(module => ({ default: module.PaperEvidenceCitation })));
const PaperFigure = lazy(() => import("./paper-figure").then(module => ({ default: module.PaperFigure })));
const ReadingCalendar = lazy(() => import("./reading-calendar").then(module => ({ default: module.ReadingCalendar })));
const ResearchMemoryNotebook = lazy(() => import("./research-memory-notebook").then(module => ({ default: module.ResearchMemoryNotebook })));
const ResearchStart = lazy(() => import("./research-start").then(module => ({ default: module.ResearchStart })));
import type { ResearchAppController } from "./use-research-app-controller";

export function ResearchAppLearnView({ ctx }: { ctx: ResearchAppController }) {
  const { activeLearningError, activeLearningLoading, activeLearningPathDirectionMismatch, activeLearningState, activeLearningStep, activeLearningTargetTrack, activeSpace, comparisonPractice, currentLearningStep, generateLearningPath, learningAction, learningBrowseScope, learningPlannerOpen, learningScopeDirty, learningTarget, learningTargetTrackId, learningTask, locale, navigate, openLearningResource, openRoutePaper, openWorkbook, openingLearningResourceId, paperReturnView, readableLearningStep, researchMap, routeLearningOrigin, setLearningBrowseSelection, setLearningPlannerOpen, setLearningReloadNonce, t, updateLearningStep, view, workbookReturnView, workbookTrackId } = ctx;
  return (
    <>
        {(view === "learn" || view === "paper-detail" && paperReturnView === "learn" || view === "workbook" && workbookReturnView === "learn" || view === "paper-detail" && paperReturnView === "workbook" && workbookReturnView === "learn") && (
          <main hidden={view !== "learn" || Boolean(comparisonPractice)} className="v2-page v2-learn-page">
            <header className="v2-page-head"><div><h1>{t.learnTitle}</h1><p className="pi-page-purpose">{locale === "zh" ? "确定学习目标，按阶段阅读与练习，完成后再推进下一步。" : "Set your goal, work through reading and exercises, then move to the next stage."}</p></div></header>
            {routeLearningOrigin&&<a className="v2-back" href={routeLearningOrigin}>{locale==="zh"?"返回路线工作台":"Back to route workspace"}</a>}
            {activeLearningState.path?.targetTrackId && <div className="pi-study-path-links">{!routeLearningOrigin&&<a href={workspaceHash({view:"thread-detail",id:activeLearningState.path.targetTrackId,tab:"problem",space:activeSpace.id})}>{locale==="zh"?"返回所属研究路线":"Back to research route"}</a>}<button type="button" onClick={() => openWorkbook(activeLearningState.path!.targetTrackId!)}>{locale === "zh" ? "比较论文与学习练习" : "Paper comparison & exercise"}</button></div>}
            {activeLearningStep && <LearningSessionEntry step={activeLearningStep} locale={locale} openingId={openingLearningResourceId} onOpen={resource => void openLearningResource(resource)} />}
            <LearningGoalPlanner onRead={id => void openRoutePaper(id, "learn")} key={`${activeSpace.id}:${activeLearningState.path?.id || "new"}:${learningTargetTrackId || "custom"}:${learningTarget}:${JSON.stringify(learningTask || null)}`} spaceId={activeSpace.id} tracks={learningTargetTrackId && !researchMap.tracks.some(t => t.id === learningTargetTrackId) ? [...researchMap.tracks, {id:learningTargetTrackId,titleZh:learningTarget,titleEn:learningTarget}] : researchMap.tracks} target={learningTarget} trackId={learningTargetTrackId} path={activeLearningState.path} taskContext={learningTask?.spaceId === activeSpace.id ? learningTask : undefined} locale={locale} open={learningPlannerOpen || !activeLearningState.path || activeLearningPathDirectionMismatch} onOpen={setLearningPlannerOpen} onCommit={id => generateLearningPath(undefined, undefined, id)} busy={Boolean(learningAction) || activeLearningLoading} />
            {activeLearningLoading ? <section className="v2-learning-loading" role="status"><InterfaceIcon name="loading" className="pi-state-mark" /><div><strong>{locale === "zh" ? "正在载入学习路径" : "Loading the learning path"}</strong><i><b /></i></div></section> : activeLearningError && !activeLearningState.path ? <div className="v2-learning-empty error" role="alert"><InterfaceIcon name="warning" className="pi-state-mark" /><h2>{locale === "zh" ? "学习路径载入失败" : "Learning path failed to load"}</h2><p>{activeLearningError}</p><button type="button" onClick={() => setLearningReloadNonce((current) => current + 1)}>{locale === "zh" ? "重新载入" : "Retry"} →</button></div> : activeLearningState.path ? (
              <section className="v2-learning-path">
                {activeLearningState.path.model === "evidence-structure-v1" && <p role="status">{learningPathResultMessage(activeLearningState.path, locale)} <button type="button" disabled={Boolean(learningAction)} onClick={() => setLearningPlannerOpen(true)}>{locale === "zh" ? "重试规划" : "Retry planning"}</button></p>}
                {activeLearningPathDirectionMismatch && <div className="v2-reading-order-warning direction" role="status"><span>↔</span><p><MathText>{!learningTargetTrackId && learningScopeDirty ? (locale === "zh" ? `下面的旧路径限定于“${activeLearningState.path.target}”；你已切换为从全空间论文中规划。重新规划前，旧进度不会被冒充为全空间结果。` : `The saved path below is scoped to “${activeLearningState.path.target}”; you have switched to planning from the full workspace. Existing progress will not be presented as a workspace-wide result before replanning.`) : (locale === "zh" ? `下面是此前保存的“${activeLearningState.path.target}”路径；你现在准备规划“${activeLearningTargetTrack?.titleZh || learningTarget}”。点击重新规划前，旧进度不会被冒充为当前范围。` : `The path below was saved for “${activeLearningState.path.target}”; you are now preparing “${activeLearningTargetTrack?.titleEn || learningTarget}”. Existing progress will not be presented as the selected scope before replanning.`)}</MathText></p><button type="button" disabled={Boolean(learningAction)} onClick={() => setLearningPlannerOpen(true)}>{learningTargetTrackId ? (locale === "zh" ? "按当前方向重新规划" : "Replan this direction") : (locale === "zh" ? "按全空间重新规划" : "Replan across the workspace")}</button></div>}
                {activeLearningError && <div className="v2-reading-order-warning" role="status"><span>!</span><p>{locale === "zh" ? "上次更新没有完成；下面仍是当前空间中已保存的版本。" : "The last update did not finish; the saved version for this space remains below."} {activeLearningError}</p><button type="button" onClick={() => setLearningReloadNonce((current) => current + 1)}>{locale === "zh" ? "重新载入" : "Reload"}</button></div>}

                <LearningPathHeader path={activeLearningState.path} locale={locale} busy={Boolean(learningAction)} onAdjust={() => { setLearningPlannerOpen(true); document.getElementById("learning-goal-planner")?.scrollIntoView({ behavior: "smooth", block: "start" }); }} onRefresh={() => void generateLearningPath(activeLearningState.path!.target, activeLearningState.path!.targetTrackId)} />
                <div className="pi-study-layout">
                <LearningStageNavigation steps={activeLearningState.path.steps} selectedId={activeLearningStep?.id} currentId={currentLearningStep?.id} locale={locale} label={learningEvidenceLabel} onSelect={(stepId) => { setLearningBrowseSelection({ scope: learningBrowseScope, stepId }); navigate("learn", workbookTrackId, { step: stepId, path: activeLearningState.path?.id }, true); }} />
                <div className="pi-study-session">
                {readableLearningStep && <aside className="pi-study-available"><strong>{locale === "zh" ? "当前阶段的材料还在准备，可以先浏览已有阅读" : "This stage is waiting for materials; another reading is available"}</strong><button type="button" onClick={() => { setLearningBrowseSelection({ scope: learningBrowseScope, stepId: readableLearningStep.id }); navigate("learn", workbookTrackId, { step: readableLearningStep.id, path: activeLearningState.path?.id }, true); }}><MathText inline>{locale === "zh" ? readableLearningStep.titleZh : readableLearningStep.titleEn}</MathText> →</button></aside>}
                {activeLearningStep && currentLearningStep && activeLearningStep.id !== currentLearningStep.id && <p className="pi-learning-browse-note">{locale === "zh" ? "查看本阶段材料，不改变学习进度。" : "Browsing these materials does not change your progress."}<button type="button" onClick={() => { setLearningBrowseSelection(null); navigate("learn", workbookTrackId, { step: undefined, path: undefined }, true); }}>{locale === "zh" ? "返回当前进度" : "Back to current progress"}</button></p>}
                {activeLearningStep && <LearningStageWorkspace step={activeLearningStep} locale={locale} openingId={openingLearningResourceId} onOpen={resource => void openLearningResource(resource)} signals={learningResourceSignals} canComplete={canChangeLearningStep(activeLearningStep, currentLearningStep)} busy={Boolean(learningAction)} onComplete={() => void updateLearningStep(activeLearningStep)} duration={learningTime(activeLearningStep.estimatedMinutes, locale)} />}
                </div></div>
              </section>
            ) : <section className="v2-learning-empty"><InterfaceIcon name="reading" className="pi-state-mark" /><h2>{locale === "zh" ? "还没有学习路径" : "No learning path yet"}</h2><p>{locale === "zh" ? "输入研究方向，生成分阶段阅读计划。缺少可靠论文的阶段会保留为空。" : "Enter a direction to build a staged reading plan. Stages without reliable papers remain empty."}</p></section>}
          </main>
        )}
    </>
  );
}

export function ResearchAppMemoryView({ ctx }: { ctx: ResearchAppController }) {
  const { activeSpace, changeMemoryLocation, confirmedProfile, demo, locale, memoryRouteError, memorySection, memoryView, monitor, navigate, openResearchImport, openRoutePaper, openSourceSettings, researchMap, selectMemorySection, setAskOpen, setMemoryRouteRetry, setQuestion, setSpaceDialog, t, updateMemorySignal, view } = ctx;
  return (
    <>
        {view === "memory" && (
          <main className="v2-page pi-memory-workspace">
            <section className="v2-page-head"><div><h1>{locale === "zh" ? "研究记忆" : "Research memory"}</h1><p className="pi-page-purpose">{locale === "zh" ? "让每一次阅读，成为下一次发现的线索。" : "Let every reading guide your next discovery."}</p></div><div className="pi-memory-tools"><button type="button" onClick={openResearchImport}>{locale === "zh" ? "补充资料" : "Add context"}</button><button type="button" onClick={openSourceSettings} disabled={!monitor?.preferences}>{locale === "zh" ? "关注来源" : "Sources"}</button></div></section>
            <nav className="pi-memory-nav" aria-label={locale==="zh"?"研究记忆分类":"Research memory sections"}>
              {([
                ["comparisons","比较记录","Saved comparisons"],["reading","阅读笔记","Reading notes"],
                ["insights","笔记整理","Insights"],["preferences","研究偏向","Research interests"],
              ] as const).map(([section,zhLabel,enLabel])=><button type="button" key={section}
                aria-current={memorySection===section?"page":undefined}
                onClick={()=>selectMemorySection(section)}>{locale==="zh"?zhLabel:enLabel}</button>)}
            </nav>

            {memorySection !== "preferences" && memoryRouteError && <p role="alert">{locale === "zh" ? "路线关联暂未载入，笔记仍可阅读。" : "Route links are unavailable; your notes remain accessible."}<button onClick={() => setMemoryRouteRetry(n => n + 1)}>{locale === "zh" ? "重试" : "Retry"}</button></p>}
            {memorySection === "comparisons" && <MemoryResume key={activeSpace.id} spaceId={activeSpace.id} locale={locale} routes={researchMap.tracks.map(track => ({ id:track.id,title:locale === "zh" ? track.titleZh : track.titleEn }))} location={memoryView} onLocationChange={changeMemoryLocation} />}
            {(memorySection === "reading" || memorySection === "insights") && <DeferredWorkspacePanel locale={locale}><ResearchMemoryNotebook key={`${activeSpace.id}:${memorySection}`} routes={researchMap.tracks.map(track => ({title:locale === "zh" ? track.titleZh : track.titleEn,paperIds:track.papers.map(paper => paper.id)}))} mode={memorySection === "reading" ? "notes" : "insights"} spaceId={activeSpace.id} locale={locale} onOpenPaper={id => void openRoutePaper(id, "memory")} onLibrary={() => navigate("library")} onQuestion={(title, followup) => { setQuestion(locale === "zh" ? `基于论文“${title}”的阅读笔记，我想继续研究：${followup}。请区分已有依据和待验证假设。` : `From my reading note on “${title}”, explore: ${followup}. Separate evidence from hypotheses.`); setAskOpen(true); }} /></DeferredWorkspacePanel>}
            {memorySection === "reading" && <details className="pi-memory-calendar"><summary>{locale === "zh" ? "按日期回看阅读" : "Browse reading dates"}</summary><DeferredWorkspacePanel locale={locale}><ReadingCalendar key={`memory-calendar:${activeSpace.id}`} spaceId={activeSpace.id} locale={locale} onPaper={id => void openRoutePaper(id, "memory")} /></DeferredWorkspacePanel></details>}
            {memorySection === "insights" && confirmedProfile && <section className="pi-memory-profile">
              <header><h2>{locale === "zh" ? "从研究资料中积累" : "Insights from your materials"}</h2><p>{locale === "zh" ? "来自你确认过的资料画像。下列内容是 Pi 的归纳，依据可逐条核对。" : "Pi’s interpretation of the material profile you confirmed. Check the source context for each item."}</p><button type="button" onClick={openResearchImport}>{locale === "zh" ? "补充研究资料" : "Add research materials"} →</button></header>
              {confirmedProfile ? <>
                {([{title: locale === "zh" ? "知识与方法" : "Knowledge and methods", items: confirmedProfile.knowledge}, {title: locale === "zh" ? "继续研究的问题" : "Questions to pursue", items: confirmedProfile.openQuestions}]).map(group => <section className="pi-memory-profile-group" key={group.title}><h3><MathText inline>{group.title}</MathText></h3>{group.items.length ? group.items.map((item, index) => <article key={index}><h4>{locale === "zh" ? item.labelZh : item.labelEn}</h4><p>{locale === "zh" ? item.evidenceZh : item.evidenceEn}</p></article>) : <p>{locale === "zh" ? "后续确认的资料会在这里形成积累。" : "Insights from future confirmed materials will appear here."}</p>}</section>)}
                {confirmedProfile.researchOpportunities.length > 0 && <section className="pi-memory-profile-group"><h3>{locale === "zh" ? "可探索的方向" : "Directions to explore"}</h3><p>{locale === "zh" ? "Pi 提出的研究建议，需要进一步验证。" : "Suggestions from Pi for further investigation."}</p>{confirmedProfile.researchOpportunities.map((item, index) => <article key={index}><h4><MathText inline>{locale === "zh" ? item.titleZh : item.titleEn}</MathText></h4><p><MathText>{locale === "zh" ? item.rationaleZh : item.rationaleEn}</MathText></p><ul>{(locale === "zh" ? item.startingPointsZh : item.startingPointsEn).map(point => <li key={point}>{point}</li>)}</ul>{item.evidenceFiles.length > 0 && <small>{locale === "zh" ? "资料来源：" : "Sources: "}{item.evidenceFiles.join(" · ")}</small>}</article>)}</section>}
              {confirmedProfile && <section className="pi-memory-profile-group"><h3>{locale === "zh" ? "关注的研究主题" : "Research interests"}</h3>{[...confirmedProfile.subdirections, ...confirmedProfile.interests].map((item, index) => <article key={index}><h4>{locale === "zh" ? item.labelZh : item.labelEn}</h4><p>{locale === "zh" ? item.evidenceZh : item.evidenceEn}</p></article>)}</section>}
                <section className="pi-memory-profile-group"><h3>{locale === "zh" ? "画像资料来源" : "Profile sources"}</h3>{confirmedProfile.sourceAssessments.map((source, index) => <article key={index}><h4>{source.fileName}</h4><small>{source.used ? (locale === "zh" ? "用于当前画像" : "Used in this profile") : (locale === "zh" ? "未用于当前画像" : "Not used in this profile")}</small><p><MathText>{locale === "zh" ? source.reasonZh : source.reasonEn}</MathText></p></article>)}</section>
              </> : <p className="pi-memory-empty">{locale === "zh" ? "可以导入已有论文、项目或研究记录，确认后用于整理研究背景。" : "Import papers, projects or research notes and confirm the extracted context."}</p>}
            </section>}
            {memorySection === "preferences" && <div className="pi-memory-preferences">
<ResearchPreferencesPanel key={activeSpace.id} spaceId={activeSpace.id} locale={locale} demo={demo} onToggle={updateMemorySignal} onRecords={() => selectMemorySection('reading')} onPaper={id => void openRoutePaper(id, "memory")} />
              <p className="pi-memory-scope">{locale === "zh" ? "这些记录仅用于当前研究空间。" : "These records belong to this research space."}<button type="button" onClick={() => setSpaceDialog(true)}>{t.switchSpace} →</button></p>
            </div>}
            <footer className="v2-lab-attribution"><span>{locale === "zh" ? "研究团队" : "Research team"}</span><Image src="/pi-lab-logo.png" width={78} height={25} alt="P&amp;I Lab" /></footer>
          </main>
        )}
    </>
  );
}

export function ResearchAppPaperDetailView({ ctx }: { ctx: ResearchAppController }) {
  const { activeLearningState, activeLearningStep, activeSpace, askAboutMonitorPaper, changePaperPanel, compareFromReading, comparisonPractice, demo, editPaperNote, feedbackBusy, locale, navigate, nextReadingId, noteDraftKey, noteDraftUnavailable, noteSaveError, openLibraryForExploration, openRecommendationMemory, openRoutePaper, overviewParagraph, paperActions, paperDecision, paperDiscoveryLabels, paperFigureSource, paperLimits, paperNoteDraft, paperPanel, paperProblemImpact, paperQuestions, paperReadingFocus, paperReturnView, paperRouteImpact, paperSearchHorizon, paperSourceUrl, paperWhyRead, readingComparisonBusy, readingMemoryAnalyzing, readingSaving, recordPaperEngagement, refreshOpenedPaperReview, requestPaperDecision, returnPaperToInbox, saveFeedback, saved, savedReadingId, selectedMonitorPaper, sharePaperSnapshot, startRecommendedResearch, t, updateOpenedPaperReviewStage, updateReadingProgress, view, workbookPaperFocus } = ctx;
  return (
    <>
        {view === "paper-detail" && selectedMonitorPaper && (
          <main className="v2-page v2-paper-detail pi-paper-workspace">
            <button className="v2-back" type="button" onClick={() => navigate(paperReturnView)}>← {paperReturnView === "thread-detail" ? (locale === "zh" ? "返回原路线" : "Return to original route") : paperReturnView === "workbook" ? (locale === "zh" ? "返回原比较项与学习任务" : "Return to comparison and learning task") : paperReturnView === "memory" ? t.memory : paperReturnView === "threads" ? t.threads : paperReturnView === "learn" ? (comparisonPractice?(locale === "zh" ? "返回原核查任务" : "Return to original check"):t.learn) : paperReturnView === "library" ? t.library : t.paperBack}</button>
            {(paperReturnView === "workbook"||paperReturnView==="learn"&&Boolean(comparisonPractice)) && <p className="pi-workbook-error"><strong>{locale === "zh" ? "当前核查：" : "Current check: "}</strong><MathText>{workbookPaperFocus}</MathText></p>}
            {['thread-detail','today'].includes(paperReturnView)&&workbookPaperFocus&&<aside className="pi-paper-study-context"><details><summary><strong>{locale==='zh'?'当前研究问题':'Current research question'}</strong><span>{workbookPaperFocus}</span></summary><p><MathText inline>{workbookPaperFocus}</MathText></p></details><button type="button" disabled={readingComparisonBusy} onClick={()=>void compareFromReading()}>{readingComparisonBusy?(locale==='zh'?'正在核对材料…':'Checking sources…'):(locale==='zh'?'选择论文开始比较':'Choose papers to compare')} →</button></aside>}
            <section className="v2-paper-head"><div className="v2-paper-top"><span className={`v2-tier-badge ${selectedMonitorPaper.qualityStage === "recommended" ? selectedMonitorPaper.recommendationTier || "browse" : selectedMonitorPaper.qualityStage === "reviewing" ? "reserve" : "browse"}`}>{selectedMonitorPaper.qualityStage === "recommended" ? recommendationTierLabel(selectedMonitorPaper.recommendationTier || "browse", locale) : selectedMonitorPaper.qualityStage === "reviewing" ? recommendationAuditPhaseLabel(selectedMonitorPaper, locale) : archiveQualityStagePresentation(selectedMonitorPaper.qualityStage, locale).label}</span>{isRecommendationQualityStage(selectedMonitorPaper.qualityStage) && <span>{readDepthLabel(selectedMonitorPaper.readDepth || "focused", locale)} · {selectedMonitorPaper.readMinutes || 15} min</span>}</div><h1><MathText inline>{selectedMonitorPaper.title}</MathText></h1><p>{selectedMonitorPaper.authors}</p><small>{selectedMonitorPaper.venue} · {formatPaperDate(selectedMonitorPaper.publishedAt, locale)}</small></section>
            {paperReturnView === "learn" && activeLearningState.path && (() => {
              const steps = activeLearningState.path.steps;
              const belongs = (step: LearningPathStep) => [...step.resources, ...(step.supplementaryResources || [])].some(resource => learningResourcePaperId(resource) === selectedMonitorPaper.id);
              const step = (activeLearningStep && belongs(activeLearningStep) ? activeLearningStep : steps.find(belongs));
              if (!step) return null;
              const focus = step.guidanceStatus === "grounded" && step.resources.some(resource => learningResourcePaperId(resource) === selectedMonitorPaper.id) ? (locale === "zh" ? step.readFocusZh : step.readFocusEn) : "";
              return <aside className="pi-paper-study-context"><span>{activeLearningState.path.target} / <MathText inline>{locale === "zh" ? step.titleZh : step.titleEn}</MathText></span>{focus && <p><strong>{locale === "zh" ? "本次阅读重点：" : "Reading focus: "}</strong><MathText inline>{focus}</MathText></p>}<button type="button" onClick={() => navigate("learn")}>{locale === "zh" ? "返回学习阶段" : "Return to stage"} →</button></aside>;
            })()}
            <div className="pi-paper-toolbar"><PaperPanelNavigation locale={locale} value={paperPanel} onChange={changePaperPanel}/><div className="v2-paper-primary-actions"><a className="v2-original-link" href={paperSourceUrl || "#"} target="_blank" rel="noreferrer" onClick={() => recordPaperEngagement(selectedMonitorPaper, "original_click", { context: "paper_detail" })}>{t.openOriginal} ↗</a><button type="button" className="pi-paper-bookmark" aria-label={t.save} aria-pressed={Boolean(saved[activeSpace.id + ":" + selectedMonitorPaper.id] ?? selectedMonitorPaper.saved)} title={(saved[activeSpace.id + ":" + selectedMonitorPaper.id] ?? selectedMonitorPaper.saved) ? (locale === "zh" ? "取消收藏" : "Remove bookmark") : t.save} disabled={feedbackBusy} onClick={() => saveFeedback(selectedMonitorPaper, "save")}><InterfaceIcon name="bookmark" /></button><details className="v2-paper-more-actions" key={selectedMonitorPaper.id} {...paperActions.details}><summary aria-label={locale === "zh" ? "更多操作" : "More actions"} title={locale === "zh" ? "更多操作" : "More actions"}><InterfaceIcon name="more" /></summary><div className="pi-action-list">{selectedMonitorPaper.feedback && <button disabled={feedbackBusy} type="button" onClick={() => { paperActions.close(true); returnPaperToInbox(selectedMonitorPaper); }}>{locale === "zh" ? "撤回相关性判断" : "Withdraw relevance feedback"}</button>}<button type="button" onClick={() => { paperActions.close(true); requestPaperDecision(selectedMonitorPaper, "relevant"); }}>{locale === "zh" ? "标记与我相关" : "Mark relevant to me"}</button><button type="button" onClick={() => { paperActions.close(true); saveFeedback(selectedMonitorPaper, "later"); }}>◷ {t.readLater}</button><button type="button" onClick={() => { paperActions.close(true); requestPaperDecision(selectedMonitorPaper, "not_relevant"); }}>× {t.notRelevant}</button>{!demo&&<button type="button" onClick={() => { paperActions.close(true); sharePaperSnapshot(selectedMonitorPaper); }}>{t.sharePaper}</button>}</div></details></div></div>
            <div className="v2-paper-detail-grid">
              <div className="pi-paper-panel" hidden={paperPanel!=="reading"}>
                <section className="pi-paper-overview" aria-labelledby="pi-paper-overview-title">
                  <h2 id="pi-paper-overview-title">{locale==="zh"?"论文速览":"Paper at a glance"}</h2>
                  <p><MathText inline>{overviewParagraph||(locale==="zh"?"暂未保存可核实的介绍。下方可以查看已有的原文摘要或节选。":"A verified overview is unavailable. See the abstract or excerpt below for available source material.")}</MathText></p>
                </section>
                <div className="pi-paper-lead">
                <DeferredWorkspacePanel locale={locale}><PaperFigure key={`${activeSpace.id}:${selectedMonitorPaper.id}`} spaceId={activeSpace.id} paperId={selectedMonitorPaper.id} locale={locale} demo={demo} detail originalUrl={paperSourceUrl} initial={paperFigureSource}/></DeferredWorkspacePanel>
                </div>
                {paperPanel === "reading" && <div className="pi-paper-reading-guide">
                  {(paperReadingFocus?.trim() || paperLimits?.trim()) && <section className="pi-reading-brief" aria-labelledby="pi-reading-brief-title">
                    <h2 id="pi-reading-brief-title">{locale === "zh" ? "阅读要点" : "Reading pointers"}</h2>
                    <dl>
                      {paperReadingFocus?.trim() && <div><dt>{locale === "zh" ? "先看" : "Start with"}</dt><dd><MathText inline>{paperReadingFocus}</MathText></dd></div>}
                      {paperLimits?.trim() && <div><dt>{locale === "zh" ? "适用边界" : "Limits"}</dt><dd><MathText inline>{paperLimits}</MathText></dd></div>}
                    </dl>
                  </section>}
                  <DeferredWorkspacePanel locale={locale}><PaperReadingContent showReview={false} key={`${activeSpace.id}:${selectedMonitorPaper.id}`} spaceId={activeSpace.id} paperId={selectedMonitorPaper.id} locale={locale} stage={selectedMonitorPaper.qualityStage} reason={selectedMonitorPaper.screeningReason} paperUrl={paperSourceUrl} doi={selectedMonitorPaper.doi} demo={demo} onReviewStage={updateOpenedPaperReviewStage} onReviewUpdated={demo ? undefined : refreshOpenedPaperReview} /></DeferredWorkspacePanel>
                </div>}

              </div>

              <div className="pi-paper-panel" hidden={paperPanel!=="notes"}><section className="pi-paper-reading-tools"><header><h2>{locale === "zh" ? "我的笔记" : "My notes"}</h2></header><aside className="v2-detail-aside v2-real-detail-aside"><p className="v2-kicker">{locale === "zh" ? "阅读工作台" : "READING WORKBENCH"}</p><label className="v2-reading-field"><span>{locale === "zh" ? "阅读状态" : "Reading status"}</span><select disabled={readingSaving} value={selectedMonitorPaper.readingStatus || "unread"} onChange={(event) => void updateReadingProgress(selectedMonitorPaper, event.target.value as MonitorPaper["readingStatus"], paperNoteDraft)}><option value="unread">{readingStatusLabel("unread", locale)}</option><option value="queued">{readingStatusLabel("queued", locale)}</option><option value="reading">{readingStatusLabel("reading", locale)}</option><option value="read">{readingStatusLabel("read", locale)}</option><option value="mastered">{readingStatusLabel("mastered", locale)}</option><option value="cited">{readingStatusLabel("cited", locale)}</option></select></label><DraftRecovery key={noteDraftKey} storageKey={noteDraftKey} current={paperNoteDraft} base={selectedMonitorPaper.readingNote || ""} locale={locale} onRestore={editPaperNote} /><label className="v2-reading-field"><span>{locale === "zh" ? "我的阅读笔记" : "My reading note"}</span><textarea disabled={readingSaving} value={paperNoteDraft} maxLength={3000} onChange={(event) => editPaperNote(event.target.value)} placeholder={locale === "zh" ? "记录可复用的方法、疑问或与自己项目的连接…" : "Capture reusable methods, questions, or links to your work…"} /></label><small className="v2-memory-hint">{demo ? (locale === "zh" ? "修改后，原示例整理会失效；演示不生成新的整理。" : "Editing invalidates preset insights; the demo does not generate new ones.") : (locale === "zh" ? "保存笔记后即可在研究记忆中找到；选择让 Pi 整理，会进一步提取方法与疑问。" : "Saved notes appear in research memory. Ask Pi to organize them when you want methods and questions extracted.")}</small><p className="pi-save-state" role="status"><MathText>{noteSaveError || (readingSaving ? (locale === "zh" ? "正在保存…" : "Saving…") : paperNoteDraft !== (selectedMonitorPaper.readingNote || "") ? (locale === "zh" ? "有未保存修改" : "Unsaved changes") : (locale === "zh" ? "与已保存内容一致" : "Matches saved content"))}</MathText>{noteDraftUnavailable && (locale === "zh" ? " · 本标签页无法暂存，请保存后再离开。" : " · Draft storage unavailable. Save before leaving.")}</p>{!paperNoteDraft && selectedMonitorPaper.readingNote && <button type="button" disabled={readingSaving} onClick={() => editPaperNote(selectedMonitorPaper.readingNote)}>{locale === "zh" ? "撤销清空" : "Undo clearing"}</button>}<div className="pi-note-actions"><button type="button" disabled={readingSaving || paperNoteDraft === (selectedMonitorPaper.readingNote || "")} onClick={() => void updateReadingProgress(selectedMonitorPaper, selectedMonitorPaper.readingStatus || "queued", paperNoteDraft)}>{readingSaving && !readingMemoryAnalyzing ? (locale === "zh" ? "正在保存…" : "Saving…") : (locale === "zh" ? "保存笔记" : "Save note")}</button><button className="v2-save-note" type="button" title={demo ? (locale === "zh" ? "演示仅提供预设整理" : "Only preset insights are available in the demo") : undefined} disabled={demo || readingSaving || readingMemoryAnalyzing || !paperNoteDraft.trim()} onClick={() => void updateReadingProgress(selectedMonitorPaper, selectedMonitorPaper.readingStatus || "queued", paperNoteDraft, true)}>{readingMemoryAnalyzing ? (locale === "zh" ? "正在整理…" : "Synthesizing…") : (locale === "zh" ? "保存并让 Pi 整理" : "Save and organize with Pi")}</button></div><button type="button" onClick={() => askAboutMonitorPaper(selectedMonitorPaper)}>{t.askAboutPaper} →</button></aside></section>
                {savedReadingId === `${activeSpace.id}:${selectedMonitorPaper.id}` && !noteSaveError && !readingSaving && paperNoteDraft === (selectedMonitorPaper.readingNote || "") && <section className="pi-after-reading" aria-label={locale === "zh" ? "读后下一步" : "After reading"}><h2>{locale === "zh" ? "记录已保存，接下来" : "Saved. Next step"}</h2><p>{locale === "zh" ? "笔记与反馈供后续发现参考，当前推荐没有重新计算。" : "Notes and feedback can inform future discovery. Current recommendations have not been recalculated."}</p><div>{nextReadingId && <button type="button" onClick={() => void openRoutePaper(nextReadingId, "today")}>{locale === "zh" ? "继续下一篇推荐" : "Next recommended paper"} →</button>}<button type="button" onClick={openLibraryForExploration}>{locale === "zh" ? "选择材料进行比较" : "Choose papers to compare"}</button><button type="button" onClick={() => void openRecommendationMemory()}>{locale === "zh" ? "检查研究偏向" : "Review research interests"}</button></div></section>}
                {selectedMonitorPaper.qualityStage === "recommended" && paperReturnView !== "learn" && <DeferredWorkspacePanel locale={locale}><ResearchStart key={activeSpace.id+selectedMonitorPaper.id} spaceId={activeSpace.id} paperId={selectedMonitorPaper.id} locale={locale} onRead={() => {changePaperPanel("reading");requestAnimationFrame(()=>document.querySelector(".pi-paper-overview")?.scrollIntoView({behavior:"smooth"}));}} onStart={startRecommendedResearch} /></DeferredWorkspacePanel>}

              </div>
              {paperPanel==="record" && <div className="pi-paper-panel pi-paper-evidence">
                {(paperWhyRead || paperProblemImpact || paperDecision || paperQuestions.length>0 || paperRouteImpact?.impact) && <section className="pi-paper-evidence-section">
                  <h2>{selectedMonitorPaper.qualityStage==="recommended" ? (locale==="zh"?"推荐依据":"Why it was selected") : (locale==="zh"?"相关依据":"Relevance")}</h2>
                  {paperWhyRead&&<p><MathText inline>{paperWhyRead}</MathText></p>}
                  {(paperProblemImpact||paperDecision)&&<dl>
                    {paperProblemImpact&&<div><dt>{locale==="zh"?"与研究问题的关系":"Research question"}</dt><dd><MathText inline>{paperProblemImpact}</MathText></dd></div>}
                    {paperDecision&&<div><dt>{locale==="zh"?"读后核对":"Check after reading"}</dt><dd><MathText inline>{paperDecision}</MathText></dd></div>}
                  </dl>}
                  {paperRouteImpact?.impact&&<RouteImpactNote paper={selectedMonitorPaper} locale={locale}/>}
                  {paperQuestions.length>0&&<details><summary>{locale==="zh"?"后续可查的问题":"Questions to pursue"}</summary>
                    <ul>{paperQuestions.map(question=><li key={question}><MathText inline>{question}</MathText></li>)}</ul>
                  </details>}
                  {demo&&selectedMonitorPaper.demoReadingContext&&<RecommendationMemoryLink locale={locale} example={selectedMonitorPaper.demoReadingContext} onPaper={id=>void openRoutePaper(id,"memory")} onMemory={()=>void openRecommendationMemory()}/>}
                </section>}
                <DeferredWorkspacePanel locale={locale}>
                  <PaperEvidenceCitation key={`${activeSpace.id}:${selectedMonitorPaper.id}`} spaceId={activeSpace.id} paperId={selectedMonitorPaper.id} locale={locale}
                    originalUrl={paperSourceUrl} figureLink={paperFigureSource?.linkedFigures?.[0]||paperFigureSource?.figure||undefined}/>
                </DeferredWorkspacePanel>
                <details className="pi-paper-evidence-details">
                  <summary>{locale==="zh"?"来源与书目信息":"Discovery and bibliographic details"}</summary>
                  <dl>
                    <div><dt>{locale==="zh"?"评审状态":"Review state"}</dt><dd>
                      {selectedMonitorPaper.qualityStage==="recommended" ? (locale==="zh"?"已入选推荐":"Selected for recommendation")
                        : selectedMonitorPaper.qualityStage==="reviewing" ? (locale==="zh"?"评审进行中":"Review in progress")
                          : archiveQualityStagePresentation(selectedMonitorPaper.qualityStage,locale).label}
                      {selectedMonitorPaper.analysisSource==="manual_editorial"&&(locale==="zh"?" · 人工选编":" · Editorial selection")}
                      {selectedMonitorPaper.verificationCoverageScore>0&&<RecommendationVerificationBadge paper={selectedMonitorPaper} locale={locale}/>}
                    </dd></div>
                    {paperDiscoveryLabels.length>0&&<div><dt>{locale==="zh"?"发现渠道":"Discovery channel"}</dt><dd>{paperDiscoveryLabels.join(locale==="zh"?"、":", ")}</dd></div>}
                    {paperSearchHorizon&&<div><dt>{locale==="zh"?"检索时间范围":"Discovery horizon"}</dt><dd>{paperSearchHorizon}</dd></div>}
                    {selectedMonitorPaper.venue&&<div><dt>{locale==="zh"?"期刊与会议":"Venue"}</dt><dd>{selectedMonitorPaper.venue}</dd></div>}
                    {selectedMonitorPaper.publishedAt&&<div><dt>{locale==="zh"?"发表日期":"Published"}</dt><dd>{formatPaperDate(selectedMonitorPaper.publishedAt,locale)}</dd></div>}
                    {selectedMonitorPaper.doi&&<div><dt>DOI</dt><dd><a href={"https://doi.org/"+selectedMonitorPaper.doi} target="_blank" rel="noreferrer">{selectedMonitorPaper.doi} ↗</a></dd></div>}
                    {selectedMonitorPaper.citationCount>0&&<div><dt>{t.citations}</dt><dd>{selectedMonitorPaper.citationCount}</dd></div>}
                    {selectedMonitorPaper.qualityStage==="recommended"&&selectedMonitorPaper.qualityScore>0&&
                      <div><dt>{t.qualityScore}</dt><dd>{displayQualityScore(selectedMonitorPaper.qualityScore)}</dd></div>}
                  </dl>
                  {selectedMonitorPaper.screeningReason&&selectedMonitorPaper.qualityStage!=="recommended"&&<p><MathText>{selectedMonitorPaper.screeningReason}</MathText></p>}
                </details>
              </div>}
            </div>
          </main>
        )}
    </>
  );
}

"use client";
import { TodayEditionPicker } from "./today-edition-picker";
import { TaskBriefEvidence } from "./task-brief-evidence";
import { taskBriefOverview } from "../../lib/task-brief-presentation.mjs";
import { digestOverview } from "../../lib/digest-overview.mjs";
import { TodayDiscoveryStatus } from "./today-discovery-status";
import { workspaceHash } from "../../lib/workspace-navigation";
import { ResearchMaintenance } from "./research-maintenance";
import { EmailSubscription } from "./email-subscription";
import { focusWorkspaceSection } from "../../lib/workspace-section-navigation";
import { QualityReviewStatus } from "./quality-review-status";
import { fieldBriefReading } from "../../lib/supplementary-reading.mjs";
import { lazy } from "react";
import { MathText } from "./math-text";
import { InterfaceIcon } from "./interface-icon";
import { coverageIdentity } from "../../lib/today-presentation.mjs";
import { TodayContinuation } from "./today-continuation";
import { DeferredWorkspacePanel, formatMonitorDate, formatTodayDate, formatNotificationTime, notificationActionLabel, explorationStatusLabel, isModelCredentialFailure, monitorFailureMessage, pilotCriterionLabel, routeChangeKindLabel, compactNavCount, readResearchMapState } from "./research-app-support";
const ResearchEntry = lazy(() => import("./research-entry").then(module => ({ default: module.ResearchEntry })));
const SHOW_INTERNAL_QUALITY_UI = false;
import type { ResearchAppController } from "./use-research-app-controller";

export function ResearchAppTodayView({ ctx }: { ctx: ResearchAppController }) {
  const { activeScanJob, activeSpace, activeSpaceSupportsLearning, activityGroups, analysisBudgetBlocked, backgroundAutomationDeferred, baseScanPhase, briefingPick, canResumeActiveScan, compactScanAvailable, credentialFailureRecovered, dailyBriefPapers, dailySignals, demo, discoveryBrief, discoveryBriefOverview, displayScanElapsedSeconds, editionPublishedAt, effectiveScanStatus, excludedReadingIds, failedScanError, failedScanJob, hasPublishedTodayBrief, healthyCoverageCount, historyPapers, locale, manualCooldownBlocked, markNotificationsRead, monitor, monitorLoadFailed, monitorReadNotice, monitorReadyLabel, monitoring, moreReadingCount, navigate, navigationScroll, notificationsExpanded, openResearchNotification, openResearchQuestion, openRoutePaper, openSourceSettings, openTodaySurface, operationsMaxCandidates, paperNetworkSpaceRef, pendingActionNotifications, readingQueueKey, remainingBrief, restoredOldScan, resumeAvailable, resumePaper, runFunnel, runManualMonitor, scanHorizonStats, scanIsActive, scanPhase, scanProgress, scanProgressLabel, scanTrigger, setFeaturedReadings, setInboxFilter, setLibraryFilter, setLibraryPageNumber, setLibraryRevision, setLibrarySearch, setLibraryStageFilter, setMobileNav, setModelSettingsError, setModelSettingsOpen, setNotificationsExpanded, setQuestionReadingIds, setResearchMap, setSnapshotDraft, shareEditionPapers, showTodayDiscoveryStatus, showTodayScanAction, showTodayScanNotice, t, taskBriefState, todayDiscoveryHref, todayDiscoveryLabel, todayDiscoveryState, todayEdition, todayMoreLabel, todayReadingCandidates, todayScanAvailable, todayScanHint, todayScanLabel, todayScanRestriction, todayScanResumable, todayScanRunning, todaySurface, unreadRecommendations, user, verificationInProgress, view, workspaceLoadFailed } = ctx;
  return (
    <>
        {view === "today" && (
          <main className={`v2-page v2-today pi-editorial-today pi-focus-today pi-today-${todaySurface}`}>

            {todaySurface!=="home"&&monitorReadNotice}
            <section className="pi-home-heading">
              <div className="pi-today-heading-copy">
                <h1>{locale==="zh"?({home:"今日快报",discovery:"发现进度",settings:"今日设置",records:"研究提醒"}[todaySurface]):({home:"Today’s brief",discovery:"Discovery",settings:"Today settings",records:"Research alerts"}[todaySurface])}</h1>
                {todaySurface==="home" && editionPublishedAt
                  ? <p className="pi-today-edition-meta"><time dateTime={editionPublishedAt}>{locale==="zh"?"发布于 ":"Published "}{formatMonitorDate(editionPublishedAt,locale)}</time>{taskBriefState.archive?.changes&&(taskBriefState.archive.changes.added>0||taskBriefState.archive.changes.removed>0)&&<span>{locale==="zh"?`较上期新增 ${taskBriefState.archive.changes.added} 篇，移出 ${taskBriefState.archive.changes.removed} 篇`:`${taskBriefState.archive.changes.added} added, ${taskBriefState.archive.changes.removed} removed`}</span>}</p>
                  : <p>{formatTodayDate(locale)}</p>}
              </div>
              <nav className="pi-today-navigation" aria-label={locale==="zh"?"今日工具":"Today tools"}>
                {(todaySurface==="home"||todaySurface==="discovery"&&!demo&&!workspaceLoadFailed&&Boolean(taskBriefState.archive?.editions.length))&&
                  <TodayEditionPicker key={activeSpace.id} locale={locale} value={todayEdition}
                    compact={todaySurface==="home"} disabled={demo||workspaceLoadFailed||!taskBriefState.archive?.editions.length}
                    editions={(taskBriefState.archive?.editions||[]).filter(item=>item.id!==taskBriefState.archive?.currentId||todayEdition===item.id).map(item=>({
                      id:item.id,date:formatMonitorDate(item.publishedAt,locale),
                      source:item.trigger==="manual"?(locale==="zh"?"手动扫描":"Manual scan"):item.trigger==="visit"?(locale==="zh"?"自动扫描":"Automatic scan"):undefined,
                    }))}
                    onChange={id=>{if(id!==todayEdition)navigate("today",undefined,{panel:todaySurface,todayEdition:id||undefined});}}/>}
                {todaySurface!=="home"&&<a href={workspaceHash({view:"today",space:activeSpace.id,todayEdition:todaySurface==="discovery"?todayEdition||undefined:undefined})}>{locale==="zh"?"返回今日":"Back to Today"}</a>}
                {todaySurface==="home"?<div className="pi-today-tool-buttons">
                  <a className="pi-today-tool pi-more-reading-jump" aria-label={todayMoreLabel} title={todayMoreLabel}
                    aria-disabled={!moreReadingCount||undefined}
                    href={moreReadingCount?workspaceHash({view:"today",space:activeSpace.id,panel:"reading",todayEdition:todayEdition||undefined}):undefined}
                    onClick={event=>{if(moreReadingCount&&!event.metaKey&&!event.ctrlKey&&!event.altKey&&!event.shiftKey&&focusWorkspaceSection("#today-recommendations"))event.preventDefault();}}>
                    <InterfaceIcon name="list" />
                    {moreReadingCount>0&&<span className="pi-today-more-count" aria-hidden="true">{compactNavCount(moreReadingCount)}</span>}
                  </a>
                  <a className="pi-today-tool" href={todayDiscoveryHref} aria-label={todayDiscoveryLabel} title={todayDiscoveryLabel}><InterfaceIcon name="activity" /></a>
                  <a className="pi-today-tool" href={workspaceHash({view:"today",space:activeSpace.id,panel:"settings"})}
                    aria-label={locale==="zh"?"设置":"Settings"} title={locale==="zh"?"设置":"Settings"}><InterfaceIcon name="settings" /></a>
                  <button className="pi-today-tool" type="button" disabled={!shareEditionPapers.length}
                    aria-label={locale==="zh"?"分享本期":"Share edition"} title={locale==="zh"?"分享本期":"Share edition"}
                    onClick={()=>setSnapshotDraft({spaceId:activeSpace.id,kind:"daily",editionId:taskBriefState.brief?.snapshotId,papers:shareEditionPapers})}>
                    <InterfaceIcon name="share" />
                  </button>
                  <button className="pi-today-tool pi-today-scan-button" type="button"
                    aria-label={todayScanLabel} title={todayScanHint} data-running={todayScanRunning||undefined}
                    aria-describedby={todayScanAvailable&&(showTodayDiscoveryStatus||todayScanRestriction)?"today-scan-status":undefined}
                    disabled={!todayScanAvailable||!showTodayScanAction||!monitor||monitoring||analysisBudgetBlocked||(!canResumeActiveScan&&manualCooldownBlocked)}
                    onClick={()=>void runManualMonitor(false,false,canResumeActiveScan?activeScanJob?.id:undefined)}>
                    <InterfaceIcon name={todayScanRunning?"loading":todayScanResumable?"clock":"refresh"} />
                  </button>
                </div>:<>
                  {todaySurface==="settings"&&<a href={workspaceHash({view:"today",space:activeSpace.id,panel:"discovery"})}>{todayDiscoveryLabel}</a>}
                  {todaySurface==="discovery"&&<a href={workspaceHash({view:"today",space:activeSpace.id,panel:"settings"})}>{locale==="zh"?"设置":"Settings"}</a>}
                </>}
              </nav>
              {todaySurface==="home"&&(showTodayDiscoveryStatus||showTodayScanNotice)&&
                <div className={showTodayScanNotice?"pi-today-scan-status":"v2-sr-only"} id="today-scan-status">
                  {showTodayDiscoveryStatus?<TodayDiscoveryStatus state={todayDiscoveryState} phase={baseScanPhase} trigger={scanTrigger} locale={locale}/>
                    :todayScanAvailable&&todayScanRestriction&&<span title={todayScanRestriction}>{todayScanRestriction}</span>}
                </div>}
            </section>

            {todaySurface==="home"&&(demo||workspaceLoadFailed||monitorLoadFailed)&&monitorReadNotice}
            {!workspaceLoadFailed && (todaySurface==="home"||todaySurface==="discovery"&&activeSpaceSupportsLearning) && <DeferredWorkspacePanel locale={locale} loadingLabel={todaySurface==="home"&&!demo?(locale==="zh"?"正在读取已发布快报…":"Loading the published edition…"):undefined}><ResearchEntry unreadRecommendations={unreadRecommendations} published={!demo&&todaySurface==="home"} archived={Boolean(todayEdition)} briefLoading={todaySurface==="home"&&taskBriefState.loading} discoveryNoticeVisible={showTodayDiscoveryStatus} fieldDescription={activeSpace.description} bibliography={historyPapers} taskBrief={todaySurface==="home"?taskBriefState.brief:null} taskBriefError={todaySurface==="home"&&taskBriefState.error} retryTaskBrief={monitorLoadFailed?undefined:taskBriefState.reload} overview={todaySurface==="home"&&taskBriefState.brief?taskBriefOverview(taskBriefState.brief,locale):digestOverview(monitor?.dailyBrief,historyPapers,locale)} searchPapers={historyPapers} onLibrary={()=>{setLibraryFilter("all");setLibraryStageFilter("all");setLibrarySearch("");setLibraryPageNumber(1);navigate("library",undefined,{libraryQuery:undefined,libraryFilter:undefined,libraryStage:undefined,libraryInbox:undefined,librarySort:undefined,libraryTag:undefined,libraryPage:undefined});}} mode={todaySurface} onFeaturedReadings={ids=>setFeaturedReadings(current=>current.spaceId===activeSpace.id&&current.ids.join("|")===ids.join("|")?current:{spaceId:activeSpace.id,ids})} fallbackPapers={fieldBriefReading([...(briefingPick?[briefingPick]:[]),...dailyBriefPapers,...todayReadingCandidates],excludedReadingIds,8).map(p=>({id:p.id,title:p.title,whyZh:p.whyReadZh||"",whyEn:p.whyReadEn||"",focusZh:p.readingFocusZh||"",focusEn:p.readingFocusEn||"",checkZh:p.limitationsZh||"",checkEn:p.limitationsEn||"",contributionZh:p.contributionZh||"",contributionEn:p.contributionEn||""}))} key={`entry:${activeSpace.id}`} spaceId={activeSpace.id} spaceName={activeSpace.name} locale={locale} demo={demo} resume={monitor && !monitorLoadFailed ? resumePaper : null} onProgress={() => openTodaySurface("discovery")} excludedReadingIds={excludedReadingIds} refreshKey={`${monitor?.status}:${monitor?.lastRunAt}:${monitor?.newCount}:${readingQueueKey}`} scanStatus={scanIsActive ? scanPhase : monitor?.status === "error" ? monitorFailureMessage(failedScanError, locale) : ""} blocked={!monitor || monitorLoadFailed ? (locale === "zh" ? "先载入空间内容，再开始检索。" : "Load workspace content before searching.") : scanIsActive ? (locale === "zh" ? "当前扫描进行中，新问题用于后续新扫描。" : "A scan is running; the new question applies to a future new scan.") : analysisBudgetBlocked ? (locale === "zh" ? "今日额度已用完，问题已保留。" : "Today's budget is exhausted; your question is saved.") : manualCooldownBlocked ? (locale === "zh" ? "扫描暂在冷却期，稍后可继续。" : "Discovery is cooling down; continue later.") : resumeAvailable ? (locale === "zh" ? "当前有待恢复的扫描，请先在下方从断点继续；新问题用于之后的新扫描。" : "Resume the saved scan below first. The new question applies to a subsequent new scan.") : ""} onDiscover={() => void runManualMonitor()} onRead={(id,task) => void openRoutePaper(id, "today",task)} onReadingList={ids=>setQuestionReadingIds(current=>current.spaceId===activeSpace.id && current.ids.join("|")===ids.join("|") ? current : {spaceId:activeSpace.id,ids})} onSaved={() => { setLibraryRevision(n=>n+1); void readResearchMapState(activeSpace.id).then(data => { if(paperNetworkSpaceRef.current === activeSpace.id)setResearchMap(data); }).catch(() => {}); }} onRoute={id => void openResearchQuestion(id)} /></DeferredWorkspacePanel>}
            {todaySurface==="home"&&!demo&&!workspaceLoadFailed&&!resumePaper&&<TodayContinuation key={`${user.userId}:${activeSpace.id}`} userId={user.userId} spaceId={activeSpace.id} locale={locale} showUnavailable={!monitorLoadFailed&&!taskBriefState.error} onResume={hash=>{navigationScroll.current.set(window.location.hash,window.scrollY);window.location.hash=hash;setMobileNav(false);}}/>}

            {todaySurface==="home"&&!todayEdition&&!workspaceLoadFailed&&!taskBriefState.loading&&!hasPublishedTodayBrief&&monitor?.dailyBrief&&remainingBrief.length>0&&
                <section className="pi-today-legacy-brief" aria-labelledby="today-legacy-brief-title">
                  <header>
                    <h2 id="today-legacy-brief-title">{locale==="zh"?"其他入选论文":"Other selected papers"}</h2>
                    <time dateTime={monitor.dailyBrief.date}>{monitor.dailyBrief.date}</time>
                  </header>
                  <ul>{remainingBrief.map(({paper,briefIndex})=><li key={paper.id}>
                    <h3><button type="button" onClick={()=>void openRoutePaper(paper.id,"today")}><MathText inline>{paper.title}</MathText> <span aria-hidden="true">→</span></button></h3>
                    {dailySignals?.[briefIndex]&&<p><MathText inline>{dailySignals[briefIndex]}</MathText></p>}
                  </li>)}</ul>
                </section>}

            {todaySurface==="discovery"&&<QualityReviewStatus monitor={monitor} locale={locale} phase={scanPhase} failureMessage={monitorFailureMessage(failedScanError, locale)} formatTime={formatMonitorDate} onOpenPaper={id => void openRoutePaper(id, "today")} onContinueReview={() => void runManualMonitor(true)} reviewDisabled={demo || !monitor || scanIsActive || monitoring || analysisBudgetBlocked} />}
            {todaySurface==="settings" && !workspaceLoadFailed && activeSpaceSupportsLearning && <ResearchMaintenance key={`maintenance:${activeSpace.id}`} spaceId={activeSpace.id} locale={locale} />}
            {todaySurface==="settings" && !workspaceLoadFailed && activeSpaceSupportsLearning && <EmailSubscription key={`email:${activeSpace.id}`} spaceId={activeSpace.id} locale={locale} />}

            {todaySurface==="discovery" && monitor?.weeklyReview && <details className={`v2-weekly-review ${monitor.weeklyReview.status}`}>
              <summary><span><p className="v2-kicker">7D {locale === "zh" ? "阶段研究回顾" : "RESEARCH REVIEW"}</p><strong><MathText inline>{locale === "zh" ? monitor.weeklyReview.titleZh : monitor.weeklyReview.titleEn}</MathText></strong><small>{locale === "zh" ? `来自 ${monitor.weeklyReview.sourceDays} 天真实记录` : `Based on ${monitor.weeklyReview.sourceDays} days of real activity`}</small></span><b>＋</b></summary>
              <div className="v2-weekly-review-body"><p><MathText>{locale === "zh" ? monitor.weeklyReview.overviewZh : monitor.weeklyReview.overviewEn}</MathText></p><div><article><h3>{locale === "zh" ? "已经获得" : "What advanced"}</h3><ul>{(locale === "zh" ? monitor.weeklyReview.gainsZh : monitor.weeklyReview.gainsEn).map((item) => <li key={item}>{item}</li>)}</ul></article><article><h3>{locale === "zh" ? "仍有缺口" : "Remaining gaps"}</h3><ul>{(locale === "zh" ? monitor.weeklyReview.gapsZh : monitor.weeklyReview.gapsEn).map((item) => <li key={item}>{item}</li>)}</ul></article><article><h3>{locale === "zh" ? "下一步行动" : "Next moves"}</h3><ol>{(locale === "zh" ? monitor.weeklyReview.nextStepsZh : monitor.weeklyReview.nextStepsEn).map((item) => <li key={item}>{item}</li>)}</ol></article></div></div>
            </details>}

            <div className="v2-research-utilities">
            {todaySurface==="discovery"&&<section className="v2-monitor-panel v2-monitor-compact">
              <div className="v2-monitor-head">
                <div className="v2-monitor-intro"><p className="v2-kicker">{locale === "zh" ? "论文发现" : "PAPER DISCOVERY"}</p><h2>{locale === "zh" ? "论文扫描" : "Paper scan"}</h2><p>{locale === "zh" ? "近 14 天 · 近 6 个月 · 近 5 年" : "14 days · 6 months · 5 years"}</p></div>
                <div className="v2-monitor-actions">
                  <span className={"v2-monitor-status " + (scanIsActive ? "scanning" : monitor?.status || "idle")}><i />{!monitor ? (locale === "zh" ? "正在读取已有内容" : "Loading saved content") : scanIsActive ? scanPhase : monitor?.status === "error" ? t.scanError : monitor?.status === "ready" ? monitorReadyLabel : t.neverScanned}</span>
                  <button className="secondary" type="button" onClick={openSourceSettings} disabled={!monitor?.preferences || scanIsActive}>{t.editSources}</button>
<button type="button" onClick={() => void runManualMonitor(false,false,canResumeActiveScan?activeScanJob?.id:undefined)} title={demo ? "演示不执行扫描" : undefined} disabled={demo || !monitor || monitoring || analysisBudgetBlocked || (!canResumeActiveScan && (scanIsActive || manualCooldownBlocked))}>{canResumeActiveScan ? (locale === "zh" ? "从断点继续" : "Resume saved scan") : scanIsActive ? `${t.scanningButton} ${scanProgressLabel}` : analysisBudgetBlocked ? (locale === "zh" ? "明日额度刷新后继续" : "Resume after tomorrow's reset") : manualCooldownBlocked ? (locale === "zh" ? `约 ${monitor?.retryAfterMinutes || 1} 分钟后可再扫描` : `Scan again in about ${monitor?.retryAfterMinutes || 1} min`) : resumeAvailable ? (locale === "zh" ? "从断点继续" : "Resume") : compactScanAvailable ? (locale === "zh" ? "扫描近 14 天" : "Scan latest 14 days") : monitor?.scanJob?.needsRefresh ? (locale === "zh" ? "用新版重新扫描" : "Rescan with new method") : t.scanNow}</button>
                </div>
              </div>
              {analysisBudgetBlocked && !scanIsActive && <div className="v2-scan-budget-note"><InterfaceIcon name="clock" /><p>{locale === "zh" ? "今天的完整扫描额度已用完；Pi 会在刷新后继续，现有论文、偏好与断点均已保留。" : "Today's full-scan budget is exhausted. Pi will continue after the reset; papers, preferences, and checkpoints are preserved."}</p></div>}
              {backgroundAutomationDeferred && !analysisBudgetBlocked && <div className="v2-scan-budget-note" role="status"><InterfaceIcon name="clock" /><p>{locale === "zh" ? "无人操作的后台扫描已待机以控制费用；你现在仍可手动扫描，已有候选、论文与进度都会保留。" : "Unattended background scanning is on standby to control cost. You can still scan manually now, and existing candidates, papers, and progress are preserved."}</p></div>}
              {compactScanAvailable && !manualCooldownBlocked && <div className="v2-scan-budget-note" role="status"><span>↗</span><p>{locale === "zh" ? "今天适合先看最新变化：本轮只扫描近 14 天并完成最多 2 篇严格判断；半年和五年窗口会在额度刷新后自动继续，论文与偏好不会丢失。" : "Start with the newest changes today: this pass scans the latest 14 days and strictly evaluates up to two papers. Six-month and five-year horizons continue after the reset, with papers and preferences preserved."}</p></div>}
              {manualCooldownBlocked && !scanIsActive && <div className="v2-scan-cooldown-note" role="status"><InterfaceIcon name="clock" /><div><strong>{locale === "zh" ? "刚才没有启动重复扫描" : "A duplicate scan was not started"}</strong><p>{locale === "zh" ? `上次扫描仍在费用保护期，约 ${monitor?.retryAfterMinutes || 1} 分钟后可再次运行；现有推荐、论文库和进度都没有变化。` : `The previous scan is still inside its cost-protection window. Try again in about ${monitor?.retryAfterMinutes || 1} minutes; recommendations, library papers, and progress remain unchanged.`}</p></div></div>}
              {monitor?.scanJob?.needsRefresh && !scanIsActive && !compactScanAvailable && <div className="v2-scan-upgrade-note"><InterfaceIcon name="refresh" className="pi-state-mark" /><div><strong>{locale === "zh" ? "当前结果来自旧版筛选方法" : "These results use the previous screening method"}</strong><p>{locale === "zh" ? "新版会先完成近 14 天新论文的优先判断，再继续半年与五年补读；按研究方向保留名额，质量门槛不变。此次升级重扫不受本小时冷却限制。" : "The new method decides on papers from the latest 14 days first, then continues with six-month and five-year catch-up. Research directions keep protected slots and the quality gate is unchanged. This upgrade rescan bypasses the hourly cooldown."}</p></div></div>}
              {monitor?.status === "error" && credentialFailureRecovered && (
                <div className="v2-scan-credential-restored" role="status"><span>✓</span><div><strong>{locale === "zh" ? "模型连接已恢复，扫描断点仍在" : "Model connection restored; checkpoint preserved"}</strong><p>{locale === "zh" ? "无需重新检索候选；使用上方“从断点继续”即可恢复。" : "Candidates will not be retrieved again; use Resume above to continue."}</p></div></div>
              )}
              {monitor?.status === "error" && !credentialFailureRecovered && (
                <details id="discovery-recovery" className={`v2-scan-failure ${isModelCredentialFailure(failedScanError) ? "credential" : ""}`} role="alert">
                  <summary>
                    <span>!</span>
                    <strong>{locale === "zh" ? "扫描暂停，进度已保存" : "Scan paused; progress saved"}</strong>
                    {failedScanJob && <small>{locale === "zh"
                      ? `${failedScanJob.discoveredCount || 0} 候选 · ${failedScanJob.reviewedCount || 0}/${failedScanJob.candidateCount || 0} 已筛选`
                      : `${failedScanJob.discoveredCount || 0} candidates · ${failedScanJob.reviewedCount || 0}/${failedScanJob.candidateCount || 0} screened`}</small>}
                    <b>{locale === "zh" ? "查看原因" : "Details"}<i>＋</i></b>
                  </summary>
                  <div>
                    <p>{monitorFailureMessage(failedScanError, locale)}</p>
                    {failedScanJob?.nextRetryAt && <small>{locale === "zh"
                      ? `Pi 会在 ${formatMonitorDate(failedScanJob.nextRetryAt, locale)} 后自动重试；也可以稍后手动从断点继续。`
                      : `Pi will retry automatically after ${formatMonitorDate(failedScanJob.nextRetryAt, locale)}; you can also resume the checkpoint later.`}</small>}
                    {isModelCredentialFailure(failedScanError) && <button className="secondary" type="button" onClick={() => { setModelSettingsError(monitorFailureMessage(failedScanError, locale)); setModelSettingsOpen(true); }}>{locale === "zh" ? "检查 Key" : "Check key"}</button>}
                  </div>
                </details>
              )}
              {scanIsActive && (
                <div className="v2-scan-progress" role="status" aria-live="polite" aria-label={`${scanPhase} ${scanProgressLabel}`}>
                  <div><span>{scanPhase}</span><strong>{scanProgressLabel}</strong></div>
                  <i><b style={{ width: `${scanProgress}%` }} /></i>
                  <small>
                    {scanTrigger && <>{scanTrigger} · </>}
                    {activeScanJob?.discoveredCount || 0} {locale === "zh" ? "条候选" : "candidates"}
                    {["screening", "deep_reviewing", "reviewing"].includes(effectiveScanStatus) && <> · {activeScanJob?.reviewedCount || 0}{activeScanJob?.candidateCount ? ` / ${activeScanJob.candidateCount}` : ""} {locale === "zh" ? "篇已筛选保存" : "screened and saved"}</>}
                    {effectiveScanStatus === "deep_reviewing" && !verificationInProgress && <> · {activeScanJob?.deepCompletedCount || 0} {locale === "zh" ? "篇深度解读已保存" : "deep interpretations saved"}</>}
                    {verificationInProgress && <> · {activeScanJob?.verificationCompletedCount || 0} / {activeScanJob?.verificationTargetCount || 0} {locale === "zh" ? "篇证据已核对" : "evidence checks complete"}</>}
                    {verificationInProgress && Boolean(activeScanJob?.verificationPendingCount) && <> · {activeScanJob?.verificationPendingCount} {locale === "zh" ? "篇待处理" : "remaining"}</>}
                    {effectiveScanStatus === "deep_reviewing" && Boolean(activeScanJob?.deepDeferredCount) && <> · {activeScanJob?.deepDeferredCount} {locale === "zh" ? "篇已延后，不阻塞本轮" : "deferred without blocking this scan"}</>}
                    {healthyCoverageCount > 0 && <> · {healthyCoverageCount} {locale === "zh" ? "类来源正常" : "source groups healthy"}</>}
                    {displayScanElapsedSeconds > 0 && <> · {locale === "zh" ? "本轮用时 " : "Scan elapsed "}{displayScanElapsedSeconds < 60 ? `${displayScanElapsedSeconds}s` : `${Math.floor(displayScanElapsedSeconds / 60)}m ${displayScanElapsedSeconds % 60}s`}</>}
                    {locale === "zh" ? " · 上次推荐仍可继续阅读" : " · Previous recommendations remain readable"}
                  </small>
                  {["screening", "deep_reviewing"].includes(effectiveScanStatus) && <em className="v2-resume-note">✓ {locale === "zh" ? "每完成一批就会立即保存；推荐出现后可先阅读，无需等待整轮结束" : "Each completed batch is saved immediately. You can start reading before the full scan finishes."}</em>}
                  {activeScanJob?.resumeOfJobId && <em className="v2-resume-note">↻ {locale === "zh" ? `正在从已保存检查点续跑 · 第 ${activeScanJob.attempt || 2} 次尝试` : `Resuming from a saved checkpoint · attempt ${activeScanJob.attempt || 2}`}</em>}
                  {restoredOldScan && !activeScanJob?.resumeOfJobId && <em className="v2-resume-note">↻ {locale === "zh" ? "已从旧任务的保存断点恢复，不沿用中断期间的耗时" : "Restored from an older checkpoint; inactive time is not counted."}</em>}
                </div>
              )}
              <div className="v2-monitor-meta"><button className="v2-inbox-summary" type="button" onClick={() => { setLibraryFilter("inbox"); setLibraryStageFilter("all"); setInboxFilter("all");setLibraryPageNumber(1); navigate("library",undefined,{libraryFilter:'inbox',libraryStage:undefined,libraryInbox:undefined,libraryPage:undefined}); }}><span>{monitor?.historyCounts?.inbox || 0} {locale === "zh" ? "篇待你查看" : "papers for you to review"}</span><small>{monitor?.historyCounts?.unseen || 0} {t.unseen} · {locale === "zh" ? "未处理内容会保留" : "Unresolved papers stay here"}</small><b>→</b></button>
              <details className="v2-scan-details">
                <summary>{locale === "zh" ? "扫描范围与来源" : "Scan scope & sources"}<b>＋</b></summary>
                <p>{monitor?.scanJob ? (locale === "zh" ? "最近任务" : "Latest task") : (locale === "zh" ? "本简报" : "This brief")}</p><dl className="v2-monitor-run-funnel"><div><dt>{locale === "zh" ? "候选" : "Candidates"}</dt><dd>{runFunnel.scanned ?? "—"}</dd></div><div><dt>{locale === "zh" ? "筛选" : "Screened"}</dt><dd>{runFunnel.screened ?? "—"}</dd></div><div><dt>{locale === "zh" ? "深评" : "Deep review"}</dt><dd>{runFunnel.deepReviewed ?? "—"}</dd></div><div><dt>{locale === "zh" ? "入选" : "Selected"}</dt><dd>{runFunnel.recommended ?? "—"}</dd></div></dl>
                <div className="v2-horizon-strip" aria-label={locale === "zh" ? "本轮三个时间窗的实际检索状态" : "Actual retrieval status for the three horizons"}>
                  {scanHorizonStats.map((item) => {
                    const label = item.horizon === "days" ? t.daysHorizon : item.horizon === "months" ? t.monthsHorizon : t.yearsHorizon;
                    const purpose = item.horizon === "days"
                      ? (locale === "zh" ? "捕捉最新变化" : "Newest changes")
                      : item.horizon === "months" ? (locale === "zh" ? "新且质量高" : "Recent and high quality")
                        : (locale === "zh" ? "核心、代表性成果" : "Durable representative work");
                    const statusLabel = item.status === "searching" ? (locale === "zh" ? "检索中" : "Searching") : item.status === "complete" ? (locale === "zh" ? "已检索" : "Searched") : (locale === "zh" ? "待检索" : "Pending");
                    return <article className={item.status} key={item.horizon}><header><span><i />{label}</span><b>{statusLabel}</b></header><strong>{item.candidates === null ? purpose : `${item.candidates} ${locale === "zh" ? "篇候选" : "candidates"}`}</strong><small>{item.candidates === null ? (locale === "zh" ? "下次扫描会显示实际候选和入筛数量" : "The next scan will show retrieved and queued counts") : (locale === "zh" ? `${item.newCandidates || 0} 篇本轮新发现 · ${item.queued || 0} 篇进入筛选` : `${item.newCandidates || 0} new this run · ${item.queued || 0} queued`)}</small></article>;
                  })}
                </div>
                <div className="v2-source-profile"><div><span>{t.detectedDomain}</span><strong>{locale === "zh" ? monitor?.preferences?.profileNameZh : monitor?.preferences?.profileNameEn}</strong><em>{monitor?.preferences?.userModified ? t.userCustomized : t.systemProvided}</em></div><div><span>{t.prioritySources}</span><p>{monitor?.preferences?.priorityVenues.slice(0, 6).map((venue) => <i key={venue}>{venue}</i>)}</p></div>{Boolean(monitor?.preferences?.trackedAuthors?.length) && <div><span>{locale === "zh" ? "追踪作者" : "Tracked authors"}</span><p>{monitor?.preferences?.trackedAuthors.slice(0, 6).map((author) => <i key={author}>{author}</i>)}</p></div>}</div>
                {SHOW_INTERNAL_QUALITY_UI && monitor?.queryPlan && <div className="v2-query-plan"><InterfaceIcon name="search" className="pi-state-mark" /><div><strong>{locale === "zh" ? "研究线索驱动的今日检索" : "Today's route-guided discovery"} · {monitor.queryPlan.queryCount} {locale === "zh" ? "组查询" : "queries"}</strong><p><MathText>{locale === "zh" ? monitor.queryPlan.rationaleZh : monitor.queryPlan.rationaleEn}</MathText></p></div></div>}
                <dl className="v2-monitor-metrics">
                  <div><dt>{t.lastScan}</dt><dd>{formatMonitorDate(monitor?.lastRunAt || null, locale)}</dd></div>
                  <div><dt>{t.nextScan}</dt><dd>{monitor?.automation?.paused ? (locale === "zh" ? "等待你处理后恢复" : "Waiting for your return") : formatMonitorDate(monitor?.nextRunAt || null, locale)}</dd></div>
                  <div>
                    <dt>{locale === "zh" ? "自动监控" : "Automatic monitoring"}</dt>
                    <dd title={locale === "zh" ? monitor?.automation?.pauseMessageZh : monitor?.automation?.pauseMessageEn}>
                      {monitor?.automation?.paused
                        ? `${locale === "zh" ? "已待机" : "On standby"} · ${monitor.automation.pauseReason === "daily_budget" ? (locale === "zh" ? "今日预算已用完" : "daily budget used") : monitor.automation.pauseReason === "model_unavailable" ? (locale === "zh" ? "模型待恢复" : "model unavailable") : monitor.automation.pauseReason === "space_deleted" ? (locale === "zh" ? "手动扫描后恢复" : "manual scan required") : (locale === "zh" ? "下次打开后恢复" : "resumes next visit")}`
                        : `${locale === "zh" ? "每日继续发现" : "Daily discovery"} · ${monitor?.automation?.pendingRecommendations || 0} ${locale === "zh" ? "篇待浏览" : "to browse"}`}
                    </dd>
                  </div>
                  <div><dt>{locale === "zh" ? "上次触发" : "Last trigger"}</dt><dd>{monitor?.lastTrigger === "scheduled" ? (locale === "zh" ? "后台定时" : "Scheduled") : monitor?.lastTrigger === "manual" ? (locale === "zh" ? "手动深挖" : "Manual deep dive") : (locale === "zh" ? "打开时补扫" : "Catch-up on visit")}</dd></div>
                  <div><dt>{locale === "zh" ? "持续探索轮次" : "Exploration round"}</dt><dd>#{monitor?.explorationRound || 0}</dd></div>
                  <div><dt>{monitor?.knownCount || 0} {t.knownPapers}</dt><dd>{monitor?.scannedCount || 0} {t.scannedPapers}</dd></div>
                </dl>
                {SHOW_INTERNAL_QUALITY_UI && monitor?.qualityMetrics && <dl className="v2-quality-metrics"><div><dt>{locale === "zh" ? "7日入选率" : "7-day selection yield"}</dt><dd>{monitor.qualityMetrics.recommendationYield}%</dd></div><div><dt>{locale === "zh" ? "用户接受率" : "User acceptance"}</dt><dd>{monitor.qualityMetrics.acceptanceRate}%</dd></div><div><dt>{locale === "zh" ? "候选 / 深度评审" : "Candidates / reviewed"}</dt><dd>{monitor.qualityMetrics.candidates} / {monitor.qualityMetrics.reviewed}</dd></div><div><dt>{locale === "zh" ? "7日智能用量" : "7-day AI usage"}</dt><dd>{Math.round((monitor.qualityMetrics.inputTokens + monitor.qualityMetrics.outputTokens) / 1000)}k tokens</dd></div></dl>}
                {SHOW_INTERNAL_QUALITY_UI && Boolean(monitor?.discoveryPerformance?.sources.length) && <div className="v2-discovery-performance"><header><strong>{locale === "zh" ? "发现来源表现" : "Discovery performance"}</strong><small>{locale === "zh" ? "依据真实入选与反馈持续调整" : "Updated from real selections and feedback"}</small></header>{monitor?.discoveryPerformance?.sources.slice(0, 6).map((source) => <div key={`${source.channel}:${source.sourceKey}`}><span>{source.sourceKey.replace(/_/g, " ")}</span><i>{source.channel}</i><b>{source.papers}</b><em>{source.acceptanceRate}%</em></div>)}</div>}
                {SHOW_INTERNAL_QUALITY_UI && Boolean(monitor?.discoveryPerformance?.tracks.length) && <div className="v2-track-performance"><span>{locale === "zh" ? "研究方向命中" : "Research-track fit"}</span><div>{monitor?.discoveryPerformance?.tracks.slice(0, 6).map((track) => <i key={track.trackId}><b><MathText inline>{locale === "zh" ? track.titleZh : track.titleEn}</MathText></b><small>{track.papers} {locale === "zh" ? "篇" : "papers"} · {track.acceptanceRate}%</small></i>)}</div></div>}
                {!!monitor?.coverage?.length && <div className="v2-coverage-ledger"><span>{locale === "zh" ? "探索覆盖" : "Discovery coverage"}</span><div>{monitor.coverage.slice(0, 8).map((source) => <i className={source.healthy ? "healthy" : "degraded"} key={coverageIdentity(source)} title={source.channel}><b />{source.sourceKey.replace(/_/g, " ")}<small>+{source.newCandidates}</small></i>)}</div></div>}
                <p>{t.autoVisit}</p>
              </details>
              </div>
            </section>}

            {!workspaceLoadFailed&&discoveryBrief&&<TaskBriefEvidence key={discoveryBrief.snapshotId} spaceId={activeSpace.id}
              brief={discoveryBrief} locale={locale} demo={demo} onRead={id=>void openRoutePaper(id,"today")}
              overview={discoveryBriefOverview&&<MathText inline>{discoveryBriefOverview}</MathText>}/>}

            {todaySurface==="records"&&<section id="today-reminders" className="pi-today-alerts" aria-label={locale==="zh"?"待处理提醒":"Pending alerts"}>
              {pendingActionNotifications.length>0?<><header>
                <h2>{locale==="zh"?`${pendingActionNotifications.length} 条未读`:`${pendingActionNotifications.length} unread`}</h2>
                <button type="button" onClick={()=>void markNotificationsRead()}>{locale==="zh"?"全部标为已读":"Mark all as read"}</button>
              </header>
              <ul>{pendingActionNotifications.map(notification=><li key={notification.id}>
                <div><small>{formatNotificationTime(notification.createdAt,locale)}</small>
                  <h3><MathText inline>{locale==="zh"?notification.titleZh:notification.titleEn}</MathText></h3>
                  <p><MathText>{locale==="zh"?notification.bodyZh:notification.bodyEn}</MathText></p>
                </div>
                <button type="button" onClick={()=>openResearchNotification(notification)}>{notificationActionLabel(notification.kind,locale)} →</button>
              </li>)}</ul></>:<p role="status">{locale==="zh"?"暂无未读提醒":"No unread alerts"}</p>}
            </section>}
              {todaySurface==="discovery" && <> {Boolean(activityGroups.length) && <details className="v2-activity-log" open={notificationsExpanded} onToggle={(event) => setNotificationsExpanded(event.currentTarget.open)}><summary><span><strong>{locale === "zh" ? "Pi 运行记录" : "Pi activity"}</strong><small>{locale === "zh" ? "扫描和恢复信息，不计入待处理" : "Scan activity, not an action item"}</small></span><b>{notificationsExpanded ? (locale === "zh" ? "收起" : "Close") : (locale === "zh" ? "查看" : "View")} ＋</b></summary><div>{activityGroups.slice(0, 7).map((activity) => <article key={activity.key}><span>✓</span><div><strong>{locale === "zh" ? "扫描完成" : "Scan complete"}{activity.recovered ? (locale === "zh" ? " · 已从断点续跑" : " · resumed from checkpoint") : ""}</strong><p><MathText>{locale === "zh" ? activity.primary.bodyZh : activity.primary.bodyEn}</MathText></p><small>{formatNotificationTime(activity.primary.createdAt, locale)}</small></div><button type="button" onClick={() => openTodaySurface("discovery")}>{locale === "zh" ? "扫描详情" : "Scan details"} →</button></article>)}</div></details>} </>}
            </div>

            {SHOW_INTERNAL_QUALITY_UI && monitor?.pilotEvaluation && <section className="v2-pilot-evaluation"><header><div><p className="v2-kicker warm">{locale === "zh" ? "7 天真实试运行" : "7-DAY LIVE PILOT"}</p><h2>{monitor.pilotEvaluation.complete ? (locale === "zh" ? "试运行周期已完成" : "Pilot period complete") : (locale === "zh" ? `第 ${monitor.pilotEvaluation.elapsedDays || 0} / 7 天` : `Day ${monitor.pilotEvaluation.elapsedDays || 0} of 7`)}</h2></div><strong>{monitor.pilotEvaluation.succeeded}/{monitor.pilotEvaluation.attempts}<small>{locale === "zh" ? "成功扫描" : "successful scans"}</small></strong></header><div>{monitor.pilotEvaluation.criteria.map((criterion) => <article className={criterion.status} key={criterion.id}><span>{criterion.status === "pass" ? "✓" : criterion.status === "watch" ? "!" : "·"}</span><div><strong>{pilotCriterionLabel(criterion.id, locale)}</strong><small>{criterion.id === "paperQuality" ? (locale === "zh" ? `${criterion.value} 次错误类型反馈` : `${criterion.value} wrong-type reports`) : criterion.id === "horizons" ? `${criterion.value}/3` : criterion.id === "deduplication" ? (locale === "zh" ? `${criterion.value} 次重复已避免` : `${criterion.value} duplicates avoided`) : `${criterion.value}%`}</small></div><b>{criterion.status === "pass" ? (locale === "zh" ? "达标" : "Pass") : criterion.status === "watch" ? (locale === "zh" ? "观察" : "Watch") : (locale === "zh" ? "等待数据" : "Waiting")}</b></article>)}</div><footer><span><MathText inline>{locale === "zh" ? `可靠性 ${monitor.pilotEvaluation.summary.reliability}% · 接受率 ${monitor.pilotEvaluation.summary.acceptanceRate}% · 每篇有效推荐约 ${monitor.pilotEvaluation.summary.tokensPerRecommendation || 0} token` : `${monitor.pilotEvaluation.summary.reliability}% reliability · ${monitor.pilotEvaluation.summary.acceptanceRate}% acceptance · ${monitor.pilotEvaluation.summary.tokensPerRecommendation || 0} tokens per useful recommendation`}</MathText></span></footer></section>}

            {todaySurface==="discovery" && SHOW_INTERNAL_QUALITY_UI && monitor?.operationsDashboard && <section className="v2-operations-dashboard"><header><div><p className="v2-kicker">{locale === "zh" ? "发现质量" : "DISCOVERY QUALITY"}</p><h2>{locale === "zh" ? "每次扫描是否真的带来新的、有用的论文" : "Whether each scan finds genuinely new, useful work"}</h2></div><small>{locale === "zh" ? `近 ${monitor.operationsDashboard.periodDays} 天真实运行数据` : `Last ${monitor.operationsDashboard.periodDays} days of real activity`}</small></header><div className="v2-operations-metrics"><article><span>{locale === "zh" ? "新候选" : "New candidates"}</span><strong>{monitor.operationsDashboard.totals.newCandidates}</strong><small>{monitor.operationsDashboard.totals.candidates} {locale === "zh" ? "篇独立候选" : "unique candidates"}</small></article><article><span>{locale === "zh" ? "去重节省" : "Duplicates avoided"}</span><strong>{monitor.operationsDashboard.totals.duplicatesAvoided}</strong><small>{monitor.operationsDashboard.totals.duplicateAvoidanceRate}% {locale === "zh" ? "无需重复交给 LLM" : "kept away from the LLM"}</small></article><article><span>{locale === "zh" ? "深审入选率" : "Review yield"}</span><strong>{monitor.operationsDashboard.totals.recommendationYield}%</strong><small>{monitor.operationsDashboard.totals.recommended} / {monitor.operationsDashboard.totals.reviewed} {locale === "zh" ? "篇入选" : "selected"}</small></article><article><span>{locale === "zh" ? "用户接受率" : "Acceptance"}</span><strong>{monitor.operationsDashboard.totals.acceptanceRate}%</strong><small>{monitor.operationsDashboard.totals.tokensPerRecommendation ? `${Math.round(monitor.operationsDashboard.totals.tokensPerRecommendation / 100) / 10}k token / ${locale === "zh" ? "推荐" : "recommendation"}` : (locale === "zh" ? "等待更多反馈" : "Awaiting feedback")}</small></article></div><div className="v2-operations-body"><div className="v2-scan-trend"><h3>{locale === "zh" ? "每日发现趋势" : "Daily discovery trend"}</h3>{monitor.operationsDashboard.daily.length ? monitor.operationsDashboard.daily.map((day) => <div key={day.date}><time>{day.date.slice(5)}</time><i><b style={{ width: `${Math.max(3, day.candidates / operationsMaxCandidates * 100)}%` }} /></i><span>+{day.newCandidates}</span><em>{day.recommended} {locale === "zh" ? "入选" : "selected"}</em></div>) : <p>{locale === "zh" ? "完成第一轮新版本扫描后，这里会开始记录趋势。" : "Trend data will appear after the first scan on this version."}</p>}</div><div className="v2-horizon-performance"><h3>{locale === "zh" ? "三层覆盖效率" : "Three-horizon efficiency"}</h3>{monitor.operationsDashboard.horizons.map((item) => <article key={item.horizon}><span>{item.horizon === "days" ? t.daysHorizon : item.horizon === "months" ? t.monthsHorizon : t.yearsHorizon}</span><strong>{item.discoveryYield}%</strong><small>{item.branches} {locale === "zh" ? "条分支" : "branches"} · {item.cooling} {locale === "zh" ? "条降频" : "cooling"}</small></article>)}</div></div>{Boolean(monitor.explorationLedger?.length) && <details className="v2-exploration-ledger"><summary><span><b>{locale === "zh" ? "持续探索账本" : "Continuous exploration ledger"}</b><small>{locale === "zh" ? "Pi 记录每条检索分支的位置；低收益分支自动降频，之后再回访。" : "Pi remembers each branch position, cools low-yield paths, and revisits them later."}</small></span><strong>{monitor.explorationLedger?.length} →</strong></summary><div>{monitor.explorationLedger?.slice(0, 16).map((branch) => <article className={branch.status} key={`${branch.horizon}:${branch.id}`}><header><span>{branch.horizon === "days" ? t.daysHorizon : branch.horizon === "months" ? t.monthsHorizon : t.yearsHorizon} · {branch.channel}</span><b>{explorationStatusLabel(branch.status, locale)}</b></header><p>{branch.queryText || branch.sourceKey.replace(/_/g, " ")}</p><footer><span>{locale === "zh" ? "游标" : "cursor"} {branch.nextCursor}</span><span>{branch.attempts} {locale === "zh" ? "轮" : "rounds"}</span><span>{branch.newCandidates}/{branch.candidates} {locale === "zh" ? "新发现" : "new"}</span><strong>{branch.discoveryYield}%</strong></footer></article>)}</div></details>}</section>}

            {todaySurface==="discovery" && !!monitor?.mapChanges?.length && <details className="v2-route-changes v2-route-changes-compact"><summary><span><strong>{locale === "zh" ? "研究路线变化" : "Research route changes"}</strong><small>{monitor.mapChanges.length} {locale === "zh" ? "项更新" : "updates"}</small></span><b>＋</b></summary><div>{monitor.mapChanges.slice(0, 3).map((change) => { const kind = routeChangeKindLabel(change.kind); return <article key={change.id}><InterfaceIcon name={kind.symbol} /><div><small><MathText inline>{locale === "zh" ? change.trackTitleZh : change.trackTitleEn}</MathText> · {locale === "zh" ? kind.zh : kind.en}{change.kind === "new_evidence" ? ` · ${change.confidence}%` : ""}</small><h3><MathText inline>{change.kind === "new_evidence" ? change.paperTitle : locale === "zh" ? change.titleZh : change.titleEn}</MathText></h3><p><MathText>{locale === "zh" ? change.summaryZh : change.summaryEn}</MathText></p></div></article>; })}</div><footer><button type="button" onClick={() => navigate("threads")}>{locale === "zh" ? "查看研究路线" : "Open research routes"} →</button></footer></details>}



          </main>
        )}
    </>
  );
}

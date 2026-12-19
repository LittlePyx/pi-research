"use client";
import { WorkspaceAccess } from "./workspace-access";
import { SpaceManagementList } from "./space-management-list";
import ShareSnapshotDialog from "./share-snapshot-dialog";
import { ModelSettingsPanel } from "./model-settings-panel";
import { DraftRecovery } from "./draft-recovery";
import { sessionDraftKey, writeSessionDraft } from "../../lib/session-draft";
import { ImportProfileReview } from "./import-profile-review";
import { workspaceHash } from "../../lib/workspace-navigation";
import { ResearchSourceSuggestions } from "./research-source-suggestions";
import { lazy, Suspense } from "react";
import { MathText } from "./math-text";
import { InterfaceIcon } from "./interface-icon";
import type { ImportSourceKind } from "../../lib/research-profile";
import { initials, defaultSpaceName, modelDisplayName, MATERIAL_FILE_LIMIT, MATERIAL_CHAR_LIMIT } from "./research-app-support";
import { formatAskEvidenceBadge, formatAskModelSummary } from "../../lib/ask-evidence-presentation";
const AnswerMarkdown = lazy(() => import("./answer-markdown").then(module => ({ default: module.AnswerMarkdown })));
import type { ResearchAppController } from "./use-research-app-controller";

export function ResearchAppDialogs({ ctx }: { ctx: ResearchAppController }) {
  const { activeSpace, addMaterialFiles, analyzeResearchImport, analyzingImport, answer, answerEvidenceDepth, answerFullTextAnchors, answerMode, answerModel, answerProvider, askContext, askError, askVisible, asking, attachCurrentAskContext, authorDraft, changeModelDraftProvider, changeSpaceList, checkingModel, chooseFeedbackReason, closeModelSettings, connectedModel, connectedProvider, creatingSpace, credentialFailureRecovered, deletedSpaces, demo, editImportAnalysis, explorationDraft, feedbackBusy, feedbackNote, feedbackPrompt, feedbackReceipt, fileInputRef, folderInputRef, historyPapers, importDraft, importFiles, importOpen, importSourceKind, independentVerificationActive, locale, mobileNav, modelApiKey, modelConnectionCopy, modelConnectionState, modelCredentialSource, modelDraftBaseUrl, modelDraftName, modelDraftProvider, modelDraftVerifier, modelSettingsError, modelSettingsOpen, monitor, navigationIssue, newSpace, nextReadingId, openRecommendationMemory, openRoutePaper, paperReturnView, parsingMaterials, pastedMaterial, question, recordPaperEngagement, recoveryHash, refreshModelStatus, removeBrowserModelCredential, requestedLocation, researchMap, resumeAfterModelConnection, safetyConfirmed, saveFeedback, saveImportDecision, saveModelCredential, saveSourceSettings, savingImport, savingPreferences, scanIsActive, selectedMonitorPaper, setAskContext, setAskError, setAskOpen, setAuthorDraft, setExplorationDraft, setFeedbackNote, setFeedbackPrompt, setFeedbackReceipt, setImportFiles, setImportOpen, setImportSourceKind, setMobileNav, setModelApiKey, setModelDraftBaseUrl, setModelDraftName, setModelDraftVerifier, setModelSettingsError, setNewSpace, setPastedMaterial, setQuestion, setSafetyConfirmed, setSnapshotDraft, setSourceSection, setSourceSettingsOpen, setSpaceDialog, setSpaceSection, setVenueDraft, snapshotDraft, sourceSection, sourceSettingsOpen, spaceCreateError, spaceDeletionEnabled, spaceDialog, spaceSection, spaces, submitQuestion, submitSpace, switchSpace, t, toast, user, venueDraft, view, workspaceSession } = ctx;
  const askEvidenceBadge = answerMode === "deepseek" ? formatAskEvidenceBadge({ evidenceDepth: answerEvidenceDepth, fullTextAnchors: answerFullTextAnchors, locale }) : null;
  const askModelLabel = answerMode === "deepseek"
    ? formatAskModelSummary({
        provider: answerProvider || connectedProvider,
        model: answerModel || connectedModel,
        fallbackModelLabel: modelDisplayName(answerModel || connectedModel),
        independentVerification: independentVerificationActive,
        locale,
      })
    : t.setupRequired;
  return (
    <>
      {snapshotDraft?.spaceId === activeSpace.id && <ShareSnapshotDialog draft={snapshotDraft} locale={locale}
        onClose={()=>setSnapshotDraft(null)}
        onCreated={()=>{
          if(snapshotDraft.kind==="paper"&&selectedMonitorPaper?.id===snapshotDraft.papers[0]?.id)
            recordPaperEngagement(selectedMonitorPaper,"share",{context:"paper_detail"});
        }}/>}
      {spaceDialog && (
        <div className="v2-modal pi-dialog-workspace" data-pi-dialog="space" tabIndex={-1} role="dialog" aria-modal="true" aria-label={t.spaceDialogTitle}>
          <button className="v2-modal-backdrop" type="button" aria-label={t.close} onClick={() => setSpaceDialog(false)} />
          <div className="v2-space-modal">
            <div className="v2-modal-head"><div><h2>{t.spaceDialogTitle}</h2><p>{t.spaceDialogIntro}</p></div><button type="button" aria-label={t.close} onClick={() => setSpaceDialog(false)}>×</button></div>
            <nav className="pi-dialog-nav" aria-label={locale === "zh" ? "空间管理" : "Manage spaces"}>{[["existing", "切换空间", "Switch space"], ["new", "新建空间", "New space"], ["deleted", "已删除", "Deleted"], ["identity", "访问与恢复", "Access & recovery"]].map(([id, zh, en]) => <button type="button" key={id} aria-pressed={spaceSection === id} onClick={() => setSpaceSection(id)}>{locale === "zh" ? zh : en}{id==='deleted'&&deletedSpaces.length>0?` (${deletedSpaces.length})`:''}</button>)}</nav>
            {spaceSection==='identity'&&<WorkspaceAccess session={workspaceSession} locale={locale} demo={demo} returnHash={navigationIssue==="space"&&requestedLocation?workspaceHash(requestedLocation):recoveryHash}/>}
            <div className="v2-space-list" hidden={spaceSection !== "existing"}>
              <SpaceManagementList spaces={spaces} activeId={activeSpace.id} locale={locale} available={spaceDeletionEnabled} onSelect={switchSpace} onChanged={changeSpaceList}/>
            </div>
            <div className="v2-space-list" hidden={spaceSection!=='deleted'}><SpaceManagementList spaces={deletedSpaces} locale={locale} removed available={spaceDeletionEnabled} onChanged={changeSpaceList}/></div>
            <form className="v2-new-space-form" hidden={spaceSection !== "new"} onSubmit={submitSpace}>
              <p className="v2-kicker">{t.createSpaceTitle}</p>
              {spaceCreateError && <p role="alert" className="pi-space-create-error">{spaceCreateError}</p>}
              {!demo&&<div className="pi-quantum-template">
                <p>{locale==="zh"?"量子实验论文与阅读线索，可加入你的空间。":"Add curated quantum experiments and reading notes to your workspace."}</p>
                <button type="button" disabled={creatingSpace} onClick={()=>void submitSpace(null,true)}>{locale==="zh"?"添加「量子物理实验」空间":"Add Quantum Physics Experiments"}</button>
              </div>}
              <div><label><span>{t.spaceName}</span><input required value={newSpace.name} onChange={(event) => setNewSpace((current) => ({ ...current, name: event.target.value }))} placeholder={locale === "zh" ? "例如：量子信息" : "e.g. Quantum Information"} /></label><label><span>{t.memberName}</span><input value={newSpace.memberName} onChange={(event) => setNewSpace((current) => ({ ...current, memberName: event.target.value }))} placeholder={user.displayName} /></label></div>
              <label><span>{t.spaceScope}</span><textarea value={newSpace.description} onChange={(event) => setNewSpace((current) => ({ ...current, description: event.target.value }))} placeholder={locale === "zh" ? "这个空间只关注哪些具体问题？" : "Which specific questions belong in this space?"} /></label>
              <div className="v2-form-actions"><button type="button" onClick={() => setSpaceDialog(false)}>{t.cancel}</button><button type="submit" title={demo ? "请返回正式工作区创建空间" : undefined} disabled={demo || creatingSpace || !newSpace.name.trim()}>{creatingSpace ? t.creating : t.create} →</button></div>
            </form>
          </div>
        </div>
      )}

      {sourceSettingsOpen && monitor?.preferences && (
        <div className="v2-modal pi-dialog-workspace" data-pi-dialog="sources" tabIndex={-1} role="dialog" aria-modal="true" aria-label={t.sourceSettingsTitle}>
          <button className="v2-modal-backdrop" type="button" aria-label={t.close} onClick={() => setSourceSettingsOpen(false)} />
          <div className="v2-source-settings">
            <div className="v2-modal-head"><div><p className="v2-kicker">{t.prioritySources}</p><h2>{locale === "zh" ? "关注来源" : "Followed sources"}</h2><p>{defaultSpaceName(activeSpace.name, locale)} · {monitor.preferences.userModified ? (locale === "zh" ? "使用你保存的关注名单" : "Using your saved selection") : (locale === "zh" ? "已按研究方向自动启用" : "Applied automatically for your research direction")}</p></div><button type="button" aria-label={t.close} onClick={() => setSourceSettingsOpen(false)}>×</button></div>
            <form onSubmit={(event) => { event.preventDefault(); void saveSourceSettings(false); }}>
              <nav className="pi-dialog-nav" aria-label={locale === "zh" ? "来源设置" : "Source settings"}>{[["suggested", "建议来源", "Suggestions"], ["manual", "来源与作者", "Sources & authors"], ["range", "探索范围", "Exploration"]].map(([id, zh, en]) => <button type="button" key={id} aria-pressed={sourceSection === id} onClick={() => setSourceSection(id)}>{locale === "zh" ? zh : en}</button>)}</nav>
              <div hidden={sourceSection !== "suggested"}>
              <ResearchSourceSuggestions key={activeSpace.id} spaceId={activeSpace.id} locale={locale} demo={demo} followed={monitor.preferences.priorityVenues} selected={venueDraft.split(/\r?\n/).map(s => s.trim()).filter(Boolean)} onChange={titles => setVenueDraft(titles.join("\n"))} onOpenPaper={id => { setSourceSettingsOpen(false); void openRoutePaper(id, view === "paper-detail" ? paperReturnView : view); }} /></div>
              <fieldset hidden={sourceSection !== "range"} className="v2-exploration-mode"><legend>{locale === "zh" ? "每日探索强度" : "Daily exploration range"}</legend><div>{(["focused", "balanced", "open"] as const).map((mode) => <button type="button" key={mode} aria-pressed={explorationDraft === mode} className={explorationDraft === mode ? "active" : ""} onClick={() => setExplorationDraft(mode)}><strong>{mode === "focused" ? (locale === "zh" ? "聚焦" : "Focused") : mode === "balanced" ? (locale === "zh" ? "平衡" : "Balanced") : (locale === "zh" ? "开放" : "Open")}</strong><small>{mode === "focused" ? (locale === "zh" ? "紧贴核心方向" : "Core directions only") : mode === "balanced" ? (locale === "zh" ? "核心＋相邻线索" : "Core + adjacent leads") : (locale === "zh" ? "主动跨方向探索" : "Broader cross-field search")}</small></button>)}</div></fieldset>
              <section hidden={sourceSection !== "manual"} className="pi-source-manual"><label><span>{locale === "zh" ? "已选择的来源（可补充或直接编辑）" : "Selected sources (add or edit directly)"}</span><textarea value={venueDraft} onChange={(event) => setVenueDraft(event.target.value)} rows={10} /></label>
              <label><span>{locale === "zh" ? "持续追踪的作者（每行一位）" : "Tracked authors (one per line)"}</span><textarea value={authorDraft} onChange={(event) => setAuthorDraft(event.target.value)} rows={5} placeholder={locale === "zh" ? "例如：Terence Tao" : "e.g. Terence Tao"} /></label>
              {Boolean(monitor.suggestedAuthors?.length) && <div className="v2-author-suggestions"><span>{locale === "zh" ? "根据已接受论文建议" : "Suggested from accepted papers"}</span><div>{monitor.suggestedAuthors?.slice(0, 10).map((author) => <button type="button" key={author} onClick={() => setAuthorDraft((current) => Array.from(new Set([...current.split(/\r?\n/).filter(Boolean), author])).join("\n"))}>＋ {author}</button>)}</div></div>}
              </section><div className="v2-source-settings-actions"><button type="button" onClick={() => void saveSourceSettings(true)} disabled={savingPreferences}>{t.resetSources}</button><button type="button" title={demo ? (locale === "zh" ? "演示不执行扫描" : "Scanning is unavailable in the demo") : undefined} disabled={demo || savingPreferences || !venueDraft.trim() || scanIsActive} onClick={() => void saveSourceSettings(false, true)}>{locale === "zh" ? "保存并扫描" : "Save and scan"}</button><button type="submit" disabled={savingPreferences || !venueDraft.trim()}>{savingPreferences ? t.savingSources : (locale === "zh" ? "保存关注来源" : "Save sources")} →</button></div>
            </form>
          </div>
        </div>
      )}

      {modelSettingsOpen && (
        <div className="v2-modal pi-dialog-workspace" data-pi-dialog="model" tabIndex={-1} role="dialog" aria-modal="true" aria-label={locale === "zh" ? "AI 模型设置" : "AI model settings"}>
          <button className="v2-modal-backdrop" type="button" aria-label={t.close} onClick={closeModelSettings} />
          <ModelSettingsPanel title={locale === "zh" ? "模型设置" : "Model settings"} locale={locale} demo={demo}
            model={modelDisplayName(connectedModel || "deepseek-flash")} provider={connectedProvider}
            draftProvider={modelDraftProvider} draftModel={modelDraftName} draftBaseUrl={modelDraftBaseUrl} draftVerifierModel={modelDraftVerifier}
            independentVerification={independentVerificationActive}
            status={modelConnectionCopy.modal} connected={modelConnectionState === "connected"}
            credentialSource={modelCredentialSource} busy={checkingModel} apiKey={modelApiKey} error={modelSettingsError}
            recovered={credentialFailureRecovered} recoveryDetail={locale === "zh" ? `${monitor?.scanJob?.discoveredCount || 0} 篇候选和 ${monitor?.scanJob?.reviewedCount || 0}/${monitor?.scanJob?.candidateCount || 0} 篇筛选进度均已保留。` : `${monitor?.scanJob?.discoveredCount || 0} candidates and ${monitor?.scanJob?.reviewedCount || 0}/${monitor?.scanJob?.candidateCount || 0} screening progress retained.`}
            onClose={closeModelSettings} onCheck={() => void refreshModelStatus()} onKey={value => { setModelApiKey(value); setModelSettingsError(""); }}
            onProviderChange={changeModelDraftProvider} onModelChange={value => { setModelDraftName(value); setModelSettingsError(""); }}
            onBaseUrlChange={value => { setModelDraftBaseUrl(value); setModelSettingsError(""); }} onVerifierModelChange={value => { setModelDraftVerifier(value); setModelSettingsError(""); }}
            onSave={() => void saveModelCredential()} onRemove={() => void removeBrowserModelCredential()} onResume={resumeAfterModelConnection} />
        </div>
      )}

      {feedbackPrompt && (
        <div className="v2-modal pi-dialog-workspace" data-pi-dialog="feedback" tabIndex={-1} role="dialog" aria-modal="true" aria-label={locale === "zh" ? "反馈原因" : "Feedback reason"}>
          <button className="v2-modal-backdrop" type="button" aria-label={t.close} onClick={() => setFeedbackPrompt(null)} />
          <div className="v2-feedback-reason">
            <div className="v2-modal-head"><div><p className="v2-kicker">{locale === "zh" ? "偏好反馈" : "PREFERENCE FEEDBACK"}</p><h2>{feedbackPrompt.kind === "relevant" ? (locale === "zh" ? "为什么适合？" : "Why is this useful?") : (locale === "zh" ? "为什么不适合？" : "Why is this not useful?")}</h2><p><MathText>{feedbackPrompt.paper.title}</MathText></p></div><button type="button" aria-label={t.close} onClick={() => setFeedbackPrompt(null)}>×</button></div>
            <label><span>{locale === "zh" ? "可选：补充一句具体原因" : "Optional: add a specific note"}</span><textarea disabled={feedbackBusy} value={feedbackNote} maxLength={500} onChange={(event) => setFeedbackNote(event.target.value)} placeholder={locale === "zh" ? "例如：这个证明策略正好可用于我正在处理的边界情形。" : "For example: this proof strategy fits the boundary case I am working on."} /></label>
            <div className="v2-feedback-options">{(feedbackPrompt.kind === "relevant" ? [
              ["topic_fit", "主题正好相关", "Strong topic fit"], ["method_fit", "方法值得借鉴", "Useful method"], ["solves_question", "回应了我的问题", "Addresses my question"], ["foundational", "是重要基础工作", "Important foundation"], ["surprising", "带来新方向或反直觉结果", "Surprising new direction"],
            ] : [
              ["topic_drift", "偏离我的研究范围", "Outside my scope"], ["too_shallow", "内容太浅或增量太小", "Too shallow or incremental"], ["weak_evidence", "证据或方法不够可靠", "Weak evidence or method"], ["duplicate_known", "内容很好，但我已掌握", "Valuable, but already mastered"], ["wrong_type", "不是我需要的论文类型", "Wrong kind of paper"],
            ]).map(([code, zh, en]) => <button type="button" key={code} disabled={feedbackBusy} onClick={() => chooseFeedbackReason(code)}><span>{feedbackPrompt.kind === "relevant" ? "＋" : "—"}</span><strong>{locale === "zh" ? zh : en}</strong><b>→</b></button>)}</div>

            <small>{feedbackPrompt.kind === "relevant" && (feedbackPrompt.paper.discoveryOrigin || feedbackPrompt.paper.discoveryTrack)
              ? (locale === "zh"
                ? "确认后，已通过质量核验的论文会按最终证据归属加入对应路线，并触发路线重新判断。"
                : "After confirmation, a quality-verified paper is assigned to its evidence-supported route and triggers reassessment.")
              : (locale === "zh" ? "选择后会写入当前研究空间；明确反馈不会与其他研究方向混用。" : "Your choice is stored only in this research space.")}</small>
          </div>
        </div>
      )}

      {importOpen && (
        <div className="v2-modal pi-dialog-workspace" data-pi-dialog="import" tabIndex={-1} role="dialog" aria-modal="true" aria-label={t.importResearch}>
          <button className="v2-modal-backdrop" type="button" aria-label={t.close} onClick={() => { if (!analyzingImport && !savingImport) setImportOpen(false); }} />
          <div className="v2-import-modal">
            <div className="v2-modal-head"><div><p className="v2-kicker">{defaultSpaceName(activeSpace.name, locale)} · {t.privateSpace}</p><h2>{importDraft ? t.importDraftTitle : t.importResearch}</h2><p>{importDraft ? t.importDraftNote : (demo ? (locale === "zh" ? "演示可预览导入界面；分析资料请前往正式工作区。" : "Preview importing here; analyze materials in your workspace.") : (locale === "zh" ? "选择资料，生成草稿，再审阅确认。" : "Choose materials, generate a draft, then review and confirm."))}</p></div><button type="button" aria-label={t.close} disabled={analyzingImport || savingImport} onClick={() => setImportOpen(false)}>×</button></div>

            {!importDraft ? <div className="v2-import-body">
              <section className="v2-import-warning"><b>!</b><div><h3>{t.importSafetyTitle}</h3><p>{t.importSafetyBody}</p><small>{t.importSafetyProcess}</small></div></section>

              <div className="v2-import-kind" role="group" aria-label={locale === "zh" ? "资料类型" : "Material type"}>
                {(["chat", "published_paper", "public_project", "mixed"] as ImportSourceKind[]).map((kind) => <button type="button" key={kind} aria-pressed={importSourceKind === kind} className={importSourceKind === kind ? "active" : ""} onClick={() => setImportSourceKind(kind)}>{kind === "chat" ? (locale === "zh" ? "AI 项目 / 聊天" : "AI project / chats") : kind === "published_paper" ? (locale === "zh" ? "已发表论文" : "Published papers") : kind === "public_project" ? (locale === "zh" ? "公开项目材料" : "Public project material") : (locale === "zh" ? "混合资料" : "Mixed materials")}</button>)}
              </div>

              <div className="v2-import-pickers">
                <input ref={fileInputRef} hidden type="file" multiple accept=".pdf,.docx,.json,.md,.markdown,.txt,.html,.htm,.csv" onChange={(event) => void addMaterialFiles(event.target.files)} />
                <input ref={(node) => { folderInputRef.current = node; if (node) { node.setAttribute("webkitdirectory", ""); node.setAttribute("directory", ""); } }} hidden type="file" multiple onChange={(event) => void addMaterialFiles(event.target.files)} />
                <button type="button" onClick={() => fileInputRef.current?.click()} disabled={parsingMaterials || importFiles.length >= MATERIAL_FILE_LIMIT}><span>□</span><strong>{t.singleFile}</strong><small>PDF · DOCX · JSON · MD · TXT</small></button>
                <button type="button" onClick={() => folderInputRef.current?.click()} disabled={parsingMaterials || importFiles.length >= MATERIAL_FILE_LIMIT}><span>▦</span><strong>{t.folderUpload}</strong><small>{locale === "zh" ? "逐个提取可读文件" : "Extract readable files"}</small></button>
              </div>
              <p className="v2-import-support">{parsingMaterials ? (locale === "zh" ? "正在浏览器中提取文本…" : "Extracting text in your browser…") : t.supportedFiles}</p>

              <section className="v2-import-file-list"><div><h3>{t.selectedMaterials}</h3><span>{importFiles.length}/{MATERIAL_FILE_LIMIT}</span></div>{importFiles.length ? importFiles.map((file, index) => <div key={`${file.name}-${index}`}><span>□</span><p><strong>{file.name}</strong><small>{file.chars.toLocaleString()} {locale === "zh" ? "字符" : "characters"}{file.truncated ? ` · ${locale === "zh" ? "已截取" : "trimmed"}` : ""}</small></p><button type="button" aria-label={locale === "zh" ? "移除文件" : "Remove file"} onClick={() => setImportFiles((current) => current.filter((_, itemIndex) => itemIndex !== index))}>×</button></div>) : <p>{t.noMaterials}</p>}</section>

              <label className="v2-import-paste"><span>{t.pasteConversation}</span><textarea value={pastedMaterial} maxLength={MATERIAL_CHAR_LIMIT} onChange={(event) => setPastedMaterial(event.target.value)} placeholder={locale === "zh" ? "粘贴与当前研究空间有关的部分；先删除个人信息和不应外发的内容。" : "Paste only the part relevant to this space; remove personal or non-shareable content first."} /></label>

              <div className="v2-import-attestation"><input id="pi-import-safety" type="checkbox" aria-label={t.confirmPublic} checked={safetyConfirmed} onChange={(event) => setSafetyConfirmed(event.target.checked)} /><label htmlFor="pi-import-safety"><strong>{t.confirmPublic}</strong><small>{t.rawNotStored}</small></label></div>
              <div className="v2-import-actions"><button type="button" disabled={analyzingImport || parsingMaterials} onClick={() => setImportOpen(false)}>{t.cancel}</button><button type="button" onClick={() => void analyzeResearchImport()} title={demo ? (locale === "zh" ? "请在正式工作区分析资料" : "Analyze materials in your workspace") : undefined} disabled={demo || analyzingImport || parsingMaterials || !safetyConfirmed || (!importFiles.length && !pastedMaterial.trim())}>{analyzingImport ? t.analyzingMaterials : t.analyzeMaterials} →</button></div>
              {analyzingImport && <div className="v2-import-progress" role="status" aria-live="polite"><InterfaceIcon name="loading" className="pi-state-mark" /><div><strong>{t.analyzingMaterials}</strong><small>{locale === "zh" ? "正在整理研究方向、已有知识与开放问题。" : "Organizing research directions, existing knowledge, and open questions."}</small><i><b /></i></div></div>}
            </div> : <div className="v2-profile-draft">
              <p className="pi-review-meta">{t.rawNotStored} · {importDraft.fileNames.length} {locale === "zh" ? "个来源" : "sources"} · {modelDisplayName(importDraft.analysisModel)}</p>
              <ImportProfileReview key={importDraft.id} draft={importDraft} locale={locale} disabled={savingImport} onEdit={editImportAnalysis} />
              <div className="v2-import-actions"><button type="button" onClick={() => void saveImportDecision("discard")} disabled={savingImport}>{t.discardDraft}</button><button type="button" onClick={() => void saveImportDecision("confirm")} disabled={savingImport || !importDraft.analysis.researchOpportunities.length}>{savingImport ? t.savingSources : t.confirmProfile} →</button></div>
            </div>}
          </div>
        </div>
      )}

      {askVisible && (
        <div className="v2-modal v2-ask-modal" data-pi-dialog="ask" tabIndex={-1} role="dialog" aria-modal="true" aria-label={t.askTitle}>
          <button className="v2-modal-backdrop" type="button" aria-label={t.close} onClick={() => setAskOpen(false)} />
          <div className="v2-ask-panel">
            <div className="v2-modal-head"><div><p className="v2-kicker">{defaultSpaceName(activeSpace.name, locale)} · {t.privateSpace}</p><h2>{t.askTitle}</h2><p>{t.askScope}</p></div><button type="button" aria-label={t.close} onClick={() => setAskOpen(false)}>×</button></div>
            {demo && <p className="pi-demo-action-note">演示可试写问题和切换上下文；发送需返回正式工作区，演示不调用模型。</p>}
            <DraftRecovery key={sessionDraftKey(user.userId, activeSpace.id, "ask")} storageKey={sessionDraftKey(user.userId, activeSpace.id, "ask")} current={JSON.stringify({ question, context: askContext })} base="" locale={locale} onRestore={value => { try { const draft = JSON.parse(value); if (typeof draft.question === "string" && draft.context && Object.entries(draft.context).every(([key, id]) => ["paperId", "trackId", "routePaperId"].includes(key) && typeof id === "string")) { setQuestion(draft.question); setAskContext(draft.context); } } catch { setAskError(locale === "zh" ? "草稿暂时无法读取" : "Draft unavailable"); } }} /><form onSubmit={submitQuestion}><textarea aria-label={locale === "zh" ? "向 Pi 提问" : "Your question for Pi"} value={question} onChange={(event) => { setQuestion(event.target.value); if (!writeSessionDraft(sessionDraftKey(user.userId, activeSpace.id, "ask"), "", JSON.stringify({ question: event.target.value, context: askContext }))) setAskError(locale === "zh" ? "无法暂存问题，请在离开前复制保留。" : "Draft storage unavailable. Copy your question before leaving."); }} placeholder={t.askExample} /><div><span className={"v2-space-avatar tiny " + activeSpace.accent}>{initials(activeSpace.name)}</span><small>{defaultSpaceName(activeSpace.name, locale)} · {activeSpace.memberName}</small><button type="submit" disabled={demo || !question.trim() || asking}>{asking ? "···" : t.send + " ↑"}</button></div></form>
            {asking && <div className="v2-thinking"><InterfaceIcon name="loading" className="pi-state-mark" /><p>{t.thinking}<i><b /><b /><b /></i></p></div>}
            {(askContext.trackId || askContext.paperId) && <p className="pi-ask-context">{locale === "zh" ? "当前关联：" : "Attached: "}<MathText>{askContext.paperId ? (historyPapers.find(paper => paper.id === askContext.paperId)?.title || (selectedMonitorPaper?.id === askContext.paperId ? selectedMonitorPaper.title : (locale === "zh" ? "所选论文" : "Selected paper"))) : (() => { const route = researchMap.tracks.find(track => track.id === askContext.trackId); const paper = route?.papers.find(item => item.id === askContext.routePaperId); return paper?.title || (route ? locale === "zh" ? route.titleZh : route.titleEn : locale === "zh" ? "所选路线" : "Selected route"); })()}</MathText> <button type="button" disabled={asking} onClick={attachCurrentAskContext}>{locale === "zh" ? "改用当前页面" : "Use current page"}</button> <button type="button" disabled={asking} onClick={() => setAskContext({})}>{locale === "zh" ? "移除" : "Remove"}</button></p>}
            {askError && <div className="pi-ask-error" role="alert"><p>{askError}</p><button type="button" disabled={asking} onClick={() => void submitQuestion()}>{locale === "zh" ? "重新回答" : "Retry"}</button></div>}
            {answer && <div className="v2-answer"><div><InterfaceIcon name="synthesis" className="pi-state-mark" /><p className="v2-kicker">{answerMode === "deepseek" ? t.modelAnswer : t.previewMode}</p><small>{askModelLabel}</small></div>{askEvidenceBadge && <div className="pi-ask-evidence-depth" data-tone={askEvidenceBadge.tone} role="status"><strong>{askEvidenceBadge.label}</strong>{askEvidenceBadge.detail && <span>{askEvidenceBadge.detail}</span>}</div>}<Suspense fallback={<p role="status">{locale === "zh" ? "正在排版回答…" : "Formatting answer…"}</p>}><AnswerMarkdown>{answer}</AnswerMarkdown></Suspense><div><i />{t.isolated}</div></div>}
            {!answer && !asking && !askError && <div className="v2-ask-suggestions">{[t.askExample, locale === "zh" ? "这篇论文与我收藏的结果有什么直接关系？" : "How does this paper relate to results I saved?", locale === "zh" ? "这个方向最近真正改变了什么？" : "What actually changed in this field recently?"].map((item) => <button type="button" key={item} onClick={() => setQuestion(item)}>↗ {item}</button>)}</div>}
          </div>
        </div>
      )}

      {mobileNav && <button className="v2-mobile-backdrop" type="button" aria-label={t.close} onClick={() => setMobileNav(false)} />}
      {feedbackReceipt?.spaceId === activeSpace.id && <aside className="pi-feedback-receipt" role="status"><button className="pi-receipt-close" aria-label={locale === "zh" ? "关闭反馈回执" : "Close feedback receipt"} onClick={() => setFeedbackReceipt(null)}>×</button><strong>{locale === "zh" ? "反馈已记录" : "Feedback saved"}</strong><p><MathText>{feedbackReceipt.title}</MathText></p><small>{feedbackReceipt.effect}</small>{feedbackReceipt.error && <p role="alert">{feedbackReceipt.error}</p>}<div className="pi-receipt-actions">{nextReadingId && nextReadingId !== feedbackReceipt.paper.id && <button type="button" onClick={() => {setFeedbackReceipt(null);void openRoutePaper(nextReadingId,"today");}}>{locale === "zh" ? "继续下一篇推荐" : "Next recommended paper"} →</button>}<button disabled={feedbackBusy} onClick={() => saveFeedback(feedbackReceipt.paper, feedbackReceipt.kind, undefined, "", false)}>{feedbackBusy ? (locale === "zh" ? "保存中…" : "Saving…") : (locale === "zh" ? (feedbackReceipt.kind === "save" ? "撤销收藏" : "撤回判断") : "Withdraw feedback")}</button><button onClick={() => void openRecommendationMemory()}>{locale === "zh" ? "查看研究偏向" : "View research interests"} →</button></div></aside>}
      {toast && !feedbackReceipt && (typeof toast === "string"
        ? <div className="v2-toast"><span>✓</span>{toast}</div>
        : <div className="v2-toast" data-tone={toast.tone} role="status"><InterfaceIcon name="check" />{toast.message}</div>)}
    </>
  );
}

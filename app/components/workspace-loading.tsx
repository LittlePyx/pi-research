// The client and server use one copy of the recovery script, minified at build time.
declare const __PI_WORKSPACE_BOOTSTRAP__: string;

type LoadingProps = {
  locale: "zh" | "en";
  failed?: boolean | "changed";
  opening?: boolean;
  retryLocal?: () => void;
  retrySession?: () => void;
};

export function WorkspaceLoading({children,...props}: LoadingProps & {children?: React.ReactNode}) {
  return <main className="pi-workspace-welcome">
    <header><div className="pi-welcome-brand"><span className="pi-welcome-mark" aria-hidden="true"/><strong>Pi Research</strong></div></header>
    <section className="pi-welcome-layout">
      {children ?? <WorkspaceLoadingHeading {...props}/>}
    </section>
  </main>;
}

export function WorkspaceLoadingHeading({locale, failed: workspaceLoadFailed = false, opening = false, intro, preview, retryLocal, retrySession}: LoadingProps & {
  intro?:React.ReactNode;
  preview?:React.ReactElement;
}) {
  const zh=locale==="zh";
  const changed=workspaceLoadFailed==="changed";
  return <div className="pi-welcome-heading">
    <div role={intro ? undefined : workspaceLoadFailed?"alert":"status"}>
      {intro ?? <>
        <h1>{changed?(zh?"浏览器中的工作区已变化":"Your browser workspace changed"):workspaceLoadFailed?(zh?"研究空间暂时未能载入":"Workspace could not be loaded"):opening?(zh?"正在打开研究空间":"Opening your research space"):(zh?"正在读取你的工作区":"Loading your workspace")}</h1>
        <p>{changed?(zh?"已停止载入原工作区。请重新载入，核对当前工作区。":"Loading stopped. Reload to check your current workspace."):workspaceLoadFailed?(zh?"请检查网络连接后重试。当前链接会保留。":"Check your connection and try again. You’ll keep your current link."):opening?(zh?"空间已确认，正在载入阅读和研究工具。":"Workspace confirmed. Loading reading and research tools."):(zh?"先核对访问身份与已有空间。":"Checking workspace access and saved spaces.")}</p>
      </>}
    </div>
    {workspaceLoadFailed
      ?<button type="button" className="pi-workspace-reload" onClick={retryLocal ?? (()=>window.location.reload())}>{retryLocal?(zh?"重新核对空间":"Check spaces again"):(zh?"重新载入":"Retry loading")}</button>
      :<>
        {/* The same anchor must retain focus and its destination while React
            takes over the first draft, even in the middle of a tap. */}
        {(!intro || preview) && <div className={preview?"pi-wait-sample pi-welcome-links":"pi-wait-sample"}>
          <a className="pi-welcome-demo" href="/demo/brief" target="_blank" rel="noopener noreferrer"
            aria-label={zh?"先读一篇研究快报样刊":"Read a sample briefing in Chinese (中文)"}>
            {preview ? (zh?"快报样刊":"Sample (中文)") : (zh?"先读一篇研究快报样刊":"Read a sample briefing in Chinese")}<span aria-hidden="true">↗</span>
          </a>
          {preview}
          {!intro&&<p>{zh?"在新标签页打开，工作区会继续载入。":"Opens in a new tab while your workspace loads."}</p>}
        </div>}
        {!intro && <>
        <div className="pi-workspace-slow" hidden={!!retrySession}>
          <p>{zh?"载入时间较长。可以继续等候，或刷新当前链接。":"Taking longer than usual. You can wait or reload this link."}</p>
          <button id="pi-bootstrap-retry" type="button" className="pi-workspace-reload"
            ref={button=>{if(button)button.dataset.ready="true"}} onClick={()=>window.location.reload()}>
            {zh?"刷新页面":"Reload page"}
          </button>
          <script dangerouslySetInnerHTML={{__html:__PI_WORKSPACE_BOOTSTRAP__}}/>
        </div>
        {retrySession&&<div className="pi-workspace-slow" style={{animation:"none"}}>
          <p role="status">{zh?"身份核对较慢。可以继续等候，或在本页重试。":"Checking access is taking longer than usual. You can wait or retry here."}</p>
          <button type="button" id="pi-session-retry" className="pi-workspace-reload" onClick={retrySession}>
            {zh?"重新核对身份":"Retry access check"}
          </button>
        </div>}
        <noscript>请在浏览器中启用 JavaScript，然后刷新页面。 Enable JavaScript and reload this page.</noscript>
        </>}
      </>}
  </div>;
}

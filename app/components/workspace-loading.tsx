import {workspaceBootstrap} from "../../lib/workspace-bootstrap";

export function WorkspaceLoading({locale, failed: workspaceLoadFailed = false, opening = false}: {
  locale: "zh" | "en";
  failed?: boolean;
  opening?: boolean;
}) {
  const zh=locale==="zh";
  return <main className="pi-workspace-welcome">
    <header><div className="pi-welcome-brand"><span className="pi-welcome-mark" aria-hidden="true"/><strong>Pi Research</strong></div></header>
    <section className="pi-welcome-layout" role={workspaceLoadFailed?"alert":"status"}>
      <div className="pi-welcome-heading">
        <h1>{workspaceLoadFailed?(zh?"研究空间暂时未能载入":"Workspace could not be loaded"):opening?(zh?"正在打开研究空间":"Opening your research space"):(zh?"正在读取你的工作区":"Loading your workspace")}</h1>
        <p>{workspaceLoadFailed?(zh?"请检查网络连接后重试。当前链接会保留。":"Check your connection and try again. You’ll keep your current link."):opening?(zh?"空间已确认，正在载入阅读和研究工具。":"Workspace confirmed. Loading reading and research tools."):(zh?"先核对访问身份与已有空间。":"Checking workspace access and saved spaces.")}</p>
        {workspaceLoadFailed
          ?<button type="button" className="pi-workspace-reload" onClick={()=>window.location.reload()}>{zh?"重新载入":"Retry loading"}</button>
          :<>
            <div className="pi-workspace-slow">
              <p>{zh?"等候时间较长，请检查网络连接或刷新页面。":"Taking longer than usual. Check your connection or reload the page."}</p>
              <button id="pi-bootstrap-retry" type="button" className="pi-workspace-reload"
                ref={button=>{if(button)button.dataset.ready="true"}} onClick={()=>window.location.reload()}>
                {zh?"刷新页面":"Reload page"}
              </button>
              <script dangerouslySetInnerHTML={{__html:workspaceBootstrap}}/>
            </div>
            <noscript>请在浏览器中启用 JavaScript，然后刷新页面。 Enable JavaScript and reload this page.</noscript>
          </>}
      </div>
    </section>
  </main>;
}

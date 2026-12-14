import {workspaceBootstrap} from "../../lib/workspace-bootstrap";

type LoadingProps = {
  locale: "zh" | "en";
  failed?: boolean | "changed";
  opening?: boolean;
};

export function WorkspaceLoading({children,...props}: LoadingProps & {children?: React.ReactNode}) {
  return <main className="pi-workspace-welcome">
    <header><div className="pi-welcome-brand"><span className="pi-welcome-mark" aria-hidden="true"/><strong>Pi Research</strong></div></header>
    <section className="pi-welcome-layout">
      {children ?? <WorkspaceLoadingHeading {...props}/>}
    </section>
  </main>;
}

export function WorkspaceLoadingHeading({locale, failed: workspaceLoadFailed = false, opening = false}: LoadingProps) {
  const zh=locale==="zh";
  const changed=workspaceLoadFailed==="changed";
  return <div className="pi-welcome-heading">
    <div role={workspaceLoadFailed?"alert":"status"}>
      <h1>{changed?(zh?"浏览器中的工作区已变化":"Your browser workspace changed"):workspaceLoadFailed?(zh?"研究空间暂时未能载入":"Workspace could not be loaded"):opening?(zh?"正在打开研究空间":"Opening your research space"):(zh?"正在读取你的工作区":"Loading your workspace")}</h1>
      <p>{changed?(zh?"已关闭原来的表单。请重新载入，核对当前工作区。":"The previous form is closed. Reload to check your current workspace."):workspaceLoadFailed?(zh?"请检查网络连接后重试。当前链接会保留。":"Check your connection and try again. You’ll keep your current link."):opening?(zh?"空间已确认，正在载入阅读和研究工具。":"Workspace confirmed. Loading reading and research tools."):(zh?"先核对访问身份与已有空间。":"Checking workspace access and saved spaces.")}</p>
    </div>
    {workspaceLoadFailed
      ?<button type="button" className="pi-workspace-reload" onClick={()=>window.location.reload()}>{zh?"重新载入":"Retry loading"}</button>
      :<>
        <div className="pi-wait-sample">
          <a className="pi-welcome-demo" href="/demo/brief" target="_blank" rel="noopener noreferrer">
            {zh?"先读一篇研究快报样刊":"Read a sample briefing in Chinese"}<span aria-hidden="true">↗</span>
          </a>
          <p>{zh?"样刊在新标签页打开，工作区会继续载入。":"The briefing opens in a new tab while your workspace loads."}</p>
        </div>
        <div className="pi-workspace-slow">
          <p>{zh?"载入时间较长。可以继续等候，或刷新当前链接。":"Taking longer than usual. You can wait or reload this link."}</p>
          <button id="pi-bootstrap-retry" type="button" className="pi-workspace-reload"
            ref={button=>{if(button)button.dataset.ready="true"}} onClick={()=>window.location.reload()}>
            {zh?"刷新页面":"Reload page"}
          </button>
          <script dangerouslySetInnerHTML={{__html:workspaceBootstrap}}/>
        </div>
        <noscript>请在浏览器中启用 JavaScript，然后刷新页面。 Enable JavaScript and reload this page.</noscript>
      </>}
  </div>;
}

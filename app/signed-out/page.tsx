import { WorkspaceDocumentLink } from "../components/workspace-document-link";
import "../workspace-access.css";
import {cookies} from "next/headers";
export const dynamic="force-dynamic";

export default async function SignedOut({searchParams}:{searchParams:Promise<{lang?:string}>}) {
  const en=(await searchParams).lang==="en";
  const exited=(await cookies()).get("pi_workspace_signed_out")?.value==="1";
  return <main className="pi-workspace-welcome" lang={en?"en":"zh-CN"}>
    <header><div className="pi-welcome-brand"><span className="pi-welcome-mark" aria-hidden="true"/><strong>Pi Research</strong></div></header>
    <section className="pi-welcome-layout pi-welcome-card pi-exit-card">
      <h1>{exited?(en?"Signed out of Pi Research":"已退出 Pi Research"):(en?"Pi Research workspace":"Pi Research 工作区")}</h1>
      {exited?<><p>{en?"Sign in to restore a connected workspace, or start a new browser workspace.":"登录原账号可恢复已连接的工作区，也可以开始新的浏览器工作区。"}</p>
        <div className="pi-access-actions">{(["signin","guest"] as const).map(action=><form key={action} method="post" target="_top" action={"/api/workspace-session?action="+action+(action==="guest"?(en?"&lang=en":"&lang=zh"):"")}>
          <button className={action==="signin"?"pi-access-primary":undefined} type="submit">{action==="signin"?(en?"Sign in with ChatGPT":"登录 ChatGPT"):(en?"Start a new browser workspace":"开始新浏览器工作区")}</button>
        </form>)}</div>
        <a href={en?"/privacy?lang=en":"/privacy"}>{en?"Data & privacy":"数据与隐私"}</a>
      </>:<WorkspaceDocumentLink>{en?"Open workspace":"进入工作区"}</WorkspaceDocumentLink>}
    </section>
  </main>;
}

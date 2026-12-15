"use client";

import { Component, type ReactNode } from "react";
import { WorkspaceLoading } from "./workspace-loading";
import { reloadWorkspacePage } from "../../lib/client-chunk-recovery";

export class WorkspacePanelBoundary extends Component<{ locale: "zh" | "en"; initial?: boolean; selectionBar?: boolean; savedContent?: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    const zh = this.props.locale === "zh";
    // Use the inline welcome styles even when the workspace CSS itself failed.
    if (this.props.initial) return <WorkspaceLoading locale={this.props.locale}>
      <div className="pi-welcome-heading" role="alert">
        <h1>{zh ? "研究工具暂未载入" : "Research tools could not load"}</h1>
        <p>{zh ? "已找到你的研究空间。请检查网络连接后重新加载，无需再次创建。" : "We found your research space. Check your connection and reload. You don’t need to create it again."}</p>
        <button type="button" className="pi-workspace-reload" onClick={reloadWorkspacePage}>{zh ? "重新加载页面" : "Reload page"}</button>
      </div>
    </WorkspaceLoading>;
    return <>{this.props.savedContent}<section className={this.props.selectionBar ? "pi-route-selection-bar" : "pi-content-loading"} role="alert">
      <strong>{this.props.selectionBar ? (zh ? "比较选材栏暂未载入" : "The comparison tray could not load") :
        (zh ? "这部分暂未载入" : "This panel could not load")}</strong>
      <p>{zh ? "重新加载前，请先保存其他位置的编辑。未保存的内容可能丢失。" : "Save any edits elsewhere before reloading. Unsaved changes may be lost."}</p>
      <button type="button" onClick={reloadWorkspacePage}>{zh ? "重新加载页面" : "Reload page"}</button>
    </section></>;
  }
}

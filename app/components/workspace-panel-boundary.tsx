"use client";

import { Component, type ReactNode } from "react";
import { reloadWorkspacePage } from "../../lib/client-chunk-recovery";

export class WorkspacePanelBoundary extends Component<{ locale: "zh" | "en"; initial?: boolean; savedContent?: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    const zh = this.props.locale === "zh";
    return <>{this.props.savedContent}<section className="pi-content-loading" role="alert">
      <strong>{zh ? "这部分暂未载入" : "This panel could not load"}</strong>
      {!this.props.initial && <p>{zh ? "重新加载前，请先保存其他位置的编辑。未保存的内容可能丢失。" : "Save any edits elsewhere before reloading. Unsaved changes may be lost."}</p>}
      <button type="button" onClick={reloadWorkspacePage}>{zh ? "重新加载页面" : "Reload page"}</button>
    </section></>;
  }
}

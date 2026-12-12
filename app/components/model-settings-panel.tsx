"use client";

import { useState } from "react";

type Props = {
  title: string; locale: "zh" | "en"; demo: boolean; model: string;
  status: string; connected: boolean; credentialSource: "browser" | "server" | null;
  busy: boolean; apiKey: string; error: string; recovered: boolean; recoveryDetail: string;
  provider:"deepseek"|"bailian-cn"; onProvider:(value:"deepseek"|"bailian-cn")=>void; onConnect?:()=>void;
  onClose: () => void; onCheck: () => void; onKey: (value: string) => void;
  onSave: () => void; onRemove: () => void; onResume: () => void;
};

export function ModelSettingsPanel(props: Props) {
  const { locale, demo, busy, credentialSource } = props;
  const zh = locale === "zh";
  const [visible, setVisible] = useState(false);
  return <div className="v2-model-settings pi-model-panel">
    <header className="pi-model-heading"><h2>{props.title}</h2><button type="button" aria-label={zh ? "关闭" : "Close"} onClick={props.onClose}>×</button></header>
    <div className="pi-model-content">
      <section className="pi-model-provider" aria-label={zh ? "当前模型" : "Current model"}>
        <div className="pi-model-symbol" aria-hidden="true">∿</div>
        <div><strong>{demo||credentialSource?props.model:(zh?"尚未配置模型":"No model configured")}</strong><span>{demo ? (zh ? "模型预览" : "Model preview") : credentialSource === "server" ? (zh ? "平台配置" : "Host configuration") : credentialSource==="browser" ? (zh ? "当前浏览器" : "This browser") : (zh?"可连接账号或使用个人密钥":"Connect your account or use a personal key")}</span></div>
        {!demo && <span className={`pi-model-connection ${props.connected ? "connected" : ""}`} role="status"><i />{props.status}</span>}
      </section>
      {demo ? <section className="pi-model-demo">
        <h3>{zh ? "演示空间无需配置" : "No setup needed for the demo"}</h3>
        <p>{zh ? "你可以继续体验论文阅读与研究流程。连接模型后，即可在正式工作区使用 AI 问答和论文分析。" : "Explore reading and research here. Connect a model in your workspace to use AI questions and paper analysis."}</p>
        <div className="pi-model-footer"><button type="button" className="pi-model-secondary" onClick={props.onClose}>{zh ? "继续体验" : "Keep exploring"}</button><button type="button" className="pi-model-primary" onClick={() => window.location.assign("/")}>{zh ? "前往正式工作区" : "Open workspace"}<span aria-hidden="true">↗</span></button></div>
      </section> : <>
        {props.onConnect&&<p><button type="button" onClick={props.onConnect}>{zh?"连接 ChatGPT，使用站点模型":"Connect ChatGPT to use the site model"}</button></p>}
        <label>{zh?"个人密钥的签发平台":"Issuer of your personal key"} <select disabled={busy} value={props.provider} onChange={e=>{setVisible(false);props.onProvider(e.target.value as "deepseek"|"bailian-cn")}}><option value="deepseek">DeepSeek</option><option value="bailian-cn">{zh?"阿里云百炼（北京）":"Alibaba Cloud Model Studio (Beijing)"}</option></select></label>
        <form className="pi-model-form" onSubmit={event => { event.preventDefault(); setVisible(false); props.onSave(); }}>
          <div className="pi-model-field-title"><label htmlFor="pi-model-key">{credentialSource === "browser" ? (zh ? "替换 API Key" : "Replace API key") : "API Key"}</label><button type="button" className="pi-model-text" disabled={busy || !credentialSource || !!props.apiKey.trim()} onClick={props.onCheck}>{busy ? (zh ? "检测中…" : "Checking…") : (zh ? "检测已保存连接" : "Check saved connection")}</button></div>
          <div className="pi-model-input"><input id="pi-model-key" type={visible ? "text" : "password"} value={props.apiKey} aria-describedby={props.error?"pi-model-hint pi-model-error":"pi-model-hint"} disabled={busy} onChange={event => props.onKey(event.target.value)} placeholder={zh ? "粘贴所选平台的 API Key" : "Paste the selected provider’s API key"} autoComplete="off" spellCheck={false} /><button type="button" disabled={busy} aria-pressed={visible} onClick={() => setVisible(!visible)}>{visible ? (zh ? "隐藏" : "Hide") : (zh ? "显示" : "Show")}</button></div>
          <p id="pi-model-hint" className="pi-model-hint">{zh ? "请使用所选平台的 Key 验证 DeepSeek。验证成功后仅保存在当前浏览器，有效期 30 天。" : "Use a key from the selected provider to verify DeepSeek. Once verified, it stays in this browser for 30 days."}</p>
          {props.error && <p id="pi-model-error" className="pi-model-error" role="alert">{props.error}</p>}
          <div className="pi-model-footer">{credentialSource === "browser" ? <button className="pi-model-text pi-model-remove" type="button" disabled={busy} onClick={props.onRemove}>{zh ? "移除 Key" : "Remove key"}</button> : <button className="pi-model-secondary" type="button" onClick={props.onClose}>{zh ? "取消" : "Cancel"}</button>}<button className="pi-model-primary" type="submit" disabled={busy || !props.apiKey.trim()}>{busy ? (zh ? "正在验证…" : "Verifying…") : (zh ? "验证并保存" : "Verify & save")}</button></div>
        </form>
        {props.recovered && <section className="pi-model-recovery"><strong>{zh ? "连接已恢复，原有进度已保留" : "Connection restored; progress retained"}</strong><p>{props.recoveryDetail}</p><button className="pi-model-text" type="button" onClick={props.onResume}>{zh ? "继续扫描 →" : "Resume discovery →"}</button></section>}
        <details className="pi-model-details"><summary>{zh ? "凭据保存与后台扫描" : "Credential storage and background discovery"}</summary><p>{zh ? "Key 受保护地保存在当前浏览器，不写入论文数据库。网页发起的扫描和 AI 功能使用此配置；无人打开网页时的后台扫描仍需平台 Key。" : "The key is protected in this browser and is never stored in the paper database. Browser-started scans and AI use this configuration; unattended background scans require a host key."}</p></details>
      </>}
    </div>
  </div>;
}

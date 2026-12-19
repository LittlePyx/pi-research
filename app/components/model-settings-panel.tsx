"use client";

import type { ModelIssuer } from "../../lib/model-settings-request";
import { useState } from "react";

type Props = {
  title: string; locale: "zh" | "en"; demo: boolean; model: string;
  status: string; connected: boolean; credentialSource: "browser" | "server" | null;
  busy: boolean; apiKey: string; error: string; recovered: boolean; recoveryDetail: string;
  provider:ModelIssuer; onProvider:(value:ModelIssuer)=>void; onConnect?:()=>void;
  modelName:string; verifier:string; baseUrl:string;
  onModel:(s:string)=>void; onVerifier:(s:string)=>void; onBaseUrl:(s:string)=>void;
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
        <div><strong>{demo||credentialSource?props.model:"DeepSeek"}</strong>
          <span>{demo ? (zh ? "模型预览" : "Model preview") : credentialSource === "server" ? (zh ? "使用站点额度" : "Site quota") : credentialSource==="browser" ? (zh ? "当前浏览器的个人密钥" : "Personal key in this browser") : props.onConnect ? (zh?"站点额度或个人密钥":"Choose access") : (zh?"站点连接暂不可用":"Site connection unavailable")}</span>
        </div>
        {!demo && <span className={`pi-model-connection ${props.connected ? "connected" : ""}`} role="status"><i />{props.status}</span>}
      </section>
      {demo ? <section className="pi-model-demo">
        <h3>{zh ? "演示空间无需配置" : "No setup needed for the demo"}</h3>
        <p>{zh ? "你可以继续体验论文阅读与研究流程。连接模型后，即可在正式工作区使用 AI 问答和论文分析。" : "Explore reading and research here. Connect a model in your workspace to use AI questions and paper analysis."}</p>
        <div className="pi-model-footer"><button type="button" className="pi-model-secondary" onClick={props.onClose}>{zh ? "继续体验" : "Keep exploring"}</button><button type="button" className="pi-model-primary" onClick={() => window.location.assign("/")}>{zh ? "前往正式工作区" : "Open workspace"}<span aria-hidden="true">↗</span></button></div>
      </section> : <>
        {props.onConnect&&<div className="pi-model-hosted">
          <button type="button" className={credentialSource?"pi-model-secondary":"pi-model-primary"} disabled={busy} onClick={props.onConnect}>{zh?"连接 ChatGPT，使用站点 DeepSeek":"Connect ChatGPT for hosted DeepSeek"}</button>
          <p>{credentialSource==="browser" ? (zh?"浏览器优先使用已保存的个人密钥。连接后如需改用站点额度，请移除个人密钥。":"This browser uses your personal key first. To use the site quota, remove the key after connecting.") : (zh?"连接工作区后使用站点额度，无需填写个人密钥。":"Link this workspace to use the site quota. No personal key needed.")}</p>
        </div>}
        <label className="pi-model-issuer">{zh?"个人密钥的签发平台":"Issuer of your personal key"} <select disabled={busy} value={props.provider} onChange={e=>{setVisible(false);props.onProvider(e.target.value as ModelIssuer)}}><option value="deepseek">{zh?"DeepSeek 官方":"DeepSeek direct"}</option><option value="bailian-cn">{zh?"阿里云百炼（北京）":"Alibaba Cloud Model Studio (Beijing)"}</option><option value="openai">OpenAI</option><option value="anthropic">Anthropic</option><option value="gemini">Gemini</option><option value="openai_compatible">{zh?"兼容 OpenAI 的服务":"OpenAI-compatible service"}</option><option value="ollama">Ollama</option></select></label>
        <form className="pi-model-form" onSubmit={event => { event.preventDefault(); setVisible(false); props.onSave(); }}>
          {props.provider!=="bailian-cn" && <details className="pi-model-details" key={props.provider} open={props.provider!=="deepseek"}>
            <summary>{zh?"模型与核验选项":"Model and review options"}</summary>
            {(props.provider==="openai_compatible" || props.provider==="ollama")&&<label>{zh?"服务地址":"Service URL"}<input type="url" value={props.baseUrl} onChange={e=>props.onBaseUrl(e.target.value)} required={props.provider==="openai_compatible"} disabled={busy} placeholder="https://…/v1" /></label>}
            {props.provider==="ollama" && <p>{zh?"服务地址需能从本站服务器访问。":"The service must be reachable from this site's server."}</p>}
            <label>{zh?"生成模型（可选）":"Generation model (optional)"}<input value={props.modelName} onChange={e=>props.onModel(e.target.value)} maxLength={120} disabled={busy}/></label>
            <label>{zh?"同平台核验模型（可选）":"Review model from this provider (optional)"}<input value={props.verifier} onChange={e=>props.onVerifier(e.target.value)} maxLength={120} disabled={busy}/></label>
            <p>{zh?"用于推荐和论文对比等核验步骤。单次问答只调用生成模型。":"Used for reviews such as recommendations and paper comparisons. Ask Pi uses the generation model only."}</p>
          </details>}
          <div className="pi-model-field-title"><label htmlFor="pi-model-key">{credentialSource === "browser" ? (zh ? "替换 API Key" : "Replace API key") : "API Key"}</label>{credentialSource&&<button type="button" className="pi-model-text" disabled={busy || !!props.apiKey.trim()} onClick={props.onCheck}>{busy ? (zh ? "检测中…" : "Checking…") : (zh ? "检测已保存连接" : "Check saved connection")}</button>}</div>
          <div className="pi-model-input"><input id="pi-model-key" type={visible ? "text" : "password"} value={props.apiKey} aria-describedby={props.error?"pi-model-hint pi-model-error":"pi-model-hint"} disabled={busy} onChange={event => props.onKey(event.target.value)} placeholder={zh ? "粘贴平台密钥" : "Paste your API key"} autoComplete="off" spellCheck={false} /><button type="button" disabled={busy} aria-pressed={visible} onClick={() => setVisible(!visible)}>{visible ? (zh ? "隐藏" : "Hide") : (zh ? "显示" : "Show")}</button></div>
          <p id="pi-model-hint" className="pi-model-hint">{zh ? "验证时，密钥会经本站发给所选平台。模型验证可能产生费用。通过后此浏览器会保存密钥，最长 30 天。" : "This site sends your key to your chosen provider. Model checks may incur a charge. This browser saves verified keys for up to 30 days."}</p>
          {props.error && <p id="pi-model-error" className="pi-model-error" role="alert">{props.error}</p>}
          <div className="pi-model-footer">{credentialSource === "browser" ? <button className="pi-model-text pi-model-remove" type="button" disabled={busy} onClick={props.onRemove}>{zh ? "移除 Key" : "Remove key"}</button> : <button className="pi-model-secondary" type="button" onClick={props.onClose}>{zh ? "取消" : "Cancel"}</button>}<button className="pi-model-primary" type="submit" disabled={busy || (props.provider!=="ollama" && !props.apiKey.trim())}>{busy ? (zh ? "正在验证…" : "Verifying…") : (zh ? "验证并保存" : "Verify & save")}</button></div>
        </form>
        {props.recovered && <section className="pi-model-recovery"><strong>{zh ? "连接已恢复，原有进度已保留" : "Connection restored; progress retained"}</strong><p>{props.recoveryDetail}</p><button className="pi-model-text" type="button" onClick={props.onResume}>{zh ? "继续扫描 →" : "Resume discovery →"}</button></section>}
        <details className="pi-model-details"><summary>{zh ? "凭据保存与后台扫描" : "Credential storage and background discovery"}</summary><p>{zh ? "浏览器会在访问本站接口时附带密钥，本站不会把它写入论文数据库。手动扫描优先使用个人密钥。已连接 ChatGPT 的工作区移除密钥后可用站点额度。定时后台搜索使用站点额度。" : "Your browser sends the key with requests to the site’s API. The paper database does not store it. Manual scans use your key first. If connected to ChatGPT, remove it to use the site quota. Scheduled searches use the site quota."}</p></details>
      </>}
    </div>
  </div>;
}

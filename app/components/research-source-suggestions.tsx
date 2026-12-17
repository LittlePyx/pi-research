import {MathText} from "./math-text";
import { workspaceFetch as fetch } from "../../lib/workspace-request";
import { useEffect, useRef, useState } from "react";
import { catalogSource, mergeSourceTitles, normalizeSourceTitle, type ResearchSourcePlan, type SourceSuggestion } from "../../lib/research-source-plan";
type Activity = { key: string; discovered: number; recommended: number; latestAt: string; papers: Array<{ id: string; title: string; recommended: number }> };
type Scan = { key: string; lastScannedAt: string | null; lastSuccessfulScanAt: string | null };
type SourceResponse = { plan: ResearchSourcePlan; activity: Activity[]; scans?: Scan[] };
export function ResearchSourceSuggestions({ spaceId, locale, followed, selected, demo, onChange, onOpenPaper }: {
  spaceId: string; locale: "zh" | "en"; followed: string[]; selected: string[]; demo: boolean;
  onChange: (titles: string[]) => void; onOpenPaper: (id: string) => void;
}) {
  const [data, setData] = useState<SourceResponse | null>(null);
  const [error, setError] = useState(false), [retry, setRetry] = useState(0);
  const [ranked, setRanked] = useState<SourceSuggestion[]>([]);
  const [refreshing, setRefreshing] = useState(false), [refreshError, setRefreshError] = useState("");
  const modelRequest = useRef<AbortController | null>(null);
  const endpoint = `/api/research-sources?spaceId=${encodeURIComponent(spaceId)}`;
  useEffect(() => {
    const controller = new AbortController();
    fetch(endpoint, { signal: controller.signal })
      .then(async r => { if (!r.ok) throw new Error("unavailable"); return r.json() as Promise<SourceResponse>; })
      .then(value => { if (!controller.signal.aborted) { setData(value); setError(false); } })
      .catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => { controller.abort(); modelRequest.current?.abort(); };
  }, [endpoint, retry]);
  const zh = locale === "zh";
  async function refreshSuggestions() {
    if (modelRequest.current) return;
    const controller = new AbortController();
    modelRequest.current = controller;
    setRefreshing(true); setRefreshError("");
    try {
      const response = await fetch(endpoint, { method:"POST", signal:controller.signal });
      const result = await response.json() as { ranked?: SourceSuggestion[]; code?: string };
      if (!response.ok || !result.ranked?.length) throw new Error(result.code || "model_unavailable");
      if (!controller.signal.aborted) setRanked(result.ranked);
    } catch (reason) {
      if (!controller.signal.aborted) setRefreshError(reason instanceof Error ? reason.message : "model_unavailable");
    } finally {
      if (modelRequest.current === controller) {
        modelRequest.current = null;
        if (!controller.signal.aborted) setRefreshing(false);
      }
    }
  }
  if (error) return <p role="alert">{zh ? "来源建议暂时未能读取；下方仍可编辑已关注来源。" : "Source suggestions could not load; edit existing sources below."} <button type="button" onClick={() => setRetry(x => x + 1)}>{zh ? "重试" : "Retry"}</button></p>;
  if (!data) return <p role="status">{zh ? "正在读取领域建议与近期发现…" : "Loading source suggestions and recent discoveries…"}</p>;
  const followedTitles = mergeSourceTitles([], followed);
  const followedKeys = new Set(followedTitles.map(normalizeSourceTitle));
  const sources = new Map(data.plan.suggestions.map(source => [normalizeSourceTitle(source.title), source]));
  for (const source of ranked) sources.set(normalizeSourceTitle(source.title), source);
  const suggestions = mergeSourceTitles(ranked.map(source => source.title), data.plan.suggestions.map(source => source.title))
    .filter(title => !followedKeys.has(normalizeSourceTitle(title)));
  const selectedKeys = new Set(selected.map(normalizeSourceTitle));
  const additions = mergeSourceTitles(data.plan.defaultVenues, ranked.map(source => source.title)).filter(title => !selectedKeys.has(normalizeSourceTitle(title)));
  const dateFormat = new Intl.DateTimeFormat(zh?"zh-CN":"en", {month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"});
  const row = (title: string) => {
    const key = normalizeSourceTitle(title), checked = selectedKeys.has(key);
    const source = sources.get(key) || catalogSource(title);
    const records = data.activity.filter(item => item.key === key);
    const found = records.reduce((n, r) => n + r.discovered, 0), passed = records.reduce((n, r) => n + r.recommended, 0);
    const papers = records.flatMap(r => r.papers).filter((paper, index, all) => all.findIndex(item => item.id === paper.id) === index)
      .sort((a,b) => Number(b.id===source?.paperId)-Number(a.id===source?.paperId)).slice(0,2);
    const scan = (data.scans || []).filter(item => item.key === key)
      .sort((a,b) => (b.lastScannedAt||"").localeCompare(a.lastScannedAt||""))[0];
    const scanDate = scan?.lastScannedAt ? new Date(scan.lastScannedAt.includes("T") ? scan.lastScannedAt : scan.lastScannedAt.replace(" ","T")+"Z") : null;
    const scanLabel = scanDate && Number.isFinite(scanDate.getTime()) ? dateFormat.format(scanDate) : null;
    const reason = source?.modelReason?.[locale] || (source?.role !== "broad" && (zh ? source?.reasonZh : source?.reasonEn));
    const topics = (zh ? source?.topicsZh : source?.topicsEn)?.slice(0, 2).join(" · ");
    return <article key={key}>
      <label aria-label={title}><input type="checkbox" checked={checked} disabled={!checked&&selectedKeys.size>=30} onChange={() => onChange(checked ? selected.filter(s => normalizeSourceTitle(s) !== key) : mergeSourceTitles(selected,[title]))} />
        <span><strong>{title}</strong>{topics&&<small>{topics}</small>}</span>
      </label>
      {reason&&<p><MathText>{reason}</MathText></p>}
      {(scanLabel||followedKeys.has(key))&&<div className="pi-source-meta">{scanLabel ? (zh ? `上次检索 ${scanLabel}` : `Last scan ${scanLabel}`) : (zh ? "暂无专项检索记录" : "No dedicated scan recorded")}
        {scanLabel&&scan?.lastSuccessfulScanAt!==scan?.lastScannedAt&&(zh ? " · 本次未成功" : " · Attempt failed")}
      </div>}
      {(source?.scopeUrl||found>0)&&<details><summary>{zh ? "期刊范围与发现记录" : "Scope and discoveries"}</summary>
        <div className="pi-source-meta">{source?.scopeUrl&&<a href={source.scopeUrl} target="_blank" rel="noreferrer">{zh ? "期刊官方说明" : "Official journal scope"} ↗</a>}
          <span>{zh ? `近30天发现 ${found} 篇 · 曾通过推荐 ${passed} 篇` : `30 days: ${found} discovered · ${passed} recommended`}</span></div>
        {papers.map(paper => <button type="button" key={paper.id} onClick={() => onOpenPaper(paper.id)}><MathText inline>{paper.title}</MathText> →</button>)}
      </details>}
    </article>;
  };
  const refreshMessage = refreshError === "model_unconfigured" ? (zh ? "连接模型后可更新建议。" : "Connect a model to update suggestions.")
    : refreshError === "no_verified_sources" ? (zh ? "当前方向暂缺已核验的期刊候选。" : "No verified candidates are available for this direction.")
    : refreshError === "suggestion_limit" ? (zh ? "今日模型建议更新次数已用完。" : "Today’s suggestion updates have reached their limit.")
    : refreshError ? (zh ? "模型暂时未能更新。已有建议可继续使用。" : "The model could not update suggestions. Existing suggestions are available.") : "";
  return <section className="pi-source-suggestions">
    <header><h3>{zh ? data.plan.directionZh : data.plan.directionEn}</h3>
      <button type="button" disabled={demo||refreshing} onClick={()=>void refreshSuggestions()}>{refreshing ? (zh ? "正在更新…" : "Updating…") : (zh ? "更新建议" : "Update suggestions")}</button>
    </header>
    {refreshMessage&&<p role="status">{refreshMessage}</p>}
    {selectedKeys.size>=30&&<p role="status">{zh ? "已选满 30 本期刊。" : "All 30 journal slots are selected."}</p>}
    {followedTitles.length>0&&<section className="pi-source-group" aria-label={zh ? "已关注" : "Followed"}>
      <h4>{zh ? "已关注" : "Followed"} · {followedTitles.length}</h4>{followedTitles.map(row)}
    </section>}
    {suggestions.length>0&&<section className="pi-source-group" aria-label={zh ? "建议补充" : "Suggested additions"}>
      <div className="pi-source-group-heading"><h4>{zh ? "建议补充" : "Suggested additions"} · {suggestions.length}</h4>
        {additions.length>0&&selectedKeys.size<30&&<button type="button" onClick={()=>onChange(mergeSourceTitles(selected, additions).slice(0,30))}>
          {zh ? `添加 ${Math.min(additions.length,30-selectedKeys.size)} 本建议` : `Add ${Math.min(additions.length,30-selectedKeys.size)} suggested journals`}
        </button>}
      </div>
      {suggestions.map(row)}
    </section>}
    <small>{zh ? "勾选后保存即可加入轮换检索。发现计数包含其他检索渠道。" : "Save your selection to include it in rotating scans. Discovery counts include other channels."}</small>
  </section>;
}

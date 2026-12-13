import type { ResearchMemoryItem } from "../../lib/research-memory-view";
import type { MemoryLocation } from "../../lib/workspace-navigation";
import { activityDay } from "../../lib/workspace-time";
import { MathText } from "./math-text";
import {memoryResponse} from '../../lib/saved-memory-response';
import {useSavedRead} from './use-saved-read';

export function ResearchMemoryNotebook({ spaceId, locale, onOpenPaper, onQuestion, onLibrary, location, onLocationChange, routes = [] }: {
  spaceId: string; locale: "zh" | "en"; onOpenPaper: (id: string) => void; onQuestion: (paper: string, question: string) => void; onLibrary: () => void; routes?: Array<{ title: string; paperIds: string[] }>;
  location: MemoryLocation; onLocationChange: (patch: MemoryLocation) => void;
}) {
  const {memoryQuery: query = "", memoryPage: page = 1} = location;
  const pageSize = 24;
  const offset = (page - 1) * pageSize;
  const read=useSavedRead(spaceId,'/api/research-memory?'+new URLSearchParams({spaceId,q:query,offset:String(offset)}),memoryResponse);
  const result=read.data,loading=read.loading,error=read.error;
  const shownQuery=new URLSearchParams(read.dataUrl?.split('?')[1]||'').get('q')||'';
  const zh = locale === "zh";
  const routeFor = (item: ResearchMemoryItem) => routes.find(route => route.paperIds.includes(item.paperId))?.title || (zh ? "未关联路线" : "Other notes");
  const entries = [...(result?.items || [])].sort((a,b) => routeFor(a).localeCompare(routeFor(b)));
  return <section className="pi-memory-notebook">
    <header><h2>{zh ? "阅读笔记" : "Reading notes"}</h2><button type="button" onClick={onLibrary}>{zh ? "论文库" : "Library"} ↗</button></header>
    <form key={query} className="pi-memory-search" role="search" onSubmit={event => {
      event.preventDefault();
      const input = event.currentTarget.elements.namedItem("q") as HTMLInputElement;
      const nextQuery = input.value.trim();
      if (nextQuery === query && page === 1) read.reload();
      else onLocationChange({memoryQuery:nextQuery || undefined, memoryPage:undefined});
    }}>
      <label htmlFor="memory-search">{zh ? "搜索论文、笔记、方法或疑问" : "Search papers, notes, methods or questions"}</label>
      <div><input id="memory-search" name="q" defaultValue={query} maxLength={160} placeholder={zh ? "搜索论文或笔记…" : "Search papers or notes…"} />
        <button type="submit">{zh ? "搜索记忆" : "Search"}</button>
        {query && <button type="button" onClick={() => onLocationChange({memoryQuery:undefined, memoryPage:undefined})}>{zh ? "清除" : "Clear"}</button>}</div>
    </form>

    {loading && <p role="status">{result?(zh?'正在更新笔记，先显示上次载入的记录…':'Updating notes; previously loaded records remain below…'):(zh ? "正在读取笔记…" : "Loading notes…")}</p>}
    {error && <div className="pi-saved-read-error" role="alert"><p>{error==='access'||error==='missing'?(zh?'当前空间暂不可访问，请核对工作区。':'This workspace cannot be accessed. Check your workspace.'):result?(zh?'本次读取未完成，以下保留上次载入的结果。':'This read did not finish. Previously loaded results remain below.'):error==='timeout'?(zh?'读取笔记超时，可以重试。':'Loading notes timed out. Retry when ready.'):(zh ? "笔记暂未加载成功。" : "Notes could not load.")}</p><button type="button" disabled={loading} onClick={read.reload}>{zh ? "重试" : "Retry"}</button></div>}
    {result && <>
      <p className="pi-memory-count">{zh ? `共 ${result.total} 条${shownQuery ? "匹配记录" : "阅读笔记"}` : `${result.total} ${shownQuery ? "matching records" : "reading notes"}`}{shownQuery&&<span> · {shownQuery}</span>}</p>
      {!entries.length && <div className="pi-memory-empty"><h3>{result.total>0 ? (zh ? "本页没有笔记" : "No notes on this page") : shownQuery ? (zh ? "没有匹配的笔记" : "No matching notes") : (zh ? "还没有阅读笔记" : "Start with a note worth reusing")}</h3><p>{result.total>0 ? (zh ? "返回上一页查看现有记录。" : "Return to the previous page to view saved records.") : zh ? "在论文页保存笔记后，就能在这里找到。" : "Save a note on a paper to find it here."}</p></div>}
      <div className="pi-memory-note-list">{entries.map(item => <article className="pi-memory-entry" key={item.paperId}>
        <header><span><MathText inline>{routeFor(item)}</MathText></span><time dateTime={activityDay(item.updatedAt) || undefined}>{activityDay(item.updatedAt) || "—"}</time></header><h3><button className="pi-memory-paper-link" type="button" aria-label={zh ? `打开论文：${item.title}` : `Open paper: ${item.title}`} onClick={() => onOpenPaper(item.paperId)}><MathText inline>{item.title}</MathText></button></h3>
        <div className="pi-memory-original"><p><MathText>{item.note}</MathText></p></div>
        {item.status === "ready" && <details className="pi-memory-synthesis"><summary>{item.demoExample ? (zh ? "示例整理" : "Example insights") : (zh ? "Pi 根据这条笔记整理" : "Pi’s interpretation of this note")}</summary><p><MathText>{zh ? item.takeawayZh : item.takeawayEn}</MathText></p>
          {(zh ? item.methodsZh : item.methodsEn).length > 0 && <section><h4>{zh ? "可复用方法" : "Reusable methods"}</h4><ul>{(zh ? item.methodsZh : item.methodsEn).map((method, index) => <li key={index}><MathText inline>{method}</MathText></li>)}</ul></section>}
          {(zh ? item.questionsZh : item.questionsEn).length > 0 && <section><h4>{zh ? "继续追问" : "Questions to explore"}</h4>{(zh ? item.questionsZh : item.questionsEn).map((question, index) => <button className="pi-memory-question" type="button" key={index} onClick={() => onQuestion(item.title, question)}><MathText inline>{question}</MathText> →</button>)}</section>}
        </details>}
      </article>)}</div>
      {Boolean(result.offset || result.nextOffset != null) && <nav className="pi-memory-pagination" aria-label={zh ? "笔记分页" : "Note pagination"}><button type="button" disabled={loading||Boolean(error)||!result.offset} onClick={() => onLocationChange({memoryPage:page > 2 ? page - 1 : undefined})}>{zh ? "上一页" : "Previous"}</button><span>{result.items.length?result.offset + 1:0}–{result.items.length?result.offset + result.items.length:0} / {result.total}</span><button type="button" disabled={loading||Boolean(error)||result.nextOffset == null} onClick={() => onLocationChange({memoryPage:page + 1})}>{zh ? "下一页" : "Next"}</button></nav>}
    </>}
  </section>;
}

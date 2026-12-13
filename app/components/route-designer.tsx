"use client";
import { useEffect, useId, useRef, useState } from "react";
import { workspaceFetch } from "../../lib/workspace-request";
import { dialogButton } from "../../lib/modal-focus";
import { readDesignReview, readRouteChoice, type DesignReview, type RouteChoice } from "../../lib/route-design";
import "./route-designer.css";

type Draft = { mode:"open"|"quiet"|"resume"; description:string; notes:string[]; review:DesignReview|null; detail:string; routes:RouteChoice[]; choice:number };
function restore(key:string, initial:Draft):Draft {
  try {
    const raw=JSON.parse(localStorage.getItem(key)||"null");
    if (!raw || !["open","quiet","resume"].includes(raw.mode) || typeof raw.description!=="string") return initial;
    return {mode:raw.mode,description:raw.description,notes:Array.isArray(raw.notes)?raw.notes.filter((v:unknown)=>typeof v==="string").slice(-5):[],
      review:readDesignReview(raw.review),detail:typeof raw.detail==="string"?raw.detail:"",routes:Array.isArray(raw.routes)?raw.routes.map(readRouteChoice).filter(Boolean).slice(0,3):[],choice:Number.isInteger(raw.choice)?raw.choice:0};
  } catch {return initial;}
}

type RouteModelAccess = {checking:boolean;needsSetup:boolean;onSetup:(missing?:boolean)=>void};
export function RouteDesigner({model,spaceId,userId,name,description,first,locale,onCreated,draftScope=""}:{
  model:RouteModelAccess;spaceId:string;userId:string;name:string;description:string;first:boolean;draftScope?:string;locale:"zh"|"en";onCreated:(id:string)=>void;
}){
  const zh=locale==="zh", key="pi-route-design-v1:"+userId+":"+spaceId+(draftScope?":"+draftScope:"");
  // Parents key this editor by workspace (and route for a reading branch).
  // Revalidating the route list must not replace a draft being edited.
  const [draft,setDraft]=useState<Draft>(()=>restore(key,{
    mode:first?"open":"quiet",description:description||name,notes:[],review:null,detail:"",routes:[],choice:0
  }));
  const groupId=useId();
  const [busy,setBusy]=useState(false),[error,setError]=useState(""),[storageError,setStorageError]=useState(false);
  const controller=useRef<AbortController|null>(null);
  useEffect(()=>()=>controller.current?.abort(),[]);
  const d=draft, review=d.review, route=d.routes[d.choice];
  function save(patch:Partial<Draft>){
    const value={...d,...patch};setDraft(value);
    try {localStorage.setItem(key,JSON.stringify(value));setStorageError(false)} catch {setStorageError(true)}
  }
  async function generate(recommend:boolean,refinement=""){
    if(controller.current || !d.description.trim())return;
    const notes=refinement.trim()?[...d.notes,refinement.trim()].slice(-5):d.notes;
    const req=new AbortController();controller.current=req;setBusy(true);setError("");
    try {
      const res=await workspaceFetch("/api/research-map",{method:"POST",signal:req.signal,headers:{"Content-Type":"application/json"},
        body:JSON.stringify({spaceId,locale,action:recommend?"design-recommend":"design-review",description:d.description,refinements:notes,understanding:review?.understanding||""})});
      const data=await res.json() as {design?:unknown;error?:string};
      if(req.signal.aborted)return;
      if(!res.ok && data.error==="model_unconfigured"){model.onSetup(true);return;}
      if(!res.ok)throw Error("request");
      if(recommend){
        const routes=Array.isArray(data.design)?data.design.map(readRouteChoice).filter((item):item is RouteChoice=>item!==null):[];
        if(!routes.length)throw Error(); save({routes,choice:0});
      } else {
        const result=readDesignReview(data.design);if(!result)throw Error();
        save({review:result,notes,detail:"",routes:[],choice:0});
      }
    } catch {
      if(!req.signal.aborted)setError(zh?"这次未能取得建议，输入已保留，可以重试。":"Suggestions are unavailable. Your input is retained for retry.");
    }
    finally{controller.current=null;if(!req.signal.aborted)setBusy(false)}
  }
  async function confirm(){
    if(controller.current||!route)return;
    const req=new AbortController();controller.current=req;setBusy(true);setError("");
    try{
      const res=await workspaceFetch("/api/research-entry",{method:"POST",signal:req.signal,headers:{"Content-Type":"application/json"},
        body:JSON.stringify({spaceId,locale,question:route.question,design:route,understanding:review?.understanding})});
      const result=await res.json() as {confirmed?:{trackId?:string}};if(!res.ok||!result.confirmed?.trackId)throw Error();
      if(!req.signal.aborted){save({mode:"quiet",description:description||name,notes:[],review:null,detail:"",routes:[],choice:0});onCreated(result.confirmed.trackId)}
    }catch{if(!req.signal.aborted)setError(zh?"路线尚未确认保存，可重试。":"Could not confirm the route was saved. Retry.")}
    finally{controller.current=null;if(!req.signal.aborted)setBusy(false)}
  }
  if(d.mode!=="open")return <div className="pi-design-entry"><button type="button" onClick={()=>save({mode:"open"})}>{d.mode==="resume"?(zh?"继续设计路线":"Resume route design"):first?(zh?"设计第一条研究路线":"Design your first research route"):(zh?"设计新路线":"Design a new route")}</button></div>;
  const setup=model.checking||model.needsSetup ? (
    <button type="button" className="pi-design-primary" {...dialogButton} disabled={model.checking} onClick={()=>model.onSetup()}>
      {model.checking ? (zh?"正在检查模型":"Checking model") : (zh?"设置模型以继续":"Set up a model to continue")}
    </button>
  ) : null;
  return <section className="pi-designer" aria-label={zh?"设计研究路线":"Design a research route"}>
    <header><h2>{d.routes.length?(zh?"选一条路线开始":"Choose a route"):review?(zh?"我对你需求的理解":"How Pi understood your goal"):(zh?"你想研究什么？":"What would you like to study?")}</h2>
      <button disabled={busy} onClick={()=>save({mode:d.review||d.notes.length||d.description!==(description||name)?"resume":"quiet"})}>{zh?(review?"稍后继续":"暂时不设计"):"Not now"}</button></header>
    <fieldset disabled={busy}>
    {!review && <><label>{zh?"说个大概就行，也可以直接写研究问题":"Start with a topic or a specific question"}<textarea rows={2} maxLength={1200} value={d.description} onChange={e=>save({description:e.target.value})}/></label>
      {setup ?? <button type="button" className="pi-design-primary" disabled={!d.description.trim()} onClick={()=>void generate(false)}>{zh?"帮我梳理方向":"Explore my direction"}</button>}</>}
    {review&&!d.routes.length&&<>
      <label>{zh?"你想做的事 · 可修改":"Your goal · editable"}<textarea rows={2} maxLength={700} value={review.understanding} onChange={e=>save({review:{...review,understanding:e.target.value}})}/></label>
      {review.suggestion&&<p><strong>{zh?"Pi 建议":"Pi suggests"}</strong> {review.suggestion}</p>}
      {review.question&&<div className="pi-design-options"><h3>{review.question}</h3>
      {review.options.length>5?<label>{zh?"搜索或选择，也可以直接输入":"Search, choose or type"}<input list="pi-design-options" maxLength={600} value={d.detail} onChange={e=>save({detail:e.target.value})}/><datalist id="pi-design-options">{review.options.map(x=><option key={x} value={x}/>)}</datalist></label>:
        review.options.map(x=><button key={x} aria-pressed={d.detail===x} onClick={()=>save({detail:x})}>{x}</button>)}</div>}
      {!(review.question&&review.options.length>5)&&<label>{zh?"补充或纠正":"Refine or correct"}<input maxLength={600} value={d.detail} onChange={e=>save({detail:e.target.value})} placeholder={zh?"例如：其实我更关心实验条件":"What else matters to you?"}/></label>}
      {setup ?? (d.detail.trim()?<button className="pi-design-primary" onClick={()=>void generate(false,d.detail)}>{zh?"按补充重新整理":"Update my focus"}</button>:
        <button className="pi-design-primary" disabled={!review.understanding.trim()} onClick={()=>void generate(true)}>{zh?"按这个理解推荐路线":"Recommend routes for this goal"}</button>)}
      <button onClick={()=>save({review:null,notes:[],detail:""})}>{zh?"修改最初描述":"Edit original description"}</button></>}
    {d.routes.length>0&&<><p>{review?.understanding}</p><div className="pi-design-routes">{d.routes.map((item,i)=><label aria-label={item.title} htmlFor={groupId+"-"+i} className="pi-design-choice" key={i}>
      <input id={groupId+"-"+i} type="radio" name={groupId} checked={d.choice===i} onChange={()=>save({choice:i})}/><span>
      <small>{i===0?(zh?"建议先走":"Recommended first"):(zh?"备选":"Alternative")}</small><strong>{item.title}</strong><span>{item.question}</span><span>{item.reason}</span><span><b>{zh?"第一步":"First step"}</b> {item.firstStep}</span></span></label>)}</div>
      <button className="pi-design-primary" disabled={!route} onClick={()=>void confirm()}>{zh?"采用这条路线":"Create selected route"}</button>
      <button onClick={()=>save({routes:[]})}>{zh?"调整我的需求":"Refine my goal"}</button></>}
    </fieldset>
    {busy&&<p role="status">{zh?"正在处理…":"Working…"}</p>}
    {error&&<p role="alert">{error}</p>}{storageError&&<p role="alert">{zh?"浏览器未能暂存草稿，请保留本页。":"Could not store the draft. Keep this page open."}</p>}
  </section>;
}

export function ReadingBranch({model,spaceId,userId,trackId,name,papers,locale,onCreated}:{
  model:RouteModelAccess;spaceId:string;userId:string;trackId:string;name:string;papers:{id:string;title:string}[];locale:"zh"|"en";onCreated:(id:string)=>void
}){
  const zh=locale==="zh", [open,setOpen]=useState(false);
  const recent=papers.slice(0,3);
  const signature=recent.map(p=>p.id).sort().join("|");
  const key="pi-design-reading:"+userId+":"+spaceId+":"+trackId;
  const [hidden,setHidden]=useState(()=>{
    try{return localStorage.getItem(key)}catch{return null}
  });
  if(recent.length<2||hidden===signature)return null;
  function dismiss(){
    setHidden(signature);
    try{localStorage.setItem(key,signature)}catch{/* Still dismiss for this tab. */}
  }
  return <section className="pi-designer"><header><h2>{zh?"从已读论文里细分方向":"Narrow your focus from your reading"}</h2>
    <button onClick={dismiss}>{zh?"稍后":"Later"}</button></header>
    <p>{zh?"你在这条路线上读过这些论文。想从中挑一个问题单独跟踪吗？":"Would you like to follow one question from these papers separately?"}</p>
    <ul>{recent.map(p=><li key={p.id}>{p.title}</li>)}</ul>
    {open?<RouteDesigner model={model} spaceId={spaceId} userId={userId} draftScope={trackId} first name={name} locale={locale}
      description={(zh?"我想在这条路线中细分方向：":"I want a narrower direction within ")+name+"。"+recent.map(p=>p.title).join(" · ")}
      onCreated={id=>{dismiss();onCreated(id)}}/>:<button onClick={()=>setOpen(true)}>{zh?"设计一条支线":"Design a branch"}</button>}
  </section>;
}

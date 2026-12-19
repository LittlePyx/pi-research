"use client";
import {useEffect,useState} from "react";
import {workspaceFetch,workspaceLinkChanged} from "../../lib/workspace-request";
import "./route-designer.css";

type Pending={id:string;trackId:string;titleZh:string;titleEn:string;reasonZh:string;reasonEn:string};
export function RevisionInvitation({spaceId,locale,onReview}:{spaceId:string;locale:"zh"|"en";onReview:(id:string)=>void}){
  const [notice,setNotice]=useState<Pending|null>(null);
  useEffect(()=>{
    const req=new AbortController();
    async function load(){
      const res=await workspaceFetch("/api/research-map?"+new URLSearchParams({spaceId,pendingRevisions:"1"}),{signal:req.signal});
      if(!res.ok)return;
      const {pending}=await res.json() as {pending?: Pending[]};
      if(!Array.isArray(pending)||req.signal.aborted||workspaceLinkChanged(spaceId))return;
      const key="pi-route-notices:"+spaceId;
      let seen:string[]=[];
      try {const v=JSON.parse(localStorage.getItem(key)||"[]");if(Array.isArray(v))seen=v}catch{/* A missing or unreadable list is the same as a first visit. */}
      const next=pending.find((p:Pending)=>p?.id && !seen.includes(p.id));
      if(!next)return;
      setNotice(next);
      try{localStorage.setItem(key,JSON.stringify([...seen.slice(-99),next.id]))}catch{/* Keep the notice visible even if preferences cannot be saved. */}
    }
    void load().catch(()=>{});return ()=>req.abort();
  },[spaceId]);
  if(!notice)return null;
  const zh=locale==="zh";
  return <aside className="pi-route-invite"><div><strong>{zh?"建议调整路线":"Suggested route change"} · {zh?notice.titleZh:notice.titleEn}</strong><p>{zh?notice.reasonZh:notice.reasonEn}</p></div>
    <div><button onClick={()=>onReview(notice.trackId)}>{zh?"查看建议":"Review suggestion"}</button><button onClick={()=>setNotice(null)}>{zh?"稍后":"Later"}</button></div></aside>;
}

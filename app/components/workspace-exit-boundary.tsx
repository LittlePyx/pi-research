"use client";
import {useEffect} from "react";
import { clearPrivateCrops } from "../../lib/private-figure-store";

const signalKey="pi-workspace-exit";
function removePrivateItems(storage:Storage) {
  for(const key of Object.keys(storage)) {
    if(/^pi[-:]/.test(key) && key!==signalKey && key!=="pi-locale")storage.removeItem(key);
  }
}
function exited() {
  return document.cookie.split(";").some(c=>c.trim()==="pi_workspace_signed_out=1");
}
export function WorkspaceExitBoundary() {
  useEffect(()=>{
    const view=()=>document.cookie.split(";").map(c=>c.trim()).find(c=>c.startsWith("pi_workspace_view=")) || "";
    const initial=view();
    let channel:BroadcastChannel|undefined;
    try{channel=new BroadcastChannel("pi-workspace-view")}catch{/* Focus, storage and visibility checks remain active. */}
    const check=()=>{
      // Only the public pages themselves are safe after sign-out. Recheck
      // the rendered page on each event because the layout can outlive it.
      if(/^\/signed-out\/?$/.test(location.pathname) && document.querySelector(".pi-exit-card"))return;
      if(/^\/privacy\/?$/.test(location.pathname) && document.querySelector("main.pi-privacy"))return;
      const signedOut=exited();
      if(!signedOut && initial===view())return;
      try{removePrivateItems(sessionStorage)}catch{/* Protect the view even if storage is disabled. */}
      document.documentElement.style.visibility="hidden";
      location.replace(signedOut?"/signed-out":"/");
    };
    if(initial){
      let clearImages=false;
      try{
        if(localStorage.getItem(signalKey)!==initial){
          clearImages=true;
          removePrivateItems(localStorage);
          removePrivateItems(sessionStorage);
          localStorage.setItem(signalKey,initial);
        }
      }catch{/* If the owner cannot be checked, also discard local paper images. */
        clearImages=true;
      }
      if(clearImages)clearPrivateCrops();
      if(clearImages&&"caches" in window)void caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith("pi-")).map(k=>caches.delete(k)))).catch(()=>{});
      channel?.postMessage(initial);
    }
    if(channel)channel.onmessage=check;
    const storage=(event:StorageEvent)=>{if(event.key===signalKey||event.key===null)check()};
    check();window.addEventListener("pageshow",check);window.addEventListener("focus",check);
    document.addEventListener("visibilitychange",check);window.addEventListener("storage",storage);
    return ()=>{channel?.close();window.removeEventListener("pageshow",check);window.removeEventListener("focus",check);
      document.removeEventListener("visibilitychange",check);window.removeEventListener("storage",storage)};
  },[]);
  return null;
}

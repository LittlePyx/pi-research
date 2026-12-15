import {workspaceHash} from "./workspace-navigation.ts";

// The tools can fail to download while a first creation succeeds. Keep a
// one-use display hint only on a failed import. It never selects a space,
// retries a write, starts discovery or contains the name or research brief.
const key="pi:created-space-retry";
function samePage(id:string) {
  return location.pathname==="/" && !location.search &&
    location.hash===workspaceHash({view:"today",space:id}) &&
    localStorage.getItem("pi-active-space")===id;
}

export function rememberFailedOpening(id:string) {
  try {
    if(samePage(id))sessionStorage.setItem(key,JSON.stringify({id,at:Date.now()}));
  } catch { /* Missing storage leaves the normal returning-visitor actions. */ }
}

export function recoveredInvitation(visible:ReadonlyArray<{id:string}>) {
  try {
    const raw=sessionStorage.getItem(key);
    if(!raw)return;
    sessionStorage.removeItem(key);
    const {id,at}=JSON.parse(raw);
    const navigation=performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming|undefined;
    const age=Date.now()-at;
    if(navigation?.type==="reload" && Number.isSafeInteger(at) && age>=0 && age<120000 &&
       typeof id==="string" && id && visible.some(s=>s.id===id) && samePage(id))return id;
  } catch { /* A damaged hint cannot block an authorized workspace. */ }
}

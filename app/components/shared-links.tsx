'use client';
import {useState} from 'react';
import {workspaceFetch} from '../../lib/workspace-request';
type Link={token:string;title:string;spaceName:string;expiresAt:string|null};
export function SharedLinks({zh}:{zh:boolean}){
  const [links,setLinks]=useState<Link[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState(false),[loaded,setLoaded]=useState(false);
  async function read(){
    setBusy(true);setError(false);
    try{const r=await workspaceFetch('/api/shares');if(!r.ok)throw Error();const data=await r.json() as {links:Link[]};if(!Array.isArray(data.links))throw Error();setLinks(data.links);setLoaded(true)}catch{setError(true)}finally{setBusy(false)}
  }
  async function revoke(token:string){
    setBusy(true);setError(false);
    try{const r=await workspaceFetch('/api/shares?token='+encodeURIComponent(token),{method:'DELETE'});if(!r.ok&&r.status!==404)throw Error();setLinks(all=>all.filter(link=>link.token!==token))}catch{setError(true)}finally{setBusy(false)}
  }
  return <details onToggle={e=>{if(e.currentTarget.open&&!loaded&&!busy)void read()}}><summary>{zh?'我分享过的链接':'My shared links'}</summary>
    {busy&&<p role="status">{zh?'正在更新…':'Updating…'}</p>}
    {error&&<button onClick={read}>{zh?'重新读取':'Retry'}</button>}
    {loaded&&!links.length&&<p>{zh?'暂无分享链接。':'No shared links.'}</p>}
    {links.map(link=><p key={link.token}><a href={'/share/'+link.token}>{link.title}</a> · {link.spaceName} · {link.expiresAt?new Date(link.expiresAt).toLocaleDateString(zh?'zh-CN':'en'):(zh?'长期有效':'No expiry')} <button disabled={busy} onClick={()=>void revoke(link.token)}>{zh?'撤回链接':'Revoke link'}</button></p>)}
  </details>
}

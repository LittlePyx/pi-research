'use client';
import { WorkspaceDocumentLink } from "./workspace-document-link";
import {useLayoutEffect, useRef, useState, type FormEvent} from 'react';
import {WorkspaceLoadingHeading} from './workspace-loading';
import {workspaceFetch} from '../../lib/workspace-request';
import type {WorkspaceSession} from '../../lib/workspace-identity';
import {WorkspaceAccess} from './workspace-access';
import {SpaceManagementList,type ManagedSpace} from './space-management-list';

type Space={id:string;name:string;memberName:string;description:string;accent:string};
export function WorkspaceWelcome({locale,onLocale,session,waiting,checkOwner,accessCheck,emptyGuest,retryList,retrySession,retryAccess,retryLocal,onOwnerLost,onCreating,onCreated,deletedSpaces=[],onRestored,demo=false,returnHash=''}:{locale:'zh'|'en';onLocale:(locale:'zh'|'en')=>void;session:WorkspaceSession|null;waiting?:'loading'|'failed';checkOwner?:()=>boolean;accessCheck?:'pending'|'failed'|'changed';emptyGuest?:boolean;retryList?:()=>void;retrySession?:()=>void;retryAccess?:()=>void;retryLocal?:boolean;onOwnerLost?:()=>void;onCreating?:()=>void;onCreated:(space:Space,seeded?:boolean)=>void;deletedSpaces?:ManagedSpace[];onRestored?:(space:ManagedSpace)=>void;demo?:boolean;returnHash?:string}){
 const zh=locale==='zh';
 const nameField=useRef<HTMLInputElement>(null), descriptionField=useRef<HTMLTextAreaElement>(null);
 const [hasName,setHasName]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 // A blank form may have been cleared deliberately. Only an untouched
 // destination is eligible for a retry from the previous page.
 const [editedHere,setEditedHere]=useState(false);
 const [choice,setIntent]=useState<'create'|'recover'|'deleted'>();
 const recovery=!waiting&&(returnHash||(typeof window!=='undefined' && new URLSearchParams(window.location?.search||'').get('workspace-access')==='1'));
 const intent=choice??(demo?'deleted':recovery?'recover':'create');
 // Uncontrolled fields stay mounted across hydration, including active IME input.
 // Hydration does not replay keystrokes entered before React loaded.
 useLayoutEffect(()=>{if(!waiting)setHasName(Boolean(nameField.current?.value.trim()))},[waiting]);
 const locked=session?.mode==='locked';
 const showPreview=!waiting && !demo && !locked && !returnHash && intent==='create';
 const previewLink=<a className="pi-welcome-demo" href={demo?'/':('/demo?lang='+locale)}
   target={demo?undefined:'_blank'} rel={demo?undefined:'noopener noreferrer'}>
   {demo?(zh?'返回正式工作区':'Return to your workspace'):(zh?'先体验演示空间':'Explore the demo')}<span aria-hidden="true">↗</span>
 </a>;
 const create=async(e:FormEvent|null,quantum=false)=>{
  e?.preventDefault();
  if(waiting||locked||accessCheck||busy||(checkOwner&&!checkOwner()))return;
  const name=nameField.current?.value||'',description=descriptionField.current?.value||'';
  if(!quantum&&!name.trim())return;
  const draftHeaders:Record<string,string>=session?.draftCheck ? {'X-Pi-Draft-Check':session.draftCheck} : {};
  const changed=(r:Response|null)=>!!session?.draftCheck && !!r && [401,412].includes(r.status);
  setBusy(true);setError('');
  try{
   const request=workspaceFetch('/api/spaces',{method:'POST',headers:{'Content-Type':'application/json',...draftHeaders},body:JSON.stringify({...(quantum?{template:'quantum-experiments'}:{name,description}),preferredLocale:locale}),signal:AbortSignal.timeout(20000)});
   onCreating?.();
   const r=await request;
   if(changed(r)){onOwnerLost?.();return}
   const data=await r.json() as {space?:Space};if(!r.ok||!data.space?.id)throw Error();
   if(quantum){const url=new URL(window.location.href);url.searchParams.delete('space-template');window.history.replaceState(window.history.state,'',url);}
   onCreated(data.space,quantum)
  }catch{
   // A response can fail after the insert committed. Reconcile before offering another insert.
   const r=quantum?null:await workspaceFetch('/api/spaces',{headers:draftHeaders,signal:AbortSignal.timeout(10000)}).catch(()=>null);
   if(changed(r)){onOwnerLost?.();return}
   const data=r?.ok?await r.json().catch(()=>null) as {spaces?:Space[]}|null:null;
   const match=data?.spaces?.find(s=>s.name===name.trim().slice(0,80)&&s.description===description.trim().slice(0,300));if(match){onCreated(match);return}
   setError(zh?'创建暂未确认，填写内容已保留。请重试；同名空间不会重复创建。':'Creation could not be confirmed. Your input is preserved. Retry; a duplicate name will not create another space.');setBusy(false)
  }
 };
 return <main className="pi-workspace-welcome">
  <header>
   <div className="pi-welcome-brand"><span className="pi-welcome-mark" aria-hidden="true"/><strong>Pi Research</strong></div>
   {!waiting&&<><div className="pi-welcome-account">
    {!demo&&session&&intent==='create'&&<button type="button" disabled={busy||!!accessCheck} onClick={()=>setIntent('recover')}>{zh?'账号与退出':'Account & sign out'}</button>}
    {!demo&&intent==='create'&&!session?.signedIn&&!locked&&<a href={'/signin-with-chatgpt?return_to='+encodeURIComponent('/?workspace-access=1'+returnHash)} target="_top">{zh?'登录 ChatGPT':'Sign in with ChatGPT'}</a>}
   </div>
   <div className="pi-welcome-language" role="group" aria-label={zh?'语言':'Language'}>
    <button type="button" aria-pressed={zh} onClick={()=>onLocale('zh')}>中文</button>
    <button type="button" aria-pressed={!zh} onClick={()=>onLocale('en')}>EN</button>
   </div></>}
  </header>
  <div className="pi-welcome-layout">
   {waiting==="loading"&&<div id="pi-first-changed" role="alert" hidden suppressHydrationWarning>
    <p>未能确认当前工作区。本页填写的内容已清除，未提交。</p>
    <WorkspaceDocumentLink>重新核对工作区</WorkspaceDocumentLink>
   </div>}
   <WorkspaceLoadingHeading locale={locale} failed={waiting==="failed"} retryLocal={retryLocal ? retryAccess : undefined} retrySession={waiting==='loading'?retrySession:undefined}
     preview={waiting==="loading"||showPreview ? previewLink : undefined}
     intro={waiting ? undefined : <><h1>{demo?(zh?'恢复演示空间':'Restore a demo space'):locked||returnHash?(zh?'回到你的研究':'Return to your research'):(zh?'开始你的研究':'Start your research')}</h1><p>{demo?(zh?'选择一个空间，继续体验。刷新后演示会重置。':'Choose a space to continue. The demo resets on reload.'):locked||returnHash?(zh?'用原账号恢复工作区后，可以继续打开这个链接。':'Recover your workspace with the original account to open this link.'):(zh?'从问题出发，找论文、查原文、记下判断。':'Find papers for your question, check the evidence and save your notes.')}</p></>}/>
   {/* The static bootstrap can reveal just these unbound fields. There is no
       form, action, sign-in link or submit button until React checks access. */}
   <div className="pi-welcome-card" id={waiting?'pi-first-draft':undefined} hidden={!!waiting} suppressHydrationWarning>
    {waiting&&<p className="pi-welcome-form-note pi-list-delayed">
      <span role="status" suppressHydrationWarning>可以先填写。内容只保留在本页。</span>
      <button type="button" hidden suppressHydrationWarning>带上文字重试</button>
    </p>}
    {!waiting&&!locked&&<nav className="pi-welcome-intent" aria-label={zh?'开始方式':'Get started'}>{!demo&&<><button type="button" aria-pressed={intent==='create'} disabled={busy} onClick={()=>setIntent('create')}>{zh?'创建研究空间':'Create a space'}</button><button type="button" aria-pressed={intent==='recover'} disabled={busy||!!accessCheck} onClick={()=>setIntent('recover')}>{zh?'恢复工作区':'Recover workspace'}</button></>}{deletedSpaces.length>0&&<button type="button" aria-pressed={intent==='deleted'} disabled={busy} onClick={()=>setIntent('deleted')}>{zh?'已删除':'Deleted'} ({deletedSpaces.length})</button>}</nav>}
    {!locked&&!demo&&<div className="pi-create-fields" hidden={intent!=='create'} onInputCapture={()=>setEditedHere(true)}>
     <label>{zh?'空间名称':'Space name'}<input ref={nameField} form={waiting?undefined:"pi-create-space"} required readOnly={busy} maxLength={80} autoComplete="off" onInput={e=>setHasName(!!e.currentTarget.value.trim())} placeholder={zh?'例如：信息论':'e.g. Information theory'}/></label>
     <label>{zh?'研究方向（选填）':'Research direction (optional)'}<textarea ref={descriptionField} form={waiting?undefined:"pi-create-space"} autoComplete="off" readOnly={busy} maxLength={300} placeholder={zh?'你关注什么领域，或想解决什么问题？':'What field or question are you exploring?'}/></label>
     {!waiting&&<form id="pi-create-space" onSubmit={e=>void create(e)}
       data-checking-guest={accessCheck==='pending' && !editedHere && !busy ? "true" : undefined}
       data-empty-guest={emptyGuest && !accessCheck && !editedHere && !busy ? "true" : undefined}>
     {accessCheck==='pending'&&retryList
      ?<div className="pi-welcome-form-note pi-list-delayed">
        <span role="status">{zh?'空间列表响应较慢，填写内容仍在本页。':'The list is slow. Your draft stays on this page.'}</span>
        <button type="button" onClick={retryList}>{zh?'重新核对':'Retry list'}</button>
       </div>
      :<p className="pi-welcome-form-note">{session?.mode==='account'
       ?(zh?'可以手动添加论文或开始扫描。自动搜索默认关闭。':'Add a paper or start a scan. Automatic search starts off.')
       :(zh?'添加论文无需模型。扫描时可连接 ChatGPT 使用站点 DeepSeek，或使用个人模型密钥。自动搜索默认关闭。':'Add a paper without a model. For scans, connect ChatGPT to use the site’s DeepSeek or verify a personal model key. Automatic search starts off.')}</p>}
     {error&&<p role="alert">{error}</p>}
     {accessCheck==='failed'&&<p role="alert">{zh?'暂时无法核对空间列表。填写内容保留在本页，请检查网络和浏览器 Cookie 设置。':'Could not verify the space list. Your draft is still here. Check your connection and cookie settings.'}</p>}
     {accessCheck==='changed'&&<p role="alert">{zh?'浏览器中的工作区已变化。内容尚未提交，请先复制要保留的文字，再重新打开工作区。':'Your workspace has changed. Nothing was submitted. Copy any text you want to keep before reopening.'}</p>}
     {accessCheck==='failed'?<button type="button" onClick={retryAccess}>{zh?'重新核对空间':'Check spaces again'}</button>
       :accessCheck==='changed'?<button type="button" onClick={()=>window.location.reload()}>{zh?'重新打开工作区':'Reopen workspace'}</button>
       :<button type="submit" disabled={!!accessCheck||busy||!hasName}>{accessCheck==='pending'&&hasName?(zh?'正在核对空间列表…':'Checking spaces…'):busy?(zh?'正在创建…':'Creating…'):(zh?'创建并进入空间':'Create & enter space')}</button>}
     </form>}
    </div>}
    {!waiting&&!locked&&!demo&&intent==='create'&&<div className="pi-quantum-template">
      <p>{zh?'量子实验示例：将预设论文和阅读线索添加到你自己的空间。':'Quantum example: add curated papers and reading leads to your own space.'}</p>
      <button type="button" disabled={busy||!!accessCheck} onClick={()=>void create(null,true)}>{zh?'添加「量子物理实验」空间':'Add Quantum Physics Experiments'}</button>
    </div>}
    {!waiting&&<div hidden={!locked&&intent!=='recover'}><WorkspaceAccess session={session} locale={locale} demo={demo} returnHash={returnHash}/></div>}
    {!locked&&intent==='deleted'&&<SpaceManagementList spaces={deletedSpaces} locale={locale} removed onChanged={space=>onRestored?.(space)}/>}
   </div>
   {!waiting&&!demo&&<p>{locked?(zh?'请用原账号恢复此工作区。':'Sign in with the original account to recover this workspace.'):session?.mode==='account'?(zh?'已连接账号，可跨设备恢复。':'Connected account · recover across devices.'):(zh?'仅此浏览器可访问。连接账号可跨设备恢复并使用站点 AI 额度。':'Connect an account for cross-device recovery and site-funded AI. Until then, access is limited to this browser.')} <a href={zh?'/privacy':'/privacy?lang=en'}>{zh?'数据与隐私':'Data & privacy'}</a></p>}
   {!waiting&&!showPreview&&previewLink}
  </div>
 </main>;
}

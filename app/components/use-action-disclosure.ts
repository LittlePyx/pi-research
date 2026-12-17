'use client';

import { useCallback, useEffect, useRef, useState, type FocusEvent, type KeyboardEvent } from 'react';

export function useActionDisclosure(){
 const ref=useRef<HTMLDetailsElement>(null);
 const [open,setOpen]=useState(false);

 const close=useCallback((restoreFocus=false)=>{
  const details=ref.current;
  if(!details?.open)return;
  if(restoreFocus)details.querySelector('summary')?.focus({preventScroll:true});
  details.open=false;
 },[]);

 useEffect(()=>{
  if(!open)return;
  const dismiss=(event:PointerEvent)=>{
   if(event.target instanceof Node&&!ref.current?.contains(event.target))close();
  };
  document.addEventListener('pointerdown',dismiss);
  return()=>document.removeEventListener('pointerdown',dismiss);
 },[open,close]);

 return {
  close,
  details:{
   ref,
   onToggle:()=>setOpen(Boolean(ref.current?.open)),
   onKeyDown:(event:KeyboardEvent<HTMLDetailsElement>)=>{
    if(event.key!=='Escape'||!ref.current?.open)return;
    event.preventDefault();event.stopPropagation();close(true);
   },
   onBlur:(event:FocusEvent<HTMLDetailsElement>)=>{
    if(event.relatedTarget&&!event.currentTarget.contains(event.relatedTarget))close();
   },
  },
 };
}

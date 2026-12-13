"use client";
import {useCallback,useLayoutEffect,useMemo,useRef,useState,type SetStateAction} from "react";

/** A response belongs to one visit. Returning to the same workspace after
 * opening another one must not revive the first visit's in-flight updates. */
export function useWorkspaceSnapshot<T extends object>(spaceId:string) {
  const visit=useMemo(()=>({spaceId}),[spaceId]);
  const active=useRef<typeof visit|null>(null);
  useLayoutEffect(()=>{
    active.current=visit;
    return ()=>{active.current=null};
  },[visit]);
  const current=useCallback(()=>active.current===visit,[visit]);
  const [saved,store]=useState<{visit:typeof visit;value:T|null}|null>(null);
  const update=useCallback((change:SetStateAction<T|null>)=>{
    if(!current())return;
    store(previous=>{
      const before=previous?.visit===visit?previous.value:null;
      const value=typeof change==="function"?(change as (old:T|null)=>T|null)(before):change;
      return value===before&&previous?.visit===visit?previous:{visit,value};
    });
  },[visit,current]);
  return [saved?.visit===visit?saved.value:null,update,current] as const;
}

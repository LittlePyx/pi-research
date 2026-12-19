'use client';
import {useEffect,useState} from 'react';
import type {LiveReading} from '../../lib/live-recommendations';
import {readSavedJson,savedReadFailure} from '../../lib/saved-read';

export function useLiveRecommendations(spaceId:string, enabled:boolean, scanId:string) {
  const [saved,setSaved] = useState<(LiveReading & {spaceId:string})|null>(null);
  useEffect(()=>{
    if (!enabled) return;
    const controller = new AbortController();
    let timer:number, reading=false, interval=scanId ? 2500 : 30000;
    const read = async () => {
      if (controller.signal.aborted || reading || document.visibilityState==='hidden') return;
      window.clearTimeout(timer);
      reading=true;
      try {
        const data=await readSavedJson('/api/task-brief?'+new URLSearchParams({spaceId,live:'1'}), value=>{
          const row=value as LiveReading|null;
          if (!row || typeof row.running!=='boolean' || !Array.isArray(row.papers)) throw Error('Invalid live recommendations');
          return row;
        }, controller.signal);
        if (controller.signal.aborted) return;
        interval=data.running ? 2500 : 30000;
        setSaved(previous=>{
          if (previous?.spaceId===spaceId && previous.jobId===data.jobId && previous.running===data.running &&
              previous.lastRunAt===data.lastRunAt && JSON.stringify(previous.papers)===JSON.stringify(data.papers)) return previous;
          // Keep readable cards during the handoff to the completed edition.
          if (!data.running && !data.jobId && previous?.spaceId===spaceId && previous.papers.length &&
              (previous.running || previous.lastRunAt===data.lastRunAt)) {
            return previous.running ? {...previous,running:false,lastRunAt:data.lastRunAt} : previous;
          }
          return {...data,spaceId};
        });
      } catch (error) {
        if (!controller.signal.aborted && ['access','missing'].includes(savedReadFailure(error))) setSaved(null);
        interval=Math.max(10000,interval);
      } finally {
        reading=false;
        if (!controller.signal.aborted) timer=window.setTimeout(read,interval);
      }
    };
    void read();
    window.addEventListener('focus',read);
    window.addEventListener('online',read);
    document.addEventListener('visibilitychange',read);
    return ()=>{
      controller.abort(); window.clearTimeout(timer);
      window.removeEventListener('focus',read); window.removeEventListener('online',read);
      document.removeEventListener('visibilitychange',read);
    };
  },[spaceId,enabled,scanId]);
  return enabled && saved?.spaceId===spaceId && (!scanId || saved.jobId===scanId) ? saved : null;
}

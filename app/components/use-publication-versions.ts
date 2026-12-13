import {useEffect, useRef} from "react";
import {workspaceFetch} from "../../lib/workspace-request";
import {publicationRequestIds,publicationRequests,type PublicationDisplay,type VersionCandidate} from "../../lib/publication-requests";

export type {PublicationDisplay};

export function usePublicationVersions(
  spaceId: string, candidates: VersionCandidate[], focusedId: string | undefined, enabled: boolean,
  onUpdate: (versions: Map<string, PublicationDisplay>) => void,
) {
  const updated = useRef(onUpdate);
  useEffect(() => { updated.current = onUpdate; }, [onUpdate]);
  const queue=useRef<ReturnType<typeof publicationRequests>|null>(null);
  const ids=JSON.stringify(publicationRequestIds(candidates,focusedId));

  useEffect(()=>{
    if(!enabled) return;
    const current=publicationRequests(async(paperIds,signal)=>{
      const response=await workspaceFetch("/api/publication-versions",{method:"POST",signal,
        headers:{"Content-Type":"application/json"},body:JSON.stringify({spaceId,paperIds})});
      if (!response.ok) throw Error("publication metadata unavailable");
      const data=await response.json();
      if (!data || typeof data!=="object" || !("results" in data)) throw Error("invalid publication metadata");
      return data.results;
    },versions=>updated.current(versions));
    queue.current=current;
    return ()=>{current.close();queue.current=null};
  },[spaceId,enabled]);

  useEffect(()=>{
    if(!enabled || !queue.current) return;
    const load=queue.current.select(JSON.parse(ids));
    // Mark visible IDs synchronously. Only the actual fetch is deferred
    // until after initial rendering, including the StrictMode remount.
    const timer=window.setTimeout(()=>{void load()},0);
    return ()=>window.clearTimeout(timer);
  },[spaceId,ids,enabled]);
}

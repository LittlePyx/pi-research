import { citationSourceHref, type LibraryGraphNeighbor } from './library-graph.ts';

export type SimilarityPaper = { id:string; canonicalId:string; title:string; authors:string; year:string; url:string; external?:boolean };
export type ProfiledPaper = SimilarityPaper & { links: LibraryGraphNeighbor[] };
export type SimilarityEvidence = Pick<LibraryGraphNeighbor, 'kind' | 'canonicalId' | 'title' | 'url' | 'year' | 'provider'>;
export type SimilarityWork = Omit<SimilarityEvidence, 'kind'> & { paperIds: string[] };
export type SimilarityEdge = { from:string; to:string; weight:number; source:string; references?:number; citing?:number; examples?:string[]; evidence?:SimilarityEvidence[]; explanationZh?:string; explanationEn?:string };
export type SimilarityMap = { origin:SimilarityPaper; papers:SimilarityPaper[]; edges:SimilarityEdge[]; reading?:{ prior:SimilarityWork[]; derivative:SimilarityWork[]; profileCount:number } };
export type LibrarySimilaritySnapshot = { map:SimilarityMap; scanned:number; limit:number; originHasLinks:boolean; eligible?:number; originStatus?:string };

export function citationProfile(links: LibraryGraphNeighbor[]) {
  const references = new Map<string, SimilarityEvidence>();
  const citing = new Map<string, SimilarityEvidence>();
  for (const item of links) {
    if (!item?.canonicalId || !item.title || (item.kind !== 'reference' && item.kind !== 'citation')) continue;
    const id = item.canonicalId.toLowerCase();
    const works = item.kind === 'reference' ? references : citing;
    const url = citationSourceHref({ url:item.url, canonicalId:id }) || (/^s2:[a-f0-9]{40}$/.test(id) ? 'https://www.semanticscholar.org/paper/' + id.slice(3) : '');
    if (!works.has(id) || (!works.get(id)?.url && url)) {
      works.set(id, { canonicalId:item.canonicalId, kind:item.kind, title:item.title, url, year:item.year || '', provider:item.provider || '' });
    }
  }
  return { references, citing };
}

export function focusSimilarity(origin:SimilarityPaper,papers:SimilarityPaper[],edges:SimilarityEdge[],limit=12):SimilarityMap {
  const byId=new Map(papers.map(paper=>[paper.id,paper]));
  const distinct=new Map<string,SimilarityEdge>();
  for(const edge of edges){
    if(edge.from===edge.to)continue;
    const key=JSON.stringify([edge.from,edge.to].sort());
    const current=distinct.get(key);
    if(!current||current.weight<edge.weight)distinct.set(key,edge);
  }
  const links=[...distinct.values()];
  const neighbors=links.flatMap(edge=>{
    const other=edge.from===origin.id?edge.to:edge.to===origin.id?edge.from:'';
    return other&&other!==origin.id&&byId.has(other)?[{id:other,weight:edge.weight}]:[];
  }).sort((a,b)=>b.weight-a.weight||a.id.localeCompare(b.id));
  const ids=[...new Set(neighbors.map(item=>item.id))].slice(0,limit);
  const visible=new Set([origin.id,...ids]);
  return {origin,papers:ids.map(id=>byId.get(id)!),edges:links.filter(edge=>visible.has(edge.from)&&visible.has(edge.to))};
}

type CitationRecord = { paper:SimilarityPaper; profile:ReturnType<typeof citationProfile> };

function relatedReading(records:CitationRecord[], direction:'references'|'citing'):SimilarityWork[] {
  const works = new Map<string, SimilarityWork>();
  for (const {paper,profile} of records) {
    for (const [id, work] of profile[direction]) {
      const existing = works.get(id);
      if (existing) {
        existing.paperIds.push(paper.id);
        existing.url ||= work.url;
      } else {
        works.set(id, { canonicalId:work.canonicalId, title:work.title, year:work.year, url:work.url, provider:work.provider, paperIds:[paper.id] });
      }
    }
  }
  return [...works.values()].filter(work => work.paperIds.length >= 2)
    .sort((a,b) => b.paperIds.length-a.paperIds.length || a.canonicalId.localeCompare(b.canonicalId)).slice(0,12);
}

// A work shared by just two profiles carries full weight. The more profiles share
// it in the same direction, the less it distinguishes that pair.
export function buildCitationSimilarity(seed:ProfiledPaper,candidates:ProfiledPaper[],seedNumerators?:ReadonlyMap<string,number>):SimilarityMap {
  const records: CitationRecord[] = [seed,...candidates].map(({links,...paper})=>({paper,profile:citationProfile(links)}));
  const directions = ['references','citing'] as const;
  const frequency = { references:new Map<string,number>(), citing:new Map<string,number>() };
  for (const record of records) for (const key of directions) {
    for (const id of record.profile[key].keys()) frequency[key].set(id,(frequency[key].get(id)||0)+1);
  }
  const edges:SimilarityEdge[]=[];
  for (let i=0; i<records.length; i++) for (let j=i+1; j<records.length; j++) {
    const {paper:first,profile:a}=records[i], {paper:second,profile:b}=records[j];
    const counts={references:0,citing:0}, evidence:SimilarityEvidence[]=[];
    let numerator=0;
    for (const key of directions) {
      const overlap = [...a[key]].filter(([id])=>b[key].has(id))
        .sort(([x],[y])=>frequency[key].get(x)!-frequency[key].get(y)! || x.localeCompare(y));
      counts[key]=overlap.length;
      for (const [id] of overlap) numerator += 1/(frequency[key].get(id)!-1);
      for (const [id,work] of overlap.slice(0,6)) evidence.push(work.url ? work : b[key].get(id)!);
    }
    if (counts.references+counts.citing<2) continue;
    const sizeA=a.references.size+a.citing.size, sizeB=b.references.size+b.citing.size;
    // SQL can rank the seed against the larger scanned collection before projecting its neighbors.
    const measured=i===0 ? seedNumerators?.get(second.id) ?? numerator : numerator;
    edges.push({from:first.id,to:second.id,weight:Math.min(1,measured/Math.sqrt(sizeA*sizeB)),...counts,evidence,
      examples:evidence.map(work=>work.title),source:[...new Set(evidence.map(work=>work.provider).filter(Boolean))].join(' · ')});
  }
  const map=focusSimilarity(records[0].paper,records.slice(1).map(({paper})=>paper),edges);
  const visible=new Set([seed.id,...map.papers.map(paper=>paper.id)]);
  const profiles=records.filter(({paper,profile})=>visible.has(paper.id)&&(profile.references.size||profile.citing.size));
  map.reading={prior:relatedReading(profiles,'references'),derivative:relatedReading(profiles,'citing'),profileCount:profiles.length};
  return map;
}

/** Independent groups use links among neighbors. Links to the origin do not merge groups. */
export function similarityGroups(map:SimilarityMap):SimilarityPaper[][]{
  const remaining=new Set(map.papers.map(paper=>paper.id));
  const groups:SimilarityPaper[][]=[];
  for(const paper of map.papers){
    if(!remaining.delete(paper.id))continue;
    const group=new Set([paper.id]);
    for(const id of group){
      for(const edge of map.edges){
        const other=edge.from===id?edge.to:edge.to===id?edge.from:'';
        if(remaining.delete(other))group.add(other);
      }
    }
    groups.push(map.papers.filter(item=>group.has(item.id)));
  }
  return groups;
}

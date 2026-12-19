import {schemaInitializer} from './schema-initialization';
import {graphIdentifier,type LibraryGraphNeighbor} from './library-graph';
import {projectLibrarySimilarity} from './library-similarity-projection';
import {fetchSemanticScholar,SemanticScholarQuotaError,SemanticScholarRateLimitError} from './semantic-scholar';

export type ExternalPaper = {id:string;canonicalId:string;title:string;authors:string;venue:string;year:string;url:string};
type StoredPaper = ExternalPaper & {abstract:string;citations:number;publishedAt:string|null;doi:string|null};
type ProviderPaper = {paperId?:string;title?:string;authors?:{name:string}[];year?:number;url?:string;venue?:string;citationCount?:number;abstract?:string;publicationDate?:string;externalIds?:{DOI?:string;ArXiv?:string}};
export type ExternalStatus = 'ready'|'empty'|'missing_id'|'unindexed'|'busy'|'limited'|'unavailable';
type ProfileStatus=ExternalStatus|'partial'|'sampled';
type CacheRow = {papers:string;checked_at:number;retry_at:number;status:ExternalStatus};
export type DiscoveryOrigin = {key:string;identifier:string;title:string};

const DAY=86_400_000;
const paperIdPattern=/^[0-9a-f]{40}$/i;
const ensureDiscoveryCache=schemaInitializer(async db=>{
  await db.prepare(`CREATE TABLE IF NOT EXISTS external_paper_discovery (
    space_id TEXT NOT NULL REFERENCES research_spaces(id) ON DELETE CASCADE,
    origin TEXT NOT NULL, papers TEXT NOT NULL DEFAULT '[]', checked_at INTEGER NOT NULL DEFAULT 0,
    retry_at INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'busy', lease TEXT NOT NULL DEFAULT '',
    PRIMARY KEY(space_id,origin))`).run();
},'external-paper-discovery-v1');

export async function discoveryOrigin(db:D1Database,spaceId:string,paperId:string,externalId:string) {
  const ownedPaper=await db.prepare('SELECT canonical_id,doi,url,title FROM monitored_papers WHERE space_id=? AND id=?').bind(spaceId,paperId)
    .first<{canonical_id:string;doi:string|null;url:string;title:string}>();
  if(!ownedPaper)return null;
  await ensureDiscoveryCache(db);
  if(!externalId)return {key:ownedPaper.canonical_id,identifier:graphIdentifier(ownedPaper),title:ownedPaper.title};
  if(!paperIdPattern.test(externalId))return null;
  const found=await db.prepare(`SELECT j.value->>'$.title' AS title FROM external_paper_discovery d JOIN json_each(d.papers) j
    WHERE d.space_id=? AND j.value->>'$.id'=? LIMIT 1`).bind(spaceId,externalId).first<{title:string}>();
  return found?{key:'s2:'+externalId,identifier:externalId,title:found.title}:null;
}

export async function cachedDiscoveryPaper(db:D1Database,spaceId:string,origin:string,id:string) {
  const stored=await db.prepare(`SELECT j.value AS paper FROM external_paper_discovery d JOIN json_each(d.papers) j
    WHERE d.space_id=? AND d.origin=? AND j.value->>'$.id'=? LIMIT 1`).bind(spaceId,origin,id).first<{paper:string}>();
  return stored?JSON.parse(stored.paper) as StoredPaper:null;
}

function normalize(paper:ProviderPaper):StoredPaper|null {
  if(!paperIdPattern.test(paper.paperId||'')||typeof paper.title!=='string'||!paper.title.trim())return null;
  const id=paper.paperId!.toLowerCase();
  const doi=typeof paper.externalIds?.DOI==='string'&&/^10\.\d{4,9}\/[^\s]+$/i.test(paper.externalIds.DOI)?paper.externalIds.DOI.toLowerCase():null;
  const arxiv=paper.externalIds?.ArXiv;
  const year=String(paper.year||'').slice(0,4);
  return {id,title:paper.title.trim().slice(0,1000),doi,canonicalId:doi?'doi:'+doi:arxiv?'arxiv:'+arxiv.toLowerCase():'s2:'+id,
    authors:(paper.authors||[]).slice(0,12).map(a=>a.name).filter(Boolean).join(', ').slice(0,800),
    venue:String(paper.venue||'').slice(0,250),year,url:doi?'https://doi.org/'+doi:'https://www.semanticscholar.org/paper/'+id,
    abstract:String(paper.abstract||'').slice(0,2400),citations:Math.max(0,Number(paper.citationCount)||0),publishedAt:paper.publicationDate||null};
}

function visiblePapers(json:string):ExternalPaper[] {
  return (JSON.parse(json) as StoredPaper[]).map(({id,canonicalId,title,authors,venue,year,url})=>({id,canonicalId,title,authors,venue,year,url}));
}

async function claimCache(db:D1Database,spaceId:string,key:string){
  const now=Date.now(),token=crypto.randomUUID();
  const claim=await db.prepare(`INSERT INTO external_paper_discovery(space_id,origin,lease,retry_at) VALUES(?,?,?,?)
    ON CONFLICT(space_id,origin) DO UPDATE SET lease=excluded.lease,retry_at=excluded.retry_at
    WHERE external_paper_discovery.retry_at<=?`).bind(spaceId,key,token,now+60_000,now).run();
  const row=await db.prepare('SELECT papers,checked_at,retry_at,status FROM external_paper_discovery WHERE space_id=? AND origin=?')
    .bind(spaceId,key).first<CacheRow>();
  return {now,token,row,claimed:!!claim.meta.changes};
}

async function storeCache(db:D1Database,spaceId:string,key:string,token:string,json:string,checkedAt:number,retry:number,status:string){
  await db.batch([
    db.prepare('UPDATE external_paper_discovery SET papers=?,checked_at=?,retry_at=?,lease=\'\',status=? WHERE space_id=? AND origin=? AND lease=?')
      .bind(json,checkedAt,Date.now()+retry,status,spaceId,key,token),
    db.prepare(`DELETE FROM external_paper_discovery WHERE space_id=? AND lease='' AND origin IN (
      SELECT origin FROM external_paper_discovery WHERE space_id=? AND lease='' ORDER BY max(checked_at,retry_at) DESC,origin LIMIT -1 OFFSET 64)`).bind(spaceId,spaceId)
  ]);
}

export async function discoverExternalPapers(db:D1Database,spaceId:string,origin:DiscoveryOrigin){
  if(!origin.identifier)return {papers:[],status:'missing_id' as const,checkedAt:0};
  const {now,token,claimed,row}=await claimCache(db,spaceId,origin.key);
  const cached=visiblePapers(row?.papers||'[]');
  if(!claimed)return {papers:cached,status:row?.status||'busy',checkedAt:row?.checked_at||0};

  const options={database:db,spaceId,scopeKey:'paper-discovery',feature:'research-map',featureDailyLimit:48,maxRetries:0,maxInlineWaitMs:2200};
  const read=(url:URL)=>fetchSemanticScholar(url,{signal:AbortSignal.timeout(12_000)},options);
  let providerId=origin.identifier;
  let status:ExternalStatus='ready',papers:StoredPaper[]|null=null;
  let retry=7*DAY;
  try {
    if(!paperIdPattern.test(providerId)){
      const endpoint=new URL('https://api.semanticscholar.org/graph/v1/paper/'+encodeURIComponent(providerId));
      endpoint.searchParams.set('fields','paperId');
      const result=await read(endpoint);
      if(result.status===404)status='unindexed';
      else if(!result.ok)throw Error('upstream');
      else {
        const data=await result.json() as ProviderPaper;
        if(!paperIdPattern.test(data.paperId||''))throw Error('missing provider identity');
        providerId=data.paperId!;
      }
    }
    if(status==='ready'){
      const endpoint=new URL('https://api.semanticscholar.org/recommendations/v1/papers/forpaper/'+encodeURIComponent(providerId));
      endpoint.searchParams.set('limit','12');
      endpoint.searchParams.set('fields','paperId,externalIds,title,abstract,authors,venue,publicationDate,year,citationCount');
      const result=await read(endpoint);
      if(result.status===404)status='unindexed';
      else {
        if(!result.ok)throw Error('upstream');
        const payload=await result.json() as {recommendedPapers?:ProviderPaper[]};
        if(!Array.isArray(payload.recommendedPapers))throw Error('invalid list');
        const seen=new Set([origin.key.toLowerCase(),'s2:'+providerId.toLowerCase()]);
        papers=[];
        for(const source of payload.recommendedPapers.slice(0,12)){
          const paper=normalize(source);
          if(!paper||seen.has(paper.canonicalId)||seen.has('s2:'+paper.id))continue;
          seen.add(paper.canonicalId);seen.add('s2:'+paper.id);papers.push(paper);
        }
        status=papers.length?'ready':'empty';
      }
    }
    if(status==='unindexed')retry=DAY;
  }catch(error){
    const quota=error instanceof SemanticScholarQuotaError,limited=error instanceof SemanticScholarRateLimitError;
    status=quota||limited?'limited':'unavailable';
    retry=quota?DAY-(now%DAY):limited?Math.min(DAY,Math.max(60,error.retryAfterSeconds)*1000):60_000;
  }
  const checkedAt=papers!==null?now:row?.checked_at||0;
  const json=papers!==null?JSON.stringify(papers):row?.papers||'[]';
  await storeCache(db,spaceId,origin.key,token,json,checkedAt,retry,status);
  return {papers:visiblePapers(json),status,checkedAt};
}

export async function externalCitationMap(db:D1Database,spaceId:string,paper:StoredPaper) {
  const key='evidence:s2:'+paper.id;
  const {now,token,claimed,row}=await claimCache(db,spaceId,key);
  let links=JSON.parse(row?.papers||'[]') as LibraryGraphNeighbor[];
  let status:ProfileStatus=row?.status||'busy';
  if(claimed){
    let completed=0,more=false,limited=false,unindexed=false,delay=60_000;
    for(const kind of ['reference','citation'] as const){
      const endpoint=new URL('https://api.semanticscholar.org/graph/v1/paper/'+encodeURIComponent(paper.id)+'/'+kind+'s');
      endpoint.searchParams.set('fields','paperId,externalIds,title,authors,year');
      endpoint.searchParams.set('limit','50');
      try{
        const response=await fetchSemanticScholar(endpoint,{signal:AbortSignal.timeout(12_000)},{
          database:db,spaceId,scopeKey:'external-citation-map',feature:'research-map',featureDailyLimit:48,maxRetries:0,maxInlineWaitMs:2200
        });
        if(response.status===404){unindexed=true;break;}
        if(!response.ok)throw Error('upstream');
        const payload=await response.json() as {data?:{citedPaper?:ProviderPaper;citingPaper?:ProviderPaper}[];next?:number};
        if(!Array.isArray(payload.data))throw Error('invalid citation page');
        const fresh=new Map<string,LibraryGraphNeighbor>();
        for(const entry of payload.data.slice(0,50)){
          const source=kind==='reference'?entry.citedPaper:entry.citingPaper;
          const neighbor=source&&normalize(source);
          if(neighbor&&neighbor.id!==paper.id&&neighbor.canonicalId!==paper.canonicalId){
            const {title,url,authors,year,canonicalId}=neighbor;
            fresh.set(canonicalId,{title,url,authors,year,canonicalId,kind,provider:'Semantic Scholar'});
          }
        }
        links=[...links.filter(item=>item.kind!==kind),...fresh.values()];
        more||=typeof payload.next==='number';
        completed++;
      }catch(error){
        if(error instanceof SemanticScholarQuotaError||error instanceof SemanticScholarRateLimitError){
          limited=true;
          delay=error instanceof SemanticScholarQuotaError?DAY-now%DAY:Math.max(60_000,Math.min(DAY,error.retryAfterSeconds*1000));
          break;
        }
      }
    }
    status=limited?'limited':completed===2?(more?'sampled':links.length?'ready':'empty'):completed?'partial':unindexed?'unindexed':'unavailable';
    const checkedAt=completed?now:row?.checked_at||0;
    await storeCache(db,spaceId,key,token,JSON.stringify(links),checkedAt,completed===2?7*DAY:unindexed?DAY:delay,status);
  }
  const {canonicalId,title,authors,year,url}=paper;
  const snapshot=await projectLibrarySimilarity(db,spaceId,{id:'s2:'+paper.id,canonicalId,title,authors,year,url,external:true,links},status);
  return {...snapshot,status,references:links.filter(link=>link.kind==='reference').length,citations:links.filter(link=>link.kind==='citation').length};
}

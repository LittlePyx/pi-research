import {hasCitedMeasurement,publicationBlocked} from "./verified-abstract-claims.ts";
import {validatedSources,type SourceCounts} from "./discovery/query-coverage.ts";
type Candidate={canonicalId:string;title:string;authors:string;venue:string;doi:string|null;url:string;publishedAt:string|null;abstractText:string;source:string;horizon:string;provenance?:{channel:string;queryText?:string;sourceKey:string}[]};
type Review={citedMeasurement?:true;canonicalId:string;recommended:boolean;isPaper:boolean;verificationStatus:string;verificationRetryable?:boolean;verificationCoverageScore:number;screeningReason:string;researchProblemId:string;summaryZh:string;summaryEn:string;contributionZh:string;contributionEn:string;whyReadZh:string;whyReadEn:string;readingFocusZh:string;readingFocusEn:string;limitationsZh:string;limitationsEn:string};
export type TaskBriefSummary={briefDate:string;status:string;headlineZh:string;headlineEn:string;overviewZh:string;overviewEn:string;signalsZh:string[];signalsEn:string[];readingPlanZh:string[];readingPlanEn:string[];metrics:Record<string,number>;model:string;error?:string|null};
export type TaskBriefRecord={paperId:string|null;canonicalId:string;title:string;authors:string;venue:string;doi:string|null;url:string;publishedAt:string|null;journalDoi?:string;journalPublishedOnline?:string;preprintUrl?:string;preprintPublishedAt?:string;discoveredAt:string|null;source:string;horizon:string;queries:{channel:string;query:string}[];abstractText:string;abstractHash:string|null;abstractTruncated:boolean;selected:boolean;signalZh:string;signalEn:string;actionZh:string;actionEn:string;review:Review|null};
type SearchWindow={horizon:'days'|'months'|'years';returned:number;examined?:number;eligible?:number;retained:number;failedQueries?:number;sources?:SourceCounts[]};
export type TaskBriefPayload={version:1;job:{id:string;startedAt:string;trigger:string;resumeOfJobId:string|null};scope:{description:string;problemId:string|null};plan:{days:string[];months:string[];years:string[]}|null;searchWindows?:SearchWindow[];summary:TaskBriefSummary;records:TaskBriefRecord[];coverage:{candidateCount:number;reviewCount:number;capturedCount:number;bounded:boolean}};
export type TaskBriefView=TaskBriefPayload & {snapshotId:string;capturedAt:string;covers?:Record<string,import('./paper-figure').PaperFigure>;currentStates:{paperId:string;readingStatus:string;feedback:string|null;saved:boolean;recommended:boolean;snoozed:boolean}[]};
export type TodayEdition={id:string;date:string;publishedAt:string;trigger:string};
export type TodayArchive={editions:TodayEdition[];currentId:string|null;issue:TaskBriefView|null;changes:{added:number;removed:number}|null};
async function storageAvailable(db:D1Database){return Boolean(await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='monitor_task_briefs'").first());}
function object(text:string):Record<string,unknown>{try{const v=JSON.parse(text);return v&&typeof v==='object'&&!Array.isArray(v)?v:{}}catch{return {}}}
async function hash(text:string){const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));return Array.from(new Uint8Array(bytes)).map(b=>b.toString(16).padStart(2,'0')).join('');}

// This belongs to one immutable edition. Never substitute the latest run's
// counts or copy provider payloads, author details or queue identifiers.
export function briefSearchWindows(work:Record<string,unknown>) {
 const saved=work.horizonStats as Record<string,{completed?:boolean;rawCandidates?:number;candidates?:number;
   sourceTiming?:{admissionExamined?:number;admissionEligible?:number}}>|undefined;
 const receipts=work.receipts as Record<string,{total?:number;failedQueries?:number;checkedQueries?:number;sources?:unknown}>|undefined;
 const count=(n?:number)=>typeof n==="number" && Number.isSafeInteger(n) && n>=0?n:undefined;
 const windows:SearchWindow[]=[];
 if (work.scanMode==="quality_queue") return windows;
 for(const horizon of ['days','months','years'] as const) {
  const h=saved?.[horizon], receipt=receipts?.[horizon];
  if(h?.completed!==true || work.scanMode==="fresh_only"&&horizon!=="days")continue;
  const returned=count(h.rawCandidates),retained=count(h.candidates);
  if(returned===undefined || retained===undefined)continue;
  windows.push({horizon,returned,retained,
   examined:count(receipt?.total)??count(h.sourceTiming?.admissionExamined),
   ...validatedSources(receipt?.sources,receipt?.checkedQueries,receipt?.failedQueries),
   eligible:count(h.sourceTiming?.admissionEligible),failedQueries:count(receipt?.failedQueries)});
 }
 return windows;
}

/** Captures the actual candidates/reviews supplied to this task's brief, before daily merging. */
export async function prepareTaskBriefCapture(db:D1Database,spaceId:string,jobId:string,description:string,summary:TaskBriefSummary,candidates:Candidate[],reviews:(Review & {verificationReport?:unknown})[],selectedCanonicalIds:string[]) {
 const job=await db.prepare('SELECT id,started_at,trigger_source,resume_of_job_id,work_queue_json FROM monitor_scan_jobs WHERE id=? AND space_id=?').bind(jobId,spaceId).first<{id:string;started_at:string;trigger_source:string;resume_of_job_id:string|null;work_queue_json:string}>();
 if(!job)return null;
 if(!await storageAvailable(db))await db.batch([
  db.prepare(`CREATE TABLE IF NOT EXISTS monitor_task_briefs (
   id TEXT PRIMARY KEY NOT NULL, space_id TEXT NOT NULL REFERENCES research_spaces(id) ON DELETE CASCADE,
   scan_job_id TEXT NOT NULL REFERENCES monitor_scan_jobs(id) ON DELETE CASCADE,
   payload_json TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`),
  db.prepare('CREATE INDEX IF NOT EXISTS idx_monitor_task_briefs_space_job ON monitor_task_briefs(space_id,scan_job_id,created_at)'),
 ]);
 const work=object(job.work_queue_json),frozen=work.frozenQueryPlan as {queries?:Record<string,unknown>;problemQueries?:{problemId?:unknown}}|undefined;
 const plan=frozen?.queries?Object.fromEntries(['days','months','years'].map(h=>[h,Array.isArray(frozen.queries?.[h])?(frozen.queries![h] as unknown[]).filter((q):q is string=>typeof q==='string'):[]])) as TaskBriefPayload['plan']:null;
 const candidateById=new Map(candidates.map(c=>[c.canonicalId,c])),reviewById=new Map(reviews.map(r=>[r.canonicalId,r]));
 const order=Array.from(new Set([...selectedCanonicalIds,...reviews.map(r=>r.canonicalId),...candidates.map(c=>c.canonicalId)])).filter(id=>candidateById.has(id));
 const ids=order.slice(0,48);
 const rows=ids.length?(await db.prepare(`SELECT id,canonical_id,discovered_at FROM monitored_papers WHERE space_id=? AND canonical_id IN (${ids.map(()=>'?').join(',')})`).bind(spaceId,...ids).all<{id:string;canonical_id:string;discovered_at:string}>()).results:[];
 const records=await Promise.all(ids.map(async canonicalId=>{
  const c=candidateById.get(canonicalId)!,r=reviewById.get(canonicalId),row=rows.find(p=>p.canonical_id===canonicalId),index=selectedCanonicalIds.indexOf(canonicalId);
  // Abstract text is the task's supplied evidence, not a later paper_insights value.
  const abstractText=r?c.abstractText.slice(0,12000):'';
  // Preserve this edition's evidence decision without serializing the audit.
  const measured=r && index>=0 && r.recommended && !r.verificationRetryable &&
    c.abstractText.length===abstractText.length && hasCitedMeasurement(r,abstractText);
  const review=r?{...(measured?{citedMeasurement:true as const}:{}),canonicalId:r.canonicalId,recommended:r.recommended,isPaper:r.isPaper,verificationStatus:r.verificationStatus,verificationRetryable:r.verificationRetryable||false,verificationCoverageScore:r.verificationCoverageScore,screeningReason:r.screeningReason,researchProblemId:r.researchProblemId,summaryZh:r.summaryZh,summaryEn:r.summaryEn,contributionZh:r.contributionZh,contributionEn:r.contributionEn,whyReadZh:r.whyReadZh,whyReadEn:r.whyReadEn,readingFocusZh:r.readingFocusZh,readingFocusEn:r.readingFocusEn,limitationsZh:r.limitationsZh,limitationsEn:r.limitationsEn}:null;
  return {paperId:row?.id||null,canonicalId,title:c.title,authors:c.authors,venue:c.venue,doi:c.doi,url:c.url,publishedAt:c.publishedAt,discoveredAt:row?.discovered_at||null,source:c.source,horizon:c.horizon,queries:(c.provenance||[]).filter(p=>p.queryText).map(p=>({channel:p.channel,query:p.queryText!})),abstractText,abstractHash:abstractText?await hash(abstractText):null,abstractTruncated:Boolean(r&&c.abstractText.length>abstractText.length),selected:index>=0&&Boolean(r?.recommended&&!r.verificationRetryable&&['verified','revised'].includes(r.verificationStatus)),signalZh:index>=0?summary.signalsZh[index]||'':'',signalEn:index>=0?summary.signalsEn[index]||'':'',actionZh:index>=0?summary.readingPlanZh[index]||'':'',actionEn:index>=0?summary.readingPlanEn[index]||'':'',review};
 }));
 const payload:TaskBriefPayload={version:1,job:{id:job.id,startedAt:job.started_at,trigger:job.trigger_source,resumeOfJobId:job.resume_of_job_id},scope:{description,problemId:typeof frozen?.problemQueries?.problemId==='string'?frozen.problemQueries.problemId:null},plan,summary,records,coverage:{candidateCount:candidates.length,reviewCount:reviews.length,capturedCount:records.length,bounded:order.length>records.length}};
 const windows=briefSearchWindows(work);
 if(windows.length)payload.searchWindows=windows;
 if(work.scanMode==="quality_queue")payload.plan=null;
 let json=JSON.stringify(payload);
 while(new TextEncoder().encode(json).byteLength>1200000&&payload.records.length>6){payload.records.pop();payload.coverage.capturedCount=payload.records.length;payload.coverage.bounded=true;json=JSON.stringify(payload)}
 if(new TextEncoder().encode(json).byteLength>1200000)throw Error('Task brief evidence exceeds the capture bound');
 const snapshotId=await hash(JSON.stringify({spaceId,payload}));
 return db.prepare(`INSERT INTO monitor_task_briefs(id,space_id,scan_job_id,payload_json) SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM monitor_scan_jobs WHERE id=? AND space_id=?) ON CONFLICT(id) DO NOTHING`).bind(snapshotId,spaceId,jobId,json,jobId,spaceId);
}

export async function readTaskBrief(db:D1Database,spaceId:string,jobId='',snapshotId='',paperId=''):Promise<TaskBriefView|null>{
 if(!await storageAvailable(db))return null;
 const row=await db.prepare(`SELECT b.id,b.payload_json,b.created_at FROM monitor_task_briefs b JOIN monitor_scan_jobs j ON j.id=b.scan_job_id AND j.space_id=b.space_id WHERE b.space_id=? AND (?='' OR b.scan_job_id=?) AND (?='' OR b.id=?) AND (?='' OR EXISTS(SELECT 1 FROM json_each(b.payload_json,'$.records') r WHERE json_extract(r.value,'$.paperId')=? AND json_extract(r.value,'$.selected')=1)) ORDER BY j.started_at DESC,j.rowid DESC,b.created_at DESC,b.rowid DESC LIMIT 1`).bind(spaceId,jobId,jobId,snapshotId,snapshotId,paperId,paperId).first<{id:string;payload_json:string;created_at:string}>();
 if(!row)return null;
 const payload=JSON.parse(row.payload_json) as TaskBriefPayload;
 const ids=payload.records.map(r=>r.paperId).filter((id):id is string=>Boolean(id));
 const states=ids.length?(await db.prepare(`SELECT p.id AS paperId,COALESCE(r.status,'unread') AS readingStatus,f.feedback,COALESCE(f.saved,0) AS saved,CASE WHEN julianday(d.snoozed_until)>julianday('now') THEN 1 ELSE 0 END AS snoozed,CASE WHEN i.llm_recommended=1 AND i.analysis_source='deepseek' THEN 1 ELSE 0 END AS recommended FROM monitored_papers p LEFT JOIN paper_delivery_state d ON d.paper_id=p.id AND d.space_id=p.space_id LEFT JOIN paper_insights i ON i.paper_id=p.id AND i.space_id=p.space_id LEFT JOIN paper_reading_progress r ON r.paper_id=p.id AND r.space_id=p.space_id LEFT JOIN paper_feedback f ON f.paper_id=p.id AND f.space_id=p.space_id WHERE p.space_id=? AND p.id IN (${ids.map(()=>'?').join(',')})`).bind(spaceId,...ids).all<{paperId:string;readingStatus:string;feedback:string|null;saved:number;recommended:number;snoozed:number}>()).results:[];
 return {...payload,snapshotId:row.id,capturedAt:row.created_at,currentStates:states.map(s=>({...s,saved:Boolean(s.saved),recommended:Boolean(s.recommended),snoozed:Boolean(s.snoozed)}))};
}

const strings=(value:string):string[]=>{
 try{const items=JSON.parse(value);return Array.isArray(items)?items.filter(item=>typeof item==='string'):[]}catch{return []}
};

// Combined prose may depend on a withheld paper even when it is not named.
export const withheldBriefText = {
  headlineZh:"本期有论文需复核", headlineEn:"Some papers need review",
  overviewZh:"因出版或核验状态有变化，已暂停展示相关推荐和本期综合结论。原始记录仍可在文献库查阅。",
  overviewEn:"Publication or review status has changed. Affected recommendations and the combined conclusions are on hold. The original records remain in the library.",
};

/** Only the display copy changes. Capture, audit and edition history keep their original records. */
export async function projectBriefPublicationVersions(db:D1Database,spaceId:string,issue:TaskBriefView|null) {
 if(!issue)return null;
 const ids=[...new Set(issue.records.flatMap(r=>r.paperId?[r.paperId]:[]))];
 if(!ids.length)return issue;
 const versions=await db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='paper_publication_versions'").first();
 type Current={id:string;title:string;abstractText:string;report:string;journalDoi?:string;venue?:string;url?:string;journalPublishedOnline?:string;preprintUrl?:string;preprintPublishedAt?:string};
 const fields=versions?`,v.journal_doi AS journalDoi,v.journal_venue AS venue,v.journal_url AS url,
   v.journal_published_online AS journalPublishedOnline,v.preprint_url AS preprintUrl,v.preprint_published_at AS preprintPublishedAt`:"";
 const join=versions?"LEFT JOIN paper_publication_versions v ON v.space_id=p.space_id AND v.paper_id=p.id":"";
 const current=await db.prepare(`SELECT p.id,p.title,i.abstract_text AS abstractText,i.verification_json AS report ${fields}
   FROM monitored_papers p LEFT JOIN paper_insights i ON i.space_id=p.space_id AND i.paper_id=p.id ${join}
   WHERE p.space_id=? AND p.id IN (SELECT value FROM json_each(?))`).bind(spaceId,JSON.stringify(ids)).all<Current>();
 const byPaper=new Map(current.results.map(row=>[row.id,row]));
 const withheld=new Set<string>();
 for(const r of issue.records){
   if(!r.paperId)continue;
   const now=byPaper.get(r.paperId);
   if(publicationBlocked(r.title,r.abstractText,"") || now && publicationBlocked(now.title,now.abstractText,now.report)){
     withheld.add(r.paperId);
   }
 }
 const selected=issue.records.filter(r=>r.selected);
 const affected=selected.some(r=>r.paperId&&withheld.has(r.paperId));
 const keep=(r:TaskBriefRecord)=>!r.paperId||!withheld.has(r.paperId);
 const records=issue.records.filter(keep).map(record=>{
   const v=record.paperId&&byPaper.get(record.paperId);
   return v&&v.journalDoi&&v.journalPublishedOnline?{...record,journalDoi:v.journalDoi,doi:v.journalDoi,venue:v.venue||record.venue,url:v.url||record.url,
     publishedAt:v.journalPublishedOnline,journalPublishedOnline:v.journalPublishedOnline,preprintUrl:v.preprintUrl,preprintPublishedAt:v.preprintPublishedAt}:record;
 });
 if (!withheld.size) return {...issue,records};
 // Use the surviving records' own signals. Positional arrays can drift after removing a paper.
 const published=records.filter(r=>r.selected);
 const summary=affected?{...issue.summary,...withheldBriefText,
   signalsZh:published.map(r=>r.signalZh),signalsEn:published.map(r=>r.signalEn),
   readingPlanZh:published.map(r=>r.actionZh),readingPlanEn:published.map(r=>r.actionEn),
 }:issue.summary;
 return {...issue,records,summary,currentStates:issue.currentStates.filter(s=>!withheld.has(s.paperId))};
}

async function readLegacyEdition(db:D1Database,spaceId:string,id:string):Promise<TaskBriefView|null>{
 const row=await db.prepare(`SELECT id,brief_date,updated_at,headline_zh,headline_en,overview_zh,overview_en,
  signals_zh,signals_en,reading_plan_zh,reading_plan_en,paper_ids,metrics_json,model,status
  FROM monitor_daily_briefs WHERE space_id=? AND id=? AND status='ready'`).bind(spaceId,id).first<Record<string,string>>();
 if(!row)return null;
 const ids=strings(row.paper_ids).slice(0,48);
 const papers=ids.length?(await db.prepare(`SELECT id,canonical_id,title,authors,venue,doi,url,published_at,source,horizon
  FROM monitored_papers WHERE space_id=? AND id IN (${ids.map(()=>'?').join(',')})`).bind(spaceId,...ids).all<Record<string,string|null>>()).results:[];
 const signalsZh=strings(row.signals_zh),signalsEn=strings(row.signals_en),readingPlanZh=strings(row.reading_plan_zh),readingPlanEn=strings(row.reading_plan_en);
 const records=ids.flatMap((id,index)=>{
  const p=papers.find(paper=>paper.id===id);
  return p?[{paperId:id,canonicalId:p.canonical_id||id,title:p.title||id,authors:p.authors||'',venue:p.venue||'',doi:p.doi,url:p.url||'',
   publishedAt:p.published_at,discoveredAt:null,source:p.source||'',horizon:p.horizon||'',queries:[],abstractText:'',abstractHash:null,
   abstractTruncated:false,selected:true,signalZh:signalsZh[index]||'',signalEn:signalsEn[index]||'',
   actionZh:readingPlanZh[index]||'',actionEn:readingPlanEn[index]||'',review:null}]:[];
 });
 return {version:1,snapshotId:'legacy-'+row.id,capturedAt:row.updated_at,job:{id:row.id,startedAt:row.updated_at,trigger:'legacy',resumeOfJobId:null},
  scope:{description:'',problemId:null},plan:null,summary:{briefDate:row.brief_date,headlineZh:row.headline_zh,headlineEn:row.headline_en,overviewZh:row.overview_zh,
   overviewEn:row.overview_en,signalsZh,signalsEn,readingPlanZh,readingPlanEn,model:row.model,status:row.status,metrics:object(row.metrics_json) as Record<string,number>},
  records,currentStates:[],coverage:{candidateCount:ids.length,reviewCount:records.length,capturedCount:records.length,bounded:false}};
}

export async function prepareLegacyEditionPreservation(db:D1Database,spaceId:string,id:string,jobId:string|null) {
 if(!jobId||!await storageAvailable(db))return null;
 const preserved=await db.prepare(`SELECT j.id FROM monitor_scan_jobs j WHERE j.space_id=? AND j.id=? AND j.status='ready'
  AND NOT EXISTS(SELECT 1 FROM monitor_task_briefs b WHERE b.space_id=j.space_id AND b.scan_job_id=j.id)`).bind(spaceId,jobId).first();
 if(!preserved)return null;
 const issue=await readLegacyEdition(db,spaceId,id);
 if(!issue)return null;
 return db.prepare(`INSERT OR IGNORE INTO monitor_task_briefs(id,space_id,scan_job_id,payload_json,created_at)
  VALUES(?,?,?,?,?)`).bind(issue.snapshotId,spaceId,jobId,JSON.stringify({...issue,job:{...issue.job,id:jobId}}),issue.capturedAt);
}

export async function readTodayArchive(db:D1Database,spaceId:string,editionId:string,display=true):Promise<TodayArchive>{
 const snapshotStorage=await storageAvailable(db);
 // Pin the first saved edition of a completed scan. Later enrichment may add evidence snapshots for the same job.
 const snapshots=snapshotStorage?(await db.prepare(`SELECT b.id, json_extract(b.payload_json,'$.summary.briefDate') AS date,
  COALESCE(j.completed_at,b.created_at) AS publishedAt, j.trigger_source AS trigger
  FROM monitor_scan_jobs j JOIN monitor_task_briefs b ON b.space_id=j.space_id AND b.scan_job_id=j.id
  WHERE j.space_id=? AND j.status='ready' AND json_extract(b.payload_json,'$.summary.status')='ready'
   AND COALESCE(json_extract(j.work_queue_json,'$.scanMode'),'')!='quality_queue'
   AND (j.resume_of_job_id IS NULL OR EXISTS(
    SELECT 1 FROM monitor_scan_jobs interrupted WHERE interrupted.id=j.resume_of_job_id
     AND interrupted.space_id=j.space_id AND interrupted.status='error'))
   AND b.rowid=(SELECT MIN(first.rowid) FROM monitor_task_briefs first WHERE first.space_id=j.space_id AND first.scan_job_id=j.id
    AND json_extract(first.payload_json,'$.summary.status')='ready')
  ORDER BY datetime(publishedAt) DESC,b.rowid DESC LIMIT 30`).bind(spaceId).all<TodayEdition>()).results:[];
 const legacy=(await db.prepare(`SELECT 'legacy-'||d.id AS id,d.brief_date AS date,d.updated_at AS publishedAt,'legacy' AS trigger
  FROM monitor_daily_briefs d WHERE d.space_id=? AND d.status='ready'
  ${snapshotStorage?`AND NOT EXISTS(SELECT 1 FROM monitor_task_briefs b WHERE b.space_id=d.space_id AND b.scan_job_id=d.scan_job_id)
   AND NOT EXISTS(SELECT 1 FROM monitor_scan_jobs j WHERE j.id=d.scan_job_id AND j.space_id=d.space_id AND j.status!='ready')`:''}
  ORDER BY d.brief_date DESC LIMIT 30`).bind(spaceId).all<TodayEdition>()).results;
 const time=(value:string)=>Date.parse(/[zZ]|[+-]\d\d:\d\d$/.test(value)?value:value.replace(' ','T')+'Z');
 const editions=[...snapshots,...legacy].sort((a,b)=>time(b.publishedAt)-time(a.publishedAt)).slice(0,30);
 const selected=editionId||editions[0]?.id;
 const savedIds=new Set(snapshots.map(item=>item.id));
 const read=(id:string)=>savedIds.has(id)?readTaskBrief(db,spaceId,'',id):readLegacyEdition(db,spaceId,id.slice(7));
 const selectedIndex=editions.findIndex(edition=>edition.id===selected);
 const archivedSnapshot=editionId&&selectedIndex<0&&snapshotStorage&&!editionId.startsWith('legacy-')
  ? await db.prepare(`SELECT b.id FROM monitor_task_briefs b JOIN monitor_scan_jobs j ON j.id=b.scan_job_id AND j.space_id=b.space_id
    WHERE b.space_id=? AND b.id=? AND j.status='ready' AND json_extract(b.payload_json,'$.summary.status')='ready'`)
    .bind(spaceId,editionId).first<{id:string}>():null;
 const issue=selected&&selectedIndex>=0?await read(selected):editionId.startsWith('legacy-')
  ? await readLegacyEdition(db,spaceId,editionId.slice(7))
  : archivedSnapshot?await readTaskBrief(db,spaceId,'',archivedSnapshot.id):null;
 const prev=issue&&editions[selectedIndex+1]?await read(editions[selectedIndex+1].id):null;
 const keys=(brief:TaskBriefView)=>new Set(brief.records.filter(r=>r.selected).map(r=>r.paperId||r.canonicalId));
 const before=prev?keys(prev):null,after=issue?keys(issue):null;
 return {editions,currentId:editions[0]?.id||null,issue:display?await projectBriefPublicationVersions(db,spaceId,issue):issue,changes:before&&after?{
  added:[...after].filter(id=>!before.has(id)).length,removed:[...before].filter(id=>!after.has(id)).length,
 }:null};
}

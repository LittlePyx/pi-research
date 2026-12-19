import {extractOpenReviewPdf,extractBioRxivPdf} from "./open-preprint-extractors";
import {createFigureExtractorRegistry,UNAVAILABLE_FIGURE} from "./figure-extractor-registry";
import {requestLocal} from './request-local.ts';
import {publisherPdfHost,registeredPublicationPdf} from './registered-publication-pdf';
import {selectPaperFigures} from './paper-figure';
import {matchArxivEntry,numberedArticleFigures,openCopyPdfs,springerOpeningFigure} from './alternate-figure-sources';
import {repositoryPaperFigures} from './repository-paper-figures';
import {arxivFigureResult,arxivPdfReference,boundedFigureHtml,dataCiteFigurePreprint,dataCiteFigureSearch,figureDoiFromTitle,figureArxivId,INLINE_FIGURE_PREFIX,MAX_INLINE_FIGURE_URL,type PaperFigure,type PaperFigurePdf,type PaperFigureResult} from './paper-figure';
import {ExternalSourceCooldownError,fetchExternalSource} from './external-source-throttle';
import {editorialPaperFigure,figureDoi,verifiedPreprintFigures} from './editorial-paper-figure';
import {publisherPaperFigure} from './paper-publisher-figure';
import {apsPaperFigures} from './aps-paper-figure';
import {copernicusArticle,copernicusFigures} from './copernicus-figures.ts';
import {natureArticleUrl,naturePaperFigures} from './nature-paper-figure';

export function paperFigureIdentity(paper:{doi:string|null;url:string;canonicalId?:string}) {
 const canonical=(paper.canonicalId||'').toLowerCase();
 const doi=figureDoi(paper.doi,paper.url)||(canonical.startsWith('doi:')?canonical.slice(4):null);
 const id=figureArxivId(paper.url,doi)||
  (canonical.startsWith('arxiv:')?figureArxivId('','10.48550/arxiv.'+canonical.slice(6)):'');
 const editorial=editorialPaperFigure(doi,paper.url)||
  (id?editorialPaperFigure('10.48550/arxiv.'+id):null);
 // A curated source is matched by publication identity and can point to a differently titled preprint.
 const curatedId=figureArxivId(editorial?.sourceUrl||'',null);
 const knownPreprint=curatedId?{id:curatedId,confirmed:true}:id?{id,confirmed:false}:null;
 return {doi,knownPreprint,editorial};
}

// A complete miss is useful across the list-to-detail transition only.
// Keep failures with explicit recovery deadlines on their existing path.
const recentMissMs=20_000;
const figures=new Map<string,{until:number;result:PaperFigureResult;gallery:boolean;retried:boolean}>();
const activeLookups=requestLocal(()=>new Map<string,{result:Promise<PaperFigureResult>;gallery:boolean}>());
export const unavailableFigure:PaperFigureResult={status:'unavailable',figure:null};
type FigureDatabase=D1Database;
type FigurePreprint={id:string;confirmed:boolean};

function lookupFailure(error:unknown):PaperFigureResult {
 if(error instanceof ExternalSourceCooldownError)return {...unavailableFigure,retryAfterMs:error.retryAfterSeconds*1000};
 if(error instanceof TypeError||error instanceof Error&&/timeout|abort/i.test(error.name))return {...unavailableFigure,retryAfterMs:3000};
 return unavailableFigure;
}

function temporaryFigureStatus(status:number){
 return status===408||status===425||status===429||status>=500;
}

type CrossrefFigureRecord = {
 DOI?:string;
 resource?:{primary?:{URL?:string}};
 author?:{given?:string;family?:string}[];
 relation?:{'has-preprint'?:{id?:string;'id-type'?:string;'asserted-by'?:string}[]};
 license?:{URL?:string;'content-version'?:string;start?:{'date-time'?:string}}[];
 link?:{URL?:string;'content-type'?:string;'content-version'?:string}[];
};

async function crossrefFigureRecord(db:FigureDatabase,doi:string,signal:AbortSignal) {
 const response=await fetchExternalSource('https://api.crossref.org/works/'+encodeURIComponent(doi),
  {redirect:'manual',signal:AbortSignal.any([signal,AbortSignal.timeout(2300)]),headers:{Accept:'application/json'}},{database:db,sourceKey:'crossref',maxRetries:0,maxInlineWaitMs:500})
  .catch(()=>null);
 const data=JSON.parse(response?await boundedFigureHtml(response,'application/json')||'{}':'{}') as {message?:CrossrefFigureRecord};
 return data.message?.DOI?.toLowerCase()===doi?data.message:undefined;
}

function opticaPublishedPdf(record?:CrossrefFigureRecord):string|undefined {
 if(!record?.DOI?.startsWith('10.1364/')||!Array.isArray(record.license)||!Array.isArray(record.link))return;
 const open=record.license.some(item=>item?.['content-version']==='vor'&&
  /^(?:https?:\/\/doi\.org\/10\.1364\/OA_License_v[12]#VOR-OA|https?:\/\/creativecommons\.org\/licenses\/by\/4\.0\/?)$/i.test(item.URL||''));
 if(!open)return;
 for(const item of record.link){
  if(item?.['content-version']!=='vor'||!item.URL||!URL.canParse(item.URL))continue;
  const url=new URL(item.URL);
  if(url.origin!=='https://opg.optica.org'||url.username||url.password||!/^\/(?:[a-z]+\/)?viewmedia\.cfm$/i.test(url.pathname))continue;
  const params=new URLSearchParams(url.search.toLowerCase());
  const uri=params.get('uri')||'';
  if(params.get('seq')==='0'&&/^[a-z][a-z0-9]*-\d+-\d+-[a-z0-9]+$/.test(uri))
   return 'https://opg.optica.org/viewmedia.cfm?URI='+uri+'&seq=0';
 }
}

async function readablePublisherPdf(db:FigureDatabase,url:string,budget:number) {
 const response=await fetchExternalSource(url,{redirect:'manual',headers:{Range:'bytes=0-4',Accept:'application/pdf'},
  signal:AbortSignal.timeout(Math.max(1,budget))},
  {database:db,sourceKey:'publisher-figure-pdf-probe',maxRetries:0,maxInlineWaitMs:400}).catch(()=>null);
 if(!response)return false;
 try{
  if(!response.ok||!response.headers.get('content-type')?.toLowerCase().startsWith('application/pdf')||!response.body)return false;
  const reader=response.body.getReader(),signature:number[]=[];
  try{
   while(signature.length<5){
    const {value,done}=await reader.read();
    if(done)break;
    signature.push(...value.subarray(0,5-signature.length));
   }
  }finally{reader.releaseLock()}
  return String.fromCharCode(...signature)==='%PDF-';
 }catch{return false}
 finally{await response.body?.cancel().catch(()=>undefined)}
}

async function relatedPreprint(db:FigureDatabase,doi:string,title:string,authors:string,signal:AbortSignal,indexed:Promise<OpenWork>,record?:CrossrefFigureRecord) {
 const relations=record?.relation?.['has-preprint'];
 const ids=Array.isArray(relations)?[...new Set(relations.filter(item=>item?.['id-type']==='doi'&&typeof item.id==='string').map(item=>figureArxivId('',item.id!)).filter(Boolean))]:[];
 if(ids.length===1)return {id:ids[0],confirmed:Boolean(relations?.some(row=>row?.['asserted-by']==='subject'&&row.id&&figureArxivId('',row.id)===ids[0]))};
 const publisherAuthor=record?.author?.[0];
 const name=publisherAuthor?.given&&publisherAuthor.family?publisherAuthor.given+' '+publisherAuthor.family:authors;
 const indexedPreprint=openAlexPreprint(await indexed,doi);
 if(indexedPreprint||!name.trim())return indexedPreprint;
 const datacite=await fetchExternalSource(dataCiteFigureSearch(title,doi),
  {redirect:'manual',signal:AbortSignal.any([signal,AbortSignal.timeout(2500)]),headers:{Accept:'application/vnd.api+json'}},
  {database:db,sourceKey:'datacite-figure-match',maxRetries:0,maxInlineWaitMs:500}).catch(()=>null);
 const match=datacite?dataCiteFigurePreprint(JSON.parse(await boundedFigureHtml(datacite,'json')||'{}'),doi,title,name):null;
 if(match||signal.aborted||!title.trim())return match;
 const query=new URLSearchParams({search_query:'ti:"'+title.slice(0,240).replace(/["\\]/g,' ')+'"',max_results:'4'});
 const atom=await fetchExternalSource('https://export.arxiv.org/api/query?'+query,{redirect:'manual',signal:AbortSignal.any([signal,AbortSignal.timeout(1800)])},
  {database:db,sourceKey:'arxiv-figure-title',maxRetries:0,maxInlineWaitMs:100,successSpacingMs:3000});
 return matchArxivEntry(await boundedFigureHtml(atom,'xml'),title,name);
}

type OpenWork={doi?:string;locations?:{landing_page_url?:string;pdf_url?:string;is_oa?:boolean;version?:string}[]};
async function openAlexWork(db:FigureDatabase,doi:string,signal:AbortSignal):Promise<OpenWork> {
 const openAlex=await fetchExternalSource('https://api.openalex.org/works/https://doi.org/'+encodeURIComponent(doi)+'?select=doi,locations',
  {redirect:'manual',signal:AbortSignal.any([signal,AbortSignal.timeout(1500)]),headers:{Accept:'application/json'}},{database:db,sourceKey:'openalex',maxRetries:0,maxInlineWaitMs:700});
 return JSON.parse(await boundedFigureHtml(openAlex,'application/json')||'{}')||{};
}
function openAlexPreprint(work:OpenWork,doi:string) {
 if(work.doi?.toLowerCase()!=='https://doi.org/'+doi||!Array.isArray(work.locations))return null;
 const preprints=[...new Set(work.locations.flatMap(item=>[item?.landing_page_url,item?.pdf_url])
  .filter((url):url is string=>typeof url==='string')
  .map(url=>figureArxivId(url.replace(/^http:\/\/arxiv\.org\//,'https://arxiv.org/'),null).replace(/v\d+$/,'')).filter(Boolean))];
 return preprints.length===1?{id:preprints[0],confirmed:false}:null;
}

const extraPreprints=createFigureExtractorRegistry([
 {id:"openreview",tier:"preprint",priority:1,match:c=>!!extractOpenReviewPdf(c.paperUrl),
  extract:async c=>extractOpenReviewPdf(c.paperUrl)??UNAVAILABLE_FIGURE},
 {id:"rxiv",tier:"preprint",priority:2,match:c=>!!extractBioRxivPdf(c.journalDoi,c.paperUrl),
  extract:async c=>extractBioRxivPdf(c.journalDoi,c.paperUrl)??UNAVAILABLE_FIGURE}
]);
async function findFigures(db:FigureDatabase,doi:string|null,knownPreprint:FigurePreprint|null,title:string,authors:string,paperUrl:string,open:boolean):Promise<PaperFigureResult> {
 const signal=AbortSignal.timeout(8500);
 const deadline=Date.now()+11_000;
 if(!knownPreprint && (!doi || doi.startsWith("10.1101/"))){
  const extra=await extraPreprints.resolveTier("preprint",{db,journalDoi:doi,knownPreprint,title,authors,paperUrl,open,signal});
  if(extra.pdf)return {...extra,alternatePdfs:[]};
 }
 if(!doi&&!knownPreprint){
  if(!title.trim()||!authors.trim())return unavailableFigure;
  const query=new URLSearchParams({'query.bibliographic':title.slice(0,300),'query.author':authors.split(',')[0].slice(0,100),rows:'5',select:'DOI,title,type,author'});
  try{
   const response=await fetchExternalSource('https://api.crossref.org/works?'+query,{redirect:'manual',
    signal:AbortSignal.any([signal,AbortSignal.timeout(1800)]),headers:{Accept:'application/json'}},{database:db,sourceKey:'crossref',maxRetries:0,maxInlineWaitMs:300});
   if(temporaryFigureStatus(response.status))return {...unavailableFigure,retryAfterMs:3000};
   doi=figureDoiFromTitle(JSON.parse(await boundedFigureHtml(response,'json')||'{}'),title,authors);
   if(!doi)return unavailableFigure;
   const bundled=editorialPaperFigure(doi);
   if(bundled?.figure)return bundled;
  }catch(error){return lookupFailure(error)}
 }
 const journalDoi=doi&&!doi.startsWith('10.48550/arxiv.')?doi:null;
 const directAps=journalDoi?.startsWith('10.1103/')?await apsPaperFigures(journalDoi,paperUrl,
  url=>fetchExternalSource(url,{redirect:'manual',signal:AbortSignal.any([signal,AbortSignal.timeout(2000)])},
   {database:db,sourceKey:'aps-figure-'+(url.startsWith('https://link.')?'doi':'article'),maxRetries:0,maxInlineWaitMs:500})).catch(lookupFailure):unavailableFigure;
 if(directAps.figure&&!open)return directAps;
 const indexed=journalDoi?openAlexWork(db,journalDoi,signal).catch(()=>({})):Promise.resolve({});
 const registration=journalDoi?crossrefFigureRecord(db,journalDoi,signal).catch(()=>undefined):Promise.resolve(undefined);
 const articleFallback=(async()=>{
  if(journalDoi&&/^10\.1007\/[a-z\d.-]+$/.test(journalDoi)){
   const url='https://link.springer.com/article/'+journalDoi+'/figures/1';
   const [panel,body]=await Promise.all([url,url.replace(/\/figures\/1$/,'')].map(async(address,index)=>{
    const page=await fetchExternalSource(address,{redirect:'manual',signal:AbortSignal.any([signal,AbortSignal.timeout(2200)])},
     {database:db,sourceKey:index?'springer-article':'springer-figure-page',maxRetries:0,maxInlineWaitMs:100});
    return boundedFigureHtml(page);
   })).catch(()=>['','']);
   const image=springerOpeningFigure(journalDoi,panel,authors,body);
   if(image)return {figures:[image],links:image.label==='GA'?[]:[{label:'1',sourceUrl:url,caption:image.caption}]};
  }
  const record=await registration,article=record?.resource?.primary?.URL?.replace(/^http:/,'https:');
  if(!journalDoi||!article||!publisherPdfHost(article))return;
  const response=await fetchExternalSource(article,{redirect:'manual',signal:AbortSignal.any([signal,AbortSignal.timeout(2200)])},
   {database:db,sourceKey:'article-figures-'+new URL(article).hostname,maxRetries:0,maxInlineWaitMs:100});
  const html=await boundedFigureHtml(response);
  const licensed=record?.license?.some(row=>row['content-version']==='vor'&&/^https?:\/\/creativecommons\.org\/licenses\/by\/4\.0\/?$/i.test(row.URL||'')&&
   (!row.start?.['date-time']||Date.parse(row.start['date-time'])<=Date.now()));
  return numberedArticleFigures(html,article,journalDoi,authors,Boolean(licensed));
 })().catch(()=>undefined);
 const openPublisher=(async()=>{
  if(!journalDoi)return unavailableFigure;
  if(!open&&journalDoi.startsWith('10.5194/')){
   const page=copernicusArticle(journalDoi,await registration);
   if(page){
    const response=await fetchExternalSource(page.url,
     {redirect:'manual',signal:AbortSignal.any([signal,AbortSignal.timeout(3000)])},
     {database:db,sourceKey:'copernicus-figures',maxRetries:0,maxInlineWaitMs:350});
    if(temporaryFigureStatus(response.status))return {...unavailableFigure,retryAfterMs:3000};
    const journal=copernicusFigures(await boundedFigureHtml(response),page);
    if(journal)return journal;
   }
  }
  let natureRetry=0;
  if(natureArticleUrl(journalDoi)){
   const nature=await naturePaperFigures(journalDoi,url=>fetchExternalSource(url,
    {redirect:'manual',signal:AbortSignal.any([signal,AbortSignal.timeout(3000)])},
    {database:db,sourceKey:'nature-article-figures',maxRetries:0,maxInlineWaitMs:500})).catch(lookupFailure);
   if(nature.figure)return nature;
   natureRetry=nature.retryAfterMs||0;
  }
  const publisher=await publisherPaperFigure(journalDoi,url=>fetchExternalSource(url,{redirect:'manual',signal:AbortSignal.any([signal,AbortSignal.timeout(3500)])},
    {database:db,sourceKey:url.startsWith('https://pmc-oa-opendata.s3.amazonaws.com/')?'pmc-figure-open-archive':
     url.includes('/idconv/')?'pmc-figure-identifiers':url.includes('fullTextXML')?'europe-pmc-figure-fulltext':'europe-pmc-figure-search',maxRetries:0,maxInlineWaitMs:500})).catch(lookupFailure);
  return natureRetry&&!publisher.figure?{...publisher,retryAfterMs:Math.max(natureRetry,publisher.retryAfterMs||0)}:publisher;
 })();
 let registeredPdf:PaperFigurePdf|undefined;
 let opticaSource:string|undefined;
 let opticaLicense:PaperFigurePdf['license'];
 const openPreprint=(async()=>{
  const verified=verifiedPreprintFigures(journalDoi);
  if(verified)return verified;
  if(knownPreprint){
   const result=await findPreprint(db,knownPreprint.id,title,signal,knownPreprint.confirmed,authors).catch(lookupFailure);
   if(result.figure||!journalDoi)return result;
   const record=await registration;
   registeredPdf=registeredPublicationPdf(journalDoi,record,authors);
   return result;
  }
  if(!journalDoi)return unavailableFigure;
  const record=await registration;
  registeredPdf=registeredPublicationPdf(journalDoi,record,authors);
  opticaSource=opticaPublishedPdf(record);
  if(opticaSource)opticaLicense=record?.license?.some(row=>row['content-version']==='vor'&&/^https?:\/\/creativecommons\.org\/licenses\/by\/4\.0\/?$/i.test(row.URL||''))?'by/4.0':'optica-vor-oa';
  const related=await relatedPreprint(db,journalDoi,title,authors,signal,indexed,record);
  return related?findPreprint(db,related.id,title,signal,related.confirmed,authors):unavailableFigure;
 })().catch(lookupFailure);
 const [published,preprint,article,work]=await Promise.all([openPublisher,openPreprint,articleFallback,indexed]);
 const copies=journalDoi?openCopyPdfs(work,journalDoi,authors):[];
 // Keep independently verified versions available when a file or its layout fails during cropping.
 const pdfs=[directAps.pdf,published.pdf,preprint.pdf,...copies,registeredPdf].filter((item):item is PaperFigurePdf=>Boolean(item));
 const pdfOptions=(first?:PaperFigurePdf)=>({pdf:first,alternatePdfs:first?
  pdfs.filter((item,index)=>item.url!==first.url&&pdfs.findIndex(other=>other.url===item.url)===index):undefined});
 if(published.figure&&(!open||published.figure.url.startsWith('https://cdn.ncbi.nlm.nih.gov/')))return {...published,...pdfOptions(published.pdf||preprint.pdf||registeredPdf)};
 if(preprint.figure)return {...preprint,...pdfOptions(directAps.pdf||published.pdf||preprint.pdf||registeredPdf)};
 if(article?.figures.length&&article.figures[0].label!=='GA')return {...selectPaperFigures(article.figures),linkedFigures:article.links,...pdfOptions(pdfs[0])};
 if(journalDoi){
  const repositorySignal=AbortSignal.timeout(Math.max(1,Math.min(2400,deadline-Date.now())));
  const repository=await repositoryPaperFigures(journalDoi,url=>{
   repositorySignal.throwIfAborted();
   return fetchExternalSource(url,
   {redirect:'manual',signal:repositorySignal,headers:{Accept:'application/json'}},
   {database:db,sourceKey:'figshare-figures',maxRetries:0,maxInlineWaitMs:400,successSpacingMs:100});
  }).catch(lookupFailure);
  if(repository.figure)return {...repository,...pdfOptions(directAps.pdf||published.pdf||preprint.pdf||registeredPdf),linkedFigures:directAps.linkedFigures||published.linkedFigures};
 }
 const pdf=directAps.pdf||published.pdf||preprint.pdf||copies[0];
 if(article?.figures[0]?.label==='GA'&&!pdf&&!registeredPdf)return selectPaperFigures(article.figures);
 const links=directAps.linkedFigures?.length?directAps.linkedFigures:published.linkedFigures?.length?published.linkedFigures:article?.links;
 if(pdf)return {status:'source_only',figure:null,sourceNote:'public_pdf',sourceUrl:pdf.url,linkedFigures:links,...pdfOptions(pdf)};
 const retryAfterMs=Math.max(directAps.retryAfterMs||0,published.retryAfterMs||0,preprint.retryAfterMs||0)||undefined;
 const fallback=preprint.status==='source_only'?preprint:directAps.status==='source_only'?directAps:
  preprint.status==='unavailable'||published.status==='source_only'?published:preprint;
 if((opticaSource||registeredPdf)&&published.status!=='no_figure'){
  let pdf:PaperFigurePdf|undefined;
  const candidate=registeredPdf||(opticaSource&&authors.trim()?{url:opticaSource,version:'published' as const,license:opticaLicense,
   credit:authors+' · '+doi+' · Optica Publishing Group',figures:[]}:undefined);
  if(candidate&&deadline>Date.now()&&await readablePublisherPdf(db,candidate.url,Math.min(1800,deadline-Date.now())))pdf=candidate;
  return {...fallback,status:'source_only',figure:null,sourceUrl:fallback.sourceUrl||candidate?.url||opticaSource,sourceNote:fallback.sourceNote||'public_pdf',pdf,retryAfterMs,linkedFigures:links};
 }
 return {...fallback,...(links?.length?{status:'source_only' as const,linkedFigures:links}:{}),retryAfterMs};
}

async function findPreprint(db:FigureDatabase,id:string,title:string,signal:AbortSignal,confirmed=false,firstAuthor=''):Promise<PaperFigureResult> {
 const fetchPage=(kind:'html'|'abs',sourceId:string)=>fetchExternalSource('https://arxiv.org/'+kind+'/'+sourceId,
  {redirect:'manual',headers:{Accept:'text/html'},signal:AbortSignal.any([signal,AbortSignal.timeout(3000)])},
  {database:db,sourceKey:kind==='html'?'arxiv-figure-html':'arxiv-figure-abstract',maxRetries:0,maxInlineWaitMs:700}).catch(lookupFailure);
 let resolvedId=id,response=await fetchPage('html',id);
 if(response instanceof Response&&response.status>=300&&response.status<400){
  const location=new URL(response.headers.get('location')||'', 'https://arxiv.org/html/'+id);
  const nextId=figureArxivId(location.href,null);
  if(location.protocol!=='https:'||location.hostname!=='arxiv.org'||location.port||location.username||location.password||!location.pathname.startsWith('/html/')||!nextId||nextId.replace(/v\d+$/,'')!==id.replace(/v\d+$/,''))throw Error('Unexpected figure redirect');
  resolvedId=nextId;response=await fetchPage('html',resolvedId);
 }
 const result=response instanceof Response?(temporaryFigureStatus(response.status)?{...unavailableFigure,retryAfterMs:3000}:
  arxivFigureResult(await boundedFigureHtml(response),resolvedId,title,confirmed,firstAuthor)):response;
 if(result.pdf||result.status==='no_figure'||result.figure)return result;
 const abstract=await fetchPage('abs',resolvedId);
 const reference=abstract instanceof Response?arxivPdfReference(await boundedFigureHtml(abstract),resolvedId,title,confirmed,firstAuthor):undefined;
 if(reference){
  const {reusable,pdf}=reference;
  return {...result,status:'source_only',pdf:reusable?pdf:undefined,sourceUrl:result.sourceUrl||pdf.url,
   sourceNote:reusable?'public_pdf':'reuse',retryAfterMs:result.retryAfterMs};
 }
 const abstractDelay=abstract instanceof Response?(temporaryFigureStatus(abstract.status)?3000:0):abstract.retryAfterMs||0;
 return {...result,retryAfterMs:Math.max(result.retryAfterMs||0,abstractDelay)||undefined};
}

function resolutionIdentity(doi:string|null,knownPreprint:FigurePreprint|null,title:string,authors:string,paperUrl:string,open:boolean){
 return JSON.stringify([doi,knownPreprint,title,authors,doi?.startsWith('10.1103/')?paperUrl:(extractOpenReviewPdf(paperUrl)??extractBioRxivPdf(doi,paperUrl))?.pdf?.url??null,open]);
}

async function resolutionKey(key:string){
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('paper-figure-v1:'+key));
 return Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('');
}

type FigurePaper = {doi:string|null;canonicalId?:string;title:string;authors:string;url:string};

export async function paperFigureResolutionKeys(paper:FigurePaper){
 const {doi,knownPreprint}=paperFigureIdentity(paper);
 if(!doi&&!knownPreprint&&(!paper.title.trim()||!paper.authors.trim()))return [];
 return Promise.all([false,true].map(open=>resolutionKey(resolutionIdentity(doi,knownPreprint,paper.title,paper.authors,paper.url,open))));
}

export async function readCachedPaperFigureReferences(db:FigureDatabase,papers:(FigurePaper&{id:string})[]){
 const keys=await Promise.all(papers.map(paper=>paperFigureResolutionKeys(paper)));
 const lookupKeys=[...new Set(keys.flat())];
 const references=new Map<string,PaperFigure>();
 if(!lookupKeys.length)return references;
 const {results}=await db.prepare("SELECT lookup_key,json_extract(result_json,'$.figure') AS figure FROM paper_figure_resolutions WHERE lookup_key IN (SELECT value FROM json_each(?)) AND expires_at>? AND json_valid(result_json) ORDER BY expires_at DESC")
  .bind(JSON.stringify(lookupKeys),Date.now()).all<{lookup_key:string;figure:string|null}>();
 const byKey=new Map<string,PaperFigure>();
 for(const row of results){
  if(!row.figure)continue;
  const figure=JSON.parse(row.figure) as PaperFigure;
  if(typeof figure?.url!=='string'||typeof figure.sourceUrl!=='string'||!/^https:\/\//i.test(figure.sourceUrl))continue;
  if(/^https:\/\//i.test(figure.url)||figure.url.startsWith(INLINE_FIGURE_PREFIX)&&figure.url.length<=MAX_INLINE_FIGURE_URL)
   byKey.set(row.lookup_key,figure);
 }
 for(const [index,paper] of papers.entries()){
  const recent=results.find(row=>keys[index].includes(row.lookup_key)&&byKey.has(row.lookup_key));
  const figure=recent&&byKey.get(recent.lookup_key);
  if(figure)references.set(paper.id,figure);
 }
 return references;
}

export async function readCachedPaperFigureCatalog(db:FigureDatabase,paper:FigurePaper){
 const keys=await paperFigureResolutionKeys(paper);
 const {results}=await db.prepare("SELECT result_json FROM paper_figure_resolutions WHERE lookup_key IN (SELECT value FROM json_each(?)) AND expires_at>? AND json_valid(result_json) ORDER BY expires_at DESC")
  .bind(JSON.stringify(keys),Date.now()).all<{result_json:string}>();
 return results.map(row=>JSON.parse(row.result_json) as PaperFigureResult);
}

async function durableFigureLookup(db:FigureDatabase,key:string,retry:boolean,load:()=>Promise<PaperFigureResult>){
 const lookupKey=await resolutionKey(key);
 let previousPdf:PaperFigureResult|undefined;
 if(!retry){
  try{
   const stored=await db.prepare("SELECT result_json,expires_at FROM paper_figure_resolutions WHERE lookup_key=? AND expires_at>?")
    .bind(lookupKey,Date.now()).first<{result_json:string;expires_at:number}>();
   if(stored){
    const result=JSON.parse(stored.result_json) as PaperFigureResult;
    if(result.figure||result.pdf&&Array.isArray(result.alternatePdfs))return result;
    const remaining=stored.expires_at-Date.now();
    if(result.status==='unavailable'&&!result.pdf&&!result.retryAfterMs&&remaining>0&&remaining<=recentMissMs)return result;
    if(!result.pdf&&result.retryAfterMs&&remaining>0&&remaining<=result.retryAfterMs)
     return {...result,retryAfterMs:remaining};
    if(result.pdf)previousPdf=result;
   }
  }catch{ /* A database read error must not hide original figures. */ }
 }
 const fresh=await load();
 const result=previousPdf&&!fresh.figure&&!fresh.pdf?previousPdf:fresh;
 if(result.pdf&&!result.alternatePdfs)result.alternatePdfs=[];
 const json=JSON.stringify(result);
 const temporary=!result.figure&&!result.pdf;
 const ttl=temporary&&result.retryAfterMs ? result.retryAfterMs :
  temporary&&result.status==='unavailable' ? recentMissMs : 7*24*3600_000;
 if(json.length<=48_000){
  try{
   await db.prepare(`INSERT INTO paper_figure_resolutions (lookup_key,result_json,expires_at) VALUES (?,?,?)
    ON CONFLICT(lookup_key) DO UPDATE SET result_json=excluded.result_json,expires_at=excluded.expires_at
    WHERE ? OR expires_at<=? OR (json_extract(result_json,'$.figure.url') IS NULL AND
      (json_extract(result_json,'$.pdf.url') IS NULL OR json_extract(excluded.result_json,'$.pdf.url') IS NOT NULL))`)
    .bind(lookupKey,json,Date.now()+ttl,result.figure?1:0,Date.now()).run();
  }catch{ /* Figure lookup does not depend on recording the outcome. */ }
 }
 return result;
}

export function lookupFigures(db:FigureDatabase,doi:string|null,knownPreprint:FigurePreprint|null,title:string,authors:string,paperUrl:string,gallery:boolean,retry:boolean,open:boolean) {
 const key=resolutionIdentity(doi,knownPreprint,title,authors,paperUrl,open);
 const entry=figures.get(key);
 const cached=entry&&entry.until>Date.now()?entry:undefined;
 const inFlight=activeLookups();
 const pending=inFlight.get(key);
 if(pending){pending.gallery||=gallery;return pending.result}
 const canRetry=retry&&!cached?.retried;
 // Give the gallery and a deliberate retry one chance each during a short failure cooldown.
  const retryable=cached && (
  cached.result.status==='unavailable' && Boolean(cached.result.retryAfterMs) ||
  cached.result.status==='source_only' && !cached.result.pdf
 );
 if(cached&&!canRetry&&(!retryable||!gallery||cached.gallery))return cached.result;
 const lookup={gallery,result:durableFigureLookup(db,key,retry||Boolean(gallery&&retryable&&!cached?.gallery),()=>findFigures(db,doi,knownPreprint,title,authors,paperUrl,open))};
 lookup.result=lookup.result.then(result=>{
  // A slower thumbnail must not evict a better, already resolved gallery.
  const recent=figures.get(key);
  if(recent&&recent!==entry&&recent.until>Date.now()&&!result.figure&&(recent.result.figure||!result.pdf&&recent.result.pdf))return recent.result;
  if(figures.size>=128)figures.delete(figures.keys().next().value!);
  const ttl=result.retryAfterMs||(result.figure||result.pdf||result.status==='no_figure'?3_600_000:recentMissMs);
  figures.set(key,{result,gallery:lookup.gallery||Boolean(cached?.gallery),retried:retry||Boolean(cached?.retried),until:Date.now()+ttl});
  return result;
 }).finally(()=>inFlight.delete(key));
 inFlight.set(key,lookup);
 return lookup.result;
}


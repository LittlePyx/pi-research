import {paperFigureIdentity,paperFigureResolutionKeys} from './paper-figure-lookup';
import {workspaceFigureKey,directOriginalKey,paperThumbnailKey,pdfCropKey} from './paper-thumbnail';

type AuditPaper = {id:string;canonicalId:string;doi:string|null;title:string;authors:string;url:string};
type StoredFile = {paper_key:string;state:string;has_image:number;source_url:string|null;stored_original:string|null};
type Lookup = {lookup_key:string;status:string;source_url:string|null;source_note:string|null;has_image:number;pdf_url:string|null;retry_after:number|null};

export async function readPaperFigureAuditPage(db:D1Database,spaceId:string,after:string,cutoff:number) {
 const {results:papers}=await db.prepare(`SELECT id,canonical_id AS canonicalId,doi,title,authors,url
   FROM monitored_papers WHERE space_id=? AND id>? AND rowid<=? ORDER BY id LIMIT 100`)
  .bind(spaceId,after,cutoff).all<AuditPaper>();
 if(!papers.length)return [];

 const keys=papers.map(paper=>[paperThumbnailKey(spaceId,paper),pdfCropKey(spaceId,paper),pdfCropKey(spaceId,paper,true),directOriginalKey(spaceId,paper),workspaceFigureKey(spaceId,paper.id),workspaceFigureKey(spaceId,paper.id,true)]);
 const lookups=await Promise.all(papers.map(paper=>paperFigureResolutionKeys(paper)));
 const [fileRows,lookupRows]=await Promise.all([
  db.prepare(`SELECT paper_key,state,COALESCE(length(image),0)>0 AS has_image,
     CASE WHEN json_valid(metadata_json) THEN json_extract(metadata_json,'$.sourceUrl') END AS source_url,
     CASE WHEN json_valid(metadata_json) THEN json_extract(metadata_json,'$.storedOriginal') END AS stored_original
    FROM paper_thumbnails WHERE paper_key IN (SELECT value FROM json_each(?))`)
   .bind(JSON.stringify([...new Set(keys.flat())])).all<StoredFile>(),
  db.prepare(`SELECT lookup_key,json_extract(result_json,'$.status') AS status,
     json_extract(result_json,'$.sourceNote') AS source_note,json_extract(result_json,'$.sourceUrl') AS source_url,
     json_extract(result_json,'$.figure.url') IS NOT NULL AS has_image,json_extract(result_json,'$.pdf.url') AS pdf_url,
     json_extract(result_json,'$.retryAfterMs') AS retry_after
    FROM paper_figure_resolutions WHERE lookup_key IN (SELECT value FROM json_each(?)) AND expires_at>? AND json_valid(result_json)`)
   .bind(JSON.stringify([...new Set(lookups.flat())]),Date.now()).all<Lookup>(),
 ]);
 const files=new Map(fileRows.results.map(row=>[row.paper_key,row]));
 const resolutions=new Map(lookupRows.results.map(row=>[row.lookup_key,row]));
 const usableFile=(key:string)=>{const file=files.get(key);return file?.state==='ready'&&file.has_image?file:undefined};

 return papers.map((paper,index)=>{
  const {editorial,doi}=paperFigureIdentity(paper);
  const [thumbKey,croppedThumbKey,cropKey,originalKey,workspacePreview,workspaceOriginal]=keys[index];
  const crop=usableFile(cropKey),preview=usableFile(thumbKey)||usableFile(croppedThumbKey);
  const observed=lookups[index].map(key=>resolutions.get(key)).filter(row=>row!==undefined);
  const image=observed.find(row=>row.has_image);
  const pdf=observed.find(row=>row.pdf_url);
  const source=observed.find(row=>row.status==='source_only')||
   (editorial?.status==='source_only'?{source_note:editorial.sourceNote,source_url:editorial.sourceUrl}:undefined);
  const entry={paperId:paper.id,title:paper.title,doi,sourceUrl:paper.url};
  if(usableFile(workspacePreview)&&usableFile(workspaceOriginal))return {...entry,outcome:'saved_workspace_figure',sourceUrl:usableFile(workspacePreview)?.source_url||entry.sourceUrl};
  if(editorial?.figure)return {...entry,outcome:editorial.figure.url.startsWith('/brief-demo/')?'bundled_image':'external_image',sourceUrl:editorial.figure.sourceUrl};
  if(crop)return {...entry,outcome:'saved_pdf_crop',sourceUrl:crop.source_url||entry.sourceUrl};
  if(preview&&(preview.stored_original==='preview'||preview.stored_original==='separate'&&usableFile(originalKey)))
   return {...entry,outcome:'saved_image',sourceUrl:preview.source_url||entry.sourceUrl};
  if(preview)return {...entry,outcome:'saved_thumbnail',sourceUrl:preview.source_url||entry.sourceUrl};
  if(image)return {...entry,outcome:'resolved_image',sourceUrl:image.source_url||entry.sourceUrl};
  if(pdf)return {...entry,outcome:'pdf_to_crop',sourceUrl:pdf.pdf_url||entry.sourceUrl};
  const originCheck=doi?{nextCheck:'author_institution',searchTerms:[doi,paper.title],verify:'Match the paper figure by caption and content, check reuse terms, and save the original and preview.'}:{};
  if(source)return {...entry,...originCheck,outcome:source.source_note==='subscription'?'subscription_link':source.source_note==='reuse'?'reuse_link':'source_link',
   sourceUrl:source.source_url||entry.sourceUrl};
  const checked=observed.find(row=>row.status==='no_figure');
  if(editorial?.status==='no_figure'||checked)
   return {...entry,outcome:'no_figures_in_checked_text',sourceUrl:editorial?.sourceUrl||checked?.source_url||entry.sourceUrl};
  if(observed.some(row=>row.retry_after))return {...entry,outcome:'temporary_failure'};
  if(keys[index].some(key=>files.get(key)?.state==='ready'))return {...entry,outcome:'saved_metadata_without_image'};
  if(observed.length||files.get(thumbKey)?.state==='unavailable')return {...entry,...originCheck,outcome:'unresolved'};
  return {...entry,outcome:lookups[index].length?'unchecked':'missing_identifier'};
 });
}

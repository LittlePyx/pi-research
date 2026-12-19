import {librarySearchText} from "./library-search-text.ts";
export function librarySearchOptions(params) {
 const offset=Number(params.get('offset')||0);
 if(!Number.isSafeInteger(offset)||offset<0)throw Error('Invalid offset');
 const pick=(name,allowed,fallback)=>allowed.includes(params.get(name))?params.get(name):fallback;
 return {offset,q:(params.get('q')||'').trim().slice(0,240),filter:pick('filter',['all','inbox','accepted','dismissed'],'all'),stage:pick('stage',['all','evaluated'],'all'),inbox:pick('inbox',['all','unseen','seen','snoozed'],'all'),sort:pick('sort',['priority','newest','published','quality'],'priority'),tag:pick('tag',['all','saved','notes'],'all')};
}

// Filtering, pagination and sorting happen before the caller can mask a
// superseded review. Share one flag for those fields and the final verdict.
// The unpaged export uses the original rowid as its snapshot boundary.
export function libraryPaperSourceSql(checkRestrictions=false) {
 const restricted=checkRestrictions?'id IN (SELECT value FROM json_each(?))':'0';
 return `(SELECT rowid AS rowid, *, ${restricted} AS review_restricted FROM monitored_papers)`;
}
export const libraryQualityStageSql=`CASE
 WHEN p.review_restricted THEN 'reviewed'
 WHEN i.llm_recommended = 1 AND i.analysis_source = 'deepseek' THEN 'recommended'
 WHEN i.ever_recommended = 1 AND i.analysis_source = 'manual_editorial' AND i.verification_status = 'verified' THEN 'recommended'
 WHEN EXISTS (
   SELECT 1 FROM recommendation_audit_events history
   WHERE history.space_id = p.space_id AND history.paper_id = p.id
    AND history.id = (SELECT latest.id FROM recommendation_audit_events latest
      WHERE latest.space_id = p.space_id AND latest.paper_id = p.id
      ORDER BY datetime(latest.reviewed_at) DESC, latest.rowid DESC LIMIT 1)
    AND history.relevance_score >= 72 AND history.quality_score >= 70
    AND (history.decision = 'verification_pending'
     OR (history.verification_status = 'degraded' AND (
       lower(history.screening_reason) LIKE '%timeout%' OR lower(history.screening_reason) LIKE '%aborted%'
       OR lower(history.screening_reason) LIKE '%draft is empty%' OR lower(history.screening_reason) LIKE '%empty draft%'
       OR lower(history.screening_reason) LIKE '%no populated substantive fields%'
       OR lower(history.screening_reason) LIKE '%draft incomplete%'
     )))
 ) THEN 'reviewing'
 WHEN i.analysis_source = 'deepseek_verification_pending' THEN 'reviewing'
 WHEN i.analysis_source = 'deepseek_screened'
   OR (i.analysis_source = 'deepseek_rejected' AND i.verification_status = 'degraded' AND (
     lower(i.screening_reason) LIKE '%timeout%' OR lower(i.screening_reason) LIKE '%aborted%'
     OR lower(i.screening_reason) LIKE '%temporarily unavailable%'
   )) THEN 'queued'
 WHEN i.analysis_source LIKE 'deepseek%' OR EXISTS (
   SELECT 1 FROM recommendation_audit_events review
   WHERE review.space_id = p.space_id AND review.paper_id = p.id AND review.is_paper = 1
 ) THEN 'reviewed'
 ELSE 'discovered'
END AS quality_stage`;

export const libraryUserStateSql=`CASE WHEN feedback='not_relevant' THEN 'dismissed'
 WHEN saved=1 OR feedback='relevant' OR reading_status IN ('queued','reading','read','mastered','cited') THEN 'accepted'
 WHEN julianday(snoozed_until)>julianday('now') THEN 'snoozed'
 WHEN opened_at IS NOT NULL OR show_count>0 THEN 'seen' ELSE 'unseen' END`;
export function librarySearchWhere(options,abstractBlockReason='') {
 const conditions=[],values=[];
 if(options.filter==='inbox') {
  conditions.push("(quality_stage IN ('recommended','reviewing') OR saved=1 OR (feedback IS NOT NULL AND feedback<>'') OR reading_status<>'unread') AND user_state NOT IN ('accepted','dismissed')");
  if(options.inbox!=='all'){conditions.push('user_state=?');values.push(options.inbox);}
 }else if(options.filter!=='all'){conditions.push('user_state=?');values.push(options.filter);}
 if(options.stage==='evaluated'){conditions.push("quality_stage IN ('reviewed','reviewing','recommended')");if(abstractBlockReason){conditions.push("NOT (quality_stage='reviewed' AND instr(screening_reason,?)>0)");values.push(abstractBlockReason);}}
 if(options.tag==='saved')conditions.push('saved=1');
 if(options.tag==='notes')conditions.push("length(trim(reading_note))>0");
 if(options.q){
  const fields=['title','authors','venue','doi','url','journal_doi','journal_url','journal_venue','preprint_url','abstract_text','summary_zh','summary_en','why_read_zh','why_read_en','reading_note'];
  conditions.push(`(${fields.map(field=>`instr(lower(COALESCE(${field},'')),lower(?))>0`).join(' OR ')})`);
  const query=librarySearchText(options.q);
  values.push(...fields.map(()=>query));
 }
 return {sql:conditions.length?conditions.join(' AND '):'1=1',values};
}
export function librarySearchOrder(sort) {
 // CURRENT_TIMESTAMP stores seconds. Keep imports in save order within
 // the same second, without exposing SQLite row IDs to the client.
 const tie='discovered_at DESC,manual_add_order DESC,id ASC';
 if(sort==='published')return `COALESCE(journal_published_online,journal_published_at,published_at,'') DESC,${tie}`;
 if(sort==='newest')return tie;
 if(sort==='quality')return `quality_score DESC,llm_relevance_score DESC,${tie}`;
 return `CASE quality_stage WHEN 'recommended' THEN 0 WHEN 'reviewing' THEN 1 WHEN 'reviewed' THEN 2 WHEN 'discovered' THEN 3 ELSE 4 END,
 llm_relevance_score DESC,CASE WHEN quality_stage='recommended' THEN quality_score ELSE 0 END DESC,COALESCE(first_shown_at,'') ASC,${tie}`;
}

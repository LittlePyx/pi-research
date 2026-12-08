// Space-owned relational records cascade from research_spaces. Asset caches also contain
// private space-specific keys alongside reusable public DOI entries.
export async function purgeDeletedSpace(db:D1Database,id:string,owner:string,name:string){
  const eligible="SELECT s.id FROM research_spaces s JOIN research_space_deletions d ON s.id=d.space_id WHERE s.id=? AND s.owner_user_id=? AND s.name=?";
  const statements:D1PreparedStatement[]=[];
  const tables=await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('paper_thumbnails','learning_stage_dispatches','learning_stage_reviews','research_workbook_attempts')").all<{name:string}>();
  for(const {name:table} of tables.results){
    if(table==='paper_thumbnails'){
      statements.push(db.prepare(`DELETE FROM paper_thumbnails WHERE EXISTS(${eligible}) AND (
        substr(paper_key,1,length(?))=? OR CASE WHEN json_valid(paper_key) THEN
        (json_extract(paper_key,'$[0]') IN ('workspace-figure-original','workspace-figure-preview','pdf-original','pdf-thumbnail') AND json_extract(paper_key,'$[1]')=?)
        OR (json_extract(paper_key,'$[0]')='source-original' AND substr(json_extract(paper_key,'$[1]'),1,length(?))=?) ELSE 0 END)`)
        .bind(id,owner,name,'space:'+id+':','space:'+id+':',id,'space:'+id+':','space:'+id+':'));
    }else{
      statements.push(db.prepare(`DELETE FROM ${table} WHERE space_id IN (${eligible})`).bind(id,owner,name));
    }
  }
  statements.push(db.prepare(`DELETE FROM research_spaces WHERE id IN (${eligible}) RETURNING id`).bind(id,owner,name));
  const results=await db.batch<{id:string}>(statements);
  return results[results.length-1].results.some(row=>row.id===id);
}

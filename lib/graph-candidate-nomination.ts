// The insertion and its receipt use the same curation state in a D1 transaction.
export async function nominateGraphCandidate(db:D1Database,spaceId:string,trackId:string,paperId:string,rationale:{zh:string;en:string}) {
  const eligible = `FROM monitored_papers p JOIN research_tracks t ON t.id=?2 AND t.space_id=p.space_id
    WHERE p.space_id=?1 AND p.id=?3
      AND NOT EXISTS (SELECT 1 FROM research_route_library m WHERE m.space_id=p.space_id AND m.track_id=t.id AND m.paper_id=p.id)
      AND NOT EXISTS (SELECT 1 FROM research_track_papers tp WHERE tp.track_id=t.id AND tp.space_id=p.space_id
        AND (lower(tp.canonical_id)=lower(p.canonical_id) OR (coalesce(p.doi,'')<>'' AND lower(tp.doi)=lower(p.doi))))
      AND NOT EXISTS (SELECT 1 FROM paper_feedback f WHERE f.space_id=p.space_id AND f.paper_id=p.id AND f.feedback='not_relevant')`;
  const [,receipt]=await db.batch([
    db.prepare(`INSERT INTO research_map_evidence_proposals
      (id,space_id,track_id,paper_id,map_role,rationale_zh,rationale_en,status)
      SELECT ?4,p.space_id,t.id,p.id,'frontier',?5,?6,'pending' ${eligible}
      ON CONFLICT(space_id,track_id,paper_id) DO NOTHING`)
      .bind(spaceId,trackId,paperId,crypto.randomUUID(),rationale.zh,rationale.en),
    db.prepare(`SELECT 1 AS pending ${eligible} AND EXISTS (
      SELECT 1 FROM research_map_evidence_proposals r WHERE r.space_id=p.space_id AND r.paper_id=p.id AND r.track_id=t.id AND r.status='pending')`)
      .bind(spaceId,trackId,paperId),
  ]);
  return {saved:receipt.results.length>0,paperId};
}

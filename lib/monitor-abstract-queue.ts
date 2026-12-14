import { ABSTRACT_BLOCK_REASON } from "./abstract-recovery";
import { queuedAbstractGuard, reviewableAbstract, type AbstractCheck, type AbstractSnapshot } from "./discovery/abstract-audit";
import { monitorPaperNotDismissedSql } from "./monitor-route-planning";

type Pending = AbstractSnapshot & { verificationPending?:boolean };

// Missing source text is a recoverable evidence state, not a model's opinion
// of the work. Use the existing marker so old and new library views agree.
export async function deferMissingScreenEvidence(db:D1Database,spaceId:string,candidates:Pending[],checks:AbstractCheck[],pinnedIds:Set<string>) {
  const missing = candidates.filter(p=>!p.verificationPending && !pinnedIds.has(p.canonicalId) && !reviewableAbstract(p.abstractText));
  if (!missing.length) return new Set<string>();
  const byId=new Map(checks.map(check=>[check.id,check]));
  const now=Date.now();
  // Remove an outdated lookup from this scan without rejecting the new
  // evidence revision or delaying its next attempt.
  const outcome=new Set(missing.filter(p=>byId.get(p.canonicalId)?.attempts.some(a=>a.outcome==="superseded")).map(p=>p.canonicalId));
  const pending=missing.filter(p=>!outcome.has(p.canonicalId) && p.storedPaperId && byId.get(p.canonicalId)?.ready===false);
  for(let start=0;start<pending.length;start+=30) {
    const chunk=pending.slice(start,start+30);
    const results=await db.batch(chunk.flatMap(candidate=>{
      const attempts=byId.get(candidate.canonicalId)?.attempts || [];
      const deferred=attempts.some(a=>a.outcome==="deferred");
      const failure=attempts.some(a=>["timeout","cooldown","rate_limited","source_error","quota"].includes(a.outcome));
      // Recheck the snapshot used for the lookup in both writes. The row can
      // already have an old hold, so a failed first write is not enough to guard the second.
      const guard=queuedAbstractGuard(spaceId,candidate);
      const retryAt=now+(deferred ? 20 : failure ? 30 : 360)*60_000;
      return [
        db.prepare(`UPDATE paper_insights SET analysis_source='deepseek_rejected',analysis_model='evidence-preflight',
          llm_recommended=0,screening_reason=?,updated_at=CURRENT_TIMESTAMP
          WHERE space_id=? AND abstract_text=? AND COALESCE(ever_recommended,0)=0
            AND (analysis_source IN ('metadata','deepseek_screened','route-gap')
              OR (analysis_source='deepseek_rejected' AND instr(screening_reason,?)>0))
            AND paper_id=? AND ${guard.sql}
            AND ${monitorPaperNotDismissedSql("paper_insights.space_id","paper_insights.paper_id")}`)
          .bind(ABSTRACT_BLOCK_REASON,spaceId,candidate.abstractText,ABSTRACT_BLOCK_REASON,candidate.storedPaperId??null,...guard.args),
        db.prepare(`INSERT INTO paper_abstract_recovery (paper_id,space_id,status,attempted_json,retry_at)
          SELECT p.id,p.space_id,?,?,? FROM monitored_papers p JOIN paper_insights i ON p.id=i.paper_id AND p.space_id=i.space_id
          WHERE p.space_id=? AND p.canonical_id=? AND i.analysis_model='evidence-preflight' AND i.screening_reason=?
            AND i.abstract_text=? AND COALESCE(i.ever_recommended,0)=0
            AND p.id=? AND ${guard.sql} AND ${monitorPaperNotDismissedSql("p.space_id","p.id")}
          ON CONFLICT(paper_id) DO UPDATE SET status=excluded.status,attempted_json=excluded.attempted_json,
            retry_at=excluded.retry_at,source_url='',updated_at=CURRENT_TIMESTAMP
          WHERE paper_abstract_recovery.space_id=excluded.space_id AND paper_abstract_recovery.lease_until<=?
            AND paper_abstract_recovery.retry_at<=?`)
          .bind(deferred?"deferred":failure?"source_error":"not_found",JSON.stringify(attempts),retryAt,
            spaceId,candidate.canonicalId,ABSTRACT_BLOCK_REASON,candidate.abstractText,candidate.storedPaperId??null,...guard.args,now,now),
      ];
    }));
    chunk.forEach((item,index)=>{if (results[index*2]?.meta?.changes) outcome.add(item.canonicalId);});
  }
  return outcome;
}

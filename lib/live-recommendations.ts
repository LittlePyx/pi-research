import {hasCitedMeasurement,publicationBlocked} from './verified-abstract-claims';
import {monitorPaperNotDismissedSql} from './monitor-route-planning';

export type LivePaper = {
  id:string; title:string; authors:string; venue:string; publishedAt:string|null; doi:string|null; url:string;
  contributionZh:string; contributionEn:string; whyZh:string; whyEn:string;
  focusZh:string; focusEn:string; checkZh:string; checkEn:string; verifiedAt:string;
};
export type LiveReading = {jobId:string|null; running:boolean; lastRunAt:string|null; papers:LivePaper[]};

// A failed run releases its lease. Its last attempt still owns the verified cards
// until the next scan or publication, even for a reader who opens the page later.
const currentRunSql = `SELECT r.last_run_at AS lastRunAt, j.id AS jobId, j.status AS jobStatus
  FROM monitor_runs r LEFT JOIN monitor_scan_jobs j ON j.space_id=r.space_id
    AND j.id=COALESCE(r.active_job_id, CASE WHEN r.status='error' THEN (
      SELECT last.id FROM monitor_scan_jobs last WHERE last.space_id=r.space_id
      ORDER BY datetime(last.started_at) DESC,last.rowid DESC LIMIT 1
    ) END)
    AND j.status!='ready' AND COALESCE(j.failure_kind,'')!='space_deleted'
    AND COALESCE(json_extract(j.work_queue_json,'$.scanMode'),'')!='quality_queue'
    AND (j.resume_of_job_id IS NULL OR EXISTS (SELECT 1 FROM monitor_scan_jobs prior
      WHERE prior.id=j.resume_of_job_id AND prior.space_id=j.space_id AND prior.status='error'))
  WHERE r.space_id=?1`;

export async function readLiveRecommendations(db:D1Database, spaceId:string):Promise<LiveReading> {
  const run = await db.prepare(currentRunSql).bind(spaceId).first<{lastRunAt:string|null;jobId:string|null;jobStatus:string|null}>();
  const jobId = run?.jobId || null;
  let papers:LivePaper[] = [];
  if (jobId) {
    const result = await db.prepare(`WITH RECURSIVE current AS (${currentRunSql}),
      lineage(id) AS (
        SELECT jobId FROM current WHERE jobId=?2
        UNION
        SELECT prior.id FROM lineage l JOIN monitor_scan_jobs child ON child.id=l.id
        JOIN monitor_scan_jobs prior ON prior.id=child.resume_of_job_id AND prior.space_id=?1 AND prior.status='error'
      ), audits AS (
        SELECT a.paper_id,a.space_id,a.reviewed_at,a.is_paper,a.decision,a.recommended,a.verification_status,a.verification_json,
          a.rowid AS auditOrder,ROW_NUMBER() OVER (
          PARTITION BY a.paper_id ORDER BY datetime(a.reviewed_at) DESC,a.rowid DESC
        ) AS latest FROM lineage l JOIN recommendation_audit_events a ON a.scan_job_id=l.id AND a.space_id=?1
      )
      SELECT i.abstract_text AS abstractText,i.verification_json AS report,a.verification_json AS audit,
      p.id,p.title,p.authors,p.venue,p.published_at AS publishedAt,p.doi,p.url,
      i.summary_zh AS summaryZh,i.summary_en AS summaryEn,i.verification_status AS verificationStatus,
      i.verification_coverage_score AS verificationCoverageScore,
      COALESCE(NULLIF(i.contribution_zh,''),i.summary_zh) AS contributionZh,
      COALESCE(NULLIF(i.contribution_en,''),i.summary_en) AS contributionEn,
      i.why_read_zh AS whyZh,i.why_read_en AS whyEn,i.reading_focus_zh AS focusZh,i.reading_focus_en AS focusEn,
      i.limitations_zh AS checkZh,i.limitations_en AS checkEn,a.reviewed_at AS verifiedAt
      FROM audits a JOIN monitored_papers p ON p.id=a.paper_id AND p.space_id=a.space_id
      JOIN paper_insights i ON i.paper_id=p.id AND i.space_id=p.space_id
      WHERE a.latest=1 AND a.is_paper=1 AND a.decision='recommended'
        AND a.recommended=1 AND a.verification_status IN ('verified','revised')
        AND i.llm_recommended=1 AND i.verification_status IN ('verified','revised')
        AND ${monitorPaperNotDismissedSql('p.space_id','p.id')}
        AND NOT EXISTS (SELECT 1 FROM paper_delivery_state d WHERE d.space_id=p.space_id AND d.paper_id=p.id
          AND julianday(d.snoozed_until)>julianday('now'))
      ORDER BY datetime(a.reviewed_at),a.auditOrder LIMIT 6`).bind(spaceId,jobId).all<LivePaper & {abstractText:string;report:string;audit:string;
        summaryZh:string;summaryEn:string;verificationStatus:string;verificationCoverageScore:number}>();
    // Consult both current paper and job-specific notices. Only return public card fields.
    papers = result.results.flatMap(({abstractText,report,audit,summaryZh,summaryEn,verificationStatus,verificationCoverageScore,...card}) => {
      if (publicationBlocked(card.title,abstractText,report) || publicationBlocked("","",audit)) return [];
      const review={...card,summaryZh,summaryEn,verificationStatus,verificationCoverageScore};
      if (hasCitedMeasurement({...review,verificationReport:report},abstractText) &&
          hasCitedMeasurement({...review,verificationReport:audit},abstractText))
        return [{...card,contributionZh:summaryZh,contributionEn:summaryEn}];
      return [card];
    });
  }
  return {jobId, running:Boolean(jobId && run?.jobStatus!=='error'), lastRunAt:run?.lastRunAt || null, papers};
}

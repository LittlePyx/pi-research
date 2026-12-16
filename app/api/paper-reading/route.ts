import {publicationBlocked} from "../../../lib/verified-abstract-claims";
import { readPreprintOrigin, recoveryManuscript } from "../../../lib/abstract-origin";
import {isAbstractPlaceholder} from "../../../lib/abstract-integrity";
import { ensureSchema, getApiUser, getDatabase } from "../../../db/repository";
import { readAbstractRecovery, recoverPaperAbstract, type Recovery } from "../../../lib/abstract-recovery";
import { isCoreReadingExcerpt, selectReadingExcerpt, type ExcerptPaper, type FulltextExcerptClaim } from "../../../lib/paper-reading-excerpt";
import { quantumEditorial } from "../../../lib/quantum-experiment-preview.mjs";
import { CURRENT_PROBLEM_JOIN, REVIEW_SOURCES_SQL } from "../../../lib/current-problem-evidence";
import { readingSelectionCriteria } from "../../../lib/scope-citations";
import { reviewRefreshFromEvidence } from "../../../lib/paper-review-refresh";
import { readingGap } from "../../../lib/reading-gap";

type ProblemGuidance = {
  impactZh:string|null; impactEn:string|null; decisionZh:string|null; decisionEn:string|null;
};

function readOwnedPaper(db: ReturnType<typeof getDatabase>, spaceId: string, paperId: string, userId: string) {
  return db.prepare(`SELECT p.title, p.doi, p.url, p.source, p.canonical_id AS canonicalId,
      ${REVIEW_SOURCES_SQL} AS reviewSources, COALESCE(i.research_problem_id,'')<>'' AS previouslyLinked,
      i.research_problem_impact_zh AS impactZh,i.research_problem_impact_en AS impactEn,
      i.research_decision_zh AS decisionZh,i.research_decision_en AS decisionEn,
      rp.id AS problemId, rt.id AS problemTrackId, rp.question AS problemQuestion, v.preprint_url AS preprintUrl, v.journal_doi AS journalDoi, v.journal_url AS journalUrl,
      COALESCE(i.abstract_text, '') AS abstractText, i.analysis_source AS analysisSource, i.llm_recommended AS llmRecommended,
      COALESCE(i.verification_status, '') AS verificationStatus, COALESCE(i.verification_json, '{}') AS verificationJson,
      COALESCE(i.method_zh, '') AS methodZh, COALESCE(i.method_en, '') AS methodEn,
      COALESCE(i.contribution_zh, '') AS contributionZh, COALESCE(i.contribution_en, '') AS contributionEn
    FROM monitored_papers p JOIN research_spaces s ON s.id = p.space_id
    LEFT JOIN paper_insights i ON i.paper_id = p.id AND i.space_id = p.space_id
    ${CURRENT_PROBLEM_JOIN}
    LEFT JOIN paper_publication_versions v ON v.paper_id = p.id AND v.space_id = p.space_id
    WHERE p.id = ? AND p.space_id = ? AND s.owner_user_id = ? LIMIT 1`)
    .bind(paperId, spaceId, userId).first<ExcerptPaper & ProblemGuidance & { canonicalId:string; reviewSources:string|null; problemId:string|null; problemQuestion:string|null; problemTrackId:string|null; title:string; preprintUrl:string|null; journalDoi:string|null; journalUrl:string|null; analysisSource: string | null; llmRecommended: number | null }>();
}

type ReadingPaper = NonNullable<Awaited<ReturnType<typeof readOwnedPaper>>>;

function savedEditorialExcerpt(paper: ReadingPaper) {
  const { doi, abstractText, analysisSource } = paper;
  if (analysisSource !== "manual_editorial" || publicationBlocked(paper.title,abstractText,paper.verificationJson)) return null;
  const editorial = quantumEditorial(doi);
  if (!editorial || abstractText.trim() !== editorial.excerpt + " […]") return null;
  const { text, ...reference } = editorial.readingExcerpt;
  if (!isCoreReadingExcerpt(text)) return null;
  const readingSummary = { ...reference, zh: text, en: text, kind: "source-excerpt" };
  return Response.json({ paper: { abstractText, analysisSource, readingSummary }, recovery: null }, { headers: { "Cache-Control": "private, no-store" } });
}

async function readingResponse(db: ReturnType<typeof getDatabase>, spaceId: string, paperId: string, paper: ReadingPaper, recovery: Recovery | null, includeReview: boolean) {
  if (publicationBlocked(paper.title,paper.abstractText,paper.verificationJson)) {
    // The saved abstract remains readable. Do not turn a historical review
    // into current guidance, or restart any evidence recovery for this paper.
    return Response.json({paper:{abstractText:paper.abstractText,analysisSource:paper.analysisSource,readingSummary:null,publicationRestricted:true},
      recovery:null,review:{eligible:false,needsRefresh:false,status:"unavailable",retryAt:0}},
      {headers:{"Cache-Control":"private, no-store"}});
  }
  if (isAbstractPlaceholder(paper.abstractText)) paper = {...paper, abstractText: ""};
  const claims = await db.prepare(`SELECT c.kind, c.evidence_quote AS quote, c.claim_zh AS claimZh, c.claim_en AS claimEn,
      c.section_label AS section, c.locator, COALESCE(NULLIF(c.source_url,''), d.source_url) AS url
    FROM paper_evidence_documents d JOIN paper_evidence_claims c
      ON c.document_id=d.id AND c.space_id=d.space_id AND c.paper_id=d.paper_id
    WHERE d.space_id=? AND d.paper_id=? AND d.evidence_level='fulltext' AND d.status IN ('ready','partial')
      AND d.text_hash<>'' AND c.grounded=1 AND c.evidence_quote<>''
    ORDER BY c.position LIMIT 24`).bind(spaceId,paperId).all<FulltextExcerptClaim>();
  const recoveredUrl = recovery?.status === "found" ? recovery.source_url : "";
  const registered=recoveryManuscript(recoveredUrl);
  const abstractPreprintUrl=await readPreprintOrigin(db,spaceId,paperId,paper.abstractText,paper.preprintUrl,registered)
    .catch(()=>undefined);
  if(registered&&!abstractPreprintUrl)recovery=null;
  const readingSummary = selectReadingExcerpt(paper, abstractPreprintUrl || (registered?"":recoveredUrl), claims.results);
  const criteria=await readingSelectionCriteria(registered&&!abstractPreprintUrl?{...paper,source:undefined}:paper,abstractPreprintUrl);
  const gap=readingGap(paper);
  const {impactZh,impactEn,decisionZh,decisionEn}=paper;
  const guidance=criteria.some(c=>c.forQuestion) && (impactZh||impactEn||decisionZh||decisionEn)
    ? {impactZh,impactEn,decisionZh,decisionEn} : undefined;
  // Only the full reader requests this. A failed status lookup should not
  // hide a readable paper. The client can still use the standalone endpoint.
  const review = includeReview && paper.analysisSource === "deepseek"
    ? await reviewRefreshFromEvidence(db, spaceId, paperId, {
        title: paper.title, abstract_text: paper.abstractText,
        analysis_source: paper.analysisSource,
        llm_recommended: paper.llmRecommended,
        verification_json: paper.verificationJson,
      }, recovery?.status === "found" && Boolean(recovery.source_url)).catch(() => undefined)
    : undefined;
  return Response.json({ paper: { abstractText: paper.abstractText, analysisSource: paper.analysisSource, readingSummary,
    ...(guidance?{guidance}:{}), ...(gap?{gap}:{}), ...(abstractPreprintUrl?{abstractPreprintUrl}:{}), ...(criteria.length?{criteria}:{}) }, recovery, review },
    { headers: { "Cache-Control": "private, no-store" } });
}

export async function GET(request: Request) {
  const user = getApiUser(request);
  if (!user) return Response.json({ error: "Authentication required" }, { status: 401 });
  const url = new URL(request.url);
  const spaceId = url.searchParams.get("spaceId") || "";
  const paperId = url.searchParams.get("paperId") || "";
  if (!spaceId || !paperId) return Response.json({ error: "spaceId and paperId required" }, { status: 400 });
  const db = getDatabase(); await ensureSchema(db);
  const paper = await readOwnedPaper(db, spaceId, paperId, user.userId);
  if (!paper) return Response.json({ error: "Paper not found" }, { status: 404 });
  const excerpt = savedEditorialExcerpt(paper);
  if (excerpt) return excerpt;
  const recovery = await readAbstractRecovery(db, spaceId, paperId);
  return readingResponse(db, spaceId, paperId, paper, recovery, url.searchParams.get("review") === "1");
}

export async function POST(request: Request) {
  const user = getApiUser(request);
  if (!user) return Response.json({ error: "Authentication required" }, { status: 401 });
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) return Response.json({ error: "Invalid origin" }, { status: 403 });
  let input: { spaceId?: string; paperId?: string; review?: boolean };
  try { input = await request.json(); } catch { return Response.json({ error: "Invalid request" }, { status: 400 }); }
  if (!input || typeof input !== "object") return Response.json({ error: "Invalid request" }, { status: 400 });
  const { spaceId, paperId } = input;
  if (typeof spaceId !== "string" || typeof paperId !== "string") return Response.json({ error: "Missing identity" }, { status: 400 });
  const db = getDatabase(); await ensureSchema(db);
  const owned = await readOwnedPaper(db, spaceId, paperId, user.userId);
  if (!owned) return Response.json({ error: "Paper not found" }, { status: 404 });
  if (publicationBlocked(owned.title,owned.abstractText,owned.verificationJson)) {
    return readingResponse(db,spaceId,paperId,owned,null,false);
  }
  const excerpt = savedEditorialExcerpt(owned);
  if (excerpt) return excerpt;
  const recovery = await recoverPaperAbstract(db, spaceId, paperId);
  const paper = await readOwnedPaper(db, spaceId, paperId, user.userId);
  if (!paper) return Response.json({ error: "Paper not found" }, { status: 404 });
  return readingResponse(db, spaceId, paperId, paper, recovery, input.review === true);
}

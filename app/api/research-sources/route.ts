import { ensureSchema, getApiUser, getDatabase } from "../../../db/repository";
import { researchSourcePlan, normalizeSourceTitle, SOURCE_ACTIVITY_SQL, SOURCE_RECENT_PAPERS_SQL, SOURCE_SCAN_ACTIVITY_SQL } from "../../../lib/research-source-plan";
import { rankedSourceCandidates, rankResearchSources, type SourcePaper } from "../../../lib/research-source-model";
import { runWithRequestModel } from "../../../lib/request-model-context";
import { reserveDailyRequests } from "../../../lib/semantic-scholar-quota";

const privateResponse = { headers: { "Cache-Control": "private, no-store" } };
async function ownedSourceSpace(request: Request) {
  const user = getApiUser(request);
  if (!user) return { error: Response.json({ error: "Authentication required" }, { status: 401 }) };
  const spaceId = new URL(request.url).searchParams.get("spaceId") || "";
  const db = getDatabase(); await ensureSchema(db);
  const space = await db.prepare("SELECT name, description FROM research_spaces WHERE id=? AND owner_user_id=?")
    .bind(spaceId, user.userId).first<{ name: string; description: string }>();
  if (!space) return { error: Response.json({ error: "Space not found" }, { status: 404 }) };
  return { db, spaceId, space, user };
}

export async function GET(request: Request) {
  const context = await ownedSourceSpace(request);
  if (context.error) return context.error;
  const { db, spaceId, space } = context;
  const [stats, papers, scans] = await Promise.all([
    db.prepare(SOURCE_ACTIVITY_SQL).bind(spaceId).all<{ venue: string; discovered: number; recommended: number; latestAt: string }>(),
    db.prepare(SOURCE_RECENT_PAPERS_SQL).bind(spaceId).all<SourcePaper>(),
    db.prepare(SOURCE_SCAN_ACTIVITY_SQL).bind(spaceId).all<{ venue: string; lastScannedAt: string | null; lastSuccessfulScanAt: string | null }>(),
  ]);
  return Response.json({ plan: researchSourcePlan(space.name, space.description), periodDays: 30,
    activity: stats.results.map(row => ({ ...row, key: normalizeSourceTitle(row.venue), papers: papers.results.filter(p => p.venue === row.venue).slice(0, 2) })),
    scans: scans.results.map(row => ({ ...row, key: normalizeSourceTitle(row.venue) })),
  }, privateResponse);
}

export async function POST(request: Request) {
  return runWithRequestModel(request, async ({ profile, apiKey }) => {
  const context = await ownedSourceSpace(request);
  if (context.error) return context.error;
  const { db, spaceId, space, user } = context;
  if (!apiKey) return Response.json({ code: "model_unconfigured" }, { ...privateResponse, status: 503 });
  const plan = researchSourcePlan(space.name, space.description);
  const [problem, papers] = await Promise.all([
    db.prepare("SELECT question FROM research_problems WHERE space_id=? AND status='active' ORDER BY updated_at DESC, id LIMIT 1")
      .bind(spaceId).first<{ question: string }>(),
    db.prepare(SOURCE_RECENT_PAPERS_SQL).bind(spaceId).all<SourcePaper>(),
  ]);
  const sources = rankedSourceCandidates(plan, papers.results);
  if (!sources.length) return Response.json({ code: "no_verified_sources" }, { ...privateResponse, status: 422 });
  const allowed = await reserveDailyRequests(db, [
    {scope: "research-source-suggestions:global", limit: 200},
    {scope: "research-source-suggestions:" + user.userId, limit: 15},
  ], new Date().toISOString().slice(0, 10));
  if (!allowed) return Response.json({ code: "suggestion_limit" }, { ...privateResponse, status: 429 });
  try {
    const ranked = await rankResearchSources({ apiKey, model: profile.model }, { ...space, question: problem?.question || "" }, sources.map(([, source]) => source), papers.results, request.signal);
    return Response.json({ ranked }, privateResponse);
  } catch {
    return Response.json({ code: "model_unavailable" }, { ...privateResponse, status: 502 });
  }
  });
}

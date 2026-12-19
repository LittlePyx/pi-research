import {libraryExportRows} from '../monitor/route';
import { ensureSchema, getApiUser, getDatabase } from "../../../db/repository";
import { resolveRequestModelToken, runWithRequestModel } from "../../../lib/request-model-context";
import { workspaceChatCompletion } from "../../../lib/workspace-llm";
import { preferenceSignalStatement } from "../../../lib/preference-memory";
import { readPaperFigureAuditPage } from "../../../lib/paper-figure-audit";
import { reconcileResearchMapEvidenceStatements } from "../../../lib/research-map-evidence";

import { readingNoteHash as contentHash, readingNoteGuard, invalidateReadingNoteStatements } from "../../../lib/reading-note-consistency.mjs";
import { formatObsidianLibraryHeader, formatObsidianPaperCard } from "../../../lib/library-markdown-export";

const READING_STATUSES = new Set(["unread", "queued", "reading", "read", "mastered", "cited"]);
const READING_MEMORY_MODEL = "deepseek-flash";
const READING_MEMORY_DAILY_LIMIT = 20;
const READING_MEMORY_GLOBAL_DAILY_LIMIT = 100;

type ReadingMemoryDraft = {
  takeawayZh?: string;
  takeawayEn?: string;
  methodsZh?: string[];
  methodsEn?: string[];
  questionsZh?: string[];
  questionsEn?: string[];
  connectionsZh?: string[];
  connectionsEn?: string[];
  topicsZh?: string[];
  topicsEn?: string[];
  trackId?: string;
};
type ReadingPaper = {
  id: string;
  title: string;
  authors: string;
  venue: string;
  summary_zh: string;
  summary_en: string;
  problem_zh: string;
  problem_en: string;
  method_zh: string;
  method_en: string;
  contribution_zh: string;
  contribution_en: string;
  limitations_zh: string;
  limitations_en: string;
};

async function ownedSpace(request: Request, spaceId: string) {
  const user = getApiUser(request);
  if (!user) return null;
  const database = getDatabase();
  await ensureSchema(database);
  const space = await database.prepare("SELECT id, name FROM research_spaces WHERE id = ? AND owner_user_id = ? LIMIT 1")
    .bind(spaceId, user.userId).first<{ id: string; name: string }>();
  return space ? { database, space, user } : null;
}

function cleanText(value: string) {
  return value.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}

function parseJsonObject(content: string) {
  const cleaned = content.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try { return JSON.parse(cleaned) as ReadingMemoryDraft; } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start < 0 || end <= start) throw new Error("DeepSeek returned malformed reading-memory JSON");
    return JSON.parse(cleaned.slice(start, end + 1)) as ReadingMemoryDraft;
  }
}

function textArray(value: unknown, max = 6) {
  if (!Array.isArray(value)) return [];
  return Array.from(new Set(value.map((item) => cleanText(String(item)).slice(0, 320)).filter(Boolean))).slice(0, max);
}

async function usageCount(database: D1Database, scope: string, date: string) {
  const row = await database.prepare("SELECT request_count FROM ai_usage_daily WHERE scope = ? AND usage_date = ? LIMIT 1")
    .bind(scope, date).first<{ request_count: number }>();
  return row?.request_count || 0;
}

async function recordUsage(database: D1Database, scope: string, date: string, inputTokens: number, outputTokens: number) {
  await database.prepare(
    `INSERT INTO ai_usage_daily (id, scope, usage_date, request_count, input_tokens, output_tokens)
     VALUES (?, ?, ?, 1, ?, ?)
     ON CONFLICT(scope, usage_date) DO UPDATE SET request_count = request_count + 1,
     input_tokens = input_tokens + excluded.input_tokens, output_tokens = output_tokens + excluded.output_tokens,
     updated_at = CURRENT_TIMESTAMP`,
  ).bind(crypto.randomUUID(), scope, date, inputTokens, outputTokens).run();
}

async function analyzeReadingNote(database: D1Database, space: { id: string; name: string }, userId: string, paper: ReadingPaper, note: string, readingStatus: string, apiKey: string) {
  const noteHash = await contentHash(note);
  const existing = await database.prepare(
    `SELECT m.note_hash, m.analysis_status FROM paper_reading_memories m JOIN paper_reading_progress r ON r.space_id=m.space_id AND r.paper_id=m.paper_id WHERE m.space_id=? AND m.paper_id=? AND r.note=? LIMIT 1`,
  ).bind(space.id, paper.id, note).first<{ note_hash: string; analysis_status: string }>();
  if (existing?.note_hash === noteHash && existing.analysis_status === "ready") return { status: "ready", cached: true };

  const attemptId = crypto.randomUUID();
  const guard = readingNoteGuard(space.id, paper.id, note, attemptId, noteHash);
  const started = await database.prepare(
    `INSERT INTO paper_reading_memories (id, space_id, paper_id, note_hash, analysis_status, model)
     SELECT ?, ?, ?, ?, 'pending', ? WHERE EXISTS (SELECT 1 FROM paper_reading_progress WHERE space_id=? AND paper_id=? AND note=?)
     ON CONFLICT(space_id, paper_id) DO UPDATE SET id=excluded.id, note_hash = excluded.note_hash, analysis_status = 'pending',
     model = excluded.model, error = NULL, updated_at = CURRENT_TIMESTAMP`,
  ).bind(attemptId, space.id, paper.id, noteHash, READING_MEMORY_MODEL, space.id, paper.id, note).run();
  if (!started.meta.changes) return { status: "stale", cached: false };

  if (!apiKey) return { status: "pending", cached: false };
  const usageDate = new Date().toISOString().slice(0, 10);
  const workspaceScope = "reading-memory-workspace:" + userId.replace(/^anonymous:/, "");
  const [workspaceUsage, globalUsage] = await Promise.all([
    usageCount(database, workspaceScope, usageDate),
    usageCount(database, "reading-memory:global", usageDate),
  ]);
  if (workspaceUsage >= READING_MEMORY_DAILY_LIMIT || globalUsage >= READING_MEMORY_GLOBAL_DAILY_LIMIT) {
    await database.prepare(`UPDATE paper_reading_memories SET analysis_status = 'error', error = ?, updated_at = CURRENT_TIMESTAMP WHERE space_id = ? AND paper_id = ? AND ${guard.sql}`)
      .bind("Daily reading-memory analysis limit reached", space.id, paper.id, ...guard.values).run();
    return { status: "error", cached: false };
  }

  const tracks = await database.prepare(
    "SELECT id, title_zh, title_en, summary_en FROM research_tracks WHERE space_id = ? ORDER BY interaction_score DESC, depth_score DESC LIMIT 12",
  ).bind(space.id).all<{ id: string; title_zh: string; title_en: string; summary_en: string }>();
  const allowedTrackIds = new Set(tracks.results.map((track) => track.id));
  try {
    const response = await workspaceChatCompletion("deep_review", apiKey, {
      model: READING_MEMORY_MODEL,
      messages: [
        { role: "system", content: "You are Pi Research's research-memory editor. Convert a researcher's own reading note into durable, evidence-disciplined bilingual memory. Return strict JSON only. Never add a claim that is not supported by the note or supplied paper context." },
        { role: "user", content: [
          "Return {takeawayZh,takeawayEn,methodsZh,methodsEn,questionsZh,questionsEn,connectionsZh,connectionsEn,topicsZh,topicsEn,trackId}.",
          "Takeaway must capture what the researcher can reuse, not re-summarize the abstract. Methods are reusable techniques. Questions are unresolved questions explicitly suggested by the note. Connections link the paper to the user's ongoing work. Topics are concise retrieval concepts for future recommendations.",
          "Use 2-6 items per array and align Chinese/English arrays semantically. Use an exact supplied trackId only when directly supported; otherwise use an empty string.",
          `Research space: ${space.name}`,
          `Reading status: ${readingStatus}`,
          `Paper context: ${JSON.stringify(paper)}`,
          `Researcher note: ${note}`,
          `Available research tracks: ${JSON.stringify(tracks.results)}`,
        ].join("\n") },
      ],
      thinking: { type: "enabled" },
      reasoning_effort: "high",
      max_tokens: 1800,
      stream: false,
      user_id: "reading-memory-" + space.id,
    });
    const data = await response.json() as { choices?: Array<{ message?: { content?: string | null } }>; usage?: { prompt_tokens?: number; completion_tokens?: number }; error?: { message?: string } };
    if (!response.ok) throw new Error(data.error?.message || "DeepSeek reading-memory analysis failed");
    const draft = parseJsonObject(data.choices?.[0]?.message?.content || "");
    const memory = {
      takeawayZh: cleanText(draft.takeawayZh || "").slice(0, 900),
      takeawayEn: cleanText(draft.takeawayEn || "").slice(0, 1200),
      methodsZh: textArray(draft.methodsZh), methodsEn: textArray(draft.methodsEn),
      questionsZh: textArray(draft.questionsZh), questionsEn: textArray(draft.questionsEn),
      connectionsZh: textArray(draft.connectionsZh), connectionsEn: textArray(draft.connectionsEn),
      topicsZh: textArray(draft.topicsZh), topicsEn: textArray(draft.topicsEn),
      trackId: allowedTrackIds.has(cleanText(draft.trackId || "")) ? cleanText(draft.trackId || "") : "",
    };
    if (!memory.takeawayZh || !memory.takeawayEn) throw new Error("DeepSeek returned an incomplete reading memory");
    const statements = [database.prepare(
      `UPDATE paper_reading_memories SET analysis_status = 'ready', takeaway_zh = ?, takeaway_en = ?,
       methods_zh = ?, methods_en = ?, questions_zh = ?, questions_en = ?, connections_zh = ?, connections_en = ?,
       topics_zh = ?, topics_en = ?, track_id = ?, model = ?, error = NULL, analyzed_at = CURRENT_TIMESTAMP,
       updated_at = CURRENT_TIMESTAMP WHERE space_id = ? AND paper_id = ? AND ${guard.sql}`,
    ).bind(memory.takeawayZh, memory.takeawayEn, JSON.stringify(memory.methodsZh), JSON.stringify(memory.methodsEn),
      JSON.stringify(memory.questionsZh), JSON.stringify(memory.questionsEn), JSON.stringify(memory.connectionsZh),
      JSON.stringify(memory.connectionsEn), JSON.stringify(memory.topicsZh), JSON.stringify(memory.topicsEn),
      memory.trackId || null, READING_MEMORY_MODEL, space.id, paper.id, ...guard.values)];

    statements.push(database.prepare(`UPDATE research_preference_signals SET active=0, updated_at=CURRENT_TIMESTAMP
      WHERE space_id=? AND source_type='reading_note' AND substr(source_id,1,length(?))=? AND ${guard.sql}`)
      .bind(space.id, paper.id+':', paper.id+':', ...guard.values));
    const signalGroups = [
      { kind: "reading_topic", zh: memory.topicsZh, en: memory.topicsEn, confidence: 82 },
      { kind: "reading_method", zh: memory.methodsZh, en: memory.methodsEn, confidence: 78 },
      { kind: "reading_question", zh: memory.questionsZh, en: memory.questionsEn, confidence: 76 },
    ];
    for (const group of signalGroups) {
      for (let index = 0; index < Math.min(group.zh.length, group.en.length, 5); index += 1) {
        const signal = preferenceSignalStatement(database, {
          spaceId: space.id, layer: "inferred", kind: group.kind, labelZh: group.zh[index], labelEn: group.en[index],
          evidence: `From the researcher's reading note on “${paper.title}”.`, confidence: group.confidence, weight: group.confidence,
          sourceType: "reading_note", sourceId: `${paper.id}:${noteHash}:${group.kind}:${index}`,
          expiresAt: new Date(Date.now() + 730 * 86_400_000).toISOString(),
        }, guard);
        if (signal) statements.push(signal);
      }
    }
    if (memory.trackId) {
      statements.push(database.prepare(
        `UPDATE research_tracks SET interaction_score = MIN(35, interaction_score + 2), depth_score = MIN(100, depth_score + ?), updated_at = CURRENT_TIMESTAMP WHERE id = ? AND space_id = ? AND ${guard.sql}`,
      ).bind(["read", "mastered", "cited"].includes(readingStatus) ? 2 : 1, memory.trackId, space.id, ...guard.values));
    }
    statements.push(database.prepare(`DELETE FROM monitor_query_plans WHERE space_id=? AND plan_date>=date('now') AND ${guard.sql}`)
      .bind(space.id, ...guard.values));
    const committed = await database.batch(statements);
    await Promise.all([
      recordUsage(database, "reading-memory:global", usageDate, data.usage?.prompt_tokens || 0, data.usage?.completion_tokens || 0),
      recordUsage(database, workspaceScope, usageDate, data.usage?.prompt_tokens || 0, data.usage?.completion_tokens || 0),
    ]);
    return committed[0].meta.changes ? { status: "ready", cached: false, memory } : { status: "stale", cached: false };
  } catch (error) {
    const message = error instanceof Error ? error.message.slice(0, 300) : "Reading-memory analysis failed";
    await database.prepare(`UPDATE paper_reading_memories SET analysis_status = 'error', error = ?, updated_at = CURRENT_TIMESTAMP WHERE space_id = ? AND paper_id = ? AND ${guard.sql}`)
      .bind(message, space.id, paper.id, ...guard.values).run();
    return { status: "error", cached: false };
  }
}

function bibValue(value: string) {
  return value.replace(/[{}]/g, "").replace(/\s+/g, " ").trim();
}

function citationKey(authors: string, publishedAt: string | null, title: string, index: number) {
  const family = authors.split(",")[0]?.trim().split(/\s+/).at(-1)?.replace(/[^a-zA-Z0-9]/g, "") || "PiResearch";
  const year = publishedAt?.slice(0, 4).replace(/\D/g, "") || "nd";
  const word = title.split(/\s+/).find((item) => item.length >= 4)?.replace(/[^a-zA-Z0-9]/g, "") || "paper";
  return `${family}${year}${word}${index + 1}`;
}

export async function GET(request: Request) {
 const params=new URL(request.url).searchParams,spaceId=params.get('spaceId')?.trim()||'';
 if(!spaceId)return Response.json({error:'spaceId is required'},{status:400});
 const context=await ownedSpace(request,spaceId);
 if(!context)return Response.json({error:'Research space not found'},{status:404});
 const requested=params.get('format');
 const format=requested==='figure-audit'||requested==='json'||requested==='ris'||requested==='markdown'?requested:'bibtex';
 const scope=format==='json'||params.get('scope')==='all'?'all':'accepted';
 const cutoff=(await context.database.prepare('SELECT MAX(rowid) AS cutoff FROM monitored_papers WHERE space_id=?').bind(spaceId).first<{cutoff:number}>())?.cutoff||0;
 const exportedAt=new Date().toISOString();
 async function* chunks() {
  if(format==='figure-audit'){
   yield JSON.stringify({version:1,exportedAt,space:context!.space}).slice(0,-1)+',"papers":[';
   const counts:Record<string,number>={};
   let after='',total=0;
   for(;;){
    const page=await readPaperFigureAuditPage(context!.database,spaceId,after,cutoff);
    if(!page.length)break;
    for(const paper of page){
     counts[paper.outcome]=(counts[paper.outcome]||0)+1;
     yield (total++?',':'')+JSON.stringify(paper);
    }
    after=page[page.length-1].paperId;
   }
   yield '],"total":'+total+',"outcomes":'+JSON.stringify(counts)+'}';
   return;
  }
  if(format==='json')yield JSON.stringify({version:1,exportedAt,space:context!.space}).slice(0,-1)+',"papers":[';
  if(format==='markdown')yield formatObsidianLibraryHeader(context!.space.name,exportedAt);
  let after='',index=0;
  for(;;) {
   const rows=await libraryExportRows(context!.database,spaceId,after,cutoff,scope);
   if(!rows.length)break;
   for(const p of rows) {
    if(format==='json')yield (index?',':'')+JSON.stringify(p);
    else if(format==='markdown')yield formatObsidianPaperCard(p);
    else if(format==='ris')yield ['TY  - JOUR',`TI  - ${p.title}`,...p.authors.split(',').map(author=>author.trim()).filter(Boolean).map(author=>`AU  - ${author}`),p.venue?`JO  - ${p.venue}`:'',p.publishedAt?`PY  - ${p.publishedAt.slice(0,4)}`:'',p.doi?`DO  - ${p.doi}`:'',p.url?`UR  - ${p.url}`:'','ER  -',''].filter(Boolean).join('\r\n')+'\r\n\r\n';
    else {
     const fields=[`  title = {${bibValue(p.title)}}`,p.authors?`  author = {${p.authors.split(',').map(author=>bibValue(author)).join(' and ')}}`:'',p.venue?`  journal = {${bibValue(p.venue)}}`:'',p.publishedAt?`  year = {${p.publishedAt.slice(0,4)}}`:'',p.doi?`  doi = {${bibValue(p.doi)}}`:'',p.url?`  url = {${bibValue(p.url)}}`:''].filter(Boolean).join(',\n');
     yield `@article{${citationKey(p.authors,p.publishedAt,p.title,index)},\n${fields}\n}\n\n`;
    }
    index++;
   }
   after=rows.at(-1)!.id;
  }
  if(format==='json')yield ']}';
 }
 const iterator=chunks(),encoder=new TextEncoder();
 const body=new ReadableStream<Uint8Array>({async pull(controller){try{const next=await iterator.next();if(next.done)controller.close();else controller.enqueue(encoder.encode(next.value))}catch(error){controller.error(error)}},async cancel(){await iterator.return();}});
 const safeName=context.space.name.replace(/[^a-zA-Z0-9_-]/g,'_')||'PiResearch';
 const filename=format==='figure-audit'?safeName+'-figure-audit.json':safeName+'.'+(format==='json'?'json':format==='ris'?'ris':format==='markdown'?'md':'bib');
 return new Response(body,{headers:{'Content-Type':format==='json'||format==='figure-audit'?'application/json; charset=utf-8':format==='ris'?'application/x-research-info-systems; charset=utf-8':format==='markdown'?'text/markdown; charset=utf-8':'application/x-bibtex; charset=utf-8','Content-Disposition':`attachment; filename="${filename}"`,'Cache-Control':'private, no-store'}});
}

export async function PATCH(request: Request) {
  return runWithRequestModel(request, async () => {
    const payload = await request.json().catch(() => null) as { spaceId?: string; paperId?: string; status?: string; note?: string; analyze?: boolean } | null;
    const spaceId = payload?.spaceId?.trim() || "";
    const paperId = payload?.paperId?.trim() || "";
    const status = payload?.status?.trim() || "";
    const note = (payload?.note || "").trim().slice(0, 3000);
    if (!spaceId || !paperId || !READING_STATUSES.has(status)) return Response.json({ error: "Invalid reading progress payload" }, { status: 400 });
    const context = await ownedSpace(request, spaceId);
    if (!context) return Response.json({ error: "Research space not found" }, { status: 404 });
    const paper = await context.database.prepare(
      `SELECT p.id, p.title, p.authors, p.venue, COALESCE(i.summary_zh, '') AS summary_zh,
       COALESCE(i.summary_en, '') AS summary_en, COALESCE(i.problem_zh, '') AS problem_zh,
       COALESCE(i.problem_en, '') AS problem_en, COALESCE(i.method_zh, '') AS method_zh,
       COALESCE(i.method_en, '') AS method_en, COALESCE(i.contribution_zh, '') AS contribution_zh,
       COALESCE(i.contribution_en, '') AS contribution_en, COALESCE(i.limitations_zh, '') AS limitations_zh,
       COALESCE(i.limitations_en, '') AS limitations_en
       FROM monitored_papers p LEFT JOIN paper_insights i ON i.paper_id = p.id AND i.space_id = p.space_id
       WHERE p.id = ? AND p.space_id = ? LIMIT 1`,
    ).bind(paperId, spaceId).first<ReadingPaper>();
    if (!paper) return Response.json({ error: "Paper not found" }, { status: 404 });
    const now = new Date().toISOString();
    const readingProgressStatement = context.database.prepare(
      `INSERT INTO paper_reading_progress (id, space_id, paper_id, status, note, started_at, completed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(space_id, paper_id) DO UPDATE SET status = excluded.status, note = excluded.note,
       started_at = CASE WHEN excluded.status = 'reading' THEN COALESCE(paper_reading_progress.started_at, excluded.started_at) ELSE paper_reading_progress.started_at END,
       completed_at = CASE WHEN excluded.status IN ('read','mastered','cited') THEN CASE WHEN excluded.status = paper_reading_progress.status THEN COALESCE(paper_reading_progress.completed_at, excluded.completed_at) ELSE excluded.completed_at END ELSE NULL END,
       updated_at = CURRENT_TIMESTAMP`,
    ).bind(crypto.randomUUID(), spaceId, paperId, status, note, status === "reading" ? now : null,
      ["read", "mastered", "cited"].includes(status) ? now : null);
    await context.database.batch([
      readingProgressStatement,
      ...invalidateReadingNoteStatements(context.database, spaceId, paperId, await contentHash(note)),
      ...reconcileResearchMapEvidenceStatements(context.database, spaceId, paperId),
    ]);
    const memoryAnalysis = payload?.analyze
      ? note.length >= 40 ? await analyzeReadingNote(context.database, context.space, context.user.userId, paper, note, status, resolveRequestModelToken(request).apiKey)
        : { status: "needs_more_context", cached: false }
      : null;
    return Response.json({ ok: true, status, note, memoryAnalysis });
  });
}

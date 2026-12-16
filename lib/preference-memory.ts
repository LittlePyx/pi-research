import { readingNoteHash } from "./reading-note-consistency.mjs";
import { feedbackSignalKind } from "./feedback-policy.mjs";
export type PreferenceLayer = "explicit" | "inferred";

export type PreferenceSignalInput = {
  spaceId: string;
  layer: PreferenceLayer;
  kind: string;
  labelZh: string;
  labelEn: string;
  evidence?: string;
  confidence: number;
  weight?: number;
  sourceType: string;
  sourceId: string;
  expiresAt?: string | null;
};

export type PreferenceSignal = {
  id: string;
  layer: PreferenceLayer;
  kind: string;
  labelZh: string;
  labelEn: string;
  evidence: string;
  confidence: number;
  effectiveConfidence: number;
  sourceType: string;
  sourcePaperId?: string | null;
  reasonCode?: string | null;
  observedAt: string;
  expiresAt: string | null;
};

export const FEEDBACK_REASONS = {
  topic_fit: { kind: "topic", zh: "主题正好相关", en: "Strong topic fit", polarity: "positive" },
  method_fit: { kind: "method", zh: "方法值得借鉴", en: "Useful method", polarity: "positive" },
  solves_question: { kind: "question", zh: "回应了我的问题", en: "Addresses my question", polarity: "positive" },
  foundational: { kind: "foundation", zh: "是重要基础工作", en: "Important foundation", polarity: "positive" },
  surprising: { kind: "novelty", zh: "带来新方向或反直觉结果", en: "Surprising new direction", polarity: "positive" },
  topic_drift: { kind: "exclusion", zh: "偏离我的研究范围", en: "Outside my scope", polarity: "negative" },
  too_shallow: { kind: "depth", zh: "内容太浅或增量太小", en: "Too shallow or incremental", polarity: "negative" },
  weak_evidence: { kind: "quality", zh: "证据或方法不够可靠", en: "Weak evidence or method", polarity: "negative" },
  duplicate_known: { kind: "mastery", zh: "内容有价值，但我已经掌握", en: "Valuable, but already mastered", polarity: "negative" },
  wrong_type: { kind: "format", zh: "不是我需要的论文类型", en: "Wrong kind of paper", polarity: "negative" },
  network_dismissed: { kind: "paper", zh: "已在论文网络中忽略", en: "Dismissed from the research network", polarity: "negative" },
} as const;

export type FeedbackReasonCode = keyof typeof FEEDBACK_REASONS;

function bounded(value: number) {
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function preferenceSignalStatement(database: D1Database, signal: PreferenceSignalInput, guard = { sql: "1", values: [] as string[] }) {
  const labelZh = signal.labelZh.trim().slice(0, 240);
  const labelEn = signal.labelEn.trim().slice(0, 320);
  if (!labelZh || !labelEn) return;
  return database.prepare(
    `INSERT INTO research_preference_signals
     (id, space_id, layer, kind, label_zh, label_en, evidence, confidence, weight, source_type, source_id, active, expires_at)
     SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ? WHERE ${guard.sql}
     ON CONFLICT(space_id, source_type, source_id, kind, label_en) DO UPDATE SET
       layer = excluded.layer, label_zh = excluded.label_zh, evidence = excluded.evidence,
       confidence = excluded.confidence, weight = excluded.weight, active = 1,
       observed_at = CURRENT_TIMESTAMP, expires_at = excluded.expires_at, updated_at = CURRENT_TIMESTAMP`,
  ).bind(
    crypto.randomUUID(), signal.spaceId, signal.layer, signal.kind, labelZh, labelEn,
    (signal.evidence || "").trim().slice(0, 700), bounded(signal.confidence), bounded(signal.weight ?? signal.confidence),
    signal.sourceType, signal.sourceId.slice(0, 240), signal.expiresAt || null, ...guard.values,
  );
}

export async function upsertPreferenceSignal(database: D1Database, signal: PreferenceSignalInput) {
  await preferenceSignalStatement(database, signal)?.run();
}

export async function readPreferenceSignals(database: D1Database, spaceId: string, limit = 40) {
  type Row = {
    id: string; layer: PreferenceLayer; kind: string; label_zh: string; label_en: string; evidence: string;
    confidence: number; weight: number; source_type: string; source_id: string; observed_at: string; expires_at: string | null;
    current_note: string | null; current_hash: string | null; memory_status: string | null;
  };
  const rows: Row[] = [];
  const hashes = new Map<string, Promise<string>>();
  for (let offset = 0; rows.length < limit; offset += 100) {
    const result = await database.prepare(
      `SELECT s.id, s.layer, s.kind, s.label_zh, s.label_en, s.evidence, s.confidence, s.weight, s.source_type,
       s.source_id, s.observed_at, s.expires_at, r.note AS current_note, m.note_hash AS current_hash,
       m.analysis_status AS memory_status FROM research_preference_signals s
       LEFT JOIN paper_reading_progress r ON s.source_type='reading_note' AND r.space_id=s.space_id
         AND r.paper_id=substr(s.source_id,1,instr(s.source_id,':')-1)
       LEFT JOIN paper_reading_memories m ON m.space_id=r.space_id AND m.paper_id=r.paper_id
       WHERE s.space_id=? AND s.active=1 AND (s.expires_at IS NULL OR s.expires_at>CURRENT_TIMESTAMP)
       ORDER BY CASE s.layer WHEN 'explicit' THEN 0 ELSE 1 END, s.confidence DESC, s.observed_at DESC, s.id
       LIMIT 100 OFFSET ?`,
    ).bind(spaceId, offset).all<Row>();
    for (const row of result.results) {
      if (row.source_type === "reading_note") {
        if (!row.current_note || row.memory_status !== "ready" || row.source_id.split(":")[1] !== row.current_hash) continue;
        if (!hashes.has(row.current_note)) hashes.set(row.current_note, readingNoteHash(row.current_note));
        if (await hashes.get(row.current_note) !== row.current_hash) continue;
      }
      rows.push(row);
      if (rows.length >= limit) break;
    }
    if (result.results.length < 100) break;
  }
  const now = Date.now();
  return rows.map((row) => {
    const ageDays = Math.max(0, (now - Date.parse(row.observed_at)) / 86_400_000);
    const decay = row.layer === "explicit" ? Math.max(0.82, 1 - ageDays / 1825) : Math.max(0.45, 1 - ageDays / 540);
    const reasonCode = row.source_type === "paper_feedback" ? row.source_id?.split(":").at(-1) : null;
    const kind = reasonCode ? feedbackSignalKind(reasonCode, row.kind) : row.kind;
    const labels: Record<string, [string, string]> = {quality:["证据要求","Evidence quality"], depth:["阅读深度","Reading depth"], format:["文献类型","Document type"], paper:["单篇判断","Paper decision"]};
    return {
      id: row.id,
      layer: row.layer,
      kind,
      reasonCode: reasonCode || null,
      labelZh: reasonCode && labels[kind] ? row.label_zh.replace(/^排除：/, labels[kind][0] + "：") : row.label_zh,
      labelEn: reasonCode && labels[kind] ? row.label_en.replace(/^Exclude:/, labels[kind][1] + ":") : row.label_en,
      evidence: row.evidence,
      confidence: row.confidence,
      effectiveConfidence: bounded(row.confidence * decay * Math.max(0.3, row.weight / 100)),
      sourceType: row.source_type,
      sourcePaperId: row.source_type === "paper_feedback" ? row.source_id?.split(":").slice(0, -1).join(":") || null
        : row.source_type === "reading_note" ? row.source_id?.split(":")[0] || null : null,
      observedAt: row.observed_at,
      expiresAt: row.expires_at,
    } satisfies PreferenceSignal;
  });
}

export function recordPaperFeedbackSignalStatement(
  database: D1Database,
  spaceId: string,
  paperId: string,
  paperTitle: string,
  reasonCode: FeedbackReasonCode,
  note = "",
) {
  const reason = FEEDBACK_REASONS[reasonCode];
  const positive = reason.polarity === "positive";
  const mastered = reasonCode === "duplicate_known";
  const prefixZh = positive ? "偏好" : mastered ? "已掌握" : reason.kind === "quality" ? "证据要求" : reason.kind === "depth" ? "阅读深度" : reason.kind === "format" ? "文献类型" : reason.kind === "paper" ? "单篇判断" : "排除";
  const prefixEn = positive ? "Prefer" : mastered ? "Mastered" : reason.kind === "quality" ? "Evidence quality" : reason.kind === "depth" ? "Reading depth" : reason.kind === "format" ? "Document type" : reason.kind === "paper" ? "Paper decision" : "Exclude";
  return preferenceSignalStatement(database, {
    spaceId,
    layer: "explicit",
    kind: reason.kind,
    labelZh: `${prefixZh}：${paperTitle}`,
    labelEn: `${prefixEn}: ${paperTitle}`,
    evidence: `${reason.zh} / ${reason.en}${note.trim() ? ` · ${note.trim()}` : ""}`,
    confidence: 96,
    weight: positive ? 92 : mastered ? 76 : 100,
    sourceType: "paper_feedback",
    sourceId: `${paperId}:${reasonCode}`,
    expiresAt: new Date(Date.now() + 730 * 86_400_000).toISOString(),
  });
}

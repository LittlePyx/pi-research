import { getDatabase } from "./repository";
import {spaceDeletionAvailable} from '../lib/space-deletion';

export type ShareKind = "daily" | "paper";
export type ShareLocale = "zh" | "en";

export type SharePaper = {
  id: string;
  canonicalId?: string;
  doi: string | null;
  title: string;
  authors: string;
  venue: string;
  url: string;
  publishedAt: string | null;
  horizon: "days" | "months" | "years";
  citationCount: number;
  relevanceScore: number;
  summaryZh: string;
  summaryEn: string;
  whyReadZh: string;
  whyReadEn: string;
  qualityScore: number;
  priorityVenue: boolean;
  focusZh?: string;
  focusEn?: string;
  limitZh?: string;
  limitEn?: string;
};

export type ShareSnapshotPayload = {
  version: 1;
  kind: ShareKind;
  locale: ShareLocale;
  spaceName: string;
  createdAt: string;
  expiresAt?: string;
  editionPublishedAt?: string;
  papers: SharePaper[];
};

export type ShareSnapshot = {
  token: string;
  spaceId: string;
  kind: ShareKind;
  locale: ShareLocale;
  title: string;
  payload: ShareSnapshotPayload;
  createdAt: string;
};

type ShareRow = {
  token: string;
  space_id: string;
  kind: string;
  locale: string;
  title: string;
  payload: string;
  created_at: string;
};

function isSnapshotPayload(value: unknown): value is ShareSnapshotPayload {
  if (!value || typeof value !== "object") return false;
  const payload = value as Partial<ShareSnapshotPayload>;
  return payload.version === 1
    && (payload.kind === "daily" || payload.kind === "paper")
    && (payload.locale === "zh" || payload.locale === "en")
    && typeof payload.spaceName === "string"
    && typeof payload.createdAt === "string"
    && Array.isArray(payload.papers)
    && payload.papers.length > 0;
}

export async function getShareSnapshot(token: string, database?: D1Database): Promise<ShareSnapshot | null> {
  if (!/^[a-zA-Z0-9_-]{24,64}$/.test(token)) return null;
  database ??= getDatabase();
  const deletionAvailable=await spaceDeletionAvailable(database);
  const row = await database
    .prepare(`SELECT token, space_id, kind, locale, title, payload, created_at FROM share_snapshots WHERE token = ?${deletionAvailable?' AND NOT EXISTS(SELECT 1 FROM research_space_deletions d WHERE d.space_id=share_snapshots.space_id)':''}`)
    .bind(token)
    .first<ShareRow>().catch((error: unknown) => {
      // A fresh database cannot contain public links before the first snapshot is saved.
      if (error instanceof Error && /no such table: (?:main\.)?share_snapshots\b/i.test(error.message)) return null;
      throw error;
    });
  if (!row || (row.kind !== "daily" && row.kind !== "paper") || (row.locale !== "zh" && row.locale !== "en")) return null;

  try {
    const payload: unknown = JSON.parse(row.payload);
    if (!isSnapshotPayload(payload) || (payload.expiresAt && !(Date.parse(payload.expiresAt)>Date.now()))) return null;
    return {
      token: row.token,
      spaceId: row.space_id,
      kind: row.kind,
      locale: row.locale,
      title: row.title,
      payload,
      createdAt: row.created_at,
    };
  } catch {
    return null;
  }
}

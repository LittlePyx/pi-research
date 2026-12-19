import { schemaInitializer } from "../lib/schema-initialization.ts";

// Existing workspaces can already have completed the original application bootstrap.
export const ensureFigureStorage = schemaInitializer(async database => {
  await database.batch([
    database.prepare("CREATE TABLE IF NOT EXISTS paper_thumbnails (paper_key TEXT PRIMARY KEY, state TEXT NOT NULL DEFAULT 'pending', metadata_json TEXT, image BLOB, next_attempt_at TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)"),
    database.prepare("CREATE TABLE IF NOT EXISTS paper_figure_resolutions (lookup_key TEXT PRIMARY KEY, result_json TEXT NOT NULL, expires_at INTEGER NOT NULL)"),
    database.prepare("CREATE INDEX IF NOT EXISTS idx_paper_figure_resolutions_expiry ON paper_figure_resolutions(expires_at)"),
  ]);
}, "paper-figure-storage-v1");

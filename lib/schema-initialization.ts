import { initializeOnce } from "./request-local.ts";

// Bump when the bootstrap schema or its compatibility repairs change.
export const SCHEMA_BOOTSTRAP_REVISION = "0063-registry-doi-evidence-v1";

export function schemaInitializer(initialize: (database: D1Database) => Promise<void>, revision = SCHEMA_BOOTSTRAP_REVISION) {
  const ensure = initializeOnce(async (database: D1Database) => {
    const table = await database.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'pi_schema_bootstrap'").first();
    if (table) {
      const done = await database.prepare("SELECT revision FROM pi_schema_bootstrap WHERE revision = ?")
        .bind(revision).first();
      if (done) return;
    }
    await initialize(database);
    // Mark success only after every compatibility repair has completed.
    await database.prepare("CREATE TABLE IF NOT EXISTS pi_schema_bootstrap (revision TEXT PRIMARY KEY NOT NULL, completed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)").run();
    await database.prepare("INSERT OR IGNORE INTO pi_schema_bootstrap (revision) VALUES (?)").bind(revision).run();
  });
  return Object.assign(ensure, {revision});
}

// Read all completion markers in one snapshot. Partial or new installations
// still run the original checks and repairs, in dependency order. Only a
// complete success can be reused by the next request on the same binding.
export function schemaSequence(...steps: ReturnType<typeof schemaInitializer>[]) {
  const markers = steps.map(step => step.revision);
  const query = "SELECT count(DISTINCT revision) AS completed FROM pi_schema_bootstrap WHERE revision IN (" +
    markers.map(() => "?").join(",") + ")";
  return initializeOnce(async (database: D1Database) => {
    try {
      const row = await database.prepare(query).bind(...markers).first<{completed: number}>();
      if (row?.completed === markers.length) return;
    } catch (error) {
      if (!(error instanceof Error && /\bno such table: (?:main\.)?pi_schema_bootstrap\b/i.test(error.message))) throw error;
    }
    for (const ensure of steps) await ensure(database);
  });
}

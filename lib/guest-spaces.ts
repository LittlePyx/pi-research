import {requestLocal} from "./request-local.ts";

export type SpaceRow = {
  id: string;
  name: string;
  member_name: string;
  description: string;
  accent: string;
  preferred_locale: string;
  created_at: string;
  deleted_at?: string | null;
};

// Only the plain guest GET can supply this result. Pass it to the existing
// route within this Worker invocation, never through a header or a cache.
type Listing = {db: D1Database; owner: string; rows: SpaceRow[]};
const pending = requestLocal((): {listing?: Listing} => ({}));

export function takeGuestSpaces(db: D1Database, owner: string) {
  const state = pending();
  const {listing} = state;
  delete state.listing;
  if (listing?.db === db && listing.owner === owner) return listing.rows;
}

// Always return an access decision even when there are no spaces. A bound
// guest has no owner key to join on. Missing legacy tables must go through
// the original binding and schema checks, never an optimistic empty list.
export async function checkGuestSpaces(db: D1Database, id: string): Promise<boolean | undefined> {
  const owner = "anonymous:" + id;
  let result;
  try {
    result = await db.prepare(`
      SELECT gate.locked,s.id,s.name,s.member_name,s.description,s.accent,s.preferred_locale,s.created_at,d.deleted_at
      FROM (SELECT EXISTS(SELECT 1 FROM workspace_accounts WHERE owner_user_id=?) AS locked) gate
      LEFT JOIN research_spaces s ON s.owner_user_id=CASE WHEN gate.locked=0 THEN ? END
      LEFT JOIN research_space_deletions d ON d.space_id=s.id
      ORDER BY s.created_at ASC
    `).bind(owner,owner).all<SpaceRow & {locked: number}>();
  } catch (error) {
    if (error instanceof Error &&
        /\bno such table: (?:main\.)?(?:workspace_accounts|research_space_deletions|research_spaces)\b/i.test(error.message)) return;
    throw error;
  }
  const rows = result.results;
  if (!result.success || !Array.isArray(rows) || !rows.length) throw Error("Guest directory unavailable");
  const first = rows[0];
  if (first.locked === 1) return true;
  const empty = rows.length === 1 && first.id === null;
  if (rows.some(row => row.locked !== 0 || (!empty && !row.id))) throw Error("Invalid guest directory");
  pending().listing = {db,owner,rows: empty ? [] : rows};
  return false;
}

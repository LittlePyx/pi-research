// Crossref's journal and works searches share a polite list pool. The
// existing provider table holds only start times and short-lived leases,
// never a query, a paper identifier or a user's workspace.
const slots = "'crossref_list_1','crossref_list_2','crossref_list_3'";
type Slot = {next_allowed_at:string; last_status:number};
const iso = (time:number) => new Date(time).toISOString();

export function crossrefCooldown(status:number) {
  return new Error(status===429 ? "Crossref returned 429 (rate limiting)" : "Crossref returned 503 (service temporarily unavailable)");
}

export async function reserveCrossrefSearch(db:D1Database, deadline:number, spacing:number) {
  const token=crypto.randomUUID();
  while (Date.now()<deadline) {
    const now=Date.now();
    // One atomic write checks both the shared cooldown and in-flight
    // count. A worker that stops unexpectedly cannot strand a slot.
    // Start the interval at the database write. A cold write can take
    // long enough to consume the gap if timed only on the caller.
    const result=await db.prepare(`
      INSERT INTO external_source_throttles
        (source_key,next_allowed_at,lease_token,lease_expires_at,last_status)
      SELECT pool.id,strftime('%Y-%m-%dT%H:%M:%fZ','now',?),?,?,0
      FROM (SELECT 'crossref_list_1' AS id UNION ALL SELECT 'crossref_list_2' UNION ALL SELECT 'crossref_list_3') AS pool
      LEFT JOIN external_source_throttles AS current ON current.source_key=pool.id
      WHERE (current.lease_expires_at IS NULL OR current.lease_expires_at<=?)
        AND NOT EXISTS (
          SELECT 1 FROM external_source_throttles WHERE source_key IN (${slots}) AND next_allowed_at>?
        )
      ORDER BY pool.id LIMIT 1
      ON CONFLICT(source_key) DO UPDATE SET
        next_allowed_at=excluded.next_allowed_at,lease_token=excluded.lease_token,
        lease_expires_at=excluded.lease_expires_at,last_status=0,updated_at=CURRENT_TIMESTAMP
    `).bind("+"+spacing/1000+" seconds",token,iso(Math.min(deadline,now+20_000)+2000),iso(now),iso(now)).run();
    if (result.meta.changes===1) {
      return async (status:number,retryAt:number)=>{
        // Release only our own lease. A different request can impose a
        // longer Retry-After while this response is still in flight.
        await db.prepare(`
          UPDATE external_source_throttles
          SET lease_token=NULL,lease_expires_at=NULL,last_status=?,
              next_allowed_at=MAX(next_allowed_at,?),updated_at=CURRENT_TIMESTAMP
          WHERE source_key IN (${slots}) AND lease_token=?
        `).bind(status,iso(retryAt),token).run();
      };
    }
    const {results}=await db.prepare(`
      SELECT next_allowed_at,last_status FROM external_source_throttles
      WHERE source_key IN (${slots})
    `).all<Slot>();
    const next=Math.max(0,...results.map(s=>Date.parse(s.next_allowed_at)));
    if (next>=deadline) {
      const cooldown=results.find(s=>(s.last_status===429 || s.last_status===503) && Date.parse(s.next_allowed_at)===next);
      if (cooldown) throw crossrefCooldown(cooldown.last_status);
      break;
    }
    // Poll busy slots only when the shared start time has elapsed.
    const delay=Math.min(deadline-Date.now(),Math.max(350,next-Date.now()));
    if (delay>0) await new Promise(resolve=>setTimeout(resolve,delay));
  }
  throw new Error("Crossref search timed out waiting for a request slot");
}

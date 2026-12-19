// Pair each prepared read with its return shape. A missing or failed result
// must never be presented as an empty queue, an unused budget or a missing paper.
type BatchRead<T> = {
  statement: D1PreparedStatement;
  decode: (data: D1Result<unknown>) => T;
};

export function batchFirst<T>(statement: D1PreparedStatement): BatchRead<T | null> {
  return {statement, decode: data => (data.results[0] as T | undefined) ?? null};
}

export function batchAll<T>(statement: D1PreparedStatement): BatchRead<D1Result<T>> {
  return {statement, decode: data => data as D1Result<T>};
}

export type BatchResult<Reads extends readonly BatchRead<unknown>[]> = {
  [K in keyof Reads]: ReturnType<Reads[K]["decode"]>;
};

export async function readBatch<const Reads extends readonly BatchRead<unknown>[]>(
  database: D1Database, reads: Reads,
): Promise<BatchResult<Reads>> {
  const results = await database.batch<unknown>(reads.map(read => read.statement));
  if (results.length !== reads.length ||
      results.some(r => r?.success !== true || !Array.isArray(r.results))) {
    throw new Error("Incomplete database read");
  }
  return reads.map((read, i) => read.decode(results[i])) as BatchResult<Reads>;
}

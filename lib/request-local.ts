// A Worker can reuse a module after cancelling the request that created a
// promise. Keep live I/O in the originating invocation, never in an isolate cache.
export type RequestScope = Map<symbol, unknown>;

// Standalone imports (offline jobs and tests) have a single execution context.
const standalone: RequestScope = new Map();
let currentScope: () => RequestScope | undefined = () => standalone;

export function bindRequestScope(read: typeof currentScope) {
  currentScope = read;
}

export function requestLocal<T>(create: () => T): () => T {
  const key = Symbol();
  return () => {
    const scope = currentScope();
    if (!scope) return create();
    if (!scope.has(key)) scope.set(key, create());
    return scope.get(key) as T;
  };
}

// Successful bootstrap is reusable. A pending bootstrap belongs to the request
// doing the work. DDL and the durable revision check remain idempotent.
export function initializeOnce<K extends object>(initialize: (key: K) => Promise<void>) {
  const ready = new WeakSet<K>();
  const inFlight = requestLocal(() => new WeakMap<K, Promise<void>>());
  return (key: K): Promise<void> => {
    if (ready.has(key)) return Promise.resolve();
    const pending = inFlight();
    const existing = pending.get(key);
    if (existing) return existing;
    const work = initialize(key).then(() => { ready.add(key); }).finally(() => pending.delete(key));
    pending.set(key, work);
    return work;
  };
}

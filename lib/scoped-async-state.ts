export type ScopedFailureKind = "network" | "timeout" | "invalid" | "access" | "missing";

export type ScopedAsyncState<T> = {
  scopeKey: string;
  generation: number;
  status: "idle" | "loading" | "ready" | "error";
  data: T | null;
  dataScopeKey: string | null;
  errorKind: ScopedFailureKind | null;
};

export type ScopedAsyncEvent<T> =
  | { type: "switch_scope"; scopeKey: string }
  | { type: "start"; scopeKey: string; generation: number }
  | { type: "resolve"; scopeKey: string; generation: number; data: T }
  | { type: "reject"; scopeKey: string; generation: number; kind: ScopedFailureKind }
  | { type: "mutate"; scopeKey: string; updater: (current: T) => T };

export function initialScopedAsyncState<T>(scopeKey: string): ScopedAsyncState<T> {
  return {
    scopeKey,
    generation: 0,
    status: "idle",
    data: null,
    dataScopeKey: null,
    errorKind: null,
  };
}

/**
 * Pure generation-guarded reducer inspired by real-time agent event buses.
 * Guarantees late responses from previous scopes (including A -> B -> A switches)
 * can never overwrite newer state, while preserving same-scope cache on transient errors.
 */
export function scopedAsyncReducer<T>(
  state: ScopedAsyncState<T>,
  event: ScopedAsyncEvent<T>,
): ScopedAsyncState<T> {
  if (event.type === "switch_scope") {
    if (event.scopeKey === state.scopeKey) return state;
    return {
      scopeKey: event.scopeKey,
      generation: state.generation + 1,
      status: "idle",
      data: null,
      dataScopeKey: null,
      errorKind: null,
    };
  }

  if (event.type === "mutate") {
    if (event.scopeKey !== state.scopeKey || state.dataScopeKey !== state.scopeKey || state.data === null) {
      return state;
    }
    return {
      ...state,
      generation: state.generation + 1,
      data: event.updater(state.data),
    };
  }

  if (event.type === "start") {
    if (event.scopeKey !== state.scopeKey || event.generation < state.generation) return state;
    return {
      ...state,
      generation: event.generation,
      status: "loading",
      errorKind: null,
    };
  }

  // Drop stale or cross-scope async completions unconditionally.
  if (event.scopeKey !== state.scopeKey || event.generation !== state.generation) {
    return state;
  }

  if (event.type === "resolve") {
    return {
      ...state,
      status: "ready",
      data: event.data,
      dataScopeKey: event.scopeKey,
      errorKind: null,
    };
  }

  // On access/missing errors, clear protected content; on transient errors, preserve same-scope data.
  const clearProtected = event.kind === "access" || event.kind === "missing";
  return {
    ...state,
    status: "error",
    data: clearProtected ? null : state.data,
    dataScopeKey: clearProtected ? null : state.dataScopeKey,
    errorKind: event.kind,
  };
}

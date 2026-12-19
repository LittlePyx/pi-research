export type StageRunOutcome<Checkpoint extends string> = {
  nextCheckpoint: Checkpoint;
  done?: boolean;
  metadata?: Record<string, string | number | boolean>;
};

export type MonitorStageHandler<Ctx, Checkpoint extends string> = {
  id: string;
  matches: (checkpoint: Checkpoint) => boolean;
  execute: (ctx: Ctx, checkpoint: Checkpoint) => Promise<StageRunOutcome<Checkpoint>>;
};

export type StageTraceEntry<Checkpoint extends string> = {
  stage: string;
  fromCheckpoint: Checkpoint;
  toCheckpoint: Checkpoint;
  status: "advanced" | "completed" | "lease_lost" | "error";
  durationMs: number;
  errorCode?: string;
  metadata?: Record<string, string | number | boolean>;
};

export type StageRunnerOptions<Ctx> = {
  maxSteps?: number;
  isLeaseActive?: (ctx: Ctx) => boolean | Promise<boolean>;
  now?: () => number;
  classifyError?: (error: unknown) => string;
};

export type StageRunnerResult<Checkpoint extends string> = {
  checkpoint: Checkpoint;
  stepsExecuted: number;
  completed: boolean;
  leaseLost: boolean;
  errorCode?: string;
  trace: StageTraceEntry<Checkpoint>[];
};

function defaultErrorCode(error: unknown) {
  const errObj = typeof error === "object" && error !== null ? error as { code?: unknown; name?: unknown } : null;
  if (typeof errObj?.code === "string" && /^[a-z0-9_:-]{2,64}$/i.test(errObj.code)) return errObj.code;
  if (errObj?.name === "AbortError" || errObj?.name === "TimeoutError") return "stage_timeout";
  return "stage_execution_failed";
}

/**
 * Bounded, lease-guarded pipeline runner that executes registered Monitor stages
 * one checkpoint transition at a time without leaking raw error payloads.
 */
export function createStageRunner<Ctx, Checkpoint extends string>(
  handlers: readonly MonitorStageHandler<Ctx, Checkpoint>[],
) {
  const registry = [...handlers];

  return {
    stages: () => registry.map((h) => h.id),
    async run(
      ctx: Ctx,
      initialCheckpoint: Checkpoint,
      options: StageRunnerOptions<Ctx> = {},
    ): Promise<StageRunnerResult<Checkpoint>> {
      const maxSteps = Math.max(1, options.maxSteps ?? 1);
      const now = options.now ?? (() => Date.now());
      const classifyError = options.classifyError ?? defaultErrorCode;
      const trace: StageTraceEntry<Checkpoint>[] = [];
      let checkpoint = initialCheckpoint;

      for (let step = 0; step < maxSteps; step++) {
        if (options.isLeaseActive && !(await options.isLeaseActive(ctx))) {
          trace.push({
            stage: "lease_guard",
            fromCheckpoint: checkpoint,
            toCheckpoint: checkpoint,
            status: "lease_lost",
            durationMs: 0,
          });
          return { checkpoint, stepsExecuted: step, completed: false, leaseLost: true, trace };
        }

        const handler = registry.find((item) => item.matches(checkpoint));
        if (!handler) {
          return { checkpoint, stepsExecuted: step, completed: true, leaseLost: false, trace };
        }

        const startedAt = now();
        try {
          const outcome = await handler.execute(ctx, checkpoint);
          const durationMs = Math.max(0, now() - startedAt);
          const entry: StageTraceEntry<Checkpoint> = {
            stage: handler.id,
            fromCheckpoint: checkpoint,
            toCheckpoint: outcome.nextCheckpoint,
            status: outcome.done ? "completed" : "advanced",
            durationMs,
            ...(outcome.metadata ? { metadata: outcome.metadata } : {}),
          };
          trace.push(entry);
          checkpoint = outcome.nextCheckpoint;
          if (outcome.done) {
            return { checkpoint, stepsExecuted: step + 1, completed: true, leaseLost: false, trace };
          }
        } catch (error) {
          const code = classifyError(error);
          trace.push({
            stage: handler.id,
            fromCheckpoint: checkpoint,
            toCheckpoint: checkpoint,
            status: "error",
            durationMs: Math.max(0, now() - startedAt),
            errorCode: code,
          });
          return { checkpoint, stepsExecuted: step + 1, completed: false, leaseLost: false, errorCode: code, trace };
        }
      }

      return { checkpoint, stepsExecuted: maxSteps, completed: false, leaseLost: false, trace };
    },
  };
}

import { AsyncLocalStorage } from "node:async_hooks";
import { bindRequestScope, type RequestScope } from "./request-local.ts";

const context = new AsyncLocalStorage<RequestScope>();
bindRequestScope(() => context.getStore());

export function runInWorkerScope<T>(work: () => T) {
  return context.run(new Map(), work);
}

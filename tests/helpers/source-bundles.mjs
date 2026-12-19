import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";

const MONITOR_MODULE_FILES = [
  "../../app/api/monitor/route.ts",
  "../../app/api/monitor/types.ts",
  "../../app/api/monitor/candidate-normalization.ts",
  "../../app/api/monitor/candidate-selection.ts",
  "../../app/api/monitor/abstract-enrichment.ts",
  "../../app/api/monitor/paper-projection.ts",
  "../../app/api/monitor/notifications.ts",
  "../../app/api/monitor/work-queue.ts",
];

const RESEARCH_APP_MODULE_FILES = [
  "../../app/research-app.tsx",
  "../../app/components/research-app-types.ts",
  "../../app/components/research-app-copy.ts",
  "../../app/components/research-app-support.tsx",
  "../../app/components/use-research-app-controller.tsx",
  "../../app/components/research-app-today-view.tsx",
  "../../app/components/research-app-threads-view.tsx",
  "../../app/components/research-app-paper-memory-view.tsx",
  "../../app/components/research-app-dialogs.tsx",
];

function stripTopLevelExports(source) {
  return source.replace(/^export (?=(?:async )?(?:function|const|type|interface) )/gm, "");
}

export async function readMonitorSource({ stripExports = false } = {}) {
  const parts = await Promise.all(
    MONITOR_MODULE_FILES.map((file) => readFile(new URL(file, import.meta.url), "utf8")),
  );
  const combined = parts.join("\n");
  return stripExports ? stripTopLevelExports(combined) : combined;
}

export function readMonitorSourceSync({ stripExports = false } = {}) {
  const combined = MONITOR_MODULE_FILES
    .map((file) => readFileSync(new URL(file, import.meta.url), "utf8"))
    .join("\n");
  return stripExports ? stripTopLevelExports(combined) : combined;
}

export async function readResearchAppSource({ stripExports = false } = {}) {
  const parts = await Promise.all(
    RESEARCH_APP_MODULE_FILES.map((file) => readFile(new URL(file, import.meta.url), "utf8")),
  );
  const combined = parts.join("\n");
  return stripExports ? stripTopLevelExports(combined) : combined;
}

export function readResearchAppSourceSync({ stripExports = false } = {}) {
  const combined = RESEARCH_APP_MODULE_FILES
    .map((file) => readFileSync(new URL(file, import.meta.url), "utf8"))
    .join("\n");
  return stripExports ? stripTopLevelExports(combined) : combined;
}

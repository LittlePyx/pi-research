// A warm download and the mounted Today panel must wait for the same
// stylesheet, including a failed load. Only the panel renders any result.
let entry: Promise<typeof import("./research-entry")> | undefined;

export function loadResearchEntry() {
  return entry ??= import("./research-entry");
}

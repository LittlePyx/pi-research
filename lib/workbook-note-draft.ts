import type {WorkbookArtifact, WorkbookContent} from "./research-workbook";
import {validateResultLinks} from "./workbook-result-links.ts";

// Practice has its own drafts and revision checks. The notes editor neither
// saves nor restores that part of the workbook, even for legacy drafts.
export function noteDraft(value: WorkbookArtifact) {
  const {observations, decision, unresolved, links} = value;
  return JSON.stringify({observations, decision, unresolved, links});
}

function parseDraft(raw: string): WorkbookArtifact {
  const draft = JSON.parse(raw);
  if (typeof draft?.decision !== "string" || typeof draft.unresolved !== "string" ||
    !draft.observations || typeof draft.observations !== "object" || Array.isArray(draft.observations) ||
    Object.values(draft.observations).some(note => typeof note !== "string") ||
    Object.keys(draft).some(k => !["observations","decision","unresolved","links","practice"].includes(k))) {
    throw Error("invalid_note_draft");
  }
  return draft;
}

export function matchesSavedNotes(raw: string, saved: WorkbookArtifact) {
  try {
    return noteDraft(parseDraft(raw)) === noteDraft(saved);
  } catch { return false; }
}

export function restoreNotes(raw: string, saved: WorkbookArtifact, content: WorkbookContent) {
  const {observations, decision, unresolved, links} = parseDraft(raw);
  return {
    observations, decision, unresolved,
    ...(saved.practice ? {practice: saved.practice} : {}),
    ...(links !== undefined ? {links: validateResultLinks(links, content)} : {}),
  };
}

export function previewNotes(raw: string, zh: boolean) {
  try {
    const {decision, unresolved, observations, links} = parseDraft(raw);
    const empty = zh ? "（空）" : "(Empty)";
    const linked = links?.map(link => link.snapshot) || [];
    return [
      (zh ? "目前的判断及依据\n" : "Judgment and evidence\n") + (decision || empty),
      (zh ? "待查问题\n" : "Open questions\n") + (unresolved || empty),
      ...Object.values(observations).map(note => (zh ? "核查笔记\n" : "Evidence note\n") + (note || empty)),
      ...linked.map(text => (zh ? "关联成果\n" : "Linked result\n") + text),
    ].join("\n\n");
  } catch { return raw; }
}

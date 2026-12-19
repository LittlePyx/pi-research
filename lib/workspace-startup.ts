import {readWorkspaceList, SavedReadError, WorkspaceDraftChanged, type DraftCheck, type SlowWorkspaceRead} from "./saved-read";
import {initializeWorkspaceSession} from "./workspace-initialization";
import type {WorkspaceSession} from "./workspace-identity";

export type WorkspaceSpace = {
  id: string;
  name: string;
  memberName: string;
  description: string;
  accent: string;
  preferredLocale?: string;
  createdAt?: string;
  deletedAt?: string;
};

export type WorkspaceStartup = {
  session: WorkspaceSession | null;
  data: {
    spaces: WorkspaceSpace[];
    deletedSpaces?: WorkspaceSpace[];
    deletionAvailable?: boolean;
    modelConfigured?: boolean;
    model?: string | null;
    provider?: import("./model-settings-request").ModelIssuer | null;
    modelCredentialSource?: "browser" | "server" | null;
  };
  invitation?: string;
};

// Only a hydrated visit with an existing browser ID can ask to receive
// its directory together with the normal session check. The early access
// check for a new guest accepts an empty directory only. Discard a result
// if the browser changed.
function returningGuest() {
  try {
    if (typeof window==="undefined" || window!==window.top || document.hidden ||
        location.pathname!=="/" || location.search ||
        (document as Document & {prerendering?:boolean}).prerendering) return;
    const key="pi-anonymous-workspace";
    const id=localStorage.getItem(key);
    const space=localStorage.getItem("pi-active-space");
    if (!id || !/^[a-zA-Z0-9-]{20,64}$/.test(id)) return;
    const active=()=>localStorage.getItem(key)===id && localStorage.getItem("pi-active-space")===space &&
      !localStorage.getItem("pi-workspace-exit") &&
      !/(?:^|;\s*)pi_workspace_(?:view|signed_out)=/.test(document.cookie);
    if (active()) return active;
  } catch { /* The regular initialization also supports unavailable storage. */ }
}

function directory(value:unknown) {
  const list=value as WorkspaceStartup["data"] | null;
  if (!list || !Array.isArray(list.spaces)) throw new SavedReadError("invalid");
  return list;
}

/** A single access check belongs to this navigation. Never cache it across tabs or users. */
export async function readWorkspaceStartup(
  demo: boolean, signal: AbortSignal, onExisting?: () => void,
  onEmptyGuest?: (session: WorkspaceSession) => void,
  slowList?: SlowWorkspaceRead,
  draft?: DraftCheck & {checked:()=>boolean},
  slowAccess?: SlowWorkspaceRead,
): Promise<WorkspaceStartup> {
  // take() detaches the visit and records any overlap only on a match.
  const visit = typeof window === "undefined" ? undefined : window.__piFirstVisit;
  const sameGuest = !demo && !visit && !draft?.local ? returningGuest() : undefined;
  const response = await initializeWorkspaceSession(demo, signal, Boolean(sameGuest), draft, slowAccess);
  const {initialSpaces, ...access} = response || {};
  const session = response ? access as WorkspaceSession : null;
  signal.throwIfAborted();
  const local=draft?.checked();
  if (draft?.previous && !session?.draftCheck) throw new WorkspaceDraftChanged();
  if (session?.signedOut || session?.mode === "locked") return {session, data: {spaces: []}};
  const guest = session?.mode==="browser" && session.signedIn===false &&
    session.linked===false && session.differentWorkspace===false && !session.canReturnToBrowser;
  if (local && (!guest || session.spaceCount!==0 || !session.draftCheck)) throw new WorkspaceDraftChanged();
  let verified: WorkspaceStartup["data"] | undefined;
  if (initialSpaces!==undefined && sameGuest && guest) {
    if (!sameGuest()) throw new SavedReadError("access");
    verified=directory(initialSpaces);
    if (!Array.isArray(verified.deletedSpaces) ||
        session.spaceCount!==verified.spaces.length+verified.deletedSpaces.length ||
        verified.deletionAvailable!==true || typeof verified.modelConfigured!=="boolean") {
      throw new SavedReadError("invalid");
    }
  }
  if (session?.spaceCount) onExisting?.();
  if (guest && session.spaceCount===0) onEmptyGuest?.(session);
  const data = verified ?? await readWorkspaceList(directory, signal, slowList, !demo && session?.mode === "browser" && session.spaceCount ? visit?.listGraceMs : 0, session?.draftCheck,
    !demo && guest && session.spaceCount===0 ? visit : undefined);
  return {session, data};
}

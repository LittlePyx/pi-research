import {readWorkspaceList, SavedReadError, type SlowWorkspaceList} from "./saved-read";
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
    provider?: "deepseek" | "bailian-cn" | null;
    modelCredentialSource?: "browser" | "server" | null;
  };
  invitation?: string;
};

/** A single access check belongs to this navigation. Never cache it across tabs or users. */
export async function readWorkspaceStartup(
  demo: boolean, signal: AbortSignal, onExisting?: () => void,
  onEmptyGuest?: (session: WorkspaceSession) => void,
  slowList?: SlowWorkspaceList,
): Promise<WorkspaceStartup> {
  // take() detaches the visit and records any overlap only on a match.
  const visit = typeof window === "undefined" ? undefined : window.__piFirstVisit;
  const session = await initializeWorkspaceSession(demo, signal);
  signal.throwIfAborted();
  if (session?.signedOut || session?.mode === "locked") return {session, data: {spaces: []}};
  if (session?.spaceCount) onExisting?.();
  if (session?.mode === "browser" && session.spaceCount === 0 && session.signedIn === false &&
      session.linked === false && session.differentWorkspace === false && !session.canReturnToBrowser) {
    onEmptyGuest?.(session);
  }
  const data = await readWorkspaceList(value => {
    const list = value as WorkspaceStartup["data"] | null;
    if (!list || !Array.isArray(list.spaces)) throw new SavedReadError("invalid");
    return list;
  }, signal, slowList, !demo && session?.mode === "browser" && session.spaceCount ? visit?.listGraceMs : 0);
  return {session, data};
}

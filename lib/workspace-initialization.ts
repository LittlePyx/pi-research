import {readWorkspaceInitialization,type DraftCheck,type SlowWorkspaceRead} from './saved-read';
import type {WorkspaceSession} from './workspace-identity';

export async function initializeWorkspaceSession(demo: boolean, signal: AbortSignal = new AbortController().signal, includeSpaces=false, draft?:DraftCheck, onSlow?:SlowWorkspaceRead): Promise<(WorkspaceSession & {initialSpaces?:unknown})|null> {
  if (demo) return null;
  // Preserve the legacy browser token as a fallback. A server cookie wins over it after account recovery.
  let legacyWorkspaceId: string | undefined;
  try {
    legacyWorkspaceId = localStorage.getItem('pi-anonymous-workspace') || '';
    if (!/^[a-zA-Z0-9-]{20,64}$/.test(legacyWorkspaceId)) {
      legacyWorkspaceId = crypto.randomUUID();
      localStorage.setItem('pi-anonymous-workspace', legacyWorkspaceId);
    }
  } catch { legacyWorkspaceId = undefined; }
  return readWorkspaceInitialization(legacyWorkspaceId, value => {
    const session = value as WorkspaceSession | null;
    if (!session || !['browser','account','locked'].includes(session.mode)) throw Error('Invalid workspace access response');
    return session;
  },signal,includeSpaces,draft,onSlow,legacyWorkspaceId ? () => {
    // The tab may have changed identity while a retry was backing off.
    try { return localStorage.getItem('pi-anonymous-workspace') === legacyWorkspaceId; }
    catch { return false; }
  } : undefined);
}

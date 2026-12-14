import {WorkspaceEntry} from "./components/workspace-entry";
import welcomeStyle from "./workspace-access.css?inline";
import spacesStyle from "./space-management.css?inline";

/**
 * Start only the ordinary first-visit initialization. No space data, model
 * requests or signed-in state is rendered here. This is a fixed script, never
 * interpolate user or server data. A response belongs to this page load only.
 */
const firstVisitScript = `(async () => {
  try {
    // Defer changes to browser identity until the small runtime arrives.
    // The normal boot recovery can reload once if its download fails.
    const boot = document.querySelector('script[src^="/_next/static/chunks/rolldown-runtime-"]');
    if (!boot) return;
    const timing = performance.getEntriesByName(boot.src, 'resource').pop();
    if (!timing) {
      await new Promise((ok, fail) => {
        boot.addEventListener('load', ok, {once:true});
        boot.addEventListener('error', fail, {once:true});
      });
    } else if (timing.responseStatus >= 400 || (!timing.responseStatus && !timing.decodedBodySize)) return;
    const key = 'pi-anonymous-workspace';
    const unchanged = () => !localStorage.getItem('pi-active-space') && !localStorage.getItem('pi-workspace-exit') &&
      !/(?:^|;\\s*)pi_workspace_(?:view|signed_out)=/.test(document.cookie);
    if (window !== window.top || location.pathname !== '/' || location.search || location.hash ||
        document.hidden || document.prerendering || !navigator.onLine || !unchanged() || localStorage.getItem(key) ||
        !navigator.cookieEnabled || !crypto.randomUUID || window.__piFirstVisit) return;
    const id = crypto.randomUUID();
    localStorage.setItem(key, id);
    if (localStorage.getItem(key) !== id) return;
    const abort = new AbortController();
    const response = fetch('/api/workspace-session', {
      mode: 'same-origin',
      method: 'POST', headers: {'Content-Type':'application/json'}, cache: 'no-store', redirect: 'error',
      body: JSON.stringify({action:'initialize', legacyWorkspaceId:id}), signal: abort.signal,
    });
    // A network failure can precede hydration. Surface it to the normal retry loop.
    response.catch(() => {});
    const active = () => {
      try { return location.pathname === '/' && unchanged() && localStorage.getItem(key) === id; } catch { return false; }
    };
    // Count the navigation and runtime download toward the delay. A slow
    // first response should not start a second wait before typing is possible.
    // Use the existing response, never fetch a list or post
    // a draft here. These exact two DOM nodes survive client hydration.
    let draft, expired = false;
    const valid = () => active() && !location.hash && !location.search;
    const reveal = setTimeout(async () => {
      const pending = () => window.__piFirstVisit === visit && valid() && !document.hidden &&
        !document.prerendering && !document.getElementById('pi-bootstrap-retry')?.dataset.ready;
      try {
        const result = await response;
        if (!pending() || !result.ok || result.bodyUsed) return;
        const s = await result.clone().json();
        if (!pending() || !s || s.mode !== 'browser' || s.signedOut || s.signedIn !== false ||
            s.linked !== false || s.differentWorkspace !== false || s.canReturnToBrowser || s.spaceCount !== 0) return;
        draft = document.getElementById('pi-first-draft');
        if (draft) draft.hidden = false;
      } catch { /* The regular access check and retry logic own all failures. */ }
    }, Math.max(0, 900 - performance.now()));
    const remove = () => {
      clearTimeout(reveal);
      clearTimeout(expiry);
      removeEventListener('focus', recheck);
      removeEventListener('hashchange', recheck);
      document.removeEventListener('visibilitychange', recheck);
      removeEventListener('pagehide', cancel);
      removeEventListener('storage', changed);
      delete window.__piFirstVisit;
    };
    const cancel = () => {
      remove();
      abort.abort();
      if (draft) {
        draft.hidden = true;
        for (const field of draft.querySelectorAll('input,textarea')) field.value = '';
      }
    };
    const recheck = () => { if (draft && !valid()) cancel(); };
    const changed = e => {
      if (!e.key || [key, 'pi-workspace-exit','pi-active-space'].includes(e.key)) cancel();
    };
    const expiry = setTimeout(() => {
      // Keep the owner check for a slow writer, but do not reuse an old session.
      if (!draft || !valid()) return cancel();
      expired = true;
      abort.abort();
    }, 20000);
    addEventListener('focus', recheck);
    addEventListener('hashchange', recheck);
    document.addEventListener('visibilitychange', recheck);
    addEventListener('pagehide', cancel);
    addEventListener('storage', changed);
    const visit = window.__piFirstVisit = {
      active,
      take(candidate, signal) {
        remove();
        if (expired || candidate !== id || !active() || signal.aborted) { abort.abort(); return; }
        signal.addEventListener('abort', () => abort.abort(), { once:true });
        return response;
      }
    };
  } catch { /* Hydration always works independently of this optimization. */ }
})();`;

export default function Home() {
  return <>
    {/* Keep the first visible page and recovery controls independent of stylesheet downloads. */}
    <style data-pi-welcome="" dangerouslySetInnerHTML={{__html:welcomeStyle + spacesStyle}}/>
    <script dangerouslySetInnerHTML={{__html:firstVisitScript}}/>
    <WorkspaceEntry/>
  </>;
}

import {failedBootResource} from "./workspace-bootstrap.ts";

/**
 * Start only the normal browser initialization on this page. No space data, model
 * requests or signed-in state is rendered here. This is a fixed script, never
 * interpolate user or server data. A response belongs to this page load only.
 */
export const firstVisitScript = `(async () => {
  try {
    // Normally wait for the small runtime so a broken entry can recover
    // before allocating a visitor. A single late request need not block
    // access checks once every other startup module has arrived.
    const boot = document.querySelector('script[src^="/_next/static/chunks/rolldown-runtime-"]');
    const url = boot?.src, prefix = location.origin + '/_next/static/chunks/rolldown-runtime-';
    if (!boot?.isConnected || boot.type !== 'module' || boot.integrity || !url.startsWith(prefix) ||
        !/^[a-zA-Z0-9_-]{8}[.]js$/.test(url.slice(prefix.length))) return;
    const failure = () => {
      window.__piBootFailed = true;
      window.dispatchEvent(new Event('pi:boot-error'));
    };
    // A 200 or load event can still represent an empty file or a module
    // that threw. Check the browser's module map only after arrival.
    const usable = async () => {
      if (!boot.isConnected || boot.src !== url || boot.integrity || window.__piBootFailed) return false;
      const runtime = await import(url).catch(() => null);
      if (runtime && Object.keys(runtime).length) return !window.__piBootFailed;
      failure();
      return false;
    };
    const timing = performance.getEntriesByName(boot.src, 'resource').pop();
    let waitingForRuntime = false;
    if (!timing) {
      const ready = await new Promise(resolve => {
        let observer, grace;
        const finish = ok => {
          clearTimeout(timer);
          clearTimeout(grace);
          observer?.disconnect();
          boot.removeEventListener('load', loaded);
          boot.removeEventListener('error', failed);
          removeEventListener('pagehide', failed);
          document.removeEventListener('readystatechange', inspect);
          resolve(ok);
        };
        const loaded = () => finish('runtime');
        const failed = event => {
          if (event.type === 'error') failure();
          finish(false);
        };
        const arrived = r => r?.decodedBodySize > 0 && (r.responseStatus === undefined || r.responseStatus === 200);
        const inspect = () => {
          // WebKit may postpone a module's load event until the last
          // bytes of the document, even when every entry has downloaded.
          const runtime = performance.getEntriesByName(boot.src, 'resource').at(-1);
          if (arrived(runtime)) return loaded();
          if (runtime || document.readyState !== 'interactive') return;
          // WebKit omits the resource entry on an early disconnect. Give
          // the parser's pending error a chance to arrive before treating
          // the only missing entry as slow. Never delay a usable runtime.
          if (typeof PerformanceResourceTiming !== 'undefined' && !('responseStatus' in PerformanceResourceTiming.prototype)) {
            const parsed = performance.getEntriesByType('navigation')[0]?.domInteractive;
            const remaining = parsed + 300 - performance.now();
            if (parsed > 0 && remaining > 0) {
              clearTimeout(grace);
              grace = setTimeout(inspect, Math.ceil(remaining));
              return;
            }
          }
          const urls = new Set([...document.querySelectorAll('script[type="module"][src],link[rel="modulepreload"]')]
            .map(node => node.src || node.href).filter(url => url && url !== boot.src &&
              url.startsWith(location.origin + '/_next/static/chunks/') && new URL(url).pathname.endsWith('.js')));
          if (urls.size < 2) return;
          for (const url of urls) {
            const r = performance.getEntriesByName(url, 'resource').at(-1);
            if (!arrived(r)) return;
          }
          // After a failed start the same file may be broken again.
          // Do not assign a new visitor on that file's absence alone.
          try {
            const retry = Number(sessionStorage.getItem('pi:bootstrap-reload-at'));
            if (retry && Date.now() - retry < 120000) return;
          } catch { return; }
          finish('companions');
        };
        const timer = setTimeout(() => {
          try {
            observer = new PerformanceObserver(inspect);
            observer.observe({entryTypes:['resource']});
          } catch { /* Inspect once when resource observation is unavailable. */ }
          document.addEventListener('readystatechange', inspect);
          inspect();
        }, Math.max(0, 300 - performance.now()));
        boot.addEventListener('load', loaded);
        boot.addEventListener('error', failed);
        addEventListener('pagehide', failed);
      });
      if (!ready) return;
      waitingForRuntime = ready === 'companions';
    } else if (timing.responseStatus >= 400 || (timing.responseStatus === 0 && !timing.decodedBodySize)) return;
    if (waitingForRuntime) {
      // An isolated late file can also fail after typing has started.
      boot.addEventListener('load', usable, {once:true});
    } else if (!await usable()) return;
    // If a different entry chunk is already known missing, let the guarded
    // reload run before creating any visitor ID or starting a session.
    if (window.__piBootFailed || performance.getEntriesByType('resource').some(${failedBootResource})) return;
    const key = 'pi-anonymous-workspace';
    // Only resume an intact browser/space pair. It may start the usual
    // identity check, never an early draft or a directory/content read.
    const previous = localStorage.getItem(key);
    const space = localStorage.getItem('pi-active-space');
    const returning = !!(previous || space);
    if (returning && (waitingForRuntime || !/^[a-zA-Z0-9-]{20,64}$/.test(previous || '') ||
        !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(space || ''))) return;
    // On a narrow link even the small runtime can finish before the
    // document. Don't compete with it to check a returning visitor.
    if (returning) {
      const link = navigator.connection;
      const nav = performance.getEntriesByType('navigation')[0];
      if (link?.saveData || /^(?:slow-)?[23]g$/.test(link?.effectiveType || '') ||
          (link?.downlink > 0 && link.downlink < 3.5) ||
          nav?.responseEnd === 0 || document.readyState === 'loading') return;
    }
    const unchanged = () => localStorage.getItem('pi-active-space') === space && !localStorage.getItem('pi-workspace-exit') &&
      !/(?:^|;\\s*)pi_workspace_(?:view|signed_out)=/.test(document.cookie);
    if (window !== window.top || location.pathname !== '/' || location.search || location.hash ||
        document.hidden || document.prerendering || !navigator.onLine || !unchanged() || window.__piStartupClaimed ||
        !navigator.cookieEnabled || !crypto.randomUUID || window.__piFirstVisit) return;
    const id = previous || crypto.randomUUID();
    if (!returning) localStorage.setItem(key, id);
    if (localStorage.getItem(key) !== id) return;
    const abort = new AbortController();
    const startedAt = performance.now();
    const response = fetch('/api/workspace-session', {
      mode: 'same-origin',
      method: 'POST', headers: {'Content-Type':'application/json'}, cache: 'no-store', redirect: 'error',
      body: JSON.stringify({action:'initialize', legacyWorkspaceId:id}), signal: abort.signal,
    });
    // A network failure can precede hydration. Surface it to the normal retry loop.
    let headersAt;
    response.then(() => { headersAt = performance.now(); }, () => {});
    const active = () => {
      try { return location.pathname === '/' && unchanged() && localStorage.getItem(key) === id; } catch { return false; }
    };
    // Count the navigation and runtime download toward the delay. A slow
    // first response should not start a second wait before typing is possible.
    // Use the existing response, never fetch a list or post
    // a draft here. These exact two DOM nodes survive client hydration.
    let draftStyle;
    let draft, slow, lost, markup, expired = false;
    const valid = () => !returning && active() && !location.hash && !location.search;
    const reveal = setTimeout(async () => {
      const pending = () => window.__piFirstVisit === visit && valid() && !document.hidden &&
        !document.prerendering && !window.__piBootFailed && !document.getElementById('pi-bootstrap-retry')?.dataset.ready;
      try {
        const result = await response;
        if (!pending() || !result.ok || result.bodyUsed) return;
        const s = await result.clone().json();
        if (!pending() || !s || s.mode !== 'browser' || s.signedOut || s.signedIn !== false ||
            s.linked !== false || s.differentWorkspace !== false || s.canReturnToBrowser || s.spaceCount !== 0) return;
        // The access response can beat the two fields in a streamed
        // document. Only wait for their markup, never for hydration.
        const show = () => {
          if (!pending() || expired) { markup?.disconnect(); return; }
          const card = document.getElementById('pi-first-draft');
          if (!card?.querySelector('textarea')) return;
          markup?.disconnect();
          // Access can finish while the inline style is still in transit.
          // Capture it with the fields for recovery after a render failure.
          draftStyle = document.querySelector('style[data-pi-welcome]');
          draft = card;
          draft.hidden = false;
          // A pending module may never fire load or error. Offer the
          // existing, user-initiated handoff without interrupting typing.
          slow = setTimeout(() => {
            draft.addEventListener('input', checkDelay);
            checkDelay();
          }, Math.max(2000, 8000 - performance.now()));
        };
        if (document.readyState === 'loading' && !document.querySelector('#pi-first-draft textarea')) {
          markup = new MutationObserver(show);
          markup.observe(document, {childList: true, subtree: true});
        } else show();
      } catch { /* The regular access check and retry logic own all failures. */ }
    }, Math.max(0, 300 - performance.now()));
    // Only an explicit click can open a replacement. Nothing is written
    // to storage, the URL, the clipboard or an API. The old page retains
    // its fields even if the new page cannot finish its own access checks.
    const checkDelay = () => {
      if (window.__piFirstVisit !== visit || document.hidden || document.prerendering ||
          document.getElementById('pi-bootstrap-retry')?.dataset.ready ||
          ![...draft.querySelectorAll('input,textarea')].some(field => field.value)) return;
      offerRetry();
    };
    const offerRetry = () => {
      if (!draft || draft.hidden || !valid()) return;
      const note = draft.querySelector('.pi-welcome-form-note');
      const [name, topic] = draft.querySelectorAll('input,textarea');
      // Keep the server-rendered structure intact. Hydration may resume
      // at any time and must reuse the exact same fields and selection.
      const status = note?.querySelector('span');
      const again = note?.querySelector('button');
      if (!status || !again || !name || !topic || again.onclick) return;
      status.textContent = '在新页重试，本页文字保留。';
      again.hidden = false;
      again.onclick = () => {
        if (!valid() || draft.hidden || !draft.isConnected || again.disabled) return;
        const stop = () => {
          status.textContent = '未带入文字，请从本页手动复制。';
          again.disabled = false;
        };
        again.disabled = true;
        const until = Date.now() + 30000;
        const typedName = name.value, typedTopic = topic.value;
        let tab;
        try {
          tab = window.open('about:blank', '_blank');
          if (!tab) return stop();
          tab.opener = null;
          // WebKit can otherwise wait on the very same stalled module in
          // both tabs. Only release an unfinished boot after explicit retry
          // and a successful open. A blocked popup must not stop this page.
          // A separate 404 does not imply the stalled module finished.
          if (window.__piFirstVisit === visit &&
              document.readyState === 'interactive' && draft.id === 'pi-first-draft' &&
              !document.getElementById('pi-bootstrap-retry')?.dataset.ready) {
            try { window.stop(); } catch { /* Keep the original fields. */ }
          }
          tab.location.replace('/');
        } catch { return stop(); }
        status.textContent = '正在新页核对空白工作区…';
        const copy = () => {
          try {
            if (!valid() || draft.hidden || !draft.isConnected || Date.now() >= until || tab.closed) return stop();
            if (tab.location.href !== 'about:blank' && tab.location.href !== location.origin + '/') return stop();
            const form = tab.document.getElementById('pi-create-space');
            if (!form) return setTimeout(copy, 250);
            if (tab.localStorage.getItem(key) !== id) return stop();
            // The replacement may show an editable form before the directory
            // arrives. Only a verified, untouched destination may receive text.
            if (form.dataset.checkingGuest === 'true') return setTimeout(copy, 250);
            if (form.dataset.emptyGuest !== 'true') return stop();
            const [a, b] = form.elements;
            if (!a || !b || a.tagName !== 'INPUT' || b.tagName !== 'TEXTAREA' ||
                a.readOnly || b.readOnly || !a.getClientRects().length || !b.getClientRects().length ||
                a.value || b.value || form.matches(':focus-within') ||
                a === tab.document.activeElement || b === tab.document.activeElement) return stop();
            if (name.value !== typedName || topic.value !== typedTopic) return stop();
            a.value = typedName;
            b.value = typedTopic;
            for (const field of [a,b]) field.dispatchEvent(new tab.Event('input', {bubbles:true}));
            status.textContent = '文字已带入新页，尚未提交。';
            if (document.activeElement === again) name.focus({preventScroll:true});
            again.hidden = true;
          } catch { stop(); }
        };
        setTimeout(copy, 250);
      };
    };
    const remove = () => {
      markup?.disconnect();
      clearTimeout(slow);
      draft?.removeEventListener('input', checkDelay);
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
        lost?.();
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
      active: () => !returning && active(), offerRetry, startedAt,
      retainDraft(target, onLoss) {
        if (window.__piFirstVisit !== visit || !valid() || !draft || draft.hidden ||
            draft.id !== 'pi-first-draft' || !target.isConnected) return false;
        const fields = [...draft.querySelectorAll('input,textarea')];
        if (fields.length !== 2 || fields.some(field => field.form) || !fields.some(field => field.value)) return false;
        if (draftStyle && !draftStyle.isConnected) target.append(draftStyle);
        target.append(draft);
        lost = onLoss;
        offerRetry();
        return true;
      },
      take(candidate, signal) {
        remove();
        if (expired || candidate !== id || !active() || signal.aborted ||
            (returning && (location.hash || location.search))) { abort.abort(); return; }
        if (returning) visit.listGraceMs = (headersAt ?? performance.now()) - startedAt;
        signal.addEventListener('abort', () => abort.abort(), { once:true });
        return response;
      }
    };
  } catch { /* Hydration always works independently of this optimization. */ }
})();`;

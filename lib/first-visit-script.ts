import {failedBootResource} from "./workspace-bootstrap.ts";

/**
 * Start only the normal browser initialization on this page. No space data, model
 * requests or signed-in state is rendered here. This is a fixed script, never
 * interpolate user or server data. A response belongs to this page load only.
 */
export const firstVisitScript = `(async () => {
  try {
    // Only the plain root document can make a first-visit request.
    if (location.pathname !== "/" || location.search || location.hash || window !== window.top) return;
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
    // that threw. Verify the same URL in the browser's module map.
    const usable = async () => {
      if (!boot.isConnected || boot.src !== url || boot.integrity || window.__piBootFailed) return false;
      const runtime = await import(url).catch(() => null);
      if (runtime && Object.keys(runtime).length) return !window.__piBootFailed;
      failure();
      return false;
    };
    const arrival = src => performance.getEntriesByName(src, 'resource').pop();
    const arrived = r => r?.decodedBodySize > 0 && (r.responseStatus === undefined || r.responseStatus === 200);
    const companions = () => new Set([...document.querySelectorAll('script[type="module"][src],link[rel="modulepreload"]')]
      .map(node => node.src || node.href).filter(url => url && url !== boot.src &&
        url.startsWith(location.origin + '/_next/static/chunks/') && new URL(url).pathname.endsWith('.js')));
    const navigation = () => performance.getEntriesByType('navigation')[0];
    const remainingPause = () => Math.max(0, 300 - performance.now());
    // The local-only typing budget belongs to the navigation, including
    // the initial wait for the document. Keep the access checks separate.
    const draftPause = () => Math.max(32, 420 - performance.now());
    const timing = arrival(boot.src);
    // While the runtime is still in flight, offer
    // only the two unbound fields. No visitor ID,
    // network request, form or transfer to another tab until startup.
    const key = 'pi-anonymous-workspace';
    const stored = name => localStorage.getItem(name);
    const related = e => !e.key || [key, 'pi-workspace-exit','pi-active-space'].includes(e.key);
    const broken = () => window.__piBootFailed || performance.getEntriesByType('resource').some(${failedBootResource});
    const freshDocument = () => !document.cookie && navigation()?.serverTiming?.some(t => t.name === 'pi-new');
    const discard = card => {
      card.hidden = true;
      for (const f of card.querySelectorAll('input,textarea')) f.value = '';
      const changed = document.getElementById('pi-first-changed');
      if (changed) changed.hidden = false;
    };
    const fields = () => {
      const card = document.getElementById('pi-first-draft');
      const inputs = card?.querySelectorAll('input,textarea');
      if (card?.hidden && inputs?.length === 2 && ![...inputs].some(f => f.form)) return card;
    };
    // The final document and deferred modules can both be late. Wait
    // for the actual fields and stop observing as soon as they arrive.
    const onFields = show => {
      let markup;
      const check = () => {
        const card = document.getElementById('pi-first-draft');
        if (!card?.querySelector('textarea') && document.readyState === 'loading') return false;
        markup?.disconnect();
        if (card) show(card);
        return true;
      };
      if (!check()) {
        markup = new MutationObserver(check);
        markup.observe(document, {childList: true, subtree: true});
      }
      return markup;
    };
    const early = () => {
      try {
        const empty = () => {
          try {
            return location.pathname === '/' && !location.hash && !location.search && !document.cookie &&
              !stored(key) && !stored('pi-active-space') && !stored('pi-workspace-exit');
          } catch { return false; }
        };
        if (window.__piStartupClaimed || window.__piFirstVisit || window.__piClaimFields ||
            document.hidden || document.prerendering || !navigator.onLine || !navigator.cookieEnabled ||
            !crypto.randomUUID || !freshDocument() || !empty() || broken() || arrival(url)) return;
        const files = [...companions()];
        const retry = Number(sessionStorage.getItem('pi:bootstrap-reload-at'));
        // Finishing the other downloads must not hide the typing option.
        // The independent probe below still gates the session request.
        const results = files.map(arrival);
        if (files.length < 2 || results.some(r=>r && !arrived(r)) ||
            retry && Date.now() - retry < 120000) return;
        const card = fields();
        if (!card || document.getElementById('pi-bootstrap-retry')?.dataset.ready) return;
        const detach = () => {
          delete window.__piClaimFields;
          removeEventListener('pagehide', cancel);
          removeEventListener('storage', changed);
          removeEventListener('hashchange', check);
          removeEventListener('focus', check);
          document.removeEventListener('visibilitychange', check);
        };
        const cancel = () => { detach(); discard(card); };
        const changed = e => { if (related(e)) cancel(); };
        const check = () => { if (!empty()) cancel(); };
        window.__piClaimFields = () => {
          detach();
          try {
            if (empty() && card.isConnected && !card.hidden && !broken()) {
              const id = crypto.randomUUID();
              localStorage.setItem(key,id);
              if (stored(key) === id) return id;
            }
          } catch {}
          discard(card);
        };
        addEventListener('pagehide',cancel);
        addEventListener('storage',changed);
        addEventListener('hashchange',check);
        addEventListener('focus',check);
        document.addEventListener('visibilitychange',check);
        card.hidden = false;
      } catch { /* Use the usual access check. */ }
    };
    let probe, waitingForRuntime = false;
    if (!timing) {
      const ready = await new Promise(resolve => {
        let observer, grace, offerTimer, pendingFields;
        if (freshDocument()) offerTimer = setTimeout(() => {
          pendingFields = onFields(early);
        }, draftPause());
        const finish = ok => {
          // A hidden page could be restored after this attempt ends.
          pendingFields?.disconnect();
          clearTimeout(offerTimer);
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
        const inspect = () => {
          // WebKit may postpone a module's load event until the last
          // bytes of the document, even when every entry has downloaded.
          const runtime = arrival(boot.src);
          if (arrived(runtime)) return loaded();
          if (runtime || document.readyState !== 'interactive') return;
          const urls = companions();
          if (urls.size < 2) return;
          // Firefox can still be retrying a disconnected request when
          // parsing finishes. WebKit may not record a failed resource at
          // all. Allow the error to arrive after the last companion, too.
          // A usable runtime bypasses this wait (load or observer above).
          const parsed = navigation()?.domInteractive;
          let last = parsed;
          for (const url of urls) {
            const r = arrival(url);
            if (!arrived(r)) return;
            last = Math.max(last, r.responseEnd);
          }
          // A failed request may have no timing entry, with its error
          // event queued behind an unrelated deferred script. Join the
          // same module load while the grace period runs. A pending
          // import alone is not a failure and must not prevent typing.
          if (!probe) {
            probe = usable();
            probe.then(ok => finish(ok && 'runtime'));
          }
          const remaining = last + 300 - performance.now();
          if (parsed > 0 && remaining > 0) {
            clearTimeout(grace);
            grace = setTimeout(inspect, Math.ceil(remaining));
            return;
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
        }, remainingPause());
        boot.addEventListener('load', loaded);
        boot.addEventListener('error', failed);
        addEventListener('pagehide', failed);
      });
      if (!ready) return;
      waitingForRuntime = ready === 'companions';
    } else if (timing.responseStatus >= 400 || (timing.responseStatus === 0 && !timing.decodedBodySize)) return;
    // If still pending, the probe keeps watching for a late failure.
    if (!waitingForRuntime && !await (probe || usable())) return;
    // If a different entry chunk is already known missing, let the guarded
    // reload run before creating any visitor ID or starting a session.
    if (broken() || document.getElementById('pi-first-changed')?.hidden === false) return;
    // Only resume an intact browser/space pair. It may start the usual
    // identity check, never an early draft or a directory/content read.
    const previous = stored(key);
    const space = stored('pi-active-space');
    const returning = !!(previous || space);
    if (returning && (waitingForRuntime || !/^[a-zA-Z0-9-]{20,64}$/.test(previous || '') ||
        !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(space || ''))) return;
    const unchanged = () => stored('pi-active-space') === space && !stored('pi-workspace-exit') &&
      !/(?:^|;\\s*)pi_workspace_(?:view|signed_out)=/.test(document.cookie);
    // When parsing finishes after a usable runtime, recheck once then.
    // Never contend with a streaming document or use an earlier identity.
    if (returning) {
      const limited = () => {
        const link = navigator.connection;
        return link?.saveData || /^(?:slow-)?[23]g$/.test(link?.effectiveType || '') ||
          (link?.downlink > 0 && link.downlink < 3.5);
      };
      if (limited()) return;
      if (document.readyState === 'loading') {
        if (!unchanged() || document.hidden || location.hash || location.search || document.prerendering) return;
        const parsed = await new Promise(resolve => {
          const done = e => {
            document.removeEventListener('readystatechange', done);
            removeEventListener('pagehide', done);
            resolve(e.type === 'readystatechange');
          };
          document.addEventListener('readystatechange', done);
          addEventListener('pagehide', done);
        });
        if (!parsed || document.readyState === 'loading' || limited() || stored(key) !== previous ||
            broken()) return;
      }
      if (navigation()?.responseEnd === 0) return;
      // When the startup files arrive together, hydration can verify
      // both the cookie and directory in one round trip. Otherwise
      // overlap the normal identity check with the slow download.
      const runtime = arrival(url);
      const complete = () => {
        const files = [...companions()];
        return files.some(src => src.includes('/index-')) && files.every(src => arrived(arrival(src)));
      };
      if (complete()) return;
      // Give companions that arrive together one short opportunity to
      // finish. A fast runtime alone should not hold up a slow entry.
      const entry = () => [...companions()].some(src => src.includes('/index-') && arrived(arrival(src)));
      const budget = entry() ? 70 : Math.min(70, Math.max(28, runtime?.duration / 5));
      const remaining = runtime?.responseEnd + budget - performance.now();
      if (remaining > 0 && remaining <= budget) {
        if (document.hidden || !unchanged() || window.__piStartupClaimed) return;
        const active = await new Promise(resolve => {
          const stop = () => done(false);
          const done = ok => {
            clearTimeout(timer);
            removeEventListener('pagehide', stop);
            removeEventListener('storage', stop);
            document.removeEventListener('visibilitychange', stop);
            resolve(ok);
          };
          let timer = setTimeout(() => {
            if (budget < 70 && entry() && !complete()) {
              const left = runtime.responseEnd + 70 - performance.now();
              if (left > 0) {
                timer = setTimeout(() => done(true), Math.ceil(left));
                return;
              }
            }
            done(true);
          }, Math.ceil(remaining));
          addEventListener('pagehide', stop);
          addEventListener('storage', stop);
          document.addEventListener('visibilitychange', stop);
        });
        if (!active || limited() || stored(key) !== previous || broken() || complete()) return;
      }
    }
    if (window !== window.top || location.pathname !== '/' || location.search || location.hash ||
        document.hidden || document.prerendering || !navigator.onLine || !unchanged() || window.__piStartupClaimed ||
        !navigator.cookieEnabled || !crypto.randomUUID || window.__piFirstVisit) return;
    const claim = window.__piClaimFields;
    const id = claim ? claim() : previous || crypto.randomUUID();
    if (!id) return;
    if (!returning && !claim) localStorage.setItem(key,id);
    if (stored(key) !== id) return;
    const abort = new AbortController();
    const startedAt = performance.now();
    // An uncached new document is a hint to offer local typing only.
    // The session must independently confirm this exact empty guest.
    const local = !returning && freshDocument();
    const response = fetch('/api/workspace-session', {
      mode: 'same-origin',
      method: 'POST', headers: {'Content-Type':'application/json', 'X-Pi-Local-Draft':local?'1':'empty'}, cache: 'no-store', redirect: 'error',
      body: JSON.stringify({action:'initialize', legacyWorkspaceId:id}), signal: abort.signal,
    });
    // A network failure can precede hydration. Surface it to the normal retry loop.
    let headersAt, finished = false;
    response.then(r => {
      headersAt = performance.now();
      if (!r.ok) unavailable();
    }, () => unavailable());
    const active = () => {
      try { return location.pathname === '/' && unchanged() && stored(key) === id; } catch { return false; }
    };
    // Count the navigation and runtime download toward the delay. A slow
    // first response should not start a second wait before typing is possible.
    // No form or submission here. These exact two DOM nodes survive hydration.
    let draft, markup, expired = false;
    let panel = claim ? document.getElementById('pi-first-draft') : undefined;
    const current = () => window.__piFirstVisit === visit;
    const valid = () => !returning && active() && !location.hash && !location.search;
    const whenReady = show => {
      markup?.disconnect();
      markup = onFields(card => { if (current() && !expired) show(card); });
    };
    // The local typing deadline may beat a 403, an interrupted response,
    // or an unreadable body. Withdraw an unused offer. A failed read is
    // not proof of a different owner: preserve active input for the usual
    // in-page retry, never for cross-tab transfer.
    const unavailable = () => {
      finished = true;
      if (!current() || !panel) return;
      const editing = [...panel.querySelectorAll('input,textarea')].some(f =>
        f.value || f === document.activeElement);
      if (!editing) {
        panel.hidden = true;
        panel = undefined;
        return;
      }
      const note = panel.querySelector('[role=status]');
      if (note) note.textContent = '暂时无法核对。文字只保留在本页，请在页面载入后重试。';
    };
    // No form, button, persistence or cross-tab recovery before verification.
    const offer = () => {
      if (expired || finished || broken() || document.hidden ||
          document.prerendering || !valid() || document.cookie) return false;
      const card = fields();
      if (!card) return false;
      panel = card;
      card.hidden = false;
      return true;
    };
    const clear = () => {
      if (!panel) return;
      discard(panel);
      panel = undefined;
    };
    // Count navigation time as well. Don't add another long pause when
    // it took over a second just to receive the page and its runtime.
    const delay = draftPause();
    // The same two unbound fields can appear while both the check and
    // the runtime are pending. Only reveal() may attach recovery.
    const slow = local && setTimeout(() => {
      if (current() && !finished) whenReady(() => {
        if (!document.getElementById('pi-bootstrap-retry')?.dataset.ready) offer();
      });
    }, delay);
    // A genuinely new browser can have a verified session and an edited
    // field for seconds while the main module is in flight. Start the same
    // protected GET only after this delay. Leave the response untouched for
    // the normal directory reader, including its error and retry policy.
    let directoryTimer;
    const overlap = (session, card, pending) => {
      const check = session.draftCheck;
      if (!local || !draft || typeof session.accountAvailable !== 'boolean' || session.accountLabel !== null ||
          typeof check !== 'string' || !/^[a-f0-9]{32}[.][a-f0-9]{64}$/.test(check)) return;
      directoryTimer = setTimeout(() => {
        try {
          if (!pending() || !card.isConnected || card.hidden || broken() || document.cookie ||
              !navigator.onLine || navigator.connection?.saveData || window.__piStartupClaimed ||
              !card.contains(document.activeElement) ||
              !document.activeElement.matches('input,textarea')) return;
          const stop = new AbortController();
          visit.listStarted = performance.now();
          const list = fetch('/api/spaces', {
            mode:'same-origin', cache:'no-store', redirect:'error',
            headers:{'X-Pi-Draft-Check':check, 'X-Pi-Empty-Only':'1'}, signal:stop.signal
          });
          // The current load may fail, be cancelled or change owners before
          // anything has a chance to adopt the result.
          void list.catch(() => {});
          const detachList = () => {
            clearTimeout(timeout);
            document.removeEventListener('visibilitychange',discardList);
            abort.signal.removeEventListener('abort',discardList);
            delete visit.takeList;
          };
          const discardList = () => { detachList(); stop.abort(); };
          const timeout = setTimeout(discardList,4000);
          document.addEventListener('visibilitychange',discardList,{once:true});
          abort.signal.addEventListener('abort',discardList,{once:true});
          visit.takeList = (stamp,signal) => {
            detachList();
            if (!valid() || document.hidden || document.cookie || signal.aborted ||
                stamp !== check || performance.now() - visit.listStarted > 4000) return stop.abort();
            signal.addEventListener('abort',() => stop.abort(),{once:true});
            return list;
          };
        } catch { /* The mounted page always has the regular GET. */ }
      }, 700);
    };
    const reveal = setTimeout(async () => {
      const pending = () => current() && valid() && !document.hidden &&
        !document.prerendering && !window.__piBootFailed && !document.getElementById('pi-bootstrap-retry')?.dataset.ready;
      try {
        const result = await response;
        if (!pending() || !result.ok || result.bodyUsed) return;
        const s = await result.clone().json();
        if (!current()) return;
        finished = true;
        if (!s || s.mode !== 'browser' || s.signedOut || s.signedIn !== false ||
            s.linked !== false || s.differentWorkspace !== false || s.canReturnToBrowser || s.spaceCount !== 0 ||
            (panel && !s.draftCheck)) return clear();
        if (!pending()) return;
        whenReady(card => {
          if (!pending()) return;
          // The helper is immediately before the form. Even when the first
          // script arrives alone, no callback can run before the helper.
          if (typeof piMountFirstDraft === "function" && !draft)
            draft = piMountFirstDraft(card, valid, current,
              tab => tab.localStorage.getItem(key) === id);
          overlap(s, card, pending);
        });
      } catch { unavailable(); }
    }, remainingPause());
    const remove = () => {
      markup?.disconnect();
      draft?.detach();
      clearTimeout(slow);
      clearTimeout(reveal);
      clearTimeout(directoryTimer);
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
      draft?.clear();
      clear();
    };
    const recheck = () => { if ((draft || panel) && !valid()) cancel(); };
    const changed = e => {
      if (related(e)) cancel();
    };
    const expiry = setTimeout(() => {
      // Keep the owner check for a slow writer, but do not reuse an old session.
      if ((!draft && !panel) || !valid()) return cancel();
      expired = true;
      abort.abort();
    }, 20000);
    addEventListener('focus', recheck);
    addEventListener('hashchange', recheck);
    document.addEventListener('visibilitychange', recheck);
    addEventListener('pagehide', cancel);
    addEventListener('storage', changed);
    const visit = window.__piFirstVisit = {
      active: () => !returning && active(), startedAt,
      localDraft: local ? {offer, at:startedAt + delay, shown: () => !!panel} : undefined,
      offerRetry: () => draft?.offerRetry(),
      retainDraft: (target, onLoss) => draft?.retainDraft(target, onLoss) ?? false,
      take(candidate, signal) {
        remove();
        if (expired || candidate !== id || !active() || signal.aborted ||
            (returning && (location.hash || location.search))) { if (!valid()) clear(); abort.abort(); return; }
        if (returning) visit.listGraceMs = (headersAt ?? performance.now()) - startedAt;
        signal.addEventListener('abort', () => abort.abort(), { once:true });
        return response;
      }
    };
  } catch { /* Hydration always works independently of this optimization. */ }
})();`;

// A plain script installed before the first input. No page, account or draft
// state is created by loading it. Only a verified visit can offer recovery.
// Keeping user-initiated recovery separate lets the parser start a check
// while the rest of the document, including these controls, is in flight.
export const firstVisitDraftScript = `// A touch keyboard can reduce the visible viewport after focus. Some
// engines leave the caret below it while modules are still loading.
// Recheck on actual typing too. Do not track scroll or move a visible
// field, and cancel a pending adjustment if the reader scrolls manually.
(() => {
  const view = window.visualViewport;
  const height = () => view?.height ?? innerHeight;
  let last = height(), timer, check, watching = false;
  const cancel = () => {
    watching = false;
    clearTimeout(timer);
    clearTimeout(check);
  };
  const follow = event => {
    cancel();
    const field = document.activeElement;
    if (!field?.matches('.pi-create-fields input,.pi-create-fields textarea')) return;
    watching = true;
    // During startup even the resize events may wait for a script.
    // Check for an actual shrink briefly after focus or typing, including
    // when a touch screen has no reported touch points.
    if (event && document.readyState !== 'complete' && (innerWidth <= 520 || navigator.maxTouchPoints)) {
      let remaining = 5;
      const inspect = () => {
        if (!watching || document.activeElement !== field || document.hidden) return;
        if (height() < last) return resize();
        if (--remaining) check = setTimeout(inspect, 130);
      };
      check = setTimeout(inspect, 96);
    }
    if (height() > 560 && !navigator.maxTouchPoints) return;
    let anchorY = window.scrollY;
    const reveal = retry => {
      if (document.hidden || document.activeElement !== field || field.readOnly ||
          view && view.scale !== 1) return;
      const h = height(), box = field.getBoundingClientRect();
      if (!box.height || box.height+16 > h) return;
      const top = box.top - (view?.offsetTop || 0);
      const bottom = top + box.height;
      if (top < 0 || bottom > h) {
        // A pending timer must not reverse scrolling that moved an already
        // visible field out of view. Still handle a real keyboard shrink.
        const previousTop = top + window.scrollY - anchorY;
        if (window.scrollY !== anchorY && previousTop >= -1 && previousTop + box.height <= h + 1) return;
        scrollBy({top:top < 0 ? top-8 : bottom-h+8, behavior:'instant'});
        anchorY = window.scrollY;
        // The browser may still be scrolling to the caret. Check once
        // after it settles unless the user has moved on.
        if (retry) timer = setTimeout(() => reveal(false), 96);
      }
    };
    timer = setTimeout(() => reveal(true), 50);
  };
  const resize = () => {
    const h = height();
    if (h < last && watching) follow();
    last = h;
  };
  document.addEventListener('focusin', follow);
  document.addEventListener('input', follow);
  addEventListener('resize', resize);
  view?.addEventListener('resize', resize);
  for (const name of ['pointerdown','touchmove','wheel','keydown']) addEventListener(name, cancel, {passive:true});
})();
function piMountFirstDraft(draft, valid, current, sameBrowser) {
  let lost;
  // Only an explicit click can open a replacement. Nothing is written
  // to storage, the URL, the clipboard or an API. The old page retains
  // its fields even if the new page cannot finish its own access checks.
  const checkDelay = () => {
    if (!current() || document.hidden || document.prerendering ||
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
        if (current() &&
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
          if (!sameBrowser(tab)) return stop();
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
  // Access can finish while the inline style is still in transit.
  // Capture it with the fields for recovery after a render failure.
  const draftStyle = document.querySelector('style[data-pi-welcome]');
  draft.hidden = false;
  // A pending module may never fire load or error. Offer the
  // existing, user-initiated handoff without interrupting typing.
  const slow = setTimeout(() => {
    draft.addEventListener('input', checkDelay);
    checkDelay();
  }, Math.max(2000, 8000 - performance.now()));
  return {
    offerRetry,
    clear() {
      draft.hidden = true;
      for (const field of draft.querySelectorAll('input,textarea')) field.value = '';
      lost?.();
    },
    detach() {
      clearTimeout(slow);
      draft.removeEventListener('input', checkDelay);
    },
    retainDraft(target, onLoss) {
      if (!current() || !valid() || !draft || draft.hidden ||
          draft.id !== 'pi-first-draft' || !target.isConnected) return false;
      const fields = [...draft.querySelectorAll('input,textarea')];
      if (fields.length !== 2 || fields.some(field => field.form) || !fields.some(field => field.value)) return false;
      if (draftStyle && !draftStyle.isConnected) target.append(draftStyle);
      target.append(draft);
      lost = onLoss;
      offerRetry();
      return true;
    },
  };
}`;

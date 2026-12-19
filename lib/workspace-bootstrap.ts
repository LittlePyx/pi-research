// HTML can arrive in pieces. A module may already have failed before
// the error listener exists. Resource timing reports a completed network
// error as an explicit zero status. A cached script can have zero transfer
// size, and browsers without responseStatus must use normal error events.
export const failedBootResource = `resource => {
  if (!resource.name.startsWith(location.origin + '/_next/static/chunks/') ||
      !new URL(resource.name).pathname.endsWith('.js')) return false;
  if (resource.responseStatus >= 400) return true;
  if (resource.responseStatus !== 0 || resource.transferSize !== 0 ||
      resource.decodedBodySize !== 0 || resource.deliveryType === 'cache') return false;
  if (document.readyState === 'complete') return true;
  if (resource.initiatorType !== 'script' || !(resource.responseEnd > 0) ||
      resource.encodedBodySize !== 0 || resource.workerStart !== 0) return false;
  if (![...document.scripts].some(s => s.type === 'module' && s.src === resource.name)) return false;
  return !performance.getEntriesByName(resource.name, 'resource').some(entry =>
    entry.decodedBodySize > 0 || (entry.responseStatus >= 200 && entry.responseStatus < 400));
}`;

/**
 * This fixed snippet runs from server-rendered HTML even when the client runtime
 * is unavailable. Never interpolate request, workspace or user content here.
 * Only a failed same-origin boot script can request one automatic retry.
 */
export const workspaceBootstrap = `(() => {
  const button = document.getElementById('pi-bootstrap-retry');
  if (!button) return;
  // A preload can start before the component waiting for it mounts.
  // Remember departures at the page level, including during that gap.
  if (!window.__piLeaving) {
    let leaving;
    window.__piLeaving = () => !!leaving && !leaving.defaultPrevented;
    const mark = event => { leaving = event; };
    addEventListener('beforeunload', mark);
    addEventListener('pagehide', mark);
    addEventListener('pageshow', event => { if (event.persisted) leaving = undefined; });
  }
  // Mobile browsers synthesize a click under the finger on release, even
  // if the original retry button has been unmounted during startup. The
  // touch still ends on its original node, possibly outside the document.
  addEventListener('touchstart', start => {
    const node = start.target;
    const retry = node?.closest?.('#pi-bootstrap-retry, #pi-session-retry, .pi-welcome-card .pi-list-delayed button');
    if (!retry || start.touches.length !== 1) return;
    const cleanup = new AbortController();
    const options = {once:true, signal:cleanup.signal};
    node.addEventListener('touchcancel', () => cleanup.abort(), options);
    node.addEventListener('touchend', end => {
      cleanup.abort();
      const point = end.changedTouches[0];
      if (end.cancelable && point && !end.touches.length &&
          (!retry.isConnected || !retry.contains(document.elementFromPoint(point.clientX,point.clientY)))) end.preventDefault();
    }, {...options, passive:false});
  }, {capture:true, passive:true});
  // A touch that starts on the preview can end after the workspace
  // arrives. Keep the link under the finger through the native click.
  // No synthetic clicks, URL rewriting or change to access checks.
  let releasePreview;
  addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    releasePreview?.();
    const link = event.target?.closest?.('.pi-wait-sample a.pi-welcome-demo');
    if (!link || !link.closest('.pi-welcome-heading')?.querySelector('.pi-workspace-slow')) return;
    const listeners = new AbortController();
    const options = {capture:true, signal:listeners.signal};
    let timer;
    const finish = () => {
      clearTimeout(timer);
      listeners.abort();
      releasePreview = undefined;
      delete window.__piPreviewPress;
      dispatchEvent(new Event('pi:preview-press'));
    };
    const settle = delay => { clearTimeout(timer); timer = setTimeout(finish, delay); };
    // Never leave the screen waiting for a suppressed click, a drag,
    // a context menu or the pointer being released outside the page.
    addEventListener('pointerup', e => { if (e.pointerId === event.pointerId) settle(450); }, options);
    addEventListener('pointermove', e => {
      if (e.pointerId === event.pointerId && e.pointerType === 'mouse' && !e.buttons && !timer) finish();
    }, options);
    // WebKit can complete a link drag without pointerup or pointercancel.
    addEventListener('dragend', finish, options);
    addEventListener('pointercancel', finish, options);
    releasePreview = finish;
    addEventListener('click', () => settle(0), options);
    addEventListener('blur', finish, {signal:listeners.signal});
    addEventListener('pagehide', finish, options);
    window.__piPreviewPress = link.closest('.pi-welcome-links') ? 'welcome' : 'opening';
    dispatchEvent(new Event('pi:preview-press'));
  }, true);
  // Some browsers keep CSS animation clocks paused while a module is
  // outstanding. Finish just the two visibility timers without changing
  // server-rendered markup before hydration.
  const reveal = (element, delay) => {
    if (!element || !element.getAnimations) return;
    setTimeout(() => {
      if (!element.isConnected) return;
      for (const animation of element.getAnimations()) {
        if (animation.animationName === 'pi-show-retry') animation.finish();
      }
    }, delay);
  };
  const sample = document.querySelector('.pi-wait-sample');
  // A fresh plain home already contains two public links. They need
  // neither a running entry script nor an identity to open in a new tab.
  // Keep the normal short delay on returns and deep links.
  let quick = false;
  try {
    quick = sample?.classList.contains('pi-welcome-links') &&
      window === window.top && location.pathname === '/' && !location.hash && !location.search &&
      !localStorage.getItem('pi-active-space') && !localStorage.getItem('pi-workspace-exit') &&
      !/(?:^|;\\s*)pi_workspace_(?:view|signed_out)=/.test(document.cookie) &&
      (!localStorage.getItem('pi-anonymous-workspace') || window.__piFirstVisit?.active());
  } catch { /* A storage restriction only disables the preview shortcut. */ }
  reveal(sample, quick ? 0 : 2500);
  reveal(button.closest('.pi-workspace-slow'), 8000);
  const editing = () => {
    const draft = document.getElementById('pi-first-draft');
    return draft && !draft.hidden && [...draft.querySelectorAll('input,textarea')].some(field =>
      field.value || field === document.activeElement);
  };
  button.addEventListener('click', event => {
    event.stopPropagation();
    if (editing() && !window.confirm('刷新会清空本页填写的内容。确认刷新？')) return;
    window.location.reload();
  });
  const localScript = value => {
    if (!value) return false;
    const url = new URL(value, location.href);
    return url.origin === location.origin && url.pathname.startsWith('/_next/static/chunks/') && url.pathname.endsWith('.js');
  };
  let failed = window.__piBootFailed === true, scheduled = false;
  // The parser has to finish first so a typed draft can be detected.
  // A missing entry must not wait for unrelated scripts or images to
  // finish. Never infer failure just because a download is slow.
  // Count time already spent following redirects for a failed startup
  // script. Never use timing to diagnose failure or skip the final edit check.
  const failureDelay = () => {
    let waited = 0;
    try {
      for (const entry of performance.getEntriesByType('resource')) {
        if (entry.redirectEnd > entry.redirectStart &&
            (entry.responseStatus === 404 || (failed && entry.responseStatus === undefined)) &&
            localScript(entry.name))
          waited = Math.max(waited, entry.redirectEnd - entry.redirectStart);
      }
    } catch { return 650; }
    return Math.max(160, 650 - waited);
  };
  const handleFailure = () => {
    if (scheduled || document.readyState === 'loading' || !button.isConnected || button.dataset.ready) return;
    // Module preloads can fail before this part of the document arrives.
    if (!failed && !performance.getEntriesByType('resource').some(${failedBootResource})) return;
    scheduled = true;
    window.__piBootFailed = true;
    setTimeout(() => {
      if (!button.isConnected || button.dataset.ready) return;
      const manual = () => {
        const heading = button.closest('.pi-welcome-heading');
        const slow = button.closest('.pi-workspace-slow');
        const typed = editing();
        if (heading && slow) {
          heading.querySelector('h1').textContent = '工作区未能载入';
          heading.querySelector('[role=status] p').textContent = typed
            ? '文字还在本页，尚未提交。' : '部分页面文件未载入，请检查网络后刷新。';
          slow.querySelector('p').textContent = typed
            ? '如需从头开始，请先复制要保留的文字。' : '刷新后会重新核对当前工作区。';
          if (typed) button.textContent = '放弃输入并刷新';
          reveal(slow, 0);
        }
        if (typed) window.__piFirstVisit?.offerRetry?.();
      };
      // A tab hidden or disconnected at the instant the module fails can
      // still recover on return. Recheck ownership of the screen and the
      // live fields before consuming the usual single reload allowance.
      let stopped = false, refreshing = false, recovery;
      const stop = () => {
        stopped = true;
        recovery?.abort();
      };
      const canResume = () => {
        if (stopped) return false;
        if (window.__piLeaving() || !button.isConnected || button.dataset.ready ||
            document.getElementById('pi-first-changed')?.hidden === false) stop();
        else if (editing()) { stop(); manual(); }
        else return !document.hidden && navigator.onLine;
        return false;
      };
      const resume = async () => {
        if (!canResume() || refreshing) return;
        while (deferred.size) {
          refreshing = true;
          const paths = [...deferred];
          deferred.clear();
          await Promise.all(paths.map(refresh));
          refreshing = false;
          if (!canResume()) return;
        }
        stop();
        try {
          const key = 'pi:bootstrap-reload-at';
          const now = Date.now();
          const last = Number(sessionStorage.getItem(key) || 0);
          if (!Number.isFinite(last) || now - last < 120000) return manual();
          sessionStorage.setItem(key, String(now));
          if (sessionStorage.getItem(key) !== String(now)) return manual();
        } catch { return manual(); }
        window.location.reload();
      };
      if ((document.hidden || !navigator.onLine) && !window.__piLeaving() && !editing()) {
        manual();
        recovery = new AbortController();
        const options = {signal: recovery.signal};
        document.addEventListener('visibilitychange', resume, options);
        addEventListener('online', resume, options);
        addEventListener('pagehide', stop, options);
      } else resume();
    }, failureDelay());
  };
  // WebKit may retain a rejected module preload across reloads, even
  // when the response was not cacheable. Revalidate the failed public
  // link only. No HTML, credentialed API or alternate script is fetched.
  const refreshed = new Set(), deferred = new Set();
  const refresh = async path => {
    try {
      await fetch(path, {method:'HEAD', cache:'reload', mode:'same-origin', referrerPolicy:'no-referrer',
        redirect:'error', signal:AbortSignal.timeout(1200)});
    } catch { /* The normal recovery is still available. */ }
  };
  const releasePreload = link => {
    if (typeof PerformanceResourceTiming !== 'undefined' && 'responseStatus' in PerformanceResourceTiming.prototype) return;
    const path = link.getAttribute('href');
    if (!path || !/^\\/_next\\/static\\/chunks\\/(?:workspace-shell|index)-[\\w-]{8}\\.js$/.test(path) ||
        refreshed.has(path) || refreshed.size >= 2) return;
    refreshed.add(path);
    if (!navigator.onLine) deferred.add(path);
    else void refresh(path);
  };
  const onError = event => {
    const el = event.target;
    // WebKit can omit both element events on a parse failure. Accept
    // only the browser's own error for the exact local runtime on this page.
    const parseFailure = el === window && event.isTrusted && event.error?.name === 'SyntaxError' &&
      event.filename?.startsWith(location.origin + '/_next/static/chunks/rolldown-runtime-') &&
      /\\/rolldown-runtime-[\\w-]{8}\\.js$/.test(event.filename) &&
      [...document.scripts].some(script => script.type === 'module' && script.src === event.filename);
    if (parseFailure || (el instanceof HTMLScriptElement && localScript(el.src)) ||
        (el instanceof HTMLLinkElement && el.rel === 'modulepreload' && localScript(el.href))) {
      if (el instanceof HTMLLinkElement) {
        // Firefox may report a redundant preload as failed while a slow
        // image is holding window.load. An independent module request
        // already delivered the bytes. Its own error event still counts.
        if (performance.getEntriesByName(el.href, 'resource').some(r =>
            r.initiatorType === 'script' && r.responseStatus === 200 && r.decodedBodySize > 0)) return;
        if (!window.__piLeaving()) releasePreload(el);
      }
      failed = true;
      window.__piBootFailed = true;
      handleFailure();
    }
  };
  // Some browsers report an empty or throwing module as loaded. The
  // first-visit script can finish checking it before or after this runs.
  addEventListener('pi:boot-error', () => {
    if (window.__piBootFailed !== true) return;
    failed = true;
    handleFailure();
  }, {once:true});
  addEventListener('error', onError, true);
  if (document.readyState === 'loading')
    document.addEventListener('readystatechange', handleFailure, {once:true});
  else handleFailure();
  addEventListener('load', () => {
    removeEventListener('error', onError, true);
    handleFailure();
  }, {once: true});
})();`;

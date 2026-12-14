/**
 * This fixed snippet runs from server-rendered HTML even when the client runtime
 * is unavailable. Never interpolate request, workspace or user content here.
 * Only a failed same-origin boot script can request one automatic retry.
 */
export const workspaceBootstrap = `(() => {
  const button = document.getElementById('pi-bootstrap-retry');
  if (!button) return;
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
  reveal(document.querySelector('.pi-wait-sample'), 2500);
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
  let failed = false;
  const onError = event => {
    if (event.target instanceof HTMLScriptElement && localScript(event.target.src)) failed = true;
  };
  addEventListener('error', onError, true);
  addEventListener('load', () => {
    removeEventListener('error', onError, true);
    if (!button.isConnected || button.dataset.ready) return;
    // Module preloads can fail before this part of the document arrives.
    if (!failed && !performance.getEntriesByType('resource').some(resource =>
      localScript(resource.name) && (resource.responseStatus >= 400 ||
      (resource.responseStatus === 0 && resource.transferSize === 0 && resource.decodedBodySize === 0)))) return;
    setTimeout(() => {
      if (!button.isConnected || button.dataset.ready || document.hidden || !navigator.onLine || editing()) return;
      try {
        const key = 'pi:bootstrap-reload-at';
        const now = Date.now();
        const last = Number(sessionStorage.getItem(key) || 0);
        if (!Number.isFinite(last) || now - last < 120000) return;
        sessionStorage.setItem(key, String(now));
        if (sessionStorage.getItem(key) !== String(now)) return;
      } catch { return; }
      window.location.reload();
    }, 1200);
  }, {once: true});
})();`;

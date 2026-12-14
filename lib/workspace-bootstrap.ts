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
  let failed = false, scheduled = false;
  // The parser has to finish first so a typed draft can be detected.
  // A missing entry must not wait for unrelated scripts or images to
  // finish. Never infer failure just because a download is slow.
  const handleFailure = () => {
    if (scheduled || document.readyState === 'loading' || !button.isConnected || button.dataset.ready) return;
    // Module preloads can fail before this part of the document arrives.
    if (!failed && !performance.getEntriesByType('resource').some(resource =>
      localScript(resource.name) && (resource.responseStatus >= 400 ||
      (document.readyState === 'complete' && resource.responseStatus === 0 && resource.transferSize === 0 && resource.decodedBodySize === 0)))) return;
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
            ? '刷新会清空本页文字，请先复制要保留的内容。' : '刷新后会重新核对当前工作区。';
          reveal(slow, 0);
        }
        if (typed) window.__piFirstVisit?.offerRetry?.();
      };
      if (editing() || document.hidden || !navigator.onLine) return manual();
      try {
        const key = 'pi:bootstrap-reload-at';
        const now = Date.now();
        const last = Number(sessionStorage.getItem(key) || 0);
        if (!Number.isFinite(last) || now - last < 120000) return manual();
        sessionStorage.setItem(key, String(now));
        if (sessionStorage.getItem(key) !== String(now)) return manual();
      } catch { return manual(); }
      window.location.reload();
    }, 650);
  };
  const onError = event => {
    const el = event.target;
    if ((el instanceof HTMLScriptElement && localScript(el.src)) ||
        (el instanceof HTMLLinkElement && el.rel === 'modulepreload' && localScript(el.href))) {
      failed = true;
      window.__piBootFailed = true;
      handleFailure();
    }
  };
  addEventListener('error', onError, true);
  if (document.readyState === 'loading')
    document.addEventListener('readystatechange', handleFailure, {once:true});
  else handleFailure();
  addEventListener('load', () => {
    removeEventListener('error', onError, true);
    handleFailure();
  }, {once: true});
})();`;

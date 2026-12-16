'use strict';

(() => {
  let enabled = false;
  let stopped = false;
  let scheduled;
  let pending = new Set();
  const selector = '[data-clearfeed-views]';
  const origin = location.origin;
  const compact = new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 });
  const exact = new Intl.NumberFormat();
  const icon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 20V12m7 8V4m7 16V8"/></svg>';
  function idOf(post) {
    return post.querySelector('[data-testid="User-Name"] a[href*="/status/"] time')?.closest('a')?.getAttribute('href')?.match(/\/status\/(\d+)/)?.[1];
  }
  function nativeCount(post) {
    return !!post.querySelector('a[href$="/analytics"]');
  }
  function scan() {
    scheduled = undefined;
    if (stopped) return;
    const ids = [];
    for (const post of Array.from(document.querySelectorAll('article[data-testid="tweet"]')).slice(0, 100)) {
      const id = idOf(post);
      const badge = post.querySelector(selector);
      const detail = location.pathname.match(/\/status\/(\d+)/)?.[1] === id;
      if (badge && (!enabled || !id || badge.dataset.clearfeedViews !== id || nativeCount(post) || detail)) badge.remove();
      if (enabled && id && !detail && !nativeCount(post)) ids.push(id);
    }
    pending = new Set(ids);
    if (ids.length) window.postMessage({ kind: 'clearfeed:read-views', ids }, origin);
  }
  function schedule() {
    if (!scheduled && !stopped) scheduled = setTimeout(scan, 220);
  }
  window.addEventListener('message', event => {
    if (stopped || !enabled || event.source !== window || event.origin !== origin || event.data?.kind !== 'clearfeed:loaded-views') return;
    const results = event.data.results;
    if (!Array.isArray(results) || results.length > 100) return;
    const counts = new Map(results.filter(row => row && pending.has(row.id) && typeof row.count === 'string' && /^\d{1,20}$/.test(row.count)).map(row => [row.id, row.count]));
    for (const post of document.querySelectorAll('article[data-testid="tweet"]')) {
      const id = idOf(post);
      if (!counts.has(id) || nativeCount(post) || location.pathname.match(/\/status\/(\d+)/)?.[1] === id) continue;
      const group = post.querySelector('[role="group"]:has([data-testid="reply"])');
      if (!group) continue;
      let badge = post.querySelector(selector);
      if (!badge) {
        badge = document.createElement('span');
        badge.dataset.clearfeedViews = id;
        badge.className = 'clearfeed-views';
        badge.innerHTML = icon + '<span></span>';
        group.append(badge);
      }
      const count = BigInt(counts.get(id));
      const label = `${exact.format(count)} views · Already loaded by X · Clearfeed`;
      if (badge.title !== label) {
        badge.title = label;
        badge.setAttribute('aria-label', label);
        badge.lastElementChild.textContent = compact.format(count);
      }
    }
  });
  const observer = new MutationObserver(records => {
    // Ignore our own additions/text updates to avoid a scan-feedback loop.
    if (records.some(record => !record.target.closest?.(selector) &&
        (record.type === 'attributes' || [...record.addedNodes, ...record.removedNodes].some(node => node.nodeType !== 1 || !node.matches(selector))))) schedule();
  });
  observer.observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['href', 'data-testid'] });
  const timer = setInterval(() => { if (enabled) schedule(); }, 5000);
  ClearfeedSettings.watch(prefs => { enabled = prefs.views; scan(); }, () => {
    stopped = true;
    clearInterval(timer);
    clearTimeout(scheduled);
    observer.disconnect();
    document.querySelectorAll(selector).forEach(node => node.remove());
  });
})();

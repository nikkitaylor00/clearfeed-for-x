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
  const clock = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
  const calendar = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  const icon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 20V12m7 8V4m7 16V8"/></svg>';
  function timestamp(post) {
    return post.querySelector('[data-testid="User-Name"] a[href*="/status/"] time');
  }
  function idOf(post) {
    return timestamp(post)?.closest('a')?.getAttribute('href')?.match(/\/status\/(\d+)/)?.[1];
  }
  function nativeCount(post) {
    return !!post.querySelector('a[href$="/analytics"]');
  }
  function clean(post) {
    post.querySelector('[data-clearfeed-view-line]')?.remove();
    post.querySelector(selector)?.remove();
    post.querySelector('[data-clearfeed-view-row]')?.removeAttribute('data-clearfeed-view-row');
  }
  function prepare(post, id, feed) {
    const group = post.querySelector('[role="group"]:has([data-testid="reply"])');
    if (!group) return;
    const source = timestamp(post)?.getAttribute('datetime');
    const date = source ? new Date(source) : undefined;
    const metadata = feed && date && Number.isFinite(date.getTime());
    const old = post.querySelector('[data-clearfeed-view-line]');
    if (!metadata) {
      if (old) clean(post);
      return { group, target: group, metadata: false };
    }
    if (post.querySelector(`${selector}:not([data-clearfeed-view-line] ${selector})`)) clean(post);
    let line = post.querySelector('[data-clearfeed-view-line]');
    if (!line) {
      line = document.createElement('span');
      line.dataset.clearfeedViewLine = id;
      line.className = 'clearfeed-view-line';
      const time = document.createElement('time');
      line.append(time);
      group.dataset.clearfeedViewRow = '';
      group.append(line);
    }
    // Match X's current light/dark text colors without changing its theme.
    line.style.color = getComputedStyle(timestamp(post).closest('a')).color;
    line.style.setProperty('--clearfeed-views-foreground', getComputedStyle(post.querySelector('[data-testid="tweetText"]') ?? post).color);
    const time = line.firstElementChild;
    if (time.dateTime !== source) {
      time.dateTime = source;
      time.textContent = `${clock.format(date)} · ${calendar.format(date)}`;
    }
    return { group, target: line, metadata: true };
  }
  function scan() {
    scheduled = undefined;
    if (stopped) return;
    const mode = ClearfeedFeedLayout.mode();
    document.documentElement?.setAttribute('data-clearfeed-view-layout', enabled ? mode : 'off');
    const ids = [];
    for (const post of Array.from(document.querySelectorAll('article[data-testid="tweet"]')).slice(0, 100)) {
      const id = idOf(post);
      const existing = post.querySelector(selector)?.dataset.clearfeedViews ?? post.querySelector('[data-clearfeed-view-line]')?.dataset.clearfeedViewLine;
      const feed = ClearfeedFeedLayout.includes(post, mode);
      const detail = !feed && location.pathname.match(/\/status\/(\d+)/)?.[1] === id;
      if (!enabled || !id || nativeCount(post) || detail) { clean(post); continue; }
      if (existing && existing !== id) clean(post);
      prepare(post, id, feed);
      ids.push(id);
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
      const feed = ClearfeedFeedLayout.includes(post);
      if (!counts.has(id) || nativeCount(post) || (!feed && location.pathname.match(/\/status\/(\d+)/)?.[1] === id)) continue;
      const layout = prepare(post, id, feed);
      if (!layout) continue;
      let badge = post.querySelector(selector);
      if (!badge) {
        badge = document.createElement('span');
        badge.dataset.clearfeedViews = id;
        badge.className = 'clearfeed-views';
        badge.innerHTML = layout.metadata ? '<span aria-hidden="true"> · </span><strong></strong><span> Views</span>' : icon + '<span></span>';
        layout.target.append(badge);
      }
      const count = BigInt(counts.get(id));
      const label = `${exact.format(count)} views · Already loaded by X · Clearfeed`;
      if (badge.title !== label) {
        badge.title = label;
        badge.setAttribute('aria-label', label);
        (layout.metadata ? badge.querySelector('strong') : badge.lastElementChild).textContent = layout.metadata && count < 10000n ? exact.format(count) : compact.format(count);
      }
    }
  });
  const ownSelector = `${selector}, [data-clearfeed-view-line]`;
  const observer = new MutationObserver(records => {
    // Ignore our own additions/text updates to avoid a scan-feedback loop.
    if (records.some(record => !record.target.closest?.(ownSelector) &&
        (record.type === 'attributes' || [...record.addedNodes, ...record.removedNodes].some(node => node.nodeType !== 1 || !node.matches(ownSelector))))) schedule();
  });
  observer.observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['href', 'data-testid', 'datetime'] });
  const timer = setInterval(() => { if (enabled) schedule(); }, 5000);
  window.addEventListener('popstate', schedule);
  window.navigation?.addEventListener('currententrychange', schedule);
  ClearfeedSettings.watch(prefs => { enabled = prefs.views; scan(); }, () => {
    stopped = true;
    clearInterval(timer);
    clearTimeout(scheduled);
    observer.disconnect();
    document.documentElement?.removeAttribute('data-clearfeed-view-layout');
    document.querySelectorAll('article[data-testid="tweet"]').forEach(clean);
  });
})();

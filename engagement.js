'use strict';

(() => {
  const origin = location.origin;
  const posts = 'article[data-testid="tweet"]';
  const badge = '[data-clearfeed-engagement]';
  const fields = {
    likes: '[data-testid="like"],[data-testid="unlike"]',
    replies: '[data-testid="reply"]',
    quotes: '[data-testid="quote"],a[href$="/quotes"]',
    reposts: '[data-testid="retweet"],[data-testid="unretweet"]',
  };
  const exact = new Intl.NumberFormat();
  const compact = new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 });
  let enabled = false;
  let scheduled;
  let pending = new Map();

  function identify(post) {
    return post?.querySelector('[data-testid="User-Name"] a[href*="/status/"] time')
      ?.closest('a')?.getAttribute('href')?.match(/\/status\/(\d+)/)?.[1];
  }

  function actionRow(post) {
    return Array.from(post.querySelectorAll('[role="group"]:has([data-testid="reply"])'))
      .find(row => row.closest(posts) === post && !row.closest('[data-testid="quoteTweet"]'));
  }

  function scan() {
    scheduled = undefined;
    const mode = ClearfeedFeedLayout.mode();
    const active = enabled && mode !== 'replies';
    document.documentElement?.toggleAttribute('data-clearfeed-engagement-enabled', active);
    pending = new Map();
    for (const post of Array.from(document.querySelectorAll(posts)).slice(0, 100)) {
      const id = identify(post);
      const row = active && id && ClearfeedFeedLayout.includes(post, mode) ? actionRow(post) : undefined;
      const old = post.querySelector(badge);
      if (old && (!row || old.parentElement !== row || old.dataset.clearfeedEngagement !== id)) old.remove();
      if (row) pending.set(post, id);
    }
    if (!active) document.querySelectorAll(badge).forEach(node => node.remove());
    if (pending.size) window.postMessage({ kind: 'clearfeed:read-engagement', ids: [...new Set(pending.values())] }, origin);
  }

  function schedule() {
    if (enabled && scheduled === undefined) scheduled = setTimeout(scan, 220);
  }

  window.addEventListener('message', event => {
    if (!enabled || event.source !== window || event.origin !== origin || event.data?.kind !== 'clearfeed:loaded-engagement') return;
    const results = event.data.results;
    if (!Array.isArray(results) || results.length > 100) return;
    const byId = new Map(results.filter(result => result && typeof result.id === 'string').map(result => [result.id, result.metrics]));
    for (const [post, id] of pending) {
      const row = actionRow(post);
      if (!post.isConnected || !ClearfeedFeedLayout.includes(post) || identify(post) !== id || !row) continue;
      const metrics = byId.get(id);
      const labels = [];
      const values = [];
      for (const [key, selector] of Object.entries(fields)) {
        const value = metrics?.[key];
        if (typeof value !== 'string' || !/^\d{1,20}$/.test(value)) continue;
        const native = row.querySelector(selector);
        if (native && /\p{Nd}/u.test(native.textContent)) continue;
        const count = BigInt(value);
        labels.push(`${exact.format(count)} ${key}`);
        values.push(`${compact.format(count)} ${key}`);
      }

      let node = row.querySelector(badge);
      if (!values.length) { node?.remove(); continue; }
      if (!node) {
        node = document.createElement('span');
        node.dataset.clearfeedEngagement = id;
        row.append(node);
      }
      const label = labels.join(' · ');
      if (node.title !== label) {
        node.title = label;
        node.setAttribute('aria-label', label);
        node.textContent = values.join(' · ');
      }
    }
  });

  new MutationObserver(records => {
    if (records.some(record => !record.target.closest?.(badge) &&
        (record.type !== 'childList' || [...record.addedNodes, ...record.removedNodes].some(node => !node.matches?.(badge))))) {
      // Clear recycled rows before waiting for the next batch.
      for (const node of document.querySelectorAll(badge)) {
        if (identify(node.closest(posts)) !== node.dataset.clearfeedEngagement) node.remove();
      }
      schedule();
    }
  }).observe(document, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['href', 'data-testid'] });
  window.addEventListener('popstate', schedule);
  window.navigation?.addEventListener('currententrychange', schedule);
  setInterval(schedule, 5000);
  ClearfeedSettings.watch(prefs => {
    if (enabled === prefs.engagement) return;
    enabled = prefs.engagement;
    clearTimeout(scheduled);
    scan();
  }, () => {});
})();

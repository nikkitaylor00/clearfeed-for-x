'use strict';
(() => {
  const key = 'clearfeedAnalytics';
  const labels = ['Impressions', 'Engagement rate', 'Engagements', 'Profile visits', 'Replies', 'Likes', 'Reposts', 'Bookmarks'];
  const valuePattern = /^\d[\d.,\u00a0\u202f ]*(?:[KMBT]|%)?$/;
  const valid = s => s && /^\w{1,15}$/.test(s.account) && Number.isFinite(s.capturedAt) &&
    Array.isArray(s.metrics) && s.metrics.length <= 8 && s.metrics.every(m => labels.includes(m.label) && typeof m.value === 'string' && m.value.length < 24 && valuePattern.test(m.value));
  if (location.protocol === 'chrome-extension:') {
    const grid = document.getElementById('analytics-metrics');
    const updated = document.getElementById('analytics-updated');
    const clear = document.getElementById('analytics-clear');
    const error = document.getElementById('analytics-error');
    ClearfeedSettings.watch(values => {
      const snapshot = values[key];
      grid.replaceChildren();
      clear.disabled = !valid(snapshot);
      if (!valid(snapshot)) { updated.textContent = 'Open X analytics once to save a quick view.'; return; }
      updated.textContent = `@${snapshot.account} · Saved ${new Date(snapshot.capturedAt).toLocaleString()}`;
      for (const metric of snapshot.metrics) {
        const card = document.createElement('div'); card.className = 'analytics-metric';
        const label = document.createElement('span'); label.textContent = metric.label;
        const value = document.createElement('strong'); value.textContent = metric.value;
        card.append(label, value); grid.append(card);
      }
    }, () => { error.hidden = false; error.textContent = 'Could not load the quick view. Reopen Clearfeed to retry.'; }, { [key]: null });
    clear.onclick = () => chrome.storage.local.remove(key).catch(() => { error.hidden = false; error.textContent = 'Could not clear the quick view.'; });
    return;
  }
  let enabled = false;
  let timer;
  let revision = 0;
  let last = '';
  let pending = Promise.resolve();
  function capture() {
    timer = undefined;
    if (!enabled || location.pathname !== '/i/account_analytics' || document.hidden) return;
    const selected = document.querySelector('main [role="tab"][aria-selected="true"]');
    if (selected?.textContent.trim() !== 'Overview') return;
    const account = document.querySelector('a[data-testid="AppTabBar_Profile_Link"]')?.getAttribute('href')?.match(/^\/([a-zA-Z0-9_]{1,15})$/)?.[1];
    if (!account) return;
    const found = new Map();
    for (const button of document.querySelectorAll('main button, main [role="button"]')) {
      if (!button.getClientRects().length) continue;
      const lines = button.innerText.split('\n').map(s => s.trim()).filter(Boolean);
      const [label, value] = lines;
      if (labels.includes(label) && value && value.length < 24 && valuePattern.test(value)) found.set(label, value);
    }
    const metrics = labels.filter(label => found.has(label)).map(label => ({ label, value: found.get(label) }));
    if (metrics.length < 3) return; // Never turn a loading/upgrade screen into fake metrics.
    const signature = JSON.stringify({ account, metrics });
    if (signature === last) return;
    last = signature;
    const snapshot = { account, metrics, capturedAt: Date.now() };
    const generation = revision;
    pending = pending.catch(() => {}).then(() => {
      if (enabled && revision === generation) return chrome.storage.local.set({ [key]: snapshot });
    }).catch(() => { last = ''; });
  }
  function schedule() {
    clearTimeout(timer);
    if (enabled && location.pathname === '/i/account_analytics') timer = setTimeout(capture, 750);
  }
  const observer = new MutationObserver(schedule);
  observer.observe(document, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['aria-selected'] });
  window.addEventListener('popstate', schedule);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) schedule(); });
  ClearfeedSettings.watch(values => {
    enabled = values.analyticsPreview;
    revision++;
    last = '';
    if (enabled) schedule();
    else {
      clearTimeout(timer);
      pending = pending.catch(() => {}).then(() => chrome.storage.local.remove(key)).catch(() => {});
    }
  }, () => { enabled = false; clearTimeout(timer); observer.disconnect(); }, { analyticsPreview: true });
})();

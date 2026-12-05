/* Snoozes mask post contents while preserving X's measured timeline geometry. */
'use strict';
(() => {
  const key = 'clearfeedSnooze';
  const defaults = { enabled: false, duration: '24', rules: [] };
  const categories = [
    ['politics', 'Politics', ['politics', 'political', 'election', 'elections', 'president', 'senate', 'congress', 'parliament', 'republican', 'democrat', 'government']],
    ['sports', 'Sports', ['sports', 'football', 'soccer', 'basketball', 'baseball', 'tennis', 'nba', 'nfl', 'nhl', 'mlb', 'formula 1']],
    ['business', 'Business & Finance', ['business', 'finance', 'stocks', 'stock market', 'investing', 'earnings', 'nasdaq', 'wall street', 'economy', 'venture capital']],
    ['science', 'Science & Technology', ['science', 'technology', 'scientific', 'nasa', 'spacex', 'iphone', 'android', 'macos', 'software', 'coding', 'semiconductor']],
    ['entertainment', 'Entertainment & Arts', ['entertainment', 'music', 'movie', 'movies', 'cinema', 'hollywood', 'netflix', 'celebrity', 'celebrities', 'oscars', 'grammys', 'theater', 'art', 'arts']],
    ['ai', 'Artificial Intelligence', ['artificial intelligence', 'ai', 'llm', 'llms', 'chatgpt', 'openai', 'claude', 'gemini', 'midjourney', 'generative ai']],
    ['gaming', 'Gaming', ['gaming', 'video game', 'video games', 'videogame', 'xbox', 'playstation', 'nintendo', 'fortnite', 'minecraft']],
    ['crypto', 'Crypto', ['crypto', 'cryptocurrency', 'bitcoin', 'ethereum', 'btc', 'web3', 'nft', 'solana']],
    ['videos', 'Videos', []]
  ];
  const normalize = text => text.normalize('NFKC').toLowerCase().trim();
  function expression(text) {
    const escaped = normalize(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp('(^|[^\\p{L}\\p{N}_])' + escaped + '($|[^\\p{L}\\p{N}_])', 'u');
  }
  const patterns = new Map(categories.map(([id, , terms]) => [id, terms.map(expression)]));
  let state = { ...defaults };
  let ready = false;
  let expiration;
  let refreshPage = () => {};
  let refreshMenu = () => {};
  const dialog = document.getElementById('snooze-dialog');
  let requested = false;
  let draft = [];
  let dirty = false;
  const menu = location.protocol === 'chrome-extension:';
  function currentContext() {
    try { return Boolean(chrome.runtime.id); } catch { return false; }
  }
  function activeRules() {
    return state.rules.filter(rule => rule.until === null || rule.until > Date.now());
  }
  function readState(value) {
    const rules = Array.isArray(value?.rules) ? value.rules.filter(rule => rule &&
      typeof rule.id === 'string' && typeof rule.label === 'string' && rule.label.trim().length > 0 && rule.label.length <= 80 &&
      (categories.some(([id]) => id === rule.id) || rule.id.startsWith('custom:')) &&
      (rule.until === null || (Number.isFinite(rule.until) && rule.until > 0))) : [];
    return { ...defaults, ...value, enabled: value?.enabled === true, rules };
  }
  async function save(patch) {
    const stored = await chrome.storage.local.get(key);
    await chrome.storage.local.set({ [key]: { ...readState(stored[key]), ...patch } });
  }
  function update(value) {
    state = readState(value);
    ready = true;
    clearTimeout(expiration);
    const next = activeRules().map(rule => rule.until).filter(until => until !== null);
    if (next.length) expiration = setTimeout(() => update(state), Math.min(Math.max(1, Math.min(...next) - Date.now() + 20), 86400000));
    refreshPage();
    refreshMenu();
    if (dialog?.open && !dirty) renderChoices();
    if (menu && requested && ready) { requested = false; chrome.storage.session.remove('clearfeedOpenSnooze').catch(() => {}); openTopics(); }
  }
  function renderChoices() {
    draft = categories.map(([id, label]) => ({ id, label }));
    for (const rule of state.rules) if (rule.id.startsWith('custom:')) draft.push({ id: rule.id, label: rule.label });
    const selected = new Set(activeRules().map(rule => rule.id));
    const list = document.querySelector('#topic-list');
    list.replaceChildren();
    for (const item of draft) addChoice(item, selected.has(item.id));
    document.querySelector('#snooze-duration').value = ['24', '72', '168', '720', 'forever'].includes(state.duration) ? state.duration : '24';
    updateSubmit();
  }
  function addChoice(item, checked) {
    const row = document.createElement('label');
    row.className = 'topic';
    const text = document.createElement('span');
    text.textContent = item.label;
    const rule = activeRules().find(rule => rule.id === item.id);
    if (rule) {
      const detail = document.createElement('small');
      detail.textContent = rule.until === null ? 'Until you resume' : 'Until ' + new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(rule.until);
      text.append(detail);
    }
    const toggle = document.createElement('input');
    toggle.type = 'checkbox';
    toggle.dataset.topic = item.id;
    toggle.checked = checked;
    toggle.setAttribute('role', 'switch');
    toggle.setAttribute('aria-label', item.label);
    toggle.onchange = () => { dirty = true; updateSubmit(); };
    row.append(text, toggle);
    document.querySelector('#topic-list').append(row);
  }
  function updateSubmit() {
    const count = document.querySelectorAll('[data-topic]:checked').length;
    document.querySelector('#apply-snooze').textContent = count ? `Snooze ${count} topic${count === 1 ? '' : 's'}` : 'Resume all topics';
  }
  async function openTopics() {
    if (!ready || !currentContext()) return;
    if (menu) {
      dirty = false;
      renderChoices();
      document.getElementById('snooze-error').hidden = true;
      if (!dialog.open) dialog.showModal();
      return;
    }
    try {
      const result = await chrome.runtime.sendMessage({ kind: 'clearfeed:open-snooze' });
      const launcher = document.getElementById('clearfeed-snooze-topics');
      if (launcher) launcher.textContent = result?.ok ? 'Snooze topics' : 'Open topics in Clearfeed’s toolbar menu';
    } catch {
      const launcher = document.getElementById('clearfeed-snooze-topics');
      if (launcher) launcher.textContent = 'Refresh X to manage snoozes';
    }
  }
  if (menu) {
    document.querySelector('#close-snooze').onclick = () => dialog.close();
    document.querySelector('#snooze-duration').onchange = () => { dirty = true; };
    document.querySelector('#custom-topic-form').onsubmit = event => {
      event.preventDefault();
      const input = document.querySelector('#custom-topic');
      const label = input.value.normalize('NFKC').trim();
      if (!label) return;
      const id = 'custom:' + normalize(label);
      const existing = [...document.querySelectorAll('[data-topic]')].find(toggle => toggle.dataset.topic === id);
      if (existing) existing.checked = true;
      else { const item = { id, label }; draft.push(item); addChoice(item, true); }
      input.value = '';
      dirty = true;
      updateSubmit();
    };
    document.querySelector('#apply-snooze').onclick = async () => {
      const button = document.querySelector('#apply-snooze');
      button.disabled = true;
      const error = document.querySelector('#snooze-error');
      error.hidden = true;
      try {
        const duration = document.querySelector('#snooze-duration').value;
        const until = duration === 'forever' ? null : Date.now() + Number(duration) * 3600000;
        const selected = new Set([...document.querySelectorAll('[data-topic]:checked')].map(toggle => toggle.dataset.topic));
        const rules = draft.filter(item => selected.has(item.id)).map(item => ({ ...item, until }));
        await save({ enabled: rules.length > 0, duration, rules });
        dialog.close();
      } catch { error.textContent = 'Could not save snoozes. Refresh X or reopen Clearfeed and try again.'; error.hidden = false; }
      finally { button.disabled = false; }
    };
  }
  if (menu) {
    const format = new Intl.NumberFormat();
    let tabId;
    function renderTabCount(count) {
      for (const id of ['snooze-count', 'snooze-dialog-count']) {
        document.getElementById(id).value = Number.isSafeInteger(count) ? format.format(count) : '—';
      }
    }
    ClearfeedSettings.watch(values => {
      const count = values[CLEARFEED_SNOOZE_ACTIVITY_KEY].total;
      for (const id of ['snooze-all-time', 'snooze-dialog-all-time']) document.getElementById(id).value = format.format(count);
    }, () => { document.getElementById('snooze-summary').textContent = 'Could not load the Snooze count.'; }, { [CLEARFEED_SNOOZE_ACTIVITY_KEY]: { total: 0 } });
    chrome.runtime.onMessage.addListener((message, sender) => {
      if (message?.kind === 'clearfeed:snooze-activity' && sender.id === chrome.runtime.id && sender.tab?.id === tabId) renderTabCount(message.count);
    });
    (async () => {
      try {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (!ClearfeedSettings.isX(tab?.url)) return;
        tabId = tab.id;
        const response = await chrome.tabs.sendMessage(tabId, { kind: 'clearfeed:snooze-status' }, { frameId: 0 });
        renderTabCount(response?.count);
      } catch { renderTabCount(); }
    })();
  }
  if (menu) {
    const toggle = document.getElementById('snooze-enabled');
    const summary = document.getElementById('snooze-summary');
    document.getElementById('snooze-topics').onclick = openTopics;
    refreshMenu = () => {
      toggle.disabled = !ready;
      document.getElementById('snooze-topics').disabled = !ready;
      toggle.checked = state.enabled;
      const count = activeRules().length;
      summary.textContent = !state.enabled ? 'Off · saved snoozes are kept' : count ? `${count} topic${count === 1 ? '' : 's'} snoozed` : 'Choose topics to snooze';
    };
    toggle.onchange = async () => {
      try { await save({ enabled: toggle.checked }); }
      catch { refreshMenu(); summary.textContent = 'Could not save. Try reopening Clearfeed.'; }
    };
  } else if (!menu) {
    const revealed = new WeakMap();
    const countedIds = new Set();
    const countedNodes = new WeakMap();
    let count = 0;
    let savedCount = 0;
    let reporting = false;
    let retry;
    function recordCover(post, signature) {
      const link = post.querySelector('[data-testid="User-Name"] a[href*="/status/"], a[href$="/analytics"]');
      const id = link?.getAttribute('href')?.match(/\/status\/(\d+)(?:[/?#]|$)/)?.[1];
      const previous = countedNodes.get(post);
      if (id) {
        const alreadyCounted = countedIds.has(id) || (previous?.id === null && previous.signature === signature);
        countedIds.add(id);
        countedNodes.set(post, { id, signature });
        if (alreadyCounted) return;
      } else {
        if (previous?.signature === signature) return;
        countedNodes.set(post, { id: null, signature });
      }
      count++;
    }
    async function report() {
      if (reporting || count === savedCount || !currentContext()) return;
      reporting = true;
      const reportedCount = count;
      try {
        const result = await chrome.runtime.sendMessage({ kind: 'clearfeed:snooze-activity', count: reportedCount, savedCount });
        if (result?.ok) savedCount = reportedCount;
      } catch { /* Retry unacknowledged counts while this document remains active. */ }
      finally {
        reporting = false;
        clearTimeout(retry);
        if (count > savedCount && currentContext()) retry = setTimeout(report, 1000);
      }
    }
    chrome.runtime.onMessage.addListener((message, sender, reply) => {
      if (sender.id === chrome.runtime.id && message?.kind === 'clearfeed:snooze-status') reply({ count });
    });
    let observer;
    let queued;
    function restore(post) {
      post.removeAttribute('data-clearfeed-snoozed');
      post.querySelector(':scope > .clearfeed-snooze-cover')?.remove();
    }
    function scan() {
      queued = undefined;
      observer.disconnect();
      if (!currentContext()) {
        clearTimeout(expiration);
        clearTimeout(retry);
        document.querySelectorAll('[data-clearfeed-snoozed]').forEach(restore);
        document.getElementById('clearfeed-snooze-topics')?.remove();
        return;
      }
      const rules = state.enabled ? activeRules() : [];
      let launcher = document.getElementById('clearfeed-snooze-topics');
      if (state.enabled && !launcher) {
        launcher = document.createElement('button');
        launcher.id = 'clearfeed-snooze-topics';
        launcher.textContent = 'Snooze topics';
        launcher.onclick = openTopics;
        document.documentElement.append(launcher);
      } else if (!state.enabled) launcher?.remove();
      const posts = document.querySelectorAll('article[data-testid="tweet"], [data-clearfeed-snoozed]');
      for (const post of posts) {
        const text = normalize(post.querySelector('[data-testid="tweetText"]')?.textContent || '');
        const video = Boolean(post.querySelector('video, [data-testid="videoPlayer"]'));
        const signature = text + ':' + video;
        const rule = rules.find(rule => rule.id === 'videos' ? video :
          (patterns.get(rule.id) || [expression(rule.label)]).some(pattern => pattern.test(text)));
        if (!rule || revealed.get(post) === signature || post.closest('[data-clearfeed-hidden]')) { restore(post); continue; }
        let cover = post.querySelector(':scope > .clearfeed-snooze-cover');
        if (!cover) {
          cover = document.createElement('div');
          cover.className = 'clearfeed-snooze-cover';
          cover.addEventListener('click', event => event.stopPropagation());
          const label = document.createElement('span');
          const show = document.createElement('button');
          show.textContent = 'Show this post';
          const manage = document.createElement('button');
          manage.textContent = 'Manage topics';
          manage.onclick = openTopics;
          cover.append(label, show, manage);
          post.append(cover);
        }
        cover.querySelector('button').onclick = () => { revealed.set(post, signature); restore(post); };
        const label = cover.querySelector('span');
        const title = rule.label + ' snoozed';
        if (label.textContent !== title) label.textContent = title;
        const background = getComputedStyle(document.body || document.documentElement).backgroundColor;
        cover.style.backgroundColor = background === 'rgba(0, 0, 0, 0)' ? (matchMedia('(prefers-color-scheme: dark)').matches ? '#000' : '#fff') : background;
        post.setAttribute('data-clearfeed-snoozed', rule.id);
        recordCover(post, signature);
        post.querySelectorAll('video').forEach(video => video.pause());
      }
      report();
      if (state.enabled) observer.observe(document, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['data-testid', 'href'] });
    }
    observer = new MutationObserver(() => { if (!queued) queued = setTimeout(scan, 100); });
    refreshPage = scan;
    document.addEventListener('play', event => {
      if (event.target instanceof HTMLMediaElement && event.target.closest('[data-clearfeed-snoozed]')) event.target.pause();
    }, true);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) update(state); });
    window.addEventListener('pageshow', () => update(state));
  }
  if (menu) {
    const consumeRequest = async () => {
      if (!chrome.extension.getViews({type:'popup'}).includes(window)) return;
      const stored = await chrome.storage.session.get('clearfeedOpenSnooze');
      if (stored.clearfeedOpenSnooze) {
        requested = true;
        if (ready) { requested = false; await chrome.storage.session.remove('clearfeedOpenSnooze'); openTopics(); }
      }
    };
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'session' && changes.clearfeedOpenSnooze?.newValue) consumeRequest().catch(() => {});
    });
    consumeRequest().catch(() => {});
  }
  if (menu) ClearfeedSettings.watch(values => { document.documentElement.dataset.theme = values.theme; }, () => {});
  ClearfeedSettings.watch(values => update(values[key]), () => {
    const error = document.getElementById('snooze-summary');
    if (menu && error) { error.hidden = false; error.textContent = 'Could not load snoozes. Reopen Clearfeed to retry.'; }
  }, { [key]: defaults });
})();

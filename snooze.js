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
  let dialog;
  let shadow;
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
  }
  function renderChoices() {
    draft = categories.map(([id, label]) => ({ id, label }));
    for (const rule of state.rules) if (rule.id.startsWith('custom:')) draft.push({ id: rule.id, label: rule.label });
    const selected = new Set(activeRules().map(rule => rule.id));
    const list = shadow.querySelector('#topic-list');
    list.replaceChildren();
    for (const item of draft) addChoice(item, selected.has(item.id));
    shadow.querySelector('#snooze-duration').value = ['24', '72', '168', '720', 'forever'].includes(state.duration) ? state.duration : '24';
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
    shadow.querySelector('#topic-list').append(row);
  }
  function updateSubmit() {
    const count = shadow.querySelectorAll('[data-topic]:checked').length;
    shadow.querySelector('#apply-snooze').textContent = count ? `Snooze ${count} topic${count === 1 ? '' : 's'}` : 'Resume all topics';
  }
  function openTopics() {
    if (!ready || !currentContext()) return;
    if (!dialog) {
      const host = document.createElement('div');
      host.id = 'clearfeed-topics-dialog';
      shadow = host.attachShadow({ mode: 'open' });
      const sheet = document.createElement('link');
      sheet.rel = 'stylesheet';
      sheet.href = chrome.runtime.getURL('snooze.css');
      shadow.append(sheet);
      dialog = document.createElement('dialog');
      dialog.setAttribute('aria-labelledby', 'snooze-title');
      dialog.innerHTML = `<header><div><h1 id="snooze-title">Snooze Topics</h1><p>Take a break from selected topics.</p></div><button id="close-snooze" aria-label="Close Snooze Topics">×</button></header><div class="body"><label class="duration" for="snooze-duration">Snooze for<select id="snooze-duration"><option value="24">24 hours</option><option value="72">3 days</option><option value="168">7 days</option><option value="720">30 days</option><option value="forever">Until I resume</option></select></label><div id="topic-list"></div><form id="custom-topic-form"><label for="custom-topic">Custom topic</label><div class="custom-row"><input id="custom-topic" maxlength="80" placeholder="A word, phrase or #hashtag" required><button>Add</button></div></form><p class="hint">Matches words and hashtags in loaded posts. Categories use English keywords and may miss some posts. Videos matches video players.</p></div><footer><p id="snooze-error" role="alert" hidden></p><button id="apply-snooze" class="primary">Snooze topics</button></footer>`;
      shadow.append(dialog);
      document.documentElement.append(host);
      shadow.querySelector('#close-snooze').onclick = () => dialog.close();
      shadow.querySelector('#snooze-duration').onchange = () => { dirty = true; };
      shadow.querySelector('#custom-topic-form').onsubmit = event => {
        event.preventDefault();
        const input = shadow.querySelector('#custom-topic');
        const label = input.value.normalize('NFKC').trim();
        if (!label) return;
        const id = 'custom:' + normalize(label);
        const existing = [...shadow.querySelectorAll('[data-topic]')].find(toggle => toggle.dataset.topic === id);
        if (existing) existing.checked = true;
        else { const item = { id, label }; draft.push(item); addChoice(item, true); }
        input.value = '';
        dirty = true;
        updateSubmit();
      };
      shadow.querySelector('#apply-snooze').onclick = async () => {
        const button = shadow.querySelector('#apply-snooze');
        button.disabled = true;
        const error = shadow.querySelector('#snooze-error');
        error.hidden = true;
        try {
          const duration = shadow.querySelector('#snooze-duration').value;
          const until = duration === 'forever' ? null : Date.now() + Number(duration) * 3600000;
          const selected = new Set([...shadow.querySelectorAll('[data-topic]:checked')].map(toggle => toggle.dataset.topic));
          const rules = draft.filter(item => selected.has(item.id)).map(item => ({ ...item, until }));
          await save({ enabled: rules.length > 0, duration, rules });
          dialog.close();
        } catch { error.textContent = 'Could not save snoozes. Refresh X or reopen Clearfeed and try again.'; error.hidden = false; }
        finally { button.disabled = false; }
      };
    }
    dirty = false;
    renderChoices();
    shadow.querySelector('#snooze-error').hidden = true;
    if (!dialog.open) dialog.showModal();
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
  } else {
    const revealed = new WeakMap();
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
        document.querySelectorAll('[data-clearfeed-snoozed]').forEach(restore);
        document.getElementById('clearfeed-snooze-topics')?.remove();
        dialog?.close();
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
        post.querySelectorAll('video').forEach(video => video.pause());
      }
      if (state.enabled) observer.observe(document, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['data-testid'] });
    }
    observer = new MutationObserver(() => { if (!queued) queued = setTimeout(scan, 100); });
    refreshPage = scan;
    document.addEventListener('play', event => {
      if (event.target instanceof HTMLMediaElement && event.target.closest('[data-clearfeed-snoozed]')) event.target.pause();
    }, true);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) update(state); });
    window.addEventListener('pageshow', () => update(state));
  }
  ClearfeedSettings.watch(values => update(values[key]), () => {
    if (menu) document.getElementById('snooze-summary').textContent = 'Could not load snoozes. Reopen Clearfeed to retry.';
  }, { [key]: defaults });
})();

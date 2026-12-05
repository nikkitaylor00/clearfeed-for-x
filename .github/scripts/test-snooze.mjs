import assert from 'node:assert/strict';
const poll = { polling: 100, timeout: 10000 };
const fixture = `<!doctype html><html><body style="background:white"><main style="position:relative;height:2200px">
${[
  ['politics', 'Election results and government policy'],
  ['ai', 'New artificial intelligence and AI models'],
  ['neutral', 'Repairing a chair in the workshop'],
  ['custom', 'Learning C++ with friends'],
  ['video', 'A beautiful morning <span data-testid="videoPlayer"></span>']
].map(([id, text], index) => `<div data-testid="cellInnerDiv" style="position:absolute;top:${index * 240}px;width:500px;height:220px"><article id="${id}" data-testid="tweet" style="height:220px"><div data-testid="User-Name"><a href="/fixture/status/${1000 + index}"><time>Now</time></a></div><p data-testid="tweetText">${text}</p></article></div>`).join('')}
</main></body></html>`;
async function openFeed(browser) {
  const page = await browser.newPage();
  await page.setRequestInterception(true);
  page.on('request', request => request.url().startsWith('chrome-extension://') ? request.continue() : request.isNavigationRequest() ? request.respond({ status: 200, contentType: 'text/html', body: fixture }) : request.abort());
  await page.goto('https://x.com/home');
  return page;
}
async function openMenu(browser, id) {
  const page = await browser.newPage();
  await page.setViewport({width:358,height:600});
  await page.goto(`chrome-extension://${id}/popup.html`);
  await page.bringToFront();
  await page.waitForSelector('#snooze-enabled:enabled');
  return page;
}
async function openDialog(menu) {
  await menu.bringToFront();
  await menu.click('#snooze-topics');
  await menu.waitForFunction(() => { const dialog = document.querySelector('#snooze-dialog'); return dialog?.open && getComputedStyle(dialog).borderRadius === '18px'; }, poll);
}
async function choose(menu, ids, duration) {
  await menu.evaluate(({ ids, duration }) => {
    const shadow = document;
    for (const checkbox of shadow.querySelectorAll('[data-topic]')) {
      if (checkbox.checked !== ids.includes(checkbox.dataset.topic)) checkbox.click();
    }
    const select = shadow.querySelector('#snooze-duration');
    select.value = duration;
    select.dispatchEvent(new Event('change'));
    shadow.querySelector('#apply-snooze').click();
  }, { ids, duration });
  await menu.waitForFunction(() => !document.querySelector('#snooze-dialog').open, poll);
}
async function snoozeTotal(menu, expected) {
  await menu.waitForFunction(expected => document.querySelector('#snooze-all-time').value === String(expected) && document.querySelector('#snooze-dialog-all-time').value === String(expected), poll, expected);
}
async function masked(page, id, expected) {
  await page.bringToFront();
  await page.waitForFunction(({ id, expected }) => Boolean(document.getElementById(id).querySelector('.clearfeed-snooze-cover')) === expected, poll, { id, expected });
}
export async function testSnooze(browser, id) {
  const feed = await openFeed(browser);
  const menu = await openMenu(browser, id);
  assert.equal(await menu.$eval('#snooze-enabled', input => input.checked), false);
  assert.equal(await feed.$('[data-clearfeed-snoozed]'), null);
  const heights = await feed.$$eval('article', posts => posts.map(post => post.getBoundingClientRect().height));
  await openDialog(menu);
  assert.equal(await menu.evaluate(() => document.querySelectorAll('[data-topic]').length), 9);
  const windowCount = await menu.evaluate(async () => (await chrome.windows.getAll()).length);
  for (const theme of ['light', 'dark']) {
    await menu.evaluate(theme => chrome.storage.local.set({theme}), theme);
    await menu.waitForFunction(theme => document.documentElement.dataset.theme === theme, poll, theme);
    assert.ok(await menu.evaluate(() => {
      const dialog = document.querySelector('#snooze-dialog');
      const rect = dialog.getBoundingClientRect();
      return getComputedStyle(dialog).backgroundColor === getComputedStyle(document.querySelector('.panel')).backgroundColor && rect.bottom <= innerHeight && dialog.scrollHeight <= dialog.clientHeight + 1;
    }));
  }
  await menu.evaluate(() => chrome.storage.local.set({theme:'system'}));
  assert.equal(await menu.evaluate(async () => (await chrome.windows.getAll()).length), windowCount);
  assert.equal((await browser.targets()).filter(target => target.url().endsWith('/snooze.html')).length, 0);
  console.log('Snooze stays inside the original compact menu, fits at 358 × 600, matches light/dark themes and opens no separate window.');
  await choose(menu, ['politics', 'ai'], '720');
  await masked(feed, 'politics', true);
  await masked(feed, 'ai', true);
  await masked(feed, 'neutral', false);
  await masked(feed, 'video', false);
  await snoozeTotal(menu, 2);
  await feed.$eval('#politics', post => { const clone = post.cloneNode(true); clone.querySelector('.clearfeed-snooze-cover')?.remove(); clone.removeAttribute('data-clearfeed-snoozed'); post.replaceWith(clone); });
  await masked(feed, 'politics', true);
  await snoozeTotal(menu, 2);
  assert.equal(await feed.$eval('#ai [data-testid="tweetText"]', element => getComputedStyle(element).visibility), 'hidden');
  assert.deepEqual(await feed.$$eval('article', posts => posts.map(post => post.getBoundingClientRect().height)), heights);
  await feed.evaluate(() => window.scrollTo(0, 500));
  const scroll = await feed.evaluate(() => scrollY);
  await menu.bringToFront();
  const rules = await menu.evaluate(async () => (await chrome.storage.local.get('clearfeedSnooze')).clearfeedSnooze.rules);
  assert.equal(rules.length, 2);
  assert.ok(Math.abs(rules[0].until - Date.now() - 720 * 3600000) < 15000);
  await menu.click('#snooze-enabled');
  await masked(feed, 'ai', false);
  assert.equal(await feed.evaluate(() => scrollY), scroll);
  assert.equal(await feed.$eval('#ai [data-testid="tweetText"]', element => getComputedStyle(element).visibility), 'visible');
  await menu.bringToFront();
  await menu.click('#snooze-enabled');
  await masked(feed, 'ai', true);
  await snoozeTotal(menu, 2);
  await feed.$eval('#ai', post => { post.addEventListener('click', () => { post.dataset.unexpectedClick = 'true'; }); });
  await feed.$eval('#ai .clearfeed-snooze-cover button', button => button.click());
  assert.equal(await feed.$eval('#ai', post => post.dataset.unexpectedClick), undefined);
  await masked(feed, 'ai', false);
  await feed.$eval('#ai [data-testid="tweetText"]', element => { element.textContent = 'Another AI development'; });
  await masked(feed, 'ai', true);
  await feed.$eval('#ai [data-testid="tweetText"]', element => { element.textContent = 'Gardening in the morning'; });
  await masked(feed, 'ai', false);
  await openDialog(menu);
  await menu.evaluate(() => {
    const root = document;
    root.querySelector('#custom-topic').value = 'C++';
    root.querySelector('#custom-topic-form').requestSubmit();
  });
  await choose(menu, ['custom:c++', 'videos'], 'forever');
  await masked(feed, 'custom', true);
  await masked(feed, 'video', true);
  await masked(feed, 'politics', false);
  await snoozeTotal(menu, 4);
  await openDialog(menu);
  await choose(menu, [], '24');
  await masked(feed, 'custom', false);
  await masked(feed, 'video', false);
  await menu.evaluate(async () => chrome.storage.local.set({ clearfeedSnooze: { enabled: true, duration: '24', rules: [{ id: 'politics', label: 'Politics', until: Date.now() + 1600 }] } }));
  await masked(feed, 'politics', true);
  await masked(feed, 'politics', false);
  await snoozeTotal(menu, 4);
  await menu.evaluate(async () => chrome.storage.local.set({clearfeedSnooze:{enabled:true,duration:'forever',rules:[{id:'politics',label:'Politics',until:null},{id:'ai',label:'Artificial Intelligence',until:null},{id:'custom:election',label:'Election',until:null}]}}));
  const parallel = await Promise.all([openFeed(browser), openFeed(browser)]);
  await Promise.all(parallel.map(page => masked(page, 'ai', true)));
  await snoozeTotal(menu, 8);
  await parallel[0].reload();
  await masked(parallel[0], 'ai', true);
  await snoozeTotal(menu, 10);
  await Promise.all(parallel.map(page => page.close()));
  console.log('Snooze counts skip rescans, recreated posts, overlapping matches and pause/resume; concurrent tabs and page reloads save exactly once.');
  await menu.bringToFront();
  await menu.evaluate(async () => chrome.storage.local.set({ clearfeedSnooze: { enabled: false, duration: 'forever', rules: [{ id: 'custom:c++', label: 'C++', until: null }] } }));
  console.log('Snooze categories, 30-day duration, custom phrases, video detection, show-post, recycled rows, pause/resume, expiry and stable heights passed.');
  await menu.close();
  await feed.close();
}
export async function testRestoredSnooze(browser, id) {
  const menu = await openMenu(browser, id);
  await snoozeTotal(menu, 10);
  assert.equal(await menu.$eval('#snooze-enabled', input => input.checked), false);
  await openDialog(menu);
  assert.ok(await menu.evaluate(() => {
    const root = document;
    return root.querySelector('[data-topic="custom:c++"]').checked && root.querySelector('#snooze-duration').value === 'forever';
  }));
  await menu.evaluate(() => document.querySelector('#close-snooze').click());
  await menu.click('#snooze-enabled');
  const feed = await openFeed(browser);
  await masked(feed, 'custom', true);
  await snoozeTotal(menu, 11);
  const [tab] = await menu.evaluate(() => chrome.tabs.query({url:'https://x.com/home'}));
  const status = await menu.evaluate(tabId => chrome.tabs.sendMessage(tabId, {kind:'clearfeed:snooze-status'}, {frameId:0}), tab.id);
  assert.equal(status.count, 1);
  console.log('Saved Snooze total survived a full Chrome restart and the new tab reports its own count.');
  assert.ok(await feed.$('#clearfeed-snooze-topics'));
  await feed.click('#clearfeed-snooze-topics');
  const route = await Promise.race([
    menu.waitForFunction(() => chrome.extension.getViews({type:'popup'}).some(view => view.document.querySelector('#snooze-dialog')?.open), poll).then(() => 'popup'),
    feed.waitForFunction(() => document.querySelector('#clearfeed-snooze-topics').textContent.includes('toolbar menu'), poll).then(() => 'manual')
  ]);
  const popupOpen = route === 'popup';
  if (popupOpen) {
    await menu.waitForFunction(() => chrome.extension.getViews({type:'popup'}).some(view => view.document.querySelector('#snooze-count')?.value === '1' && view.document.querySelector('#snooze-all-time')?.value === '11'), poll);
    await menu.evaluate(() => chrome.extension.getViews({type:'popup'}).filter(view => view !== window).forEach(view => view.close()));
  } else {
    await feed.waitForFunction(() => document.querySelector('#clearfeed-snooze-topics').textContent.includes('toolbar menu'), poll);
    assert.equal(await menu.evaluate(async () => (await chrome.storage.session.get('clearfeedOpenSnooze')).clearfeedOpenSnooze), true);
    await openDialog(menu);
    await menu.click('#close-snooze');
    console.log('The saved toolbar request and manual in-menu fallback passed.');
  }
  console.log('Snooze settings survived restart and in-page management stays within the extension menu.');
  await menu.close();
  await feed.close();
}

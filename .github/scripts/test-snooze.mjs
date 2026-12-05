import assert from 'node:assert/strict';
const poll = { polling: 100, timeout: 10000 };
const fixture = `<!doctype html><html><body style="background:white"><main style="position:relative;height:2200px">
${[
  ['politics', 'Election results and government policy'],
  ['ai', 'New artificial intelligence and AI models'],
  ['neutral', 'Repairing a chair in the workshop'],
  ['custom', 'Learning C++ with friends'],
  ['video', 'A beautiful morning <span data-testid="videoPlayer"></span>']
].map(([id, text], index) => `<div data-testid="cellInnerDiv" style="position:absolute;top:${index * 240}px;width:500px;height:220px"><article id="${id}" data-testid="tweet" style="height:220px"><p data-testid="tweetText">${text}</p></article></div>`).join('')}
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
  await page.goto(`chrome-extension://${id}/popup.html`);
  await page.bringToFront();
  await page.waitForSelector('#snooze-enabled:enabled');
  return page;
}
async function openDialog(menu) {
  await menu.bringToFront();
  const opened = menu.browser().waitForTarget(target => target.url().endsWith('/snooze.html'));
  await menu.click('#snooze-topics');
  const picker = await (await opened).page();
  await picker.bringToFront();
  await picker.setViewport({width:760,height:760});
  await picker.waitForSelector('[data-topic]');
  assert.equal(await picker.evaluate(async () => (await chrome.windows.getCurrent()).type), 'popup');
  return picker;
}
async function choose(menu, ids, duration) {
  const closed = new Promise(resolve => menu.once('close', resolve));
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
  await closed;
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
  let picker = await openDialog(menu);
  assert.equal(await picker.$$eval('[data-topic]', inputs => inputs.length), 9);
  const originalTheme = await menu.evaluate(async () => (await chrome.storage.local.get({theme:'system'})).theme);
  for (const theme of ['light', 'dark']) {
    await menu.evaluate(theme => chrome.storage.local.set({theme}), theme);
    await picker.waitForFunction(theme => document.documentElement.dataset.theme === theme, poll, theme);
    await menu.waitForFunction(theme => document.documentElement.dataset.theme === theme, poll, theme);
    const pickerTheme = await picker.evaluate(() => ({ accent:getComputedStyle(document.documentElement).getPropertyValue('--accent').trim(), panel:getComputedStyle(document.querySelector('.snooze-card')).backgroundColor }));
    const appTheme = await menu.evaluate(() => ({ accent:getComputedStyle(document.documentElement).getPropertyValue('--accent').trim(), panel:getComputedStyle(document.querySelector('.panel')).backgroundColor }));
    assert.deepEqual(pickerTheme, appTheme);
  }
  await menu.evaluate(theme => chrome.storage.local.set({theme}), originalTheme);
  assert.ok(await picker.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1));
  assert.ok(await picker.evaluate(() => [...document.querySelectorAll('body *')].every(node => !['auto','scroll'].includes(getComputedStyle(node).overflowY) || node.scrollHeight <= node.clientHeight + 1)));
  await menu.evaluate(() => chrome.runtime.sendMessage({kind:'clearfeed:open-window',page:'snooze.html'}));
  assert.equal((await menu.browser().targets()).filter(target => target.url().endsWith('/snooze.html')).length, 1);
  console.log('Native Snooze window has no inner scrolling, matches both app themes and reuses the existing window.');
  await choose(picker, ['politics', 'ai'], '720');
  await masked(feed, 'politics', true);
  await masked(feed, 'ai', true);
  await masked(feed, 'neutral', false);
  await masked(feed, 'video', false);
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
  await feed.$eval('#ai', post => { post.addEventListener('click', () => { post.dataset.unexpectedClick = 'true'; }); });
  await feed.$eval('#ai .clearfeed-snooze-cover button', button => button.click());
  assert.equal(await feed.$eval('#ai', post => post.dataset.unexpectedClick), undefined);
  await masked(feed, 'ai', false);
  await feed.$eval('#ai [data-testid="tweetText"]', element => { element.textContent = 'Another AI development'; });
  await masked(feed, 'ai', true);
  await feed.$eval('#ai [data-testid="tweetText"]', element => { element.textContent = 'Gardening in the morning'; });
  await masked(feed, 'ai', false);
  picker = await openDialog(menu);
  await picker.evaluate(() => {
    const root = document;
    root.querySelector('#custom-topic').value = 'C++';
    root.querySelector('#custom-topic-form').requestSubmit();
  });
  await choose(picker, ['custom:c++', 'videos'], 'forever');
  await masked(feed, 'custom', true);
  await masked(feed, 'video', true);
  await masked(feed, 'politics', false);
  picker = await openDialog(menu);
  await choose(picker, [], '24');
  await masked(feed, 'custom', false);
  await masked(feed, 'video', false);
  await menu.evaluate(async () => chrome.storage.local.set({ clearfeedSnooze: { enabled: true, duration: '24', rules: [{ id: 'politics', label: 'Politics', until: Date.now() + 1600 }] } }));
  await masked(feed, 'politics', true);
  await masked(feed, 'politics', false);
  await menu.bringToFront();
  await menu.evaluate(async () => chrome.storage.local.set({ clearfeedSnooze: { enabled: false, duration: 'forever', rules: [{ id: 'custom:c++', label: 'C++', until: null }] } }));
  console.log('Snooze categories, 30-day duration, custom phrases, video detection, show-post, recycled rows, pause/resume, expiry and stable heights passed.');
  await menu.close();
  await feed.close();
}
export async function testRestoredSnooze(browser, id) {
  const menu = await openMenu(browser, id);
  assert.equal(await menu.$eval('#snooze-enabled', input => input.checked), false);
  const picker = await openDialog(menu);
  assert.ok(await picker.evaluate(() => {
    const root = document;
    return root.querySelector('[data-topic="custom:c++"]').checked && root.querySelector('#snooze-duration').value === 'forever';
  }));
  const closed = new Promise(resolve => picker.once('close', resolve));
  await picker.click('#close-snooze');
  await closed;
  await menu.bringToFront();
  await menu.click('#snooze-enabled');
  const feed = await openFeed(browser);
  await masked(feed, 'custom', true);
  assert.ok(await feed.$('#clearfeed-snooze-topics'));
  const opened = browser.waitForTarget(target => target.url().endsWith('/snooze.html'));
  await feed.click('#clearfeed-snooze-topics');
  const fromFeed = await (await opened).page();
  await fromFeed.waitForSelector('[data-topic]');
  assert.equal(await fromFeed.evaluate(async () => (await chrome.windows.getCurrent()).type), 'popup');
  const previousTargets = new Set(browser.targets());
  const appOpened = browser.waitForTarget(target => target.url().endsWith('/popup.html') && !previousTargets.has(target));
  await fromFeed.evaluate(() => chrome.runtime.sendMessage({kind:'clearfeed:open-window',page:'popup.html'}));
  const app = await (await appOpened).page();
  await app.bringToFront();
  await app.setViewport({width:760,height:760});
  await app.waitForFunction(() => document.querySelector('#status-label').textContent === 'Active on X', poll);
  assert.equal(await app.evaluate(async () => (await chrome.windows.getCurrent()).type), 'popup');
  assert.ok(await app.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1));
  await app.click('#tab-favorites');
  assert.ok(await app.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1));
  assert.ok(await app.$eval('#favorite-people', list => list.textContent.includes('@tester')));
  console.log('The full Clearfeed popup fits Controls and Favorites and connects to the originating X tab.');
  await app.close();
  await fromFeed.close();
  console.log('Snooze settings survived a full Chrome restart and the in-page topics popup opens.');
  await menu.close();
  await feed.close();
}

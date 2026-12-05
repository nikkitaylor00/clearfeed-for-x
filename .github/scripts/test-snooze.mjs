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
  await menu.click('#snooze-topics');
  await menu.waitForFunction(() => { const dialog = document.querySelector('#clearfeed-topics-dialog')?.shadowRoot.querySelector('dialog'); return dialog?.open && getComputedStyle(dialog).borderRadius === '22px'; }, poll);
}
async function choose(menu, ids, duration) {
  await menu.evaluate(({ ids, duration }) => {
    const shadow = document.querySelector('#clearfeed-topics-dialog').shadowRoot;
    for (const checkbox of shadow.querySelectorAll('[data-topic]')) {
      if (checkbox.checked !== ids.includes(checkbox.dataset.topic)) checkbox.click();
    }
    const select = shadow.querySelector('#snooze-duration');
    select.value = duration;
    select.dispatchEvent(new Event('change'));
    shadow.querySelector('#apply-snooze').click();
  }, { ids, duration });
  await menu.waitForFunction(() => !document.querySelector('#clearfeed-topics-dialog').shadowRoot.querySelector('dialog').open, poll);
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
  assert.equal(await menu.evaluate(() => document.querySelector('#clearfeed-topics-dialog').shadowRoot.querySelectorAll('[data-topic]').length), 9);
  await choose(menu, ['politics', 'ai'], '720');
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
  await openDialog(menu);
  await menu.evaluate(() => {
    const root = document.querySelector('#clearfeed-topics-dialog').shadowRoot;
    root.querySelector('#custom-topic').value = 'C++';
    root.querySelector('#custom-topic-form').requestSubmit();
  });
  await choose(menu, ['custom:c++', 'videos'], 'forever');
  await masked(feed, 'custom', true);
  await masked(feed, 'video', true);
  await masked(feed, 'politics', false);
  await openDialog(menu);
  await choose(menu, [], '24');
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
  await openDialog(menu);
  assert.ok(await menu.evaluate(() => {
    const root = document.querySelector('#clearfeed-topics-dialog').shadowRoot;
    return root.querySelector('[data-topic="custom:c++"]').checked && root.querySelector('#snooze-duration').value === 'forever';
  }));
  await menu.evaluate(() => document.querySelector('#clearfeed-topics-dialog').shadowRoot.querySelector('#close-snooze').click());
  await menu.click('#snooze-enabled');
  const feed = await openFeed(browser);
  await masked(feed, 'custom', true);
  assert.ok(await feed.$('#clearfeed-snooze-topics'));
  await feed.$eval('#clearfeed-snooze-topics', button => button.click());
  await feed.waitForFunction(() => document.querySelector('#clearfeed-topics-dialog')?.shadowRoot.querySelector('dialog')?.open, poll);
  await feed.waitForFunction(() => getComputedStyle(document.querySelector('#clearfeed-topics-dialog').shadowRoot.querySelector('dialog')).borderRadius === '22px', poll);
  console.log('Snooze settings survived a full Chrome restart and the in-page topics popup opens.');
  await menu.close();
  await feed.close();
}

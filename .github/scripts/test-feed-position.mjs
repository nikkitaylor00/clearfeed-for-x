import assert from 'node:assert/strict';

export async function testFeedPosition(browser) {
  const page = await browser.newPage();
  try {
    await page.setRequestInterception(true);
    page.on('request', request => request.isNavigationRequest()
      ? request.respond({ status: 200, contentType: 'text/html', body: fixture })
      : request.abort());
    await page.goto('https://x.com/home');
    await page.bringToFront();
    await page.waitForSelector('[data-clearfeed-view-line]');
    const original = await page.evaluate(() => {
      scrollTo(0, 1010);
      return document.querySelector('#post-5').getBoundingClientRect().top;
    });
    await page.evaluate(() => openPhoto());
    await page.waitForFunction(() => document.documentElement.dataset.clearfeedViewLayout === 'media');
    assert.equal(await page.$eval('#post-5', post => post.getBoundingClientRect().top), original);
    assert.ok(await page.$('#post-5 [data-clearfeed-view-line]'));
    assert.equal(await page.$('[role="dialog"] [data-clearfeed-view-line]'), null);
    await page.evaluate(() => history.replaceState({}, '', '/tester/status/5/photo/2'));
    assert.ok(await page.$('#post-5 [data-clearfeed-view-line]'));
    await page.evaluate(() => history.back());
    await page.waitForFunction(() => document.documentElement.dataset.clearfeedViewLayout === 'feed');
    assert.equal(await page.$eval('#post-5', post => post.getBoundingClientRect().top), original);

    await page.evaluate(() => openPost());
    await page.waitForFunction(() => !document.querySelector('[data-clearfeed-view-line]'));
    await page.evaluate(() => history.back());
    await page.waitForFunction(top => {
      const anchor = document.querySelector('#post-5');
      return location.pathname === '/home' && !!anchor?.querySelector('[data-clearfeed-view-line]') &&
        Math.abs(anchor.getBoundingClientRect().top - top) <= 2;
    }, { timeout: 2500 }, original);

    await page.evaluate(() => openPost());
    await page.evaluate(() => {
      window.addEventListener('popstate', () => {
        // Pretend the user starts navigating the feed before the extension can correct it.
        window.dispatchEvent(new WheelEvent('wheel'));
      }, { once: true });
      history.back();
    });
    await page.waitForSelector('#post-5 [data-clearfeed-view-line]');
    await page.evaluate(() => scrollTo(0, 350));
    await new Promise(resolve => setTimeout(resolve, 500));
    assert.ok(Math.abs(await page.evaluate(() => scrollY) - 350) <= 2);
    console.log('Feed position: browser Back restores the visible post after a delayed feed remount and respects user scrolling. The photo overlay preserves the feed layout.');
  } finally {
    await page.close();
  }
}

const fixture = `<!doctype html><html><head><link rel="icon" href="data:,"><style>
body { margin: 0; overflow-anchor: none; }
article { height: 195px; box-sizing: border-box; padding: 10px; }
[role=group] { height: 25px; }
</style></head><body><main data-testid="primaryColumn"></main><script>
history.scrollRestoration = 'manual';
const column = document.querySelector('main');
function renderFeed(padding = 0) {
  column.style.paddingTop = padding + 'px';
  column.innerHTML = Array.from({length: 24}, (_, i) =>
    '<article data-testid="tweet" id="post-' + i + '"><div data-testid="User-Name">' +
    '<a href="/tester/status/' + i + '"><time datetime="2026-12-16T16:00:00Z">Now</time></a></div>' +
    '<p data-testid="tweetText">A feed post</p><div role="group"><button data-testid="reply">Reply</button></div></article>').join('');
}
function openPhoto() {
  history.pushState({}, '', '/tester/status/5/photo/1');
  const dialog = document.createElement('div');
  dialog.setAttribute('role', 'dialog');
  dialog.style.position = 'fixed';
  dialog.append(column.querySelector('#post-5').cloneNode(true));
  dialog.firstElementChild.removeAttribute('id');
  document.body.append(dialog);
}
function openPost() {
  history.pushState({}, '', '/tester/status/5');
  column.innerHTML = '<h1>Post detail</h1>';
  column.style.paddingTop = '0';
  scrollTo(0, 0);
}
window.addEventListener('popstate', () => {
  if (location.pathname !== '/home') return;
  const dialog = document.querySelector('[role="dialog"]');
  if (dialog) dialog.remove();
  else setTimeout(() => renderFeed(190), 320);
});
renderFeed();
</script></body></html>`;

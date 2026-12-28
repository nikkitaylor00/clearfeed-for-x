import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

export async function testEngagement(browser, menu, extension) {
  const icon = (await readFile(join(extension, 'icons', 'icon128.png'))).toString('base64');
  const page = await browser.newPage();
  const requests = [];
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewport({ width: 1000, height: 680, deviceScaleFactor: 1.5 });
  await page.setRequestInterception(true);
  page.on('request', request => {
    if (request.isNavigationRequest()) return request.respond({ status: 200, contentType: 'text/html; charset=utf-8', body: fixture(icon) });
    if (request.url().startsWith('data:')) return request.continue();

    requests.push(request.url());
    return request.abort();
  });
  await page.goto('https://x.com/home');
  const poll = { polling: 100, timeout: 12000 };
  const badge = '[data-clearfeed-engagement]';
  assert.equal(await menu.$eval('#engagement', input => input.checked), false);
  assert.equal(await page.$(badge), null);

  await menu.bringToFront();
  await menu.click('#engagement');
  await menu.waitForFunction(() => chrome.storage.local.get('engagement').then(data => data.engagement), poll);
  await page.bringToFront();
  await page.waitForSelector('#primary [data-clearfeed-view-line]');
  await page.waitForFunction(() => document.documentElement.hasAttribute('data-clearfeed-engagement-enabled'), poll);
  const bounds = () => page.evaluate(() => ({
    heights: [...document.querySelectorAll('article')].map(post => post.offsetHeight),
    scroll: scrollY,
  }));
  const before = await bounds();
  await page.evaluate(() => {
    document.querySelector('#primary').__reactProps$fixture.tweet.legacy = window.counts;
  });
  await page.waitForFunction(() => document.querySelector('#primary [data-clearfeed-engagement]')?.title.includes('128 likes'), poll);
  assert.deepEqual(await bounds(), before);
  assert.equal(await page.$eval('#primary ' + badge, node => node.textContent), '128 likes · 24 replies · 6 quotes · 42 reposts');
  assert.equal(await page.$eval('#primary .clearfeed-views strong', node => node.textContent), '3,508');
  await menu.bringToFront();
  await menu.click('#views');
  await page.bringToFront();
  await page.waitForFunction(() => !document.querySelector('#primary [data-clearfeed-views]') && !!document.querySelector('#primary [data-clearfeed-engagement]'), poll);
  await menu.bringToFront();
  await menu.click('#views');
  await page.bringToFront();
  await page.waitForFunction(() => document.querySelector('#primary .clearfeed-views strong')?.textContent === '3,508', poll);
  assert.equal(await page.$eval('#native ' + badge, node => node.title), '0 quotes');
  assert.equal(await page.$('#quote ' + badge), null);
  assert.equal(await page.$('#invalid ' + badge), null);

  await page.setViewport({ width: 320, height: 600 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
  await page.evaluate(() => {
    scrollTo(0, 550);
    document.querySelector('#primary time').closest('a').href = '/sam/status/599';
  });
  await page.waitForFunction(() => !document.querySelector('#primary [data-clearfeed-engagement]'), poll);
  const recycled = await bounds();
  await page.evaluate(() => {
    const post = document.querySelector('#primary');
    post.__reactProps$fixture.tweet = { rest_id: '599', legacy: { favorite_count: 17 } };
    post.querySelector('p').setAttribute('data-testid', 'tweetText');
  });
  await page.waitForFunction(() => document.querySelector('#primary [data-clearfeed-engagement]')?.title === '17 likes', poll);
  assert.deepEqual(await bounds(), recycled);
  await page.evaluate(() => {
    document.querySelector('#primary [data-testid="like"]').textContent = '17';
  });
  await page.waitForFunction(() => !document.querySelector('#primary [data-clearfeed-engagement]'), poll);
  await page.evaluate(() => {
    history.pushState({}, '', '/sam/status/599');
    dispatchEvent(new PopStateEvent('popstate'));
  });
  await page.waitForFunction(() => !document.querySelector('[data-clearfeed-engagement]'), poll);
  await menu.bringToFront();
  await menu.click('#engagement');
  await menu.waitForFunction(() => chrome.storage.local.get('engagement').then(data => !data.engagement), poll);
  await page.bringToFront();
  await page.close();
  assert.deepEqual(requests, []);
  assert.deepEqual(errors, []);
  console.log('Engagement beta: opt-in, all four counts, zero, missing data, native counts, quoted data, recycled rows, stable layout, narrow viewport, detail page, no extra requests.');
}

const fixture = icon => `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="icon" href="data:,"><style>
*{box-sizing:border-box}body{margin:0;background:#fff;color:#172238;font:16px system-ui}
#preview{padding:clamp(19px,6vw,66px);background:radial-gradient(ellipse at 80% 10%,#d9e7ff,transparent 60%),linear-gradient(125deg,#f6f9ff,#e9f2ff);display:grid;gap:22px}
.brand{display:flex;align-items:center;gap:11px;font-weight:700}.brand img{width:40px}
h1{font-size:clamp(26px,4.5vw,44px);line-height:1.08;letter-spacing:-.035em;margin:0}small{color:#4b607e}
article{background:#fff;border:1px solid #cedbee;border-radius:18px;padding:22px;min-height:165px}
#primary{box-shadow:0 12px 40px #376ba521}
[role=group]{display:flex;align-items:center;justify-content:space-between;min-height:30px;color:#4c6381;font-size:14px}
time,a{color:#536782}button{background:none;border:0;color:inherit;font:inherit}
#preview [data-clearfeed-engagement]{color:#165aab;font-weight:700}
</style></head><body>
<div id="preview"><div class="brand"><img src="data:image/png;base64,${icon}" alt="">Clearfeed for X · Beta</div>
<h1>See engagement in your feed</h1>
<article id="primary" data-testid="tweet"><div data-testid="User-Name"><strong>Sam Park</strong> <a href="/sam/status/510"><time datetime="2026-12-20T20:00:00Z">2h</time></a></div><p>Spent the afternoon building something I wanted to use myself.</p><div role="group"><button data-testid="reply">Reply</button><button data-testid="retweet">Repost</button><button data-testid="like">Like</button></div></article>
<small>Sample post · Counts shown when X includes them in the feed</small></div>
${['native','quote','invalid'].map((name,i)=>`<article id="${name}" data-testid="tweet"><div data-testid="User-Name"><a href="/sam/status/${511+i}"><time datetime="2026-12-20T20:01:00Z">2h</time></a></div><p>Other post</p><div role="group"><button data-testid="reply">${name==='native'?'9':''}</button><button data-testid="like">${name==='native'?'12':''}</button><button data-testid="retweet">${name==='native'?'5':''}</button></div></article>`).join('')}
<script>
window.counts = {favorite_count:128, reply_count:24, quote_count:6, retweet_count:42};
document.querySelector('#primary').__reactProps$fixture = {tweet:{rest_id:'510', views:{count:'3508'}}};
document.querySelector('#native').__reactProps$fixture = {tweet:{rest_id:'511',legacy:{favorite_count:12,reply_count:9,quote_count:0,retweet_count:5}}};
document.querySelector('#quote').__reactProps$fixture = {tweet:{rest_id:'510',legacy:window.counts}};
document.querySelector('#invalid').__reactProps$fixture = {tweet:{rest_id:'513',legacy:{favorite_count:'invalid',reply_count:-1}}};
</script></body></html>`;

import assert from 'node:assert/strict';

export async function testViews(browser, menu) {
  const page = await browser.newPage();
  const requests = [];
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setRequestInterception(true);
  page.on('request', async request => {
    if (request.isNavigationRequest()) await request.respond({ status: 200, contentType: 'text/html', body: fixture });
    else { requests.push(request.url()); await request.abort(); }
  });
  await page.goto('https://x.com/home', { waitUntil: 'load' });
  await page.bringToFront();
  const poll = { polling: 100, timeout: 12000 };
  await page.waitForFunction(() => document.querySelectorAll('[data-clearfeed-views]').length === 4, poll);
  const snapshot = () => page.evaluate(() => ({
    rows: Array.from(document.querySelectorAll('article')).map(p => ({ id: p.id, height: p.getBoundingClientRect().height, views: p.querySelector('[data-clearfeed-views]')?.getAttribute('aria-label') })),
    scroll: scrollY, width: document.documentElement.scrollWidth
  }));
  const first = await snapshot();
  assert.match(first.rows.find(r => r.id === 'normal').views, /^1,234 views/);
  assert.equal(await page.$eval('#normal .clearfeed-view-line', n => getComputedStyle(n).fontSize), '15px');
  assert.equal(await page.$eval('#normal .clearfeed-views strong', n => n.textContent), '1,234');
  assert.ok(await page.$eval('#normal .clearfeed-views', n => getComputedStyle(n.querySelector('strong')).color === getComputedStyle(n.lastElementChild).color), 'Views label must match the count color');
  assert.match(first.rows.find(r => r.id === 'zero').views, /^0 views/);
  assert.match(first.rows.find(r => r.id === 'large').views, /^99,999,999,999,999,999,999 views/);
  assert.match(first.rows.find(r => r.id === 'fiber').views, /^456 views/);
  for (const id of ['missing', 'native', 'quote', 'invalid', 'getter']) assert.equal(first.rows.find(r => r.id === id).views, undefined);
  assert.ok(await page.evaluate(() => !window.getterCalled));
  const geometry = first.rows.map(({id, height}) => ({id, height}));
  await page.evaluate(() => scrollTo(0, 800));

  async function toggle(value) {
    await menu.bringToFront();
    await menu.evaluate(async value => chrome.storage.local.set({ views: value }), value);
    await page.bringToFront();
  }
  await toggle(false);
  await page.waitForFunction(() => !document.querySelector('[data-clearfeed-views]'), poll);
  assert.equal(await page.$('[data-clearfeed-view-line]'), null);
  await toggle(true);
  await page.waitForFunction(() => document.querySelectorAll('[data-clearfeed-views]').length === 4, poll);
  assert.deepEqual((await snapshot()).rows.map(({id, height}) => ({id, height})), geometry);
  // Manually changing layout settings may adjust scroll; count updates do not.
  assert.ok(await page.$eval('#normal [data-clearfeed-view-line] time', n => n.textContent.includes('2026')));

  // New virtual rows reserve the date line before the asynchronous count reply.
  const inserted = await page.evaluate(() => {
    const row = document.querySelector('#normal').cloneNode(true);
    row.id = 'late';
    row.querySelector('[data-clearfeed-view-line]')?.remove();
    row.querySelector('a').href = '/person/status/300';
    row.__reactProps$fixture = { tweet: { rest_id: '300', views: { count: '92' } } };
    document.body.append(row);
    return { height: row.getBoundingClientRect().height, scroll: scrollY };
  });
  await page.waitForFunction(() => document.querySelector('#late [data-clearfeed-views]')?.title.startsWith('92 views'), poll);
  assert.equal(await page.$eval('#late', n => n.getBoundingClientRect().height), inserted.height);
  assert.equal((await snapshot()).scroll, inserted.scroll);

  // Reused virtual row: old ID and count must disappear immediately, even if
  // the new tweet's props have not arrived yet. Never borrow a quoted count.
  await page.evaluate(() => {
    const post = document.querySelector('#normal');
    post.querySelector('a').href = '/person/status/200';
    post.__reactProps$fixture = { tweet: { rest_id: '200' } };
  });
  await page.waitForFunction(() => !document.querySelector('#normal [data-clearfeed-views]'), poll);
  await page.evaluate(() => {
    document.querySelector('#normal').__reactProps$fixture.tweet.views = { count: '789' };
    document.querySelector('#normal p').textContent = 'New post';
  });
  await page.waitForFunction(() => document.querySelector('#normal [data-clearfeed-views]')?.title.startsWith('789 views'), poll);
  await page.evaluate(() => {
    const group = document.querySelector('#normal [role="group"]');
    const native = document.createElement('a');
    native.href = '/person/status/200/analytics';
    native.textContent = '789 Views';
    group.append(native);
  });
  await page.waitForFunction(() => !document.querySelector('#normal [data-clearfeed-views]'), poll);
  const beforeUpdate = await snapshot();
  await page.evaluate(() => { document.querySelector('#fiber').__reactFiber$fixture.memoizedProps.tweet.views.count='457'; document.querySelector('#fiber p').textContent='Updated text'; });
  await page.waitForFunction(() => document.querySelector('#fiber [data-clearfeed-views]')?.title.startsWith('457 views'), poll);
  assert.equal((await snapshot()).scroll, beforeUpdate.scroll);
  assert.deepEqual((await snapshot()).rows.map(({id,height}) => ({id,height})), beforeUpdate.rows.map(({id,height}) => ({id,height})));
  await page.evaluate(() => history.pushState({}, '', '/person/status/101'));
  await page.waitForFunction(() => !document.querySelector('#zero [data-clearfeed-views]'), poll);
  await page.waitForFunction(() => !document.querySelector('[data-clearfeed-view-line]') && !!document.querySelector('#fiber [data-clearfeed-views] svg'), poll);
  await page.setViewport({width: 358, height: 600});
  assert.equal((await snapshot()).width, 358);
  assert.deepEqual(errors, []);
  assert.deepEqual(requests, [], 'View restoration must not issue network requests.');
  await page.close();
  console.log('Views: exact IDs, props/fibers, zero/large/missing/quoted/invalid counts, no getters, native deduplication, recycled rows, date line, reply action counters, toggle, unchanged geometry/scroll during count updates, narrow layout, no extra requests.');
}

const rows = ['normal','zero','large','fiber','missing','native','quote','invalid','getter'];
const fixture = `<!doctype html><html><head><link rel="icon" href="data:,"><style>
body{margin:0}article{box-sizing:border-box;padding:20px;border-bottom:1px solid #888;min-height:180px}p{margin:12px 0}[role=group]{display:flex;align-items:center;justify-content:space-between;height:32px;gap:3px}button{padding:0;border:0;background:none;width:24px;height:24px}
</style></head><body>${rows.map((id,i)=>`<article id="${id}" data-testid="tweet"><div data-testid="User-Name"><a href="/person/status/${100+i}"><time datetime="2026-12-16T14:18:00.000Z">1h</time></a></div><p>Ordinary post</p><div role="group"><button data-testid="reply">↩</button><button>⇄</button><button>♡</button><button>G</button><button>B</button><button>S</button>${id==='native'?'<a href="/person/status/105/analytics">42 Views</a>':''}</div></article>`).join('')}
<script>
const data = (id,count)=>({rest_id:String(id),views:{count}});
document.querySelector('#normal').__reactProps$fixture = {children:{props:{tweet:data(100,'1234')}}};
document.querySelector('#zero').__reactProps$fixture = {tweet:{id_str:'101',views:{count:0}}};
document.querySelector('#large').__reactProps$fixture = {tweet:data(102,'99999999999999999999')};
const f={memoizedProps:{tweet:data(103,'456')}}; f.return=f;
document.querySelector('#fiber').__reactFiber$fixture = f;
document.querySelector('#missing').__reactProps$fixture = {tweet:{rest_id:'104'}};
document.querySelector('#native').__reactProps$fixture = {tweet:data(105,'42')};
document.querySelector('#quote').__reactProps$fixture = {tweet:data(999,'555')};
document.querySelector('#invalid').__reactProps$fixture = {tweet:data(107,'<script>bad')};
const getter={};Object.defineProperty(getter,'tweet',{get(){window.getterCalled=true;throw Error('Invoked getter')}});
document.querySelector('#getter').__reactProps$fixture=getter;
</script></body></html>`;

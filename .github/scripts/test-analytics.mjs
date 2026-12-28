import assert from 'node:assert/strict';
const poll = {polling:100,timeout:12000};
export async function testAnalytics(browser, menu) {
  const page = await browser.newPage();
  const unexpected = [];
  await page.setRequestInterception(true);
  page.on('request',r=>r.isNavigationRequest()?r.respond({status:200,contentType:'text/html',body:fixture}):(unexpected.push(r.url()),r.abort()));
  await page.goto('https://x.com/i/account_analytics');
  await page.bringToFront();
  await menu.waitForFunction(async()=>{const v=await chrome.storage.local.get('clearfeedAnalytics');return v.clearfeedAnalytics?.metrics.length===8;},poll);
  await menu.bringToFront();
  await menu.click('#tab-analytics');
  await menu.waitForFunction(()=>document.querySelectorAll('.analytics-metric').length===8,poll);
  assert.match(await menu.$eval('#analytics-updated',n=>n.textContent),/@tester · Saved/);
  assert.equal(await menu.$eval('#analytics-open',n=>n.href),'https://x.com/i/account_analytics');
  assert.equal(await menu.$eval('.analytics-metric strong',n=>n.textContent),'12.3K');
  for (const theme of ['light','dark']) {
    await menu.select('#theme',theme);
    await menu.waitForFunction(t=>document.documentElement.dataset.theme===t,poll,theme);
  }
  await menu.select('#theme','system');
  await menu.evaluate(()=>document.querySelector('#analyticsPreview').click());
  await menu.waitForFunction(()=>!document.querySelector('.analytics-metric'),poll);
  await page.bringToFront();
  await page.$eval('#impressions-value',n=>n.textContent='99K');
  // Saving is off: a changed dashboard must not recreate the cleared snapshot.
  await menu.waitForFunction(async()=>{const v=await chrome.storage.local.get(['analyticsPreview','clearfeedAnalytics']);return v.analyticsPreview===false&&!v.clearfeedAnalytics;},poll);
  await menu.bringToFront();
  await menu.click('#analyticsPreview');
  await page.bringToFront();
  await menu.waitForFunction(()=>document.querySelector('.analytics-metric strong')?.textContent==='99K',poll);
  await page.evaluate(()=>{document.querySelector('[role=tab]').textContent='Audience';document.querySelector('#impressions-value').textContent='1M';});
  await new Promise(resolve => setTimeout(resolve, 1000));
  assert.equal(await menu.$eval('.analytics-metric strong',n=>n.textContent),'99K');
  // Go back to Overview; only these cards should be recognized and captured.
  await page.evaluate(()=>{document.querySelector('[role=tab]').textContent='Overview';document.querySelector('#impressions-value').textContent='88K';});
  await menu.waitForFunction(()=>document.querySelector('.analytics-metric strong')?.textContent==='88K',poll);
  await menu.bringToFront();
  await menu.click('#analytics-clear');
  await menu.waitForFunction(()=>!document.querySelector('.analytics-metric'),poll);
  await page.bringToFront();
  await page.$eval('#impressions-value',n=>n.textContent='77K');
  await menu.waitForFunction(()=>document.querySelector('.analytics-metric strong')?.textContent==='77K',poll);
  await menu.bringToFront();
  await menu.click('#tab-controls');
  assert.equal(await menu.$eval('#analytics-panel',n=>n.hidden),true);
  assert.deepEqual(unexpected,[],'Analytics must not fetch account data in the background.');
  await page.close();
  console.log('Analytics: actual Overview card snapshots, account/time labels, local saving switch, clear, two themes, direct dashboard link and no network requests.');
}
const fixture=`<!doctype html><html><head><link rel="icon" href="data:,"><style>button span{display:block}</style></head><body><nav><a data-testid="AppTabBar_Profile_Link" href="/tester">Profile</a></nav><main><h2>Analytics</h2><button role="tab" aria-selected="true">Overview</button>${[['Impressions','12.3K'],['Engagement rate','4.2%'],['Engagements','517'],['Profile visits','89'],['Replies','30'],['Likes','70'],['Reposts','8'],['Bookmarks','9']].map(([label,value],i)=>`<button><span>${label}</span><span ${i===0?'id="impressions-value"':''}>${value}</span><span>↑</span><span>12%</span></button>`).join('')}</main></body></html>`;

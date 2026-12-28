import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const event = () => ({ addListener(fn) { this.fire = fn; } });
const data = {};
let scheduled, calls = 0, tag = 'v1.10.0';
const runtime = {
  id:'test', getManifest:()=>({version:'1.1.0'}), getURL:path=>'chrome-extension://test/'+path,
  onStartup:event(), onInstalled:event(), onMessage:event()
};
const chrome = {
  runtime,
  storage:{local:{get:async()=>data, set:async patch=>Object.assign(data,patch)},onChanged:event()},
  alarms:{onAlarm:event(), create:(name,options)=>{scheduled=options;},clear:()=>{scheduled=null;}}
};
const fetch = async (url,options) => {
  calls++;
  assert.equal(url,'https://api.github.com/repos/nikkitaylor00/clearfeed-for-x/releases/latest');
  assert.equal(options.credentials,'omit');
  if (!tag) throw Error('offline');
  return {ok:true,json:async()=>({tag_name:tag,assets:[{name:`Clearfeed-for-X-${tag.slice(1)}-Windows.zip`,state:'uploaded'}]})};
};
runInNewContext(readFileSync(new URL('../../updates.js',import.meta.url),'utf8'),{chrome,fetch,AbortSignal});
await runtime.onInstalled.fire();
assert.equal(data.releaseState.available, '1.10.0');
assert.equal(scheduled.periodInMinutes,1440);
await runtime.onStartup.fire();
assert.equal(calls,1);
const message = {kind:'clearfeed:check-update'};
const manual = () => new Promise(resolve=>runtime.onMessage.fire(message,{id:'test',url:runtime.getURL('popup.html')},resolve));
assert.equal(runtime.onMessage.fire(message,{id:'test',url:'https://x.com/home'},()=>{}),undefined);
for (tag of [null,'v9.0.0-beta','invalid']) {
  await manual();
  assert.equal(data.releaseState.failed,true);
  assert.equal(data.releaseState.available,'1.10.0');
}
for (tag of ['v1.1.0','v1.0.9']) {
  await manual();
  assert.equal(data.releaseState.available, '');
  assert.equal(data.releaseState.failed,false);
}
data.autoUpdates=false;
await runtime.onStartup.fire();
assert.equal(scheduled,null);
assert.equal(calls,6);
console.log('Release checks passed');

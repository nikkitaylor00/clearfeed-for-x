'use strict';
(() => {
  const endpoint = 'https://api.github.com/repos/nikkitaylor00/clearfeed-for-x/releases/latest';
  const alarm = 'clearfeed-release';
  const installed = chrome.runtime.getManifest().version;
  const day = 86400000;
  let pending;

  function newer(version) {
    const current = installed.split('.').map(Number);
    const parts = version.split('.').map(Number);
    for (let i = 0; i < parts.length; i++) {
      if (parts[i] !== current[i]) return parts[i] > current[i];
    }
    return false;
  }

  async function check() {
    const previous = (await chrome.storage.local.get('releaseState')).releaseState;
    let available = previous?.available && newer(previous.available) ? previous.available : '';
    let failed = false;
    try {
      const response = await fetch(endpoint, {
        credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error',
        cache: 'no-store', signal: AbortSignal.timeout(10000)
      });
      if (!response.ok) throw Error();
      const release = await response.json();
      const version = /^v(\d{1,5}\.\d{1,5}\.\d{1,5})$/.exec(release.tag_name)?.[1];
      if (!version || release.draft || release.prerelease ||
          !release.assets?.some(asset => asset.state === 'uploaded' && ['macOS.dmg', 'Windows.zip']
            .some(suffix => asset.name === `Clearfeed-for-X-${version}-${suffix}`))) throw Error();
      available = newer(version) ? version : '';
    } catch { failed = true; }
    await chrome.storage.local.set({ releaseState: { available, failed, attempted: Date.now(), installed } });
  }
  function run() {
    return pending ??= check().finally(() => { pending = null; });
  }
  async function schedule() {
    const { autoUpdates = true, releaseState } = await chrome.storage.local.get(['autoUpdates','releaseState']);
    if (!autoUpdates) {
      await chrome.alarms.clear(alarm);
      return;
    }
    const current = releaseState?.installed === installed;
    const due = current ? releaseState.attempted + day : 0;
    if (due <= Date.now()) await run();
    const latest = (await chrome.storage.local.get(['autoUpdates','releaseState']));
    if (latest.autoUpdates !== false) await chrome.alarms.create(alarm, {
      when: Math.max(Date.now() + 60000, latest.releaseState.attempted + day),
      periodInMinutes: 1440
    });
  }
  chrome.runtime.onStartup.addListener(schedule);
  chrome.runtime.onInstalled.addListener(schedule);
  chrome.alarms.onAlarm.addListener(event => { if (event.name === alarm) schedule(); });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.autoUpdates) schedule();
  });
  chrome.runtime.onMessage.addListener((message, sender, respond) => {
    if (message?.kind !== 'clearfeed:check-update' || sender.id !== chrome.runtime.id ||
        sender.url !== chrome.runtime.getURL('popup.html')) return;
    run().then(() => respond(true), () => respond(false));
    return true;
  });
})();

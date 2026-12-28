'use strict';

importScripts('settings.js', 'updates.js');

const MAX_RECENT_DOCUMENTS = 256;
let activityWrites = Promise.resolve();

async function saveActivity(documentId, count, savedCount, storageKey = CLEARFEED_ACTIVITY_KEY) {
  const stored = await chrome.storage.local.get(storageKey);
  const { total = 0, recent = [] } = stored[storageKey] ?? {};
  const reports = new Map(recent);
  const previous = Math.max(reports.get(documentId) ?? 0, savedCount);
  if (count <= previous) return;

  // Commit the count and its deduplication record together, before acknowledging it.
  reports.delete(documentId);
  reports.set(documentId, count);
  await chrome.storage.local.set({
    [storageKey]: {
      total: total + (count - previous),
      recent: [...reports].slice(-MAX_RECENT_DOCUMENTS)
    }
  });
}

function setBadge(tabId, count) {
  return chrome.action.setBadgeText({ tabId, text: count > 999 ? '999+' : count ? String(count) : '' })
    .catch(() => {}); // The tab may have been closed while the message was in flight.
}

chrome.runtime.onInstalled.addListener(({ reason }) => {
  chrome.action.setBadgeBackgroundColor({ color: '#5840d4' }).catch(() => {});
  chrome.action.setBadgeTextColor({ color: '#ffffff' }).catch(() => {});
  if (reason === 'install') {
    chrome.tabs.create({ url: chrome.runtime.getURL('welcome.html') }).catch(() => {});
  }
});

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (message?.kind !== 'clearfeed:activity' || sender.id !== chrome.runtime.id || sender.frameId !== 0 ||
      !Number.isInteger(sender.tab?.id) || !ClearfeedSettings.isX(sender.url) || !sender.documentId) return;

  const { count, badgeCount, savedCount } = message;
  if (!Number.isSafeInteger(count) || count < 0 ||
      !Number.isSafeInteger(badgeCount) || badgeCount < 0 || badgeCount > count ||
      !Number.isSafeInteger(savedCount) || savedCount < 0 || savedCount > count) return;

  const badge = setBadge(sender.tab.id, badgeCount);
  if (count === savedCount) {
    badge.then(() => reply({ ok: true }));
    return true;
  }

  // Reports from different tabs must not read and overwrite the same total.
  const write = activityWrites.then(() => saveActivity(sender.documentId, count, savedCount));
  activityWrites = write.catch(() => {});
  Promise.all([badge, write]).then(
    () => reply({ ok: true }),
    () => reply({ ok: false })
  );
  return true;
});

// Tab-specific badge values survive navigation unless reset.
chrome.tabs.onUpdated.addListener((tabId, change) => {
  if (change.status === 'loading') setBadge(tabId, 0);
});

// In-page management requests open the same toolbar menu, focused on Snooze Topics.
chrome.runtime.onMessage.addListener((message, sender, reply) => {
  const requested = message?.kind === 'clearfeed:open-snooze' ||
    (message?.kind === 'clearfeed:open-window' && message.page === 'snooze.html');
  if (!requested || sender.id !== chrome.runtime.id || !ClearfeedSettings.isX(sender.url)) return;
  (async () => {
    await chrome.storage.session.set({ clearfeedOpenSnooze: true });
    try { await chrome.action.openPopup({ windowId: sender.tab.windowId }); return { ok: true }; }
    catch { return { ok: false }; } // Older Chrome can open the requested view on the next toolbar click.
  })().then(reply, () => reply({ ok: false }));
  return true;
});

// Reuse the serialized, acknowledged writes for Snooze without changing ad counts or badges.
chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (message?.kind !== 'clearfeed:snooze-activity' || sender.id !== chrome.runtime.id || sender.frameId !== 0 ||
      !Number.isInteger(sender.tab?.id) || !ClearfeedSettings.isX(sender.url) || !sender.documentId) return;
  const { count, savedCount } = message;
  if (!Number.isSafeInteger(count) || count < 0 || !Number.isSafeInteger(savedCount) || savedCount < 0 || savedCount > count) return;
  const write = activityWrites.then(() => saveActivity(sender.documentId, count, savedCount, CLEARFEED_SNOOZE_ACTIVITY_KEY));
  activityWrites = write.catch(() => {});
  write.then(() => reply({ ok: true }), () => reply({ ok: false }));
  return true;
});

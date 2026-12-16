'use strict';

// MAIN-world reader: only reads the rendered post's existing React data. No X
// requests, interception, account actions, storage or extension APIs live here.
(() => {
  const origin = location.origin;
  const own = (value, key) => {
    if (!value || typeof value !== 'object') return undefined;
    // Do not invoke application getters while inspecting rendering objects.
    return Object.getOwnPropertyDescriptor(value, key)?.value;
  };
  const validCount = value => (typeof value === 'string' && /^\d{1,20}$/.test(value)) ||
    (Number.isSafeInteger(value) && value >= 0);

  function findCount(root, id) {
    const queue = [root];
    const seen = new Set();
    // Deliberately follow only tweet/rendering wrappers, never stores or globals.
    const keys = ['tweet', 'result', 'tweet_results', 'data', 'props', 'children', 'content', 'item', 'value'];
    for (let index = 0; index < queue.length && index < 160; index++) {
      const item = queue[index];
      if (!item || typeof item !== 'object' || seen.has(item)) continue;
      seen.add(item);
      const postId = own(item, 'rest_id') ?? own(item, 'id_str') ?? own(item, 'id');
      if (postId === id) {
        const count = own(own(item, 'views'), 'count');
        if (validCount(count)) return String(count);
      }
      if (Array.isArray(item)) {
        queue.push(...item.slice(0, 12));
      } else {
        for (const key of keys) {
          const child = own(item, key);
          if (child && typeof child === 'object' && queue.length < 180) queue.push(child);
        }
      }
    }
  }

  function read(post, id) {
    for (let node = post, depth = 0; node && depth < 5; node = node.parentElement, depth++) {
      for (const key of Object.keys(node)) {
        if (key.startsWith('__reactProps$')) {
          const count = findCount(own(node, key), id);
          if (count !== undefined) return count;
        } else if (key.startsWith('__reactFiber$')) {
          let fiber = own(node, key);
          for (let step = 0; fiber && step < 16; step++, fiber = own(fiber, 'return')) {
            const count = findCount(own(fiber, 'memoizedProps'), id);
            if (count !== undefined) return count;
          }
        }
      }
    }
  }

  let lastRequest = 0;
  window.addEventListener('message', event => {
    if (event.source !== window || event.origin !== origin || event.data?.kind !== 'clearfeed:read-views') return;
    const ids = event.data.ids;
    if (!Array.isArray(ids) || ids.length > 100 || !ids.every(id => typeof id === 'string' && /^\d{1,25}$/.test(id))) return;
    const now = Date.now();
    if (now - lastRequest < 150) return;
    lastRequest = now;
    const wanted = new Set(ids);
    const results = [];
    for (const post of Array.from(document.querySelectorAll('article[data-testid="tweet"]')).slice(0, 100)) {
      const time = post.querySelector('[data-testid="User-Name"] a[href*="/status/"] time');
      const id = time?.closest('a')?.getAttribute('href')?.match(/\/status\/(\d+)/)?.[1];
      if (!wanted.has(id)) continue;
      const count = read(post, id);
      if (count !== undefined) results.push({ id, count });
    }
    window.postMessage({ kind: 'clearfeed:loaded-views', results }, origin);
  });
})();

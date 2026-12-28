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

  function findValue(root, id, extract) {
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
        const value = extract(item);
        if (value !== undefined) return value;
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

  function read(post, id, extract) {
    for (let node = post, depth = 0; node && depth < 5; node = node.parentElement, depth++) {
      for (const key of Object.keys(node)) {
        if (key.startsWith('__reactProps$')) {
          const count = findValue(own(node, key), id, extract);
          if (count !== undefined) return count;
        } else if (key.startsWith('__reactFiber$')) {
          let fiber = own(node, key);
          for (let step = 0; fiber && step < 16; step++, fiber = own(fiber, 'return')) {
            const count = findValue(own(fiber, 'memoizedProps'), id, extract);
            if (count !== undefined) return count;
          }
        }
      }
    }
  }

  const sources = {
    'clearfeed:read-views': {
      reply: 'clearfeed:loaded-views',
      field: 'count',
      extract(post) {
        const value = own(own(post, 'views'), 'count');
        if (validCount(value)) return String(value);
      }
    },
    'clearfeed:read-engagement': {
      reply: 'clearfeed:loaded-engagement',
      field: 'metrics',
      extract(post) {
        const metrics = {};
        const legacy = own(post, 'legacy');
        for (const [key, field] of Object.entries({
          likes: 'favorite_count', replies: 'reply_count', quotes: 'quote_count', reposts: 'retweet_count'
        })) {
          const value = own(legacy, field) ?? own(post, field);
          if (validCount(value)) metrics[key] = String(value);
        }
        if (Object.keys(metrics).length) return metrics;
      }
    }
  };
  const lastRequest = new Map();
  window.addEventListener('message', event => {
    if (event.source !== window || event.origin !== origin || !Object.hasOwn(sources, event.data?.kind)) return;
    const { kind, ids } = event.data;
    if (!Array.isArray(ids) || ids.length > 100 || !ids.every(id => typeof id === 'string' && /^\d{1,25}$/.test(id))) return;
    const now = Date.now();
    if (now - (lastRequest.get(kind) ?? 0) < 150) return;
    lastRequest.set(kind, now);
    const { reply, field, extract } = sources[kind];
    const wanted = new Set(ids);
    const results = [];
    for (const post of Array.from(document.querySelectorAll('article[data-testid="tweet"]')).slice(0, 100)) {
      const time = post.querySelector('[data-testid="User-Name"] a[href*="/status/"] time');
      const id = time?.closest('a')?.getAttribute('href')?.match(/\/status\/(\d+)/)?.[1];
      if (!wanted.has(id)) continue;
      const value = read(post, id, extract);
      if (value !== undefined) results.push({ id, [field]: value });
    }
    window.postMessage({ kind: reply, results }, origin);
  });
})();

'use strict';

// X keeps the Home timeline mounted behind its photo viewer.
const ClearfeedFeedLayout = (() => {
  const home = /^\/home\/?$/;
  const media = /\/status\/\d+\/photo\/\d+(?:\/|$)/;
  const status = /\/status\/\d+(?:\/|$)/;
  const timeline = '[data-testid="primaryColumn"]';
  let background;

  window.navigation?.addEventListener('currententrychange', event => {
    const from = event.from?.url && new URL(event.from.url).pathname;
    if (!media.test(location.pathname)) background = undefined;
    else if (home.test(from)) background = document.querySelector(timeline);
  });

  function mode() {
    if (!status.test(location.pathname)) return 'feed';
    return background?.isConnected && media.test(location.pathname) ? 'media' : 'replies';
  }

  function includes(post, layout = mode()) {
    return layout === 'feed' || (layout === 'media' && background.contains(post) && !post.closest('[role="dialog"]'));
  }

  return { mode, includes };
})();

(() => {
  if (!window.navigation) return;

  const home = /^\/home\/?$/;
  const status = /\/status\/\d+(?:\/|$)/;
  const timeline = '[data-testid="primaryColumn"]';
  const article = 'article[data-testid="tweet"]';
  let checkpoint;
  let cancelRestore;

  function postId(post) {
    return post.querySelector('[data-testid="User-Name"] a[href*="/status/"] time')
      ?.closest('a')?.pathname.match(/\/status\/(\d+)/)?.[1];
  }

  function restorePosition(destination, saved) {
    const deadline = performance.now() + 1600;
    let timer;
    let usedFallback = false;
    const input = ['wheel', 'touchstart', 'pointerdown', 'keydown'];
    function cancel() {
      clearTimeout(timer);
      for (const type of input) window.removeEventListener(type, cancel, true);
      cancelRestore = undefined;
    }
    for (const type of input) window.addEventListener(type, cancel, { capture: true, passive: true });
    cancelRestore = cancel;

    function restore() {
      if (!chrome.runtime?.id || navigation.currentEntry?.key !== destination.key ||
          !home.test(location.pathname) || performance.now() >= deadline) {
        cancel();
        return;
      }

      const posts = document.querySelector(timeline)?.querySelectorAll(article);
      const anchor = posts && Array.from(posts).find(post => postId(post) === saved.id && post.getClientRects().length);
      if (anchor) {
        const delta = anchor.getBoundingClientRect().top - saved.top;
        if (Math.abs(delta) > 2) window.scrollBy({ top: delta, behavior: 'instant' });
      } else if (!usedFallback && posts?.length && window.scrollY < 100 && saved.scroll >= 100 &&
                 document.scrollingElement.scrollHeight - window.innerHeight >= saved.scroll) {
        // A virtualized timeline may need its old scroll offset before it can mount the post.
        usedFallback = true;
        window.scrollTo({ top: saved.scroll, behavior: 'instant' });
      }
      timer = setTimeout(restore, 80);
    }

    // Let X and Chrome restore their own position before correcting any layout shift.
    timer = setTimeout(restore, 240);
  }

  navigation.addEventListener('navigate', event => {
    cancelRestore?.();
    if (!chrome.runtime?.id || !event.destination.sameDocument) return;

    const from = location.pathname;
    const to = new URL(event.destination.url).pathname;
    if (home.test(from) && status.test(to) && event.navigationType === 'push') {
      const posts = document.querySelector(timeline)?.querySelectorAll(article);
      const savedScroll = window.scrollY;
      checkpoint = undefined;
      for (const post of posts ?? []) {
        const rect = post.getBoundingClientRect();
        if (rect.height <= 0 || rect.bottom <= 0 || rect.top >= window.innerHeight) continue;
        const id = postId(post);
        if (!id) continue;
        checkpoint = { key: navigation.currentEntry?.key, id, top: rect.top, scroll: savedScroll };
        break;
      }
    } else if (status.test(from) && home.test(to) && event.navigationType === 'traverse' &&
               checkpoint?.key === event.destination.key) {
      const saved = checkpoint;
      checkpoint = undefined;
      restorePosition(event.destination, saved);
    }
  });
})();

import { createSearchCount } from './searchResultCount';
import { createSearchCommandMotion } from './searchCommandMotion';
import { createPagefindSearch, type SearchResult } from './pagefindSearch';
import { parsePagefindExcerpt } from './pagefindExcerpt';

const focusableSelector = 'a[href], button:not([disabled]), input:not([disabled])';

const displayResults = (list: HTMLElement, results: readonly SearchResult[]) => {
  list.replaceChildren(...results.map((result) => {
    const item = document.createElement('li');
    const link = document.createElement('a');
    const title = document.createElement('strong');
    const path = document.createElement('span');
    const excerpt = document.createElement('span');
    path.className = 'site-search__path';
    path.textContent = result.url;
    excerpt.className = 'site-search__excerpt';
    link.href = result.url;
    link.className = 'search-result';
    title.textContent = result.title;
    excerpt.append(...parsePagefindExcerpt(result.excerpt).map((segment) => {
      if (!segment.highlighted) return document.createTextNode(segment.text);
      const mark = document.createElement('mark');
      mark.textContent = segment.text;
      return mark;
    }));
    link.append(title, path, excerpt);
    item.append(link);
    return item;
  }));
};

export function installSearchDialog(dialog: HTMLDialogElement, openOnLoad: boolean) {
  const input = dialog.querySelector<HTMLInputElement>('[data-search-input]');
  const status = dialog.querySelector<HTMLElement>('[data-search-status]');
  const results = dialog.querySelector<HTMLElement>('[data-search-results]');
  const closeButton = dialog.querySelector<HTMLButtonElement>('[data-search-close]');
  const clearButton = dialog.querySelector<HTMLButtonElement>('[data-search-clear]');
  const message = dialog.querySelector<HTMLElement>('[data-search-message]');
  const messageTitle = dialog.querySelector<HTMLElement>('[data-search-message-title]');
  const messageDetail = dialog.querySelector<HTMLElement>('[data-search-message-detail]');
  const browse = dialog.querySelector<HTMLElement>('[data-search-browse]');
  const retry = dialog.querySelector<HTMLButtonElement>('[data-search-retry]');
  const resultGuidance = dialog.querySelector<HTMLElement>('[data-result-guidance]');
  const controlGuidance = dialog.querySelector<HTMLElement>('[data-control-guidance]');
  const dismissGuidance = dialog.querySelector<HTMLElement>('[data-dismiss-guidance]');
  const dismissAction = dismissGuidance?.querySelector('[data-dismiss-action]');
  const frames = [...dialog.querySelectorAll<HTMLIFrameElement>('[data-search-context]')];
  if (!input || !status || !results || !closeButton) return;
  const search = createPagefindSearch(frames);
  const commandMotion = createSearchCommandMotion(dialog);
  const label = dialog.querySelector<HTMLElement>('[data-search-status-label]');
  const countWrap = dialog.querySelector<HTMLElement>('[data-search-count]');
  const caption = dialog.querySelector<HTMLElement>('[data-search-count-caption]');
  const announcement = dialog.querySelector<HTMLElement>('[data-search-announcement]');
  const countMotion = createSearchCount(dialog.querySelector<HTMLElement>('[data-search-count-value]'));
  const initialTitle = messageTitle?.textContent ?? 'Find a project or a note';
  const initialDetail = messageDetail?.textContent ?? 'Try VLA, \u4fe1\u606f\u68c0\u7d22, or a title.';
  let trigger: HTMLElement | null = null;
  let request = 0;
  let composing = false;
  let scrollLocked = false;
  let modal = false;
  let restoreTrigger = true;
  let restoreOverflow = '';
  let restoreScrollbarGutter = '';
  const root = document.documentElement;

  const showMessage = (title: string, detail: string, canRetry = false) => {
    if (message) message.hidden = !title && !detail;
    if (messageTitle) {
      messageTitle.textContent = title;
      messageTitle.hidden = !title;
    }
    if (messageDetail) messageDetail.textContent = detail;
    if (retry) retry.hidden = !canRetry;
    if (browse) browse.hidden = detail === 'Looking for matches.' || (!title && !detail);
    const hasResults = !title && !detail && results.children.length > 0;
    results.hidden = !hasResults;
    if (resultGuidance) resultGuidance.hidden = !hasResults;
    if (controlGuidance) controlGuidance.hidden = hasResults;
    const descriptions = [hasResults ? resultGuidance?.id : controlGuidance?.id, dismissGuidance?.id].filter(Boolean).join(' ');
    if (descriptions && input.getAttribute('aria-describedby') !== descriptions) {
      input.setAttribute('aria-describedby', descriptions);
    }
  };
  const publishStatus = (value: string, count?: number) => {
    status.hidden = !value;
    if (label) { label.textContent = value; label.hidden = count !== undefined; }
    if (countWrap) countWrap.hidden = count === undefined;
    if (caption && count !== undefined) caption.textContent = count === 1 ? 'result shown' : 'results shown';
    if (announcement && announcement.textContent !== value) announcement.textContent = value;
    countMotion.update(count ?? 0, count !== undefined && dialog.open);
  };
  const resetSearch = (clearInput = true) => {
    ++request;
    composing = false;
    if (clearInput) input.value = '';
    if (clearButton) clearButton.hidden = !input.value;
    if (dismissAction) dismissAction.textContent = input.value ? 'Clear search' : 'Close';
    results.replaceChildren();
    if (results.parentElement) results.parentElement.scrollTop = 0;
    publishStatus('');
    showMessage(initialTitle, initialDetail);
  };
  const releaseScroll = () => {
    if (!scrollLocked) return;
    document.body.style.overflow = restoreOverflow;
    root.style.scrollbarGutter = restoreScrollbarGutter;
    scrollLocked = false;
  };
  const lockScroll = () => {
    if (dialog.open && !scrollLocked) {
      scrollLocked = true;
      restoreOverflow = document.body.style.overflow;
      restoreScrollbarGutter = root.style.scrollbarGutter;
      if (window.innerWidth > root.clientWidth && getComputedStyle(root).scrollbarGutter === 'auto') {
        root.style.scrollbarGutter = 'stable';
      }
      document.body.style.overflow = 'hidden';
    }
  };
  const placeSearch = () => {
    const anchor = document.querySelector<HTMLElement>('.hc-header__search, [data-search-command]');
    const bar = document.querySelector<HTMLElement>('.hc-header__bar, [data-search-bar]')?.getBoundingClientRect();
    const brand = document.querySelector<HTMLElement>('.hc-header__brand, [data-search-brand]')?.getBoundingClientRect();
    const nav = document.querySelector<HTMLElement>('.hc-header__desktop, [data-search-nav]')?.getBoundingClientRect();
    const box = anchor?.getBoundingClientRect();
    if (!box?.width || !bar?.height || !brand?.width) return;
    const viewport = root.clientWidth;
    const availableFrom = viewport >= 1050 && nav?.width ? nav.right : brand.right;
    const end = Math.min(box.right, viewport - 16);
    const width = Math.min(704, Math.max(0, end - Math.max(bar.left + 8, availableFrom + 12)));
    const row = Number.parseFloat(getComputedStyle(dialog).getPropertyValue('--search-row-size')) || 50;
    const nextWidth = width + 'px';
    const nextTop = Math.max(8, box.top + (box.height - row - 2) / 2) + 'px';
    const nextEnd = end + 'px';
    if (dialog.style.getPropertyValue('--search-anchor-width') !== nextWidth) dialog.style.setProperty('--search-anchor-width', nextWidth);
    if (dialog.style.getPropertyValue('--search-anchor-top') !== nextTop) dialog.style.setProperty('--search-anchor-top', nextTop);
    if (dialog.style.getPropertyValue('--search-anchor-end') !== nextEnd) dialog.style.setProperty('--search-anchor-end', nextEnd);
    return box;
  };
  const isCompact = () => window.innerWidth <= 720;
  const close = (restoreFocus = true) => {
    commandMotion.cancel();
    restoreTrigger = restoreFocus;
    dialog.close();
    if (input.value || status.hidden === false || composing) resetSearch();
  };
  window.addEventListener('resize', () => {
    if (!dialog.open) return;
    // Native modality cannot be changed in place. Dismiss when crossing layouts.
    if (modal !== isCompact()) close();
    else placeSearch();
  });
  window.addEventListener('scroll', () => {
    if (dialog.open && !modal) placeSearch();
  }, { passive: true });
  const open = (nextTrigger: HTMLElement | null) => {
    if (!dialog.open) {
      // Search cannot take focus from Study, PhotoSwipe, or a loading viewer.
      if (document.querySelector('dialog[open], .pswp, [data-view-image][aria-busy="true"]')) return;
      trigger = nextTrigger;
      restoreTrigger = true;
      modal = isCompact();
      if (modal) {
        dialog.showModal();
        lockScroll();
      } else {
        dialog.show();
        const anchor = placeSearch();
        if (anchor) commandMotion.open(anchor.left, dialog.getBoundingClientRect().left);
      }
    } else {
      if (nextTrigger && typeof dialog.contains === 'function' && !dialog.contains(nextTrigger)) trigger = nextTrigger;
      if (!modal) placeSearch();
    }
    input.focus();
  };

  let triggering = false;
  document.addEventListener('pointerdown', (event) => {
    const source = event.target instanceof Element ? event.target : null;
    triggering = Boolean(source?.closest('[data-search-trigger]'));
  }, true);
  for (const type of ['pointerup', 'pointercancel']) {
    window.addEventListener(type, () => { triggering = false; });
  }
  document.addEventListener('click', (event) => {
    triggering = false;
    const source = event.target instanceof Element ? event.target : null;
    const target = source?.closest<HTMLElement>('[data-search-trigger]');
    if (target && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
      event.preventDefault();
      open(target);
      return;
    }
    // Don't cancel or replay a click. A link or button receives its own action.
    if (dialog.open && !modal && source && !dialog.contains(source)) close(false);
  });
  document.addEventListener('focusin', event => {
    if (dialog.open && !modal && event.target instanceof Element &&
        !dialog.contains(event.target) && !triggering) close(false);
  });
  document.addEventListener('keyup', event => commandMotion.key(event, false));
  document.addEventListener('keydown', (event) => {
    commandMotion.key(event, true);
    if (event.isComposing || event.keyCode === 229 || event.repeat) return;
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      open(document.activeElement instanceof HTMLElement ? document.activeElement : null);
    }
  });
  const clearOrClose = () => {
    if (!input.value) {
      close();
      return;
    }
    input.value = '';
    void runSearch();
    input.focus();
  };
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    if (!composing) clearOrClose();
  });
  closeButton.addEventListener('click', () => close());
  clearButton?.addEventListener('click', () => {
    if (!input.value) return;
    input.focus();
    clearOrClose();
  });
  dialog.addEventListener('close', () => {
    if (dialog.open) return; // Reopened before the queued close event.
    if (input.value || status.hidden === false || composing) resetSearch();
    releaseScroll();
    if (restoreTrigger) {
      const fallback = trigger
        ?? document.querySelector<HTMLElement>('[data-search-reopen]:not([hidden]) [data-search-trigger]')
        ?? document.querySelector<HTMLElement>('[data-search-command]');
      fallback?.focus({ preventScroll: true });
    }
  });
  // Native same-tab navigation should not snapshot an open dialog or keep a
  // frozen page scroll-locked. Modified/new-tab activations leave search open.
  dialog.addEventListener('click', event => {
    const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href]') : null;
    if (!link || link.target || link.hasAttribute('download') || event.button !== 0 ||
        event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.defaultPrevented) return;
    releaseScroll();
    close();
  });
  window.addEventListener('pagehide', () => {
    releaseScroll();
    if (dialog.open) close();
  });

  input.addEventListener('compositionstart', () => { composing = true; ++request; });
  input.addEventListener('compositionend', () => { composing = false; void runSearch(); });
  dialog.addEventListener('keydown', (event) => {
    // The IME owns candidate navigation, including arrows and Escape.
    if (composing || event.isComposing || event.keyCode === 229) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      if (!event.repeat) clearOrClose();
      return;
    }
    const resultLinks = [...results.querySelectorAll<HTMLAnchorElement>('a')];
    const activeResultIndex = document.activeElement instanceof HTMLAnchorElement
      ? resultLinks.indexOf(document.activeElement)
      : -1;
    if (event.key === 'ArrowDown') {
      if (resultLinks.length > 0 && (document.activeElement === input || activeResultIndex >= 0)) event.preventDefault();
      if (document.activeElement === input) resultLinks.at(0)?.focus();
      else if (activeResultIndex >= 0) resultLinks.at(activeResultIndex + 1)?.focus();
    }
    if (event.key === 'ArrowUp' && activeResultIndex >= 0) {
      event.preventDefault();
      if (activeResultIndex === 0) input.focus();
      else resultLinks.at(activeResultIndex - 1)?.focus();
    }
    if (event.key !== 'Tab' || !modal) return;
    const focusable = [...dialog.querySelectorAll<HTMLElement>(focusableSelector)].filter((element) => element.getClientRects().length > 0);
    const first = focusable.at(0);
    const last = focusable.at(-1);
    if (!first || !last) return;
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });
  dialog.addEventListener('focusin', (event) => {
    const link = event.target;
    const body = dialog.querySelector<HTMLElement>('.site-search__body');
    if (!(link instanceof HTMLAnchorElement) || !results.contains(link) || !body) return;
    const row = link.getBoundingClientRect();
    const bounds = body.getBoundingClientRect();
    const top = row.top - bounds.top - 6;
    const bottom = row.bottom - bounds.bottom + 6;
    // Native nearest scrolling can leave an outline clipped or a tall row's title above the body.
    if (row.height > bounds.height - 12 || top < 0) body.scrollTop += top;
    else if (bottom > 0) body.scrollTop += bottom;
  });
  const runSearch = async (immediate = false) => {
    const query = input.value.trim();
    if (clearButton) clearButton.hidden = !input.value;
    if (dismissAction) dismissAction.textContent = input.value ? 'Clear search' : 'Close';
    const id = ++request;
    if (!query) { resetSearch(false); return; }
    // Retain the last settled list and status while the new query is pending.
    if (status.hidden || immediate) {
      publishStatus('Searching\u2026');
      showMessage('', 'Looking for matches.');
    }
    if (!immediate) await new Promise<void>(resolve => setTimeout(resolve, 95));
    if (id !== request) return;
    const commit = (found: readonly SearchResult[], failed = false) => {
      const focused = document.activeElement;
      const href = focused instanceof HTMLAnchorElement && results.contains(focused) ? focused.href : null;
      displayResults(results, found);
      if (!failed) {
        const count = found.length;
        publishStatus(count + (count === 1 ? ' result shown' : ' results shown'), count);
        showMessage(count ? '' : 'No results found.', count ? '' : 'Try a shorter keyword or a different title.');
      } else {
        publishStatus('Search is unavailable. Please try again.');
        showMessage('', 'Retry this search or browse the site.', true);
      }
      if (results.parentElement) results.parentElement.scrollTop = 0;
      if (href && dialog.open) {
        const link = [...results.querySelectorAll<HTMLAnchorElement>('a')].find(candidate => candidate.href === href);
        if (link) link.focus();
        else input.focus({ preventScroll: true });
      }
    };
    try {
      const found = await search(query);
      if (id === request) commit(found);
    } catch {
      if (id === request) commit([], true);
    }
  };
  input.addEventListener('input', (event) => {
    if (composing || (event as InputEvent).isComposing) return;
    void runSearch();
  });
  retry?.addEventListener('click', () => {
    if (document.activeElement === retry) input.focus();
    void runSearch(true);
  });
  if (openOnLoad) {
    open(null);
    if (dialog.dataset.searchReadQuery === 'true') {
      const initialQuery = new URLSearchParams(window.location.search).get('q')?.trim();
      if (initialQuery) {
        input.value = initialQuery;
        void runSearch(true);
      }
    }
  }
}

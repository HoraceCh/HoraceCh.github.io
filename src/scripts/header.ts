export function installHeader(header: HTMLElement) {
  if (header.dataset.enhanced) return;
  const disclosure = header.querySelector<HTMLDetailsElement>('details');
  const summary = disclosure?.querySelector<HTMLElement>('summary');
  if (!disclosure || !summary) return;
  const mobile = matchMedia('(max-width: 700px)');
  const controller = new AbortController();
  const { signal } = controller;
  const hasReadingProgress = !!header.querySelector('a[aria-current="page"]');
  let progressObserver: ResizeObserver | undefined;
  let previousProgress = '';
  let frame = 0;
  let focusFrame = 0;
  let lastFocused: HTMLElement | null = null;
  let temporaryHeading: HTMLElement | null = null;
  const clearHeading = () => {
    temporaryHeading?.removeAttribute('tabindex');
    temporaryHeading = null;
  };
  const targets = ['recent-news', 'selected-works', 'honors'];
  const validHome = header.dataset.homeV2 === 'true' && targets.every(id => document.getElementById(id));
  const updateSurface = () => {
    cancelAnimationFrame(frame);
    frame = 0;
    header.toggleAttribute('data-clear', validHome && scrollY < 24 && !disclosure.open);
    if (!hasReadingProgress) return;
    const root = document.scrollingElement ?? document.documentElement;
    const max = root.scrollHeight - root.clientHeight;
    const percent = max <= 1 ? 100 : Math.min(100, Math.max(0, 100 * root.scrollTop / max));
    const progress = percent.toFixed(2) + '%';
    if (progress !== previousProgress) {
      header.style.setProperty('--reading-progress', progress);
      previousProgress = progress;
    }
  };
  const scheduleSurface = () => { if (!frame) frame = requestAnimationFrame(updateSurface); };
  const close = (restore = false) => {
    if (!disclosure.open) return;
    disclosure.open = false;
    summary.setAttribute('aria-expanded', 'false');
    if (restore) summary.focus({ preventScroll: true });
    updateSurface();
  };
  try {
    summary.setAttribute('aria-expanded', String(disclosure.open));
    updateSurface();
    // Keep repeated activation from selecting the summary word or disclosure paragraph.
    summary.addEventListener('mousedown', event => {
      if (event.button === 0 && event.detail > 1) event.preventDefault();
    }, { signal });
    disclosure.addEventListener('toggle', () => {
      summary.setAttribute('aria-expanded', String(disclosure.open));
      updateSurface();
    }, { signal });
    if (validHome || hasReadingProgress) addEventListener('scroll', scheduleSurface, { passive: true, signal });
    if (hasReadingProgress) {
      addEventListener('resize', scheduleSurface, { passive: true, signal });
      progressObserver = new ResizeObserver(scheduleSurface);
      progressObserver.observe(document.body);
      signal.addEventListener('abort', () => progressObserver?.disconnect(), { once: true });
    }
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && disclosure.open) {
        event.preventDefault();
        close(true);
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') close(disclosure.contains(document.activeElement));
    }, { capture: true, signal });
    document.addEventListener('pointerdown', event => {
      if (event.target instanceof Node && !header.contains(event.target)) close(disclosure.contains(document.activeElement));
    }, { signal });
    header.addEventListener('focusin', event => {
      if (event.target instanceof HTMLElement) lastFocused = event.target;
    }, { signal });
    document.addEventListener('focusin', event => {
      if (event.target instanceof Node && !header.contains(event.target)) { lastFocused = null; close(); }
    }, { signal });
    header.addEventListener('click', event => {
      if (!(event.target instanceof Element) || event.button !== 0 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      const link = event.target.closest<HTMLAnchorElement>('a');
      if (link?.hasAttribute('data-header-region') && !link.target && !link.hasAttribute('download')) {
        const heading = document.getElementById(link.hash.slice(1) + '-heading');
        close();
        if (heading) {
          cancelAnimationFrame(focusFrame);
          focusFrame = requestAnimationFrame(() => {
            clearHeading();
            if (!heading.hasAttribute('tabindex')) {
              temporaryHeading = heading;
              heading.setAttribute('tabindex', '-1');
              heading.addEventListener('blur', clearHeading, { once: true, signal });
            }
            heading.focus({ preventScroll: true });
          });
        }
      } else if (link || event.target.closest('[data-theme-toggle]')) close();
    }, { signal });
    const onResize = () => {
      if (mobile.matches && header.querySelector('.hc-header__desktop')?.contains(lastFocused)) summary.focus({ preventScroll: true });
      if (!mobile.matches) {
        const active = lastFocused;
        if (active instanceof HTMLElement && disclosure.contains(active)) {
          const href = active.closest('a')?.getAttribute('href');
          const desktopLink = [...header.querySelectorAll<HTMLAnchorElement>('.hc-header__desktop a')].find(link => link.getAttribute('href') === href);
          (desktopLink ?? header.querySelector<HTMLElement>('.hc-header__brand'))?.focus({ preventScroll: true });
        }
        close();
      }
    };
    mobile.addEventListener('change', onResize, { signal });
    // A cached document can be painted at its restored scroll offset before
    // pageshow. Keep its fixed header and listeners intact while it is frozen.
    addEventListener('pageshow', event => {
      if (event.persisted) updateSurface();
    }, { signal });
    addEventListener('pagehide', event => {
      if (event.persisted) return;
      controller.abort();
      cancelAnimationFrame(frame);
      cancelAnimationFrame(focusFrame);
      clearHeading();
      delete header.dataset.enhanced;
      delete header.dataset.scripted;
    }, { signal });
    header.dataset.enhanced = 'true';
    header.dataset.scripted = '';
  } catch (error) {
    controller.abort();
    cancelAnimationFrame(frame);
    cancelAnimationFrame(focusFrame);
    clearHeading();
    delete header.dataset.enhanced;
    header.removeAttribute('data-scripted');
    header.removeAttribute('data-clear');
    summary.removeAttribute('aria-expanded');
    throw error;
  }
}

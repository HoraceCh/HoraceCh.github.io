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
    headerMenuMotion(disclosure, summary, mobile, signal);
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

// DesignBookmark Dynamic menu reference: match the four live spring pairs,
// but reveal the existing overlay instead of animating document geometry.
function headerMenuMotion(disclosure: HTMLDetailsElement, summary: HTMLElement, mobile: MediaQueryList, signal: AbortSignal) {
  const panel = disclosure.querySelector<HTMLElement>('.hc-header__panel');
  if (!panel || typeof panel.animate !== 'function' || typeof CSS === 'undefined' ||
      typeof CSS.registerProperty !== 'function' || !CSS.supports('selector(::details-content)')) return;
  const links = [...panel.querySelectorAll('a')];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const forced = matchMedia('(forced-colors: active)');
  const tick = (t: number, k: number, c: number) => {
    const h = c / 2, w = Math.sqrt(k - h * h);
    return 1 - Math.exp(-h * t) * (Math.cos(w * t) + h / w * Math.sin(w * t));
  };
  const sample = (from: number, to: number, t: number, k: number, c: number) =>
    String(t === .6 ? to : from + (to - from) * tick(t, k, c));
  const duration = 600;
  const frames = (f: (t: number) => Keyframe) => Array.from({ length: 31 }, (_, i) => f(i / 50));
  const value = (element: HTMLElement, prop: string) => Number(getComputedStyle(element).getPropertyValue(prop)) || 0;
  let generation = 0;
  let running: Animation[] = [];
  let previous = disclosure.open;
  let openSettled = previous;
  const cancel = () => {
    generation++;
    running.forEach(a => a.cancel());
    running = [];
  };
  const settle = () => {
    cancel();
    previous = disclosure.open;
    openSettled = previous;
    disclosure.toggleAttribute('data-menu-visual-open', previous);
    disclosure.removeAttribute('data-menu-moving');
    disclosure.removeAttribute('data-menu-closing');
    panel.inert = !previous;
  };
  const onToggle = () => {
    const next = disclosure.open;
    if (!mobile.matches || reduce.matches || forced.matches) { settle(); return; }
    if (next === previous) return;
    const fromWidth = value(panel, '--mobile-menu-width');
    const fromHeight = value(panel, '--mobile-menu-height');
    const fromIcon = value(summary, '--mobile-menu-icon');
    const fromLinks = links.map(link => value(link, '--mobile-menu-row'));
    const animateFromFull = !next && !running.length && openSettled;
    cancel();
    const current = generation;
    const target = next ? 1 : 0;
    previous = next;
    openSettled = false;
    panel.inert = !next;
    disclosure.toggleAttribute('data-menu-closing', !next);
    disclosure.setAttribute('data-menu-moving', '');
    disclosure.toggleAttribute('data-menu-visual-open', next);
    running = [
      panel.animate(frames(t => ({
        '--mobile-menu-width': sample(animateFromFull ? 1 : fromWidth, target, t, 320, 26),
        '--mobile-menu-height': sample(animateFromFull ? 1 : fromHeight, target, t, 240, 22),
      })), { duration, fill: 'backwards' }),
      summary.animate(frames(t => ({
        '--mobile-menu-icon': sample(fromIcon, target, t, 380, 24),
      })), { duration, fill: 'backwards' }),
      ...links.map((link, i) => link.animate(frames(t => ({
        '--mobile-menu-row': sample(animateFromFull ? 1 : fromLinks[i], target, t, 260, 22),
      })), { duration, delay: next ? 80 + 50 * i : 30 * (links.length - 1 - i), fill: 'backwards' })),
    ];
    Promise.all(running.map(animation => animation.finished)).then(() => {
      if (generation === current) settle();
    }, () => { /* A reversal takes over the visible spring values. */ });
  };
  settle();
  disclosure.addEventListener('toggle', onToggle, { signal });
  panel.addEventListener('focusin', event => {
    if (running.length && event.target instanceof Element && event.target.matches(':focus-visible')) settle();
  }, { signal });
  for (const query of [mobile, reduce, forced]) query.addEventListener('change', settle, { signal });
  signal.addEventListener('abort', () => { settle(); panel.inert = false; }, { once: true });
}

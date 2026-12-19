// https://designbookmark.com/motion/loading-success : keep the demo's width, label, spinner,
// completion tint and check spring pairs, but drive them from real scroll state.
const link = document.querySelector<HTMLAnchorElement>('[data-back-to-top]');
if (link) install(link);

function install(link: HTMLAnchorElement) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const idle = link.querySelector<HTMLElement>('.top-idle')!;
  const wait = link.querySelector<HTMLElement>('.top-wait')!;
  const done = link.querySelector<HTMLElement>('.top-done')!;
  const check = done.querySelector('path')!;
  const root = document.scrollingElement ?? document.documentElement;
  const offset = () => Math.max(0, window.scrollY, root.scrollTop);
  let state = 'hidden', prev = offset(), streak = 0, frame = 0, expire = 0;
  const effects: Animation[] = [];

  function spring(el: Element, k: number, c: number, paint: (n: number) => Keyframe, ms = 380) {
    if (reduced.matches || !el.animate) return;
    let v = 0, x = 0;
    const n = Math.ceil(ms / 16), dt = ms / n / 4000;
    const frames = [paint(0)];
    for (let i = 1; i <= n; i++) {
      for (let j = 0; j < 4; j++) {
        v += (k * (1 - x) - c * v) * dt;
        x += v * dt;
      }
      frames.push(paint(i === n ? 1 : x));
    }
    const animation = el.animate(frames, { duration: ms });
    effects.push(animation);
  }
  const unit = (n: number) => Math.max(0, Math.min(n, 1));
  function show(next: string) {
    if (next === state) return;
    const was = link.getBoundingClientRect().width;
    effects.splice(0).forEach(effect => effect.cancel());
    link.dataset.state = state = next;
    link.tabIndex = next === 'ready' ? 0 : -1;
    if (next === 'loading' || next === 'success') {
      const width = link.getBoundingClientRect().width;
      spring(link, 300, 22, n => ({ inlineSize: (was + (width - was) * n) + 'px' }));
    }
    if (next === 'loading') {
      spring(idle, 400, 30, n => ({ opacity: 1 - unit(n), transform: 'translateY(' + n * 4 + 'px)' }), 160);
      // Turn the outgoing label into the loading glyph without moving the lane.
      spring(wait, 300, 28, n => ({ opacity: unit(n), scale: String(.65 + .35 * n) }));
    }
    if (next === 'success') {
      spring(done, 220, 20, n => ({ opacity: unit(n), transform: 'translateY(' + (1 - n) * 4 + 'px)' }));
      spring(link, 200, 30, n => ({ backgroundColor: 'color-mix(in srgb, var(--top-success-bg) ' + (82 + 18 * unit(n)) + '%, var(--chrome-solid))' }));
      spring(check, 120, 20, n => ({ strokeDashoffset: String(1 - unit(n)) }));
    }
  }
  function reset() {
    clearTimeout(expire);
    prev = offset();
    streak = 0;
    show('hidden');
  }
  function arrive() {
    clearTimeout(expire);
    if (document.activeElement === link) {
      const heading = document.querySelector<HTMLElement>('h1');
      if (heading) {
        heading.setAttribute('tabindex', '-1');
        heading.focus({ preventScroll: true });
      }
    }
    if (reduced.matches) return reset();
    show('success');
    expire = window.setTimeout(reset, 670);
  }
  function finishReturn(): boolean {
    if (state !== 'loading' || offset() > 12) return false;
    // Finish the last few pixels immediately instead of spinning at a visually reached top.
    if (offset() > 0) window.scrollTo({ top: 0, behavior: 'instant' });
    if (offset() > 0) return false;
    arrive();
    return true;
  }
  function update() {
    frame = 0;
    const y = offset(), dy = y - prev;
    prev = y;
    if (state === 'loading') {
      finishReturn();
      return;
    }
    if (state === 'success') {
      if (y > 32) reset();
      return;
    }
    const range = root.scrollHeight - root.clientHeight;
    const nearTop = Math.min(120, Math.max(16, range * .14));
    if (range <= 24 || y <= nearTop) { streak = 0; show('hidden'); return; }
    if (Math.abs(dy) < 1) return;
    // Keep small trackpad/keyboard steps responsive without flashing on jitter.
    streak = Math.sign(dy) === Math.sign(streak) ? streak + dy : dy;
    if (streak <= -4) show('ready');
    if (streak >= 12 && document.activeElement !== link) show('hidden');
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(update);
  }
  function interrupt() {
    if (state === 'loading') reset();
  }
  link.addEventListener('click', event => {
    if (event.defaultPrevented || event.button !== 0 || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    if (state !== 'ready') return;
    show('loading');
    expire = window.setTimeout(() => { if (!finishReturn()) reset(); }, 2000);
    window.scrollTo({ top: 0, behavior: reduced.matches ? 'instant' : 'smooth' });
    if (!finishReturn()) schedule();
  });
  link.addEventListener('blur', schedule);
  addEventListener('scroll', schedule, { passive: true });
  document.addEventListener('scrollend', () => { if (state === 'loading' && !finishReturn()) reset(); });
  addEventListener('wheel', interrupt, { passive: true });
  addEventListener('touchstart', interrupt, { passive: true });
  addEventListener('keydown', event => {
    if (['PageUp', 'PageDown', 'Home', 'End', 'ArrowUp', 'ArrowDown', ' '].includes(event.key)) interrupt();
  });
  addEventListener('pageshow', reset);
  addEventListener('pagehide', () => { cancelAnimationFrame(frame); frame = 0; reset(); });
  reduced.addEventListener('change', () => {
    effects.splice(0).forEach(effect => effect.cancel());
    if (reduced.matches && state === 'loading') {
      window.scrollTo({ top: 0, behavior: 'instant' });
      arrive();
    } else if (reduced.matches && state === 'success') reset();
  });
  link.dataset.state = state;
  link.tabIndex = -1;
}

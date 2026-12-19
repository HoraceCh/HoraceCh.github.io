import { pairAt } from '../i18n/routing';

const pill = document.querySelector<HTMLElement>('.locale-switch');
const link = pill?.querySelector<HTMLAnchorElement>('a');
const label = link?.querySelector<HTMLElement>('.locale-switch__label');
const ink = pill?.querySelector<HTMLElement>('.locale-switch__ink');
const settle = pill?.querySelector<HTMLElement>('.locale-switch__settle');
const spinner = pill?.querySelector<HTMLElement>('.locale-switch__spinner');
const status = pill?.querySelector<HTMLElement>('[role="status"]');
const motion = matchMedia('(prefers-reduced-motion: no-preference) and (forced-colors: none)');

if (pill && link && label && ink && spinner && settle && status) {
  const running: Animation[] = [];
  let pending = 0;
  let cleanup = 0;
  const stop = () => {
    clearTimeout(pending);
    clearTimeout(cleanup);
    running.splice(0).forEach(animation => animation.cancel());
    delete pill.dataset.motion;
    status.textContent = '';
  };
  // Sample the source component springs into finite compositor-friendly keyframes.
  // https://designbookmark.com/motion/loading-success
  const play = (el: Element, stiffness: number, damping: number, duration: number,
    frame: (progress: number) => Keyframe, delay = 0) => {
    let x = 0;
    let velocity = 0;
    const frames = Array.from({ length: 25 }, (_, i) => {
      const keyframe = frame(i === 24 ? 1 : x);
      for (let j = 0; j < 4; j++) {
        const dt = duration / 96000;
        velocity += (stiffness * (1 - x) - damping * velocity) * dt;
        x += velocity * dt;
      }
      return keyframe;
    });
    running.push(el.animate(frames, { duration, delay, fill: 'both' }));
  };
  const opacity = (x: number) => Math.max(0, Math.min(1, x));

  link.addEventListener('click', event => {
    if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey ||
        event.altKey || event.shiftKey || !motion.matches) return;
    stop();
    // Start the real native navigation now. Fast arrivals never show a spinner.
    pending = window.setTimeout(() => {
      pill.dataset.motion = 'pending';
      status.textContent = status.dataset.pending ?? '';
      play(spinner, 300, 28, 220, x => ({ opacity: opacity(x) }));
    }, 240);
    cleanup = window.setTimeout(stop, 8000);
  });

  let arrivalHandled = false;
  let active = true;
  const onArrival = (transition?: ViewTransition) => {
    if (arrivalHandled || !active || document.prerendering) return;
    const activation = window.navigation?.activation;
    if (!activation?.from?.url || activation.navigationType !== 'push' || !motion.matches) return;
    const previous = new URL(activation.from.url);
    const from = pairAt(previous.pathname);
    const to = pairAt(location.pathname);
    if (previous.origin !== location.origin || !from || !to || from.id !== to.id || from.locale === to.locale) return;
    arrivalHandled = true;
    const arrive = () => {
      if (!active || !motion.matches) return;
      stop();
      pill.dataset.motion = 'done';
      status.textContent = status.dataset.done ?? '';
      const zh = pill.dataset.locale === 'zh';
      // Move the original selection highlight. Keep both language labels visible.
      if (to.id !== 'about') play(ink, 300, 22, 280, x => ({
        transform: 'translateX(' + (100 * (zh ? opacity(x) : 1 - opacity(x))) + '%)',
      }));
      play(settle, 120, 20, 265, x => ({ opacity: .68 * opacity(x), transform: 'scaleX(' + opacity(x) + ')' }));
      cleanup = window.setTimeout(() => {
        const fade = settle.animate([{ opacity: .68 }, { opacity: 0 }], { duration: 100, fill: 'forwards' });
        running.push(fade);
        void fade.finished.then(stop, () => {});
      }, 305);
    };
    // Use the incoming document, not a timer or a promise from the old page, as proof of success.
    if (transition) void transition.ready.then(arrive, arrive);
    else arrive();
  };
  window.addEventListener('pagereveal', event => onArrival(event.viewTransition));
  // If the deferred module reaches a slow page after pagereveal, its actual
  // navigation activation still identifies the completed language change.
  const afterLoad = () => window.setTimeout(() => onArrival(), 40);
  if (document.readyState === 'complete') afterLoad();
  else window.addEventListener('load', afterLoad, { once: true });
  window.addEventListener('pagehide', () => { active = false; stop(); });
  window.addEventListener('pageshow', event => {
    if (event.persisted) { active = true; arrivalHandled = true; stop(); }
  });
  motion.addEventListener('change', stop);
}

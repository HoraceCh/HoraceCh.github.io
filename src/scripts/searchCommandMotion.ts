/**
 * Motion reference: DesignBookmark Motion, Command Button (MIT).
 * https://designbookmark.com/motion/command-button
 * Native adaptation; the existing search owns all actions and focus.
 */
const PRESS = { stiffness: 520, damping: 34, mass: 0.6 };
const OPEN = { stiffness: 300, damping: 28, mass: 1 }; // Original default bounce of 30.

function sampleSpring({ stiffness, damping, mass }: typeof PRESS, seconds: number) {
  const decay = damping / (2 * mass);
  const angular = Math.sqrt(stiffness / mass - decay ** 2);
  return 1 - Math.exp(-decay * seconds) *
    (Math.cos(angular * seconds) + decay / angular * Math.sin(angular * seconds));
}

const frames = (duration: number, spring: typeof PRESS, frame: (progress: number) => Keyframe) =>
  Array.from({ length: 31 }, (_, index) => frame(index === 30 ? 1 :
    sampleSpring(spring, duration * index / 30 / 1000)));

export function createSearchCommandMotion(dialog: HTMLDialogElement) {
  const trigger = document.querySelector<HTMLElement>('[data-search-command]');
  const face = trigger?.querySelector<HTMLElement>('[data-search-command-face]');

  const modifier = trigger?.querySelector<HTMLElement>('[data-search-command-modifier]');
  if (!trigger || !face) return { key: (_event: KeyboardEvent, _down: boolean) => {}, open: (_anchorLeft: number, _panelLeft: number) => {}, cancel: () => {} };
  const apple = /Mac|iPad|iPhone|iPod/i.test(navigator.platform);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let press: Animation | undefined;
  let reveal: Animation | undefined;

  if (modifier) modifier.textContent = apple ? '⌘' : 'Ctrl';
  trigger.setAttribute('data-search-command-ready', '');
  trigger?.setAttribute('aria-keyshortcuts', apple ? 'Meta+K' : 'Control+K');

  function setPressed(down: boolean) {
    if (!face) return;
    const current = parseFloat(getComputedStyle(face).scale) || 1;
    press?.cancel();
    if (reduced.matches || !face.animate) return;
    const target = down ? 0.97 : 1;
    press = face.animate(frames(200, PRESS, t => ({ scale: String(current + (target - current) * t) })),
      { duration: 200, fill: down ? 'forwards' : 'none' });
  }

  trigger?.addEventListener('pointerdown', e => {
    if (e.isPrimary && e.button === 0) setPressed(true);
  });
  for (const type of ['pointerup', 'pointercancel', 'pointerleave']) {
    trigger?.addEventListener(type, () => setPressed(false));
  }

  function resetKeys() {
    trigger?.removeAttribute('data-mod-held');
    trigger?.removeAttribute('data-key-held');
    setPressed(false);
  }

  window.addEventListener('blur', resetKeys);
  reduced.addEventListener('change', () => {
    press?.cancel();
    reveal?.cancel();
  });

  return {
    key(event: KeyboardEvent, down: boolean) {
      if (event.isComposing || event.keyCode === 229) return;
      const mod = apple ? event.metaKey : event.ctrlKey;
      trigger?.toggleAttribute('data-mod-held', mod);
      if (event.key.toLowerCase() === 'k') trigger?.toggleAttribute('data-key-held', down && mod);
      if (!mod) trigger?.removeAttribute('data-key-held');
    },
    open(anchorLeft: number, panelLeft: number) {
      reveal?.cancel();
      if (reduced.matches || !dialog.animate) return;
      const inset = Math.max(0, anchorLeft - panelLeft);
      const radius = getComputedStyle(dialog).borderTopLeftRadius;
      const bottom = Math.max(0, dialog.offsetHeight - 54);
      reveal = dialog.animate(frames(300, OPEN, t => ({
        clipPath: 'inset(0 0 ' + Math.max(0, bottom * (1 - t)) +
          'px ' + Math.max(0, inset * (1 - t)) + 'px round ' + radius + ')',
        opacity: Math.min(1, 0.74 + 0.26 * t),
      })), { duration: 300 });
    },
    cancel() { reveal?.cancel(); },
  };
}
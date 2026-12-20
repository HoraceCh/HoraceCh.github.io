export const settleResultCount = (from: number, to: number, progress: number) =>
  Math.round(from + (to - from) * (1 - (1 - Math.max(0, Math.min(1, progress))) ** 3));

export function createSearchCount(node: HTMLElement | null) {
  let frame = 0;
  let value = 0;
  let target = 0;
  if (!node) return { update: (_next: number, _animate: boolean) => {} };
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const paint = (next: number) => {
    if (node.textContent !== String(next)) node.textContent = String(next);
    value = next;
  };
  reduced.addEventListener('change', () => {
    if (reduced.matches) {
      cancelAnimationFrame(frame);
      paint(target);
    }
  });
  return {
    update(next: number, animate: boolean) {
      cancelAnimationFrame(frame);
      target = next;
      if (!animate || reduced.matches || value === next) {
        paint(next);
        return;
      }
      const from = value;
      const start = performance.now();
      const tick = (now: number) => {
        const progress = (now - start) / 220;
        paint(settleResultCount(from, next, progress));
        if (progress < 1) frame = requestAnimationFrame(tick);
      };
      paint(from);
      frame = requestAnimationFrame(tick);
    },
  };
}

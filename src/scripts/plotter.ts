import { curves, pose, trajectory } from '../utils/plotter';

export function mountPlotter(stage: HTMLElement) {
  const get = <T extends Element = HTMLElement>(selector: string) => stage.querySelector<T>(selector)!;
  const frame = get('.plotter-stage');
  const art = get<SVGSVGElement>('.plotter-art');
  const open = get<HTMLButtonElement>('[data-study]');
  const dialog = get<HTMLDialogElement>('dialog');
  const thumb = get<HTMLInputElement>('input');
  const choices = [...stage.querySelectorAll<HTMLButtonElement>('[data-pattern]')];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const compact = matchMedia('(max-width: 760px), (pointer: coarse)');
  const header = document.querySelector<HTMLElement>('.header-frame');
  let selected = Math.floor(Math.random() * curves.length);
  let curve = trajectory(selected);
  let preview: SVGSVGElement | undefined;
  let previous = -1;
  let tick = 0;

  function draw(progress: number) {
    if (previous === progress) return;
    previous = progress;
    const { x, y, first, second, shoulder, elbow } = pose(selected, progress);
    const length = curve.lengths[Math.round(progress * (curve.lengths.length - 1))];
    const svg = dialog.open && preview ? preview : art;
    svg.querySelector('[data-shoulder]')!.setAttribute('transform', first);
    svg.querySelector('[data-elbow]')!.setAttribute('transform', second);
    svg.querySelector('[data-pen]')!.setAttribute('cx', String(x));
    svg.querySelector('[data-pen]')!.setAttribute('cy', String(y));
    svg.querySelector('[data-trace]')!.setAttribute('stroke-dasharray', (length * 1000).toFixed(2) + ' 1100');
    if (dialog.open) {
      get('[data-first]').textContent = (((shoulder + 540) % 360) - 180).toFixed(1) + '°';
      get('[data-second]').textContent = (((elbow + 540) % 360) - 180).toFixed(1) + '°';
      thumb.setAttribute('aria-valuetext', Math.round(progress * 100) + '% drawn');
    }
  }

  function setPath() {
    previous = -1;
    stage.querySelectorAll('[data-trace], [data-ghost]').forEach(node => node.setAttribute('d', curve.path));
    choices.forEach((choice, i) => choice.setAttribute('aria-pressed', String(selected === i)));
  }

  function sample() {
    tick = 0;
    if (dialog.open) return;
    let progress: number;
    if (stage.hasAttribute('data-scroll')) {
      const { top, height } = stage.getBoundingClientRect();
      const resting = parseFloat(getComputedStyle(frame).top);
      progress = (resting - top) / Math.max(1, height - frame.offsetHeight);
    } else if (stage.hasAttribute('data-scroll-flow')) {
      // If the full hero cannot pin, tie the drawing directly to the artwork
      // moving through the screen. Never trap a swipe or add an empty runway.
      const { top, height } = art.getBoundingClientRect();
      const bottom = document.documentElement.clientHeight;
      const clearance = header?.getBoundingClientRect().height ?? 90;
      const space = Math.max(1, bottom - clearance);
      const start = Math.min(top + window.scrollY, bottom - Math.min(height * .18, space * .2));
      const end = Math.min(clearance - Math.min(height * .12, space * .1), start - Math.min(height * .42, space * .62));
      progress = (start - top) / Math.max(1, start - end);
    } else {
      return draw(1);
    }
    draw(.055 + .945 * Math.min(1, Math.max(0, progress)));
  }
  const schedule = () => { if (!tick) tick = requestAnimationFrame(sample); };
  // Capture the last stable document footprint, not the URL fragment. A reader
  // may have scrolled well beyond News before resizing or rotating the screen.
  let layout: { end: number; runway: number; y: number; width: number; height: number; clearance: number } | undefined;
  function measure() {
    const clearance = header?.getBoundingClientRect().height ?? 90;
    const fits = frame.offsetHeight + clearance <= document.documentElement.clientHeight + 1;
    const pinned = !reduced.matches && fits;
    stage.toggleAttribute('data-scroll', pinned);
    stage.toggleAttribute('data-scroll-flow', !pinned && !reduced.matches && compact.matches);
    const box = stage.getBoundingClientRect();
    const end = box.bottom + window.scrollY;
    const runway = pinned ? box.height - frame.getBoundingClientRect().height : 0;

    if (layout && layout.y > 0 && Math.abs(end - layout.end) > 1) {
      // Include the fragment margin below the header. Use an absolute target so
      // browsers that already anchored the page won't apply the delta twice.
      const pastHero = layout.end - layout.y <= layout.clearance + 48;
      const target = pastHero ? layout.y + (end - layout.end)
        : !pinned && layout.runway ? Math.max(0, layout.y - layout.runway)
        : null;
      if (target !== null && Math.abs(target - window.scrollY) > 1) {
        window.scrollTo({ top: target, behavior: 'instant' });
      }
    }
    layout = { end, runway, y: window.scrollY, width: innerWidth, height: innerHeight, clearance };
    schedule();
  }

  if (typeof dialog.showModal === 'function') {
    open.hidden = false;
    get('[data-still]').hidden = true;
    open.onclick = () => {
      // One interactive figure in a modal. Refer to the original SVG's paint servers.
      preview = art.cloneNode(true) as SVGSVGElement;
      preview.querySelector('defs')?.remove();
      get('.plotter-preview').replaceChildren(preview);
      thumb.value = String(Math.round(previous * 1000));
      previous = -1;
      dialog.showModal();
      draw(+thumb.value / 1000);
    };
    dialog.onclose = () => {
      if (dialog.open) return; // A queued close must not clean up a reopened study.
      previous = -1;
      preview?.remove();
      preview = undefined;
      sample();
      // Native close restores the launcher synchronously. If the user already
      // continued into search or another control, that newer focus wins.
      if (document.activeElement === document.body) open.focus({ preventScroll: true });
    };
    thumb.oninput = () => draw(+thumb.value / 1000);
    choices.forEach((choice, index) => choice.onclick = () => {
      selected = index;
      curve = trajectory(selected);
      setPath();
      draw(+thumb.value / 1000);
    });
    get('.plotter-export').onclick = () => {
      const text = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-211 -211 422 422"><title>' +
        curves[selected] + ' · Horace Chan</title><path d="' + curve.path + '" fill="none" stroke="#fa4b21" stroke-width="1.65"/></svg>';
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([text], { type: 'image/svg+xml' }));
      link.download = curves[selected].toLowerCase() + '.svg';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    };
  }

  setPath();
  measure();
  addEventListener('scroll', () => {
    // Some browsers emit a scroll adjustment before delivering resize.
    if (layout && layout.width === innerWidth && layout.height === innerHeight) layout.y = window.scrollY;
    schedule();
  }, { passive: true });
  addEventListener('resize', measure, { passive: true });
  addEventListener('pageshow', measure);
  reduced.addEventListener('change', measure);
  compact.addEventListener('change', measure);
  new ResizeObserver(measure).observe(frame);
}

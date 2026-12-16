import 'img-comparison-slider';
import type { HTMLImgComparisonSliderElement } from 'img-comparison-slider';

export function enhanceComparison(slider: HTMLImgComparisonSliderElement) {
  if (!slider.classList.contains('rendered')) return;
  slider.tabIndex = 0;
  slider.setAttribute('role','slider');
  slider.setAttribute('aria-label', '原结构所占比例');
  slider.setAttribute('aria-valuemin','0');
  slider.setAttribute('aria-valuemax','100');
  slider.setAttribute('aria-describedby','hc-instruction');
  const controls = document.querySelector<HTMLElement>('.hc-compare-controls')!;
  controls.hidden = false;
  document.querySelector<HTMLElement>('#hc-instruction span')!.hidden = false;
  const buttons = controls.querySelectorAll<HTMLButtonElement>('[data-split]');
  function reflect() {
    const value = Math.round(slider.value);
    slider.setAttribute('aria-valuenow', String(value));
    slider.setAttribute('aria-valuetext', '原结构 ' + value + '%，自由体图 ' + (100-value) + '%');
    buttons.forEach(button => button.setAttribute('aria-pressed', String(Number(button.dataset.split) === value)));
  }
  // The slider already distinguishes a horizontal drag from a vertical scroll,
  // but its focused touchstart path moves immediately before that distinction.
  // Clear previous touch focus before that path; the component refocuses on drag.
  slider.addEventListener('touchstart', () => {
    if (document.activeElement === slider) slider.blur();
  }, { capture: true, passive: true });
  slider.addEventListener('slide', reflect);
  buttons.forEach(button => button.onclick = () => {
    slider.value = Number(button.dataset.split);
    reflect();
  });
  slider.addEventListener('keydown', event => {
    const value = Number(slider.value);
    const next: Record<string, number> = {
      Home: 0, End: 100, ArrowLeft: value-5, ArrowDown: value-5, ArrowRight: value+5, ArrowUp: value+5,
    };
    if (!Object.hasOwn(next, event.key)) return;
    event.preventDefault();
    slider.value = Math.max(0, Math.min(100, next[event.key]));
    reflect();
  });
  reflect();
}

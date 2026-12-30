import { FK, HOME } from './fk.mjs';
import { scene } from './drawing.mjs';

export function connectFk(root) {
  if (root.dataset.connected) return;
  root.dataset.connected = 'true';
  const $ = selector => root.querySelector(selector);
  const knobs = [...root.querySelectorAll('[data-joint]')];
  const svg = $('[data-fk-drawing]');
  const canvas = $('canvas');
  const button = $('[data-fk-toggle]');
  const status = $('[data-fk-status]');
  let draw3d, mode = false;
  function update() {
    const f = FK(knobs.map(x => +x.value));
    f.values.forEach((v, i) => $('[data-angle="' + i + '"]').value = v + '°');
    f.tip.forEach((v, i) => $('[data-tcp="' + i + '"]').value = (Math.abs(v) < .05 ? 0 : v).toFixed(1));
    svg.innerHTML = scene(f); // Generated exclusively from finite joint values; no textual/user markup.
    if (mode) draw3d(f);
  }
  for (const k of knobs) { k.disabled = false; k.oninput = update; }
  const reset = $('[data-fk-reset]');
  reset.disabled = false;
  reset.onclick = () => { knobs.forEach((x, i) => x.value = HOME[i]); update(); };
  button.hidden = false;
  function flat(label = 'AXONOMETRIC · 2D') {
    mode = false;
    svg.style.display = '';
    canvas.hidden = true;
    status.textContent = label;
    button.textContent = 'Open 3D view ↗';
  }
  function fallback(label) {
    flat(label);
    button.hidden = true;
    knobs[0].focus({ preventScroll: true });
  }
  button.onclick = async () => {
    if (mode) { flat(); return; }
    button.disabled = true;
    try {
      if (!draw3d) {
        const m = await import('./render.mjs');
        draw3d = m.init3D(canvas, () => fallback('WEBGL LOST · 2D'));
      }
      canvas.hidden = false;
      svg.style.display = 'none';
      mode = true;
      status.textContent = '3D · DRAG TO ORBIT';
      button.textContent = 'Back to drawing';
      update();
    } catch {
      fallback('3D UNAVAILABLE · 2D');
    } finally {
      button.disabled = false;
    }
  };
}

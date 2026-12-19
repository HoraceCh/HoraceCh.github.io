// Motion Studies 07: decorate the empty hint, never the query.
export function installSearchHintMotion(dialog: HTMLDialogElement) {
  const input = dialog.querySelector<HTMLInputElement>('[data-search-input]');
  const overlay = dialog.querySelector<HTMLElement>('[data-search-decode]');
  if (!input || !overlay) return;
  const allowed = matchMedia('(prefers-reduced-motion: no-preference) and (forced-colors: none)');
  const carrier = '·–:+/×';
  const symbols = '0123456789ABCDEF';
  let timer = 0;
  const stop = () => {
    clearTimeout(timer);
    timer = 0;
    delete dialog.dataset.searchDecoding;
    overlay.replaceChildren();
  };
  const start = () => {
    stop();
    if (!allowed.matches || input.value || !dialog.open) return;
    const words = input.placeholder.match(/\S+|\s+/gu) ?? [];
    const groups: { cell: HTMLSpanElement; ghost: HTMLSpanElement }[][] = [];
    for (const word of words) {
      if (!word.trim()) { overlay.append(word); continue; }
      const group = [];
      const wrapper = document.createElement('span');
      wrapper.className = 'site-search__decode-word';
      const chars = Array.from(word);
      for (const [i, char] of chars.entries()) {
        if (i > 2 || chars.length < 4) { wrapper.append(char); continue; }
        const cell = document.createElement('span');
        cell.className = 'site-search__decode-cell';
        const real = document.createElement('span');
        real.className = 'site-search__decode-letter';
        real.textContent = char;
        const ghost = document.createElement('span');
        ghost.className = 'site-search__decode-ghost';
        cell.append(real, ghost);
        wrapper.append(cell);
        group.push({ cell, ghost });
      }
      if (group.length) groups.push(group);
      overlay.append(wrapper);
    }
    if (!groups.length) return stop();
    const began = performance.now();
    const step = () => {
      const elapsed = performance.now() - began;
      if (!dialog.open || input.value || elapsed >= 1050) return stop();
      groups.forEach((group, g) => group.forEach(({ cell, ghost }, i) => {
        const phase = elapsed - g * 116 - i * 54;
        const mode = phase < 120 ? 'carrier' : phase < 390 ? 'read' : phase < 540 ? 'lock' : 'idle';
        cell.dataset.decode = mode;
        const pool = mode === 'carrier' ? carrier : symbols;
        ghost.textContent = pool[(g * 3 + i + Math.floor(Math.max(0, phase) / 155)) % pool.length];
      }));
      dialog.dataset.searchDecoding = 'true';
      timer = window.setTimeout(step, 115);
    };
    step();
  };
  new MutationObserver(() => dialog.open ? start() : stop())
    .observe(dialog, { attributes: true, attributeFilter: ['open'] });
  input.addEventListener('input', stop);
  input.addEventListener('compositionstart', stop);
  window.addEventListener('pagehide', stop);
  allowed.addEventListener('change', stop);
  start();
}

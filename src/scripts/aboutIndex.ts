// Follow native fragments; never intercept links, move focus or write history.
const index = document.querySelector<HTMLElement>('.about-index');
if (index) {
  const entries = [...index.querySelectorAll<HTMLAnchorElement>('a[href^="#"]')].flatMap(link => {
    const heading = document.getElementById(link.hash.slice(1));
    return heading ? [{ link, heading }] : [];
  });

  let current: HTMLAnchorElement | undefined;
  let anchor = location.hash;
  let anchorY: number | undefined;
  let frame = 0;

  function update() {
    frame = 0;
    const first = entries[0];
    if (!first) return;
    const y = window.scrollY;
    const bottom = y > 1 && y + innerHeight >= document.documentElement.scrollHeight - 2;
    const offset = Number.parseFloat(getComputedStyle(first.heading).scrollMarginTop) || 0;
    const line = offset + Math.min(72, Math.max(24, (innerHeight - offset) * .12));
    const target = entries.find(entry => entry.link.hash === anchor);
    let selected = first.link;

    if (anchorY !== undefined && Math.abs(y - anchorY) > 2) clearAnchor();
    if (target && anchor) {
      const top = target.heading.getBoundingClientRect().top;
      // Several short final sections can land at the same scroll position.
      // Keep the explicit choice there until the reader scrolls again.
      if (anchorY !== undefined || Math.abs(top - offset) <= 3 || (bottom && top >= offset - 3 && top < innerHeight)) {
        selected = target.link;
        anchorY = y;
      }
    }

    if (anchorY === undefined) {
      if (bottom) {
        selected = entries.at(-1)!.link;
      } else if (y > 1) {
        for (const { link, heading } of entries) {
          if (heading.getBoundingClientRect().top <= line) selected = link;
          else break;
        }
      }
    }

    if (current !== selected) {
      current?.removeAttribute('aria-current');
      selected.setAttribute('aria-current', 'location');
      current = selected;
    }
  }

  function clearAnchor() {
    anchor = '';
    anchorY = undefined;
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(update);
  }
  function followAnchor(hash = location.hash) {
    anchor = hash;
    anchorY = undefined;
    schedule();
  }

  index.addEventListener('click', event => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    const link = (event.target as Element).closest<HTMLAnchorElement>('a[href^="#"]');
    if (link) followAnchor(link.hash);
  });
  addEventListener('hashchange', () => followAnchor());
  addEventListener('pageshow', schedule);
  addEventListener('resize', schedule);
  addEventListener('scroll', schedule, { passive: true });
  document.fonts.ready.then(schedule);
  schedule();
}

// Follow native fragments; never intercept links, move focus or write history.
const index = document.querySelector<HTMLElement>('.about-index');
if (index) {
  const entries = [...index.querySelectorAll<HTMLAnchorElement>('a[href^="#"]')].flatMap(link => {
    const heading = document.getElementById(link.hash.slice(1));
    return heading ? [{ link, heading }] : [];
  });

  let current: HTMLAnchorElement | undefined;
  let frame = 0;
  function update() {
    frame = 0;
    if (!entries.length) return;
    const offset = Number.parseFloat(getComputedStyle(entries[0].heading).scrollMarginTop) || 0;
    const end = Math.ceil(scrollY + innerHeight) >= document.documentElement.scrollHeight;
    const line = offset + Math.max(0, innerHeight - offset) * .32;
    let selected = entries[0].link;
    for (const { link, heading } of entries) {
      const top = heading.getBoundingClientRect().top;
      // At the end of a short document several fragments share one final scroll position.
      if (link.hash === location.hash && (Math.abs(top - offset) <= 2 ||
          (end && top >= offset - 2 && top < innerHeight))) {
        selected = link;
        break;
      }
      if (scrollY > 0 && (top <= line || end)) selected = link;
    }
    if (current !== selected) {
      current?.removeAttribute('aria-current');
      selected.setAttribute('aria-current', 'location');
      current = selected;
    }
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(update);
  }
  addEventListener('hashchange', schedule);
  addEventListener('pageshow', schedule);
  addEventListener('resize', schedule);
  addEventListener('scroll', schedule, { passive: true });
  document.fonts.ready.then(schedule);
  update();
}

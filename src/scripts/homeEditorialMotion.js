const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const fine = matchMedia('(hover: hover) and (pointer: fine)');
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const running = new WeakMap();
const animations = new Set();

function tween(el, stiffness, damping, duration, render, delay = 0) {
  running.get(el)?.cancel();
  if (reduced.matches) return;
  const steps = Math.ceil(duration / 16);
  const dt = duration / 1000 / steps / 4;
  let value = 0, velocity = 0;
  const frames = [render(0)];
  for (let n = 1; n <= steps; n++) {
    for (let sub = 0; sub < 4; sub++) {
      velocity += ((1 - value) * stiffness - velocity * damping) * dt;
      value += velocity * dt;
    }
    frames.push(render(n === steps ? 1 : value));
  }
  const animation = el.animate(frames, { duration, delay, fill: 'both' });
  running.set(el, animation);
  animations.add(animation);
  animation.finished.then(() => {
    // Drop finished effects. The underlying state is already correct.
    animation.cancel();
  }, () => {}).finally(() => animations.delete(animation));
}

const title = document.querySelector('[data-home-weight]');
const tagline = document.querySelector('[data-home-lens]');
let words = [], letters = [];
function segment(root, re, className) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  return nodes.flatMap(node => {
    const fragment = document.createDocumentFragment();
    const tiles = [];
    for (const part of node.textContent.match(re) || []) {
      if (!part.trim()) { fragment.append(part); continue; }
      const tile = document.createElement('span');
      tile.className = className;
      tile.textContent = part;
      fragment.append(tile);
      tiles.push(tile);
    }
    node.replaceWith(fragment);
    return tiles;
  });
}
if (title) {
  letters = segment(title, /./gu, 'home-weight-letter');
  let hit = -1;
  title.addEventListener('pointermove', e => {
    if (reduced.matches || !fine.matches) return;
    const i = letters.indexOf(e.target);
    if (i === -1 || i === hit) return;
    hit = i;
    letters.forEach((letter, n) => {
      if (Math.abs(i - n) > 3) return;
      tween(letter, 260, 22, 510, v => {
        const wave = Math.sin(Math.PI * clamp(v, 0, 1)) * (1 - Math.abs(i - n) / 4);
        return { webkitTextStrokeWidth: (wave * 0.031).toFixed(4) + 'em' };
      }, Math.abs(i - n) * 24);
    });
  }, { passive: true });
  title.addEventListener('pointerleave', () => { hit = -1; }, { passive: true });
}
if (tagline) {
  words = segment(tagline, /\s+|\S+/g, 'home-lens-word');
  tagline.addEventListener('pointerover', e => {
    if (reduced.matches || !fine.matches || !words.includes(e.target)) return;
    tween(e.target, 46, 13.6, 625, v => {
      const lift = Math.sin(Math.PI * clamp(v, 0, 1));
      return { transform: 'translateY(' + (-0.075 * lift) + 'em) scale(' + (1 + .12 * lift) + ')' };
    });
  }, { passive: true });
}

// DesignBookmark Weight Wave: keep its pointer and letter spring constants,
// but reserve each glyph's advance and use the existing Instrument Sans axis.
function createResearchWeightWave(headings) {
  let frame = 0, active = null, previous = 0, start = 0, pointer = null;
  let center = -.16, velocity = 0, glyphs = [], headingBounds;
  const stop = () => {
    cancelAnimationFrame(frame);
    frame = 0;
    for (const glyph of glyphs) glyph.el.style.removeProperty('--research-weight');
    active = null;
    glyphs = [];
    pointer = null;
  };
  function tick(now) {
    if (!active || reduced.matches || document.hidden) return stop();
    const elapsed = (now - start) / 1000;
    if (pointer === null && elapsed > 1.05) return stop();
    const target = pointer ?? (-.2 + 1.4 * clamp(elapsed / .74, 0, 1));
    const dt = Math.min((now - previous) / 1000, 1 / 30) / 4;
    previous = now;
    for (let i = 0; i < 4; i++) {
      velocity += ((target - center) * 150 - velocity * 22) * dt;
      center += velocity * dt;
      for (const glyph of glyphs) {
        const d = (glyph.at - center) / .13;
        glyph.velocity += ((75 * Math.exp(-d * d) - glyph.value) * 260 - glyph.velocity * 22) * dt;
        glyph.value += glyph.velocity * dt;
      }
    }
    for (const glyph of glyphs) {
      glyph.el.style.setProperty('--research-weight', String(Math.round(clamp(625 + glyph.value, 600, 700))));
    }
    frame = requestAnimationFrame(tick);
  }
  function play(heading, event) {
    if (!heading || reduced.matches || document.hidden) return;
    if (heading === active && event) {
      // The current heading may have scrolled since the preceding pointer event.
      const rect = heading.getBoundingClientRect();
      pointer = clamp((event.clientX - rect.left) / (headingBounds.width || 1), -.15, 1.15);
      return;
    }
    stop();
    active = heading;
    const nodes = [...heading.querySelectorAll('[data-research-glyph]')];
    headingBounds = heading.getBoundingClientRect();
    const rects = nodes.map(el => el.getBoundingClientRect());
    const span = Math.max(1, ...rects.map(rect => rect.right - headingBounds.left));
    headingBounds = {width: span};
    glyphs = nodes.map((el, i) => ({
      el, at: (rects[i].left + rects[i].width / 2 - rects[0].left) / span, value: 25, velocity: 0,
    }));
    if (event) pointer = clamp((event.clientX - rects[0].left) / span, -.15, 1.15);
    start = previous = performance.now();
    center = -.16;
    velocity = 0;
    frame = requestAnimationFrame(tick);
  }
  headings.forEach(heading => {
    heading?.addEventListener('pointermove', event => {
      if (fine.matches && !heading.hasAttribute('data-melting')) play(heading, event);
    }, {passive: true});
    heading?.addEventListener('pointerleave', () => {
      if (pointer !== null && active === heading) stop();
    }, {passive: true});
  });
  return {play, stop};
}

const roll = document.querySelector('[data-home-research]');
const terms = roll && [...roll.querySelectorAll('[data-home-term]')];
const rail = roll?.querySelector('[data-research-rail]');
const picks = roll && [...roll.querySelectorAll('[data-research-pick]')];
const pause = roll?.querySelector('[data-research-toggle]');
const controlText = pause?.querySelector('[data-research-control-text]');
const shackle = pause?.querySelector('[data-research-shackle]');
const fill = pause?.querySelector('[data-research-toggle-fill]');
const headings = terms?.map(term => term.querySelector?.('[data-research-weight]')) ?? [];
const weight = createResearchWeightWave(headings);
let selected = 0, rotation = 0, watching = false, paused = false;
let observer, hold = null, fillAnimation, suppressResumeClick = false;
const dwell = 3200;
const holdMs = 1200;

function clearRotation() {
  clearTimeout(rotation);
  rotation = 0;
}

// DesignBookmark Goo Morph (morph.js): the text uses a timed smoothstep, not
// the spring engine. Native keyframes avoid an idle requestAnimationFrame loop.
const meltDuration = 1050;
let stopMelt;
function meltPaint(visibility) {
  const blur = Math.min(100, 8 / Math.max(visibility, .001) - 8);
  return {filter: 'blur(' + blur.toFixed(2) + 'px)', opacity: visibility ** .4};
}
const arrivingPaint = Array.from({length: 65}, (_, i) => {
  const t = i / 64;
  return meltPaint(t * t * (3 - 2 * t));
});
const departingPaint = [...arrivingPaint].reverse();

function settleResearch() {
  stopMelt?.();
}

// Only the title is filtered. The semantic h3 stays in place and the question
// remains readable, outside the threshold field, even during a rapid selection.
function meltResearchTitle(from, to) {
  const oldInk = from?.querySelector('[data-research-title-ink]');
  const newInk = to?.querySelector('[data-research-title-ink]');
  if (!oldInk || !newInk || reduced.matches) return;
  const ghost = oldInk.cloneNode(true);
  ghost.setAttribute('data-outgoing', '');
  to.append(ghost);
  to.setAttribute('data-melting', '');
  // Set inline so the fragment resolves against this page, not its CSS asset.
  to.style.filter = 'url("#research-title-melt")';
  const options = {duration: meltDuration, easing: 'linear', fill: 'both'};
  const leaving = ghost.animate(departingPaint, options);
  const arriving = newInk.animate(arrivingPaint, options);
  const finish = () => {
    if (stopMelt !== finish) return;
    stopMelt = undefined;
    leaving.cancel();
    arriving.cancel();
    ghost.remove();
    to.style.removeProperty('filter');
    to.removeAttribute('data-melting');
  };
  stopMelt = finish;
  Promise.all([leaving.finished, arriving.finished]).then(finish, finish);
}

function syncResearchTopics() {
  roll.dataset.term = String(selected);
  terms.forEach((term, index) => term.setAttribute('aria-hidden', String(index !== selected)));
  picks.forEach((pick, index) => pick.setAttribute('aria-pressed', String(index === selected)));
}
function showResearchTerm(next) {
  if (next === selected) return;
  settleResearch();
  weight.stop();
  const previous = selected;
  selected = next;
  syncResearchTopics();
  meltResearchTitle(headings[previous], headings[selected]);
}

function scheduleRotation() {
  clearRotation();
  if (!watching || paused || hold || reduced.matches || document.hidden) return;
  rotation = window.setTimeout(() => {
    showResearchTerm((selected + 1) % terms.length);
    scheduleRotation();
  }, dwell);
}

function setResearchPaused(value) {
  paused = value;
  pause.toggleAttribute('data-paused', paused);
  if (controlText) controlText.textContent = paused ? 'Resume rotation' : 'Hold to pause';
  if (shackle) tween(shackle, paused ? 1300 : 260, paused ? 30 : 24, 300, v =>
    ({transform: 'translateY(' + (paused ? -2 * (1 - v) : -2 * v) + 'px)'}));
  if (paused) weight.stop();
  scheduleRotation();
}

function resetRoll() {
  clearRotation();
  settleResearch();
  weight.stop();
  cancelHold(false);
  if (!roll || terms.length < 2 || picks.length !== terms.length || !rail || !pause ||
      !('IntersectionObserver' in window) || typeof terms[0].animate !== 'function') return;
  observer?.disconnect();
  watching = false;
  rail.hidden = reduced.matches;
  if (reduced.matches) {
    delete roll.dataset.term;
    terms.forEach(term => term.removeAttribute('aria-hidden'));
    return;
  }
  syncResearchTopics();
  observer = new IntersectionObserver(([entry]) => {
    watching = entry.isIntersecting;
    if (!watching) { weight.stop(); settleResearch(); }
    scheduleRotation();
  }, { threshold: .25 });
  observer.observe(roll);
}

picks?.forEach((pick, index) => {
  pick.addEventListener('click', () => {
    setResearchPaused(true);
    showResearchTerm(index);
  });
});
function cancelHold(restart = true) {
  if (!hold) return;
  const progress = clamp((performance.now() - hold.started) / holdMs, 0, 1);
  clearTimeout(hold.timer);
  hold = null;
  pause.toggleAttribute('data-holding', false);
  if (controlText && !paused) controlText.textContent = 'Hold to pause';
  fillAnimation?.cancel();
  if (restart && fill) tween(fill, 260, 14, 330, v =>
    ({transform: 'scaleX(' + Math.max(0, progress * (1 - v)) + ')'}));
  if (restart) scheduleRotation();
}

pause?.addEventListener('pointerdown', event => {
  suppressResumeClick = false;
  if (paused || hold || event.button !== 0 || event.isPrimary === false) return;
  clearRotation();
  weight.stop();
  const started = performance.now();
  const timer = window.setTimeout(() => {
    suppressResumeClick = true;
    cancelHold(false);
    setResearchPaused(true);
    settleResearch();
  }, holdMs);
  hold = {started, timer, pointer: event.pointerId};
  pause.toggleAttribute('data-holding', true);
  if (controlText) controlText.textContent = 'Pausing…';
  if (fill) {
    running.get(fill)?.cancel();
    fillAnimation = fill.animate([{transform: 'scaleX(0)'}, {transform: 'scaleX(1)'}],
      {duration: holdMs, fill: 'both'});
  }
});
// Touch has implicit pointer capture: moving off the pill need not fire pointerleave.
pause?.addEventListener('pointermove', event => {
  if (!hold || event.pointerId !== hold.pointer || event.pointerType === 'mouse') return;
  const box = pause.getBoundingClientRect();
  if (event.clientX < box.left || event.clientX > box.right ||
      event.clientY < box.top || event.clientY > box.bottom) cancelHold();
}, {passive: true});
for (const event of ['pointerup', 'pointercancel', 'pointerleave', 'lostpointercapture']) {
  pause?.addEventListener(event, e => { if (hold?.pointer === e.pointerId) cancelHold(); });
}
pause?.addEventListener('contextmenu', event => { if (hold) event.preventDefault(); });
pause?.addEventListener('blur', () => cancelHold());
window.addEventListener('blur', () => cancelHold());
pause?.addEventListener('click', event => {
  // Slower intentional holds are for pointers; keyboard/assistive activation stays immediate.
  if (!paused && event.detail > 0) return;
  // The pointer's release after a successful hold must not immediately resume.
  if (event.detail > 0 && suppressResumeClick) return;
  setResearchPaused(!paused);
  if (paused) settleResearch();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    settleResearch();
    weight.stop();
    cancelHold(false);
  }
  scheduleRotation();
});
window.addEventListener('pagehide', () => { settleResearch(); weight.stop(); cancelHold(false); clearRotation(); });
window.addEventListener('pageshow', scheduleRotation);
resetRoll();

// DesignBookmark Magnetic Button springs, scoped to the primary Hero link.
for (const link of document.querySelectorAll('[data-plotter-magnet]')) {
  const tracks = [
    ['--mag-x', 170, 13, 'px', 0], ['--mag-y', 170, 13, 'px', 0],
    ['--label-x', 220, 15, 'px', 0], ['--label-y', 220, 15, 'px', 0],
    ['--mag-scale', 400, 18, '', 1],
  ].map(([name, k, c, unit, rest]) => ({name, k, c, unit, rest, x: rest, v: 0, target: rest}));
  let frame = 0, last = 0, point = null, pressed = false;
  const allowed = () => !reduced.matches && fine.matches && !document.hidden;
  function reset() {
    cancelAnimationFrame(frame);
    frame = 0;
    point = null;
    pressed = false;
    for (const track of tracks) {
      track.x = track.target = track.rest;
      track.v = 0;
      link.style.removeProperty(track.name);
    }
  }
  function tick(now) {
    if (!allowed()) return reset();
    const dt = Math.min((now - last) / 1000, 1 / 30) / 4;
    last = now;
    let pending = false;
    for (const t of tracks) {
      for (let i = 0; i < 4; i++) {
        t.v += ((t.target - t.x) * t.k - t.v * t.c) * dt;
        t.x += t.v * dt;
      }
      if (Math.abs(t.target - t.x) + Math.abs(t.v) > (t.unit ? .03 : .003)) pending = true;
      link.style.setProperty(t.name, t.x.toFixed(4) + t.unit);
    }
    frame = pending ? requestAnimationFrame(tick) : 0;
    if (!frame && !point) reset();
  }
  function update() {
    if (!allowed()) return reset();
    const [dx, dy] = point ?? [0, 0];
    const distance = Math.hypot(dx, dy);
    const pull = point && distance < 130 ? 1 - .35 * distance / 130 : 0;
    const targets = [
      clamp(dx * .32 * pull, -8, 8), clamp(dy * .38 * pull, -6, 6),
      clamp(dx * .14 * pull, -4, 4), clamp(dy * .18 * pull, -3, 3),
      pressed ? .94 : 1 + .025 * pull,
    ];
    tracks.forEach((track, index) => { track.target = targets[index]; });
    if (!frame) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
  }
  link.addEventListener('pointermove', event => {
    if (event.pointerType === 'touch') return;
    const rect = link.getBoundingClientRect();
    point = [event.clientX - rect.left - rect.width / 2, event.clientY - rect.top - rect.height / 2];
    update();
  }, {passive: true});
  link.addEventListener('pointerdown', event => {
    if (event.pointerType === 'touch' || event.button !== 0) return;
    pressed = true;
    update();
  }, {passive: true});
  link.addEventListener('pointerup', () => {
    if (pressed) tracks[4].v = 3;
    pressed = false;
    update();
  }, {passive: true});
  for (const type of ['pointerleave', 'pointercancel']) {
    link.addEventListener(type, () => { point = null; pressed = false; update(); }, {passive: true});
  }
  reduced.addEventListener('change', reset);
  fine.addEventListener('change', reset);
  window.addEventListener('pagehide', reset);
  document.addEventListener('visibilitychange', () => { if (document.hidden) reset(); });
}

document.querySelectorAll('[data-home-roll-link]').forEach(link => {
  const stack = link.querySelector('.home-link-stack');
  const run = () => {
    if (reduced.matches) return;
    const end = Number(link.matches(':focus-visible') || (fine.matches && link.matches(':hover')));
    if (link.dataset.rollState === String(end)) return;
    const computed = getComputedStyle(stack).transform;
    const from = computed === 'none' ? 0 : -new DOMMatrixReadOnly(computed).m42 / (stack.offsetHeight / 2 || 1);
    link.dataset.rollState = String(end);
    tween(stack, 380, 24, 415, v => ({ transform: 'translateY(' + (-50 * (from + (end - from) * v)) + '%)' }));
  };
  for (const event of ['pointerenter', 'pointerleave', 'focus', 'blur']) link.addEventListener(event, run);
});

function stop() {
  for (const animation of animations) animation.cancel();
}
reduced.addEventListener('change', () => {
  stop();
  document.querySelectorAll('[data-home-roll-link]').forEach(link => delete link.dataset.rollState);
  resetRoll();
});
window.addEventListener('pagehide', stop);

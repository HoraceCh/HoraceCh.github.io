import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const markup = read('../../src/components/home/ResearchDirections.astro');
const script = read('../../src/scripts/homeEditorialMotion.js');
const research = script.slice(script.indexOf('const roll ='), script.indexOf("// DesignBookmark Magnetic Button"));

function harness({reduce = false, animate = true} = {}) {
  const listen = () => ({
    listeners: new Map(), attrs: new Map(),
    addEventListener(name, handler) { this.listeners.set(name, handler); },
    setAttribute(name, value) { this.attrs.set(name, value); },
    removeAttribute(name) { this.attrs.delete(name); },
    toggleAttribute(name, value) { value ? this.attrs.set(name, '') : this.attrs.delete(name); },
    fire(name, event = {}) { this.listeners.get(name)?.(event); },
  });
  const picks = [listen(), listen(), listen()];
  const rail = {hidden: true};
  const copy = {textContent: 'Hold to pause'};
  // Resolve the fill against actual Astro markup, not a fabricated always-present node.
  const fills = [];
  const fill = {animate(frames, options) {
    const animation = {frames, options, canceled: false, cancel() { this.canceled = true; }};
    fills.push(animation);
    return animation;
  }};
  const toggle = {
    ...listen(),
    querySelector: selector => selector === '[data-research-control-text]' ? copy :
      selector === '[data-research-toggle-fill]' && /<span[^>]+\bdata-research-toggle-fill\b/.test(markup) ? fill : null,
    getBoundingClientRect: () => ({left: 10, top: 10, right: 154, bottom: 54}),
  };
  const document = {...listen(), hidden: false, querySelector: () => roll};
  const reduced = {matches: reduce};
  const effects = [];
  const makeInk = i => ({
    ...listen(), cloneNode: () => makeInk(i), remove() { this.removed = true; },
    animate(frames, options) {
      const effect = {term: i, frames, duration: options.duration, canceled: false,
        finished: new Promise(() => {}), cancel() { this.canceled = true; }};
      effects.push(effect);
      return effect;
    },
  });
  const terms = [0, 1, 2].map(i => {
    const ink = makeInk(i);
    const heading = {...listen(), querySelector: () => ink, append(ghost) { this.ghost = ghost; },
      style: {removeProperty(key) { delete this[key]; }}};
    return {...listen(), i, heading, querySelector: () => heading, animate: animate ? () => null : null};
  });
  const roll = {
    dataset: {},
    querySelector: selector => selector.includes('-rail') ? rail : toggle,
    querySelectorAll: selector => selector.includes('-pick') ? picks : terms,
  };
  let observer, timerId = 0;
  const timers = new Map();
  const className = class IntersectionObserver {
    constructor(callback) { this.callback = callback; }
    observe(target) { if (target === roll) observer = this; }
    disconnect() { observer = null; }
  };
  const window = {
    ...listen(),
    IntersectionObserver: className,
    setTimeout(callback, delay) { timers.set(++timerId, {callback, delay}); return timerId; },
  };
  const running = new WeakMap();
  runInNewContext(research, {
    document, window, reduced, IntersectionObserver: className,
    createResearchWeightWave: () => ({stop() {}, play() {}}), performance: {now: () => 100},
    clearTimeout: id => timers.delete(id),
    clamp: (n, min, max) => Math.max(min, Math.min(max, n)),
    running,
    tween(term, stiffness, damping, duration, render, delay = 0) {
      const effect = {term: term.i, duration, delay, start: render(0), end: render(1), canceled: false};
      effects.push(effect);
      running.set(term, {cancel: () => { effect.canceled = true; }});
    },
  });
  return {
    roll, terms, rail, picks, toggle, copy, effects, document, window, timers, fills,
    showing(isIntersecting) { observer?.callback([{isIntersecting}]); },
    tick(expectedDelay = 3200) {
      const next = timers.entries().next();
      assert.equal(next.done, false, 'expected one timer');
      const [id, {callback, delay}] = next.value;
      timers.delete(id);
      assert.equal(delay, expectedDelay);
      callback();
    },
  };
}

test('the research section keeps all three real questions in static HTML and reserves a common stage', () => {
  assert.match(markup, /<h2 id="home-research-label">Research directions<\/h2>/);
  assert.match(markup, /data-research-rail hidden data-pagefind-ignore/);
  for (const title of ['Robotics control', 'Embodied AI', 'Vision–language–action models']) {
    assert.ok(markup.includes(title), title);
  }
  assert.match(markup, /<ol class="research-topics" role="list">/);
  assert.match(markup, /<h3 aria-label=\{name\} data-research-weight>[\s\S]+?<\/h3>\s*<p>\{question\}<\/p>/);
  assert.match(markup, /\[data-term\] \.research-topic \{ grid-area: 1 \/ 1/);
  assert.doesNotMatch(markup, /aria-live/);
  assert.doesNotMatch(research, /scroll(Y|Top|Progress)|addEventListener\('scroll'/);
});

test('timed Goo Morph and manual selection keep one semantic topic and no residual filters', () => {
  const run = harness();
  assert.equal(run.rail.hidden, false);
  assert.equal(run.roll.dataset.term, '0');
  assert.equal(run.timers.size, 0);
  run.showing(true);
  run.tick();
  assert.equal(run.roll.dataset.term, '1');
  assert.equal(run.picks[1].attrs.get('aria-pressed'), 'true');
  const [outgoing, incoming] = run.effects;
  assert.equal(incoming.duration, 1050);
  assert.equal(incoming.frames[32].filter, 'blur(8.00px)');
  assert.equal(incoming.frames[32].opacity, .5 ** .4);
  assert.deepEqual(incoming.frames[32], outgoing.frames[32]);
  assert.equal(incoming.frames[0].opacity, 0);
  assert.equal(outgoing.frames[0].opacity, 1);
  assert.equal(run.terms[1].heading.style.filter, 'url("#research-title-melt")');
  assert.deepEqual(run.terms.map(term => term.attrs.get('aria-hidden')), ['true','false','true']);
  assert.deepEqual(run.effects.map(effect => effect.term), [0, 1]);

  run.picks[2].fire('click');
  assert.equal(run.roll.dataset.term, '2');
  assert.deepEqual(run.picks.map(pick => pick.attrs.get('aria-pressed')), ['false', 'false', 'true']);
  assert.equal(run.copy.textContent, 'Resume rotation');
  assert.equal(run.timers.size, 0);
  assert.ok(run.effects.slice(0, 2).every(effect => effect.canceled));
  assert.equal(run.terms[1].heading.ghost.removed, true);
  assert.equal(run.terms[1].heading.style.filter, undefined);

  run.toggle.fire('click');
  assert.equal(run.copy.textContent, 'Hold to pause');
  run.tick();
  assert.equal(run.roll.dataset.term, '0');
  run.toggle.fire('click');
  assert.equal(run.timers.size, 0);
  assert.ok(run.effects.slice(-2).every(effect => effect.canceled));
});

test('motion never starts offscreen or in a hidden document and retains a complete static fallback', () => {
  const run = harness();
  run.showing(true);
  assert.equal(run.timers.size, 1);
  run.showing(false);
  assert.equal(run.timers.size, 0);
  run.showing(true);
  run.document.hidden = true;
  run.document.fire('visibilitychange');
  assert.equal(run.timers.size, 0);
  run.document.hidden = false;
  run.document.fire('visibilitychange');
  assert.equal(run.timers.size, 1);
  run.window.fire('pagehide');
  assert.equal(run.timers.size, 0);
  for (const config of [{reduce: true}, {animate: false}]) {
    const fallback = harness(config);
    fallback.showing(true);
    assert.equal(fallback.rail.hidden, true);
    assert.equal(fallback.roll.dataset.term, undefined);
    assert.equal(fallback.timers.size, 0);
  }
});

test('short pointer press cancels; a completed hold pauses without release reopening it', () => {
  const run = harness();
  run.showing(true);
  const pointer = {button: 0, isPrimary: true, pointerId: 4};
  run.toggle.fire('pointerdown', pointer);
  assert.equal(run.toggle.attrs.has('data-holding'), true);
  assert.equal(run.copy.textContent, 'Pausing…');
  assert.equal(run.fills.length, 1, 'the actual markup must be wired to the timed fill');
  const [progress] = run.fills;
  assert.equal(progress.frames[0].transform, 'scaleX(0)');
  assert.equal(progress.frames[1].transform, 'scaleX(1)');
  assert.equal(progress.options.duration, 1200);
  run.toggle.fire('pointerup', pointer);
  assert.equal(progress.canceled, true);
  assert.equal(run.copy.textContent, 'Hold to pause');
  run.toggle.fire('click', {detail: 1});
  assert.equal(run.toggle.attrs.has('data-paused'), false);
  assert.equal(run.timers.size, 1);

  run.toggle.fire('pointerdown', pointer);
  run.tick(1200);
  run.toggle.fire('pointerup', pointer);
  run.toggle.fire('click', {detail: 1});
  assert.equal(run.toggle.attrs.has('data-paused'), true);
  assert.equal(run.copy.textContent, 'Resume rotation');
  assert.equal(run.timers.size, 0);
  run.toggle.fire('pointerdown', pointer);
  run.toggle.fire('click', {detail: 1});
  assert.equal(run.toggle.attrs.has('data-paused'), false);
  assert.equal(run.timers.size, 1);
});

test('touch drag-out and window blur cancel an incomplete hold without disabling rotation', () => {
  const run = harness();
  run.showing(true);
  const touch = {button: 0, isPrimary: true, pointerId: 7, pointerType: 'touch'};
  run.toggle.fire('pointerdown', touch);
  run.toggle.fire('pointermove', {...touch, pointerId: 8, clientX: 200, clientY: 23});
  assert.equal(run.toggle.attrs.has('data-holding'), true);
  run.toggle.fire('pointermove', {...touch, clientX: 200, clientY: 23});
  assert.equal(run.toggle.attrs.has('data-holding'), false);
  assert.equal(run.copy.textContent, 'Hold to pause');
  run.tick();
  assert.equal(run.roll.dataset.term, '1');
  run.toggle.fire('pointerdown', touch);
  run.window.fire('blur');
  assert.equal(run.toggle.attrs.has('data-holding'), false);
  run.tick();
  assert.equal(run.roll.dataset.term, '2');
});

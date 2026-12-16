import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { curves, point, pose, trajectory } from '../../src/utils/plotter.ts';

function read(path) {
  return readFileSync(path, 'utf8');
}

test('every closed curve keeps the physical pen on the stroke and the length mask monotone', () => {
  const distinct = new Set();
  const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, a + ' vs ' + b);
  assert.equal(curves.length, 3);
  for (let i = 0; i < curves.length; i++) {
    const { path, lengths } = trajectory(i);
    distinct.add(path);
    assert.match(path, /^M[-0-9., ]+Z$/);
    assert.equal(lengths.at(0), 0);
    assert.equal(lengths.at(-1), 1);
    assert.ok(lengths.every((v, k) => !k || v >= lengths[k - 1]));
    point(i, 0).forEach((n, axis) => close(n, point(i, 1)[axis]));
    for (let k = 0; k <= 200; k++) {
      const { x, y, shoulder, elbow } = pose(i, k / 200);
      const a = -shoulder * Math.PI / 180;
      const b = a - elbow * Math.PI / 180;
      close(530 + 270 * Math.cos(a) + 234 * Math.cos(b), 246 + x);
      close(360 + 270 * Math.sin(a) + 234 * Math.sin(b), 270 + y);
    }
  }
  assert.equal(distinct.size, curves.length);
});

test('Home paints a real static drawing and reserves the runway before News; controls stay in the study', () => {
  const html = read('dist/index.html');
  const hero = html.match(/<section [^>]*data-plotter[\s\S]*?<\/section>/)?.[0];
  assert.ok(hero);
  const study = hero.match(/<dialog [^>]*id="plotter-study"[\s\S]*?<\/dialog>/)?.[0];
  assert.ok(study);
  assert.match(hero, /<path data-trace[^>]*d="M[-0-9., ]+Z"/);
  assert.match(hero, /href="#recent-news">Skip drawing/);
  assert.match(hero, /prefers-reduced-motion: reduce/);
  assert.match(hero, /setAttribute\(['"]data-scroll/);
  assert.ok(html.indexOf(hero) < html.indexOf('id="recent-news"'));
  assert.doesNotMatch(hero.replace(study, ''), /<input [^>]*type="range"|<button [^>]*data-pattern/);
  assert.match(study, /type="range"/);
  assert.equal((study.match(/data-pattern=/g) ?? []).length, curves.length);
  const planes = [...hero.matchAll(/<image [^>]*href="(\/[^"]+\.webp)"/g)];
  assert.equal(planes.length, 3);
  for (const [, url] of planes) assert.ok(existsSync('dist' + url), url);
});

test('external enhancements stay local to real figures and preserve static fallbacks', () => {
  const media = [];
  for (const entry of readdirSync('dist/projects', { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const page = read('dist/projects/' + entry.name + '/index.html');
    if (!page.includes('data-view-image')) continue;
    media.push(entry.name);
    assert.match(page, /data-view-image[^>]*hidden[^>]*aria-haspopup="dialog"/);
    assert.match(page, /target="_blank" rel="noopener noreferrer"[^>]*>Open full-size image in new tab/);
  }
  assert.deepEqual(media.sort(), ['ai-retrieval-tool', 'robomaster-2026-engineering-robot']);
  const fbd = read('dist/notes/free-body-diagrams/index.html');
  const figure = fbd.match(/<figure class="hc-fbd"[^>]*data-pagefind-ignore="all"[\s\S]*?<\/figure>/)?.[0];
  assert.ok(figure);
  for (const slot of ['first', 'second']) {
    assert.ok(figure.includes('slot="' + slot + '"'));
  }
  assert.match(figure, /Aₓ = 0/);
  for (const page of ['dist/index.html', 'dist/notes/constraints-reactions/index.html', 'dist/projects/index.html']) {
    assert.doesNotMatch(read(page), /<img-comparison-slider|data-view-image/);
  }
});

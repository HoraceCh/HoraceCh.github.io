import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, sep } from 'node:path';
import test from 'node:test';

test('all public shells keep the approved Home mark and the same standalone tab icon', () => {
  const read = (page) => readFileSync(join('dist', page), 'utf8');
  const pages = readdirSync('dist', { recursive: true })
    .filter((file) => file.endsWith('.html') && !file.startsWith('search' + sep + 'pagefind-') && file !== 'googlecfd0383b3132bbae.html');
  assert.ok(pages.includes('index.html') && pages.includes(join('notes', 'index.html')));
  const mark = /<a class="hc-header__brand"[^>]*>[\s\S]*?<\/a>/g;
  const icon = /<link rel="icon" type="image\/svg\+xml" sizes="any" href="([^"]+)"/;
  const home = read('index.html');
  const brand = home.match(mark)?.[0];
  assert.ok(brand);
  assert.match(brand, /href="\/" aria-label="Horace Chan — Home"/);
  const svg = brand.match(/<svg[^>]+>/)?.[0] ?? '';
  for (const attr of ['viewBox="0 0 60 41"', 'width="40"', 'height="32"', 'aria-hidden="true"']) {
    assert.ok(svg.includes(attr), attr);
  }
  assert.match(brand, /M6 34 19 7M13\.5 20\.5h22M29 34 42 7/);
  assert.match(brand, /<circle[^>]*fill="#fa4b21"/);
  const url = home.match(icon)?.[1];
  assert.ok(url?.startsWith('/') && url.endsWith('.svg'), 'the vector favicon must resolve locally');
  assert.equal(read(url), readFileSync('src/assets/plotter/mark.svg', 'utf8'));
  for (const page of pages) {
    const html = read(page);
    assert.deepEqual(html.match(mark), [brand], page);
    assert.equal(html.match(icon)?.[1], url, page);
    assert.doesNotMatch(html, /\/brand\/horace-refined\//, page);
  }
});

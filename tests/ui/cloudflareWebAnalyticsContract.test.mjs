import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const BEACON_SRC = 'https://static.cloudflareinsights.com/beacon.min.js';
const BEACON_TOKEN = '9c7b8bc530a549818ff56411cb66d279';
const BEACON_SCRIPT_RE =
  /<script\b[^>]*type="module"[^>]*src="https:\/\/static\.cloudflareinsights\.com\/beacon\.min\.js"[^>]*data-cf-beacon="([^"]+)"[^>]*><\/script>/g;

function decodeHtmlAttr(value) {
  return value.replaceAll('&quot;', '"').replaceAll('&#34;', '"');
}

function extractBeacons(html) {
  return [...html.matchAll(BEACON_SCRIPT_RE)].map(([, raw]) => JSON.parse(decodeHtmlAttr(raw)));
}

test('Cloudflare Web Analytics component stays production-only and wired to active layouts', async () => {
  const [component, layout, gallery, eng404, legacy] = await Promise.all([
    readFile('src/components/CloudflareWebAnalytics.astro', 'utf8'),
    readFile('src/layouts/Layout.astro', 'utf8'),
    readFile('src/components/engineering/Gallery.astro', 'utf8'),
    readFile('engineering/pages/404.astro', 'utf8'),
    readFile('engineering/pages/[...legacy].astro', 'utf8'),
  ]);

  assert.match(component, /import\.meta\.env\.PROD/);
  assert.match(component, /is:inline/);
  assert.match(component, /type="module"/);
  assert.ok(component.includes(BEACON_SRC));
  assert.ok(component.includes(BEACON_TOKEN));

  assert.match(layout, /<CloudflareWebAnalytics\s*\/>/);
  assert.match(gallery, /!Astro\.url\.pathname\.startsWith\('\/search\/pagefind-'\)\s*&&\s*<CloudflareWebAnalytics\s*\/>/);
  assert.match(eng404, /<CloudflareWebAnalytics\s*\/>/);
  assert.doesNotMatch(legacy, /CloudflareWebAnalytics|cloudflareinsights/);
});

test('built HTML emits Cloudflare Web Analytics once on public pages and skips helper/handoff pages', async () => {
  for (const file of ['dist/index.html', 'dist/about/index.html', 'dist/notes/index.html', 'dist/404.html']) {
    const html = await readFile(file, 'utf8');
    assert.deepEqual(extractBeacons(html), [{ token: BEACON_TOKEN }], file);
  }

  for (const helper of ['dist/search/pagefind-en/index.html', 'dist/search/pagefind-zh/index.html']) {
    const html = await readFile(helper, 'utf8');
    assert.equal(extractBeacons(html).length, 0, helper);
  }

  if (existsSync('dist-engineering/index.html')) {
    for (const file of [
      'dist-engineering/index.html',
      'dist-engineering/projects/index.html',
      'dist-engineering/lab/index.html',
      'dist-engineering/archive/index.html',
      'dist-engineering/search/index.html',
      'dist-engineering/404.html',
    ]) {
      const html = await readFile(file, 'utf8');
      assert.deepEqual(extractBeacons(html), [{ token: BEACON_TOKEN }], file);
    }

    for (const excluded of [
      'dist-engineering/search/pagefind-en/index.html',
      'dist-engineering/search/pagefind-zh/index.html',
      'dist-engineering/about/index.html',
    ]) {
      const html = await readFile(excluded, 'utf8');
      assert.equal(extractBeacons(html).length, 0, excluded);
    }
  }
});

import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

async function page(slug) {
  return readFile(`dist/notes/${slug}/index.html`, 'utf8');
}

test('reading order uses the same adjacent published siblings in both native disclosures and the footer', async () => {
  const html = await page('c-pointers');
  const disclosures = [...html.matchAll(/<details class="note-order note-order--(rail|compact)"([^>]*)>([\s\S]*?)<\/details>/g)];
  assert.deepEqual(disclosures.map(entry => entry[1]), ['compact', 'rail']);
  for (const [, , attrs, body] of disclosures) {
    assert.match(attrs, /data-pagefind-ignore/);
    assert.equal((body.match(/aria-current="page"/g) ?? []).length, 1);
    assert.doesNotMatch(body, /href="\/notes\/c-pointers\/"/);
    assert.match(body, /href="\/notes\/c-functions\/"[\s\S]*aria-current="page"[\s\S]*href="\/notes\/c-control-flow\/"/);
  }
  assert.match(html, /<nav class="note-neighbors"[^>]*data-pagefind-ignore/);
  assert.match(html, /href="\/notes\/c-functions\/" rel="prev"/);
  assert.match(html, /href="\/notes\/c-control-flow\/" rel="next"/);
  assert.match(await page('c-control-flow'), /href="\/notes\/c-pointers\/" rel="prev"/);
});

test('path-only essays use the existing learning path; order ends do not wrap or expose index notes', async () => {
  const essay = await page('starting-this-personal-website');
  assert.match(essay, /href="\/notes\/paths\/ai-assisted-research-workflow\/"/);
  assert.match(essay, /href="\/notes\/ai-assisted-literature-workflow\/" rel="prev"/);
  assert.doesNotMatch(essay, /rel="next"/);
  assert.doesNotMatch(await page('c-program-structure'), /rel="prev"/);
  assert.doesNotMatch(await page('c-language'), /class="note-neighbors"/);
});

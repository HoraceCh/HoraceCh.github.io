import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

test('return-to-top is available once per page and keeps a native link and target', async () => {
  for (const page of ['index', 'about/index', 'zh/about/index', 'zh/resume/index', 'notes/index']) {
    const html = await readFile('dist/' + page + '.html', 'utf8');
    const links = html.match(/<a\b[^>]*data-back-to-top[^>]*>/g);
    assert.equal(links?.length, 1, page);
    assert.match(links[0], /\bhref="#page-top"/);
    assert.match(html, /<body\b[^>]*\bid="page-top"/);
    assert.doesNotMatch(links[0], /\bhidden(?:\s|=|>)/);
  }
});

test('About uses one chapter tracker on both languages while keeping fragments native', async () => {
  const ids = ['overview', 'education', 'experience', 'honors', 'elsewhere'];
  for (const [source, output] of [
    ['src/pages/about.astro', 'dist/about/index.html'],
    ['src/pages/zh/about.astro', 'dist/zh/about/index.html'],
  ]) {
    const code = await readFile(source, 'utf8');
    assert.match(code, /import ['"][.\u002f]+scripts\/aboutIndex['"]/);
    const html = await readFile(output, 'utf8');
    for (const id of ids) {
      assert.ok(html.includes('href="#' + id + '"'));
      assert.ok(html.includes('id="' + id + '"'));
    }
  }
});

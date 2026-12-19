import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

test('native disclosure exposes all accepted Home destinations and unchanged unique component targets', async () => {
  const html = await readFile('dist/index.html','utf8');
  assert.match(html, /<details[^>]*class="hc-header__disclosure"/);
  assert.match(html, /<summary[^>]*aria-controls="header-mobile-navigation"/);
  for (const id of ['recent-news','selected-works','honors']) {
    assert.equal((html.match(new RegExp('id="'+id+'"','g')) ?? []).length,1);
    assert.equal((html.match(new RegExp('id="'+id+'-heading"','g')) ?? []).length,1);
    assert.match(html,new RegExp('href="#'+id+'"[^>]*data-header-region'));
  }
  assert.match(html, /href="\/search\/"[^>]*data-search-trigger/);
  assert.match(html,/aria-label="Horace Chan — Home"/);
});
test('Home opts into region navigation while internal pages retain their own navigation state', async () => {
  const home = await readFile('dist/index.html','utf8');
  assert.match(home, /<header[^>]*data-home-v2="true"/);
  // Count actual links, not an occurrence in an inlined bundle.
  assert.equal((home.match(/<a\b[^>]*\sdata-header-region(?=[\s=>])/g) ?? []).length, 3);
  for (const page of ['dist/about/index.html','dist/projects/index.html','dist/projects/ai-retrieval-tool/index.html','dist/notes/index.html','dist/notes/c-arrays/index.html','dist/notes/archive/index.html']) {
    const html=await readFile(page,'utf8');
    assert.doesNotMatch(html,/<header[^>]*data-home-v2="true"|<a[^>]*data-header-region/);
  }
  const notes=await readFile('dist/notes/archive/index.html','utf8');
  assert.match(notes,/<a href="\/notes\/" aria-current="page"/);
});
test('desktop exposes four native routes and six byte-identical brand assets survive the build', async () => {
  const html=await readFile('dist/about/index.html','utf8');
  const desktop=html.match(/<nav class="hc-header__desktop"[\s\S]*?<\/nav>/)?.[0] ?? '';
  assert.deepEqual([...desktop.matchAll(/href="([^"]+)"/g)].map(m=>m[1]),['/projects/','/notes/','/about/','/resume/']);
  for (const kind of ['mark','wordmark']) for(const theme of ['light','dark','monochrome']) {
    const file='brand/horace-refined/horace-'+kind+'-'+theme+'.svg';
    assert.deepEqual(await readFile('astro-public/'+file),await readFile('dist/'+file));
  }
});

test('desktop and mobile share the approved priority and preserve current-page labels', async () => {
  const expected = [['/projects/', 'Projects'], ['/notes/', 'Notes'], ['/about/', 'About'], ['/resume/', 'Résumé']];
  for (const [file, current] of [
    ['index.html', null], ['projects/ai-retrieval-tool/index.html', '/projects/'],
    ['notes/archive/index.html', '/notes/'], ['about/index.html', '/about/'], ['resume/index.html', '/resume/'],
  ]) {
    const html = await readFile('dist/' + file, 'utf8');
    for (const className of ['hc-header__desktop', 'hc-header__panel']) {
      const nav = html.match(new RegExp('<nav[^>]*class="' + className + '"[^>]*>[\\s\\S]*?</nav>'))?.[0] ?? '';
      const links = [...nav.matchAll(/<a href="(\/[^"]*)"([^>]*)><span class="hc-header__nav-label">([^<]+)<\/span>/g)];
      assert.deepEqual(links.map(m => [m[1], m[3]]), expected);
      assert.deepEqual(links.filter(m=>m[2].includes('aria-current="page"')).map(m=>m[1]), current ? [current] : []);
    }
  }
});
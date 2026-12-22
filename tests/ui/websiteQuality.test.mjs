import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { test } from 'node:test';
import { fromHtml } from 'hast-util-from-html';

function* visit(node, lang, inProse = false) {
  const p = node.properties ?? {};
  lang = p.lang ?? lang;
  inProse ||= Object.hasOwn(p, 'dataNoteProse');
  yield {node, p, lang, inProse};
  for (const child of node.children ?? []) yield* visit(child, lang, inProse);
}

test('all published Chinese note shells speak English and all read-only GFM tasks have names', async () => {
  let chinese = 0, tasks = 0;
  for (const entry of await readdir('dist/notes', {withFileTypes:true})) {
    if (!entry.isDirectory()) continue;
    const html = await readFile('dist/notes/'+entry.name+'/index.html','utf8').catch(e => {
      if (e.code !== 'ENOENT') throw e;
      return '';
    });
    if (!html.includes('data-note-prose')) continue;
    const zh = html.includes('<html lang="zh-CN"');
    if (zh) chinese++;
    const shell = new Set();
    for (const {node,p,lang,inProse} of visit(fromHtml(html))) {
      if (node.type !== 'element') continue;
      if (zh && (['header','footer'].includes(node.tagName) || p.id === 'site-search-input' || p.className?.includes('skip-link'))) {
        assert.equal(lang,'en',entry.name+' / '+node.tagName); shell.add(p.id || node.tagName);
      }
      const uiLabels = ['Note breadcrumb','Essential note metadata','Note context','Note navigation',
        'Section outline','Incoming backlinks','Tags','Concepts'];
      const literal = node.children?.length === 1 && node.children[0].type === 'text' ? node.children[0].value : '';
      if (uiLabels.includes(p.ariaLabel) || node.tagName === 'dt' ||
          ['On this page','Properties','Outline','Backlinks','No section headings yet.'].includes(literal)) {
        assert.equal(lang,'en',entry.name+' '+(p.ariaLabel || literal));
      }
      if (zh && (p.className?.includes('note-prose') || p.className?.includes('note-outline-text') ||
            p.className?.includes('lead') || node.tagName === 'h1' || (p.ariaCurrent === 'page' && node.tagName === 'span'))) {
        assert.equal(lang,'zh-CN',entry.name+' language of authored text');
      }
      if (inProse && node.tagName === 'input' && p.type === 'checkbox' && p.disabled) {
        tasks++;
        assert.ok(p.ariaLabel?.trim(),entry.name+' task name');
      }
    }
    if (zh) assert.equal(shell.size,4,entry.name);
  }
  assert.ok(chinese > 0 && tasks > 0);
  console.log({ chinese, tasks });
});

test('Home uses the approved English honors; 404 does not advertise a nonexistent canonical', async () => {
  const home = await readFile('dist/index.html','utf8');
  const awards = JSON.parse(await readFile('src/data/about-honors.en.json','utf8'));
  const section = home.match(/<section[^>]*id="honors"[\s\S]*?<\/section>/)[0];
  for (const {title} of Object.values(awards)) assert.ok(section.includes(title),title);
  assert.doesNotMatch(section,/lang="zh-CN"/);
  const error = await readFile('dist/404.html','utf8');
  assert.match(error, /name="robots" content="noindex"/);
  assert.doesNotMatch(error, /rel="canonical"|property="og:url"/);
});

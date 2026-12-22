import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { test } from 'node:test';
import { fromHtml } from 'hast-util-from-html';
import { pairs } from '../../src/i18n/pairs.ts';
import { alternateLinks, otherLocale, pairAt } from '../../src/i18n/routing.ts';

const host = 'https://horacech.github.io';
const paths = Object.values(pairs).flatMap(pair => [pair.en, pair.zh]);
const distPath = route => join('dist', ...route.split('/').filter(Boolean), 'index.html');
const read = path => readFile(path, 'utf8');
const parse = async path => fromHtml(await read(path));
function select(node, pred, result = []) {
  if (node.type === 'element' && pred(node)) result.push(node);
  for (const child of node.children ?? []) select(child, pred, result);
  return result;
}
const prop = key => node => node.properties[key] != null;
const tags = tagName => node => node.tagName === tagName;
const klass = c => node => node.properties.className?.includes(c);
const getText = node => node.type === 'text' ? node.value : (node.children ?? []).map(getText).join('');
const hrefLang = node => node.properties.hrefLang ?? node.properties.hreflang;
const localeMeta = key => node => node.tagName === 'meta' && node.properties.property === key;

test('registry recognizes just static pairs; never infer a locale from a path prefix', () => {
  for (const [id, pair] of Object.entries(pairs)) {
    assert.equal(pairAt(pair.en)?.id, id);
    assert.equal(pairAt(pair.zh.slice(0, -1))?.locale, 'zh');
    assert.equal(otherLocale(otherLocale('en')), 'en');
    assert.deepEqual(alternateLinks(id, new URL(host)).map(link => link.href),
      [host + pair.en, host + pair.zh, host + pair.en]);
  }
  for (const path of ['/', '/zh/', '/zh/unknown/', '/zh/notes/', '/notes/', '/ABOUT/', '/about//']) {
    assert.equal(pairAt(path), undefined, path);
  }
});
for (const route of paths) {
  test(route + ' contains reciprocal metadata and one opposite locale link', async () => {
    const ast = await parse(distPath(route));
    const { id, locale, pair } = pairAt(route);
    const isZh = locale === 'zh';
    const [html] = select(ast, tags('html'));
    const [main] = select(ast, tags('main'));
    assert.equal(html.properties.lang, isZh ? 'zh-CN' : 'en');
    assert.equal(select(main, tags('h1')).length, 1);
    const canonical = select(ast, node => node.tagName === 'link' && node.properties.rel?.includes('canonical'));
    assert.deepEqual(canonical.map(link => link.properties.href), [host + route]);
    const links = select(ast, node => node.tagName === 'link' && node.properties.rel?.includes('alternate') && hrefLang(node));
    assert.deepEqual(links.map(link => [hrefLang(link),link.properties.href]), [
      ['en', host + pair.en], ['zh-CN', host + pair.zh], ['x-default', host + pair.en],
    ]);
    assert.deepEqual(select(ast, localeMeta('og:locale')).map(m => m.properties.content), [isZh ? 'zh_CN' : 'en_US']);
    assert.deepEqual(select(ast, localeMeta('og:locale:alternate')).map(m => m.properties.content), [isZh ? 'en_US' : 'zh_CN']);
    const switches = select(main, klass('locale-switch'));
    assert.equal(switches.length, 1);
    const [side] = select(main, klass('locale-side'));
    assert.ok(main.children.includes(side), 'the layout owns one shared slot outside About and Resume articles');
    assert.ok(select(side, klass('locale-switch')).includes(switches[0]));
    for (const region of select(main, n => klass('about-rail')(n) || klass('resume-kicker-row')(n))) {
      assert.equal(select(region, klass('locale-switch')).length, 0);
    }
    const linksInSwitch = select(switches[0], tags('a'));
    assert.deepEqual(linksInSwitch.map(a => [a.properties.href, hrefLang(a), a.properties.lang]),
      [[pair[otherLocale(locale)], isZh ? 'en' : 'zh-CN', isZh ? 'en' : 'zh-CN']]);
    assert.equal(linksInSwitch[0].properties.dataAstroPrefetch, 'viewport');
    const feedback = select(switches[0], klass('locale-switch__feedback'));
    assert.equal(feedback.length, 1);
    assert.equal(String(feedback[0].properties.ariaHidden), 'true');
    const messages = select(switches[0], node => node.properties.role === 'status');
    assert.equal(messages.length, 1);
    assert.ok(messages[0].properties.dataPending && messages[0].properties.dataDone);
    assert.equal(getText(messages[0]), '');
    assert.equal(switches[0].properties.dataMotion, undefined);
    assert.equal(select(switches[0], tags('button')).length, 0);
    assert.equal(select(switches[0], tags('script')).length, 0);
    assert.equal(switches[0].properties.dataPagefindIgnore, 'all');
    assert.equal(select(switches[0], node => node.properties.ariaCurrent === 'page').length, 1);
    assert.equal(select(ast, prop('dataPagefindBody')).length, 0);
    assert.equal(getText(select(ast, klass('skip-link'))[0]), isZh ? '跳到正文' : 'Skip to content');
    if (isZh) {
      const shells = select(ast, node => klass('pilot-english-shell')(node) && node.properties.lang === 'en');
      assert.equal(shells.length, 3);
      for (const landmark of ['header','footer','dialog']) assert.ok(shells.some(shell => select(shell,tags(landmark)).length));
    }
    if (isZh && id === 'about') {
      const chapters = select(select(main,klass('about-index'))[0], tags('a'));
      assert.deepEqual(chapters.map(chapter => chapter.properties.href), ['#overview','#education','#experience','#honors','#elsewhere']);
      for (const chapter of chapters) assert.equal(select(main,node => node.properties.id === chapter.properties.href.slice(1)).length,1);
    }
    if (isZh) {
      const copy = getText(main);
      for (const term of ['Hao Chen', '中国石油大学（北京）','SPR 机器人协会','2025 年 12 月','国家奖学金','全国赛三等奖','东部赛区','智信杯','挑战杯']) {
        assert.ok(copy.includes(term), term);
      }
      assert.doesNotMatch(copy, /学年度|至今/);
    }
  });
}
test('only two Chinese routes exist; Chinese Notes retains language and indexing, with no locale links', async () => {
  assert.deepEqual((await readdir(join('dist','zh'))).sort(), ['about','resume']);
  const findNote = async () => {
    for (const dir of await readdir(join('dist','notes'), { withFileTypes: true })) {
      if (!dir.isDirectory()) continue;
      const path = join('dist','notes',dir.name,'index.html');
      const html = await read(path).catch(() => '');
      if (html.startsWith('<!DOCTYPE html>') || html.includes('<html')) {
        if (/<html lang="zh-CN"/.test(html) && html.includes('data-pagefind-body')) return html;
      }
    }
  };
  const note = await findNote();
  assert.ok(note, 'expected existing searchable Chinese note');
  for (const html of [note, await read('dist/index.html'), await read(distPath('/projects/'))]) {
    assert.doesNotMatch(html, /<link rel="alternate" hreflang=|og:locale:alternate|data-pilot-locale=|class="locale-switch"/);
  }
});

test('only paired locale pages install early snapshot staging, without client routing', async () => {
  for (const route of ['/about/', '/zh/about/', '/resume/', '/zh/resume/']) {
    const html = await read(distPath(route));
    assert.match(html, /addEventListener\('pageswap'/);
    assert.match(html, /addEventListener\('pagereveal'/);
    assert.match(html, /if \(event\.viewTransition && otherLocale[^\n]+skipLocaleSnapshot\(event\.viewTransition\)/);
    assert.match(html, /transition\.skipTransition\(\)/);
    assert.doesNotMatch(html, /document\.startViewTransition\s*\(|<astro-island\b/);
  }
  const home = await read(distPath('/'));
  assert.doesNotMatch(home, /addEventListener\('pageswap'/);
  for (const path of ['/about/', '/zh/about/']) {
    const html = await read(distPath(path));
    for (const face of ['sourceserif4', 'caveat', 'outfit-400', 'outfit-500']) {
      assert.ok(html.includes('rel="preload" href="/fonts/about/' + face + '.woff2" as="font"'), face);
    }
  }
  assert.doesNotMatch(await read(distPath('/resume/')), /rel="preload" href="\/fonts\/about\//);
});

test('paired pages expose matching reading-position keys for translated entries', async () => {
  const attributes = (html, attr) => [...html.matchAll(new RegExp(attr + '="([^"]+)"', 'g'))].map(match => match[1]);
  for (const pair of ['/about/', '/resume/']) {
    const en = await read(distPath(pair));
    const zh = await read(distPath('/zh' + pair));
    const enItems = attributes(en, 'data-locale-item');
    assert.equal(enItems.length, pair === '/about/' ? 5 : 7);
    assert.equal(new Set(enItems).size, enItems.length);
    assert.deepEqual(attributes(zh, 'data-locale-item'), enItems);
    assert.deepEqual(attributes(zh, 'data-locale-section'), attributes(en, 'data-locale-section'));
  }
});

test('About pairs keep an intrinsic, noninteractive layout measure without duplicate accessible copy', async () => {
  const en = await parse(distPath('/about/'));
  const zh = await parse(distPath('/zh/about/'));
  const [copy] = select(en, klass('about-overview__copy'));
  const [measure] = select(zh, klass('about-overview__measure'));
  assert.equal(select(en, klass('about-overview__measure')).length, 0);
  assert.equal(String(measure.properties.ariaHidden), 'true');
  assert.ok('inert' in measure.properties);
  assert.equal(measure.properties.lang, 'en');
  assert.equal(measure.properties.dataPagefindIgnore, 'all');
  assert.equal(select(measure, tags('a')).length, 0);
  assert.deepEqual(select(measure, tags('p')).map(getText), select(copy, tags('p')).map(getText));
  const visible = select(zh, klass('about-overview__copy')).find(n => !klass('about-overview__measure')(n));
  assert.equal(select(visible, tags('p')).length, 3);
  assert.deepEqual(select(visible, tags('a')).map(a => a.properties.href), [
    '/projects/robomaster-2026-engineering-robot/',
    '/projects/ai-retrieval-tool/',
  ]);
  const html = await read(distPath('/zh/about/'));
  const dispatch = html.indexOf("document.dispatchEvent(new Event('about:geometry-ready'))");
  assert.ok(dispatch > html.indexOf('</footer>') && dispatch < html.indexOf('</body>'));
  assert.doesNotMatch(await read(distPath('/resume/')), /document\.dispatchEvent\(new Event\('about:geometry-ready'\)\)/);
});

test('About restores the real footer on parse, before a transient fallback can extend the page by 60px', async () => {
  const head = await read('src/components/LocaleTransitionHead.astro');
  const inline = head.match(/<script is:inline>([\s\S]*?)<\/script>/)[1];
  const from = 'http://example.test/about/';
  const location = new URL('/zh/about/', from);
  const documentEvents = {}, windowEvents = {}, classes = new Set(), writes = [];
  let stored = JSON.stringify({ from: '/about/', to: '/zh/about/', time: Date.now(), y: 1040, bottom: true, footerEdge: 0 });
  const section = { dataset: {}, getAttribute: () => 'honors' };
  const document = {
    readyState: 'loading',
    documentElement: { scrollHeight: 1900, classList: { add: s => classes.add(s), remove: s => classes.delete(s) } },
    addEventListener: (name, fn) => { documentEvents[name] = fn; },
    querySelectorAll: () => [section],
    querySelector: selector => selector === '.site-shell footer' ? { getBoundingClientRect: () => ({ bottom: 1840 - scope.scrollY }) } : null,
  };
  const scope = { URL, location, document, innerHeight: 800, scrollY: 0, requestAnimationFrame: () => {},
    performance: { getEntriesByType: () => [{ type: 'navigate' }] },
    sessionStorage: { getItem: () => stored, removeItem: () => { stored = null; } },
    window: {
      navigation: { activation: { navigationType: 'push', from: { url: from } } },
      addEventListener: (name, fn) => { windowEvents[name] = fn; },
      scrollTo: ({top}) => { scope.scrollY = top; writes.push(top); },
    },
  };
  runInNewContext(inline, scope);
  assert.ok(classes.has('about-locale-arrival'));
  documentEvents['about:geometry-ready']();
  assert.deepEqual(writes, [1040], 'must not paint the 1100px temporary bottom');
  document.documentElement.scrollHeight = 1840;
  document.readyState = 'complete';
  windowEvents.pageshow({ persisted: false });
  assert.deepEqual(writes, [1040], 'enhancement must not correct the position after paint');
});

test('only About holds the first render until the reading position can be restored', async () => {
  for (const route of ['/about/', '/zh/about/']) {
    const html = await read(distPath(route));
    const gate = html.match(/<link\b(?=[^>]*rel="expect")(?=[^>]*blocking="render")(?=[^>]*href="#about-first-frame")[^>]*>/);
    assert.ok(gate && gate.index < html.indexOf('</head>'), route + ' must block render in the initial head');
    const restore = html.indexOf("document.dispatchEvent(new Event('about:geometry-ready'))");
    const target = html.indexOf('id="about-first-frame"');
    assert.ok(restore > html.indexOf('</footer>') && target > restore, route + ' must restore before the gate opens');
  }
  for (const route of ['/resume/', '/zh/resume/', '/']) {
    assert.doesNotMatch(await read(distPath(route)), /about-first-frame/);
  }
});

test('LocaleSwitch styles stay scoped to pilot routes and do not leak into sitewide Layout CSS', async () => {
  const stylesFor = async (route) => {
    const html = await read(distPath(route));
    const sheets = [...html.matchAll(/<link rel="stylesheet" href="(\/[^"]+\.css)"/g)];
    const inline = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map(([, css]) => css);
    return [...(await Promise.all(sheets.map(([, href]) => read(join('dist', href))))), ...inline].join('\n');
  };
  for (const route of ['/about/', '/zh/about/', '/resume/', '/zh/resume/']) {
    assert.match(await stylesFor(route), /\.locale-switch__ink\b/, route);
  }
  for (const route of ['/', '/notes/', '/projects/']) {
    assert.doesNotMatch(await stylesFor(route), /\.locale-switch__ink\b|\.locale-switch__feedback\b/, route);
  }
});

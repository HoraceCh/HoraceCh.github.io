import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { fromHtml } from 'hast-util-from-html';

const ORIGIN = 'https://horacech.github.io';
const GSC_TOKEN = 'jN6DXiP8fNWDXrMPJq77DfEo39LFb4Cetcn7yLLjJz8';

function select(node, predicate, results = []) {
  if (node.type === 'element' && predicate(node)) results.push(node);
  for (const child of node.children ?? []) select(child, predicate, results);
  return results;
}

function textOf(node) {
  return node.type === 'text' ? node.value : (node.children ?? []).map(textOf).join('');
}

test('robots.txt allows public crawling and advertises the production sitemap', async () => {
  const robots = await readFile('dist/robots.txt', 'utf8');
  assert.match(robots, /^User-agent:\s*\*\r?$/m);
  assert.match(robots, /^Allow:\s*\/\r?$/m);
  assert.match(robots, /^Disallow:\s*\/pagefind\/\r?$/m);
  assert.match(robots, /^Sitemap:\s*https:\/\/horacech\.github\.io\/sitemap\.xml\r?$/m);
});

test('sitemap.xml lists canonical public routes, bilingual alternates, and excludes utility or unpublished routes', async () => {
  const xml = await readFile('dist/sitemap.xml', 'utf8');
  assert.match(xml, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
  assert.match(xml, /<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9" xmlns:xhtml="http:\/\/www\.w3\.org\/1999\/xhtml">/);
  assert.match(xml, /<\/urlset>\s*$/);

  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
  assert.ok(locs.length > 30, 'expected core pages, projects, notes, and structured browse pages');
  assert.equal(new Set(locs).size, locs.length, 'sitemap must not contain duplicate URLs');

  for (const loc of locs) {
    assert.ok(loc.startsWith(`${ORIGIN}/`), `unexpected sitemap origin: ${loc}`);
    assert.ok(loc.endsWith('/'), `sitemap URLs should use canonical trailing slash: ${loc}`);
  }

  for (const required of [
    `${ORIGIN}/`,
    `${ORIGIN}/about/`,
    `${ORIGIN}/zh/about/`,
    `${ORIGIN}/resume/`,
    `${ORIGIN}/zh/resume/`,
    `${ORIGIN}/projects/`,
    `${ORIGIN}/projects/ai-retrieval-tool/`,
    `${ORIGIN}/projects/robomaster-2026-engineering-robot/`,
    `${ORIGIN}/notes/`,
    `${ORIGIN}/notes/archive/`,
    `${ORIGIN}/notes/collections/`,
    `${ORIGIN}/notes/explore/`,
    `${ORIGIN}/notes/c-pointers/`,
    `${ORIGIN}/research/`,
    `${ORIGIN}/links/`,
    `${ORIGIN}/contact/`,
  ]) {
    assert.ok(locs.includes(required), `missing required sitemap URL: ${required}`);
  }

  for (const forbidden of [
    '/404.html',
    '/search/',
    '/search/pagefind-en/',
    '/search/pagefind-zh/',
    '/archives/',
    '/friends/',
    '/notes/tags/',
    '/notes/types/',
    '/notes/status/',
    '/projects/robotics-control-project-placeholder/',
    '/googlecfd0383b3132bbae.html',
    '/notes/figures/',
    '/licenses/notes-diagram-reader.txt',
  ]) {
    assert.ok(
      !locs.some((loc) => loc.includes(forbidden)),
      `sitemap must exclude non-indexable or unpublished route matching ${forbidden}`,
    );
  }

  for (const pair of [
    ['/about/', '/zh/about/'],
    ['/resume/', '/zh/resume/'],
  ]) {
    for (const route of pair) {
      const escaped = `${ORIGIN}${route}`.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const block = xml.match(new RegExp(`<url>\\s*<loc>${escaped}<\\/loc>[\\s\\S]*?<\\/url>`))?.[0];
      assert.ok(block, `expected url block for ${route}`);
      assert.match(block, new RegExp(`hreflang="en" href="${ORIGIN}${pair[0]}"`));
      assert.match(block, new RegExp(`hreflang="zh-CN" href="${ORIGIN}${pair[1]}"`));
      assert.match(block, new RegExp(`hreflang="x-default" href="${ORIGIN}${pair[0]}"`));
    }
  }
});

test('homepage exposes Google Search Console verification, factual JSON-LD, and complete social metadata', async () => {
  const verificationHtml = await readFile('dist/googlecfd0383b3132bbae.html', 'utf8');
  assert.equal(verificationHtml, 'google-site-verification: googlecfd0383b3132bbae.html');

  const html = await readFile('dist/index.html', 'utf8');
  const ast = fromHtml(html);

  const verificationTags = select(
    ast,
    (node) => node.tagName === 'meta' && node.properties.name === 'google-site-verification',
  );
  assert.equal(verificationTags.length, 1);
  assert.equal(verificationTags[0].properties.content, GSC_TOKEN);

  const jsonLdScripts = select(
    ast,
    (node) => node.tagName === 'script' && node.properties.type === 'application/ld+json',
  );
  assert.equal(jsonLdScripts.length, 1);
  const ld = JSON.parse(textOf(jsonLdScripts[0]));
  assert.equal(ld['@context'], 'https://schema.org');
  assert.ok(Array.isArray(ld['@graph']));
  const website = ld['@graph'].find((item) => item['@type'] === 'WebSite');
  const person = ld['@graph'].find((item) => item['@type'] === 'Person');
  assert.equal(website?.url, `${ORIGIN}/`);
  assert.equal(website?.name, 'Horace Chan');
  assert.equal(person?.name, 'Horace Chan');
  assert.equal(person?.alternateName, 'HAO CHEN');
  assert.ok(person?.sameAs?.includes('https://github.com/HoraceCh'));

  assert.equal(select(ast, (node) => node.tagName === 'title').length, 1);
  assert.equal(select(ast, (node) => node.tagName === 'meta' && node.properties.name === 'description').length, 1);
  assert.equal(select(ast, (node) => node.tagName === 'link' && node.properties.rel?.includes('canonical')).length, 1);
  assert.equal(select(ast, (node) => node.tagName === 'meta' && node.properties.name === 'robots').length, 0);

  const ogSiteName = select(ast, (node) => node.tagName === 'meta' && node.properties.property === 'og:site_name');
  assert.deepEqual(ogSiteName.map((node) => node.properties.content), ['Horace Chan']);

  const twitterTitle = select(ast, (node) => node.tagName === 'meta' && node.properties.name === 'twitter:title');
  assert.deepEqual(twitterTitle.map((node) => node.properties.content), ['Horace Chan']);
});

test('utility and legacy-moved routes emit noindex, follow while 404 retains strict noindex without canonical', async () => {
  for (const file of ['dist/search/index.html', 'dist/archives/index.html', 'dist/friends/index.html']) {
    const ast = fromHtml(await readFile(file, 'utf8'));
    const robots = select(ast, (node) => node.tagName === 'meta' && node.properties.name === 'robots');
    assert.deepEqual(robots.map((node) => node.properties.content), ['noindex, follow'], file);
    const canonical = select(ast, (node) => node.tagName === 'link' && node.properties.rel?.includes('canonical'));
    assert.equal(canonical.length, 1, file);
  }

  const notFoundAst = fromHtml(await readFile('dist/404.html', 'utf8'));
  const notFoundRobots = select(notFoundAst, (node) => node.tagName === 'meta' && node.properties.name === 'robots');
  assert.deepEqual(notFoundRobots.map((node) => node.properties.content), ['noindex']);
  assert.equal(
    select(notFoundAst, (node) => node.tagName === 'link' && node.properties.rel?.includes('canonical')).length,
    0,
  );
});

test('diagram notes, fallback diagram notes, and plain notes preserve canonical SEO metadata and sitemap eligibility', async () => {
  const xml = await readFile('dist/sitemap.xml', 'utf8');
  const locs = new Set([...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]));

  const cases = [
    { slug: 'statics', hasDiagram: true, hasImage: true },
    { slug: 'c-program-structure', hasDiagram: true, hasImage: true },
    { slug: '000', hasDiagram: true, hasImage: false },
    { slug: 'circular-linked-list', hasDiagram: true, hasImage: false },
    { slug: 'c-pointers', hasDiagram: false, hasImage: false },
    { slug: 'ai-assisted-literature-workflow', hasDiagram: false, hasImage: false },
  ];

  for (const { slug, hasDiagram, hasImage } of cases) {
    const expectedUrl = `${ORIGIN}/notes/${slug}/`;
    assert.ok(locs.has(expectedUrl), `expected sitemap URL for ${slug}`);

    const html = await readFile(`dist/notes/${slug}/index.html`, 'utf8');
    const ast = fromHtml(html);

    assert.equal(select(ast, (node) => node.tagName === 'title').length, 1, slug);
    assert.equal(select(ast, (node) => node.tagName === 'meta' && node.properties.name === 'description').length, 1, slug);
    const canonicals = select(ast, (node) => node.tagName === 'link' && node.properties.rel?.includes('canonical'));
    assert.deepEqual(canonicals.map((node) => node.properties.href), [expectedUrl], slug);
    const ogUrls = select(ast, (node) => node.tagName === 'meta' && node.properties.property === 'og:url');
    assert.deepEqual(ogUrls.map((node) => node.properties.content), [expectedUrl], slug);
    const ogSiteNames = select(ast, (node) => node.tagName === 'meta' && node.properties.property === 'og:site_name');
    assert.deepEqual(ogSiteNames.map((node) => node.properties.content), ['Horace Chan'], slug);
    const twitterTitles = select(ast, (node) => node.tagName === 'meta' && node.properties.name === 'twitter:title');
    assert.equal(twitterTitles.length, 1, slug);
    assert.equal(select(ast, (node) => node.tagName === 'meta' && node.properties.name === 'robots').length, 0, slug);

    const diagrams = select(ast, (node) => Object.hasOwn(node.properties ?? {}, 'dataNoteDiagram'));
    const images = select(ast, (node) => Object.hasOwn(node.properties ?? {}, 'dataDiagramImage'));
    assert.equal(diagrams.length > 0, hasDiagram, `${slug} diagram presence`);
    assert.equal(images.length > 0, hasImage, `${slug} rendered diagram image presence`);
  }
});

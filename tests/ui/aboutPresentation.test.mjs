import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const html = await readFile('dist/about/index.html', 'utf8');
const article = html.match(/<article class="identity-page about-page">([\s\S]*?)<\/article>/)?.[1];

test('About preserves the approved identity, learning interests and static reading order', () => {
  assert.ok(article);
  assert.match(html, /<h1 class="about-identity" id="home-v2-title"><span>Horace<\/span> <span>Chan\.<\/span><\/h1>/);
  assert.equal([...html.matchAll(/<h1\b/g)].length, 1);
  assert.match(html, /owner-approved-portrait-delivery-768\.webp/);
  assert.match(article, /aria-label="On this page"/);
  const plainText = article.replace(/<[^>]+>/g, '');
  const sectionIds = [...article.matchAll(/<h2 class="about-section__heading" id="([^"]+)"/g)].map(([, id]) => id);
  assert.deepEqual(sectionIds, ['overview', 'education', 'experience', 'elsewhere']);
  assert.match(article, /Robotics Engineering · Undergraduate/);
  for (const id of sectionIds) assert.ok(article.includes('href="#' + id + '"'));
  assert.ok(plainText.includes('Robotics Engineering undergraduate. My engineering experience includes mechanical design and robot integration.'));
  assert.ok(plainText.includes('I am studying embodied AI, Vision-Language-Action models, and robot control.'));
  assert.ok(article.indexOf('I am studying embodied AI') < article.indexOf('id="experience"'));
  assert.doesNotMatch(article, /<script|astro-island|<iframe|<form/);
});

test('Experience lists the confirmed association and does not mislabel portfolio projects', () => {
  const timeline = article.match(/<section class="about-section about-experience" aria-labelledby="experience">([\s\S]*?)<\/section>/)?.[1];
  assert.ok(timeline);
  assert.match(timeline, /<h2 class="about-section__heading" id="experience">Experience<\/h2>/);
  assert.match(timeline, /<ul class="about-experience__list" role="list">/);
  assert.equal([...timeline.matchAll(/<li\b/g)].length, 1);
  const affiliation = timeline.match(/<h3 lang="zh-CN">([\s\S]*?)<\/h3>/)?.[1];
  assert.ok(affiliation);
  assert.equal(affiliation.replace(/<[^>]+>/g, ''), 'SPR 机器人协会，中国石油大学（北京） (CUP)');
  assert.ok(affiliation.includes('<span class="about-experience__school">中国石油大学（北京） (CUP)</span>'));
  assert.match(timeline, /class="about-experience__mark" aria-hidden="true"/);
  assert.ok(timeline.includes("Society of Petroleum Robot"));
  assert.ok(timeline.includes('src="/images/about/spr-logo.jpeg" width="640" height="640" alt=""'));
  assert.ok(timeline.includes('<p class="about-experience__team" lang="zh-CN">机械组</p>'));
  assert.ok(timeline.includes('<time datetime="2025-12">2025.12</time> 至今'));
  assert.doesNotMatch(timeline, /AI Retrieval Tool|RoboMaster|\/projects\/|<script|astro-island/);
  for (const href of ['/projects/', '/resume/', '/notes/', '/contact/']) {
    assert.ok(article.includes('href="' + href + '"'));
  }
});

test('About metadata identifies the approved current major consistently', () => {
  assert.match(html, /<title>About \| Horace Chan<\/title>/);
  const descriptions = [...html.matchAll(/<meta (?:name="(?:description|twitter:description)"|property="og:description") content="([^"]*)"/g)].map(([,value]) => value);
  assert.deepEqual(descriptions, Array(3).fill("HAO CHEN (Horace Chan): Robotics Engineering background, engineering contributions, and current learning in robotics and embodied AI."));
  assert.match(html, /rel="canonical" href="https:\/\/horacech.github.io\/about\/"/);
});

test('About display type stays local, uses separate text weights and does not spill into other routes', async () => {
  const stylesFor = async (markup) => {
    const sheets = [...markup.matchAll(/<link rel="stylesheet" href="(\/[^"]+\.css)"/g)];
    return (await Promise.all(sheets.map(([, href]) => readFile('dist' + href, 'utf8')))).join('\n');
  };
  const css = await stylesFor(html);
  // Windows WebKit rendered the variable Outfit cut at the lightest axis even at 400.
  for (const face of ['sourceserif4', 'caveat', 'outfit-400', 'outfit-500']) {
    const url = '/fonts/about/' + face + '.woff2';
    assert.ok(css.includes(url), 'missing About type role: ' + face);
    assert.equal((await readFile('dist' + url)).toString('ascii', 0, 4), 'wOF2');
    const license = await readFile('dist/fonts/about/' + face.split('-')[0] + '-OFL.txt', 'utf8');
    assert.match(license, /SIL OPEN FONT LICENSE Version 1\.1/);
  }
  for (const page of ['index', 'notes/index', 'projects/index', 'resume/index']) {
    const other = await readFile('dist/' + page + '.html', 'utf8');
    assert.doesNotMatch(await stylesFor(other), /\/fonts\/about\//);
  }
});

test('About keeps a single native chapter bar and real destinations with no client router', async () => {
  const index = article.match(/<nav class="about-index" aria-label="On this page">([\s\S]*?)<\/nav>/)?.[1];
  assert.ok(index);
  const links = [...index.matchAll(/<a href="#([^"]+)">([^<]+)<\/a>/g)].map(([, id, label]) => [id, label]);
  assert.deepEqual(links, [['overview', 'Overview'], ['education', 'Education'], ['experience', 'Experience'], ['elsewhere', 'Elsewhere']]);
  for (const [id] of links) assert.equal(article.split(' id="' + id + '"').length, 2);
  const destinations = [...article.matchAll(/href="(\/[^"]+)"/g)].map(([, href]) => href);
  assert.deepEqual(destinations.sort(), [
    '/contact/', '/notes/', '/projects/', '/projects/ai-retrieval-tool/',
    '/projects/robomaster-2026-engineering-robot/', '/resume/',
  ]);
  for (const href of destinations) assert.match(await readFile('dist' + href + 'index.html', 'utf8'), /<main\b/);
  assert.match(html.trimEnd(), /<\/html>$/);
});


test('Education identifies the university, verified undergraduate program and anticipated finish without changing Experience', async () => {
  const education = article.match(/<section class="about-section" aria-labelledby="education">([\s\S]*?)<\/section>/)?.[1];
  assert.ok(education);
  assert.match(education, /<h3 lang="zh-CN"><a href="https:\/\/www\.cup\.edu\.cn\/">中国石油大学（北京） \(CUP\)<\/a><\/h3>/);
  assert.ok(education.includes('<p>Robotics Engineering · Undergraduate</p>'));
  assert.match(education, /<time datetime="2025-09">Sep 2025<\/time>[^<]*<time datetime="2029-06">Jun 2029<\/time><span class="about-education__expected"> \(expected\)<\/span>/);
  assert.match(education, /class="about-education__mark" aria-hidden="true"/);
  assert.doesNotMatch(education, /SPR|Society of Petroleum Robot|机械组/);
  const styles = [...html.matchAll(/<link rel="stylesheet" href="(\/[^"]+\.css)"/g)];
  const css = (await Promise.all(styles.map(([, path]) => readFile('dist' + path, 'utf8')))).join('\n');
  for (const theme of ['blue', 'white']) {
    const path = '/images/about/cup-emblem-' + theme + '.gif';
    assert.ok(css.includes(path), 'missing local ' + theme + ' CUP mark');
    const computedHash = createHash('sha256').update(await readFile('dist' + path)).digest('hex');
    assert.equal(computedHash, theme === 'blue'
      ? '994db78bdeba2b004a2287aa85dc70dd32682a5692c22929a5a459f2990f0ff3'
      : '14e7646a56aed4c242491aa1168549194060576fe19220a2ae9463afe9c011f6');
  }
});

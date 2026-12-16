import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { fromHtml } from 'hast-util-from-html';

const read = route => fromHtml(readFileSync(join('dist', route, 'index.html'), 'utf8'));
const all = (node, match) => [
  ...(node.type === 'element' && match(node) ? [node] : []),
  ...(node.children ?? []).flatMap(child => all(child, match)),
];
const byClass = (node, name) => all(node, item => item.properties.className?.includes(name));
const byTag = (node, tag) => all(node, item => item.tagName === tag);
const headingLinks = (node, tag) => byTag(node, tag).flatMap(h => byTag(h, 'a').map(a => a.properties.href));
const jumps = node => byTag(byClass(node, 'index-jumps')[0], 'a').map(link => ({
  href: link.properties.href,
  count: Number(byTag(link, 'small')[0]?.children[0]?.value),
}));

test('the Notes landing uses visible archive entries and functional local destinations', () => {
  const home = read('/notes/');
  const archive = read('/notes/archive/');
  const rows = headingLinks(archive, 'h4');
  const links = jumps(home);
  assert.equal(links.find(link => link.href === '/notes/archive/').count, rows.length);
  assert.equal(links.find(link => link.href === '#modules').count, byClass(home, 'module-directory-count').length);
  for (const { href } of links.filter(link => link.href.startsWith('#'))) {
    assert.equal(all(home, element => element.properties.id === href.slice(1)).length, 1, href);
  }
  const entries = byTag(byClass(home, 'reading-entrances')[0], 'a');
  assert.ok(entries.length > 0);
  assert.equal(new Set(entries.map(link => link.properties.href)).size, entries.length);
  for (const entry of entries) assert.ok(rows.includes(entry.properties.href), entry.properties.href);
});

test('archive categories are real native anchors with exact counts before enhancement', () => {
  const archive = read('/notes/archive/');
  const groups = byClass(archive, 'archive-note-group');
  const links = jumps(archive);
  assert.ok(groups.length > 0);
  assert.equal(byClass(archive, 'archive-tools')[0].properties.hidden, true);
  assert.equal(links.length, groups.length);
  for (const [index, group] of groups.entries()) {
    assert.equal(links[index].href, '#' + byTag(group, 'h3')[0].properties.id);
    assert.equal(links[index].count, byClass(group, 'archive-note-row').length);
    assert.equal(all(group, element => element.properties.hidden).length, 0);
  }
});

test('project details follow the exact visible Project Index, with neither wrapping nor missing peers', () => {
  const index = read('/projects/');
  const routes = byClass(index, 'project-card').flatMap(card => headingLinks(card, 'h3'));
  assert.ok(routes.length > 1);
  assert.equal(routes.length, new Set(routes).size);
  const links = jumps(index);
  const sections = byTag(byClass(index, 'projects-index')[0], 'section').filter(s => byClass(s, 'project-card').length);
  assert.equal(links.length, sections.length);
  for (const [i, section] of sections.entries()) {
    assert.equal(links[i].href, '#' + byTag(section, 'h2')[0].properties.id);
    assert.equal(links[i].count, byClass(section, 'project-card').length);
  }
  for (const [i, route] of routes.entries()) {
    const [nav] = byClass(read(route), 'project-neighbors');
    const actual = byTag(nav, 'a').map(link => [link.properties.rel[0], link.properties.href]);
    const expected = [['prev', routes[i - 1]], ['next', routes[i + 1]]].filter(([, href]) => href);
    assert.deepEqual(actual, expected, route);
  }
});

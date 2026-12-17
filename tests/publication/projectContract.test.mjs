import assert from 'node:assert/strict';
import { hash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createProjectPublicationModel, selectHomepageProjects } from '../../src/utils/projectPublication.ts';
import { loadProjects } from './astroProjects.mjs';
import { managed } from './managedProject.mjs';

function fixture(file, digest) {
  const bytes = readFileSync(new URL('../fixtures/projects/v1/' + file, import.meta.url));
  assert.equal(hash('sha256', bytes), digest);
  return JSON.parse(bytes);
}

const original = fixture('project-fixtures.json', 'c03f31f0bb0313935c77a1028bd186528e0b1daf728c5ae60a871f32c1b690de');
const { version, cases } = fixture('adjudicated.json', '82c68814019d1dca65905e3f29e7dddb25859a70340e0eea25a21fbf5c76f2e4');
const minimal = cases.find(c => c.id === 'minimal').markdown;
const append = line => minimal.replace('\n---\n', '\n' + line + '\n---\n');

test('v1 preserves the archive and resolves only unknown Website expectations', () => {
  assert.equal(version, 'horace-project-managed/v1');
  assert.equal(original.version, version);
  assert.equal(cases.length, 56);
  assert.equal(new Set(cases.map(c => c.id)).size, 56);
  for (const [i, item] of original.cases.entries()) {
    assert.deepEqual(cases[i], { ...item, website: item.website ?? cases[i].website });
    assert.equal(typeof cases[i].website, 'boolean');
  }
});

test('Astro Project glob, schema and publication model', async t => {
  const loaded = loadProjects({
    ...Object.fromEntries(cases.map(c => [c.id, [c.markdown]])),
    duplicateId: [minimal, minimal.replace('slug: "fixture-project"', 'slug: different')],
    duplicateSlug: [minimal, minimal.replace('id: "fixture-project"', 'id: different')],
    secondary: [append('visibility: secondary\nfeatured: true').replace('published: false', 'published: true')],
  });
  for (const c of cases) {
    await t.test(c.id, () => {
      const entries = loaded[c.id];
      if (c.website) {
        assert.equal(entries.length, 1, JSON.stringify(entries));
        assert.equal(entries[0].data.slug, 'fixture-project');
      } else if (c.id.startsWith('duplicate-')) {
        assert.equal(entries.error, 'MarkdownError');
        assert.match(entries.message, /Map keys must be unique/);
      } else {
        assert.equal(entries.error, 'InvalidContentEntryDataError');
      }
      assert.equal(managed(c.markdown), c.adminReader);
      assert.equal(c.mutationDocumentEligible, c.adminReader);
      assert.ok(!c.adminReader || c.website);
    });
  }

  const defaults = loaded.minimal[0].data;
  assert.deepEqual([defaults.status, defaults.portfolioArea, defaults.maturity, defaults.visibility, defaults.featured],
    ['planned', 'other', 'in-progress', 'public', false]);
  for (const key of ['images', 'stack', 'tools', 'tags', 'evidence']) assert.deepEqual(defaults[key], []);
  assert.deepEqual(defaults.links, {});
  assert.equal(loaded['evidence-default-type'][0].data.evidence[0].type, 'other');
  assert.equal(loaded['invalid-calendar'][0].data.date, '2026-03-02T00:00:00.000Z');
  assert.equal(loaded['explicit-yaml-bool'][0].data.published, false);
  assert.ok(!Object.hasOwn(loaded['unknown-top-level'][0].data, 'unexpected'));
  assert.deepEqual(Object.keys(loaded['images-extra-key'][0].data.images[0]).sort(), ['alt', 'src']);
  assert.deepEqual(loaded['links-extra'][0].data.links, {});

  for (const [name, field] of [['duplicateId', 'id'], ['duplicateSlug', 'slug']]) {
    assert.equal(loaded[name].length, 2);
    assert.throws(() => createProjectPublicationModel(loaded[name]),
      error => error.issues.some(issue => issue.code === 'duplicate-project-' + field));
  }
  for (const [name, routable, listed] of [
    ['minimal', 0, 0], ['hidden-published', 1, 0], ['published-true', 1, 1], ['secondary', 1, 1],
  ]) {
    const model = createProjectPublicationModel(loaded[name]);
    assert.equal(model.routable.length, routable);
    assert.equal(model.listed.length, listed);
    assert.equal(selectHomepageProjects(model, []).length, 0);
    assert.equal(selectHomepageProjects(model, ['fixture-project']).length, listed);
  }
});

test('managed scalar, shape and YAML boundaries', () => {
  for (const value of ['2024-02-29', '2024-02-29T23:59:59.123+08:00', '2026-01-01T00:00Z']) {
    assert.ok(managed(minimal.replace('"2026-12-07"', value)), value);
  }
  for (const value of ['1900-02-29', '2026-04-31', '2026-00-01', '2026-01-01T24:00Z',
    '2026-01-01T01:02', '2026-01-01T01:60Z', '2026-01-01T00:00+24:00', '2026-01-01T00:00-08:60', '123']) {
    assert.ok(!managed(minimal.replace('"2026-12-07"', value)), value);
  }
  for (const line of ['order: 9007199254740992', 'order: .inf', 'order: 1.00000000000000001', 'role: 2026-01-01', 'featured: True', 'tags: &t [x]\ntools: *t',
    'links: {notes: a, notes: b}', 'links: {notes: " "}', 'evidence: [{url: x, label: y, extra: true}]',
    'evidence: [{label: x, url: ""}]', 'images: [{src: " a", alt: ""}]', 'stack: [!!str x]',
    'role: ' + 'a'.repeat(4001), 'tags: [' + 'a'.repeat(501) + ']',
    'images: [{src: a, alt: ' + 'x'.repeat(501) + '}]', 'images: [{src: ' + 'x'.repeat(2001) + ', alt: ""}]']) {
    assert.equal(managed(append(line)), false, line.slice(0, 45));
  }
  for (const value of ['True', 'FALSE', '"true"', '!!bool true', '1', 'yes', '&p true']) {
    assert.equal(managed(minimal.replace('false', value)), false);
  }
  assert.ok(managed(append('order: -9007199254740991\nimages: [{src: a, alt: ""}]')));
  assert.ok(!managed(minimal.replace('Synthetic project', 'Title\\tcontrol')));
});

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import test from 'node:test';
import { buildNoteBacklinksIndex } from '../../src/utils/noteBacklinks.ts';
import { encode, intersect, project, sha256, verify } from '../../tools/content-health-contract.mjs';
import { baseline, buildGraph, checkInventory, git, inventoryMatches } from '../../tools/content-health-build.mjs';
import { publishLocal } from '../../tools/content-health.mjs';

const b = '0'.repeat(40);
const r = '1'.repeat(40);
const golden = readFileSync('tests/fixtures/content-health/v1/golden.json');
const digest = 'a4597ba451470c96f6d1cdb746a66ce50247050a09298640c68493d00f87f11f';
const hidden = 'private-hidden-canary';
const excluded = 'never-export-canary';
const scratch = t => {
  const dir = mkdtempSync(join(tmpdir(), 'horace-health-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
};

function models() {
  const all = ['b', hidden, 'a', excluded].map(slug => ({ slug, data: { related: [] } }));
  all[0].data.related = ['a', 'a', hidden, excluded];
  const notes = { all, routable: all.slice(0, 3), discoverable: [all[0], all[2]], issues: [] };
  const projects = { all: [{ slug: 'p' }, { slug: hidden }], listed: [{ slug: 'p' }], issues: [] };
  const targets = list => new Map(list.map(({ slug }) => [slug, { slug, title: slug }]));
  const backlinks = buildNoteBacklinksIndex({
    sources: notes.routable.map(({ slug }) => ({ id: slug, data: { title: slug },
      body: slug === 'a' ? '[[b]] [[b]] [[' + hidden + ']]' : '' })),
    knownTargets: targets(notes.all), routableTargets: targets(notes.routable),
  });
  return { notes, projects, backlinks };
}

test('real backlink resolver, visibility filtering, duplicates and shuffled bytes', () => {
  const { notes, projects, backlinks } = models();
  const graph = project(notes, projects, backlinks);
  notes.discoverable.reverse();
  notes.routable.reverse();
  const shuffled = project(notes, projects, backlinks);
  shuffled.edges.reverse();
  for (const output of [intersect(b, r, graph, shuffled), intersect(b, r, shuffled, graph)]) {
    assert.deepEqual(output, golden);
    verify(output, b, r, digest);
    for (const token of [excluded, hidden]) assert.equal(output.includes(token), false);
  }
  const subset = { nodes: graph.nodes.filter(n => n.slug !== 'a'), edges: [] };
  for (const output of [intersect(b, r, graph, subset), intersect(b, r, subset, graph)]) {
    assert.deepEqual(JSON.parse(output).edges, []);
    assert.equal(JSON.parse(output).nodes.length, 2);
  }
  assert.deepEqual(JSON.parse(intersect(b, r, { ...graph, edges: [] }, graph)).edges, []);
});

test('unknown, duplicate, unresolved, malformed and ambiguous identities stop projection', () => {
  for (const change of [
    m => m.notes.all.push(m.notes.all[0]),
    m => m.projects.all.push(m.projects.all[0]),
    m => m.notes.all[0].data.related.push('unknown'),
    m => m.notes.all[0].data.related.push('../bad'),
    m => m.notes.all[0].data.related.push('b'),
    m => m.backlinks.unresolvedLinks.push({ reason: 'ambiguous-note' }),
    m => m.backlinks.issues.push({ severity: 'error' }),
    m => m.backlinks.outgoingLinksBySlug.a.push({ sourceSlug: 'a', targetSlug: 'missing' }),
  ]) {
    const m = models();
    change(m);
    assert.throws(() => project(m.notes, m.projects, m.backlinks));
  }
});

test('canonical bytes and trusted digest both required', () => {
  const raw = golden.toString();
  for (const bytes of [
    Buffer.from([255]), Buffer.concat([Buffer.from([239,187,191]), golden]),
    ...[raw.trim(), raw.replace('v1', 'v2'), raw.replace('verified-public-baseline', 'other'),
      raw.replace('{"version"', '{"extra":true,"version"'),
      raw.replace('"slug":"a"', '"slug":"x","slug":"a"'),
      raw.replace('"slug":"a"', '"slug":"b"'), raw.replace('"slug":"p"', '"slug":"../p"'),
      raw.replace('"slug":"p"', '"slug":"\\ud800"'),
      raw.replace('note:a', 'project:p'), raw.replace('note:b', 'note:c'),
      raw.replace('"link"', '"bad"'), raw.replace('"project"', '"other"'),
    ].map(s => Buffer.from(s)),
  ]) assert.throws(() => verify(bytes, b, r, sha256(bytes)));
  assert.throws(() => verify(golden, b, r, '0'.repeat(64)));
  assert.throws(() => verify(golden, r, b, digest));
  const { nodes, edges } = JSON.parse(golden);
  assert.throws(() => encode(b, r, nodes, edges.concat(edges)));
  assert.throws(() => encode('main', r, nodes, edges));
});

test('reject stale proof and leave no stale output, temporary artifact or sensitive log', t => {
  const dir = scratch(t);
  const target = join(dir, 'content-health.v1.json');
  publishLocal(dir, () => golden, bytes => verify(bytes, b, r, digest));
  assert.deepEqual(readFileSync(target), golden);
  assert.throws(() => publishLocal(dir, () => golden, () => { throw Error(excluded); }));
  assert.deepEqual(readdirSync(dir), []);
  writeFileSync(target, golden);
  const result = spawnSync(process.execPath, ['tools/content-health.mjs', 'generate', baseline,
    git('rev-parse', 'HEAD'), excluded, dir], { encoding: 'utf8' });
  assert.equal(result.status, 1);
  assert.equal(result.stdout, '');
  assert.equal(result.stderr.trim(), 'Content Health unavailable');
  assert.equal(existsSync(target), false);
  writeFileSync(target, golden);
  const malformed = spawnSync(process.execPath, ['tools/content-health.mjs', 'generate', baseline,
    git('rev-parse', 'HEAD'), excluded, dir, 'unexpected'], { encoding: 'utf8' });
  assert.equal(malformed.status, 1);
  assert.equal(existsSync(target), false);
  writeFileSync(target, golden);
  writeFileSync(join(dir, 'other'), 'unrelated');
  assert.throws(() => publishLocal(dir, () => golden, () => {}));
  assert.deepEqual(readdirSync(dir), ['other']);
  const other = mkdtempSync(join(tmpdir(), 'other-source-'));
  t.after(() => rmSync(other, { recursive: true, force: true }));
  writeFileSync(join(other, 'content-health.v1.json'), 'untouched');
  assert.throws(() => publishLocal(other, () => golden, () => {}));
  assert.equal(readFileSync(join(other, 'content-health.v1.json'), 'utf8'), 'untouched');
  assert.throws(() => publishLocal(process.cwd(), () => golden, () => {}));
  assert.throws(() => checkInventory(r, baseline));
  assert.throws(() => checkInventory(baseline, 'main'));
  assert.throws(() => inventoryMatches('HEAD'));
  assert.throws(() => inventoryMatches(b));
});
test('private canaries, projection and probe stay outside deployed HTML, assets and Pagefind', () => {
  const { notes, projects, backlinks } = models();
  const graph = project(notes, projects, backlinks);
  const bytes = intersect(b, r, graph, graph);
  assert.ok(!bytes.includes(hidden) && !bytes.includes(excluded));
  let fragments = 0;
  for (const name of readdirSync('dist', { recursive: true, withFileTypes: true })) {
    if (!name.isFile()) continue;
    const path = join(name.parentPath, name.name);
    let body = readFileSync(path);
    if (name.name.endsWith('.pf_fragment')) {
      fragments++;
      body = gunzipSync(body);
    }
    for (const marker of [hidden, excluded, 'content-health.v1.json', 'health-check.json', 'horace-content-health/v1']) {
      assert.ok(!path.includes(marker) && !body.includes(marker));
    }
  }
  assert.ok(fragments > 0);
});

test('committed Astro projection resolves real public routes and remains deterministic', () => {
  const revision = git('rev-parse', 'HEAD');
  const current = buildGraph(revision);
  assert.ok(current.nodes.some(node => node.kind === 'note'));
  assert.ok(current.nodes.some(node => node.kind === 'project'));
  for (const node of current.nodes) {
    assert.ok(existsSync(join('dist', node.kind + 's', node.slug, 'index.html')));
  }
  const shuffled = { nodes: [...current.nodes].reverse(), edges: [...current.edges].reverse() };
  assert.deepEqual(intersect(baseline, revision, current, shuffled), intersect(baseline, revision, shuffled, current));
});

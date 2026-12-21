import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, symlinkSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir, userInfo } from 'node:os';
import { closeSync, linkSync, openSync, realpathSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import { buildNoteBacklinksIndex } from '../../src/utils/noteBacklinks.ts';
import { encode, intersect, project, sha256, verify } from '../../tools/content-health-contract.mjs';
import { buildGraph, checkInventory, git, inventoryMatches } from '../../tools/content-health-build.mjs';
import { checkPagesReceipt, publishLocal, readPinned } from '../../tools/content-health.mjs';

const baseline = '0dd0030e26c241e222237fe2250a0916948a9dea'; // Historical fixture only.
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

const currentTime = Date.parse('2026-01-01T10:00:00.000Z');
function pageReceipt(base, tree, revision, candidateTree, checkedAt = new Date(currentTime).toISOString()) {
  return {
    version: 'w03-pages-receipt/v1', repository: 'HoraceCh/HoraceCh.github.io',
    environment: 'github-pages', workflow: '.github/workflows/deploy.yml', branch: 'main',
    status: 'latest-successful-deployment', deploymentId: '111', runId: '222',
    baselineRevision: base, baselineTree: tree, revision, candidateTree,
    scope: 'verified-public-baseline', fixtureSha256: digest, checkedAt,
  };
}
const receiptBytes = v => Buffer.from(JSON.stringify(v) + '\n');

test('detached approval is exact, fresh, bounded and cannot relabel another deployment', () => {
  const v = pageReceipt(b, r, r, b);
  const bytes = receiptBytes(v);
  assert.deepEqual(checkPagesReceipt(bytes, sha256(bytes), b, r, currentTime), v);
  for (const now of [NaN, currentTime - 1, currentTime + 15 * 60000]) {
    assert.throws(() => checkPagesReceipt(bytes, sha256(bytes), b, r, now));
  }
  for (const delta of [
    { repository: 'other/site' }, { environment: 'preview' }, { workflow: '.github/workflows/pr-ci.yml' },
    { status: 'unknown' }, { status: 'revoked' }, { scope: 'private' }, { branch: 'other' },
    { deploymentId: '0' }, { runId: 'NaN' }, { checkedAt: 'tomorrow' }, { fixtureSha256: '0'.repeat(64) },
    { baselineRevision: r }, { revision: b }, { candidateTree: 'HEAD' }, { baselineTree: '../' },
    { unknown: 'extra' }, { version: 'v2' },
  ]) {
    const other = receiptBytes({ ...v, ...delta });
    assert.throws(() => checkPagesReceipt(other, sha256(other), b, r, currentTime));
  }
  const rotated = receiptBytes({ ...v, runId: '333' });
  assert.throws(() => checkPagesReceipt(rotated, sha256(bytes), b, r, currentTime));
  const duplicate = Buffer.from(bytes.toString().replace('"branch":', '"branch":"main","branch":'));
  assert.throws(() => checkPagesReceipt(duplicate, sha256(duplicate), b, r, currentTime));
});

function privateProfile(t) {
  if (process.platform !== 'win32') return scratch(t);
  const root = mkdtempSync(join(dirname(realpathSync.native(tmpdir())), 'w03-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  restrict(root, true);
  return root;
}

function restrict(path, directory = false) {
  if (process.platform === 'win32') {
    execFileSync('C:\\Windows\\System32\\icacls.exe',
      [path, '/inheritance:r', '/grant:r', userInfo().username + (directory ? ':(OI)(CI)F' : ':F')],
      { stdio: 'pipe', windowsHide: true });
  }
}

test('Windows receipt handles reject unsafe access, links and concurrent writers', {
  skip: process.platform !== 'win32',
}, t => {
  const root = privateProfile(t);
  const dir = join(root, '.horace-pages-authority');
  const file = join(dir, 'current.json');
  mkdirSync(dir);
  writeFileSync(file, golden);
  const read = () => readPinned(file, true);
  assert.throws(read);
  restrict(dir, true);
  assert.throws(read);
  restrict(file);
  assert.deepEqual(read(), golden);
  const writer = openSync(file, 'r+');
  try {
    assert.throws(read);
    assert.throws(() => readPinned(file, false));
  } finally { closeSync(writer); }
  const link = join(root, 'alias');
  linkSync(file, link);
  assert.throws(read);
  rmSync(link);
  symlinkSync(dir, link, 'junction');
  assert.throws(() => readPinned(join(link, 'current.json'), true));
  writeFileSync(file, Buffer.alloc(4097));
  assert.throws(read);
  writeFileSync(file, Buffer.alloc(2097153));
  assert.throws(() => readPinned(file, false));
  writeFileSync(file, golden);
  for (const target of [file, dir, root]) {
    execFileSync('C:\\Windows\\System32\\icacls.exe',
      [target, '/grant', '*S-1-1-0:F'], { stdio: 'pipe', windowsHide: true });
    try { assert.throws(read); } finally {
      execFileSync('C:\\Windows\\System32\\icacls.exe',
        [target, '/remove:g', '*S-1-1-0'], { stdio: 'pipe', windowsHide: true });
    }
    assert.deepEqual(read(), golden);
  }
});

test('real offline CLI uses detached authority for pre- and post-deploy bindings', t => {
  // Disposable independent history, even if PR CI supplied a shallow checkout.
  // No commits/refs/authorities written to the real checkout or user profile.
  const profile = privateProfile(t), repo = scratch(t), out = scratch(t);
  const env = { ...process.env, HOME: profile, USERPROFILE: profile,
    GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: join(profile, 'empty-config'),
    GIT_AUTHOR_NAME: 'Fixture', GIT_AUTHOR_EMAIL: 'fixture@example.invalid',
    GIT_COMMITTER_NAME: 'Fixture', GIT_COMMITTER_EMAIL: 'fixture@example.invalid' };
  const args = { cwd: repo, env, encoding: 'utf8', stdio: 'pipe', windowsHide: true };
  const runGit = (...a) => execFileSync('git', ['--no-replace-objects', ...a], args).trim();
  runGit('init', '--quiet', '--template=');
  writeFileSync(join(repo, '.git/objects/info/alternates'), resolve(git('rev-parse', '--git-path', 'objects')).replaceAll('\\','/') + '\n');
  runGit('read-tree', git('rev-parse', 'HEAD^{tree}'));
  runGit('checkout-index', '--all');
  const scripts = ['tools/content-health.mjs','tools/content-health-build.mjs','tools/content-health-contract.mjs','tools/ContentHealthFile.cs'];
  for (const file of scripts) copyFileSync(resolve(file), join(repo, file));
  runGit('add', '--', ...scripts);
  runGit('commit', '--quiet', '-m', 'Synthetic deployed version');
  const first = runGit('rev-parse', 'HEAD'), tree = runGit('rev-parse','HEAD^{tree}');
  // Change harmless fixture metadata to exercise distinct candidate/baseline trees.
  writeFileSync(join(repo, 'fixture-public.txt'), 'candidate\n');
  runGit('add', '--', 'fixture-public.txt');
  runGit('commit', '--quiet', '-m', 'Synthetic rollover candidate');
  const last = runGit('rev-parse', 'HEAD'), tree2 = runGit('rev-parse','HEAD^{tree}');
  runGit('remote', 'add', 'origin', 'https://github.com/HoraceCh/HoraceCh.github.io.git');
  symlinkSync(resolve('node_modules'), join(repo, 'node_modules'), 'junction');
  const auth = join(profile, '.horace-pages-authority');
  mkdirSync(auth, { mode: 0o700 });
  restrict(auth, true);
  const receiptFile = join(auth, 'current.json');
  function install(v) {
    const bytes = receiptBytes(v);
    writeFileSync(receiptFile, bytes, { mode: 0o600 });
    restrict(receiptFile);
    return sha256(bytes);
  }
  // Substitute the OS profile only inside this process for the disposable fixture.
  // The production CLI has no profile/path switch and does not consult HOME/USERPROFILE.
  const preload = join(profile, 'synthetic-os-profile.mjs');
  writeFileSync(preload, [
    "import os from 'node:os'; import { syncBuiltinESMExports } from 'node:module';",
    "const original = os.userInfo.bind(os);",
    "os.userInfo = (...args) => ({...original(...args), homedir:" + JSON.stringify(profile) + "});",
    "syncBuiltinESMExports();",
  ].join('\n'));
  const foreignHome = scratch(t);
  const cli = (...values) => spawnSync(process.execPath, ['--import', pathToFileURL(preload).href,
    'tools/content-health.mjs', ...values], { ...args, env: { ...env, HOME: foreignHome, USERPROFILE: foreignHome } });
  const ok = result => { assert.equal(result.status, 0, result.stderr); return result.stdout.trim(); };
  const fail = result => { assert.equal(result.status, 1); assert.equal(result.stderr.trim(), 'Content Health unavailable'); };
  const issue = base => pageReceipt(base, base === first ? tree : tree2, last, tree2, new Date().toISOString());
  const pre = issue(first), prePin = install(pre);
  const oldDigest = ok(cli('generate', first, last, prePin, out));
  ok(cli('verify', first, last, prePin, out, oldDigest));
  const old = JSON.parse(readFileSync(join(out,'content-health.v1.json')));
  const post = { ...issue(last), runId: '333', deploymentId: '444' }, postPin = install(post);
  fail(cli('verify', first, last, prePin, out, oldDigest)); // superseded external approval
  const newDigest = ok(cli('generate', last, last, postPin, out));
  ok(cli('verify', last, last, postPin, out, newDigest));
  const fresh = JSON.parse(readFileSync(join(out,'content-health.v1.json')));
  assert.deepEqual(fresh.nodes, old.nodes); assert.deepEqual(fresh.edges, old.edges);
  assert.notEqual(oldDigest, newDigest);
  fail(cli('verify', last, last, postPin, out, oldDigest));
  for (const wrong of [{ baselineTree: tree }, { candidateTree: tree }]) {
    const wrongPin = install({ ...post, ...wrong });
    fail(cli('verify', last, last, wrongPin, out, newDigest));
  }
  const promoted = join(profile,'.horace-content-health');
  mkdirSync(promoted);
  const canary = join(promoted, 'content-health.v1.json');
  writeFileSync(canary, 'untouched');
  fail(cli('generate', last, last, postPin, promoted));
  assert.equal(readFileSync(canary,'utf8'),'untouched');
  rmSync(receiptFile);  // revoked or missing independent source
  fail(cli('generate', last, last, postPin, out)); assert.deepEqual(readdirSync(out), []);
});

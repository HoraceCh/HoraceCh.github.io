import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { generateKeyPairSync, hash, randomBytes, sign } from 'node:crypto';
import { cpSync, existsSync, linkSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { gunzipSync } from 'node:zlib';
import { submitNotesSync, rehearseNotesSync, withPrivateNotesStage } from '../../tools/notes-admission.mjs';

const policy = 'src/data/note-publication-overrides.json';
const manifest = 'astro-public/notes-assets/.obsidian-notes-sync-manifest.json';
const note = 'src/content/notes/open.md';
const manual = 'src/content/notes/manual.md';
const sealed = 'src/content/notes/sealed.md';
const asset = 'astro-public/notes-assets/open/proof.svg';
const canary = 'syntheticrestrictedcanary';
const positive = 'syntheticpubliccontrol';
const sha = value => hash('sha256', value);
const read = file => readFileSync(file, 'utf8');
const { publicKey, privateKey } = generateKeyPairSync('ed25519');
const signed = data => {
  const payload = JSON.stringify(data);
  return { payload, signature: sign(null, Buffer.from(payload), privateKey) };
};
const denied = { message: 'Notes admission denied' };
const source = (slug, body) => '---\ntitle: ' + slug + '\nslug: ' + slug +
  '\ndescription: Synthetic test fixture\ndate: 2026-01-01\npublish: true\n---\n' + body + '\n';

function run(cwd, script, args) {
  execFileSync(process.execPath, [resolve(script), ...args], {
    cwd, env: { ...process.env, ASTRO_TELEMETRY_DISABLED: '1' }, stdio: 'pipe',
  });
}

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'synthetic-sync-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const input = join(root, 'input');
  const before = join(root, 'before');
  const after = join(root, 'after');
  mkdirSync(input);
  mkdirSync(join(before, 'src/data'), { recursive: true });
  writeFileSync(join(before, policy), JSON.stringify({ formatVersion: 1, records: [{ slug: 'manual', visibility: 'hidden' }, { slug: 'sealed', published: false }] }));
  writeFileSync(join(input, 'sealed.md'), source('sealed', canary));
  function sync(dir, body, content, args) {
    writeFileSync(join(input, 'open.md'), source('open', body + '\n\n![proof](proof.svg)'));
    writeFileSync(join(input, 'proof.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><title>' + content + '</title></svg>');
    const options = ['--source', input, '--strict', ...args];
    const file = join(dir, manifest);
    const previous = existsSync(file) ? read(file) : null;
    run(dir, 'tools/sync-obsidian-notes.mjs', [...options, '--dry-run']);
    assert.equal(existsSync(file) ? read(file) : null, previous);
    run(dir, 'tools/sync-obsidian-notes.mjs', options);
  }
  sync(before, 'Initial', 'old', []);
  writeFileSync(join(before, manual), '---\ntitle: Manual\ndate: 2026-01-01\ncategory: Synthetic\ndescription: Example\n---\nHand-written fixture.\n');
  cpSync(before, after, { recursive: true });
  sync(after, positive, 'new', ['--target', 'open.md']);
  assert.equal(read(join(before, manifest)), read(join(after, manifest)));
  assert.match(read(join(after, asset)), /<title>new/);
  return { root, before, after };
}

async function stage(fixture, action) {
  // Independent base inventory, never populated from the candidate review.
  const inventory = [asset, manifest, note, sealed, manual, policy].sort()
    .map(path => [path, sha(readFileSync(join(fixture.before, path)))]);
  const state = { head: '1'.repeat(40), inventoryDigest: sha(JSON.stringify(inventory)), writes: 0 };
  let failure;
  await withPrivateNotesStage({
    publicKey, readHead: () => ({ revision: state.head, inventoryDigest: state.inventoryDigest }), readDecision: () => state.receipt,
  }, async api => {
    try {
      cpSync(fixture.before, api.base, { recursive: true });
      cpSync(fixture.after, api.candidate, { recursive: true });
      const review = api.review();
      const decision = {
        subject: review.subject, complete: true, plannedChanges: [asset, note],
        identities: review.slugs.map(slug => {
          const instance = randomBytes(32).toString('hex');
          return { slug, baseId: instance, candidateId: instance, continuous: true };
        }),
        validation: { result: 'pass', digest: sha('synthetic validation ' + review.subject) },
        approval: { reviewer: 'synthetic-owner', decision: 'approve', expiresAt: Date.now() + 60000 },
      };
      state.receipt = signed(decision);
      const provider = batch => { state.writes++; state.batch = batch; };
      const validationDigest = decision.validation.digest;
      await action({ ...api, arm: () => api.arm(validationDigest), state, decision, review, inspect: api.review, provider });
    } catch (error) {
      failure = error;
    }
  });
  if (failure) throw failure;
  return state;
}

test('only a live, complete, exact approved sync batch reaches the simulated provider', async t => {
  const f = fixture(t);
  const state = await stage(f, ({ arm, provider, review }) => {
    assert.deepEqual(review.changes, [asset, note]);
    assert.deepEqual(review.inventory.map(([path]) => path).sort(), [asset, manifest, note, sealed, manual, policy].sort());
    const send = arm();
    send(provider);
    assert.throws(() => send(provider), denied);
  });
  assert.equal(state.writes, 1);
  assert.equal(state.batch.revision, state.head);
  for (const { path, bytes } of state.batch.changes) {
    assert.deepEqual(bytes, readFileSync(join(f.after, path)));
    assert.ok(!bytes.includes(canary));
  }
});

test('unsafe candidates and invalidated reviews produce zero simulated writes', async t => {
  const f = fixture(t);
  const edit = (file, fn) => writeFileSync(file, fn(read(file)));
  const cases = {
    'missing override': dir => rmSync(join(dir, policy)),
    'lost negative': dir => writeFileSync(join(dir, policy), '{"formatVersion":1,"records":[]}'),
    'altered override bytes': dir => edit(join(dir, policy), s => s + '\n'),
    'missing generated output': dir => rmSync(join(dir, sealed)),
    'hand-written replacement': dir => edit(join(dir, note), s => s.replace(/<!-- Generated.*-->/, '')),
    'source drift': dir => edit(join(dir, sealed), s => s.replace('sealed.md', 'other.md')),
    'new file outside output': dir => writeFileSync(join(dir, 'extra'), canary),
    'new asset': dir => writeFileSync(join(dir, asset + '.new'), canary),
    'missing asset': dir => rmSync(join(dir, asset)),
    'manifest digest drift': dir => edit(join(dir, manifest), s => s + '\n'),
    'changed unpublished bytes': dir => edit(join(dir, sealed), s => s + canary),
    'partial batch': dir => cpSync(join(f.before, asset), join(dir, asset)),
    'changed asset': dir => writeFileSync(join(dir, asset), canary),
    'changed body': dir => edit(join(dir, note), s => s + canary),
    'symlink substitution': dir => {
      const directory = 'astro-public/notes-assets/open';
      rmSync(join(dir, asset));
      rmdirSync(join(dir, directory));
      symlinkSync(join(f.after, directory), join(dir, directory), 'junction');
    },
    'linked file': dir => linkSync(join(dir, note), join(dir, 'link')),
    'rename': dir => {
      cpSync(join(dir, sealed), join(dir, 'src/content/notes/renamed.md'));
      rmSync(join(dir, sealed));
    },
    'rename plus slug reuse': dir => {
      cpSync(join(dir, sealed), join(dir, 'src/content/notes/renamed.md'));
      cpSync(join(dir, note), join(dir, sealed));
    },
  };
  for (const [name, mutate] of Object.entries(cases)) {
    await t.test(name, async () => {
      const state = await stage(f, ({ candidate, arm, provider }) => {
        const send = arm();
        mutate(candidate);
        assert.throws(() => send(provider), denied);
      });
      assert.equal(state.writes, 0);
    });
  }
  for (const [name, alter] of Object.entries({
    missing: s => { s.receipt = null; },
    revoked: s => { s.receipt = undefined; },
    'changed independent inventory': s => { s.inventoryDigest = sha('incomplete'); },
    stale: s => { s.head = '2'.repeat(40); },
    tampered: s => { s.receipt.signature.fill(0); },
    denied: (s, d) => { d.approval.decision = 'deny'; s.receipt = signed(d); },
    expired: (s, d) => { d.approval.expiresAt = Date.now() - 1; s.receipt = signed(d); },
    replaced: (s, d) => { d.approval.reviewer = 'other'; s.receipt = signed(d); },
    validation: (s, d) => { d.validation.digest = sha('changed'); s.receipt = signed(d); },
  })) {
    await t.test(name, async () => {
      const state = await stage(f, ({ state, decision, arm, provider }) => {
        const send = arm();
        alter(state, decision);
        assert.throws(() => send(provider), denied);
      });
      assert.equal(state.writes, 0);
    });
  }
  for (const [name, alter] of Object.entries({
    'unknown identity': d => { d.identities.pop(); },
    'conflicting identity': d => { d.identities[1] = { ...d.identities[0], slug: 'sealed' }; },
    'same slug new instance': d => { d.identities[0].candidateId = sha('new'); },
    'delete and recreate at same path': d => { d.identities[0].continuous = false; },
    'incomplete source batch': d => { d.complete = false; },
    'unplanned change': d => { d.plannedChanges.pop(); },
    'incomplete output': d => { d.plannedChanges.push('missing'); },
    'wrong subject': d => { d.subject = sha('another batch'); },
    'already expired': d => { d.approval.expiresAt = Date.now() - 1000; },
    'denied before review': d => { d.approval.decision = 'deny'; },
    'different valid signed validation digest': d => { d.validation.digest = sha('other validation'); },
    'failed validation': d => { d.validation.result = 'fail'; },
    'no human approval': d => { delete d.approval; },
  })) {
    await t.test(name, async () => {
      const state = await stage(f, ({ state, arm, provider, decision }) => {
        alter(decision);
        state.receipt = signed(decision);
        assert.throws(() => arm()(provider), denied);
      });
      assert.equal(state.writes, 0);
    });
  }
});

test('missing or orphaned authority, uncertain ownership and a frozen service fail before review', async t => {
  const f = fixture(t);
  const mutations = {
    'BOM inserted before frontmatter': dir => writeFileSync(join(dir, note), '\uFEFF' + read(join(dir, note))),
    'frontmatter changed': dir => writeFileSync(join(dir, note), read(join(dir, note)).replace('draft: false', 'draft: true')),
    'lost negative with valid empty policy': dir => writeFileSync(join(dir, policy), '{"formatVersion":1,"records":[]}'),
    'hand-written edit': dir => writeFileSync(join(dir, manual), read(join(dir, manual)) + 'changed'),
    'unpublished body edit': dir => writeFileSync(join(dir, sealed), read(join(dir, sealed)) + 'changed'),
    'absent candidate policy': dir => rmSync(join(dir, policy)),
    'orphan negative override': dir => writeFileSync(join(dir, policy),
      JSON.stringify({ formatVersion: 1, records: [{ slug: 'gone', published: false }] })),
    'duplicate policy key': dir => writeFileSync(join(dir, policy), '{"formatVersion":1,"records":[],"records":[]}'),
    'missing manifest': dir => rmSync(join(dir, manifest)),
    'unmarked generated file': dir => writeFileSync(join(dir, note), read(join(dir, note)).replace(/<!-- Generated.*-->/, '')),
    'conflicting provenance': dir => {
      const data = JSON.parse(read(join(dir, manifest)));
      data.noteRecords[0].sourcePath = data.noteRecords[1].sourcePath;
      writeFileSync(join(dir, manifest), JSON.stringify(data));
    },
  };
  for (const [name, mutate] of Object.entries(mutations)) {
    await t.test(name, async () => {
      const state = await stage(f, ({ candidate, arm, provider, inspect }) => {
        mutate(candidate);
        assert.throws(inspect, denied);
        assert.throws(() => arm()(provider), denied);
      });
      assert.equal(state.writes, 0);
    });
  }
  let leaked;
  const state = await stage(f, ({ state, arm, provider }) => {
    leaked = arm();
    state.receipt = undefined;
    assert.throws(() => leaked(provider), denied);
  });
  assert.equal(state.writes, 0);
  assert.throws(() => leaked(() => assert.fail()), denied);
});

// Build only synthetic content, using the actual Website collection, effective
// publication model, Markdown renderer and Pagefind CLI in an isolated site.
function buildProjection(root, input) {
  const site = mkdtempSync(join(root, 'site-'));
  cpSync(input, site, { recursive: true });
  symlinkSync(resolve('node_modules'), join(site, 'node_modules'), 'junction');
  for (const file of ['src/content.config.ts', 'src/utils/notePublication.ts', 'src/utils/slugify.ts']) {
    cpSync(resolve(file), join(site, file));
  }
  mkdirSync(join(site, 'src/pages/notes'), { recursive: true });
  writeFileSync(join(site, 'astro.config.mjs'), `
    import { satteri } from '@astrojs/markdown-satteri';
    export default { publicDir: './astro-public', cacheDir: '.astro/cache',
      vite: { cacheDir: '.astro/vite' }, markdown: { processor: satteri() } };
  `);
  writeFileSync(join(site, 'src/pages/notes/[slug].astro'), `---
import { render } from 'astro:content';
import { loadNotePublicationModel } from '../../utils/notePublication';
export async function getStaticPaths() {
  const model = await loadNotePublicationModel();
  return model.routable.map(note => ({ params: { slug: note.slug }, props: { entry: note.source } }));
}
const { Content } = await render(Astro.props.entry);
---
<html lang="en"><body><article data-pagefind-body><Content /></article></body></html>`);
  run(site, 'node_modules/astro/bin/astro.mjs', ['build']);
  run(site, 'node_modules/pagefind/lib/runner/bin.cjs',
    ['--site', 'dist', '--output-subdir', 'pagefind', '--root-selector', '[data-pagefind-body]']);
  const dist = join(site, 'dist');
  const fragments = join(dist, 'pagefind/fragment');
  return {
    pages: readdirSync(join(dist, 'notes')).sort(),
    html: readdirSync(dist, { recursive: true }).filter(p => p.endsWith('.html')).map(p => read(join(dist, p))).join(''),
    index: readdirSync(fragments).map(p => gunzipSync(readFileSync(join(fragments, p))).toString()).join(''),
    asset: read(join(dist, 'notes-assets/open/proof.svg')),
  };
}

test('private canaries expose ordinary v1 fallback and asset copying while handoff stays closed', async t => {
  const f = fixture(t);
  const safe = buildProjection(f.root, f.after);
  assert.deepEqual(safe.pages, ['manual', 'open']);
  for (const output of [safe.html, safe.index]) {
    assert.ok(output.includes(positive));
    assert.ok(!output.includes(canary));
  }
  assert.match(safe.asset, /<title>new/);
  assert.ok(!safe.asset.includes(canary));
  const state = await stage(f, ({ candidate, arm, provider }) => {
    const send = arm();
    rmSync(join(candidate, policy));
    writeFileSync(join(candidate, asset), canary);
    assert.throws(() => send(provider), denied);
    const unsafe = buildProjection(f.root, candidate);
    assert.deepEqual(unsafe.pages, ['manual', 'open', 'sealed']);
    for (const output of [unsafe.html, unsafe.index, unsafe.asset]) assert.ok(output.includes(canary));
  });
  assert.equal(state.writes, 0);
});

test('base mutation, review replay and a different signing key cannot authorize a write', async t => {
  const f = fixture(t);
  let previous;
  for (const mode of ['changed base', 'replay', 'wrong key', 'expired stage']) {
    let released;
    const state = await stage(f, ({ base, arm, state, provider }) => {
      if (mode === 'changed base') {
        previous = state.receipt;
        const send = arm();
        writeFileSync(join(base, asset), 'changed');
        assert.throws(() => send(provider), denied);
      } else if (mode === 'expired stage') {
        released = arm();
      } else {
        if (mode === 'replay') state.receipt = previous;
        else state.receipt.signature = sign(null, Buffer.from(state.receipt.payload), generateKeyPairSync('ed25519').privateKey);
        assert.throws(() => arm()(provider), denied);
      }
    });
    if (released) assert.throws(() => released(() => { state.writes++; }), denied);
    assert.equal(state.writes, 0);
  }
});

test('private rehearsal binds the complete sync plan, validation and live review', async t => {
  const f = fixture(t);
  const collect = (dir, paths) => new Map(paths.sort().map(path => [path, readFileSync(join(dir, path))]));
  const inventory = files => sha(JSON.stringify([...files].map(([path, bytes]) => [path, sha(bytes)])));
  const paths = [asset, manifest, note, sealed, manual, policy];
  const baseFiles = collect(f.before, paths);
  const sourceFiles = collect(join(f.root, 'input'), ['open.md', 'sealed.md', 'proof.svg']);
  const head = { revision: '1'.repeat(40), inventoryDigest: inventory(baseFiles) };
  const plan = { sourceDigest: inventory(sourceFiles), candidateDigest: inventory(collect(f.after, paths)) };
  let receipt;
  let reviews = 0;
  let stagePath;
  const host = {
    publicKey, baseFiles, sourceFiles, plan, readHead: () => head, readDecision: () => receipt,
    validate(candidate) {
      stagePath = candidate;
      const projection = buildProjection(f.root, candidate);
      const passed = [projection.html, projection.index].every(s => s.includes(positive) && !s.includes(canary))
        && projection.asset === read(join(f.after, asset));
      return { passed, evidence: Buffer.from(JSON.stringify(projection)) };
    },
    requestReview(batch) {
      reviews++;
      receipt = signed({
        subject: batch.subject, complete: true, plannedChanges: [asset, note],
        identities: batch.slugs.map(slug => {
          const instance = randomBytes(32).toString('hex');
          return { slug, baseId: instance, candidateId: instance, continuous: true };
        }),
        validation: { result: 'pass', digest: batch.validationDigest },
        approval: { reviewer: 'synthetic-owner', decision: 'approve', expiresAt: Date.now() + 60000 },
      });
    },
  };
  const result = await rehearseNotesSync(host);
  assert.equal(result.simulated, true);
  assert.equal(result.files, 2);
  assert.equal(result.validationDigest, JSON.parse(receipt.payload).validation.digest);
  assert.equal(existsSync(stagePath), false);
  const skipped = new Map(sourceFiles).set('withheld.md', Buffer.from('---\npublish: false\n---\n' + canary));
  for (const change of [
    { baseFiles: new Map(baseFiles).set(asset, Buffer.from('changed')) },
    { sourceFiles: new Map(sourceFiles).set('../outside', Buffer.from(canary)) },
    { sourceFiles: skipped, plan: { ...plan, sourceDigest: inventory(skipped) } },
    { plan: { ...plan, candidateDigest: sha('different') } },
    { validate: () => ({ passed: false, evidence: Buffer.from('failed') }) },
  ]) await assert.rejects(rehearseNotesSync({ ...host, ...change }), denied);
  assert.equal(reviews, 1);
  await assert.rejects(rehearseNotesSync({
    ...host, validate: () => ({ passed: true, evidence: Buffer.from('other') }),
    requestReview(batch) { host.requestReview({ ...batch, validationDigest: result.validationDigest }); },
  }), denied);
  assert.equal(reviews, 2);
});

test('controlled GitHub transfer claims once and checks both authorities before dispatch', async t => {
  const f = fixture(t);
  const paths = [asset, manifest, note, sealed, manual, policy];
  const collect = (dir, list) => new Map(list.sort().map(path => [path, readFileSync(join(dir, path))]));
  const inventory = files => sha(JSON.stringify([...files].map(([path, bytes]) => [path, sha(bytes)])));
  const baseFiles = collect(f.before, paths);
  const sourceFiles = collect(join(f.root, 'input'), ['open.md', 'sealed.md', 'proof.svg']);
  const revision = '1'.repeat(40);
  const next = '2'.repeat(40);
  const head = { revision, inventoryDigest: inventory(baseFiles) };
  const identity = generateKeyPairSync('ed25519');
  const identities = ['open', 'sealed'].map(slug => ({
    slug, baseId: sha(slug), candidateId: sha(slug), continuous: true,
  }));
  const expiresAt = Date.now() + 180000;
  const requests = [];
  function attempt(mode, claimDirectory = mkdtempSync(join(f.root, 'claims-'))) {
    let receipt;
    let staged;
    let revoked = false;
    const host = {
      publicKey, baseFiles, sourceFiles, readHead: () => head,
      plan: { sourceDigest: inventory(sourceFiles), candidateDigest: inventory(collect(f.after, paths)) },
      validate(dir) { staged = dir; return { passed: true, evidence: Buffer.from('verified') }; },
      readDecision: () => revoked ? undefined : receipt,
      requestReview(batch) {
        receipt = signed({
          subject: batch.subject, complete: true, plannedChanges: [asset, note], identities,
          validation: { result: 'pass', digest: batch.validationDigest },
          approval: { reviewer: 'synthetic-owner', decision: 'approve', expiresAt },
        });
      },
    };
    let reads = 0;
    const provider = {
      branchName: 'codex/notes-test', claimDirectory, identityKey: identity.publicKey,
      readMain: () => mode === 'stale' ? next : revision,
      readContinuity(purpose) {
        reads++;
        if (reads === 2 && mode === 'revoked') revoked = true;
        const payload = JSON.stringify({
          context: mode === 'wrong context' ? sha('other') : sha(JSON.stringify(purpose)),
          identities: mode === 'conflict' ? [] : identities,
          expiresAt: mode === 'expired' || (mode === 'lost' && reads === 2) ? 0 : expiresAt,
        });
        return { payload, signature: sign(null, Buffer.from(payload), identity.privateKey) };
      },
      postGraphQL(body) {
        requests.push(JSON.parse(body));
        if (mode === 'async') return Promise.reject(new Error(canary));
        if (mode === 'timeout') throw new Error(canary);
        if (mode === 'race') return { errors: [{ message: 'stale' }] };
        return { data: { createCommitOnBranch: { commit: { oid: next, parents: { nodes: [{ oid: revision }] } } } } };
      },
    };
    if (mode === 'changed') {
      const lookup = host.readDecision;
      host.readDecision = () => { writeFileSync(join(staged, note), canary); return lookup(); };
    }
    if (mode === 'missing') provider.readContinuity = () => undefined;
    if (mode === 'same key') provider.identityKey = publicKey;
    if (mode === 'main') provider.branchName = 'main';
    return submitNotesSync(host, provider);
  }

  for (const mode of ['missing', 'same key', 'main', 'stale', 'expired', 'lost', 'conflict', 'revoked', 'changed', 'wrong context']) {
    await assert.rejects(attempt(mode), denied);
    assert.equal(requests.length, 0, mode);
  }
  const dir = mkdtempSync(join(f.root, 'shared-'));
  const outcomes = await Promise.allSettled([attempt('success', dir), attempt('success', dir)]);
  assert.deepEqual(outcomes.map(x => x.status).sort(), ['fulfilled', 'rejected']);
  assert.deepEqual(outcomes.find(x => x.status === 'fulfilled').value, { revision: next });
  assert.equal(requests.length, 1);
  const { query, variables: { input } } = requests[0];
  assert.match(query, /createCommitOnBranch/);
  assert.equal(input.expectedHeadOid, revision);
  assert.deepEqual(input.branch, { repositoryNameWithOwner: 'HoraceCh/HoraceCh.github.io', branchName: 'codex/notes-test' });
  assert.deepEqual(input.fileChanges.additions, [asset, note].map(path => ({
    path, contents: readFileSync(join(f.after, path)).toString('base64'),
  })));
  for (const mode of ['timeout', 'race', 'async']) {
    const claims = mkdtempSync(join(f.root, 'unknown-'));
    await assert.rejects(attempt(mode, claims), { message: 'Notes transfer outcome unknown' });
    await assert.rejects(attempt('retry', claims), denied);
  }
  assert.equal(requests.length, 4);
});

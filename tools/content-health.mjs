import { lstatSync, readFileSync, readdirSync, realpathSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, dirname, isAbsolute, join, relative, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { baseline, buildGraph, checkInventory, git } from './content-health-build.mjs';
import { check, intersect, sha256, verify } from './content-health-contract.mjs';

const file = 'content-health.v1.json';
const golden = 'tests/fixtures/content-health/v1/golden.json';
const goldenHash = 'a4597ba451470c96f6d1cdb746a66ce50247050a09298640c68493d00f87f11f';

// The operator must independently recheck the current deployment. This offline
// receipt identifies the single reviewed baseline, not a live GitHub lookup.
export const receipt = 'pages:8593748049:49752191826';

function attest(b, r, proof) {
  check(realpathSync('.') === realpathSync(new URL('../', import.meta.url)));
  check(['git@github.com:HoraceCh/HoraceCh.github.io.git', 'https://github.com/HoraceCh/HoraceCh.github.io.git']
    .includes(git('remote', 'get-url', 'origin')));
  check(proof === receipt && b === baseline && git('rev-parse', 'HEAD') === r);
  for (const script of ['tools/content-health.mjs', 'tools/content-health-contract.mjs', 'tools/content-health-build.mjs']) {
    check(git('rev-parse', r + ':' + script) === git('hash-object', '--path=' + script, script));
  }
  check(!git('status', '--porcelain', '--untracked-files=no'));
  check(!git('ls-files', '--others', '--exclude-standard', '--', 'src', 'astro-public', 'tools', 'tests/fixtures/content-health'));
  checkInventory(b, r);
  const fixture = readFileSync(golden);
  verify(fixture, '0'.repeat(40), '1'.repeat(40), goldenHash);
}

function outside(root, path) {
  const rel = relative(realpathSync(root), path);
  return isAbsolute(rel) || rel === '..' || rel.startsWith('..' + sep);
}

function output(dir) {
  check(isAbsolute(dir) && lstatSync(dir).isDirectory());
  const path = realpathSync(dir);
  const privateHome = join(realpathSync(homedir()), '.horace-content-health');
  const scratch = dirname(path) === realpathSync(tmpdir()) && /^horace-health-[a-zA-Z0-9]{6}$/.test(basename(path));
  check(path === privateHome || scratch);
  check(outside('.', path) && outside(new URL('../', import.meta.url), path));
  const target = join(path, file);
  const info = lstatSync(target, { throwIfNoEntry: false });
  check(!info || (info.isFile() && info.nlink === 1));
  return { path, target, exists: !!info };
}

// Exclusive private output directory, one writer. Invalidate before the
// first trust check, so a failed rebuild cannot leave yesterday's result.
export function publishLocal(dir, generate, validate) {
  const { path, target, exists } = output(dir);
  if (exists) unlinkSync(target);
  check(readdirSync(path).length === 0);
  const temporary = target + '.pending';
  const bytes = generate();
  writeFileSync(temporary, bytes, { flag: 'wx', mode: 0o600 });
  try {
    validate(readFileSync(temporary));
    renameSync(temporary, target);
  } finally {
    if (lstatSync(temporary, { throwIfNoEntry: false })) unlinkSync(temporary);
  }
}

function main([action, b, r, proof, dir, expected, ...extra]) {
  if (action === 'verify') {
    check(!extra.length);
    attest(b, r, proof);
    const { path, target } = output(dir);
    check(readdirSync(path).length === 1);
    verify(readFileSync(target), b, r, expected);
    return expected;
  }
  check(action === 'generate');
  let digest;
  publishLocal(dir, () => {
    check(expected === undefined && !extra.length);
    attest(b, r, proof);
    const bytes = intersect(b, r, buildGraph(b), buildGraph(r));
    digest = sha256(bytes);
    return bytes;
  }, bytes => {
    attest(b, r, proof);
    verify(bytes, b, r, digest);
  });
  return digest;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    console.log(main(process.argv.slice(2)));
  } catch {
    console.error('Content Health unavailable');
    process.exitCode = 1;
  }
}

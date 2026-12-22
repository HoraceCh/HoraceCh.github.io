import { closeSync, constants, fstatSync, openSync, readSync, lstatSync, readFileSync, readdirSync, realpathSync, renameSync, unlinkSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { userInfo, tmpdir } from 'node:os';
import { basename, dirname, isAbsolute, join, relative, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildGraph, checkInventory, git } from './content-health-build.mjs';
import { check, intersect, sha256, verify } from './content-health-contract.mjs';

const file = 'content-health.v1.json';
const golden = 'tests/fixtures/content-health/v1/golden.json';
const goldenHash = 'a4597ba451470c96f6d1cdb746a66ce50247050a09298640c68493d00f87f11f';

// An independent release authority provisions ONLY the latest checked receipt here.
const maxAgeMs = 15 * 60 * 1000;
export function checkPagesReceipt(bytes, approvedDigest, b, r, now = Date.now()) {
  check(Buffer.isBuffer(bytes) && bytes.length <= 4096 && sha256(bytes) === approvedDigest);
  const v = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  const keys = ['version', 'repository', 'environment', 'workflow', 'branch', 'status',
    'deploymentId', 'runId', 'baselineRevision', 'baselineTree', 'revision', 'candidateTree',
    'scope', 'fixtureSha256', 'checkedAt'];
  check(v && Object.keys(v).length === keys.length && keys.every(k => typeof v[k] === 'string'));
  // Fixed-order re-encoding rejects duplicate/extra keys, alternate encodings and BOMs.
  const ordered = Object.fromEntries(keys.map(k => [k, v[k]]));
  check(bytes.equals(Buffer.from(JSON.stringify(ordered) + '\n')));
  check(v.version === 'w03-pages-receipt/v1' && v.repository === 'HoraceCh/HoraceCh.github.io' &&
    v.environment === 'github-pages' && v.workflow === '.github/workflows/deploy.yml' &&
    v.branch === 'main' && v.status === 'latest-successful-deployment' &&
    v.scope === 'verified-public-baseline' && v.fixtureSha256 === goldenHash);
  check([v.deploymentId, v.runId].every(id => /^[1-9][0-9]{0,19}$/.test(id)));
  check([b, r, v.baselineTree, v.candidateTree].every(id => typeof id === 'string' && /^[0-9a-f]{40}$/.test(id)));
  check(v.baselineRevision === b && v.revision === r);
  const time = Date.parse(v.checkedAt);
  check(Number.isFinite(time) && new Date(time).toISOString() === v.checkedAt &&
    Number.isFinite(now) && now >= time && now - time < maxAgeMs);
  return ordered;
}

function windowsRead(path, receipt, limit) {
  const root = mkdtempSync(join(tmpdir(), 'w03-reader-'));
  try {
    execFileSync('C:\\Windows\\System32\\icacls.exe',
      [root, '/inheritance:r', '/grant:r', userInfo().username + ':(OI)(CI)F'],
      { windowsHide: true, stdio: 'pipe', timeout: 5000 });
    const exe = join(root, 'reader.exe');
    const source = fileURLToPath(new URL('./ContentHealthFile.cs', import.meta.url));
    const options = { windowsHide: true, stdio: 'pipe', cwd: root, env: { SystemRoot: 'C:\\Windows', TEMP: root, TMP: root } };
    execFileSync('C:\\Windows\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe',
      ['/nologo', '/noconfig', '/r:C:\\Windows\\Microsoft.NET\\Framework64\\v4.0.30319\\System.dll',
        '/warnaserror', '/out:' + exe, source], { ...options, timeout: 15000 });
    return execFileSync(exe, [receipt ? 'receipt' : 'artifact', path], { ...options, maxBuffer: limit, timeout: 5000 });
  } catch {
    throw Error('Content Health unavailable');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

export function readPinned(path, receipt) {
  const limit = receipt ? 4096 : 2097152;
  const entry = lstatSync(path, { bigint: true });
  check(entry.isFile() && entry.nlink === 1n && entry.size > 0n && entry.size <= limit &&
    entry.ino !== 0n && realpathSync.native(path) === path);
  const same = info => info.isFile() && info.nlink === 1n && info.dev === entry.dev &&
    info.ino === entry.ino && info.size === entry.size && info.mtimeNs === entry.mtimeNs &&
    info.ctimeNs === entry.ctimeNs && info.birthtimeNs === entry.birthtimeNs;
  if (process.platform === 'win32') {
    const bytes = windowsRead(path, receipt, limit);
    check(bytes.length === Number(entry.size) && same(lstatSync(path, { bigint: true })));
    return bytes;
  }
  check(process.platform === 'linux' && typeof process.getuid === 'function' && constants.O_NOFOLLOW);
  const privateEntry = info => info.uid === BigInt(process.getuid()) && (info.mode & 0o077n) === 0n;
  const parent = lstatSync(dirname(path), { bigint: true });
  if (receipt) check(privateEntry(entry) && parent.isDirectory() && privateEntry(parent));
  const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    check(same(fstatSync(fd, { bigint: true })));
    const bytes = Buffer.alloc(Number(entry.size));
    check(readSync(fd, bytes, 0, bytes.length, 0) === bytes.length);
    check(same(fstatSync(fd, { bigint: true })) && same(lstatSync(path, { bigint: true })));
    const after = lstatSync(dirname(path), { bigint: true });
    check(after.dev === parent.dev && after.ino === parent.ino && after.ctimeNs === parent.ctimeNs);
    return bytes;
  } finally {
    closeSync(fd);
  }
}

function currentReceipt(proof, b, r) {
  check(typeof proof === 'string' && /^[0-9a-f]{64}$/.test(proof));
  const directory = join(userInfo().homedir, '.horace-pages-authority');
  check(outside('.', directory) && realpathSync.native(directory) === directory && lstatSync(directory).isDirectory());
  return checkPagesReceipt(readPinned(join(directory, 'current.json'), true), proof, b, r);
}

function attest(b, r, proof) {
  check(realpathSync('.') === realpathSync(new URL('../', import.meta.url)));
  check(['git@github.com:HoraceCh/HoraceCh.github.io.git', 'https://github.com/HoraceCh/HoraceCh.github.io.git']
    .includes(git('remote', 'get-url', 'origin')));
  check(git('rev-parse', '--is-shallow-repository') === 'false');
  check(git('rev-parse', 'HEAD') === r);
  for (const script of ['tools/content-health.mjs', 'tools/content-health-contract.mjs', 'tools/content-health-build.mjs', 'tools/ContentHealthFile.cs']) {
    check(git('rev-parse', r + ':' + script) === git('hash-object', '--path=' + script, script));
  }
  check(!git('status', '--porcelain', '--untracked-files=no'));
  check(!git('ls-files', '--others', '--exclude-standard', '--', 'src', 'astro-public', 'tools', 'tests/fixtures/content-health'));
  const receipt = currentReceipt(proof, b, r);
  check(git('rev-parse', r + '^{tree}') === receipt.candidateTree);
  checkInventory(b, r, receipt.baselineTree);
  const fixture = readFileSync(golden);
  verify(fixture, '0'.repeat(40), '1'.repeat(40), goldenHash);
}

function outside(root, path) {
  const rel = relative(realpathSync(root), path);
  return isAbsolute(rel) || rel === '..' || rel.startsWith('..' + sep);
}

function output(dir, allowPromoted = false) {
  check(isAbsolute(dir) && lstatSync(dir).isDirectory());
  const path = realpathSync(dir);
  check(realpathSync.native(dir) === dir);
  const privateHome = join(realpathSync(userInfo().homedir), '.horace-content-health');
  const scratch = dirname(path) === realpathSync(tmpdir()) && /^horace-health-[a-zA-Z0-9]{6}$/.test(basename(path));
  check(scratch || (allowPromoted && path === privateHome));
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
    validate(readPinned(temporary, false));
    renameSync(temporary, target);
  } finally {
    if (lstatSync(temporary, { throwIfNoEntry: false })) unlinkSync(temporary);
  }
}

function main([action, b, r, proof, dir, expected, ...extra]) {
  if (action === 'verify') {
    check(!extra.length);
    attest(b, r, proof);
    const { path, target } = output(dir, true);
    check(readdirSync(path).length === 1);
    verify(readPinned(target, false), b, r, expected);
    attest(b, r, proof);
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

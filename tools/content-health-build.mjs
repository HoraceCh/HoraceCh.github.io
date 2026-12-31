import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { check } from './content-health-contract.mjs';

// These Git objects cover every Note, asset (including the manifest) and override byte.
const pinned = {
  'src/content/notes': '3c0bd93998993f4869644701be08a1631c511914',
  'astro-public/notes-assets': 'cbc829f87cb254eb0ffaa9e6717fe478ebeb6415',
  'src/data/note-publication-overrides.json': 'b48f4763f1b2450a6db0a609dba38c14e448c03b',
};

export function inventoryMatches(ref) {
  check(typeof ref === 'string' && /^[0-9a-f]{40}$/.test(ref));
  return Object.entries(pinned).every(([path, oid]) => git('rev-parse', ref + ':' + path) === oid);
}

export function git(...args) {
  return execFileSync('git', ['--no-replace-objects', ...args], { stdio: 'pipe', windowsHide: true }).toString().trim();
}

export function checkInventory(b, r, baselineTree) {
  check(/^[a-f0-9]{40}$/.test(b) && git('rev-parse', b + '^{commit}') === b);
  check(/^[a-f0-9]{40}$/.test(baselineTree) && git('rev-parse', b + '^{tree}') === baselineTree);
  check(/^[a-f0-9]{40}$/.test(r) && git('rev-parse', r + '^{commit}') === r);
  git('merge-base', '--is-ancestor', b, r);
  check(inventoryMatches(b) && inventoryMatches(r));
}

// Extract only committed build inputs. No checkout overlays, ignored content or local publish config.
function extract(root, ref) {
  const paths = ['src', 'astro-public', 'astro.config.mjs', 'package.json', 'tsconfig.json',
    // ls-tree selects only blobs present at this revision, including pre-plugin histories.
    'tools/satteri-katex.mjs', 'tools/satteri-task-labels.mjs', 'tools/note-image-metadata.mjs',
    'tools/satteri-bare-url-boundaries.mjs', 'tools/satteri-redundant-link-icon.mjs'];
  const lines = git('ls-tree', '-rz', ref, '--', ...paths).split('\0').filter(Boolean);
  const files = lines.map(line => {
    const [, oid, name] = /^100644 blob ([a-f0-9]{40})\t(.+)$/.exec(line);
    check(!name.includes('\\') && !name.includes(':') && !name.split('/').includes('..'));
    return { oid, name };
  });
  const raw = execFileSync('git', ['--no-replace-objects', 'cat-file', '--batch'], {
    input: files.map(f => f.oid + '\n').join(''), maxBuffer: 256 * 1024 * 1024, windowsHide: true, stdio: 'pipe',
  });
  let pos = 0;
  for (const { oid, name } of files) {
    const end = raw.indexOf(10, pos);
    const [id, type, size] = raw.toString('ascii', pos, end).split(' ');
    check(id === oid && type === 'blob' && end >= pos);
    const file = join(root, name);
    mkdirSync(dirname(file), { recursive: true });
    pos = end + 1;
    writeFileSync(file, raw.subarray(pos, pos + Number(size)), { flag: 'wx' });
    pos += Number(size) + 1;
  }
  check(pos === raw.length);
}

const probe = `
import { writeFileSync } from 'node:fs';
import { loadNotePublicationModel, noteHref } from '../utils/notePublication';
import { loadProjectPublicationModel, projectHref } from '../utils/projectPublication';
import { buildNoteBacklinksIndex } from '../utils/noteBacklinks';
import { project } from '../../tools/content-health-contract.mjs';

export async function GET() {
  const notes = await loadNotePublicationModel();
  const projects = await loadProjectPublicationModel();
  const targets = list => new Map(list.map(n => [n.slug, { slug:n.slug, title:n.data.title }]));
  const links = buildNoteBacklinksIndex({
    sources: notes.routable.map(n => n.source),
    knownTargets: targets(notes.all), routableTargets: targets(notes.routable),
  });
  const graph = project(notes, projects, links);
  for (const node of graph.nodes) {
    const href = node.kind === 'note' ? noteHref(node) : projectHref(node);
    if (href !== '/' + node.kind + 's/' + node.slug + '/') throw Error('route');
  }
  writeFileSync('projection.json', JSON.stringify(graph), { flag:'wx' });
  return new Response('');
}`;

export function buildGraph(ref) {
  const root = mkdtempSync(join(tmpdir(), 'health-'));
  try {
    extract(root, ref);
    writeFileSync(join(root, 'src/pages/health-check.json.ts'), probe, { flag: 'wx' });
    writeFileSync(join(root, 'tools/content-health-contract.mjs'),
      readFileSync(new URL('./content-health-contract.mjs', import.meta.url)), { flag: 'wx' });
    const modules = resolve('node_modules');
    symlinkSync(modules, join(root, 'node_modules'), 'junction');
    execFileSync(process.execPath, [join(modules, 'astro/bin/astro.mjs'), 'build'], {
      cwd: root, env: { ...process.env, ASTRO_TELEMETRY_DISABLED: '1' }, stdio: 'pipe', windowsHide: true,
    });
    const graph = JSON.parse(readFileSync(join(root, 'projection.json'), 'utf8'));
    check(graph.nodes.length > 0);
    for (const node of graph.nodes) {
      const html = join(root, 'dist', node.kind + 's', node.slug, 'index.html');
      check(statSync(html).size > 0);
    }
    return graph;
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

import { hash } from 'node:crypto';

export const version = 'horace-content-health/v1';
export const scope = 'verified-public-baseline';
export const sha256 = bytes => hash('sha256', bytes);

export function check(ok) {
  if (!ok) throw new Error('Content Health unavailable');
}

function slug(value) {
  check(typeof value === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value));
  return value;
}

const key = node => node.kind + ':' + node.slug;
const compare = fields => (a, b) => {
  for (const field of fields) {
    const order = Buffer.compare(Buffer.from(a[field]), Buffer.from(b[field]));
    if (order) return order;
  }
  return 0;
};

// Only the isolated Astro build calls this with the actual publication models.
export function project(notes, projects, backlinks) {
  check(!notes.issues.some(i => i.severity === 'error') && !projects.issues.some(i => i.severity === 'error'));
  check(!backlinks.issues.length && !backlinks.unresolvedLinks.length);
  const nodes = [];
  const visible = new Set();
  const known = new Set();
  for (const [kind, all, included] of [
    ['note', notes.all, notes.discoverable], ['project', projects.all, projects.listed],
  ]) {
    for (const row of all) {
      const id = kind + ':' + slug(row.slug);
      check(!known.has(id));
      known.add(id);
    }
    for (const row of included) {
      const node = { kind, slug: slug(row.slug) };
      check(known.has(key(node)) && !visible.has(key(node)));
      visible.add(key(node));
      nodes.push(node);
    }
  }
  const edges = new Map();
  function relation(kind, source, target) {
    const from = 'note:' + slug(source);
    const to = 'note:' + slug(target);
    check(known.has(from) && known.has(to) && from !== to);
    if (visible.has(from) && visible.has(to)) edges.set([kind, from, to].join('|'), { kind, from, to });
  }
  for (const row of notes.routable) {
    check(Array.isArray(row.data.related));
    for (const target of row.data.related) relation('related', row.slug, target);
    for (const link of backlinks.outgoingLinksBySlug[row.slug]) {
      check(link.sourceSlug === row.slug);
      relation('link', link.sourceSlug, link.targetSlug);
    }
  }
  return { nodes, edges: [...edges.values()] };
}

export function encode(baselineRevision, revision, nodes, edges) {
  for (const id of [baselineRevision, revision]) check(typeof id === 'string' && /^[0-9a-f]{40}$/.test(id));
  const ids = new Set();
  const cleanNodes = nodes.map(({ kind, slug: value }) => {
    check(kind === 'note' || kind === 'project');
    const node = { kind, slug: slug(value) };
    check(!ids.has(key(node)));
    ids.add(key(node));
    return node;
  }).sort(compare(['kind', 'slug']));
  const seen = new Set();
  const cleanEdges = edges.map(({ kind, from, to }) => {
    check(kind === 'link' || kind === 'related');
    check(ids.has(from) && ids.has(to) && from.startsWith('note:') && to.startsWith('note:') && from !== to);
    const id = [kind, from, to].join('|');
    check(!seen.has(id));
    seen.add(id);
    return { kind, from, to };
  }).sort(compare(['kind', 'from', 'to']));
  const data = { version, scope, baselineRevision, revision, nodes: cleanNodes, edges: cleanEdges };
  return Buffer.from(JSON.stringify(data) + '\n');
}

export function intersect(b, r, baseline, candidate) {
  const ids = new Set(baseline.nodes.map(key));
  const links = new Set(baseline.edges.map(e => JSON.stringify([e.kind, e.from, e.to])));
  return encode(b, r, candidate.nodes.filter(n => ids.has(key(n))),
    candidate.edges.filter(e => links.has(JSON.stringify([e.kind, e.from, e.to]))));
}

export function verify(bytes, b, r, digest) {
  check(Buffer.isBuffer(bytes) && sha256(bytes) === digest);
  let value;
  try {
    value = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch { check(false); }
  // Re-encoding also rejects duplicate keys, extra fields, BOM, alternate ordering and escapes.
  check(bytes.equals(encode(b, r, value.nodes, value.edges)));
}

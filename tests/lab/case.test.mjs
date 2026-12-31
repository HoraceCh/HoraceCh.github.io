import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, mkdirSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseDocument } from 'yaml';
import { managed } from '../publication/managedProject.mjs';
import { loadProjects } from '../publication/astroProjects.mjs';
import { checkEngineeringProjects } from '../../tools/engineering-projects.mjs';

const dir = 'src/content/projects';
const documents = readdirSync(dir).filter(name => name.endsWith('.md')).sort()
  .map(name => readFileSync(join(dir, name), 'utf8'));

test('managed edit and inverse preserve bytes and real Astro identities', () => {
  assert.equal(checkEngineeringProjects(), documents.length);
  const edited = documents.map(markdown => {
    const toggle = s => s.replace(/^published: (true|false)/m, (_, old) => 'published: ' + (old === 'false'));
    const changed = toggle(markdown);
    assert.notEqual(markdown, changed);
    assert.ok(managed(changed));
    assert.equal(toggle(changed), markdown);
    const header = parseDocument(markdown.split(/^---\r?$/m)[1]);
    const title = header.get('title');
    header.set('title', title + ' (review)');
    const rewrite = '---\n' + header.toString({lineWidth:0}) + '---\n' + markdown.split(/^---\r?\n/m).slice(2).join('---\n');
    assert.ok(managed(rewrite));
    return rewrite;
  });
  const result = loadProjects({initial: documents, edited});
  assert.equal(result.initial.length, documents.length);
  assert.equal(result.edited.length, documents.length);
  for (const {id, data} of result.initial) {
    assert.deepEqual(result.edited.find(entry => entry.id === id).data, {...data, title:data.title+' (review)'});
  }
});

test('engineering build guard fails closed on unknown keys, duplicate identity or missing images', t => {
  const root = mkdtempSync(join(tmpdir(), 'lab-case-'));
  t.after(() => rmSync(root,{recursive:true,force:true}));
  mkdirSync(join(root,dir),{recursive:true});
  mkdirSync(join(root,'astro-public'));
  const candidate = documents.find(s => s.includes('id: ai-retrieval-tool'));
  const save = s => writeFileSync(join(root,dir,'case.md'),s);
  save(candidate);
  assert.equal(checkEngineeringProjects(root),1);
  for (const invalid of ['unexpected: true','images: [{src: /missing.png, alt: sample}]','images: [{src: /../missing.png, alt: sample}]']) {
    save(candidate.replace('---','---\n'+invalid));
    assert.throws(() => checkEngineeringProjects(root));
  }
  save(candidate);
  writeFileSync(join(root,dir,'another.md'),candidate);
  assert.throws(() => checkEngineeringProjects(root),/Duplicate/);
});

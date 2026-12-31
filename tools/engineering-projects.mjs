import { globSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { parse } from 'yaml';
import { managed } from '../tests/publication/managedProject.mjs';

// Apply the existing managed profile to engineering releases only. The wider
// historical Website reader and its fixture decisions are deliberately intact.
export function checkEngineeringProjects(root = process.cwd()) {
  const directory = resolve(root, 'src/content/projects');
  const records = globSync('**/*.{md,mdx}', { cwd: directory });
  if (!records.length) throw new Error('No engineering records found');
  const ids = new Set(), slugs = new Set();
  const assets = realpathSync(resolve(root, 'astro-public'));
  for (const name of records) {
    const markdown = readFileSync(resolve(directory, name), 'utf8');
    if (!managed(markdown)) throw new Error('Invalid managed v1 project: ' + name);
    const data = parse(markdown.split(/^---\r?$/m)[1]);
    if (ids.has(data.id) || slugs.has(data.slug)) throw new Error('Duplicate project identity: ' + name);
    ids.add(data.id);
    slugs.add(data.slug);
    const images = (data.images ?? []).map(image => image.src);
    for (const item of data.evidence ?? []) {
      if (item.type === 'image' && item.url.startsWith('/')) images.push(item.url);
    }
    for (const image of images) {
      if (!/^\/(?!\/)/.test(image) || image.includes('\\') || image.split('/').includes('..')) {
        throw new Error('Expected a local project image: ' + name);
      }
      const file = realpathSync(resolve(assets, image.slice(1)));
      if (!file.startsWith(assets + sep) || !statSync(file).isFile()) {
        throw new Error('Invalid project image: ' + name);
      }
    }
  }
  return records.length;
}

export const engineeringAdmission = {
  name: 'engineering-project-admission',
  hooks: { 'astro:build:start': () => { checkEngineeringProjects(); } },
};

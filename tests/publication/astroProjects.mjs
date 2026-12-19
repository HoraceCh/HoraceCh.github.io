import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

// Run inside Astro sync. Keep Astro's schema, Markdown entry types, parseData and
// store. Give each invocation a clean store and its own src/content/projects.
export async function observe(context, loader) {
  const results = {};
  const root = context.config.root;
  for (const name of JSON.parse(readFileSync(new URL('cases.json', root)))) {
    context.store.clear();
    const caseRoot = new URL(name + '/', root);
    try {
      await loader.load({ ...context, config: { ...context.config, root: caseRoot, srcDir: new URL('src/', caseRoot) } });
      results[name] = context.store.values().map(({ id, data }) => ({ id, data }));
    } catch (error) {
      results[name] = { error: error.name, message: error.message };
    }
  }
  writeFileSync(new URL('results.json', root), JSON.stringify(results));
}

export function loadProjects(cases) {
  const root = mkdtempSync(resolve('.project-contract-'));
  try {
    mkdirSync(join(root, 'src'));
    writeFileSync(join(root, 'astro.config.mjs'), `
      import site from '../astro.config.mjs';
      export default { markdown: site.markdown, cacheDir: '.astro/cache', vite: { cacheDir: '.astro/vite' } };
    `);
    writeFileSync(join(root, 'src/content.config.ts'), `
      import { collections as site } from '../../src/content.config.ts';
      import { observe } from '../../tests/publication/astroProjects.mjs';
      export const collections = {
        projects: { ...site.projects, loader: {
          name: 'project-contract',
          load: context => observe(context, site.projects.loader),
        } },
      };
    `);
    writeFileSync(join(root, 'cases.json'), JSON.stringify(Object.keys(cases)));
    for (const [name, documents] of Object.entries(cases)) {
      const dir = join(root, name, 'src/content/projects');
      mkdirSync(dir, { recursive: true });
      documents.forEach((markdown, i) => writeFileSync(join(dir, i + '.md'), markdown));
    }
    execFileSync(process.execPath, [resolve('node_modules/astro/bin/astro.mjs'), 'sync'], {
      cwd: root, env: { ...process.env, ASTRO_TELEMETRY_DISABLED: '1' },
    });
    return JSON.parse(readFileSync(join(root, 'results.json')));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

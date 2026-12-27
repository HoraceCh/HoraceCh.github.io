import type { APIRoute } from 'astro';
import { alternateLinks, pairAt } from '../i18n/routing';
import { buildNoteModuleTree, flattenNoteModuleTree, isPublicBrowseNote } from '../utils/noteModules';
import { loadNotePublicationModel, noteHref } from '../utils/notePublication';
import { categoryDefinitions, pathDefinitions } from '../utils/notes';
import { loadProjectPublicationModel, projectHref } from '../utils/projectPublication';
import { slugify } from '../utils/slugify';

type SitemapEntry = {
  path: string;
  lastmod?: string;
};

const STATIC_PUBLIC_PATHS = [
  '/',
  '/about/',
  '/zh/about/',
  '/resume/',
  '/zh/resume/',
  '/projects/',
  '/notes/',
  '/notes/archive/',
  '/notes/collections/',
  '/notes/explore/',
  '/research/',
  '/links/',
  '/contact/',
] as const;

function formatLastmod(value: Date | undefined): string | undefined {
  if (!(value instanceof Date) || Number.isNaN(value.valueOf())) {
    return undefined;
  }
  return value.toISOString().slice(0, 10);
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function normalizePath(path: string): string {
  if (path === '/') return '/';
  const withLeading = path.startsWith('/') ? path : `/${path}`;
  return withLeading.endsWith('/') ? withLeading : `${withLeading}/`;
}

export const GET: APIRoute = async ({ site }) => {
  const origin = site ?? new URL('https://horacech.github.io');
  const [projectModel, noteModel] = await Promise.all([
    loadProjectPublicationModel(),
    loadNotePublicationModel(),
  ]);

  const entriesByPath = new Map<string, SitemapEntry>();
  const addEntry = (rawPath: string, lastmod?: string) => {
    const path = normalizePath(rawPath);
    const existing = entriesByPath.get(path);
    if (!existing) {
      entriesByPath.set(path, { path, lastmod });
    } else if (lastmod && (!existing.lastmod || lastmod > existing.lastmod)) {
      existing.lastmod = lastmod;
    }
  };

  for (const path of STATIC_PUBLIC_PATHS) {
    addEntry(path);
  }

  for (const project of projectModel.listed) {
    addEntry(projectHref(project), formatLastmod(project.entry.data.date));
  }

  for (const note of noteModel.discoverable) {
    addEntry(noteHref(note), formatLastmod(note.data.updated ?? note.data.date));
  }

  const publicBrowseNotes = noteModel.discoverable.filter(isPublicBrowseNote);
  const moduleNodes = flattenNoteModuleTree(buildNoteModuleTree(publicBrowseNotes));
  for (const moduleNode of moduleNodes) {
    addEntry(moduleNode.href, formatLastmod(moduleNode.latestDate));
  }

  for (const category of categoryDefinitions) {
    const matching = publicBrowseNotes.filter((note) => note.data.category === category.name);
    if (matching.length > 0) {
      const latest = matching
        .map((note) => formatLastmod(note.data.updated ?? note.data.date))
        .filter((date): date is string => Boolean(date))
        .sort()
        .at(-1);
      addEntry(`/notes/categories/${slugify(category.name)}/`, latest);
    }
  }

  for (const pathDef of pathDefinitions) {
    const matching = publicBrowseNotes.filter((note) => note.data.path === pathDef.title);
    if (matching.length > 0) {
      const latest = matching
        .map((note) => formatLastmod(note.data.updated ?? note.data.date))
        .filter((date): date is string => Boolean(date))
        .sort()
        .at(-1);
      addEntry(`/notes/paths/${slugify(pathDef.title)}/`, latest);
    }
  }

  const sortedEntries = [...entriesByPath.values()].sort((a, b) => a.path.localeCompare(b.path, 'en'));

  const urlBlocks = sortedEntries.map(({ path, lastmod }) => {
    const loc = new URL(path, origin).href;
    const pilot = pairAt(path);
    const alternates = pilot ? alternateLinks(pilot.id, origin) : [];
    const lines = [
      '  <url>',
      `    <loc>${escapeXml(loc)}</loc>`,
      ...(lastmod ? [`    <lastmod>${escapeXml(lastmod)}</lastmod>`] : []),
      ...alternates.map(
        (item) =>
          `    <xhtml:link rel="alternate" hreflang="${escapeXml(item.hreflang)}" href="${escapeXml(item.href)}" />`,
      ),
      '  </url>',
    ];
    return lines.join('\n');
  });

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
    ...urlBlocks,
    '</urlset>',
    '',
  ].join('\n');

  return new Response(xml, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
    },
  });
};

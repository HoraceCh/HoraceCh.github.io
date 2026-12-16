import { buildNoteModuleTree, flattenNoteModuleTree, isPublicBrowseNote, isOrdinaryNote, getNoteHierarchySegments } from './noteModules';
import { noteHref, type EffectiveNote, type NotePublicationModel } from './notePublication';
import { pathDefinitions } from './notes';
import { slugify } from './slugify';

const link = (note: EffectiveNote) => ({
  title: note.data.title,
  lang: note.data.language,
  href: noteHref(note),
});

export interface ReadingOrder {
  kind: 'Collection' | 'Module' | 'Learning path';
  title: string;
  href: string;
  entries: ReturnType<typeof link>[];
  current: number;
}

// A local position in an existing list, not progress or a suggested prerequisite.
// Index pages are entrances, not chapters. Never derive discovery from routableBySlug.
export function buildReadingOrders(model: Pick<NotePublicationModel, 'discoverable'>) {
  const orders = new Map<string, ReadingOrder>();
  const notes = model.discoverable.filter(isPublicBrowseNote);

  function addGroup(group: Pick<ReadingOrder, 'kind' | 'title' | 'href'>, members: EffectiveNote[]) {
    if (members.length < 2) return;
    const entries = members.map(link);
    members.forEach((note, current) => {
      orders.set(note.slug, { ...group, entries, current });
    });
  }

  // Only direct siblings: never cross from one child module to another.
  for (const node of flattenNoteModuleTree(buildNoteModuleTree(notes))) {
    addGroup({
      kind: node.segments.length > 1 ? 'Module' : 'Collection',
      title: node.title,
      href: node.href,
    }, node.notes);
  }

  // Some English essays have a named learning path rather than a module.
  // Keep the existing /notes/paths/[path] order and use only defined routes.
  for (const path of pathDefinitions) {
    const members = notes
      .filter(note => note.data.path === path.title)
      .sort((a, b) => (a.data.order ?? 999) - (b.data.order ?? 999) || b.data.date.valueOf() - a.data.date.valueOf());
    if (members.some(note => !isOrdinaryNote(note) || getNoteHierarchySegments(note).length > 0)) continue;
    addGroup({ kind: 'Learning path', title: path.title, href: `/notes/paths/${slugify(path.title)}/` }, members);
  }
  return orders;
}

import { stripObsidianComments } from './obsidian-comments.mjs';
import { markdownToMdast } from 'satteri';

const maxLength = 240;
const sentences = new Intl.Segmenter('und', { granularity: 'sentence' });
const words = new Intl.Segmenter('und', { granularity: 'word' });
const cjk = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;

// Use the same Markdown grammar as the site. Only flatten to text after syntax has
// been parsed: an escaped table pipe, a C pointer and a thematic break are not alike.
export function makeNoteSummary(source, { firstBlock = false, resolveWikiLabel, formatMath }) {
  // Preserve the sync pipeline's existing policy: Obsidian comments never flow
  // into public metadata, even if they contain otherwise valid Markdown.
  const markdown = stripObsidianComments(String(source ?? ''), ' ');
  const tree = markdownToMdast(markdown, {
    features: { frontmatter: false, math: { singleDollarTextMath: true } },
  });
  if (!firstBlock) return finish(project(tree));
  for (const block of tree.children) {
    const preview = finish(project(block));
    if (preview) return preview;
  }
  return '';

  function project(node) {
    const text = (value, atomic = false) => [{ value, atomic }];
    const children = (separator = false) => (node.children ?? []).flatMap((child, index) => [
      ...(index && separator ? text(' ') : []),
      ...project(child),
    ]);
    switch (node.type) {
      case 'root':
      case 'blockquote':
      case 'list':
      case 'listItem':
      case 'table':
      case 'tableRow':
        return children(true);
      case 'paragraph':
      case 'tableCell':
      case 'strong':
      case 'emphasis':
      case 'delete':
      case 'link':
      case 'linkReference':
        return children();
      case 'text':
        return text(node.value
          .replace(/!\[\[[^\]]+\]\]/g, ' ')
          .replace(/\[\[([^\]]+)\]\]/g, (_match, target) => resolveWikiLabel(target))
          .replace(/==([^=\n]+)==/g, '$1')
          .replace(/^\[![\w-]+\][+-]?[ \t]*/i, ''));
      case 'inlineCode':
        return text(node.value, true);
      case 'inlineMath':
      case 'math':
        return text(formatMath(node.value), true);
      case 'break':
      case 'image':
      case 'imageReference':
        return text(' ');
      case 'html':
        return /^<br\s*\/?>$/i.test(node.value) ? text(' ') : [];
      default:
        // Headings, code fences, thematic rules, raw HTML and reference
        // definitions do not make a useful or safe public description.
        return [];
    }
  }
}

function finish(parts) {
  let value = '';
  const atoms = [];
  for (const part of parts) {
    // Inline code is already single-line and may contain meaningful spaces.
    let next = part.atomic ? part.value : part.value.replace(/\s+/g, ' ');
    if (!value || value.endsWith(' ')) next = next.replace(/^ /, '');
    if (part.atomic && next) atoms.push([value.length, value.length + next.length]);
    value += next;
  }
  value = value.trimEnd();
  if (value.length <= maxLength) return value;

  const limit = maxLength - 1;
  const safe = (i) => i > 0 && i <= limit && !atoms.some(([start, end]) => start < i && i < end);
  let sentenceEnd = 0;
  for (const { index, segment } of sentences.segment(value)) {
    const end = index + segment.trimEnd().length;
    if (end > limit) break;
    if (safe(end) && /[.!?。！？]$/u.test(value.slice(0, end))) sentenceEnd = end;
  }
  if (sentenceEnd >= maxLength / 2) return value.slice(0, sentenceEnd);

  let wordEnd = 0;
  for (const match of value.matchAll(/ /g)) {
    if (match.index > limit) break;
    if (safe(match.index)) wordEnd = match.index;
  }
  // Unlike space-delimited Latin words, CJK words usually have no visible
  // separator. Only accept these boundaries within a run of CJK letters.
  for (const { index } of words.segment(value)) {
    if (index > limit) break;
    if (index > wordEnd && safe(index) && cjk.test(value[index - 1] ?? '') && cjk.test(value[index] ?? '')) {
      wordEnd = index;
    }
  }
  return wordEnd ? value.slice(0, wordEnd).trimEnd() + '…' : '';
}

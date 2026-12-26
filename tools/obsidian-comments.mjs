import { markdownToMdast } from 'satteri';

// Only remove paired prose comments. A pair must never span a literal: that would
// ambiguously delete a code fragment or publish text the author meant to hide.
export function stripObsidianComments(source, separator = '') {
  if (!source.includes('%%')) return source;
  const tree = markdownToMdast(source, { features: { frontmatter: false, math: { singleDollarTextMath: true } } });
  const spans = [];
  function visit(node) {
    if (['inlineCode', 'code', 'math', 'inlineMath'].includes(node.type)) {
      spans.push([node.position.start.offset, node.position.end.offset]); return;
    }
    for (const child of node.children ?? []) visit(child);
  }
  visit(tree);
  const prose = text => {
    const pieces = text.split('%%');
    if (pieces.length % 2 === 0) throw new Error('Unclosed or cross-literal Obsidian comment; publication stopped.');
    return pieces.filter((_, index) => index % 2 === 0).join(separator);
  };
  let cursor = 0, output = '';
  for (const [start, end] of spans) {
    if (start < cursor || end < start || end > source.length) throw new Error('Invalid Markdown literal boundary.');
    output += prose(source.slice(cursor, start)) + source.slice(start, end);
    cursor = end;
  }
  return output + prose(source.slice(cursor));
}

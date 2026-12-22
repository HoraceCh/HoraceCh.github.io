// Give a read-only GFM checkbox the text of its own task, never its subtasks.
// Do not rewrite Markdown or add duplicate visible/searchable task descriptions.
function phrasing(node) {
  if (node.type === 'text') return node.value;
  if (node.tagName === 'img') return node.properties.alt || '';
  if (['ul', 'ol', 'input'].includes(node.tagName)) return '';
  return (node.children ?? []).map(phrasing).join('');
}
export const taskLabels = {
  name: 'horace-task-labels',
  element: { filter: ['li'], visit(node, ctx) {
    const first = node.children.find(child => child.type === 'element');
    const container = first?.tagName === 'p' ? first : node;
    const box = container.children.find(child => child.tagName === 'input');
    if (box?.properties.type !== 'checkbox' || !('disabled' in box.properties) ||
        box.properties.ariaLabel || box.properties.ariaLabelledBy) return;
    const name = phrasing(container).replace(/\s+/g, ' ').trim();
    if (name) ctx.replaceNode(box, {...box, properties:{...box.properties, ariaLabel:name}});
  } },
};

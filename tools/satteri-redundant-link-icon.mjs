// This specific public Runoob GIF is an ornamental "up" navigation icon,
// not a chart. Its adjacent visible text is the complete link label.
// Keep label/destination, avoid copying/hotlinking the icon, and leave any
// meaningful or unrecognised image alone (including informative GIFs).
const label = value => value.replace(/\s+/gu, ' ').trim();
export const redundantLinkIcon = {
  name: 'horace-redundant-linked-gif',
  link(node, ctx) {
    if (node.children.length !== 2) return;
    const [image, text] = node.children;
    if (image.type !== 'image' || text.type !== 'text' || image.title ||
        !image.alt || label(image.alt) !== label(text.value)) return;
    let url, target;
    try { url = new URL(image.url); target = new URL(node.url); } catch { return; }
    if (!['http:', 'https:'].includes(url.protocol) ||
        !['http:', 'https:'].includes(target.protocol) ||
        url.hostname !== 'www.runoob.com' || target.hostname !== url.hostname ||
        url.pathname !== '/images/up.gif' || url.search || url.hash ||
        url.username || url.password || url.port || target.username || target.password || target.port) return;
    ctx.replaceNode(node, { ...node, children: [text] });
  },
};

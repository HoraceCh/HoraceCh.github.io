import { isAlias, isMap, isScalar, parseDocument, visit } from 'yaml';

// Producer target only. Never use this as operation authorization.
const text = (limit, required = false) => value =>
  typeof value === 'string' && value === value.trim() && value.length <= limit && (!required || value.length > 0);
const oneOf = (...options) => value => options.includes(value);
const sequence = check => value => Array.isArray(value) && value.every(check);
const exact = (required, optional = {}) => {
  const fields = { ...required, ...optional };
  return value => value !== null && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(required).every(key => Object.hasOwn(value, key))
    && Object.entries(value).every(([key, item]) => Object.hasOwn(fields, key) && fields[key](item));
};
const identity = limit => value => text(limit, true)(value) && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
const http = value => text(2000, true)(value) && /^https?:\/\//i.test(value) && URL.canParse(value);
const boolean = value => typeof value === 'boolean';
const strings = sequence(value => typeof value === 'string' && value.length <= 500);
const description = text(4000);

function date(value) {
  if (!text(4000, true)(value)) return false;
  const match = /^(\d{4}-\d\d-\d\d)(?:T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d))?$/.exec(value);
  return !!match && Number.isFinite(Date.parse(value)) && Number.isFinite(Date.parse(match[1]))
    && new Date(match[1]).toISOString().slice(0, 10) === match[1];
}

const project = exact({
  id: identity(64), slug: identity(80), published: boolean,
  title: value => text(200, true)(value) && !/[\u0000-\u001f\u007f-\u009f]/.test(value),
  description, category: description, date,
}, {
  status: oneOf('planned', 'in-progress', 'completed', 'archived'),
  portfolioArea: oneOf('ai-workflow', 'robotics', 'mechanical-design', 'embodied-ai', 'knowledge-system', 'course-project', 'other'),
  maturity: oneOf('portfolio-ready', 'in-progress', 'learning-system', 'planned', 'archive'),
  visibility: oneOf('public', 'secondary', 'hidden'),
  role: description, timeframe: description, problem: description, contribution: description, outcome: description,
  order: Number.isSafeInteger, stack: strings, tools: strings, tags: strings, featured: boolean,
  images: sequence(exact({ src: text(2000, true), alt: value => typeof value === 'string' && value.length <= 500 })),
  evidence: sequence(exact({ label: text(500, true), url: text(2000, true) }, {
    type: oneOf('repository', 'demo', 'documentation', 'image', 'note', 'other'),
  })),
  links: exact({}, { github: http, demo: http, notes: text(2000, true) }),
});

export function managed(markdown) {
  const header = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(markdown)?.[1];
  if (!header) return false;
  const doc = parseDocument(header, { schema: 'core', customTags: ['timestamp'], uniqueKeys: true });
  if (doc.errors.length || doc.warnings.length || !isMap(doc.contents) || doc.contents.flow) return false;
  let canonical = true;
  visit(doc, {
    Node(_, node) {
      if (node.tag || node.anchor || isAlias(node)) canonical = false;
      if (isScalar(node) && typeof node.value === 'boolean' && node.source !== String(node.value)) canonical = false;
    },
    Pair(_, pair) {
      if (!isScalar(pair.key) || typeof pair.key.value !== 'string') canonical = false;
    },
  });
  const token = doc.get('published', true);
  if (!canonical || !isScalar(token) || !boolean(token.value)) return false;
  const prefix = header.slice(0, token.range[0]);
  if (!/(?:^|\n)published:[ \t]+$/.test(prefix)) return false;
  const order = doc.get('order', true);
  if (order && (!isScalar(order) || !/^-?(?:0|[1-9]\d*)$/.test(order.source))) return false;
  const data = doc.toJS();
  // Astro resolves plain timestamps before schema validation. Inspect the source
  // date to catch calendar rollover, leaving timestamp values elsewhere typed.
  if (data.date instanceof Date) data.date = doc.get('date', true).source;
  return project(data);
}

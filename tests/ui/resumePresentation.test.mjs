import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const html = await readFile('dist/resume/index.html', 'utf8');
const article = html.match(/<article class="identity-page resume-page">([\s\S]*?)<\/article>/)?.[1];
const text = value => value.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();

test('Resume preserves exact approved C2 facts, limitations and the scholarship and all four team honors in reading order', async () => {
  assert.ok(article);
  const englishLabels = JSON.parse(await readFile('src/data/about-honors.en.json', 'utf8'));
  const sourceData = JSON.parse(await readFile('src/data/home-v2.json', 'utf8'));
  const sortedHonors = sourceData.honors.toSorted((a, b) => a.order - b.order);
  const paragraphs = [...article.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/g)].map(([,value]) => text(value));
  assert.deepEqual(paragraphs.slice(0, 16), ["Resume","Robotics Engineering undergraduate","China University of Petroleum, Beijing (CUP) · Undergraduate study in Robotics Engineering.","Sep. 2025 — Jun. 2029 (expected)","Society of Petroleum Robot (SPR) · Mechanical Team","China University of Petroleum, Beijing (CUP) · Dec. 2025","Solo developer · In progress","Designed and implemented a TypeScript/Vite tool that drafts Boolean search queries for academic databases.","Examples, evaluation notes, and limitations are still being documented. No retrieval-quality benchmark or database-coverage guarantee is claimed.","Core team member · Documentation in progress","Contributed to wheel design, assembly, and robot integration. Competition participation is complete; engineering documentation remains in progress.","The team’s wider firmware and engineering artifacts are not presented as my individual work.","SolidWorks, mechanical design, wheel design, assembly, and robot integration.","TypeScript, Vite, and academic query-workflow design.","Embodied AI, Vision-Language-Action models, robot control, and AI-assisted research workflows.","Individual scholarship and team awards."]);
  assert.deepEqual(paragraphs.slice(16), sortedHonors.flatMap(award => {
    const label = englishLabels[award.id];
    return [award.date + ' · ' + label.detail, ...(label.issuer ? [label.issuer] : [])];
  }));
  const headings = [...article.matchAll(/<h([1-6])\b[^>]*>(.*?)<\/h\1>/g)].map(([,level,value]) => [level,text(value)]);
  assert.deepEqual(headings.slice(0, 11), [["1","HAO CHEN"],["2","Education"],["2","Experience"],["2","Selected projects and contributions"],["3","AI_RETRIEVAL_X / Information-Retrieval-Tool"],["3","RoboMaster 2026 Engineering Robot"],["2","Skills used in projects"],["3","Mechanical practice"],["3","Software practice"],["2","Current learning"],["2","Honors"]]);
  assert.deepEqual(headings.slice(11), sortedHonors.map(award => ["3", englishLabels[award.id].title]));
  assert.doesNotMatch(article.replace(/<a href="\/zh\/resume\/"[^>]*><span class="locale-switch__label">[^<]*<\/span><\/a>/u, ''), /lang="zh-CN"|\p{Script=Han}/u);
  assert.deepEqual([...article.matchAll(/<time datetime="([^"]+)"/g)].map(([,value]) => value), ['2025-09', '2029-06', '2025-12', '2026-08', '2026-06', '2026-06', '2026-06']);
  assert.doesNotMatch(article, /GPA|Horace Chen|Mechanical Engineering|optimized|proficien|download|<script|<form|<iframe|astro-island/i);
});

test('Resume provides exact native project and contact links without a download control', () => {
  assert.deepEqual([...article.matchAll(/<a href="([^"]+)"[^>]*>(.*?)<\/a>/g)].map(([,href,label]) => [href,text(label)]), [["mailto:chenhao@student.cup.edu.cn","chenhao@student.cup.edu.cn"],["https://github.com/HoraceCh","GitHub · HoraceCh"],["/projects/ai-retrieval-tool/","AI_RETRIEVAL_X / Information-Retrieval-Tool"],["/projects/robomaster-2026-engineering-robot/","RoboMaster 2026 Engineering Robot"]]);
  assert.doesNotMatch(article, /<button|download=|\.pdf/i);
  assert.deepEqual([...article.matchAll(/<span class="print-url">([^<]+)<\/span>/g)].map(([,value]) => value), ['github.com/HoraceCh', 'HoraceCh.github.io/projects/ai-retrieval-tool/', 'HoraceCh.github.io/projects/robomaster-2026-engineering-robot/']);
});

test('Resume metadata consistently identifies the approved current factual scope', () => {
  assert.match(html, /<title>Resume \| Horace Chan<\/title>/);
  const descriptions = [...html.matchAll(/<meta (?:name="(?:description|twitter:description)"|property="og:description") content="([^"]*)"/g)].map(([,value]) => value);
  assert.deepEqual(descriptions, Array(3).fill('Education, engineering contributions, projects, tools used, and honors for HAO CHEN (Horace Chan).'));
  assert.match(html, /rel="canonical" href="https:\/\/horacech.github.io\/resume\/"/);
});

test('Resume keeps one semantic factual body for web and print', async () => {
  const source = await readFile('src/pages/resume.astro', 'utf8');
  const css = await readFile('src/styles/resume-v3.css', 'utf8');
  assert.equal((html.match(/<article class="identity-page resume-page">/g) || []).length, 1);
  assert.match(source, /import content from '..\/data\/home-v2.json'/);
  assert.match(source, /content\.honors\.toSorted\(/);
  assert.match(css, /@page\s*\{\s*size:\s*auto;\s*margin:\s*14mm/);
  assert.match(css, /@media print/);
  assert.match(css, /break-inside:\s*avoid/);
  assert.match(css, /break-after:\s*avoid/);
  assert.doesNotMatch(css, /zoom:|transform:\s*scale|height:\s*\d+(?:mm|in)|max-height:/);
});

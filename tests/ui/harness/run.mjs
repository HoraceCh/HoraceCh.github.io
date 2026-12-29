import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const dir = fileURLToPath(new URL('../', import.meta.url));
// Keep every browser script accounted for. Never quietly ignore a new suite.
const ordinary = [
  'diagramReader', 'extremeNarrow', 'headerPaint', 'narrowNavigationFrames', 'pageRails', 'noteOutlineHistory', 'noteReadingOrder', 'plotterIdentity', 'plotterPhoneScroll',
  'portfolioDiscovery', 'qualityNavigation', 'searchDialog', 'searchProgressiveEnhancement',
  'supportComparison',
];
const historySensitive = [
  'headerReadingProgress', 'narrowShell', 'plotterRecovery', 'projectMediaNarrow',
];
const required = [...ordinary, ...historySensitive];
const scripts = readdirSync(dir).filter(f => f.endsWith('.browser.mjs')).sort();
assert.deepEqual(required.map(n => n+'.browser.mjs').sort(), scripts);
const group = process.argv[2];
assert.ok(['required','extended'].includes(group), 'Select required or extended');
const failed = [];
for (const name of group === 'required' ? required : historySensitive) {
  const historyMode = group === 'extended' ? 'bfcache' : 'cold';
  console.log('\nBrowser suite: '+name+(historySensitive.includes(name)?' ['+historyMode+']':''));
  const run = spawnSync(process.execPath,[dir+name+'.browser.mjs'],{stdio:'inherit',timeout:150_000,env:{...process.env,WEBSITE_HISTORY_MODE:historyMode}});
  if (run.status !== 0) { failed.push(name); console.error(name+': '+(run.error?.message || run.signal || run.status)); }
}
if (failed.length) { console.error('Failed suites: '+failed.join(', ')); process.exitCode=1; }

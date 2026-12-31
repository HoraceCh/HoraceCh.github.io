import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {formatCivilDate} from '../../src/utils/civilDate.ts';
test('civil dates including leap day, New Year, end of year and first of month preserve their source UTC date',()=>{
 const run = `import {formatCivilDate} from './src/utils/civilDate.ts';const dates=['2024-02-29','2026-06-26','2026-12-31','2027-01-01','2026-03-01'].map(s=>new Date(s)); console.log(JSON.stringify(dates.map(d=>[formatCivilDate(d),formatCivilDate(d,'month')])));`;
 const expected=[['Feb 29, 2024','Feb 2024'],['Jun 26, 2026','Jun 2026'],['Dec 31, 2026','Dec 2026'],['Jan 1, 2027','Jan 2027'],['Mar 1, 2026','Mar 2026']];
 for(const TZ of ['UTC','Asia/Shanghai','America/Chicago','Pacific/Kiritimati']){
  const p=spawnSync(process.execPath,['--input-type=module','-e',run],{encoding:'utf8',env:{...process.env,TZ}});
  assert.equal(p.status,0,p.stderr);assert.deepEqual(JSON.parse(p.stdout),expected,TZ);
 }
 assert.throws(()=>formatCivilDate(new Date(NaN)),RangeError);
});
test('all note renderers consume the calendar formatter instead of implicit timezone formatters',()=>{
 for(const path of ['src/components/NoteCard.astro','src/components/NoteList.astro','src/components/NoteModuleTree.astro','src/pages/notes/[slug].astro','src/pages/notes/index.astro']){
  const src=readFileSync(path,'utf8');assert.match(src,/formatCivilDate/);assert.doesNotMatch(src,/Intl\.DateTimeFormat\(|toLocaleDateString\(/);
 }
});

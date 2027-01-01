import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join} from 'node:path';

test('legacy published contact links use the requested school email without touching other data',()=>{
 for(const f of readdirSync('dist',{recursive:true,withFileTypes:true}).filter(v=>v.isFile()&&v.name.endsWith('.html'))) {
  assert.doesNotMatch(readFileSync(join(f.parentPath,f.name),'utf8'),/horacebuddle@gmail\.com/);
 }
 for(const p of ['contact','resume','zh/resume'])assert.match(readFileSync('dist/'+p+'/index.html','utf8'),/mailto:chenhao@student\.cup\.edu\.cn/);
});
test('legacy categories, collections and learning path pages use distinct titles',()=>{
 const entries=readdirSync('dist/notes',{recursive:true,withFileTypes:true}).filter(v=>v.isFile()&&v.name==='index.html'&&/\/(categories|collections|paths)\//.test(v.parentPath+'/'));
 let seen=new Set();for(const f of entries){const title=readFileSync(join(f.parentPath,f.name),'utf8').match(/<title>(.*?)<\/title>/)?.[1];assert.ok(title);assert.ok(!seen.has(title),title);seen.add(title)}
});
test('Engineering is its own opt-in build, with its own native Portal/Blog navigation and mark, and UTC archive dates',()=>{
 const gallery=readFileSync('src/components/engineering/Gallery.astro','utf8');
 assert.ok(gallery.includes("import mark from './lab-mark.png?url'"));
 assert.ok(gallery.includes('<img src={mark} width="36" height="36" alt=""/>'));
 const png=readFileSync('src/components/engineering/lab-mark.png');
 assert.equal(createHash('sha256').update(png).digest('hex'),'264b75a97a3876b4f2b8d5aa0a79b26fa483e756e766f0831aa6d678f97c83f7');
 const touch=readFileSync('src/components/engineering/lab-touch.png');
 assert.deepEqual([touch.readUInt32BE(16),touch.readUInt32BE(20)],[180,180]);
 for(const page of [gallery,readFileSync('engineering/pages/404.astro','utf8')]){
   assert.ok(page.includes('rel="icon" type="image/png" sizes="144x144" media="(prefers-color-scheme: light)" href={mark}'));
   assert.ok(page.includes('media="(prefers-color-scheme: dark)" href={touch}'));
   assert.ok(page.includes('rel="apple-touch-icon" sizes="180x180" href={touch}'));
 }
 assert.match(readFileSync('src/components/engineering/gallery.css','utf8'),/prefers-color-scheme:dark\)\{\.brand img\{background:#f1f5fb/);
 assert.match(gallery,/href="https:\/\/horacech\.com\/">Portal/);
 assert.match(gallery,/href="https:\/\/blog\.horacech\.com\/">Blog/);
 assert.ok(gallery.includes('date.toISOString().slice(0,10)'));
 const mark=readFileSync('src/components/engineering/mark.svg','utf8');
 assert.match(mark,/prefers-color-scheme: dark/);
 assert.match(mark,/#golden-silhouette \{ fill: #E4EEFF; stroke: none; \}/);
});

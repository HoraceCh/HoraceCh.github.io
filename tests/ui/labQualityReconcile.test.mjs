import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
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
 assert.match(gallery,/import mark from '\.\/mark\.svg\?url'/);
 assert.match(gallery,/href="https:\/\/horacech\.com\/">Portal/);
 assert.match(gallery,/href="https:\/\/blog\.horacech\.com\/">Blog/);
 assert.ok(gallery.includes('date.toISOString().slice(0,10)'));
 const mark=readFileSync('src/components/engineering/mark.svg','utf8');
 assert.match(mark,/prefers-color-scheme: dark/);
 assert.match(mark,/#golden-silhouette \{ fill: #E4EEFF; stroke: none; \}/);
});

import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const root='dist-engineering';
const read=path=>readFileSync(path,'utf8');
const pages=JSON.parse(read('engineering/legacy.json'));
const matrix=read('docs/engineering/routes.csv').split(/\r?\n/);
const local=path=>root+decodeURIComponent(path)+(path.endsWith('/')?'index.html':'');
let html=0, assets=0, mapped=0, held=0, retired=0, anchors=0;
for(const row of matrix){
  const match=row.match(/^"(html|asset)","https:\/\/horacech\.github\.io([^"]+)"/);
  if(!match) continue;
  const [,kind,path]=match;
  assert(existsSync(local(path)),path);
  if(kind==='asset'){assets++;continue}
  html++;
  const page=pages[path];
  if(!page) continue;
  assert(['https://horacech.com','https://blog.horacech.com'].includes(new URL(page.dest).origin));
  const source=read(local(path));
  assert(source.includes('href="'+page.dest+'"'),path);
  assert(!source.includes('http-equiv="refresh"'),path);
  if(page.hold)held++;else mapped++;
  if(page.retired)retired++;
  for(const [id,,target] of page.headings){
    assert(source.includes('id="'+id+'"'),path+'#'+id);
    if(page.hold)assert(!source.includes('data-pagefind-body'));
    if(target)assert(source.includes('href="'+page.dest+'#'+target+'"'),target);
    anchors++;
  }
}
assert.equal(mapped+held,Object.keys(pages).length);
assert.equal(mapped,194);
assert.equal(held,2);
assert.equal(retired,2);
assert.equal(html,209);
assert.equal(assets,67);
for(const app of ['Information-Retrieval-Tool','Linear-Gragh-Explorer']){
  assert(!existsSync(root+'/'+app));
}
const renderer=readdirSync(root+'/_astro').filter(name=>/^render\..+\.js$/.test(name));
assert.equal(renderer.length,1);
const bundle=readFileSync(root+'/_astro/'+renderer[0]);
for(const route of ['/','/lab/','/projects/','/projects/robomaster-2026-engineering-robot/']){
  assert(!read(local(route)).includes(renderer[0]),'Eager renderer on '+route);
}
console.log({html,assets,mapped,held,retired,anchors,renderer:bundle.length,gzip:gzipSync(bundle).length});

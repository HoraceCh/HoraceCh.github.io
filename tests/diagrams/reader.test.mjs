import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync,readdirSync} from 'node:fs';
import {admitCanvas,canvasFigure} from '../../src/diagrams/canvas.mjs';import {diagramInputs,decorateNote} from '../../src/diagrams/reader.mjs';import {prepareMermaid,diagramImage,mermaidEdgeText} from '../../src/diagrams/mermaid.mjs';
const doc={nodes:[{type:'group',id:'g',x:0,y:0,width:300,height:230,label:'Model'},{type:'text',id:'one',x:20,y:50,width:140,height:60,text:'Ideal body'},{type:'text',id:'two',x:350,y:200,width:170,height:60,text:'Forces'}],edges:[{id:'e',fromNode:'one',toNode:'two',label:'simplify'}]};
test('canvas: positions and direction retained; no private file lookup',()=>{const d=admitCanvas(JSON.stringify(doc)),s=canvasFigure(d,'dr-1');assert.equal(d.nodes[2].x,350);assert.match(s.svg,/x="350"/);assert.deepEqual(s.relations,['Ideal body → Forces (simplify)']);});
for(const [name,mutate] of Object.entries({
 file:o=>o.nodes[1]={...o.nodes[1],type:'file',file:'unpublished.md'},
 link:o=>o.nodes[1]={...o.nodes[1],type:'link',url:'https://example.org'},
 background:o=>o.nodes[0].background='other.png',
 wiki:o=>o.nodes[1].text='[[Nonpublished note]]',
 dangling:o=>o.edges[0].toNode='missing',duplicate:o=>o.nodes[1].id='g',
 huge:o=>o.nodes[1].width=100000,
 unknown:o=>o.nodes[1].experimental=true,
 nested:o=>o.nodes[1].text='![[board.canvas]]',
 local:o=>o.nodes[1].text='read ../file.md',
 })){test('canvas fail closed: '+name,()=>{const d=structuredClone(doc);mutate(d);assert.throws(()=>admitCanvas(JSON.stringify(d)))});}
test('only actual authored fenced blocks, not inline/backtick examples',()=>{assert.deepEqual(diagramInputs('Example: `mermaid`.\n\n~~~~text\n```mermaid\na-->b\n```\n~~~~'),[])});
test('public snapshot: valid/cache png dimensions match headers and original edges remain readable', async()=>{
 let count=0,bad=[];for(const name of readdirSync('src/content/notes').filter(n=>n.endsWith('.md'))){
  for(const d of diagramInputs(readFileSync('src/content/notes/'+name,'utf8'))){if(d.kind!=='mermaid')continue;count++;const m=await prepareMermaid(d.source);
   if(!m.ok){bad.push(name);continue;} for(const theme of ['light','dark']){const img=await diagramImage(m,theme);assert.equal(img.readUInt32BE(16),m.width);assert.equal(img.readUInt32BE(20),m.height);}
   if(name==='statics.md'){assert.equal(m.nodes.length,9);assert.equal(m.relations.length,13);assert(m.relations.some(v=>v.includes('自由体图')));}
  }}assert.equal(count,10);assert.deepEqual(bad,['000.md','circular-linked-list.md']);
});
test('unchanged plain Notes and literal protected pre never replaced',async()=>{const h='<p>Normal text</p>';assert.equal(await decorateNote(h,'test',[]),h);await assert.rejects(()=>decorateNote('<pre><code>A</code></pre>','note',[{kind:'mermaid',source:'A'}]),/cannot be matched/);});

import {stripObsidianComments} from '../../tools/obsidian-comments.mjs';
import {makeNoteSummary} from '../../tools/note-summary.mjs';
test('sync and summary preserve Mermaid percentages and inline formatter literals',()=>{
 const fence='~~~mermaid\nflowchart LR\n%% first\nA-->B\n%% second\nB-->C\n~~~';
 assert.equal(stripObsidianComments(fence),fence);
 assert.equal(stripObsidianComments('Open %%editor-only%% note.'),'Open  note.');
 assert.equal(makeNoteSummary('Format `printf("%% done %%")` literally.',{}),'Format printf("%% done %%") literally.');
 assert.equal(makeNoteSummary('Open %%editor-only%% note.',{}),'Open note.');
 assert.throws(()=>stripObsidianComments(fence+'\nUnclosed %% withheld.'),/publication stopped/);
 assert.throws(()=>stripObsidianComments('Before %% secret `literal` after%%.'),/publication stopped/);
});

test('canvas text view matches the authored arrowheads',()=>{for(const [fromEnd,toEnd,glyph] of [['arrow','arrow','↔'],['arrow','none','←'],['none','none','—'],['none','arrow','→']]){const d=structuredClone(doc);Object.assign(d.edges[0],{fromEnd,toEnd});assert.equal(canvasFigure(admitCanvas(JSON.stringify(d)),'dr-test').relations[0],'Ideal body '+glyph+' Forces (simplify)');}});

test('Mermaid text follows official rendered markers, including neutral and special ends',()=>{for(const [startMarker,endMarker,edge] of [['none','arrow_point','→'],['arrow_point','arrow_point','↔'],['none','none','—'],['arrow_circle','arrow_cross','○—×'],['none','unknown','—']])assert.equal(mermaidEdgeText({from:'A',to:'B',startMarker,endMarker,label:'label'}),'A '+edge+' B (label)');});

test('plate assigns semantic endpoint ink to unique ordinary forward nodes only', async()=>{
 const get = async n=>prepareMermaid(diagramInputs(readFileSync('src/content/notes/'+n+'.md','utf8'))[0].source);
 const m=await get('statics');assert.deepEqual([m.first,m.last],['静力学','自由体图 FBD']);
 for(const theme of ['light','dark'])assert.equal((await diagramImage(m,theme))[25],6,'transparent RGBA raster');
 const custom=await get('c-program-structure');assert.deepEqual([custom.first,custom.last],['',''],'explicit author styling wins');
});
test('canvas plate retains complete long labels, geometry, and authored ink ahead of role coloring',()=>{
 const c=structuredClone(doc);c.nodes[1].text='A long label that must survive truncation in an independent semantic reading mode.';c.nodes[1].height=36;c.nodes[2].color='5';const f=canvasFigure(admitCanvas(JSON.stringify(c)),'dr-layout');
 assert.match(f.svg,/dr-c-entry/);assert.match(f.svg,/color="#527aa5" data-ink="author"/);assert.match(f.svg,/…/);assert.match(f.svg,/x="350" y="200"/);
 assert.equal(f.last,'');assert(f.alt.includes(c.nodes[1].text));assert(f.relations[0].includes(c.nodes[1].text));
});

test('canvas authored edge preset and hex colors reach the line and both arrowheads, without replacing the text label',()=>{
 for(const [color,ink] of [['#ee2211','#ee2211'],['#ffffff','#ffffff'],['5','#527aa5']]){
  const d=structuredClone(doc);Object.assign(d.edges[0],{color,fromEnd:'arrow',toEnd:'arrow'});const v=canvasFigure(admitCanvas(JSON.stringify(d)),'test');
  assert(v.svg.includes('<g class="dr-cedge" color="'+ink+'" data-ink="author">'));assert(v.svg.includes('fill="'+ink+'" class="dr-c-arrow-ink"'));
  assert(v.svg.includes('class="dr-c-halo"'));assert(v.svg.includes('marker-start="url(#dr-a-test-ink-0)" marker-end="url(#dr-a-test-ink-0)"'));
  assert.deepEqual(v.relations,['Ideal body ↔ Forces (simplify)']);assert(!v.svg.includes('style='));
 }
 const plain=canvasFigure(admitCanvas(JSON.stringify(doc)),'test');assert(!plain.svg.includes('dr-c-halo'));assert(plain.svg.includes('marker-end="url(#dr-a-test)"'));
});

test('Canvas rejects shadowed members before retaining Source and redacts diagnostics', async () => {
  const valid = JSON.stringify(doc);
  const forbidden = '"nodes":[{"type":"file","file":"SYNTHETIC_MARKER.md"}]';
  for (const source of [
    '{' + forbidden + ',' + valid.slice(1),
    valid.slice(0, -1) + ',' + forbidden + '}',
    valid.replace('"nodes"', '"n\\u006fdes" : [], "nodes"'),
    valid.replace('"text":"Ideal body"', '"text":"SYNTHETIC_MARKER","te\\u0078t":"Ideal body"'),
    valid.replace('"fromNode"', '"fromNode":"other","fromNode"'),
    'SYNTHETIC_MARKER invalid JSON',
  ]) {
    const inputs = diagramInputs('~~~jsoncanvas\n' + source + '\n~~~');
    await assert.rejects(decorateNote('<pre><code>' + source + '</code></pre>', 'fixture', inputs),
      error => /^Canvas not published:/.test(error.message) && !error.message.includes('SYNTHETIC'));
  }
  const quoted = structuredClone(doc);
  quoted.nodes[1].text = 'Diagram { "text": "value" } with a backslash \\';
  assert.equal(admitCanvas(JSON.stringify(quoted)).nodes[1].text, quoted.nodes[1].text);
});

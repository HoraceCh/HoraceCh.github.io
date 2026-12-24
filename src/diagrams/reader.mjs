import {fromHtml} from 'hast-util-from-html';
import {markdownToMdast} from 'satteri';
import {admitCanvas,canvasFigure} from './canvas.mjs';
import {prepareMermaid} from './mermaid.mjs';

const safe=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm=s=>s.replace(/\r\n?/g,'\n').replace(/\n$/,'');
export const langFor=s=>s==='mermaid'?'mermaid':s==='jsoncanvas'?'canvas':'';
function walk(n,visit){visit(n);for(const c of n.children??[])walk(c,visit);}
const asText=n=>n.type==='text'?n.value:(n.children??[]).map(asText).join('');
export function diagramInputs(body) {
  if(!/mermaid|jsoncanvas/.test(body??''))return [];const result=[];
  walk(markdownToMdast(body),n=>{if(n.type==='code'&&langFor(n.lang))result.push({kind:langFor(n.lang),source:norm(n.value)});});return result;
}
export async function decorateNote(html,slug,inputs,language='en') {
  if(!inputs.length)return html;
  const replacements=[],zh=/^zh/i.test(language),t=(en,cn)=>zh?cn:en;
  const pres=[],titles=[];walk(fromHtml(html,{fragment:true}),n=>{if(/^h[1-6]$/.test(n.tagName??'')&&n.position)titles.push([n.position.start.offset,asText(n).trim().replace(/^\s*(?:§\s*)?\d+(?:\.\d+)*[.)、]?\s+/, '')]);if(n.tagName==='pre'&&n.children?.[0]?.tagName==='code')pres.push(n);});
  let cursor=0;
  for(let i=0;i<inputs.length;i++){
    const {source,kind}=inputs[i];let pre=null;
    // Shiki preserves Mermaid attribution. Sätteri may classify jsoncanvas as plaintext;
    // use source and order to identify only the author's actual typed fence.
    for(let j=cursor;j<pres.length;j++){
      const x=pres[j],identified=kind==='mermaid'?x.properties?.dataLanguage==='mermaid':true;
      if(identified&&norm(asText(x))===source){pre=x;cursor=j+1;break;}
    }
    if(kind==='canvas' && pres.filter(p=>norm(asText(p))===source).length!==inputs.filter(d=>d.kind==='canvas'&&d.source===source).length)
      throw Error('Ambiguous Canvas fence identity; refusing to publish.');
    if(!pre)throw Error('Note diagram cannot be matched to its original code; refused to replace other content.');
    const a=pre.position.start.offset,b=pre.position.end.offset,original=html.slice(a,b);
    const head=t(kind==='canvas'?'Spatial canvas':'Flowchart',kind==='canvas'?'空间画布':'流程图'),id='dr-'+(i+1);
    let vis='',descs=[],count='',action='',valid=true,first='',last='';
    const titleFromSection=titles.filter(([pos])=>pos<a).at(-1)?.[1]?.replace(/\s*#\s*$/,'').trim()??'';
    const expand='<svg viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M11.5 4H16v4.5M16 4l-5 5M8.5 16H4v-4.5M4 16l5-5"/></svg>';
    const actionName=t('Expand','展开');
    if(kind==='mermaid'){
      const m=await prepareMermaid(source);valid=m.ok;
      if(valid){const url='/notes/figures/'+m.key;
        first=m.first??'';last=m.last??'';vis='<picture><source data-note-dark media="(prefers-color-scheme: dark)" srcset="'+url+'-dark.png"><img data-diagram-image src="'+url+'-light.png" width="'+m.width+'" height="'+m.height+'" loading="lazy" decoding="async" alt="'+safe(head+' · '+m.nodes.slice(0,3).join(' / '))+'"></picture>';
        descs=m.relations.length?m.relations:m.nodes;count=t(m.nodes.length+' nodes · '+m.relations.length+' connections',m.nodes.length+' 个节点 · '+m.relations.length+' 条连线');
        action='<a class="dr-open" data-diagram-open="mermaid" data-dark-href="'+url+'-dark.png" href="'+url+'-light.png">'+actionName+expand+'</a>';
      }
    }else{
      // Fail closed: do not retain/publish original file paths or unknown private nodes in a source fallback.
      const d=admitCanvas(source),c=canvasFigure(d,id);vis=c.svg;first=c.first;last=c.last;descs=[...d.nodes.map(n=>(n.type==='group'?n.label:n.text)||t('Group','分组')),...c.relations];
      count=t(d.nodes.length+' nodes · '+d.edges.length+' connections',d.nodes.length+' 个节点 · '+d.edges.length+' 条连线');
      action='<button class="dr-open" type="button" hidden data-diagram-open="canvas">'+actionName+expand+'</button>';
    }
    const chosen=first&&last&&first!==last&&first.length+last.length<=52 ? safe(first)+' <span class="dr-title-arrow">→</span> '+safe(last) : safe(titleFromSection&&titleFromSection.length<=90?titleFromSection:head);
    const note=valid?'<div class="dr-stage">'+vis+'</div>':'<p class="dr-fallback"><b>'+t('Source view','源码视图')+'</b> '+t('This diagram could not be drawn. Its original notation is preserved below.','这段图谱未能绘制，下方保留作者的原始写法。')+'</p>';
    const number=String(i+1).padStart(2,'0');
    const alt=descs.length?'<details class="dr-text" data-pagefind-ignore="all"><summary>'+t('Connections','连接关系')+'</summary><ul>'+descs.map(s=>'<li>'+safe(s)+'</li>').join('')+'</ul></details>':'';
    const label=t('Source','原始代码');
    const meta=count?'<span class="dr-count">'+safe(count)+'</span>':'';
    const caption='<figcaption><div class="dr-ident"><span class="dr-kicker">FIG. '+number+'</span><span class="dr-type">'+head+'</span></div><strong>'+chosen+'</strong>'+action+'</figcaption>';
    const legend=(first||last)?'<span class="dr-key">'+(first?'<i class="dr-entry"></i>'+t('Entry','起点'):'')+(last?'<i class="dr-exit"></i>'+t('Terminal','终点'):'')+'</span>':'';
    replacements.push([a,b,'<div class="note-diagram" data-note-diagram><figure data-pagefind-ignore="all">'+caption+note+(valid?'<div class="dr-meta">'+legend+meta+'</div>':'')+'</figure><div class="dr-apparatus">'+alt+'<details class="dr-source"'+(valid?'':' open')+'><summary data-pagefind-ignore="all">'+label+'</summary>'+original+'\n</details></div>\n</div>\n']);
  }
  for(const [a,b,r] of replacements.reverse())html=html.slice(0,a)+r+html.slice(b);return html;
}

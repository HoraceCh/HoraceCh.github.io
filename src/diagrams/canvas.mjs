// Display-only JSON Canvas 1.0 subset. No module here resolves paths or fetches resources.
const ids = /^(?!(?:__proto__|constructor|prototype|toString|valueOf|hasOwnProperty)$)[A-Za-z0-9_-]{1,80}$/;
const sides = new Set(['top','right','bottom','left']);
const keys = (o, allowed) => o && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).every(k=>allowed.includes(k));
function requireValue(v) { if (!v) throw Error('Canvas not published: invalid geometry, unresolved reference or unsupported content.'); }
function plain(v, max) {
  requireValue(typeof v==='string' && v.length<=max && !/[[\]<>\u0000-\u0008\u000b\u000c\u000e-\u001f]|(?:https?|file|data|obsidian):|!\(|(?:^|\s)(?:[A-Z]:[\\/]|\.\.\/)/iu.test(v));
  return v;
}
const esc = s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function parseCanvas(src) {
  let doc;
  try {
    doc = JSON.parse(src);
  } catch {
    throw new Error('Canvas not published: invalid JSON.');
  }
  // JSON syntax is already valid. Scan whole strings so braces and colons in
  // labels have no effect. JSON.parse alone would discard shadowed members
  // while the public Source view would still contain their original bytes.
  const objects = [];
  for (const [token, key] of src.matchAll(/("(?:[^"\\]|\\.)*")\s*:?|[{}]/g)) {
    if (token === '{') objects.push(new Set());
    else if (token === '}') objects.pop();
    else if (token.endsWith(':')) {
      const name = JSON.parse(key);
      const names = objects.at(-1);
      requireValue(!names.has(name));
      names.add(name);
    }
  }
  return doc;
}

export function admitCanvas(src) {
  requireValue(typeof src==='string' && src.length<=64000);
  const doc = parseCanvas(src);
  requireValue(keys(doc,['nodes','edges']) && Array.isArray(doc.nodes) && Array.isArray(doc.edges) && doc.nodes.length>0 && doc.nodes.length<=64 && doc.edges.length<=128);
  const seen=new Set();
  const nodes=doc.nodes.map(n=>{
    requireValue((n?.type==='text'||n?.type==='group')&&keys(n,['id','type','x','y','width','height',n.type==='text'?'text':'label','color']));
    requireValue(ids.test(n.id)&&typeof n.id==='string'&&!seen.has(n.id));seen.add(n.id);
    for(const k of ['x','y','width','height'])requireValue(Number.isFinite(n[k])&&Math.abs(n[k])<=10000);
    requireValue(n.width>=16&&n.height>=16&&n.width<=5000&&n.height<=5000&&(n.color===undefined||/^(?:[1-6]|#[a-f0-9]{6})$/i.test(n.color)));
    const v=plain(n.type==='group'?n.label??'':n.text,1500);
    return {...n,[n.type==='group'?'label':'text']:v};
  });
  const nodeIds=new Set(seen);
  const edges=doc.edges.map(e=>{
    requireValue(keys(e,['id','fromNode','toNode','fromSide','toSide','fromEnd','toEnd','label','color'])&&typeof e.id==='string'&&ids.test(e.id)&&!seen.has(e.id));seen.add(e.id);
    requireValue(nodeIds.has(e.fromNode)&&nodeIds.has(e.toNode)&&e.fromNode!==e.toNode && (e.fromSide===undefined||sides.has(e.fromSide)) && (e.toSide===undefined||sides.has(e.toSide)) &&
      [undefined,'arrow','none'].includes(e.fromEnd)&&[undefined,'arrow','none'].includes(e.toEnd)&&(e.color===undefined||/^(?:[1-6]|#[a-f0-9]{6})$/i.test(e.color)));
    return {...e,fromSide:e.fromSide??'right',toSide:e.toSide??'left',label:plain(e.label??'',240)};
  });
  const left=Math.min(...nodes.map(n=>n.x)),top=Math.min(...nodes.map(n=>n.y)),right=Math.max(...nodes.map(n=>n.x+n.width)),bottom=Math.max(...nodes.map(n=>n.y+n.height));
  requireValue(right-left<=16000&&bottom-top<=16000);
  return {nodes,edges};
}
export function canvasFigure(doc,key) {
  const map=new Map(doc.nodes.map(n=>[n.id,n])); const label=n=>n.type==='group'?n.label||'Group':n.text;
  const left=Math.min(...doc.nodes.map(n=>n.x))-24,top=Math.min(...doc.nodes.map(n=>n.y))-40;
  const width=Math.max(...doc.nodes.map(n=>n.x+n.width))+24-left,height=Math.max(...doc.nodes.map(n=>n.y+n.height))+24-top;
  const coord=(n,s)=>({top:[n.x+n.width/2,n.y],bottom:[n.x+n.width/2,n.y+n.height],left:[n.x,n.y+n.height/2],right:[n.x+n.width,n.y+n.height/2]})[s];
  const directed=doc.edges.length>0&&doc.edges.every(e=>e.fromEnd!=='arrow'&&e.toEnd!=='none');
  const from=new Set(doc.edges.map(e=>e.fromNode)),to=new Set(doc.edges.map(e=>e.toNode)),textNodes=doc.nodes.filter(n=>n.type==='text');
  const starts=directed?textNodes.filter(n=>from.has(n.id)&&!to.has(n.id)):[],ends=directed?textNodes.filter(n=>to.has(n.id)&&!from.has(n.id)):[];
  const first=starts.length===1?starts[0]:null,last=ends.length===1?ends[0]:null;
  const palette={'1':'#b05550','2':'#a66b32','3':'#93833a','4':'#4b8266','5':'#527aa5','6':'#8971a7'};
  const shapes=doc.nodes.map(n=>{
   const group=n.type==='group',tone=n.color?(palette[n.color]??n.color):'',role=n.color?'':n===first?' dr-c-entry':n===last?' dr-c-terminal':'';
   // Break visual lines inside the authored box; never move/resize user nodes.
   // A clipped preview ends with an ellipsis; the semantic text view always has the full text.
   const font=group?13:16,lead=font*1.45,inner=Math.max(1,n.width-24),rows=[];
   for(const para of label(n).split(/\r?\n/)){
     let line='',w=0;for(const c of para){
       const cw=/[\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff]/u.test(c)?font:font*.61;
       if(w+cw>inner&&line){rows.push(line);line='';w=0}line+=c;w+=cw;
     }rows.push(line);
   }
   const max=group?1:Math.max(1,Math.floor((n.height-8)/lead)),visible=rows.slice(0,max);
   if(rows.length>max)visible[visible.length-1]=visible[visible.length-1].slice(0,-1)+'…';
   const y=group?18:Math.max(font,(n.height-lead*visible.length)/2+font+2);
   const lines=visible.map((l,i)=>'<tspan x="0" y="'+(y+i*lead)+'">'+esc(l)+'</tspan>').join('');
   return '<g class="dr-cnode '+(group?'dr-group':'')+role+'"'+(tone?' color="'+esc(tone)+'" data-ink="author"':'')+'><rect x="'+n.x+'" y="'+n.y+'" width="'+n.width+'" height="'+n.height+'" rx="'+(group?8:6)+'"/><svg x="'+(n.x+12)+'" y="'+n.y+'" width="'+inner+'" height="'+n.height+'"><text>'+lines+'</text></svg></g>';
  });
  // Keep a visible neutral outline beneath very light/dark authors' inks, rather
  // than substituting a new color. Use bounded SVG presentation attributes only.
  const toneFor=e=>e.color?(palette[e.color]??e.color):'';
  const inks=[...new Set(doc.edges.map(toneFor).filter(Boolean))];
  const marker=(id,tone='')=>'<marker id="'+id+'" viewBox="-1 -1 12 12" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10z" fill="'+(tone?esc(tone):'currentColor')+'"'+(tone?' class="dr-c-arrow-ink"':'')+'/></marker>';
  const markerId=tone=>'dr-a-'+key+(tone?'-ink-'+inks.indexOf(tone):'');
  const defs=[marker(markerId('')),...inks.map(t=>marker(markerId(t),t))].join('');
  const lines=doc.edges.map(e=>{
    const a=coord(map.get(e.fromNode),e.fromSide),b=coord(map.get(e.toNode),e.toSide),tone=toneFor(e),m=markerId(tone),geom='M'+a.join(' ')+' L'+b.join(' ');
    const markers=(e.fromEnd==='arrow'?' marker-start="url(#'+m+')"':'')+(e.toEnd!=='none'?' marker-end="url(#'+m+')"':'');
    return '<g class="dr-cedge"'+(tone?' color="'+esc(tone)+'" data-ink="author"':'')+'>'+(tone?'<path class="dr-c-halo" aria-hidden="true" d="'+geom+'"/>':'')+'<path class="dr-c-line" d="'+geom+'"'+markers+'/>'+(e.label?'<text x="'+((a[0]+b[0])/2)+'" y="'+((a[1]+b[1])/2-5)+'">'+esc(e.label)+'</text>':'')+'</g>';
  });
  const alt=doc.nodes.map(n=>label(n)).join(' · ');const relations=doc.edges.map(e=>{const start=e.fromEnd==='arrow',end=e.toEnd!=='none';const arrow=start?(end?' ↔ ':' ← '):(end?' → ':' — ');return label(map.get(e.fromNode))+arrow+label(map.get(e.toNode))+(e.label?' ('+e.label+')':'');});
  return {alt,relations,first:first&&!first.color?label(first):'',last:last&&!last.color?label(last):'',svg:'<svg role="img" aria-label="'+esc(alt)+'" viewBox="'+[left,top,width,height].join(' ')+'"><defs>'+defs+'</defs>'+doc.nodes.map((n,i)=>n.type==='group'?shapes[i]:'').join('')+lines.join('')+doc.nodes.map((n,i)=>n.type==='text'?shapes[i]:'').join('')+'</svg>'};
}

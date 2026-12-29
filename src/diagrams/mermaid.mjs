// Server/build only. Chromium renders strictly in an isolated, network-denied context;
// only raster bytes and plain text descriptions leave it. Never ship raw SVG.
import {createHash} from 'node:crypto';
import {readFile,mkdir,writeFile,access} from 'node:fs/promises';
import {join,dirname} from 'node:path';
import {createRequire} from 'node:module';
const req=createRequire(import.meta.url), profile='plate-3.0-mermaid11.17.2';
export function mermaidEdgeText(e) {
  const glyph={arrow_point:['←','→'],arrow_circle:['○','○'],arrow_cross:['×','×'],none:['','']};
  const a=glyph[e.startMarker]?.[0]??'',b=glyph[e.endMarker]?.[1]??'';
  const connector=a==='←'&&b==='→'?'↔':!a&&b==='→'?'→':a==='←'&&!b?'←':a+'—'+b;
  return e.from+' '+connector+' '+e.to+(e.label?' ('+e.label+')':'');
}
export const keyFor=s=>createHash('sha256').update(profile+'\n'+s.replace(/\r\n/g,'\n')).digest('hex');
const pending=new Map(),publishedDir=()=>join(process.cwd(),'src/diagrams/prebuilt');
const optional=async f=>{try{await access(f);return f}catch{return undefined}};
const goodKey=k=>/^[a-f0-9]{64}$/.test(k);
export async function diagramImage(m,theme) {
  if(!m?.ok||!goodKey(m.key)||!['light','dark'].includes(theme))throw Error('Unknown diagram image');
  return m.images?m.images[theme]:readFile(join(publishedDir(),m.key+'-'+theme+'.png'));
}
export function prepareMermaid(src) {
  const key=keyFor(src);
  if(!pending.has(key))pending.set(key,prepare(src,key));
  return pending.get(key);
}
async function prepare(src,key){
  try {const m=JSON.parse(await readFile(join(publishedDir(),key+'.json'),'utf8'));if(m.key!==key||m.profile!==profile)throw Error('Invalid stored diagram metadata');return m;}catch(e){if(e.code!=='ENOENT')throw e}
  if(src.length>18000||!/^\s*(?:graph|flowchart)\s+(?:TD|TB|BT|LR|RL)\b/.test(src)||/%%\s*\{|(?:^|[;\n])\s*(?:click|href)\s|(?:https?|data|javascript|file):|url\s*\(/im.test(src))
    return {ok:false,reason:'unsupported',key,profile};
  const {chromium}=await import('playwright-core');
  const paths=[process.env.NOTES_DIAGRAM_CHROMIUM,chromium.executablePath(),'/usr/bin/google-chrome','/usr/bin/chromium',process.env.PROGRAMFILES&&join(process.env.PROGRAMFILES,'Google/Chrome/Application/chrome.exe')].filter(Boolean);
  const executablePath=(await Promise.all(paths.map(optional))).find(Boolean);
  if(!executablePath)throw Error('A new diagram requires Chromium. Set NOTES_DIAGRAM_CHROMIUM or install the Playwright Chromium build. Cached public diagrams need no browser.');
  const browser=await chromium.launch({executablePath,timeout:20000});
  try{
    const context=await browser.newContext({offline:true,serviceWorkers:'block',viewport:{width:1500,height:1200},deviceScaleFactor:2});await context.route('**/*',r=>r.abort());
    const page=await context.newPage();page.setDefaultTimeout(10000);await page.setContent('<style>body{margin:0}#f{position:absolute;display:inline-block;padding:8px}#f svg{display:block;max-width:none!important}</style><div id="f"></div>');
    await page.addScriptTag({path:join(dirname(req.resolve('mermaid')),'mermaid.min.js')});
    const images={};let meta=null;
    for(const theme of ['light','dark']){
      let deadline;const result=await Promise.race([page.evaluate(async({src,theme})=>{const dark=theme==='dark';const m=window.mermaid,f=document.querySelector('#f');f.replaceChildren();f.style.backgroundColor='transparent';
        // A two-ink technical plate. Author-authored color/line rules are not overwritten.
        const ink=dark?'#eef0ed':'#252b2a',line=dark?'#a7b2af':'#64736e',paper=dark?'#20262a':'#f7f7f2';
        m.initialize({startOnLoad:false,securityLevel:'strict',suppressErrorRendering:true,theme:'base',maxEdges:256,maxTextSize:18000,htmlLabels:false,
          themeVariables:{fontFamily:'Noto Sans CJK SC, Arial, sans-serif',fontSize:'18px',primaryColor:dark?'#2a3235':'#fdfdf9',primaryTextColor:ink,primaryBorderColor:dark?'#808f8b':'#8b9790',lineColor:line,edgeLabelBackground:paper,clusterBkg:paper,clusterBorder:line},
          flowchart:{htmlLabels:false,useMaxWidth:false,nodeSpacing:33,rankSpacing:39,padding:12,curve:'basis'}});
        let graph;try{graph=await m.mermaidAPI.getDiagramFromText(src);const {svg}=await m.render('flow',src);f.innerHTML=svg}catch{return {ok:false,reason:'render'};}
        const s=f.querySelector('svg');if(!s)return {ok:false,reason:'render'};const r=s.viewBox.baseVal;if(!Number.isFinite(r.width*r.height)||r.width<=0||r.height<=0||r.width*r.height>20000000||Math.max(r.width,r.height)>15000)return {ok:false,reason:'size'};const scale=Math.min(1,5500/r.width,5500/r.height,Math.sqrt(6000000/(r.width*r.height)));s.setAttribute('width',String(Math.ceil(r.width*scale)));s.setAttribute('height',String(Math.ceil(r.height*scale)));
        const clean=v=>(new DOMParser()).parseFromString(String(v??'').replace(/<br\s*\/?>/gi,' '),'text/html').body.textContent?.trim()??'';
        const data=graph.db.getData(),names=new Map(data.nodes.map(n=>[n.id,clean(n.label)||n.id]));const relations=data.edges.filter(e=>e.thickness!=='invisible').map(e=>({from:names.get(e.start)??e.start,to:names.get(e.end)??e.end,startMarker:e.arrowTypeStart,endMarker:e.arrowTypeEnd,label:clean(e.label)}));
        const flow=data.edges.filter(e=>e.thickness!=='invisible');
        // Only annotate endpoints on ordinary, exclusively forward-pointing directed graphs.
        // An explicit classDef/style is authored visual intent. Keep it above our role treatment.
        const plainGraph=flow.length>0 && flow.every(e=>e.arrowTypeEnd==='arrow_point' && (!e.arrowTypeStart||e.arrowTypeStart==='none')) && !/(?:^|[;\n])\s*(?:classDef|class|style|linkStyle)\b|:::/m.test(src);
        const incoming=new Set(flow.map(e=>e.end)),outgoing=new Set(flow.map(e=>e.start));
        const roots=data.nodes.filter(n=>!incoming.has(n.id)&&outgoing.has(n.id)),ends=data.nodes.filter(n=>!outgoing.has(n.id)&&incoming.has(n.id));
        let first='',last='';if(plainGraph){
          const entry=roots.length===1?roots[0].id:null,exit=ends.length===1?ends[0].id:null;
          for(const g of s.querySelectorAll('g.node')){
            const n=data.nodes.find(n=>g.getAttribute('data-id')===n.id || g.id==='flow-'+n.domId || g.id===n.domId || g.id.match(/^(?:flow-)?flowchart-(.*)-[0-9]+$/)?.[1]===n.id);
            if(!n)continue;
            const role=n.id===entry?'entry':n.id===exit?'exit':'base',sh=g.querySelector(':scope > rect, :scope > polygon, :scope > path, :scope > circle');
            if(!sh)continue;
            if(sh.localName==='rect'&&!sh.getAttribute('rx')){sh.setAttribute('rx','5');sh.setAttribute('ry','5');}
            const fill=role==='entry'?(dark?'#dce4de':'#253a33'):role==='exit'?(dark?'#382e25':'#f6eee2'):(dark?'#2a3235':'#fdfdf9');
            const border=role==='entry'?(dark?'#dce4de':'#253a33'):role==='exit'?(dark?'#cbac83':'#997448'):(dark?'#82918b':'#89968e');
            sh.style.fill=fill;sh.style.stroke=border;sh.style.strokeWidth=role==='exit'?'1.7':'1.2';
            const label=role==='entry'?(dark?'#1f2d28':'#ffffff'):role==='exit'?(dark?'#f0d0a6':'#674520'):ink;
            for(const el of g.querySelectorAll('text,tspan')){el.style.fill=label;el.style.fontWeight=role==='base'?'500':'700';}
            if(role==='entry')first=names.get(n.id);if(role==='exit')last=names.get(n.id);
          }
        }
        return {ok:true,width:(Math.ceil(r.width)+16)*2,height:(Math.ceil(r.height)+16)*2,nodes:[...names.values()],relations,first,last};
      },{src,theme}),new Promise((_,reject)=>{deadline=setTimeout(()=>reject(Error('Diagram generation timed out; check its complexity.')),15000)})]).finally(()=>clearTimeout(deadline));if(!result.ok)return {...result,key,profile};
      meta={...result,relations:result.relations.map(mermaidEdgeText)};images[theme]=await page.locator('#f').screenshot({type:'png',omitBackground:true,timeout:12000});meta.width=images[theme].readUInt32BE(16);meta.height=images[theme].readUInt32BE(20);
    }return {...meta,key,profile,images};
  }finally{await browser.close()}
}
export async function saveFixture(src) {
  const m=await prepareMermaid(src);const {images,...meta}=m;await mkdir(publishedDir(),{recursive:true});
  if(images)for(const [mode,bytes] of Object.entries(images))await writeFile(join(publishedDir(),m.key+'-'+mode+'.png'),bytes);
  await writeFile(join(publishedDir(),m.key+'.json'),JSON.stringify(meta,null,2)+'\n');
}

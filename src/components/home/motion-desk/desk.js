// Independent, demand-driven adaptation: these studies never own document navigation.
const motionSettings = matchMedia('(prefers-reduced-motion: reduce)');
const cap = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const spring = (k, d, x = 0) => ({k,d,x,to:x,v:0});
function advance(s, dt) {
  for (let i=0;i<4;i++) { const h=dt/4; s.v += ((s.to-s.x)*s.k-s.v*s.d)*h; s.x += s.v*h; }
  const settled = Math.abs(s.to-s.x)<.002 && Math.abs(s.v)<.012;
  if(settled) {s.x=s.to; s.v=0} return !settled;
}
function node(tag, cls, text) { const el=document.createElement(tag); if(cls) el.className=cls; if(text!==undefined) el.textContent=text; return el; }
const studies={
 links:['Roll links','Hover or focus a route, then follow the link.',''],
 roll:['Word roll','Turn the last word one notch at a time.','Turn word'],
 lens:['Lens paragraph','Move over the words, or use the left and right arrow keys.','Step lens'],
 weight:['Weight wave','Move across the letters, or send a wave through the word.','Send wave'],
 read:['Read along','Trace the sentence, or select a word to begin there. No audio.','Trace words'],
 goo:['Goo morph','An optional opening study: terms resolve into a query.','Melt word'],
 scramble:['Scramble text','An optional opening study: decode the research plate label.','Decode label']
};
function setup(root) {
 const $=s=>root.querySelector(s), $$=s=>[...root.querySelectorAll(s)];
 const chooser=$('.md-index'), go=$('.md-trigger'), choices=$$('[data-pick]'); let cancel=()=>{}, trigger=()=>{}, mode='links';
 const cleanText=new Map($$('[data-mode]').map(p=>[p,p.innerHTML]));
 function select(name, replay=false) {
   cancel(); mode=name; let alive=true, id=0, last=0; const undo=[];
   const panel=$('[data-mode="'+name+'"]'), reduced=motionSettings.matches;
   $$('[data-mode]').forEach(p=>{p.hidden=p!==panel; if(p===panel)p.innerHTML=cleanText.get(p)});
   choices.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.pick===name)));
   const [tech,hint,action]=studies[name]; $('[data-tech]').textContent=tech;
   $('[data-index]').textContent='Plate 0'+(choices.findIndex(b=>b.dataset.pick===name)+1)+' / 07';
   $('[data-hint]').textContent=reduced&&name!=='links'?'Reduced motion is on. This study stays still.':hint;
   go.textContent=action;go.hidden=!action||reduced; trigger=()=>{};
   function on(el,type,handler){el.addEventListener(type,handler);undo.push(()=>el.removeEventListener(type,handler))}
   let draw=null;
   function frame(now) { id=0;if(!alive||document.hidden||!draw)return; const dt=Math.min((now-(last||now-16.7))/1000,1/30);last=now;if(draw(dt))id=requestAnimationFrame(frame); else last=0; }
   function wake() { if(!id&&alive&&!document.hidden&&!reduced)id=requestAnimationFrame(frame); }
   on(document,'visibilitychange',()=>{if(document.hidden){cancelAnimationFrame(id);last=id=0}else if(alive)wake()});
   cancel=()=>{alive=false;cancelAnimationFrame(id);undo.forEach(f=>f())};
   if(reduced)return;
   const glyphs=(el,word,tag='i')=>{const a=[...word].map(c=>node(tag,'',c));el.replaceChildren(...a);return a;};
   const tagged=(el,text)=>{el.setAttribute('aria-label',text);el.setAttribute('role','img');};
   const wordSpans=(el)=>{const text=el.textContent.trim(), children=[];tagged(el,text);el.replaceChildren();text.split(/\s+/).forEach((w,i)=>{if(i)el.append(' ');const tag=node('i','',w);tag.setAttribute('aria-hidden','true');children.push(tag);el.append(tag)});return children;};
   if(name==='links') {
     const pages=[...panel.querySelectorAll('a')].map(link=>{
       const host=link.firstElementChild, title=host.textContent;link.setAttribute('aria-label',title);host.setAttribute('aria-hidden','true');link.lastElementChild.setAttribute('aria-hidden','true');host.replaceChildren();
       const chars=[...title].map(letter=>{const cell=node('span','md-cell'), stack=node('span','md-stack');stack.append(node('b','',letter),node('b','',letter));cell.append(stack);host.append(cell);return {el:stack,s:spring(380,24),delay:0}});
       const row={chars,target:0}; const flip=()=>{row.target=link.matches(':focus-visible,:hover')?1:0;chars.forEach((c,i)=>{c.delay=i*.03});wake()};
       ['pointerenter','pointerleave','focus','blur'].forEach(t=>on(link,t,flip));return row;
     });
     draw=dt=>{let active=false;for(const row of pages)for(const v of row.chars){v.delay-=dt;if(v.delay<=0)v.s.to=row.target;else active=true;
       active=advance(v.s,dt)||active;v.el.style.transform='translateY('+(-50*v.s.x)+'%)';}return active};
   }else if(name==='roll') {
     const host=panel.querySelector('strong'), terms=['terms','groups','query'];let curr=0,t=0,layers=[],w=spring(320,30);
     const make=(initial)=>{const line=node('b');line.setAttribute('aria-hidden','true');host.append(line);
       const ch=glyphs(line,terms[curr]).map((el,i)=>({el,s:spring(420,26,initial?0:1),wait:initial?0:.06+i*.028,target:0}));layers.push({line,ch,dead:false});w.to=line.offsetWidth;if(initial){w.x=w.to;host.style.width=w.x+'px'}
       host.setAttribute('aria-label',terms[curr]);host.setAttribute('role','img');};
     host.replaceChildren();make(true);
     trigger=()=>{if(layers.some(l=>l.dead))return;for(const layer of layers){layer.dead=true;layer.ch.forEach((v,i)=>{v.wait=t+i*.022;v.target=-1})}
       curr=(curr+1)%terms.length;make(false);for(const ch of layers.at(-1).ch)ch.wait+=t;wake()};
     draw=dt=>{t+=dt;let changed=advance(w,dt);host.style.width=w.x+'px';layers=layers.filter(layer=>{let busy=false;for(const v of layer.ch){
       if(t>=v.wait)v.s.to=v.target;else busy=true;busy=advance(v.s,dt)||busy;v.el.style.transform='translateY('+(v.s.x*105)+'%)';v.el.style.opacity=String(cap(1-Math.abs(v.s.x)*.9,0,1));}
       changed=changed||busy;if(layer.dead&&!busy){layer.line.remove();return false}return true});return changed};
     document.fonts?.ready.then(()=>{if(alive&&layers.length){w.to=layers.at(-1).line.offsetWidth;wake()}});
   }else if(name==='weight'){
     const el=panel.querySelector('p'), text=el.textContent;tagged(el,text);const letters=glyphs(el,text).map(c=>{c.setAttribute('aria-hidden','true');c.style.width='.69em';return {el:c,s:spring(260,22,400)}});
     const pos=spring(150,22,-.25);let timer=-1;let active=false;
     function aim(e){const b=el.getBoundingClientRect();pos.to=(e.clientX-b.x)/(letters.at(-1).el.getBoundingClientRect().right-b.x);active=true;timer=-1;wake()}
     on(el,'pointermove',aim);on(el,'pointerleave',()=>{active=false;wake()});trigger=()=>{timer=0;active=true;pos.x=pos.to=-.15;wake()};
     draw=dt=>{if(timer>=0){timer+=dt;pos.to=-.15+1.3*cap(timer/1.1,0,1);if(timer>1.3){active=false;timer=-1}}let busy=advance(pos,dt);letters.forEach((o,i)=>{const d=((i+.5)/letters.length-pos.x)/.13;o.s.to=active?400+300*Math.exp(-d*d):400;busy=advance(o.s,dt)||busy;o.el.style.fontWeight=String(o.s.x)});
       return timer>=0||busy};
   }else if(name==='lens'){
     const el=panel.querySelector('p'), words=wordSpans(el);el.tabIndex=0;
     const X=spring(46,13.6),Y=spring(40,12.6),A=spring(36,12);let i=-1;
     const aim=(x,y)=>{X.to=x;Y.to=y;A.to=1;wake()};const reset=()=>{A.to=0;wake()};
     on(el,'pointermove',e=>{const r=el.getBoundingClientRect();aim(e.clientX-r.x,e.clientY-r.y)});on(el,'pointerleave',reset);on(el,'blur',reset);
     const seek=n=>{i=(n+words.length)%words.length;let w=words[i];aim(w.offsetLeft+w.offsetWidth/2,w.offsetTop+w.offsetHeight/2)};
     trigger=()=>seek(i+1);on(el,'keydown',e=>{if(['ArrowRight','ArrowLeft'].includes(e.key)){e.preventDefault();seek(i+(e.key==='ArrowRight'?1:-1))}});
     draw=dt=>{const busy=[X,Y,A].map(s=>advance(s,dt)).some(Boolean);const lines=new Map();
       words.forEach(w=>{const x=w.offsetLeft,y=w.offsetTop,width=w.offsetWidth,height=w.offsetHeight;const dx=(x+width/2-X.x)/(58+width*.35),dy=(y+height/2-Y.x)/24;
       const scale=1+.75*A.x*Math.exp(-dx*dx-dy*dy);const row=lines.get(y)||[];row.push({w,x,width,scale});lines.set(y,row)});
       for(const row of lines.values()){let prev=0;const grow=row.reduce((sum,w)=>sum+w.width*(w.scale-1),0);
        const shift=grow*cap(X.x/(el.clientWidth||1),0,1);for(const p of row){p.w.style.transform='translateX('+(prev-shift)+'px) scale('+p.scale+')';prev+=p.width*(p.scale-1)}}return busy};
   }else if(name==='read'){
     const el=panel.querySelector('p'), words=wordSpans(el), pill=node('span','md-underline');pill.setAttribute('aria-hidden','true');el.prepend(pill);
     const l=spring(520,40),r=spring(520,40),y=spring(600,48),a=spring(300,30);
     let idx=-1,clock=0,reading=false,oldTop=Infinity;function place(i){if(!alive)return;idx=i;const w=words[i],x=w.offsetLeft-2,end=x+w.offsetWidth+4,top=w.offsetTop+(w.offsetHeight-parseFloat(getComputedStyle(el).fontSize)*1.25)/2,fw=x>=l.to;
       if(Math.abs(top-oldTop)>2||a.x<.01){l.x=x;r.x=x;y.x=top;l.v=r.v=y.v=0}oldTop=top;
       [l.k,l.d,r.k,r.d]=fw?[210,26,520,40]:[520,40,210,26];l.to=x;r.to=end;y.to=top;a.to=1;clock=.2+w.textContent.length*.035;
       words.forEach((t,n)=>t.classList.toggle('md-readpast',n<i))};trigger=()=>{reading=true;place(0);wake()};words.forEach((w,i)=>on(w,'click',()=>{reading=true;place(i);wake()}));
     draw=dt=>{if(reading&&(clock-=dt)<=0){if(idx<words.length-1)place(idx+1);else {reading=false;a.to=0}}const busy=[l,r,y,a].map(s=>advance(s,dt)).some(Boolean);
       Object.assign(pill.style,{transform:'translate('+l.x+'px,'+y.x+'px)',width:Math.max(0,r.x-l.x)+'px',opacity:a.x});return busy||reading};
   }else if(name==='goo'){
     const el=panel.querySelector('.md-goo'), words=['Terms','Groups','Query'];let n=0,time=1.05;tagged(el,words[0]);
     const layers=[node('span','',words[0]),node('span','','')];layers.forEach(ch=>ch.setAttribute('aria-hidden','true'));el.replaceChildren(...layers);
     trigger=()=>{if(time<1.05)return;layers[0].textContent=words[n];layers[1].textContent=words[++n%words.length];n%=words.length;time=0;el.setAttribute('data-melt','');wake()};
     draw=dt=>{time=Math.min(time+dt,1.05);const q=time/1.05,t=q*q*(3-2*q);[1-t,t].forEach((f,i)=>{layers[i].style.filter=f>.999?'none':'blur('+Math.min(100,8/Math.max(.0001,f)-8)+'px)';layers[i].style.opacity=f**.4});
       if(q===1){el.removeAttribute('data-melt');el.setAttribute('aria-label',words[n]);layers[0].textContent=words[n];layers[1].textContent='';Object.assign(layers[0].style,{opacity:1,filter:'none'})}return q<1};
   }else if(name==='scramble'){
     const el=panel.querySelector('p'), title=el.textContent;tagged(el,title);const output=node('span','',title);output.setAttribute('aria-hidden','true');el.replaceChildren(output);
     const alphabet='0123456789/.-ABCDEF';let t=0,next=0,deadlines=[];
     trigger=()=>{t=0;next=0;deadlines=[...title].map((_,i)=>.18+i*.035+Math.random()*.28);wake()};
     draw=dt=>{if(!deadlines.length)return false;t+=dt;const moving=deadlines.some(a=>a>t);if(t>=next||!moving){next=t+.055;
       output.textContent=[...title].map((c,i)=>c===' '||deadlines[i]<=t?c:alphabet[Math.floor(Math.random()*alphabet.length)]).join('')}return moving};
   }
   if(replay&&['roll','goo','scramble'].includes(name))trigger();
 }
 chooser.hidden=false;choices.forEach(b=>b.addEventListener('click',()=>select(b.dataset.pick,true)));go.addEventListener('click',()=>trigger());
 const details=$('.md-lab');details.addEventListener('toggle',()=>{if(details.open)select(mode);else cancel()});motionSettings.addEventListener('change',()=>{if(details.open)select(mode)});if(details.open)select('links');
}
document.querySelectorAll('[data-home-motion]').forEach(setup);

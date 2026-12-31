const lens=document.querySelector('.lens');
if(lens){
  lens.hidden=false;
  const inspection=document.querySelector('.inspection');
  inspection.hidden=false;
  for(const part of inspection.children)part.onclick=()=>{
    const target=lens.children[Number(part.dataset.part)];
    target.click();
    target.focus({preventScroll:true});
  };
  lens.onclick=e=>{
    const button=e.target.closest('button');
    if(!button)return;
    document.querySelector('.photo').dataset.zoom=button.dataset.lens;
    inspection.hidden=button.dataset.lens!=='0';
    if(button.dataset.lens!=='0')document.querySelector('.photo img').sizes='1200px';
    for(const b of lens.children)b.setAttribute('aria-pressed',String(b===button));
  };
}
function galleryParams(query){
  const params=new URLSearchParams(query);
  for(const key of [...params.keys()])if(!['q','category','tech','layout'].includes(key))params.delete(key);
  return params;
}
const form=document.querySelector('.filters');
if(form){
  form.hidden=false;
  const params=galleryParams(location.search);
  const mode=document.querySelector('#mode'),cards=document.querySelector('.cards');
  const fields=['q','category','tech'];
  for(const key of fields)form.elements[key].value=params.get(key)||'';
  if(params.has('layout'))cards.classList.toggle('list',params.get('layout')==='list');
  function refresh(){
    const {q,category,tech}=Object.fromEntries(new FormData(form));
    for(const key of fields){
      const value=form.elements[key].value;
      if(value)params.set(key,value);else params.delete(key);
    }
    let count=0;
    for(const item of cards.children){
      const d=item.dataset;
      item.hidden=!(d.search.toLowerCase().includes(q.trim().toLowerCase())&&(!category||category===d.category)&&(!tech||JSON.parse(d.tech).includes(tech)));
      if(!item.hidden)count++;
    }
    form.querySelector('output').textContent=count+' / '+cards.children.length;
    document.querySelector('#empty').hidden=count!==0;
    const list=cards.classList.contains('list');
    mode.textContent=list?'Grid view':'List view';
    params.set('layout',list?'list':'grid');
    history.replaceState(history.state,'','?'+params+location.hash);
    for(const item of cards.children){
      let url=new URL(item.href);
      url.searchParams.set('from',params.toString());
      item.href=url;
    }
  }
  form.oninput=refresh;
  form.onsubmit=e=>e.preventDefault();
  form.onreset=e=>{
    e.preventDefault();
    if(document.activeElement.closest('#empty'))form.elements.q.focus();
    for(const key of fields)form.elements[key].value='';
    refresh();
  };
  mode.onclick=()=>{cards.classList.toggle('list');refresh()};
  refresh();
  cards.addEventListener('click',()=>{try{sessionStorage.setItem('gallery'+location.search,String(scrollY))}catch{}});
  let position;try{position=sessionStorage.getItem('gallery'+location.search)}catch{}
  if(position&&!location.hash)requestAnimationFrame(()=>scrollTo(0,Number(position)));
}
const from=new URLSearchParams(location.search).get('from');
if(from&&document.querySelector('.record .back'))document.querySelector('.record .back').href='/projects/?'+galleryParams(from);

const toc=document.querySelector('.toc');
if(toc){
  const entries=[...toc.querySelectorAll('a:not(.to-top)')].map(a=>[a, document.getElementById(decodeURIComponent(a.hash.slice(1)))]).filter(([,h])=>h);
  function locate(){
    let current=entries[0];
    for(const entry of entries)if(entry[1].getBoundingClientRect().top<=Math.min(110,innerHeight*.14))current=entry;
    if(scrollY+innerHeight>=document.documentElement.scrollHeight-1)current=entries.at(-1);
    for(const entry of entries){
      if(entry===current)entry[0].setAttribute('aria-current','location');
      else entry[0].removeAttribute('aria-current');
    }
  }
  let pending=false;
  addEventListener('scroll',()=>{if(!pending){pending=true;requestAnimationFrame(()=>{locate();pending=false})}},{passive:true});
  addEventListener('resize',locate);
  locate();
}

const box=document.querySelector('#lookup');
if(box){
  box.hidden=false;
  const input=box.querySelector('input'), message=box.querySelector('p'), list=box.querySelector('ul');
  let serial=0;
  async function search(){
    const ticket=++serial, q=input.value.trim();
    list.replaceChildren();
    message.textContent=q?'Searching…':'';
    if(!q)return;
    try{
      const index=await import(/* @vite-ignore */ '/pagefind/pagefind.js');
      const {results}=await index.search(q);
      const hits=await Promise.all(results.map(r=>r.data()));
      if(ticket!==serial)return;
      message.textContent=hits.length+' matching projects';
      for(const hit of hits){
        const li=document.createElement('li'),a=document.createElement('a');
        a.href=hit.url;
        a.textContent=hit.meta.title||hit.url;
        li.append(a);
        list.append(li);
      }
    }catch{if(ticket===serial)message.textContent='Search unavailable. Browse the project list below.'}
  }
  input.oninput=search;
  input.value=new URLSearchParams(location.search).get('q')||'';
  search();
}
document.querySelectorAll('button[data-diagram-open]').forEach(el=>el.removeAttribute('hidden'));
document.addEventListener('click',async e=>{
  const action=e.target.closest('[data-diagram-open]');
  if(!action||e.button!==0||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)return;
  e.preventDefault();
  try{const {openDiagram}=await import('../../scripts/diagramReader');await openDiagram(action)}
  catch{if(action instanceof HTMLAnchorElement)location.assign(action.href)}
});

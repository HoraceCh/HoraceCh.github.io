import { FK, HOME, SPEC } from '../../lab-preview/fk/fk.mjs';
import { scene } from './drawing.mjs';

export function connectFk(root) {
  if (root.dataset.connected) return;
  root.dataset.connected = 'true';
  const $ = selector => root.querySelector(selector);
  const all = selector => [...root.querySelectorAll(selector)];
  const knobs = all('[data-joint]');
  const svg = $('[data-fk-drawing]');
  const canvas = $('canvas');
  const button = $('[data-fk-toggle]');
  const status = $('[data-fk-status]');
  const views = $('.views');
  const poses = [HOME, [0,0,0,0,0,0], [0,-90,0,0,0,0]];
  const reference = FK(HOME);
  // Angle of R_home^T R_pose from its trace, clamped for roundoff at 0 and pi.
  function angleFromStudy(matrix) {
    const trace=[0,1,2,4,5,6,8,9,10].reduce((sum,i)=>sum+reference.matrix[i]*matrix[i],0);
    return Math.acos(Math.max(-1,Math.min(1,(trace-1)/2)))*180/Math.PI;
  }
  let draw3d, mode = false, selected = 0;
  let frame = 0;

  function update() {
    const f = FK(knobs.map(x => +x.value));
    const [name,axis,min,max]=SPEC[selected];
    $('[data-selected]').textContent='J0'+(selected+1)+' · '+name+' / '+axis;
    $('[data-step-label]').textContent=name+' · '+f.values[selected]+'°';
    for(const b of all('[data-step]')) b.disabled=+b.dataset.step<0 ? f.values[selected]<=min : f.values[selected]>=max;
    for(const b of all('[data-pose]')) b.setAttribute('aria-pressed',String(poses[b.dataset.pose].every((a,i)=>a===f.values[i])));
    $('[data-displacement]').textContent='From study · '+Math.hypot(...f.tip.map((n,i)=>n-reference.tip[i])).toFixed(1)+' mm · '+angleFromStudy(f.matrix).toFixed(1)+'°';
    f.values.forEach((v,i)=>{
      $('[data-angle="'+i+'"]').value=v+'°';
      knobs[i].setAttribute('aria-valuetext',v+' degrees');
      knobs[i].style.setProperty('--fill',(v-SPEC[i][2])/(SPEC[i][3]-SPEC[i][2])*100+'%');
      knobs[i].closest('.fk-control').classList.toggle('selected',i===selected);
    });
    f.tip.forEach((v,i)=>$('[data-tcp="'+i+'"]').value=(Math.abs(v)<.05?0:v).toFixed(1));
    if(mode) draw3d(f,selected);
    else svg.innerHTML=scene(f,selected);
  }
  function schedule() {
    if(!frame)frame=requestAnimationFrame(()=>{frame=0;update()});
  }
  function pose(index){
    knobs.forEach((k,i)=>k.value=poses[index][i]);
    update();
  }
  knobs.forEach((k,i)=>{
    k.disabled=false;
    k.onfocus=k.onpointerdown=()=>{selected=i;schedule()};
    k.oninput=()=>{selected=i;schedule()};
  });
  for(const b of all('[data-step]')) b.onclick=()=>{
    knobs[selected].stepUp(+b.dataset.step);
    update();
  };
  for(const b of all('[data-pose]')) b.onclick=()=>pose(+b.dataset.pose);
  for(const b of all('[data-camera]')) b.onclick=()=>draw3d.view(b.dataset.camera);
  $('[data-poses]').hidden=false;
  $('.step-panel').hidden=false;
  const reset=$('[data-fk-reset]');
  reset.disabled=false;
  reset.onclick=()=>{selected=0;pose(0);draw3d?.view('iso')};
  button.hidden=false;
  function flat(label='AXONOMETRIC · 2D') {
    mode=false;
    svg.style.display='';
    canvas.hidden=views.hidden=true;
    status.textContent=label;
    button.textContent='Open 3D view ↗';
    update();
  }
  function fallback(label) {
    const restoreFocus=document.activeElement===button||document.activeElement===canvas||views.contains(document.activeElement);
    flat(label);
    button.hidden=true;
    if(restoreFocus)knobs[selected].focus();
  }
  button.onclick=async()=>{
    if(mode){flat();return}
    if(button.hasAttribute('aria-busy'))return;
    button.setAttribute('aria-busy','true');
    status.textContent='LOADING 3D';
    try {
      if(!draw3d){
        const m=await import('./render.mjs');
        draw3d=m.init3D(canvas,()=>fallback('WEBGL LOST · 2D'),()=>{
          button.hidden=false;
          status.textContent='WEBGL RESTORED · 2D';
        });
      }
      canvas.hidden=views.hidden=false;
      svg.style.display='none';
      mode=true;
      status.textContent='3D · DRAG TO ORBIT';
      button.textContent='Back to drawing';
      update();
    }catch{fallback('3D UNAVAILABLE · 2D')}
    finally{button.removeAttribute('aria-busy')}
  };
  update();
}

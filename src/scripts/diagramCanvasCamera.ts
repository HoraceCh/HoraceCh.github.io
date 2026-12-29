// One representation, two sizes. All geometry and text come from the allowlisted
// build-time SVG. No canvas JSON transport, injected stylesheet or external URLs.
import {select} from 'd3-selection';
import {zoom,zoomIdentity} from 'd3-zoom';
import type {figureDialog} from './figureDialog';
export function mountCanvasCamera(source:SVGSVGElement, ui:ReturnType<typeof figureDialog>) {
 const ns='http://www.w3.org/2000/svg', view=source.viewBox.baseVal;
 const svg=source.cloneNode(true) as SVGSVGElement, layer=document.createElementNS(ns,'g');
 svg.classList.add('dr-camera');layer.setAttribute('data-viewport','');
 // Avoid duplicate IDs between the live source and its inspector.
 const replacements=new Map<string,string>();
 for(const element of svg.querySelectorAll<SVGElement>('[id]')){const old=element.id;const next=old+'-reader';replacements.set(old,next);element.id=next;}
 for(const el of svg.querySelectorAll('path'))for(const k of ['marker-start','marker-end']){
   const old=el.getAttribute(k)?.match(/^url\(#([^)]*)\)$/)?.[1];
   if(old&&replacements.has(old))el.setAttribute(k,'url(#'+replacements.get(old)+')');
 }
 for(const el of Array.from(svg.children))if(el.localName!=='defs')layer.append(el);
 svg.append(layer);ui.mount.append(svg);
 let w=0,h=0;const loc=select(svg),behavior=zoom().extent(()=>[[0,0],[w,h]])
   .scaleExtent([.001,32]).duration(0).on('zoom.reader',(event)=>layer.setAttribute('transform',event.transform.toString()));
 loc.call(behavior);
 const fit=()=>{w=Math.max(1,ui.mount.clientWidth);h=Math.max(1,ui.mount.clientHeight);svg.setAttribute('viewBox','0 0 '+w+' '+h);
   const k=Math.min(w/view.width,h/view.height)*.94;loc.call(behavior.transform,zoomIdentity.translate(w/2,h/2).scale(k).translate(-view.x-view.width/2,-view.y-view.height/2));};
 const resize=new ResizeObserver(()=>{if(w!==ui.mount.clientWidth||h!==ui.mount.clientHeight)fit()});resize.observe(ui.mount);fit();
 ui.fit.disabled=ui.one.disabled=false;ui.fit.onclick=fit;
 ui.one.onclick=()=>loc.call(behavior.scaleTo,1,[w/2,h/2]);
 const onKey=(e:KeyboardEvent)=>{if(e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return;
  const deltas:Record<string,[number,number]>={ArrowLeft:[45,0],ArrowRight:[-45,0],ArrowUp:[0,45],ArrowDown:[0,-45]};
  const d=deltas[e.key];if(!d)return;e.preventDefault();
  // Perceived pan is constant at all zoom levels.
  const k=layer.transform.baseVal.consolidate()?.matrix.a||1;
  loc.call(behavior.translateBy,d[0]/k,d[1]/k);
 };ui.el.addEventListener('keydown',onKey);
 return {dispose(){resize.disconnect();ui.el.removeEventListener('keydown',onKey);loc.on('.zoom',null);svg.remove();}};
}

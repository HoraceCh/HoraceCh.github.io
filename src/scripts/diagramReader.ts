import {figureDialog} from './figureDialog';
export async function openDiagram(action:HTMLElement) {
 const box=action.closest('[data-note-diagram]');
 if(!box||!action.isConnected||document.querySelector('dialog[open],.pswp'))return;
 const title=box.querySelector('figcaption strong')?.textContent||'Diagram';
 if(action.dataset.diagramOpen==='mermaid'){
   const img=box.querySelector('img');if(!(img instanceof HTMLImageElement))return;
   const {openProjectImage}=await import('./projectViewer');await openProjectImage(action,img,title);return;
 }
 const overview=box.querySelector('.dr-stage > svg');
 if(action.dataset.diagramOpen!=='canvas'||!(overview instanceof SVGSVGElement))return;
 const ui=figureDialog(title);let disposed=false;let viewer:{dispose():void}|undefined;
 ui.fit.disabled=ui.one.disabled=true;
 const close=(restore:boolean)=>{if(disposed)return;disposed=true;
   window.removeEventListener('pagehide',leave);viewer?.dispose();if(ui.el.open)ui.el.close();ui.el.remove();
   if(restore&&action.isConnected)action.focus({preventScroll:true});};
 const leave=()=>close(false);
 ui.el.addEventListener('cancel',e=>{e.preventDefault();close(true)});ui.close.onclick=()=>close(true);
 document.body.append(ui.el);ui.el.showModal();ui.close.focus();window.addEventListener('pagehide',leave,{once:true});
 try {
   const {mountCanvasCamera}=await import('./diagramCanvasCamera');if(disposed)return;
   viewer=mountCanvasCamera(overview,ui);
 }catch{close(true); /* The static overview, text and original source are intact. */}
}

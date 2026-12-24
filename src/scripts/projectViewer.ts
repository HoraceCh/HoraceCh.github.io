import {figureDialog} from './figureDialog';
// Import on intent, never on other pages. The unmodified full-size link is the fallback.
export async function openProjectImage(button: HTMLElement, image: HTMLImageElement, inspection?: string) {
  const [{ default: PhotoSwipe }] = await Promise.all([import('photoswipe'), import('photoswipe/style.css')]);
  if (!button.isConnected || document.querySelector('dialog[open], .pswp')) return;

  // Keep gestures and zoom with PhotoSwipe; let the native top layer make the
  // background inert to keyboards, touch and assistive technology.
  const controls=inspection ? figureDialog(inspection) : null;
  const dialog = controls?.el ?? document.createElement('dialog');
  if(!controls) dialog.className = 'project-image-viewer';
  dialog.setAttribute('aria-label', image.alt);
  document.body.append(dialog);
  const viewer = new PhotoSwipe({
    appendToEl: controls?.mount ?? dialog,
    dataSource: [{ src: controls ? (image.currentSrc || image.src) : image.src, width: Number(image.getAttribute('width')), height: Number(image.getAttribute('height')), alt: image.alt }],
    showHideAnimationType: 'none', showAnimationDuration: 0, hideAnimationDuration: 0,
    zoomAnimationDuration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 160,
    returnFocus: false, trapFocus: true, loop: false, imageClickAction: 'zoom',
    secondaryZoomLevel: zoom => Math.max(1, zoom.fit * 2),
    ...(controls ? {trapFocus:false,escKey:false,arrowKeys:false,closeOnVerticalDrag:false,pinchToClose:false,
      zoom:false,counter:false,arrowPrev:false,arrowNext:false,close:false,maxZoomLevel:2,
      clickToCloseNonZoomable:false,secondaryZoomLevel:1} : {})

  });
  if(controls){
    controls.close.onclick=()=>viewer.close();
    controls.fit.onclick=()=>{if(viewer.currSlide)viewer.zoomTo(viewer.currSlide.zoomLevels.fit)};
    controls.one.onclick=()=>viewer.zoomTo(1);
    dialog.addEventListener('keydown',event=>{const slide=viewer.currSlide;if(!slide||event.altKey||event.metaKey||event.ctrlKey)return;
      const by:Record<string,[number,number]>={ArrowLeft:[45,0],ArrowRight:[-45,0],ArrowUp:[0,45],ArrowDown:[0,-45]};
      const d=by[event.key];if(d){event.preventDefault();slide.panTo(slide.pan.x+d[0],slide.pan.y+d[1])}});
  }
  const dismiss = () => {
    document.documentElement.classList.remove('project-viewing');
    if (dialog.open) dialog.close();
    dialog.remove();
  };
  const onLeave = () => {
    // The vendor close queues a callback. Remove the top layer and lock
    // synchronously before the browser can freeze this document in BFCache.
    dismiss();
    viewer.destroy();
  };
  const restore = () => {
    window.removeEventListener('pagehide', onLeave);
    const restoreFocus = dialog.isConnected;
    dismiss();
    if (restoreFocus && button.isConnected) button.focus({ preventScroll: true });
  };
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    viewer.close();
  });
  viewer.on('afterInit', () => {
    viewer.element?.removeAttribute('role');
  });
  viewer.on('destroy', restore);
  try {
    dialog.showModal();
    document.documentElement.classList.add('project-viewing');
    if (!viewer.init()) throw new Error('Unable to open the image viewer');
    controls?.close.focus({preventScroll:true});
    window.addEventListener('pagehide', onLeave, { once: true });
  } catch (error) {
    viewer.destroy();
    restore();
    throw error;
  }
}

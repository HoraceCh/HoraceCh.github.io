// One inspector for both diagram readers. Decorative icons never replace action names.
export function figureDialog(title:string) {
 const zh=document.documentElement.lang.toLowerCase().startsWith('zh'),el=document.createElement('dialog');
 el.className='dr-dialog';el.setAttribute('aria-label',title);
 const bar=document.createElement('div');bar.className='dr-controls';
 const identity=document.createElement('div');identity.className='dr-inspect-id';
 const kind=document.createElement('small');kind.textContent=zh?'图表阅读器':'FIGURE READER';
 const label=document.createElement('b');label.textContent=title;identity.append(kind,label);bar.append(identity);
 const control=(name:string,path?:string)=>{
   const b=document.createElement('button');b.type='button';b.setAttribute('aria-label',name);b.title=name;
   if(path){const ns='http://www.w3.org/2000/svg',icon=document.createElementNS(ns,'svg'),p=document.createElementNS(ns,'path');
      icon.setAttribute('viewBox','0 0 20 20');icon.setAttribute('aria-hidden','true');p.setAttribute('d',path);icon.append(p);b.append(icon);}
   else{b.textContent=name;}bar.append(b);return b;
 };
 const fit=control(zh?'适合屏幕':'Fit diagram','M3 7V3h4m6 0h4v4m0 6v4h-4M7 17H3v-4M7.5 8h5v4h-5z'),
       one=control('1:1'),close=control(zh?'关闭':'Close','M5 5l10 10M15 5L5 15');
 const mount=document.createElement('div');mount.className='dr-container';el.append(bar,mount);
 return {el,mount,fit,one,close};
}

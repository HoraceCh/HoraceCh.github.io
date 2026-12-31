const proj=([x,y,z])=>[x*.86-y*.56, x*.21+y*.36-z*.92];
export function scene(f,selected=-1){
 const ps=[[0,0,-28],...f.joints.slice(1),f.tip], points=ps.map(proj),xx=points.map(v=>v[0]),yy=points.map(v=>v[1]),mi=Math.min(...xx),ma=Math.max(...xx),my=Math.min(...yy),mx=Math.max(...yy),scale=Math.min(1.06,500/Math.max(1,ma-mi),236/Math.max(1,mx-my)),cx=330-scale*(mi+ma)/2,cy=160-scale*(my+mx)/2;
 function pt(v){let [x,y]=proj(v);return [cx+x*scale,cy+y*scale]}
 let line=(a,b,color,width,extra='')=>`<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="${color}" stroke-width="${width}" stroke-linecap="round" ${extra}/>`;
 let circ=(a,r,color,stroke='none',sw=0)=>`<circle cx="${a[0]}" cy="${a[1]}" r="${r}" fill="${color}" stroke="${stroke}" stroke-width="${sw}"/>`;
 let v=f.joints.concat([f.tip]).map(pt),svg='';
 for(let i=-700;i<=700;i+=50){svg+=line(pt([i,-700,-30]),pt([i,700,-30]),'#2c4356',.7)+line(pt([-700,i,-30]),pt([700,i,-30]),'#2c4356',.7)}
 svg+=line(pt([0,0,-25]),pt([0,0,20]),'#688380',30)+line(v[0],v[1],'#8ca39d',17);
 for(let i=1;i<6;i++){let w=[0,26,22,17,12,7][i];svg+=line(v[i],v[i+1],'#192e2b',w+4)+line(v[i],v[i+1],i<3?'#ffa95c':'#a4bcb2',w)+line(v[i],v[i+1],i<3?'#f9d79b':'#d0dfd8',2)}
 for(let i=1;i<6;i++){let r=[0,12,11,9,7,5][i];svg+=circ(v[i],r,'#283b39','#ddc6a1',2)+circ(v[i],r*.37,'#bac9bc')}
 const [x,y]=v[6];svg+=circ([x,y],4,'#a5edc6')+line([x+7,y-2],[x+28,y-20],'#a5edc6',1)+`<text x="${x+31}" y="${y-19}" font-family="monospace" font-size="11" fill="#c3e4d6">TCP</text>`;
 for(let i=0;i<3;i++){let t=f.matrix;svg+=line(v[6],pt(f.tip.map((p,j)=>p+t[4*j+i]*22)),['#fa937d','#addda9','#aabce9'][i],1.8)}
 if(selected>=0){
   const p=v[selected],r=selected===0?21:[0,19,17,15,13,12][selected];
   svg+=circ(p,r,'none','#66deff',2)+circ(p,r+4,'none','#66deff66',1);
   const tx=p[0]>520?p[0]-44:p[0]+40,ty=p[1]<64?p[1]+32:p[1]-32;
   svg+=line(p,[tx,ty],'#79e5ff',1.2)+circ(p,3,'#79e5ff');
   svg+='<rect x="'+(tx-19)+'" y="'+(ty-11)+'" width="38" height="22" rx="5" fill="#86e6ff"/><text x="'+tx+'" y="'+(ty+5)+'" text-anchor="middle" font-family="monospace" font-weight="bold" font-size="14" fill="#0d2533">J0'+(selected+1)+'</text>';
 }
 return svg;
}

import * as T from 'three';
import {SPEC} from '../../lab-preview/fk/fk.mjs';

export function init3D(canvas,onLoss,onRestore){
  const gl=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'low-power'});
  gl.setPixelRatio(Math.min(devicePixelRatio||1,2));
  gl.setClearColor(0x142536,1);
  const scene=new T.Scene(),cam=new T.OrthographicCamera(-360,360,220,-220,1,4500);
  cam.up.set(0,0,1);
  scene.add(new T.HemisphereLight(0xf3f7ff,0x8294ae,1.85));
  const key=new T.DirectionalLight(0xfff2d8,2.45);
  key.position.set(300,-350,560);
  const rim=new T.DirectionalLight(0xb2deff,2.4);
  rim.position.set(-240,400,170);
  scene.add(key,rim);
  const grid=new T.GridHelper(2700,54,0x54738d,0x294156);
  grid.material.transparent=true;grid.material.opacity=.45;grid.rotation.x=Math.PI/2;
  grid.position.z=-29;
  scene.add(grid);

  const paint=(color,metalness=.24)=>new T.MeshStandardMaterial({color,metalness,roughness:.36});
  const ivory=paint(0xe4edf2),amber=paint(0xe58732),steel=paint(0x9eafc0,.53),iron=paint(0x283744);
  const cyan=new T.MeshBasicMaterial({color:0x79e5ff});
  const axes=[0xf78272,0xa1e3af,0x99baff].map(color=>new T.MeshBasicMaterial({color}));
  const X=new T.Vector3(1,0,0),Y=new T.Vector3(0,1,0),Z=new T.Vector3(0,0,1);
  const origin=new T.Vector3();
  const vector=a=>new T.Vector3(...a);
  function barrel(parent,center,axis,length,radius,material,end=radius){
    const mesh=new T.Mesh(new T.CylinderGeometry(end,radius,length,32),material);
    mesh.quaternion.setFromUnitVectors(Y,axis);
    mesh.position.copy(center);
    parent.add(mesh);
    return mesh;
  }
  // Geometry stays in joint-local coordinates. Only six matrices change per pose.
  const caps=[];
  const joints=SPEC.map(([,axis,,,offset],i)=>{
    const group=new T.Group();
    scene.add(group);
    group.matrixAutoUpdate=false;
    const shaft={X,Y,Z}[axis],length=vector(offset).length();
    const r=[33,24,20,14,11,8][i];
    const direction=i?X:Z;
    if(!i){
      barrel(group,vector([0,0,-23]),Z,10,49,iron);
      barrel(group,vector([0,0,-13]),Z,10,43,steel,37);
      barrel(group,vector([0,0,58]),Z,98,27,ivory,18);
    }else{
      barrel(group,vector([length/2,0,0]),X,length,r*.78,i<3?amber:steel,r*.6);
      if(i<3)for(const side of [-1,1]){
        const plate=new T.Mesh(new T.BoxGeometry(length*.8,5,r*.96),ivory);
        plate.position.set(length*.5,side*r*.68,0);
        group.add(plate);
        barrel(group,vector([length*.5,side*r*.8,0]),X,length*.52,1.7,iron);
      }
    }
    barrel(group,origin,shaft,r*1.96,r,iron);
    const highlights=[barrel(group,origin,shaft,r*.22,r*1.025,amber)];
    caps.push(highlights);
    for(const side of [-1,1]){
      const along=n=>shaft.clone().multiplyScalar(n*side*r);
      barrel(group,along(1.04),shaft,r*.14,r*.83,steel);
      barrel(group,along(1.13),shaft,r*.06,r*.56,iron);
      highlights.push(barrel(group,along(1.18),shaft,r*.07,r*.33,amber));
      const u=shaft===X?Y:X,v=new T.Vector3().crossVectors(shaft,u);
      for(let k=0;k<6;k++){
        const a=k*Math.PI/3;
        const pos=along(1.13).addScaledVector(u,r*.69*Math.cos(a)).addScaledVector(v,r*.69*Math.sin(a));
        barrel(group,pos,shaft,r*.08,r*.065,iron);
      }
    }
    if(i===5){
      const tip=direction.clone().multiplyScalar(length);
      barrel(group,vector([length-6,0,0]),X,7,9,iron);
      [X,Y,Z].forEach((axis,k)=>barrel(group,tip.clone().addScaledVector(axis,13),axis,26,1.6,axes[k],.7));
    }
    return group;
  });
  let model,az=-1.14,el=.36,width=0,height=0,drag=null,frame=0,lost=false;
  function draw(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h||!model||lost)return;
    if(width!==w||height!==h){width=w;height=h;gl.setSize(w,h,false)}
    const points=model.joints.concat([model.tip,[0,0,-29]]).map(vector);
    const center=new T.Box3().setFromPoints(points).getCenter(new T.Vector3());
    cam.position.copy(center).addScaledVector(vector([Math.cos(az)*Math.cos(el),Math.sin(az)*Math.cos(el),Math.sin(el)]),1200);
    cam.lookAt(center);
    cam.updateMatrixWorld();
    const aspect=w/h;
    const extent=Math.max(126,...points.map(p=>{
      const loc=p.applyMatrix4(cam.matrixWorldInverse);
      return Math.max(Math.abs(loc.y)+54,(Math.abs(loc.x)+54)/aspect);
    }));
    cam.top=extent*1.06;cam.bottom=-cam.top;cam.right=cam.top*aspect;cam.left=-cam.right;
    cam.updateProjectionMatrix();
    gl.render(scene,cam);
  }
  function schedule(){if(!frame)frame=requestAnimationFrame(()=>{frame=0;draw()})}
  canvas.addEventListener('pointerdown',e=>{
    drag=[e.pointerId,e.clientX,e.clientY];
    canvas.setPointerCapture(e.pointerId);
  });
  function orbit(x,y){
    az+=x;el=Math.max(-.35,Math.min(Math.PI/2-.0001,el+y));schedule();
  }
  canvas.addEventListener('pointermove',e=>{
    if(!drag||drag[0]!==e.pointerId)return;
    orbit((drag[1]-e.clientX)*.008,(e.clientY-drag[2])*.007);
    drag=[e.pointerId,e.clientX,e.clientY];
  });
  canvas.addEventListener('lostpointercapture',()=>drag=null);
  canvas.addEventListener('keydown',e=>{
    const delta={ArrowLeft:[.12,0],ArrowRight:[-.12,0],ArrowUp:[0,.09],ArrowDown:[0,-.09]}[e.key];
    if(delta){e.preventDefault();orbit(...delta)}
  });
  const observer=new ResizeObserver(schedule);
  observer.observe(canvas);
  canvas.addEventListener('webglcontextlost',e=>{
    e.preventDefault();lost=true;observer.disconnect();onLoss();
  });
  canvas.addEventListener('webglcontextrestored',()=>{
    lost=false;
    observer.observe(canvas);
    onRestore();
  });
  function update(f,selected){
    model=f;
    joints.forEach((g,i)=>{
      g.matrix.set(...f.links[i]);
      g.matrixWorldNeedsUpdate=true;
      for(const mesh of caps[i])mesh.material=i===selected?cyan:amber;
    });
    draw();
  }
  update.view=name=>{
    [az,el]={iso:[-1.14,.36],front:[-Math.PI/2,0],top:[-Math.PI/2,Math.PI/2-.0001]}[name];
    schedule();
  };
  return update;
}

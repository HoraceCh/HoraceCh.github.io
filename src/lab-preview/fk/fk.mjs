export const SPEC=[
 ['Base','Z',-170,170,[0,0,120]],['Shoulder','Y',-110,110,[180,0,0]],['Elbow','Y',-135,135,[160,0,0]],
 ['Forearm','X',-175,175,[45,0,0]],['Wrist','Y',-105,105,[40,0,0]],['Tool roll','X',-180,180,[45,0,0]]
];
export const HOME=[10,-76,69,15,40,30];
export function mm(A,B){return A.map((_,i)=>A[4*(i>>2)]*B[i%4]+A[4*(i>>2)+1]*B[4+i%4]+A[4*(i>>2)+2]*B[8+i%4]+A[4*(i>>2)+3]*B[12+i%4])}
const I=()=>[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
export function FK(q){
 if(!Array.isArray(q)||q.length!==6||q.some(v=>!Number.isFinite(v)))throw Error('Expected six finite angles in degrees');
 let t=I(),joints=[], links=[];let values=[];
 for(let i=0;i<6;i++){let [,axis,lo,hi,delta]=SPEC[i],ang=Math.max(lo,Math.min(hi,q[i]));values.push(ang);
 let c=Math.cos(ang*Math.PI/180),s=Math.sin(ang*Math.PI/180),r=I(),b=I();
 let [u,v]={X:[1,2],Y:[2,0],Z:[0,1]}[axis];r[u*4+u]=c;r[v*4+v]=c;r[u*4+v]=-s;r[v*4+u]=s;
 joints.push([t[3],t[7],t[11]]);t=mm(t,r);links.push(t);delta.forEach((x,k)=>b[3+4*k]=x);t=mm(t,b)}
 const tip=[t[3],t[7],t[11]];return {joints,links,tip,matrix:t,values};
}

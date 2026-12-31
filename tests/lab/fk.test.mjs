import {test} from 'node:test';import assert from 'node:assert/strict';import {FK,SPEC} from '../../src/lab-preview/fk/fk.mjs';
function near(a,b,eps=1e-8){assert.equal(a.length,b.length);a.forEach((x,i)=>assert.ok(Math.abs(x-b[i])<eps,`${i}: ${x} != ${b[i]}`))}
for(const [name,q,x] of [
 ['straight',[0,0,0,0,0,0],[470,0,120]],['quarter yaw',[90,0,0,0,0,0],[0,470,120]],['upright',[0,-90,0,0,0,0],[0,0,590]],['bent elbow',[0,-90,90,0,0,0],[290,0,300]],['side wrist',[0,0,0,90,90,0],[385,85,120]],['roll orientation',[0,0,0,0,0,90],[470,0,120]]])test(name,()=>{let f=FK(q);near(f.tip,x);if(name==='roll orientation')near(f.matrix.slice(4,7),[0,0,-1])});
test('six independent angle limits + bad data rejection',()=>{near(FK(Array(6).fill(9999)).values,SPEC.map(s=>s[3]));near(FK(Array(6).fill(-9999)).values,SPEC.map(s=>s[2]));assert.throws(()=>FK([NaN,1,2,3,4,5]));assert.throws(()=>FK([1]))});
test('73 independent point-chain comparisons + orthogonal frame determinant',()=>{for(let i=0;i<73;i++){let q=SPEC.map((j,k)=>j[2]+(j[3]-j[2])*((i*17+k*23)%73)/72),f=FK(q),p=[0,0,0];
 for(let j=5;j>=0;j--){p=p.map((v,k)=>v+SPEC[j][4][k]);let [x,y,z]=p,a=q[j]*Math.PI/180,c=Math.cos(a),s=Math.sin(a);p={X:[x,c*y-s*z,s*y+c*z],Y:[c*x+s*z,y,-s*x+c*z],Z:[c*x-s*y,s*x+c*y,z]}[SPEC[j][1]]}
 near(f.tip,p);let m=f.matrix;near([m[0]*(m[5]*m[10]-m[6]*m[9])-m[1]*(m[4]*m[10]-m[6]*m[8])+m[2]*(m[4]*m[9]-m[5]*m[8])],[1])}});

// Pure visual second-order recoil. Real contact events supply side and force;
// this spring never enters the fixed-step driving solver. Closed-form damped
// response prevents phone rendering cadence from changing the motion.
import {clamp} from './course.js';
export function createRecoil(){return{roll:0,rollV:0,yaw:0,yawV:0}}
export function resetRecoil(r){r.roll=r.rollV=r.yaw=r.yawV=0}
export function impactRecoil(r,side,force){
 const dir=Math.sign(Number(side)||1),m=clamp(Number(force)||0,0,44);
 r.rollV=clamp(r.rollV+dir*(.72+.044*m),-3.2,3.2);
 r.yawV=clamp(r.yawV-dir*(.40+.026*m),-1.7,1.7);
}
function advance(r,key,dt,g,w){
 const vKey=key+'V',x=r[key],v=r[vKey],b=(v+g*x)/w,e=Math.exp(-g*dt),c=Math.cos(w*dt),s=Math.sin(w*dt);
 const y=e*(x*c+b*s),dy=e*(-g*(x*c+b*s)-x*w*s+b*w*c);
 r[key]=Math.abs(y)<1e-5&&Math.abs(dy)<1e-4?0:y;r[vKey]=r[key]===0?0:dy;
}
export function advanceRecoil(r,dt){
 if(!Number.isFinite(dt)||dt<=0)return r;
 dt=clamp(dt,0,.2);advance(r,'roll',dt,7.5,13.4);advance(r,'yaw',dt,9,15.0);
 return r;
}

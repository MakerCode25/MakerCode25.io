// Replay is a separate playback clock; never steps, edits, or re-creates a race.
// Only complete, newly recorded telemetry runs are offered as authentic video
// reconstructions. Legacy ghost trajectories still function as race references.
import {ghostAt} from './ghost.js';
import {validGrandPrix} from './race-film.js';
import {compatibleGhost,exactGhostCrossings} from './ghost-splits.js';
import {clamp,offsetAt,sample} from './course.js';
import {chaseGoals} from './camera-rig.js';
import {MAX_SPEED} from './sim.js';
export const REPLAY_CAMERAS=Object.freeze(['CHASE','CLOSE','WING']);
export const REPLAY_RATES=Object.freeze([.5,1,2]);
export function replayable(course,g){
 return compatibleGhost(course,g)&&g.telemetry===1&&Number.isInteger(g.craft)&&g.craft>=0&&g.craft<6&&
  g.frames.length<=3000&&g.frames.every((f,i)=>Array.isArray(f)&&f.length===12&&f.every(Number.isFinite)&&f[8]>=0&&f[8]<=100&&f[9]>=0&&f[9]<=100&&(i===0||(f[0]>g.frames[i-1][0]&&f[1]>=g.frames[i-1][1]&&f[0]-g.frames[i-1][0]<=.12)))&&
  Math.abs(g.frames[0][0])<=.001&&Math.abs(g.frames.at(-1)[0]-g.time)<=.001&&!!exactGhostCrossings(course,g)&&(g.type!=='grand-prix'||validGrandPrix(g));
}
export function createReplay(course,g){
 if(!replayable(course,g))return null;
 // Derive the visual airbrake actuator and abrasion hysteresis over the
 // recorded sample stream once, so arbitrary seeks give the same pose.
 let amount=0,worn=false;
 const cameraState={CHASE:null,CLOSE:null};
 const poses=g.frames.map((f,i)=>{
  if(i){const prev=g.frames[i-1],dt=f[0]-prev[0],target=prev[7]?1:0;amount+=(target-amount)*(1-Math.exp(-dt*(target?11:8)));if(Math.abs(target-amount)<.003)amount=target}
  worn=worn?f[8]<72:f[8]<62;
  const camera={};
  for(const mode of ['CHASE','CLOSE']){
   const goal=chaseGoals(clamp(f[3]/MAX_SPEED,0,1),!!f[6],0,mode),target={dist:goal.dist,lane:f[2]*.78,height:goal.height,fov:goal.fov};
   const old=cameraState[mode],dt=i?f[0]-g.frames[i-1][0]:0;
   const q=old?{dist:old.dist+(target.dist-old.dist)*(1-Math.exp(-5.6*dt)),lane:old.lane+(target.lane-old.lane)*(1-Math.exp(-10*dt)),height:old.height+(target.height-old.height)*(1-Math.exp(-6*dt)),fov:old.fov+(target.fov-old.fov)*(1-Math.exp(-3.7*dt))}:target;
   cameraState[mode]=q;camera[mode]=q;
  }
  return {amount,worn,camera};
 });
 return {data:g,courseId:course.id,t:0,playing:true,rate:1,camera:'CHASE',dirty:true,poses};
}
export function seekReplay(r,t){
 if(!r||!Number.isFinite(t))return false;
 r.t=clamp(t,0,r.data.time);r.playing=false;r.dirty=true;return true;
}
export function toggleReplay(r){
 if(!r)return false;
 if(!r.playing&&r.t>=r.data.time)r.t=0;
 r.playing=!r.playing;r.dirty=true;return r.playing;
}
export function advanceReplay(r,dt){
 if(!r||!r.playing)return false;
 r.t=Math.min(r.data.time,r.t+clamp(Number.isFinite(dt)?dt:0,0,.12)*r.rate);
 if(r.t>=r.data.time)r.playing=false;
 r.dirty=true;return true;
}
export function replayAt(r){
 if(!r)return null;
 const p=ghostAt(r.data,r.t);if(!p)return null;
 const fs=r.data.frames;let lo=0,hi=fs.length-1;
 while(hi-lo>1){const mid=(lo+hi)>>1;if(fs[mid][0]<=r.t)lo=mid;else hi=mid}
 if(r.t>=r.data.time||r.t>=fs.at(-1)[0])lo=fs.length-1;
 const a=fs[lo],dt=clamp(r.t-a[0],0,.12),target=a[7]?1:0,from=r.poses[lo];
 p.replayBrake=from.amount+(target-from.amount)*(1-Math.exp(-dt*(target?11:8)));
 p.replayWorn=from.worn;
 const next=r.poses[Math.min(lo+1,fs.length-1)],span=fs[Math.min(lo+1,fs.length-1)][0]-a[0],u=span>0?clamp(dt/span,0,1):0;
 p.replayCam={};
 for(const mode of ['CHASE','CLOSE']){
  const a=from.camera[mode],b=next.camera[mode],mix=k=>a[k]+(b[k]-a[k])*u;
  p.replayCam[mode]={dist:mix('dist'),lane:mix('lane'),height:mix('height'),fov:mix('fov')};
 }
 return p;
}
export function replayTimeline(data){
 const bands={brake:[],surge:[]},total=data.time;
 for(const [key,index] of [['brake',7],['surge',6]]){
  let start=-1;
  for(let i=0;i<data.frames.length;i++){
   const f=data.frames[i],on=!!f[index];if(on&&start<0)start=f[0];
   if(start>=0&&(!on||i===data.frames.length-1)){if(f[0]>start)bands[key].push([clamp(start/total,0,1),clamp(f[0]/total,0,1)]);start=-1}
  }
 }
 const ticks=(data.splits?.times||[]).map((t,i)=>({x:t/total,lap:i===(data.splits.times.length-1)/2}));
 return {bands,ticks};
}
export function replayCamera(p,mode,halfWidth,maxSpeed,out={}){
 const lane=p.lane,speed=clamp(p.speed/maxSpeed,0,1),geo=sample(p.pos,out.geo||={});
 if(mode==='WING'){
  // Side-follow shot stays inside the usable deck while tracking the real ship.
  const c=offsetAt(p.pos-8.8,clamp(lane-5.0,-halfWidth+1.65,halfWidth-1.65),3.7,out.position||={});
  const target=offsetAt(p.pos+3.6,lane,1.25,out.target||={});
  out.fov=59+speed*3;const up=out.up||={};up.x=0;up.y=1;up.z=0;out.roll=0;
 }else{
  const q=chaseGoals(speed,p.boost,0,mode,out.goals||={});
  const smooth=p.replayCam?.[mode];
  offsetAt(p.pos-(smooth?.dist??q.dist),smooth?.lane??lane*.78,smooth?.height??q.height,out.position||={});
  offsetAt(p.pos+q.look,lane*.35,1.50,out.target||={});
  out.fov=smooth?.fov??q.fov;const up=out.up||={};up.x=geo.ux*.44;up.y=geo.uy*.44+.56;up.z=geo.uz*.44;out.roll=-p.steer*.016-p.laneV*.0008;
 }
 return out;
}

// Ephemeral six-pilot race recorder. Aligned to the actual 10Hz player
// flight recorder; never enters the PB/ghost storage path or alters physics.
// Compact bounded storage: 5 rivals × 14 floats × 3000 frames + rank = 843kB.
import {createRecorder,recordFrame,finishRecorder,ghostData} from './ghost.js';
import {snapshotCrossings} from './ghost-splits.js';
import {MAX_SPEED,STEP_DT} from './sim.js';
import {clamp,MAX_LAPS} from './course.js';
const CAP=3000,N=5,STRIDE=14,ROW=N*STRIDE;
const FIELDS=['pos','lane','speed','yaw','steer','boost','brake','health','energy','laneV','drift','finishTime'];
function packSled(dst,o,p){
 // Typed conversion retains non-finite solver samples for validation rather
 // than inventing replacement telemetry. No object keys/coercion loop.
 dst[o]=p.pos;dst[o+1]=p.lane;dst[o+2]=p.speed;dst[o+3]=p.yaw;dst[o+4]=p.steer;
 dst[o+5]=p.boost?1:0;dst[o+6]=p.brake?1:0;dst[o+7]=p.health;dst[o+8]=p.energy;dst[o+9]=p.laneV;dst[o+10]=p.drift;dst[o+11]=p.finishTime;
}
export function createGrandPrixRecorder(craft){
 if(!Number.isInteger(craft)||craft<0||craft>5)return null;
 return {player:createRecorder(craft),crafts:[0,1,2,3,4,5].filter(i=>i!==craft),values:new Float32Array(CAP*ROW),ranks:new Uint8Array(CAP),prior:new Float64Array(ROW),priorTime:-1,dt:STEP_DT};
}
function write(rec,i,race,final=false){
 const now=rec.player.frames[i][0],prev=i?rec.player.frames[i-1][0]:now,dt=now-prev;
 for(let j=0;j<N;j++){
  const r=race.rivals[j],o=i*ROW+j*STRIDE,p=o-ROW;
  packSled(rec.values,o,r);
  if(final&&rec.priorTime>=0){
   const prior=j*STRIDE,ratio=clamp((race.time-rec.priorTime)/rec.dt,0,1);
   for(const k of [0,1,2,3,4,7,8,9,10])rec.values[o+k]=rec.prior[prior+k]+(rec.values[o+k]-rec.prior[prior+k])*ratio;
   // A rival's own finish can have happened earlier/later than the player's
   // interpolated finish clock, even when both cross in the same fixed tick.
   if(!rec.prior[prior+11]&&r.finishTime>rec.priorTime){
    const f=clamp((race.time-rec.priorTime)/(r.finishTime-rec.priorTime),0,1);
    rec.values[o]=rec.prior[prior]+(r.pos-rec.prior[prior])*f;
    if(r.finishTime>race.time)rec.values[o+11]=0;
   }
  }
  const lastBrake=i?rec.values[p+6]:rec.values[o+6],lastAmount=i?rec.values[p+12]:0;
  let amount=lastAmount+(lastBrake-lastAmount)*(1-Math.exp(-dt*(lastBrake?11:8)));
  if(Math.abs(lastBrake-amount)<.003)amount=lastBrake;
  rec.values[o+12]=amount;
  rec.values[o+13]=(i&&rec.values[p+13]?rec.values[o+7]<72:rec.values[o+7]<62)?1:0;
 }
 rec.ranks[i]=race.rank;
}
// Only take a pre-step snapshot in the last possible crossing interval; no
// extra allocation or per-tick scan throughout the rest of the race.
export function beforeGrandPrixStep(rec,race,dt=STEP_DT){
 if(!rec||race.phase!=='race'||race.player.pos+MAX_SPEED*dt+.05<race.courseLength*MAX_LAPS){if(rec)rec.priorTime=-1;return}
 rec.priorTime=race.time;rec.dt=dt;
 for(let j=0;j<N;j++)packSled(rec.prior,j*STRIDE,race.rivals[j]);
}
export function recordGrandPrix(rec,race){
 if(!rec||race.phase!=='race')return;
 const n=rec.player.frames.length;recordFrame(rec.player,race.time,race.player);
 if(rec.player.frames.length>n)write(rec,n,race);
}
export function finishGrandPrix(rec,race,course){
 if(!rec||!race.finished||race.mode!=='race'||!finishRecorder(rec.player,race.result?.time,race.player))return null;
 rec.player.splits=snapshotCrossings(race.timing);
 const g=ghostData(rec.player,race.result.time,course.id);
 if(!g)return null;
 const i=g.frames.length-1;write(rec,i,race,true);
 return {...g,type:'grand-prix',difficulty:race.difficulty,pack:{version:1,crafts:rec.crafts.slice(),values:rec.values.slice(0,(i+1)*ROW),ranks:rec.ranks.slice(0,i+1)}};
}
export function validGrandPrix(g){
 const p=g?.pack;
 if(!Array.isArray(g?.frames)||g.frames.length<2||g.frames.length>CAP)return false;
 if(g?.type!=='grand-prix'||p?.version!==1||!['rookie','standard','expert'].includes(g.difficulty)||!Array.isArray(p.crafts)||p.crafts.length!==N||new Set([g.craft,...p.crafts]).size!==6||!p.crafts.every(c=>Number.isInteger(c)&&c>=0&&c<6)||!(p.values instanceof Float32Array)||!(p.ranks instanceof Uint8Array)||p.values.length!==g.frames.length*ROW||p.ranks.length!==g.frames.length)return false;
 for(let i=0;i<g.frames.length;i++){
  if(p.ranks[i]<1||p.ranks[i]>6)return false;
  for(let j=0;j<N;j++){
   const o=i*ROW+j*STRIDE,a=p.values;
   for(let k=0;k<STRIDE;k++)if(!Number.isFinite(a[o+k]))return false;
   if(a[o+2]<0||a[o+11]<0||a[o+7]<0||a[o+7]>100||a[o+8]<0||a[o+8]>100||a[o+12]<0||a[o+12]>1||![0,1].includes(a[o+5])||![0,1].includes(a[o+6])||![0,1].includes(a[o+13]))return false;
  }
 }
 return true;
}
export function grandPrixAt(film,out={rivals:[]}){
 const g=film?.data,p=g?.pack;if(g?.type!=='grand-prix'||!p)return null;
 const f=g.frames,t=film.t;let lo=0,hi=f.length-1;
 while(hi-lo>1){const m=(lo+hi)>>1;if(f[m][0]<=t)lo=m;else hi=m}
 if(t>=g.time||t>=f.at(-1)[0])lo=hi=f.length-1;
 const span=f[hi][0]-f[lo][0],dt=clamp(t-f[lo][0],0,.12),u=span>0?clamp(dt/span,0,1):0;
 out.rank=p.ranks[lo];const a=p.values;
 for(let j=0;j<N;j++){
  const o=lo*ROW+j*STRIDE,b=hi*ROW+j*STRIDE,r=out.rivals[j]??={};
  r.id=j+1;r.craft=p.crafts[j];
  for(const k of [0,1,2,3,4,7,8,9,10])r[FIELDS[k]]=a[o+k]+(a[b+k]-a[o+k])*u;
  r.boost=!!a[o+5];r.brake=!!a[o+6];r.finishTime=a[o+11];r.replayWorn=!!a[o+13];
  const target=r.brake?1:0;r.replayBrake=a[o+12]+(target-a[o+12])*(1-Math.exp(-dt*(target?11:8)));
 }
 return out;
}

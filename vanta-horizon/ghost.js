// Small local, sampled personal-best time trial replay. No collision participant.
const PREFIX='vanta-ghost-v3-',TICK=.1,MAX=3000;
export function createRecorder(craft=null){return {next:0,frames:[],craft:Number.isInteger(craft)&&craft>=0&&craft<6?craft:null}}
const row=(time,p,craft)=>{const f=[+time.toFixed(3),+p.pos.toFixed(2),+p.lane.toFixed(2),+p.speed.toFixed(2),+(p.yaw||0).toFixed(3),+(p.steer||0).toFixed(3),p.boost?1:0,p.brake?1:0];
 if(craft!==null&&craft!==undefined)f.push(+(p.health??100).toFixed(2),+(p.energy??0).toFixed(2),+(p.laneV??0).toFixed(3),+(p.drift??0).toFixed(3));
 return f;
};
const valid=(time,p)=>Number.isFinite(time)&&time>=0&&p&&[p.pos,p.lane,p.speed].every(Number.isFinite);
export function recordFrame(rec,time,p){
 if(rec.frames.length>=MAX||time+1e-6<rec.next||!valid(time,p))return;
 rec.frames.push(row(time,p,rec.craft));rec.next=time+TICK;
}
// Finish is interpolated by the physics engine between ticks. Keep the exact
// finish sample even when it falls between regular 100 ms ghost samples.
export function finishRecorder(rec,time,p){
 if(!rec||!valid(time,p)||!rec.frames.length)return false;
 const finish=row(time,p,rec.craft),last=rec.frames.at(-1);
 if(finish[0]<last[0]||finish[1]<last[1])return false;
 if(finish[0]===last[0])rec.frames[rec.frames.length-1]=finish;
 else if(rec.frames.length<MAX)rec.frames.push(finish);
 else return false; // Never save a truncated ghost for a very long run.
 return rec.frames.length>=2;
}
function validGhost(g){
 if(!g||!Number.isFinite(g.time)||g.time<=0||!Array.isArray(g.frames)||g.frames.length<2||g.frames.length>MAX)return false;
 let t=-1,pos=-Infinity;const extended=Number.isInteger(g.craft)&&g.craft>=0&&g.craft<6&&g.telemetry===1;for(const f of g.frames){
  if(!Array.isArray(f)||f.length!==(extended?12:8)||!f.every(Number.isFinite)||f[0]<=t||f[1]<pos||f[0]>g.time+.001)return false;
  if(extended&&(f[8]<0||f[8]>100||f[9]<0||f[9]>100))return false;
  t=f[0];pos=f[1];
 }
 return true;
}
export function loadGhost(id,storage){
 try{storage??=globalThis.localStorage;const g=JSON.parse(storage?.getItem(PREFIX+id)||'null');return validGhost(g)?g:null}catch{return null}
}
export function ghostData(rec,time,courseId){
 const data={time,frames:rec?.frames};if(Number.isInteger(rec?.craft)){data.craft=rec.craft;data.telemetry=1;}if(typeof courseId==='string')data.courseId=courseId;if(rec?.splits)data.splits=rec.splits;return validGhost(data)?data:null;
}
export function saveGhost(id,rec,time,storage,prefer=null){
 const data=ghostData(rec,time,typeof prefer==='function'?id:undefined);if(!data)return false;
 try{storage??=globalThis.localStorage;if(!storage)return false;const old=loadGhost(id,storage);if(typeof prefer==='function'?!prefer(data,old):old&&old.time<=time)return false;storage.setItem(PREFIX+id,JSON.stringify(data));return true}catch{return false}
}
export function ghostAt(g,t){
 if(!g||t<g.frames[0][0]||t>g.time)return null;
 const f=g.frames;if(t>=g.time||t>=f.at(-1)[0]){const a=f.at(-1);return frame(a,a,0)}
 let lo=0,hi=f.length-1;while(hi-lo>1){const mid=(lo+hi)>>1;if(f[mid][0]<=t)lo=mid;else hi=mid}
 return frame(f[lo],f[hi],(t-f[lo][0])/(f[hi][0]-f[lo][0]||1))
}
function frame(a,b,s){const x=i=>a[i]+(b[i]-a[i])*s;return {pos:x(1),lane:x(2),speed:x(3),yaw:x(4),steer:x(5),boost:!!a[6],brake:!!a[7],health:a.length===12?x(8):100,energy:a.length===12?x(9):undefined,laneV:a.length===12?x(10):0,drift:a.length===12?x(11):0}}
export function ghostTimeAt(g,pos){
 if(!g||pos<g.frames[0][1]||pos>g.frames.at(-1)[1])return null;
 let lo=0,hi=g.frames.length-1;while(hi-lo>1){const mid=(lo+hi)>>1;if(g.frames[mid][1]<=pos)lo=mid;else hi=mid}
 const a=g.frames[lo],b=g.frames[hi];return a[0]+(b[0]-a[0])*Math.max(0,Math.min(1,(pos-a[1])/(b[1]-a[1]||1)));
}

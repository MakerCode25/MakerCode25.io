// True checkpoint telemetry against the previous compatible saved ghost.
// New recordings carry exact fixed-step crossing times; older sampled ghosts
// remain playable with explicitly approximate interpolated comparison splits.
import {createTiming} from './timing.js';
import {ghostTimeAt} from './ghost.js';
const EPS=.05;
export function compatibleGhost(course,g){
 if(!g||!course||!Number.isFinite(g.time)||g.time<=0||!Array.isArray(g.frames)||g.frames.length<2)return false;
 const end=course.length*course.laps;
 return Number.isFinite(end)&&end>0&&(!g.courseId||g.courseId===course.id)&&g.frames[0][1]<=EPS&&Math.abs(g.frames.at(-1)[1]-end)<=EPS;
}
export function snapshotCrossings(timing){
 if(!timing||timing.next!==timing.boundaries.length||timing.boundaries.length!==timing.times.length)return null;
 const boundaries=Array.from(timing.boundaries),times=Array.from(timing.times);
 if(!boundaries.every((x,i)=>Number.isFinite(x)&&(i===0?x===0:x>boundaries[i-1]))||
    !times.every((x,i)=>Number.isFinite(x)&&(i===0?x>=0:x>times[i-1])))return null;
 return {version:1,boundaries,times};
}
export function exactGhostCrossings(course,g){
 if(!compatibleGhost(course,g))return null;
 const target=createTiming(course).boundaries,x=g.splits;
 if(x?.version!==1||!Array.isArray(x.boundaries)||!Array.isArray(x.times)||x.boundaries.length!==target.length||x.times.length!==target.length)return null;
 if(!x.boundaries.every((s,i)=>Number.isFinite(s)&&Math.abs(s-target[i])<1e-5))return null;
 if(!x.times.every((s,i)=>Number.isFinite(s)&&(i===0?s>=g.frames[0][0]-.002:s>x.times[i-1])))return null;
 if(Math.abs(x.times.at(-1)-g.time)>1e-5)return null;
 return x.times.slice();
}
export function createGhostReference(course,g,recordTime){
 if(!compatibleGhost(course,g))return null;
 const {boundaries,sectorCount,lapCount}=createTiming(course);
 const exact=exactGhostCrossings(course,g);
 const times=exact||boundaries.map((s,i)=>i===boundaries.length-1?g.time:ghostTimeAt(g,s));
 if(!times.every((v,i)=>Number.isFinite(v)&&(i===0?v>=0:v>times[i-1])))return null;
 const kind=Number.isFinite(recordTime)&&Math.abs(recordTime-g.time)>.005?'GHOST':'PB';
 return {courseId:course.id,boundaries,times,sectorCount,lapCount,exact:!!exact,kind,time:g.time};
}
export function preferGhost(course,candidate,previous){
 if(!compatibleGhost(course,candidate))return false;
 if(!compatibleGhost(course,previous))return true;
 if(candidate.time<previous.time-1e-7)return true;
 return Math.abs(candidate.time-previous.time)<=1e-7&&!!exactGhostCrossings(course,candidate)&&(!exactGhostCrossings(course,previous)||(candidate.telemetry===1&&previous.telemetry!==1));
}
export function checkpointSplit(timing,reference,raceTime){
 if(!timing||!reference||timing.next<2||timing.next>reference.times.length||timing.boundaries.length!==reference.times.length)return null;
 const i=timing.next-1,elapsed=raceTime-timing.times[i];if(elapsed<-.002||elapsed>2.65)return null;
 return {lap:Math.floor((i-1)/reference.sectorCount)+1,sector:(i-1)%reference.sectorCount+1,
  cumulative:timing.times[i]-reference.times[i],
  segment:(timing.times[i]-timing.times[i-1])-(reference.times[i]-reference.times[i-1]),
  exact:reference.exact,kind:reference.kind};
}
export function compareGhostSectors(timing,reference){
 if(!timing||!reference||timing.laps?.length!==reference.lapCount||!timing.laps.every(l=>l.segments?.length===reference.sectorCount))return null;
 const sectors=[];
 for(let i=0;i<reference.sectorCount;i++){
  let current=0,prior=0;
  for(let lap=0;lap<reference.lapCount;lap++){
   const k=lap*reference.sectorCount+i;current+=timing.laps[lap].segments[i];prior+=reference.times[k+1]-reference.times[k];
  }
  sectors.push({current,prior,delta:current-prior});
 }
 const launchDelta=timing.launch-reference.times[0],totalDelta=timing.total-reference.time;
 return {sectors,launchDelta,totalDelta,exact:reference.exact,kind:reference.kind,previousTime:reference.time,
  biggestGain:Math.min(0,...sectors.map(x=>x.delta))};
}

// A ghost is a reference, not a competing opaque vehicle. Avoid z-fighting
// and hiding the player's chassis when both runs follow the same line.
export function ghostOpacity(player,ghost,length){
 if(!player||!ghost||!Number.isFinite(length)||length<=0||![player.pos,player.lane,ghost.pos,ghost.lane].every(Number.isFinite))return 0;
 const along=Math.abs(player.pos-ghost.pos)%length,distance=Math.hypot(Math.min(along,length-along),player.lane-ghost.lane);
 const u=Math.max(0,Math.min(1,(distance-2.7)/5.4));
 return .28*u*u*(3-2*u);
}

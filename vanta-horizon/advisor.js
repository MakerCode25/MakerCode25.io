// Human-only predictive turn cue: no input modification or autopilot.
// Derives banked curvature and local traction from the same circuit data as physics.
import {getCourse,wrap,mix,clamp} from './course.js';
import {conditionsAt,MAX_SPEED} from './sim.js';
function curvature(c,pos){
 const d=wrap(pos,c.length)/c.step,i=Math.floor(d),a=c.route[i%c.sectionCount],b=c.route[(i+1)%c.sectionCount],t=d-i;
 return {k:mix(a.k,b.k,t),bank:mix(a.bank,b.bank,t)};
}
function localTarget(c,geo,cond){
 const profile=c.physics??{},k=Math.abs(geo.k);
 if(k<.0055)return MAX_SPEED;
 const grip=clamp((profile.grip??1)*cond.grip,.55,1.35),effective=k*(geo.k*geo.bank<0?1-clamp(Math.abs(geo.bank)*.80,0,.25):1),centrifugal=(profile.centrifugal??1)*cond.centrifugal;
 return clamp(Math.sqrt(Math.max(1,46*grip*.96-Math.abs(cond.wind)*.35)/(.120*centrifugal*Math.max(.0002,effective))),76,MAX_SPEED);
}
// Track intelligence uses the same approximate local corner target as the
// predictive HUD. It is not a measured maximum speed or an autopilot target.
export function cornerPaceProfile(courseId,count=240){
 const c=getCourse(courseId);if(!c)return null;
 count=Math.max(60,Math.min(480,Math.floor(count)||240));const cond={},targets=new Array(count);
 for(let i=0;i<count;i++){const pos=(i+.5)*c.length/count;conditionsAt(pos,c.id,cond);targets[i]=localTarget(c,curvature(c,pos),cond);}
 return {count,targets};
}
export function turnAdvice({pos,speed,brake=false},courseId){
 const c=getCourse(courseId);if(!c||!Number.isFinite(pos)||!Number.isFinite(speed)||speed<45)return null;
 const profile=c.physics??{},look=Math.min(255,Math.max(55,speed*1.26));
 let best=null,score=-Infinity,cond={};
 // Distances cover the visible approach and apex. A hard turn is announced
 // before the braking distance, rather than a fixed short distance at all speeds.
 for(let d=18;d<=look;d+=Math.max(10,look/18)){
  const geo=curvature(c,pos+d),k=Math.abs(geo.k);if(k<.0055)continue;
  conditionsAt(pos+d,c.id,cond);
  const target=localTarget(c,geo,cond);
  const brakeRate=Math.max(48,84*(profile.brake??1)*cond.brake);
  const brakingDistance=Math.max(0,(speed*speed-target*target)/(2*brakeRate));
  const excess=speed-target;
  const urgent=excess>10&&d<=brakingDistance+speed*.30+14;
  const severity=urgent?'brake':'bend';
  // Urgent braking beats a mild nearer turn; otherwise prefer clear close curves.
  const priority=(urgent?900:0)+k*14000+Math.max(0,excess)*2.1-d*.46;
  if(priority>score){score=priority;best={side:geo.k>0?'RIGHT':'LEFT',distance:d,targetSpeed:target,severity,brakingDistance,hold:urgent&&brake};}
 }
 return best;
}

// Suggested approach pace is deliberately rounded down in 10 km/h steps,
// not presented as a guaranteed safe or exact speed limit.
export function adviceText(advice){
 if(!advice)return '';
 const arrow=advice.side==='RIGHT'?'›› ':'‹‹ ',d=Math.round(advice.distance/5)*5;
 if(advice.severity==='brake'){
  const speed=Math.floor(advice.targetSpeed*3.6/10)*10;
  return arrow+(advice.hold?'HOLD':'AIRBRAKE')+' '+d+' M · ~'+speed+' KM/H';
 }
 return arrow+advice.side+' '+d+' M';
}

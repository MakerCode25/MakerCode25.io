import {createTiming,recordCrossings,timingResult} from './timing.js';
// VANTA HORIZON / hover-drive dynamics.
// Fixed-step deterministic Frenet-frame dynamics. Every sled has a forward velocity,
// a lateral velocity, yaw, accumulated slip, finite energy and hull health. This
// intentionally keeps the assisted hover handling approachable on a small touchscreen,
// without using scripted lane movement or handing the player automatic racing lines.
import * as Track from './course.js';
const {sectorAt,nextPad,clamp,mix,wrap}=Track;
export const STEP_DT=1/120;
export const BASE_SPEED=137;
export const SURGE_SPEED=196;
export const MAX_SPEED=202;
// Shared exact collision ellipse for the non-authoritative cockpit radar.
export const CONTACT_ARC=5.2,CONTACT_LANE=2.65;
export const RACERS=[
 {name:'VANTA',number:'07',color:0xffb24d,hex:'#ffb24d',accent:0x5de6ff},
 {name:'KAIROS',number:'04',color:0xff5e6c,hex:'#ff5e6c',accent:0xffa2ab},
 {name:'ORBIT',number:'22',color:0x52c5ff,hex:'#52c5ff',accent:0x50e6ff},
 {name:'AURORA',number:'11',color:0xbfa8ff,hex:'#bfa8ff',accent:0xf8a7ff},
 {name:'ONYX',number:'31',color:0xe4eceb,hex:'#e4eceb',accent:0x8febed},
 {name:'RIVAL',number:'09',color:0x9dffb4,hex:'#9dffb4',accent:0xb2ffce}
];
const seeded=i=>{let n=Math.sin(i*341.747+347.324)*43758.54531;return n-Math.floor(n)};
const damp=(x,target,rate,dt)=>mix(x,target,1-Math.exp(-rate*dt));
const finite=(v,fallback=0)=>Number.isFinite(v)?v:fallback;
const wallLimit=()=>Math.max(2.3,Track.HALF_WIDTH-1.45);
const profile=()=>{const p=Track.getCourse?.()?.physics??{};
 return {grip:clamp(finite(p.grip,1),.55,1.35),brake:clamp(finite(p.brake,1),.6,1.35),
   boost:clamp(finite(p.boost,1),.65,1.35),centrifugal:clamp(finite(p.centrifugal,1),.65,1.65)}};
// Environment is authored in lap fractions, aligned with the map's named sectors.
// All coefficients are relative to that circuit's base handling profile. Smooth
// polynomial ramps begin/end well inside each named sector: no abrupt forces at
// a checkpoint, and no random hazard or damage imposed on a good racing line.
// Winds are position-locked, not random; they can be learned on subsequent laps.
const CONDITION_ZONES={
 glassline:[
  [.408,.615,'SALT MIRROR BREEZE',{wind:2.1,drag:.98}]
 ],
 nocturne:[
  [.173,.342,'WET FLYOVER',{grip:.91,brake:.97,damping:.95}],
  [.342,.526,'RAIN-SLICK CHICANE',{grip:.88,brake:.94,damping:.94}],
  [.526,.718,'SHELTERED GLASS DECK',{grip:1.07,brake:1.04}]
 ],
 frostline:[
  [.159,.324,'WHITEOUT CROSSWIND',{wind:3.5,grip:.95}],
  [.324,.488,'COMPACT SNOW',{grip:1.05,brake:1.04}],
  [.663,.829,'BLACK ICE',{grip:.86,brake:.91,damping:.88}]
 ],
 tideline:[
  [.153,.329,'OCEAN CROSSWIND',{wind:5}],
  [.657,.823,'EXPOSED VIADUCT',{wind:-4.5,drag:.98}]
 ],
 caldera:[
  [.465,.607,'THERMAL PLUME',{wind:2.7,drag:1.07,boostCost:1.12}],
  [.607,.792,'HOT ENGINE ZONE',{drag:1.06,boostCost:1.17}]
 ],
 stratos:[
  [.448,.591,'THIN AIR FREEFALL',{drag:.88,wind:2.2}],
  [.591,.752,'WINDGATE GUSTS',{wind:-5.3,drag:.91}]
 ],
 ironworks:[
  [.291,.425,'TRACTION PLATING',{grip:1.09,brake:1.06}],
  [.569,.735,'FREIGHT GRIP DECK',{grip:1.12,brake:1.09}],
  [.735,.884,'POLISHED STEEL',{grip:.89,brake:.94,damping:.95}]
 ],
 dunefall:[
  [.329,.495,'DUNE GUSTS',{wind:4.4,drag:1.06}],
  [.832,1,'AIRBORNE SAND',{wind:-3.8,drag:1.09,boostCost:1.04}]
 ],
 abyss:[
  [.339,.510,'DAMP LAKE DECK',{grip:.94,damping:.96}],
  [.510,.685,'CRYSTAL GRIP CHANNEL',{grip:1.06,brake:1.07}]
 ],
 orbital:[
  [.489,.665,'MAGNETIC GUIDEWAY',{grip:1.07,centrifugal:.94}],
  [.665,.843,'LOW-G HORIZON SPAN',{gravity:.22,damping:.84,drag:.90,boostCost:.95}],
  [.843,1,'LOW-G ASCENT',{gravity:.39,damping:.93,drag:.96}]
 ]
};
const NO_ZONES=[];
// Driver briefing uses the same authored environment intervals as the solver.
// Return copies so UI cannot mutate shared physics data.
export function courseConditions(courseId=Track.getCourse?.()?.id){
 return (CONDITION_ZONES[courseId]??NO_ZONES).map(([start,end,label,coeff])=>({start,end,label,coeff:{...coeff}}));
}
const smooth=t=>t*t*(3-2*t);
function sampleConditions(pos,length,zones,out){
 const fraction=((pos%length+length)%length)/length;
 out.label='';out.strength=0;out.wind=0;
 out.grip=out.brake=out.drag=out.damping=out.boostCost=out.gravity=out.centrifugal=1;
 for(const [a,b,label,e] of zones){
  if(fraction<=a||fraction>=b)continue;
  const u=(fraction-a)/(b-a);
  // Ramp over 23% of each zone (about 0.5–1.5 s at racing pace), leaving a
  // perceptible steady centre and smooth, continuous lap-boundary transitions.
  const intensity=smooth(clamp(Math.min(u,1-u)/.23,0,1));
  out.label=label;out.strength=intensity;
  out.grip=mix(1,e.grip??1,intensity);
  out.brake=mix(1,e.brake??1,intensity);
  out.drag=mix(1,e.drag??1,intensity);
  out.damping=mix(1,e.damping??1,intensity);
  out.boostCost=mix(1,e.boostCost??1,intensity);
  out.gravity=mix(1,e.gravity??1,intensity);
  out.centrifugal=mix(1,e.centrifugal??1,intensity);
  // Broad directional breeze + flowing gust; no per-frame noise or sudden flips.
  out.wind=(e.wind??0)*intensity*(.72+.28*Math.cos((u-.5)*Math.PI*3));
  break;
 }
 return out;
}
// Pure deterministic condition query, also useful to inspect the route in menus.
// Optional output object avoids transient allocations when sampling at 120Hz.
export function conditionsAt(pos,courseId=Track.getCourse?.()?.id,out={}){
 const c=Track.getCourse?.(courseId);
 return sampleConditions(finite(pos),c?.length??Track.LENGTH,CONDITION_ZONES[courseId]??NO_ZONES,out);
}
function conditionsFor(race,r,pos=r.pos,out=r.conditions){
 return sampleConditions(pos,race.courseLength,race.conditionZones,out);
}
function localHandling(race,r,conditions){
 const p=race.profile,out=r._handling;
 out.grip=clamp(p.grip*conditions.grip,.55,1.35);
 out.brake=clamp(p.brake*conditions.brake,.60,1.35);
 out.boost=p.boost;out.centrifugal=p.centrifugal*conditions.centrifugal;
 return out;
}
// Dynamics consume only curvature, bank and tangent grade. Render-facing sample()
// interpolates 14 values and a redundant wrapped coordinate; CPU profiles showed
// most simulation time spent interpolating unused geometry for AI lookahead.
// Keep exactly the same arc-length interpolation as course.sample() but only the
// three coefficients actually used by this physics module.
function physicsSample(pos,out){
 const d=wrap(pos,Track.LENGTH)/Track.STEP,i=Math.floor(d),rows=Track.course,n=Track.SECTION_COUNT,
  a=rows[i%n],b=rows[(i+1)%n],t=d-i;
 out.k=mix(a.k,b.k,t);out.bank=mix(a.bank,b.bank,t);out.ty=mix(a.ty,b.ty,t);
 return out;
}
const pace=[1.016,.993,.975,.952,.930];
function makeSled(id,at,lane,energy){
 return {id,pos:at,lane,speed:0,laneV:0,steer:0,yaw:0,slip:0,drift:0,accel:0,longAccel:0,gradeAccel:0,turnLoad:0,powerReserve:1,
  boost:false,boostLocked:false,brake:false,energy,health:100,lastPad:-1,finishTime:0,
  impact:0,wallContact:0,wallCool:0,contactCool:0,recovery:0,
  conditions:conditionsAt(at),_handling:{},_aheadConditions:{},_geo:{},_aiGeom:[{},{},{},{}]};
}
export const DIFFICULTIES=Object.freeze(['rookie','standard','expert']);
// Difficulty changes rival decisions only, never engine physics, player control,
// race length, lap timing or conditions. Trials are always neutral to difficulty.
export function createRace(mode='race',difficulty='standard'){
 difficulty=mode==='trial'?'standard':String(difficulty).toLowerCase();
 if(!DIFFICULTIES.includes(difficulty))difficulty='standard';
 const wall=wallLimit(), lanes=[-.62,.62,0,-.75,.75];
 const rivals=mode==='trial'?[]:Array.from({length:5},(_,i)=>({
   ...makeSled(i+1,-1.2-i*7.1,lanes[i]*wall,57+i*3),pace:pace[i],
   phase:seeded(i+1)*6.283,desiredLane:lanes[i]*wall,aiSide:(i%2?1:-1),
   decision:0,decisionTimer:0,slowerGap:0,padBias:.9+seeded(i+18)*.2
 }));
 return {
  mode,difficulty,player:makeSled(0,-38,0,82),rivals,profile:profile(),
  courseLength:Track.LENGTH,conditionZones:CONDITION_ZONES[Track.getCourse?.()?.id]??NO_ZONES,
  phase:'countdown',countdown:3.2,previousCount:4,time:0,lapStarted:0,lapTimes:[],bestLap:Infinity,
  lastSector:0,rank:mode==='trial'?1:6,previousRank:mode==='trial'?1:6,
  lap:1,timing:createTiming(Track.getCourse()),events:[],boosted:0,gates:0,collisions:0,maxSpeed:0,driftTime:0,driftMetres:0,
  padDistance:0,finished:false,result:null,frame:0,
  // Pair cooldowns ensure sustained body contact does not become a machine-gun damage source.
  pairCooldown:new Float32Array(36),priorPos:new Float64Array(6)
 };
}
export function allRacers(race){return [race.player,...race.rivals]}
function event(race,type,data={}){race.events.push({type,...data})}
export function drainEvents(race){return race.events.splice(0)}
// Race ranking and lap timing use absolute progress. Physical contact and
// traffic prediction must use the shortest signed *arc* distance on the loop.
// This lets a fast sled catch a lapped opponent, even across the start seam,
// without interacting with another deck of a grade-separated figure eight.
export function courseGap(from,to,length){
 const gap=to-from,half=length*.5;
 return gap>half||gap< -half?gap-Math.round(gap/length)*length:gap;
}
function place(race){
 const p=race.player;
 return 1+race.rivals.filter(r=>r.finishTime>0?(p.finishTime===0||r.finishTime<p.finishTime):r.pos>p.pos).length;
}
// Sweep through the pad instead of only testing the frame endpoint; necessary at 700+ km/h.
function crossedPad(racer,oldPos,oldLane,race,player){
 const length=Track.LENGTH,pads=Track.PADS,delta=racer.pos-oldPos;
 if(delta<=0||!pads.length)return;
 const from=Math.floor(oldPos/length),to=Math.floor(racer.pos/length);
 for(let lap=from;lap<=to;lap++){
  if(lap<0)continue;
  const a=oldPos-lap*length,b=racer.pos-lap*length;
  // Authored pads are strictly ordered and non-overlapping. Lower-bound
  // their end distances, preserving inclusive swept endpoints and pad order.
  let lo=0,hi=pads.length;
  while(lo<hi){const m=(lo+hi)>>1,p=pads[m];if(p.s+p.len<a)lo=m+1;else hi=m;}
  for(let i=lo;i<pads.length;i++){
   const pad=pads[i];if(b<pad.s)break;
   const key=lap*pads.length+i;if(racer.lastPad===key)continue;
   const half=finite(pad.width,3.44)*.5;
   const t0=clamp((pad.s-a)/delta,0,1),t1=clamp((pad.s+pad.len-a)/delta,0,1);
   const l0=mix(oldLane,racer.lane,t0),l1=mix(oldLane,racer.lane,t1);
   const closest=clamp(pad.lane,Math.min(l0,l1),Math.max(l0,l1));
   if(Math.abs(closest-pad.lane)<=half){
    const beforeEnergy=racer.energy,beforeSpeed=racer.speed;
    racer.lastPad=key;racer.energy=clamp(racer.energy+31,0,100);
    racer.speed=clamp(racer.speed+(player?22:14),0,MAX_SPEED);
    racer.boostLocked=false;
    if(player){race.gates++;const beforeHull=racer.health;racer.health=clamp(racer.health+5,0,100);event(race,'pad',{index:i,energyGain:racer.energy-beforeEnergy,hullGain:racer.health-beforeHull,speedGain:racer.speed-beforeSpeed})}
   }
  }
 }
}
function steeringAuthority(speed,brake,grip){
 const high=clamp((speed-115)/(MAX_SPEED-115),0,1),launch=clamp(speed/48,0,1);
 // More authority as the craft takes lift; slightly gentler response at maximum speed.
 // The airbrake reallocates thrust to attitude controls, so tight turns are rewarding.
 return (40+11*launch-9*high)*grip*(brake?1.32:1);
}
function curveDemand(geo,speed,brake,physics){
 const k=finite(geo.k),bank=finite(geo.bank);
 // Banking helps retain grip; anti-grav attitude controller already follows the major curve.
 // The residual lateral demand remains proportional to curvature and speed squared.
 const relief=k*bank<0?1-clamp(Math.abs(bank)*.80,0,.25):1;
 return k*speed*speed*(brake?.067:.120)*physics.centrifugal*relief;
}
// Continuous throttle model; acceleration naturally rolls off as speed approaches the
// engine limit. Drag is stronger above that limit, including when surge is released.
function forwardAcceleration(speed,target,brake,boost,physics,drag=1){
 if(brake){
  const diff=target-speed;
  // Airbrake drag grows with velocity rather than snapping to a new speed.
  return diff>=0?Math.min(38,diff*1.35):Math.max(-130*physics.brake,diff*2.75*physics.brake);
 }
 const ratio=speed/Math.max(1,target);
 if(ratio<=1){
  const power=boost?114*physics.boost:91;
  return power*(1-Math.pow(ratio,1.60));
 }
 return Math.max(-115,-(speed-target)*(boost?1.75:1.35)*drag);
}
function advanceSled(race,r,control,dt,player,geo=physicsSample(r.pos,r._geo),
 conditions=conditionsFor(race,r),physics=localHandling(race,r,conditions)){
 control=control??{};
 const oldPos=r.pos,oldLane=r.lane;
 r.wallCool=Math.max(0,r.wallCool-dt);r.contactCool=Math.max(0,r.contactCool-dt);
 r.impact=Math.max(0,r.impact-dt);r.recovery=Math.max(0,r.recovery-dt);
 const input=clamp(finite(control.steer),-1,1);
 const stRate=r.recovery>0?8:12.5*mix(.86,1,clamp(physics.grip,0,1));
 r.steer=damp(r.steer,input*(r.recovery>0?.55:1),stRate,dt);
 r.brake=!!control.brake;
 if(!control.boost)r.boostLocked=false;
 if(r.energy<=.3)r.boostLocked=true;
 r.boost=!!control.boost&&!r.boostLocked&&r.energy>.3&&!r.brake&&r.speed>32&&r.recovery<=0;
 if(r.boost){r.energy=clamp(r.energy-(player?24.5:21.5)*conditions.boostCost*dt,0,100);if(player)race.boosted+=dt}
 else r.energy=clamp(r.energy+(r.brake?6.7:3.8)*dt,0,100);
 const hullFactor=r.health<30?mix(.85,1,r.health/30):1;
 let target=clamp(finite(control.speedTarget,r.brake?74:r.boost?SURGE_SPEED:BASE_SPEED)*hullFactor,
  0,MAX_SPEED);
 // Velocity, not position, receives forces. Drag from a pronounced slip reduces the
 // available longitudinal acceleration without penalising gentle line corrections.
 const steerEff=steeringAuthority(r.speed,r.brake,physics.grip);
 const side=r.steer*steerEff;
 const curve=curveDemand(geo,r.speed,r.brake,physics);
 const bank=-Math.sin(finite(geo.bank))*5.9;
 // The hover drive has a finite thrust budget. Lateral load consumes vectoring
 // reserve, especially if surge is held into a tight apex. Banking and airbrake
 // free reserve; a straighter racing line gets full power. This applies to AI
 // and player alike. Never steal an intended pad's instantaneous velocity.
 r.turnLoad=Math.abs(curve-bank)/Math.max(18,steerEff);
 const saturated=clamp((r.turnLoad-.60)/.82,0,1);
 r.powerReserve=1-saturated*(r.boost?.20:.06);
 if(!r.brake)target*=r.powerReserve;
 // Neutral controls have gentle hover stabilisation, but not a hidden racing-line autopilot.
 const center=-r.lane*(.80+(1-Math.abs(r.steer))*1.35);
 const damping=(r.brake?2.95:3.10)*physics.grip*conditions.damping;
 const wind=conditions.wind*clamp((r.speed/150)**2,0,1.35);
 const laneAccel=side-curve+bank+center+wind;
 r.accel=laneAccel-damping*r.laneV;
 // Semi-implicit integration (symplectic Euler with analytical damping); fixed step.
 r.laneV=clamp((r.laneV+laneAccel*dt)*Math.exp(-damping*dt),-23,23);
 r.lane+=r.laneV*dt;
 r.slip=Math.atan2(r.laneV,Math.max(20,r.speed));
 const driftGoal=clamp((Math.abs(r.slip)*4.5+Math.abs(r.steer)*.55)* (r.brake?1.35:.60),0,1);
 r.drift=damp(r.drift,driftGoal,5.5,dt);
 // Art/pose receives smooth yaw and steering rather than snaps.
 r.yaw=damp(r.yaw,clamp(r.slip*2.3+r.steer*(r.brake?.31:.18),-.70,.70),7.0,dt);
 const drag=Math.abs(r.laneV)*(.18+Math.abs(r.steer)*.30)+
   Math.max(0,Math.abs(r.slip)-.065)*r.speed*(r.brake?.65:1.25);
 // Suspension supports the sled normal to the roadway, not along its tangent.
 // Elevation gains consume a little forward momentum; a descent returns it.
 r.gradeAccel=-9.81*conditions.gravity*clamp(finite(geo.ty),-1,1);
 r.longAccel=forwardAcceleration(r.speed,target,r.brake,r.boost,physics,conditions.drag)-drag*conditions.drag+r.gradeAccel;
 r.speed=clamp(r.speed+r.longAccel*dt,0,MAX_SPEED);
 resolveRail(race,r,dt,player);
 if(r.health<=0){
  // Emergency restore costs all forward momentum, not an invented teleport up track.
  r.health=58;r.speed=26;r.energy=Math.max(25,r.energy);r.lane=0;r.laneV=0;
  r.impact=1.2;r.recovery=.70;r.contactCool=.8;r.wallCool=.8;r.wallContact=0;
  r.boost=false;r.boostLocked=true;
  if(player)event(race,'collision',{force:20,recovered:true});
 }
 // Actual curved-path length: the inside lane is a slightly shorter arc. A racing
 // line matters without faking speed or teleporting between lanes.
 const pathRatio=clamp(1-finite(geo.k)*(oldLane+r.lane)*.5,.82,1.20);
 const advance=r.speed*dt/pathRatio;
 r.pos+=advance;
 crossedPad(r,oldPos,oldLane,race,player);
 if(player){
  race.maxSpeed=Math.max(race.maxSpeed,r.speed);
  if(r.drift>.38&&r.speed>35){race.driftTime+=dt;race.driftMetres+=advance}
 }
}
function resolveRail(race,r,dt,player){
 const edge=wallLimit(),abs=Math.abs(r.lane);
 if(abs<edge-.18){r.wallContact=0;return}
 if(abs<=edge)return;
 const side=Math.sign(r.lane)||1,force=Math.max(0,r.laneV*side);
 r.lane=side*edge;
 const first=r.wallContact!==side;
 if(first||r.wallCool<=0&&force>1.55){
  // Normal impulse with low restitution. No fixed health tax each frame.
  const impact=clamp(force,0,22);
  const loss=2.6+impact*1.05+(r.boost?3.2:0);
  r.speed=clamp(r.speed-loss,0,MAX_SPEED);
  const beforeHull=r.health;r.health=clamp(r.health-(.55+impact*.50+r.speed*.010),0,100);
  r.wallCool=.43;r.impact=Math.max(r.impact,.37);r.wallContact=side;
  r.laneV=-side*(impact*.31+.38);
  if(player){event(race,'scrape',{side,force:impact,damage:beforeHull-r.health});race.collisions++}
 }else{
  // Resting contact slides along the rail. Only light time-scaled abrasion, rather
  // than a full collision impulse repeated at the fixed timestep.
  r.laneV=Math.min(0,r.laneV*side)*side;
  r.speed=Math.max(0,r.speed-(12+9*Math.abs(r.steer))*dt);
  r.health=clamp(r.health-(1.8+1.5*Math.abs(r.steer))*dt,0,100);
 }
}
function playerUpdate(race,input,dt){
 advanceSled(race,race.player,input,dt,true);
}
function aiTurnLimit(race,r,physics,conditions){
 const speed=Math.max(48,r.speed),scratch=r._aiGeom,g=physicsSample(r.pos,scratch[0]),
  a=physicsSample(r.pos+speed*.41,scratch[1]),b=physicsSample(r.pos+speed*.86,scratch[2]),c=physicsSample(r.pos+speed*1.35,scratch[3]);
 // Reserve-aware lookahead uses the real banked demand, not unbanked curvature
 // alone. High-bank station arcs or smooth sweeps can carry a little more pace.
 const effectiveK=x=>Math.abs(x.k)*(x.k*x.bank<0?1-clamp(Math.abs(x.bank)*.80,0,.25):1);
 const k=Math.max(effectiveK(g),effectiveK(a),effectiveK(b)*.93,effectiveK(c)*.80,.00020);
 const ahead=conditionsFor(race,r,r.pos+speed*.86,r._aheadConditions);
 const grip=Math.min(physics.grip,race.profile.grip*ahead.grip);
 const centrifugal=Math.max(physics.centrifugal,race.profile.centrifugal*ahead.centrifugal);
 const safe=Math.sqrt((46*grip*(race.difficulty==='expert'?1.00:.92)-Math.abs(conditions.wind)*.35)/(.120*centrifugal*k));
 return {limit:clamp(safe,76,MAX_SPEED),g,a,b,c};
}
function chooseAIDesiredLane(race,r,turn,dt,racers){
 const wall=wallLimit(),{g,a,b}=turn,expert=race.difficulty==='expert';
 const curve=clamp(Math.abs(g.k)*180,0,1);
 // Set up outside just before the turn, then apex inside at increasing curvature.
 const approach=Math.abs(a.k)>Math.abs(g.k)+.0014?clamp((Math.abs(a.k)-Math.abs(g.k))*110,0,.58):0;
 let line=Math.sign(g.k)*curve*wall*(expert?.52:.42)-Math.sign(a.k)*approach*wall*.55+
  Math.sin(r.pos*.00215+r.phase)*wall*(expert?.06:.14);
 // Boost-pad strategy: commit early enough to approach rather than weaving late.
 const next=nextPad(r.pos),time=next.distance/Math.max(50,r.speed);
 if(time<(expert?1.90:1.20+r.padBias*.49)&&next.distance> -next.pad.len&&
    (expert||r.energy<88||Math.abs(line-next.pad.lane)<2.5)){
  const blend=expert?clamp(1-Math.max(0,time-.95)*.32,.60,1):clamp(1-Math.max(0,time-.9)*.45,.52,1);
  line=mix(line,next.pad.lane,blend);
 }
 r.decisionTimer=Math.max(0,r.decisionTimer-dt);r.slowerGap=0;
 let obstruction=null,ttc=Infinity;
 for(const o of racers){
  if(o===r||o.finishTime)continue;
  const gap=courseGap(r.pos,o.pos,race.courseLength),closing=r.speed-o.speed;
  if(gap< -2||gap>(expert?68:54)+Math.max(0,closing)*(expert?.68:.55))continue;
  const projected=o.lane+o.laneV*clamp(gap/Math.max(15,r.speed),0,.45);
  const risk=Math.abs(projected-line)<2.8||Math.abs(o.lane-r.lane)<2.45;
  if(risk&&closing> -10&&gap<ttc){obstruction=o;ttc=gap}
 }
 if(obstruction){
  if(r.decisionTimer<=0){
   const estimate=obstruction.lane+obstruction.laneV*.22;
   let best=0,bestSide=r.aiSide,cost=Infinity;const previousSide=r.aiSide;
   for(const side of [-1,1]){
    const candidate=clamp(estimate+side*(expert?3.60:3.35),-wall+.35,wall-.35);
    let penalty=Math.abs(candidate-line)*.90+Math.abs(candidate-r.lane)*.35+
      Math.max(0,2.9-Math.abs(candidate-estimate))*7;
    for(const o of racers){
     if(o===r||o===obstruction||o.finishTime)continue;
     if(Math.abs(courseGap(r.pos,o.pos,race.courseLength))<45)penalty+=Math.max(0,2.9-Math.abs(candidate-o.lane))*3.3;
    }
    penalty+=side===previousSide?-.24:0;
    if(penalty<cost){cost=penalty;best=candidate;bestSide=side;}
   }
   r.aiSide=bestSide;r.decision=best;r.decisionTimer=.68+seeded(r.id*171+Math.floor(r.pos/54))*.35;
  }
  line=mix(line,r.decision,.86);
  const closing=r.speed-obstruction.speed;
  const timeToContact=(ttc-5.2)/Math.max(1,closing);
  if(ttc>0&&closing>0&&Math.abs(obstruction.lane-r.lane)<2.8&&timeToContact<(expert?1.20:.95))
   r.slowerGap=clamp(obstruction.speed+Math.max(0,ttc-4.8)*.92,54,MAX_SPEED);
 }else if(r.decisionTimer>0){
  line=mix(line,r.decision,.42);
 }
 r.desiredLane=damp(r.desiredLane,clamp(line,-wall+.35,wall-.35),obstruction?6.0:3.7,dt);
 return r.desiredLane;
}
function rivalUpdate(race,r,dt,racers){
 if(r.finishTime){r.speed=damp(r.speed,62,.55,dt);r.pos+=r.speed*dt;return}
 const conditions=conditionsFor(race,r),physics=localHandling(race,r,conditions);
 const turn=aiTurnLimit(race,r,physics,conditions),target=chooseAIDesiredLane(race,r,turn,dt,racers);
 const traction=steeringAuthority(r.speed,false,physics.grip);
 const correction=curveDemand(turn.g,r.speed,false,physics)+Math.sin(finite(turn.g.bank))*5.9-
  conditions.wind*clamp((r.speed/150)**2,0,1.35);
 const steer=clamp((target-r.lane)*.29-r.laneV*.063+(correction+r.lane*1.4)/Math.max(18,traction),-1,1);
 const atLimit=Math.min(turn.limit,r.slowerGap||MAX_SPEED);
 const expert=race.difficulty==='expert',rookie=race.difficulty==='rookie';
 const smartBoost=expert?
  r.energy>18&&(atLimit>148||r.energy>82&&atLimit>133)&&r.speed>82:
  rookie?r.energy>48&&atLimit>169&&r.speed>105&&(Math.sin(r.pos*.008+r.phase)>.58):
  r.energy>24&&(atLimit>162||r.energy>87&&atLimit>149)&&
  r.speed>86&&(Math.sin(r.pos*.0108+r.phase)>.03||r.energy>72);
 const brake=r.speed>atLimit+7.5;
 const paceLimit=expert?(smartBoost?(r.id<3?190:187):BASE_SPEED)*r.pace:
  rookie?(smartBoost?151:BASE_SPEED)*r.pace*.95:
  (smartBoost?(r.id<3?173:167):BASE_SPEED)*r.pace;
 const launch=r.pos<80?1.045:1;
 // Controlled braking before apex, not sudden speed snapping. Human player can
 // carry additional surge speed with good line and risk management.
 const speedTarget=clamp(Math.min(paceLimit*launch,atLimit)*(brake?.98:1),55,MAX_SPEED);
 // Reuse geometry and local conditions already sampled at this exact pose.
 advanceSled(race,r,{steer,boost:smartBoost&&!brake,brake,speedTarget},dt,false,turn.g,conditions,physics);
}
function collisions(race,racers,dt){
 const cooldown=race.pairCooldown,edge=wallLimit();
 for(let i=0;i<cooldown.length;i++)cooldown[i]=Math.max(0,cooldown[i]-dt);
 for(let i=0;i<racers.length;i++){
  const a=racers[i];if(a.finishTime||a.recovery>0)continue;
  for(let j=i+1;j<racers.length;j++){
   const b=racers[j];if(b.finishTime||b.recovery>0)continue;
   const ds=courseGap(a.pos,b.pos,race.courseLength),dl=b.lane-a.lane;
   if(Math.abs(ds)>CONTACT_ARC||Math.abs(dl)>CONTACT_LANE)continue;
   // An elliptical craft envelope matches long, narrow hover bodies. The contact
   // normal is the gradient of the ellipse, and the impulse uses relative velocity.
   const q=(ds/CONTACT_ARC)**2+(dl/CONTACT_LANE)**2;
   if(q>=1)continue;
   let nx=ds/(CONTACT_ARC*CONTACT_ARC),ny=dl/(CONTACT_LANE*CONTACT_LANE);
   let len=Math.hypot(nx,ny);
   if(len<.00001){nx=0;ny=a.id<b.id?1:-1;len=1}
   nx/=len;ny/=len;
   const penetration=1-Math.sqrt(Math.max(0,q));
   const closing=Math.max(0,(a.speed-b.speed)*nx+(a.laneV-b.laneV)*ny);
   // Separation is primarily lateral; preserve monotonic progress / race ordering
   // and avoid pushing a player forward by an artificial collision correction.
   const sep=ny*(.16+penetration*.66);
   a.lane=clamp(a.lane-sep,-edge,edge);b.lane=clamp(b.lane+sep,-edge,edge);
   const key=a.id*6+b.id;
   if(cooldown[key]>0||a.contactCool>.01||b.contactCool>.01){
    if(closing>0){
     const lateral=ny*Math.min(.28,closing*.035);
     a.laneV=clamp(a.laneV-lateral,-23,23);b.laneV=clamp(b.laneV+lateral,-23,23);
    }
    continue;
   }
   const impulse=clamp(closing*.48+penetration*2.4,.60,13);
   a.laneV=clamp(a.laneV-ny*impulse,-23,23);b.laneV=clamp(b.laneV+ny*impulse,-23,23);
   // Longitudinal momentum transfer is partially inelastic. Both craft lose a
   // little energy on contact, so bumper-car tactics are never the fastest line.
   a.speed=clamp(a.speed-nx*impulse*.62-(.8+closing*.045),0,MAX_SPEED);
   b.speed=clamp(b.speed+nx*impulse*.46-(.8+closing*.045),0,MAX_SPEED);
   const damage=clamp(1.1+closing*.20+penetration*.80,1.0,12);
   const healthA=a.health,healthB=b.health;
   a.health=clamp(a.health-damage,0,100);b.health=clamp(b.health-damage,0,100);
   a.contactCool=b.contactCool=.34;cooldown[key]=.58;
   a.impact=Math.max(a.impact,.40);b.impact=Math.max(b.impact,.40);
   if(!a.id||!b.id){
    const playerIsA=!a.id,side=Math.sign(playerIsA?-ny:ny)||Math.sign(playerIsA?-dl:dl)||1;
    race.collisions++;event(race,'collision',{side,force:Math.max(impulse,closing),damage:playerIsA?healthA-a.health:healthB-b.health});
   }
  }
 }
}
function stepFixed(race,input,dt){
 race.frame++;
 if(race.phase==='countdown'){
  race.countdown-=dt;
  const n=Math.ceil(Math.max(0,race.countdown));
  if(n<race.previousCount&&n>0){race.previousCount=n;event(race,'count'+n)}
  if(race.countdown<=0){race.phase='race';race.previousCount=0;event(race,'go')}
  return race;
 }
 if(race.phase!=='race'||dt<=0)return race;
 const length=Track.LENGTH,laps=Track.MAX_LAPS,end=laps*length;
 const prevTime=race.time,p=race.player,prev=p.pos,racers=allRacers(race);
 const prior=race.priorPos;
 for(let i=0;i<racers.length;i++)prior[i]=racers[i].pos;
 race.time+=dt;
 for(const r of race.rivals)rivalUpdate(race,r,dt,racers);
 playerUpdate(race,input,dt);
 collisions(race,racers,dt);
 recordCrossings(race.timing,prev,p.pos,prevTime,race.time);
 // Interpolate within the same step, so a close finish never depends on update order.
 for(let i=1;i<racers.length;i++){
  const r=racers[i];
  if(!r.finishTime&&r.pos>=end){
   r.finishTime=prevTime+dt*clamp((end-prior[i])/Math.max(.000001,r.pos-prior[i]),0,1);
   r.pos=end;
  }
 }
 // Lap starts and finishes are continuous distances, not frame-count guesses.
 if(prev<0&&p.pos>=0){race.lapStarted=prevTime+dt*clamp(-prev/Math.max(.000001,p.pos-prev),0,1);race.lastSector=0}
 const oldLap=Math.floor(Math.max(0,prev)/length),lap=Math.floor(Math.max(0,p.pos)/length);
 for(let n=oldLap+1;n<=Math.min(lap,laps);n++){
  const crossing=prevTime+dt*clamp((n*length-prev)/Math.max(.000001,p.pos-prev),0,1);
  const lapTime=crossing-race.lapStarted;
  race.lapTimes.push(lapTime);race.bestLap=Math.min(race.bestLap,lapTime);race.lapStarted=crossing;
  if(n===laps){
   p.pos=end;p.finishTime=crossing;race.time=crossing;race.phase='finished';race.finished=true;race.rank=place(race);
   race.result={rank:race.rank,time:crossing,lapTimes:[...race.lapTimes],topSpeed:race.maxSpeed,
    gates:race.gates,health:p.health,collisions:race.collisions,mode:race.mode,driftTime:race.driftTime,driftMetres:race.driftMetres,timing:timingResult(race.timing)};
   event(race,race.rank===1&&race.mode==='race'?'win':'finish');
   return race;
  }
  race.lap=n+1;race.lastSector=0;event(race,'lap',{lap:race.lap,time:lapTime});
 }
 const sector=sectorAt(Math.max(0,p.pos)),si=Track.SECTORS.indexOf(sector);
 if(si!==race.lastSector){race.lastSector=si;event(race,'checkpoint',{name:sector.name,index:si})}
 race.rank=place(race);
 if(race.rank<race.previousRank)event(race,'overtake',{rank:race.rank});
 race.previousRank=race.rank;
 return race;
}
// One public update may aggregate several physics ticks after a slow render frame.
// Never let broad-phase craft collisions tunnel at 200 m/s because the renderer
// was late. Keep the original <=50ms external cap; process at <=120Hz internally.
export function stepRace(race,input={},dt=STEP_DT){
 const elapsed=clamp(finite(dt),0,.05);
 if(elapsed<=STEP_DT+1e-10)return stepFixed(race,input,Math.min(elapsed,STEP_DT));
 const steps=Math.floor((elapsed+1e-10)/STEP_DT);
 for(let i=0;i<steps&&!race.finished;i++)stepFixed(race,input,STEP_DT);
 const remainder=elapsed-steps*STEP_DT;
 if(remainder>1e-10&&!race.finished)stepFixed(race,input,remainder);
 return race;
}
export function formatTime(seconds){
 if(!Number.isFinite(seconds))return '—:——.——';
 const m=Math.floor(seconds/60),s=Math.floor(seconds%60),cs=Math.floor((seconds-Math.floor(seconds))*100);
 return String(m).padStart(2,'0')+':'+String(s).padStart(2,'0')+'.'+String(cs).padStart(2,'0');
}

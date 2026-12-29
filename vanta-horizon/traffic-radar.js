// Cockpit proximity assist based only on real physical race sleds, not minimap
// distance or ghost paths. Uses same wrapped circuit arc and contact ellipse as
// the fixed-step solver. Never feeds controls, decisions or collision logic.
import {courseGap,CONTACT_ARC,CONTACT_LANE} from './sim.js';
const NEAR_ARC=11.5,NEAR_LANE=4.65,HORIZON=.60,IMMINENT=.34;
const finite=p=>p&&Number.isFinite(p.pos)&&Number.isFinite(p.lane)&&Number.isFinite(p.speed)&&Number.isFinite(p.laneV);
// Small fixed-state packet: 0=clear, 1=near, 2=contact path; side is logical
// track left/right even when the physical phone is held sideways.
export function createTrafficRadar(){return{left:0,right:0,leftRear:false,rightRear:false,leftUntil:0,rightUntil:0,leftId:0,rightId:0}}
export function resetTrafficRadar(out){out.left=out.right=out.leftUntil=out.rightUntil=out.leftId=out.rightId=0;out.leftRear=out.rightRear=false;return out}
// Earliest root of the constant-relative-velocity ellipse intersection. The
// estimate is only a short-horizon warning; steering or traction can change it.
export function contactTime(ds,dl,dv,lv,arc=CONTACT_ARC,lane=CONTACT_LANE){
 const x=ds/arc,y=dl/lane,u=dv/arc,v=lv/lane,a=u*u+v*v,b=x*u+y*v,c=x*x+y*y-1;
 if(c<=0)return 0;
 if(a<1e-9||b>=0)return Infinity;
 const disc=b*b-a*c;if(disc<0)return Infinity;
 return (-b-Math.sqrt(disc))/a;
}
function offer(out,side,level,rear,id,time){
 const old=out[side],key=side+'Rear',idKey=side+'Id',until=side+'Until';
 // Do not let a previous direct-rear hint suppress a present side threat.
 if(level>old||level===old&&(!rear&&out[key]||out[idKey]===id)){
  out[side]=level;out[key]=rear;out[idKey]=id;out[until]=time+.12;
 }
}
export function updateTrafficRadar(out,race,enabled=true){
 if(!enabled||race?.mode!=='race'||race.phase!=='race'||!finite(race.player)||race.player.recovery>0||!Number.isFinite(race.courseLength)||race.courseLength<=0||!Number.isFinite(race.time)||race.player.speed<18||!Array.isArray(race.rivals))return resetTrafficRadar(out);
 const p=race.player,t=race.time,length=race.courseLength;
 // Separate current candidate packet from last UI result to retain a very
 // short amber hysteresis only for the *same* physically nearby live pilot.
 const oldLeft=out.left,oldRight=out.right,leftRear=out.leftRear,rightRear=out.rightRear,leftId=out.leftId,rightId=out.rightId,leftUntil=out.leftUntil,rightUntil=out.rightUntil;
 out.left=out.right=out.leftId=out.rightId=0;out.leftRear=out.rightRear=false;out.leftUntil=out.rightUntil=0;
 let retainLeft=false,retainRight=false;
 for(const r of race.rivals){
  if(!finite(r)||r.finishTime||r.recovery>0)continue;
  const ds=courseGap(p.pos,r.pos,length),dl=r.lane-p.lane;
  if(ds>6.5||ds< -45||Math.abs(dl)>8)continue; // only adjacent / rear blind zone
  const dv=r.speed-p.speed,lv=r.laneV-p.laneV;
  const relaxed=ds<7&&ds> -17&&Math.abs(dl)<5.4;
  if(relaxed&&r.id===leftId&&dl<.45)retainLeft=true;
  if(relaxed&&r.id===rightId&&dl>-.45)retainRight=true;
  const rear=ds< -3&&Math.abs(dl)<1.15;
  // A rear-centre target is not an instruction to dodge one particular way.
  // If approaching laterally from behind, classify its predicted side.
  const approach=contactTime(ds,dl,dv,lv,NEAR_ARC,NEAR_LANE),collision=contactTime(ds,dl,dv,lv);
  const closeRear=rear&&ds>= -16;
  const level=collision<=IMMINENT?2:(approach<=HORIZON||closeRear?1:0);
  if(!level)continue;
  const lead=Math.min(HORIZON,Number.isFinite(collision)?collision:approach),predict=Number.isFinite(lead)?dl+lv*lead:dl;
  const side=Math.abs(dl)>=1.15?(dl<0?'left':'right'):Math.abs(predict)>=1.15?(predict<0?'left':'right'):null;
  if(side)offer(out,side,level,false,r.id,t);
  else if(rear||ds<0){offer(out,'left',level,true,r.id,t);offer(out,'right',level,true,r.id,t)}
  // A directly ahead visible vehicle is not a side alert.
 }
 // Short severity hysteresis: if the same target is still genuinely
 // nearby, retain its recent close color for <=120ms without prolonging the
 // timer. Clear immediately if it leaves the candidate set or changes side.
 if(out.left===1&&oldLeft===2&&out.leftId===leftId&&out.leftRear===leftRear&&t<=leftUntil){out.left=2;out.leftUntil=leftUntil}
 if(out.right===1&&oldRight===2&&out.rightId===rightId&&out.rightRear===rightRear&&t<=rightUntil){out.right=2;out.rightUntil=rightUntil}
 // Never retain red when its current target has cleared. Amber can stay at most 120ms
 // while its source is still live, local and on the physical indicated side.
 if(!out.left&&oldLeft===1&&retainLeft&&t<=leftUntil){out.left=1;out.leftRear=leftRear;out.leftId=leftId;out.leftUntil=leftUntil}
 if(!out.right&&oldRight===1&&retainRight&&t<=rightUntil){out.right=1;out.rightRear=rightRear;out.rightId=rightId;out.rightUntil=rightUntil}
 return out;
}

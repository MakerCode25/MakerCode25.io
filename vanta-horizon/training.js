// Guided practice observes the same fixed-step player and circuit as a time
// trial. It never changes input, speed, health, grip, pad placement or records.
export const SCHOOL_SKILLS=Object.freeze(['STEERING','AIRBRAKE','SURGE','SURGE STRIP']);
const STEER_TIME=.24,BRAKE_TIME=.65,SURGE_TIME=.8;
export function createTraining(){
 return {stage:0,left:0,right:0,brake:0,surge:0,padStart:0,elapsed:0,finished:false};
}
export function advanceTraining(t,race,input,dt){
 if(!t||t.finished||race.phase!=='race'&&race.phase!=='finished'||!Number.isFinite(dt)||dt<=0)return false;
 const p=race.player;const before=t.stage;t.elapsed+=dt;
 switch(t.stage){
 case 0:
  if(p.speed>30){
   if(input.steer<-.28&&p.steer<-.25)t.left=Math.min(STEER_TIME,t.left+dt);
   if(input.steer>.28&&p.steer>.25)t.right=Math.min(STEER_TIME,t.right+dt);
  }
  if(t.left>=STEER_TIME-1e-7&&t.right>=STEER_TIME-1e-7)t.stage=1;
  break;
 case 1:
  if(p.brake&&input.brake&&p.speed>25)t.brake=Math.min(BRAKE_TIME,t.brake+dt);
  if(t.brake>=BRAKE_TIME-1e-7)t.stage=2;
  break;
 case 2:
  if(p.boost&&input.boost)t.surge=Math.min(SURGE_TIME,t.surge+dt);
  if(t.surge>=SURGE_TIME-1e-7){t.padStart=race.gates;t.stage=3;}
  break;
 case 3:
  if(race.gates>t.padStart){t.stage=4;t.finished=true;}
  break;
 }
 return t.stage!==before;
}
export function lessonControl(device){
 if(device==='touch'||device==='touch-right')return {steer:device==='touch-right'?'RIGHT STICK':'LEFT STICK',left:'PULL LEFT',right:'PULL RIGHT',brake:'DOWN / DIAGONAL DOWN',surge:'HOLD SURGE',intro:'Turn on your rotation lock and hold your phone sideways. The craft drives itself; steer, brake and surge.'};
 if(device==='gamepad')return {steer:'LEFT STICK / D-PAD',left:'LEFT STICK LEFT',right:'LEFT STICK RIGHT',brake:'HOLD X / LT',surge:'HOLD A / RT',intro:'The craft accelerates by itself. Use your left stick or D-pad to find the racing line.'};
 return {steer:'A / D or ← / →',left:'HOLD A / ←',right:'HOLD D / →',brake:'HOLD S / ↓',surge:'HOLD SPACE',intro:'The craft accelerates by itself. Use the keyboard to steer, brake and surge.'};
}
export function lessonView(t,device,pad){
 const controls=lessonControl(device),step=t.stage;
 if(step===0){const left=t.left>=STEER_TIME-1e-7,right=t.right>=STEER_TIME-1e-7;return{title:SCHOOL_SKILLS[0],instruction:left?controls.right:right?controls.left:controls.left+' THEN RIGHT',detail:(left?'LEFT ✓':'LEFT ○')+'   '+(right?'RIGHT ✓':'RIGHT ○'),progress:(t.left+t.right)/(2*STEER_TIME)}}
 if(step===1)return{title:SCHOOL_SKILLS[1],instruction:controls.brake,detail:'Settle the craft for tighter turns.',progress:t.brake/BRAKE_TIME};
 if(step===2)return{title:SCHOOL_SKILLS[2],instruction:controls.surge,detail:'Spend energy on the straight.',progress:t.surge/SURGE_TIME};
 if(step===3){const side=pad?.pad?.lane< -1?'LEFT':pad?.pad?.lane>1?'RIGHT':'CENTRE',dist=Number.isFinite(pad?.distance)?Math.max(0,Math.ceil(pad.distance)):null;
  return{title:SCHOOL_SKILLS[3],instruction:'STEER '+side,detail:dist===null?'Catch a glowing strip.':dist===0?'ON THE STRIP · HOLD LINE':dist+' M · LINE UP EARLY',progress:0};}
 return{title:'READY TO RACE',instruction:'ALL SKILLS VERIFIED',detail:'',progress:1};
}

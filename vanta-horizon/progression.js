// Records and medal progression are local to this browser. No network leaderboard.
export const MEDALS=['—','BRONZE','SILVER','GOLD'];
const KEY='vanta-horizon-passport-v3';
const ID=/^[a-z][a-z0-9-]{1,30}$/;
const MODES=Object.freeze(['race','trial','rookie','expert']);
export function raceRecordKey(difficulty){return difficulty==='rookie'||difficulty==='expert'?difficulty:'race'}
export function medalFor(mode,time,rank,gold){
 if(!Number.isFinite(time)||time<=0||!Number.isFinite(gold)||gold<=0)return 0;
 const timed=time<=gold?3:time<=gold*1.16?2:time<=gold*1.36?1:0;
 return mode==='trial'?timed:Math.max(timed===3&&rank<=3?3:0,rank===1?3:rank<=3?2:rank<=5?1:timed>=1?1:0);
}
export function readPassport(storage){
 const out={};
 try{storage??=globalThis.localStorage}catch{return out;}
 // A damaged new passport must not prevent independent legacy V2 records
 // from being recovered. Never rewrite/delete storage while reading.
 try{const raw=JSON.parse(storage?.getItem(KEY)||'{}');for(const [id,modes] of Object.entries(raw||{})){
  if(!ID.test(id)||!modes||typeof modes!=='object')continue;out[id]={};
  for(const mode of MODES){
   const p=modes[mode];if(!p||!Number.isFinite(p.time)||p.time<=0)continue;
   out[id][mode]={time:p.time,medal:Math.max(0,Math.min(3,p.medal|0)),rank:Math.max(1,Math.min(6,p.rank|0))};
  }
 }}catch{}
 for(const mode of ['race','trial'])try{
  const p=Number(storage?.getItem('vanta-glassline-best-'+mode));
  if(p>0&&Number.isFinite(p)&&!out.glassline?.[mode]){out.glassline??={};out.glassline[mode]={time:p,rank:6,medal:0}}
 }catch{}
 return out;
}
// Compare against the record before it is updated, at the HUD's hundredth precision.
export function pbComparison(time,previous){
 if(!Number.isFinite(time)||time<=0||!Number.isFinite(previous)||previous<=0)return {label:'RACE TIME',state:'initial'};
 const delta=time-previous,rounded=Math.round(Math.abs(delta)*100)/100;
 if(!rounded)return {label:'TIME · ≈ PB',state:'tie'};
 return {label:'TIME · '+(delta<0?'−':'+')+rounded.toFixed(2)+'s PB',state:delta<0?'gain':'loss'};
}
export function recordResult(passport,id,mode,result,gold,storage){
 const previous=passport[id]?.[mode],time=result.time,rank=result.rank||1,medal=medalFor(mode,time,rank,gold);
 if(!ID.test(id)||!MODES.includes(mode)||!Number.isFinite(time)||time<=0)return {newBest:false,medal:0,comparison:pbComparison(0,null)};
 const best=!previous||time<previous.time;
 passport[id]??={};passport[id][mode]={time:Math.min(time,previous?.time??Infinity),rank:Math.min(rank,previous?.rank??6),medal:Math.max(medal,previous?.medal??0)};
 try{storage??=globalThis.localStorage;storage?.setItem(KEY,JSON.stringify(passport))}catch{}return {newBest:best,medal,comparison:pbComparison(time,previous?.time)};
}
export function passportSummary(passport,ids,difficulty='standard'){
 const key=raceRecordKey(difficulty);
 let completed=0,gold=0,medals=0;
 for(const id of ids){const p=passport[id],m=Math.max(p?.[key]?.medal||0,p?.trial?.medal||0);if(p?.[key]||p?.trial)completed++;if(m===3)gold++;medals+=m}
 return {completed,gold,medals,total:ids.length};
}

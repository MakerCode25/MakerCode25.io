// Race-stop standings, not a simulated future finish. Only measured crossing
// timestamps before (or at) the player's result clock are treated as finishes.
export function raceStandings(course,race,crafts,pack=null){
 const result=race?.result,end=course?.length*course?.laps,clock=result?.time;
 if(result?.mode!=='race'||!Number.isFinite(clock)||clock<=0||!Number.isFinite(end)||end<=0||race.rivals?.length!==5||crafts?.length!==6||new Set(crafts).size!==6||!crafts.every(i=>Number.isInteger(i)&&i>=0&&i<6))return null;
 const rows=[{id:0,craft:crafts[0],player:true,finished:true,time:clock,remaining:0}];
 for(const [j,r] of race.rivals.entries()){
  const crossed=Number.isFinite(r.finishTime)&&r.finishTime>0&&r.finishTime<=clock;
  const measured=pack?.rivals?.find(p=>p.id===r.id)?.pos,actual=Number.isFinite(measured)?measured:r.pos;
  if(!Number.isFinite(actual))return null;
  rows.push({id:r.id,craft:crafts[j+1],player:false,finished:crossed,time:crossed?r.finishTime:null,remaining:crossed?0:Math.max(0,end-actual)});
 }
 rows.sort((a,b)=>a.finished!==b.finished?(a.finished?-1:1):a.finished?a.time-b.time||a.id-b.id:a.remaining-b.remaining||a.id-b.id);
 const winner=rows[0];
 for(const [i,r] of rows.entries()){r.rank=i+1;r.gap=r.finished?r.time-winner.time:null;}
 const player=rows.find(r=>r.player);
 // Preserve official ranking, never display contradictory inferred order.
 if(player.rank!==result.rank)return null;
 return {rows,winner,player,finishers:rows.filter(r=>r.finished).length,clock,exactPositions:!!pack};
}
export function remainingLabel(m){
 if(!Number.isFinite(m)||m<0)return '—';
 return m<1?'<1 m left':m<1000?Math.round(m)+' m left':(m/1000).toFixed(2)+' km left';
}

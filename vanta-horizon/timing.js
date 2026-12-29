// Continuous checkpoint crossings using the same race clock and swept progress as lap timing.
// Time from GO to the starting line is accounted for separately, so sector totals reconcile.
export function createTiming(course){
 const boundaries=[0];
 for(let lap=0;lap<course.laps;lap++){
  for(let i=1;i<course.sectors.length;i++)boundaries.push(lap*course.length+course.sectors[i].s);
  boundaries.push((lap+1)*course.length);
 }
 return {boundaries,times:new Float64Array(boundaries.length),next:0,sectorCount:course.sectors.length,lapCount:course.laps};
}
export function recordCrossings(timing,previous,position,fromTime,toTime){
 if(position<=previous||timing.next>=timing.boundaries.length)return;
 while(timing.next<timing.boundaries.length&&position>=timing.boundaries[timing.next]){
  const boundary=timing.boundaries[timing.next];
  if(boundary<previous)return; // Never fabricate a skipped crossing.
  const fraction=(boundary-previous)/(position-previous);
  timing.times[timing.next++]=fromTime+(toTime-fromTime)*fraction;
 }
}
export function timingResult(timing){
 if(timing.next!==timing.boundaries.length)return null;
 const laps=[];
 for(let l=0;l<timing.lapCount;l++){
  const start=l*timing.sectorCount,segments=[];
  for(let i=0;i<timing.sectorCount;i++)segments.push(timing.times[start+i+1]-timing.times[start+i]);
  laps.push({time:timing.times[start+timing.sectorCount]-timing.times[start],segments});
 }
 const ideal=laps[0].segments.reduce((sum,_,i)=>sum+Math.min(...laps.map(l=>l.segments[i])),0);
 return {launch:timing.times[0],laps,ideal,total:timing.times.at(-1)};
}

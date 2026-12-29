// A local ten-stage world tour. Score is based solely on the player's verified finish rank.
export const TOUR_POINTS=Object.freeze([10,7,5,3,2,1]);
export const TOUR_COURSES=Object.freeze(['glassline','tideline','dunefall','ironworks','nocturne','frostline','caldera','stratos','abyss','orbital']);
const KEY='vanta-horizon-tour-v3';
export function newTour(){return {rounds:[]}}
export function readTour(storage){
 try{storage??=globalThis.localStorage;const raw=JSON.parse(storage?.getItem(KEY)||'null');if(!raw||!Array.isArray(raw.rounds)||raw.rounds.length>TOUR_COURSES.length)return newTour();
 const rounds=[];for(let i=0;i<raw.rounds.length;i++){const r=raw.rounds[i];if(!r||r.id!==TOUR_COURSES[i]||!Number.isInteger(r.rank)||r.rank<1||r.rank>6||!Number.isFinite(r.time)||r.time<=0)break;
 rounds.push({id:r.id,rank:r.rank,time:r.time,points:TOUR_POINTS[r.rank-1]})}return {rounds}
 }catch{return newTour()}
}
export function tourSummary(t){
 const rounds=t.rounds||[],completed=rounds.length,points=rounds.reduce((sum,r)=>sum+r.points,0),wins=rounds.filter(r=>r.rank===1).length;
 return {completed,points,wins,remaining:TOUR_COURSES.length-completed,next:TOUR_COURSES[completed]||null,trophy:completed===TOUR_COURSES.length?(points>=86?'WORLD CHAMPION':points>=66?'ELITE PILOT':points>=45?'TOUR MEDALIST':'FINISHER'):null}
}
export function finishTourRound(t,id,result,storage){
 const expected=tourSummary(t).next;
 if((result.difficulty&&result.difficulty!=='standard')||id!==expected||!Number.isFinite(result.time)||result.time<=0||!Number.isInteger(result.rank)||result.rank<1||result.rank>6)return false;
 t.rounds.push({id,rank:result.rank,time:result.time,points:TOUR_POINTS[result.rank-1]});try{storage??=globalThis.localStorage;storage?.setItem(KEY,JSON.stringify(t))}catch{}return true;
}
export function resetTour(storage){const t=newTour();try{storage??=globalThis.localStorage;storage?.setItem(KEY,JSON.stringify(t))}catch{}return t}

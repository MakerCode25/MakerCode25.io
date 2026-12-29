// Visual counterpart of the deterministic physical zones. The simulation does
// not read these values: visibility is a hint, never an unannounced penalty.
import {clamp} from './course.js';
export function environmentResponse(id,conditions,out={}){
 const c=conditions||{},s=clamp(Number(c.strength)||0,0,1),w=clamp(Number(c.wind)||0,-5.35,5.35),label=c.label||'';
 out.fog=1;out.particles=1;out.wind=w;out.gust=0;out.heat=0;
 if(id==='nocturne'){
  if(label==='SHELTERED GLASS DECK'){out.particles=1-.70*s;out.fog=1-.05*s}
  else if(label==='WET FLYOVER'||label==='RAIN-SLICK CHICANE'){out.particles=1+.55*s;out.fog=1+.07*s}
 }else if(id==='frostline'){
  if(label==='WHITEOUT CROSSWIND'){out.particles=1+.50*s;out.fog=1+.19*s}
 }else if(id==='tideline'){
  out.gust=Math.abs(w)/5.35;out.fog=1+.045*out.gust;
 }else if(id==='dunefall'){
  out.particles=1+(label==='AIRBORNE SAND'?.85:.60)*s;out.fog=1+(label==='AIRBORNE SAND'?.18:.10)*s;
 }else if(id==='caldera'){
  out.heat=(label==='THERMAL PLUME'?1:label==='HOT ENGINE ZONE'?.60:0)*s;out.gust=Math.max(out.heat,Math.abs(w)/5.35);out.fog=1+.10*out.heat;
 }else if(id==='glassline'){
  out.gust=Math.abs(w)/5.35;out.fog=1+.035*out.gust;
 }else if(id==='stratos'){
  out.gust=Math.abs(w)/5.35;if(label==='THIN AIR FREEFALL')out.fog=1-.10*s;
 }else if(id==='abyss'){
  if(label==='DAMP LAKE DECK'){out.particles=1+.20*s;out.fog=1+.045*s}
 }
 return out;
}

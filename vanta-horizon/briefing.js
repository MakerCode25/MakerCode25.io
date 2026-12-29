// Driver briefing is derived from the live race geometry and solver conditions.
import {getCourse,clamp,mix,wrap} from './course.js';
import {courseConditions,MAX_SPEED} from './sim.js';
import {turnAdvice,cornerPaceProfile} from './advisor.js';
const PALETTE=['#ffb969','#7ae6ed','#bba4ff'];
const pct=n=>Math.round((n-1)*100);
const signed=n=>(n>0?'+':'')+n+'%';
export function sampleCourse(c,f){
 const d=wrap(f,1)*c.sectionCount,i=Math.floor(d),a=c.route[i],b=c.route[(i+1)%c.sectionCount],t=d-i;
 return {x:mix(a.x,b.x,t),y:mix(a.y,b.y,t),z:mix(a.z,b.z,t),ty:mix(a.ty,b.ty,t)};
}
export function buildBriefing(id){
 const c=getCourse(id);if(!c)throw Error('Unknown circuit '+id);
 const low=Math.min(...c.route.map(p=>p.y)),high=Math.max(...c.route.map(p=>p.y));
 let climb=0,grade=0;
 for(let i=0;i<c.route.length;i++){
  const a=c.route[i],b=c.route[(i+1)%c.route.length];climb+=Math.max(0,b.y-a.y);
  grade=Math.max(grade,100*Math.abs(a.ty)/Math.max(.01,Math.hypot(a.tx,a.tz)));
 }
 const zones=courseConditions(id).map((z,i)=>{
  const k=z.coeff,effects=[];
  if(k.grip&&k.grip!==1)effects.push('GRIP '+signed(pct(k.grip)));
  if(k.brake&&k.brake!==1)effects.push('BRAKE '+signed(pct(k.brake)));
  if(k.wind)effects.push('CROSSWIND '+(k.wind>0?'→':'←'));
  if(k.drag&&k.drag!==1)effects.push('DRAG '+signed(pct(k.drag)));
  if(k.boostCost&&k.boostCost!==1)effects.push('SURGE COST '+signed(pct(k.boostCost)));
  if(k.gravity&&k.gravity!==1)effects.push('VERTICAL GRAVITY '+Math.round(k.gravity*100)+'%');
  const advice=k.grip<.96?'Airbrake before the bend.':k.wind?'Correct gradually into the wind.':k.boostCost>1?'Save surge for the exit.':k.gravity<.7?'Keep steering inputs smooth.':k.grip>1?'Use the extra traction on corner exit.':'Keep a clean line.';
  return {...z,color:PALETTE[i%PALETTE.length],effects,advice};
 });
 return {id,course:c,low,high,climb,grade,zones,base:c.physics??{},padCount:c.pads.length,lapDistance:c.length};
}
const fmt=n=>n.toFixed(2);
const line=(ps)=>ps.map((p,i)=>(i?'L':'M')+fmt(p[0])+','+fmt(p[1])).join(' ');
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// Survey the same human-only HUD advisor at full surge, including lookahead,
// braking distance, banking and real local grip. This maps where a player
// would get an airbrake warning, not a measured or imposed speed limit.
const PACE_CLASSES=['brake','bend','open'];
const PACE_COLORS={brake:'#ff9866',bend:'#ffd78d',open:'#6de2db'};
export function buildPaceIntelligence(id){
 const c=getCourse(id);if(!c)return null;
 const pace=cornerPaceProfile(id,240),classes=pace.targets.map((_,i)=>{
  const a=turnAdvice({pos:(i+.5)*c.length/pace.count,speed:MAX_SPEED},id);
  return a?.severity==='brake'?'brake':a?'bend':'open';
 });
 const counts=Object.fromEntries(PACE_CLASSES.map(k=>[k,classes.filter(v=>v===k).length]));
 return {classes,counts,count:pace.count,maxKmh:Math.round(MAX_SPEED*3.6),minKmh:Math.floor(Math.min(...pace.targets)*3.6/10)*10};
}
export function mapSVG(b,layer='zones'){
 const c=b.course,points=Array.from({length:241},(_,i)=>sampleCourse(c,i/240));
 const xs=points.map(p=>p.x),zs=points.map(p=>p.z),minX=Math.min(...xs),maxX=Math.max(...xs),minZ=Math.min(...zs),maxZ=Math.max(...zs);
 const scale=Math.min(350/Math.max(1,maxX-minX),166/Math.max(1,maxZ-minZ)),cx=(minX+maxX)/2,cz=(minZ+maxZ)/2;
 const plane=p=>[200+(p.x-cx)*scale,104+(p.z-cz)*scale],base=line(points.map(plane));
 let markup='<svg viewBox="0 0 400 208" class="brief-map-svg" role="img" aria-label="'+esc(c.name)+(layer==='pace'?' full surge estimated brake approach map':' actual course outline and zone positions')+'">';
 markup+='<defs><pattern id="brief-grid" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" fill="none" stroke="#47667a" stroke-opacity=".19" stroke-width=".6"/></pattern></defs><rect x="0" y="0" width="400" height="208" fill="url(#brief-grid)"/>';
 markup+='<path d="'+base+'" stroke="#020811" stroke-width="10" fill="none" stroke-linejoin="round"/><path d="'+base+'" stroke="#728b9d" stroke-width="3.5" fill="none" stroke-linejoin="round"/>';
 if(layer==='pace'){
  const intel=b.pace??buildPaceIntelligence(c.id),coords=points.map(plane);
  for(const kind of PACE_CLASSES){
   let path='',running=false;
   for(let i=0;i<intel.count;i++){
    if(intel.classes[i]!==kind){running=false;continue}
    if(!running){path+='M'+fmt(coords[i][0])+','+fmt(coords[i][1]);running=true;}
    path+=' L'+fmt(coords[i+1][0])+','+fmt(coords[i+1][1]);
   }
   if(path)markup+='<path data-pace="'+kind+'" d="'+path+'" stroke="'+PACE_COLORS[kind]+'" stroke-width="5" fill="none" stroke-linejoin="round" stroke-linecap="butt"><title>'+({brake:'Approximate brake approach at full surge',bend:'Bend ahead at full surge',open:'No turn warning at full surge'}[kind])+'</title></path>';
  }
 }else for(const z of b.zones){
  const pts=Array.from({length:51},(_,i)=>plane(sampleCourse(c,z.start+(z.end-z.start)*i/50)));
  markup+='<path d="'+line(pts)+'" stroke="'+z.color+'" stroke-width="5" fill="none" stroke-linejoin="round" stroke-linecap="round"/>';
 }
 // Cyan dots are the actual pad centre positions; numbered sector markers are in traversal order.
 for(const p of c.pads){const q=plane(sampleCourse(c,(p.s+p.len*.5)/c.length));markup+='<circle cx="'+fmt(q[0])+'" cy="'+fmt(q[1])+'" r="2.8" fill="#92faff" stroke="#071421" stroke-width="1"><title>Surge pad at '+(p.s/1000).toFixed(2)+' km</title></circle>'}
 c.sectors.forEach((s,i)=>{
  const p=plane(sampleCourse(c,s.s/c.length)),x=fmt(p[0]),y=fmt(p[1]);
  markup+='<circle cx="'+x+'" cy="'+y+'" r="6.7" fill="#0a1725" stroke="#dae9f2" stroke-width="1.2"/><text x="'+x+'" y="'+fmt(p[1]+3.1)+'" text-anchor="middle" fill="#f3f7fa" font-size="8.4" font-weight="800">'+(i+1)+'</text>';
 });
 const p=plane(sampleCourse(c,0)),p2=plane(sampleCourse(c,.007)),dx=p2[0]-p[0],dy=p2[1]-p[1],m=Math.hypot(dx,dy)||1;
 const x=p[0]+dx/m*12,y=p[1]+dy/m*12;
 markup+='<path d="M'+fmt(x-dx/m*4-dy/m*4)+' '+fmt(y-dy/m*4+dx/m*4)+' L'+fmt(x+dx/m*4)+' '+fmt(y+dy/m*4)+' L'+fmt(x-dx/m*4+dy/m*4)+' '+fmt(y-dy/m*4-dx/m*4)+'" fill="none" stroke="#fff" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>';
 return markup+'<text x="8" y="197" fill="#8ba5b6" font-size="8" font-weight="700">'+(layer==='pace'?'FULL SURGE GUIDE · APPROXIMATE':'PLAN VIEW · RELATIVE SCALE')+'</text></svg>';
}
export function elevationSVG(b){
 const c=b.course,x0=42,x1=390,y0=10,y1=78,dy=Math.max(1,b.high-b.low);
 const y=h=>y1-(h-b.low)/dy*(y1-y0),x=f=>x0+(x1-x0)*f;
 const pts=Array.from({length:181},(_,i)=>[x(i/180),y(sampleCourse(c,i/180).y)]);
 let s='<svg class="brief-elevation-svg" viewBox="0 0 400 97" role="img" aria-label="Actual course elevation profile, '+Math.round(b.low)+' to '+Math.round(b.high)+' game metres">';
 for(const z of b.zones){s+='<rect x="'+fmt(x(z.start))+'" y="'+y0+'" width="'+fmt(x(z.end)-x(z.start))+'" height="'+(y1-y0)+'" fill="'+z.color+'" opacity=".12"/>'}
 for(const f of [0,.5,1]){const yy=y(b.low+dy*f);s+='<path d="M'+x0+' '+fmt(yy)+'H'+x1+'" stroke="#3b576c" stroke-width=".7" stroke-dasharray="3 3"/><text x="37" y="'+fmt(yy+3)+'" fill="#a9becb" font-size="8" text-anchor="end">'+Math.round(b.low+dy*f)+'m</text>'}
 for(const q of c.sectors){const xx=x(q.s/c.length);s+='<path d="M'+fmt(xx)+' '+y0+'V'+y1+'" stroke="#637788" stroke-opacity=".4" stroke-width=".7"/>'}
 s+='<path d="'+line(pts)+' L'+x1+','+y1+' L'+x0+','+y1+' Z" fill="#5c91ba" fill-opacity=".15"/><path d="'+line(pts)+'" stroke="#ace6ff" stroke-width="1.9" fill="none"/>';
 for(const f of [0,.5,1])s+='<text x="'+fmt(x(f))+'" y="91" font-size="8.5" fill="#a9becb" text-anchor="'+(f===0?'start':f===1?'end':'middle')+'">'+(c.length*f/1000).toFixed(f===0?0:1)+' km</text>';
 return s+'</svg>';
}

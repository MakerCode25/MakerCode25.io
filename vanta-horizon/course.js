import {EXTRA_COURSES as a} from './courses-extra-a.js';
import {EXTRA_COURSES as b} from './courses-extra-b.js';
import {EXTRA_COURSES as c} from './courses-extra-c.js';
const defs=[{
 id:'glassline',name:'GLASSLINE',theme:'glassline',location:'BASALT CANYON / AMBER DUSK',difficulty:'BALANCED',description:'Race through basalt canyons, crystalline salt flats and monumental transit gates.',sky:'horizon.webp',previewFraction:.55,color:'#ffb24d',accent:'#6ee8ff',halfWidth:8.2,laps:2,bankScale:27,bankLimit:.27,physics:{grip:1,brake:1,boost:1,centrifugal:1},
 points:[
  [-236,24,120], [-244,25,-82], [-208,33,-320], [-68,49,-476],
  [120,59,-526],[312,56,-464],[480,45,-351],[553,39,-171],
  [470,29,-5],[294,25,69],[210,21,233],[345,27,374],
  [477,41,504],[447,51,676],[273,55,779],[40,46,742],
  [-143,35,606],[-236,42,438],[-250,31,267]
],
 pads:[[.067,-1,25],[.144,1,25],[.247,0,28],[.344,-1,25],[.448,1,28],[.551,-1,25],[.662,0,28],[.762,1,25],[.855,-1,25],[.942,0,26]],
 sectors:[[0,'LAUNCH DECK','DECK'],[.205,'BASALT RISE','RISE'],[.408,'THE SALT MIRROR','MIRROR'],[.615,'MONOLITH REACH','REACH'],[.805,'NIGHTFALL PASS','PASS']]
 },{
 id:'nocturne',name:'NOCTURNE',theme:'nocturne',location:'NEON METRO / MIDNIGHT',difficulty:'TECHNICAL',
 description:'Carve neon-lit flyovers above a sleeping megacity. Tight chicanes reward airbrake control.',
 sky:'nocturne.webp',previewFraction:.36,color:'#f59df9',accent:'#63efff',halfWidth:8.6,laps:2,bankScale:30,bankLimit:.32,
 physics:{grip:.89,brake:.94,boost:1,centrifugal:1.08},
 points:[[-310,42,220],[-315,44,-10],[-285,48,-220],[-120,60,-390],[90,76,-410],[225,78,-345],[259,73,-208],[145,66,-120],[40,59,-45],[55,52,105],[235,43,135],[410,48,75],[580,63,128],[638,80,305],[546,82,470],[345,69,493],[230,55,580],[105,49,695],[-110,52,683],[-277,58,550],[-335,50,380]],
 pads:[[.062,1,26],[.135,0,24],[.228,-1,26],[.304,1,25],[.402,-1,25],[.482,0,28],[.602,1,28],[.697,-1,25],[.798,0,28],[.891,1,26],[.966,-1,25]],
 sectors:[[0,'METRO GATE','GATE'],[.173,'SKYLINE SWITCHBACK','SWITCH'],[.342,'NEON CHICANE','CHICANE'],[.526,'GLASS DISTRICT','GLASS'],[.718,'MIDNIGHT LOOP','LOOP'],[.884,'REACTOR AVENUE','REACTOR']]
 },{
 id:'frostline',name:'FROSTLINE',theme:'frostline',location:'GLACIER RIDGE / AURORA',difficulty:'LOW GRIP',
 description:'Climb above the aurora-lit glacier, sweep through crystal arches and brake early on ice.',
 sky:'frostline.webp',previewFraction:.55,color:'#a4f4ff',accent:'#bca6ff',halfWidth:9,laps:2,bankScale:22,bankLimit:.25,
 physics:{grip:.79,brake:.88,boost:1,centrifugal:1.10},
 points:[[-420,82,180],[-455,88,-95],[-370,112,-350],[-140,135,-520],[110,149,-565],[380,137,-500],[570,108,-270],[560,104,-35],[420,112,155],[225,133,205],[100,157,330],[175,173,480],[390,163,520],[580,137,640],[575,115,835],[380,102,985],[80,90,955],[-220,86,810],[-390,90,555],[-470,88,320]],
 pads:[[.055,-1,29],[.133,0,30],[.222,1,29],[.304,0,29],[.386,-1,29],[.472,1,29],[.559,0,31],[.637,-1,30],[.725,1,30],[.813,0,30],[.898,-1,29],[.966,1,29]],
 sectors:[[0,'AURORA STATION','STATION'],[.159,'WHITEOUT RIDGE','RIDGE'],[.324,'CRYSTAL DESCENT','DESCENT'],[.488,'GLACIER SWITCHBACK','SWITCH'],[.663,'ICEBRIDGE','BRIDGE'],[.829,'POLAR SPAN','SPAN']]
 },...a,...b,...c];
export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export const mix=(a,b,t)=>a+(b-a)*t;
export const wrap=(x,n)=>((x%n)+n)%n;
export const smoothstep=(a,b,x)=>{let t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)};
const mag=(x,y,z)=>Math.hypot(x,y,z);
function cat(p0,p1,p2,p3,t){
 const t2=t*t,t3=t2*t;
 return .5*((2*p1)+(-p0+p2)*t+(2*p0-5*p1+4*p2-p3)*t2+(-p0+3*p1-3*p2+p3)*t3);
}
function pointAt(t,points){
 t=wrap(t,points.length);const i=Math.floor(t),u=t-i;
 let a=points[wrap(i-1,points.length)],b=points[i],c=points[(i+1)%points.length],d=points[(i+2)%points.length];
 return [cat(a[0],b[0],c[0],d[0],u),cat(a[1],b[1],c[1],d[1],u),cat(a[2],b[2],c[2],d[2],u)];
}
function compile(meta){
const points=meta.points; const raw=[];let distance=0,last=null;
for(let i=0;i<=points.length*180;i++){
 const p=pointAt(i/180,points);
 if(last)distance+=mag(p[0]-last[0],p[1]-last[1],p[2]-last[2]);
 raw.push({x:p[0],y:p[1],z:p[2],s:distance});
 last=p;
}
const LENGTH=distance;
const count=Math.ceil(LENGTH/2.5), step=LENGTH/count;


const course=[];
let hi=1;
for(let i=0;i<count;i++){
 const s=i*step;while(raw[hi].s<s&&hi<raw.length-1)hi++;
 const a=raw[hi-1],b=raw[hi],t=(s-a.s)/(b.s-a.s||1);
 course.push({x:mix(a.x,b.x,t),y:mix(a.y,b.y,t),z:mix(a.z,b.z,t),s});
}
for(let i=0;i<count;i++){
 const a=course[wrap(i-1,count)],b=course[wrap(i+1,count)],p=course[i];
 let tx=b.x-a.x,ty=b.y-a.y,tz=b.z-a.z,m=mag(tx,ty,tz);p.tx=tx/m;p.ty=ty/m;p.tz=tz/m;
 const rm=Math.hypot(p.tx,p.tz);p.rx=-p.tz/rm;p.ry=0;p.rz=p.tx/rm;
 p.ux=p.ry*p.tz-p.rz*p.ty; p.uy=p.rz*p.tx-p.rx*p.tz;p.uz=p.rx*p.ty-p.ry*p.tx;
 // right cross forward yields a positive-Y normal for this frame.
}
for(let i=0;i<count;i++){
 const p=course[i],a=course[wrap(i-3,count)],b=course[wrap(i+3,count)];
 p.k=((b.tx-a.tx)*p.rx+(b.tz-a.tz)*p.rz)/(6*step);
 // Banking raises the outside rail on turns. Positive right curvature = bank down right.
 p.bank=clamp(-p.k*meta.bankScale,-meta.bankLimit,meta.bankLimit);
 const c=Math.cos(p.bank),s=Math.sin(p.bank),rx=p.rx*c+p.ux*s,ry=p.ry*c+p.uy*s,rz=p.rz*c+p.uz*s;
 const ux=p.ux*c-p.rx*s,uy=p.uy*c-p.ry*s,uz=p.uz*c-p.rz*s;
 p.rx=rx;p.ry=ry;p.rz=rz;p.ux=ux;p.uy=uy;p.uz=uz;
}

return {...meta,length:LENGTH,sectionCount:count,step,route:course,pads:meta.pads.map(([f,l,len])=>({s:LENGTH*f,lane:l*4.4*meta.halfWidth/8.2,len})),sectors:meta.sectors.map(([f,name,short])=>({s:f*LENGTH,name,short}))};
}
export const COURSES=defs.map(compile);
let active;
export let LENGTH, HALF_WIDTH, MAX_LAPS, POINTS, SECTION_COUNT, STEP, course,PADS,SECTORS;
export function getCourse(id){return id===undefined?active:COURSES.find(x=>x.id===id)}
export function setCourse(id){
 const data=getCourse(id);if(!data)throw Error('Unknown circuit '+id);
 active=data;LENGTH=data.length;HALF_WIDTH=data.halfWidth;MAX_LAPS=data.laps;POINTS=data.points;SECTION_COUNT=data.sectionCount;STEP=data.step;course=data.route;PADS=data.pads;SECTORS=data.sectors;return data;
}
setCourse('glassline');
// Hot native geometry sampler: same points, interpolation, insertion order
// and seam logic, with direct monomorphic field accesses (no dynamic key loop).
export function sample(s,out={}){
 const wrapped=wrap(s,LENGTH),d=wrapped/STEP,i=Math.floor(d),a=course[i%SECTION_COUNT],b=course[(i+1)%SECTION_COUNT],t=d-i;
 out.x=mix(a.x,b.x,t);out.y=mix(a.y,b.y,t);out.z=mix(a.z,b.z,t);
 out.tx=mix(a.tx,b.tx,t);out.ty=mix(a.ty,b.ty,t);out.tz=mix(a.tz,b.tz,t);
 out.rx=mix(a.rx,b.rx,t);out.ry=mix(a.ry,b.ry,t);out.rz=mix(a.rz,b.rz,t);
 out.ux=mix(a.ux,b.ux,t);out.uy=mix(a.uy,b.uy,t);out.uz=mix(a.uz,b.uz,t);
 out.k=mix(a.k,b.k,t);out.bank=mix(a.bank,b.bank,t);out.s=wrapped;return out;
}
// Planar projection for the HUD minimap only, exact x/z from the same sample.
export function samplePlanar(s,out={}){
 const d=wrap(s,LENGTH)/STEP,i=Math.floor(d),a=course[i%SECTION_COUNT],b=course[(i+1)%SECTION_COUNT],t=d-i;
 out.x=mix(a.x,b.x,t);out.z=mix(a.z,b.z,t);return out;
}
export function offsetAt(s,lateral=0,height=0,out={}){
 sample(s,out);out.x+=out.rx*lateral+out.ux*height;out.y+=out.ry*lateral+out.uy*height;out.z+=out.rz*lateral+out.uz*height;
 return out;
}
export function sectorAt(s){
 let d=wrap(s,LENGTH),last=SECTORS[0];for(const sec of SECTORS){if(d<sec.s)break;last=sec;}return last;
}
export function nextPad(s){
 const d=wrap(s,LENGTH);let lo=0,hi=PADS.length;
 // Same first pad whose end strictly exceeds wrapped position. Authored
 // intervals are sorted; post-pad exactly at the trailing edge selects next.
 while(lo<hi){const m=(lo+hi)>>1,p=PADS[m];if(p.s+p.len<=d)lo=m+1;else hi=m}
 if(lo<PADS.length){const pad=PADS[lo];return {pad,distance:pad.s-d,index:lo}}
 return {pad:PADS[0],distance:LENGTH-d+PADS[0].s,index:0};
}
export function minimapPoints(n=120,id){const q=getCourse(id)||active;return Array.from({length:n},(_,i)=>q.route[Math.floor(q.sectionCount*i/n)])}

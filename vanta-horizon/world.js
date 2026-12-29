import {addAirbrakes,createCraftMotion,updateCraftMotion} from './craft-motion.js';
import * as THREE from './three.module.js';
import {environmentResponse} from './environment-fx.js';
import {loadTrackTexture} from './asset-load.js';
import {course,LENGTH,HALF_WIDTH,STEP,SECTION_COUNT,PADS,SECTORS,getCourse,sample,offsetAt,wrap,clamp,mix,smoothstep} from './course.js';
import {RACERS,MAX_SPEED} from './sim.js';
import {buildExtraEnvironment as buildExtraA} from './world-extra-a.js';
import {buildExtraEnvironment as buildExtraB} from './world-extra-b.js';
import {buildExtraEnvironment as buildExtraC} from './world-extra-c.js';
const TAU=Math.PI*2;
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const C=x=>new THREE.Color(x);
const rng=(seed=1)=>()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
const noise=(x,z)=>Math.sin(x*.027+z*.018)*.47+Math.sin(x*.011-z*.023+2.6)*.29+Math.sin(x*.067+z*.042-1.1)*.16+Math.sin(x*.13-z*.087)*.08;
const mat=(color,metalness=.2,roughness=.72,extra={})=>new THREE.MeshStandardMaterial({color,metalness,roughness,...extra});
const basic=(color,extra={})=>new THREE.MeshBasicMaterial({color,...extra});
const emissive=(color,power=1)=>mat(color,.2,.5,{emissive:color,emissiveIntensity:power});
const qFromSample=s=>{
 const r=V(s.rx,s.ry,s.rz).normalize(),t=V(s.tx,s.ty,s.tz).normalize(),u=V(s.ux,s.uy,s.uz).normalize();
 return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(r,u,t.negate()));
};
function trackPoint(s,x,y){const p=offsetAt(s,x,y,{});return V(p.x,p.y,p.z)}
function worldOffset(p,x,y,z){return V(p.x+p.rx*x+p.ux*y-p.tx*z,p.y+p.ry*x+p.uy*y-p.ty*z,p.z+p.rz*x+p.uz*y-p.tz*z);}
function meshAt(geo,material,pos,quat,scale,group){const m=new THREE.Mesh(geo,material);if(pos)m.position.copy(pos);if(quat)m.quaternion.copy(quat);if(scale)m.scale.copy(scale);group?.add(m);return m;}
function canvasTexture(width,height,draw){
 const cvs=document.createElement('canvas');cvs.width=width;cvs.height=height;const ctx=cvs.getContext('2d');draw(ctx,width,height);
 const t=new THREE.CanvasTexture(cvs);t.colorSpace=THREE.SRGBColorSpace;return t;
}
function roadTexture(){
 const r=rng(713);
 const t=canvasTexture(256,256,(ctx,w,h)=>{
  let d=ctx.createImageData(w,h);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const p=(y*w+x)*4,grain=(r()-.5)*34;
   const streak=Math.sin(x*.4)*2.2+Math.sin(x*.13)*4;
   const joint=(y===0||y===255)?-48:(y===1||y===254)?-24:0;
   let v=133+grain+streak+joint;
   d.data[p]=v;d.data[p+1]=v+3;d.data[p+2]=v+9;d.data[p+3]=255;
  }
  ctx.putImageData(d,0,0);
  ctx.strokeStyle='rgba(20,30,40,.20)';ctx.lineWidth=1;
  for(let x of [6,126,250]){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,256);ctx.stroke()}
  ctx.strokeStyle='rgba(160,170,178,.13)';
  for(let i=0;i<180;i++){const x=r()*w,y=r()*h,l=r()*8+1;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x,y+l);ctx.stroke()}
 });
 t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=4;return t;
}
function materialMaps(name,mobile,repeats=[1,1],loadOptions){
 const out={};
 for(const kind of (mobile?['color']:['color','normal','roughness'])){
  const t=loadTrackTexture('assets/materials/'+name+'-'+kind+'.webp',loadOptions);t.wrapS=t.wrapT=THREE.RepeatWrapping;
  t.repeat.set(...repeats); t.anisotropy=mobile?2:6;
  if(kind==='color'){t.colorSpace=THREE.SRGBColorSpace;out.map=t}
  else if(kind==='normal'){out.normalMap=t;out.normalScale=new THREE.Vector2(.75,.75)}
  else out.roughnessMap=t;
 }
 return out;
}
// Reuse decoded image sources when just UV repeat differs. Three's WebGL
// texture cache keys source and sampler state (not the per-material UV matrix),
// so clones retain independent repeat transforms without a duplicate upload.
function repeatedMaps(maps,repeats){
 const out={};
 for(const [name,value] of Object.entries(maps)){
  if(value?.isTexture){const tex=value.clone();tex.repeat.set(...repeats);out[name]=tex}
  else if(value?.clone)out[name]=value.clone();else out[name]=value;
 }
 return out;
}
function glowTexture(color='#6ceaff'){
 const t=canvasTexture(96,96,(ctx,w,h)=>{
  const g=ctx.createRadialGradient(w/2,h/2,0,w/2,h/2,w/2);
  g.addColorStop(0,'rgba(235,255,255,.96)');g.addColorStop(.12,color);
  g.addColorStop(.27,'rgba(66,200,255,.55)');g.addColorStop(.57,'rgba(32,125,255,.14)');g.addColorStop(1,'rgba(10,45,255,0)');
  ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
 });return t;
}
function exhaustTexture(){
 return canvasTexture(128,256,(ctx,w,h)=>{
  const d=ctx.createImageData(w,h);const cx=w/2;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const t=y/(h-1),width=w*(.11+.31*t),xx=(x-cx)/width;
   const alpha=Math.exp(-xx*xx*4)*(1-t)**1.65*Math.min(1,t*8)*(0.89+.11*Math.sin(t*60));
   const p=(y*w+x)*4;d.data[p]=190+65*(1-t);d.data[p+1]=235;d.data[p+2]=255;d.data[p+3]=Math.max(0,Math.min(255,alpha*255));
  }
  ctx.putImageData(d,0,0);
 });
}
function shadowTexture(){
 return canvasTexture(128,128,(ctx,w,h)=>{
  let g=ctx.createRadialGradient(w/2,h/2,2,w/2,h/2,w/2);g.addColorStop(0,'rgba(0,0,0,.92)');g.addColorStop(.42,'rgba(0,0,0,.58)');g.addColorStop(1,'rgba(0,0,0,0)');
  ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
 });
}
function ribbonGeometry(s0,s1,l,r,h=0,yRight=h,segment=STEP){
 const n=Math.max(1,Math.ceil((s1-s0)/segment)),positions=[],uvs=[],indices=[];
 for(let i=0;i<=n;i++){
  const s=mix(s0,s1,i/n);let a=offsetAt(s,l,h,{}),b=offsetAt(s,r,yRight,{});
  positions.push(a.x,a.y,a.z,b.x,b.y,b.z);uvs.push(0,s/19,1,s/19);
  if(i<n){let k=i*2;indices.push(k,k+1,k+2,k+1,k+3,k+2)}
 }
 let g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));g.setIndex(indices);g.computeVertexNormals();return g;
}
function addRibbon(scene,material,l,r,h=0,yRight=h,s0=0,s1=LENGTH,segment=STEP){
 const m=new THREE.Mesh(ribbonGeometry(s0,s1,l,r,h,yRight,segment),material);m.userData.staticTrackBatch=true;scene.add(m);return m;
}
function shapeGeo(){
 const positions=[],indices=[];
 return {positions,indices,tri(a,b,c){let i=positions.length/3;for(const v of [a,b,c])positions.push(v.x,v.y,v.z);indices.push(i,i+1,i+2)},
 quad(a,b,c,d){this.tri(a,b,c);this.tri(a,c,d)},build(){
  let g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setIndex(indices);g.computeVertexNormals();return g;
 }};
}
function flatShapes(scene,material,fill){let g=shapeGeo();fill(g);let m=new THREE.Mesh(g.build(),material);m.userData.staticTrackBatch=true;scene.add(m);return m;}
// Each circuit has a functionally readable but materially and geometrically different
// deck cross-section, roadside hardware, surface graphics and sector portal family.
const TRACK_STYLES={
 glassline:{edge:'classic',gate:'classic',lamp:'classic',mark:'lanes',rail:0x526675,side:0x435363,markColor:0x92a1ac,light:.48},
 nocturne:{edge:'neon',gate:'metro',lamp:'metro',mark:'metro',rail:0x1b2943,side:0x354968,markColor:0xa6c1e5,light:.55},
 frostline:{edge:'glacier',gate:'arc',lamp:'snow',mark:'traction',rail:0xc0e5ef,side:0x7099ac,markColor:0x354e69,light:.66},
 tideline:{edge:'coast',gate:'bridge',lamp:'coast',mark:'coast',rail:0xdde8e8,side:0x839da2,markColor:0xfcf5df,light:.80},
 caldera:{edge:'thermal',gate:'forge',lamp:'thermal',mark:'thermal',rail:0x3c3a40,side:0x483335,markColor:0xeab079,light:.69},
 stratos:{edge:'sky',gate:'octagon',lamp:'sky',mark:'runway',rail:0xd8e1ef,side:0x859db6,markColor:0x425c82,light:.42},
 ironworks:{edge:'industrial',gate:'gantry',lamp:'factory',mark:'factory',rail:0x607071,side:0x41474d,markColor:0xe6c66f,light:.90},
 dunefall:{edge:'sand',gate:'blade',lamp:'sand',mark:'sand',rail:0xa58e6d,side:0x977d5b,markColor:0xe7dac0,light:.43},
 abyss:{edge:'crystal',gate:'shard',lamp:'crystal',mark:'crystal',rail:0x37587e,side:0x29445f,markColor:0x7ee3df,light:.67},
 orbital:{edge:'orbit',gate:'ring',lamp:'orbit',mark:'orbit',rail:0x8fa6ca,side:0x344b6c,markColor:0xbfdef5,light:.88}
};
const trackStyle=()=>TRACK_STYLES[getCourse().id]||TRACK_STYLES.glassline;
function roadMarkings(scene,palette){
 const meta=getCourse(),style=trackStyle(),X=v=>v*HALF_WIDTH/8.2,kind=style.mark;
 const lineMat=basic(style.markColor),warmMat=emissive(meta.color,.72),coolMat=emissive(meta.accent,.95),darkLine=basic(kind==='traction'?0x546c83:kind==='orbit'?0x223549:0x1b2833);
 function quad(g,a,b,l,r,h=.052){g.quad(trackPoint(a,l,h),trackPoint(a,r,h),trackPoint(b,r,h),trackPoint(b,l,h))}
 function dash(g,s,l,w,len){quad(g,s,s+len,l-w*.5,l+w*.5)}
 function slash(g,s,side,w=.35,len=2.4){let a=side*(HALF_WIDTH-.46-w),b=side*(HALF_WIDTH-.46);g.quad(trackPoint(s,a,.055),trackPoint(s,b,.055),trackPoint(s+len,b,.055),trackPoint(s+len*.52,a,.055))}
 function chevron(g,s,l,width,len){const y=.058;g.quad(trackPoint(s,l-width,y),trackPoint(s,l-width*.72,y),trackPoint(s+len,l,y),trackPoint(s+len*.64,l,y));g.quad(trackPoint(s,l+width*.72,y),trackPoint(s,l+width,y),trackPoint(s+len*.64,l,y),trackPoint(s+len,l,y))}
 // Every marking scheme leaves the three surge lanes visually readable.
 flatShapes(scene,lineMat,g=>{
  if(kind==='lanes'){for(let s=0;s<LENGTH;s+=18)for(const l of [X(-2.74),X(2.74)])dash(g,s,l,.12,9)}
  else if(kind==='metro'){for(let s=0;s<LENGTH;s+=16){for(const l of [X(-2.8),X(2.8)])dash(g,s,l,.12,5.5);if(s%48<1)dash(g,s,0,.16,2.8)}}
  else if(kind==='traction'){for(let s=0;s<LENGTH;s+=23){for(const l of [X(-2.68),X(2.68)])dash(g,s,l,.20,12);for(const side of [-1,1])slash(g,s+8,side,.7,2.3)}}
  else if(kind==='coast'){for(let s=0;s<LENGTH;s+=19){dash(g,s,0,.16,13);for(const side of [-1,1])dash(g,s+3,side*X(5.2),.12,4.7)}}
  else if(kind==='thermal'){for(let s=0;s<LENGTH;s+=20){for(const l of [-.27,.27])dash(g,s,l,.12,8);for(const side of [-1,1])slash(g,s+6,side,.6,3.2)}}
  else if(kind==='runway'){for(let s=0;s<LENGTH;s+=32){dash(g,s,0,.38,18);for(const side of [-1,1])dash(g,s+6,side*X(5.45),.12,6)}}
  else if(kind==='factory'){for(let s=0;s<LENGTH;s+=16){for(const l of [-.25,.25])dash(g,s,l,.15,9);for(const side of [-1,1])slash(g,s+6,side,.55,2.7)}}
  else if(kind==='sand'){for(let s=0;s<LENGTH;s+=30){for(const l of [X(-2.85),X(2.85)])dash(g,s,l,.22,17);for(const side of [-1,1])dash(g,s+10,side*X(6.4),.24,3.2)}}
  else if(kind==='crystal'){for(let s=0;s<LENGTH;s+=24){chevron(g,s,0,.62,3.8);for(const side of [-1,1])dash(g,s+3,side*X(4.5),.15,10)}}
  else {for(let s=0;s<LENGTH;s+=26){dash(g,s,0,.24,11);for(const side of [-1,1]){dash(g,s+2,side*X(2.8),.12,12);slash(g,s+8,side,.44,2.8)}}}
 });
 flatShapes(scene,darkLine,g=>{
  const period=kind==='factory'?12:kind==='runway'?32:kind==='thermal'?16:kind==='orbit'?26:22,width=kind==='factory'?.32:kind==='traction'?.21:kind==='orbit'?.27:.13;
  for(let s=period*.5;s<LENGTH;s+=period){quad(g,s,s+width,-HALF_WIDTH+.35,HALF_WIDTH-.35,.045);
   if(kind==='traction'){for(const side of [-1,1])for(let k=0;k<3;k++)quad(g,s+1.5+k*.54,s+1.68+k*.54,side===1?HALF_WIDTH-1.9:-HALF_WIDTH+.35,side===1?HALF_WIDTH-.35:-HALF_WIDTH+1.9)}
  }
 });
 // Physical guide inlays, integrated into each material family.
 if(kind==='metro'||kind==='crystal'||kind==='orbit'){
  flatShapes(scene,coolMat,g=>{for(let s=0;s<LENGTH;s+=kind==='orbit'?15:21){for(const side of [-1,1]){dash(g,s,side*(HALF_WIDTH-.39),.12,kind==='crystal'?4.2:8);if(kind==='crystal')slash(g,s+4,side,.43,2)}}});
 }else if(kind==='thermal'||kind==='factory'){
  flatShapes(scene,warmMat,g=>{for(let s=0;s<LENGTH;s+=5.8)for(const side of [-1,1])slash(g,s,side,.62,2.6)});
 }else{
  for(const side of [-1,1]){let l=side*(HALF_WIDTH-.25);addRibbon(scene,kind==='coast'?lineMat:warmMat,l-.055,l+.055,.063)}
 }
 // The start deck has a single batched checker grid, not sixteen draw calls.
 for(const odd of [0,1])flatShapes(scene,odd?palette.dark:lineMat,g=>{for(let i=odd;i<16;i+=2){const l=-HALF_WIDTH+i*HALF_WIDTH/8;quad(g,-1.1,.45,l,l+HALF_WIDTH/8,.07)}});
 flatShapes(scene,warmMat,g=>{quad(g,1.2,1.42,-HALF_WIDTH+.12,HALF_WIDTH-.12,.08);
  if(kind==='lanes'||kind==='coast'||kind==='sand'||kind==='runway')for(let s=0;s<LENGTH;s+=7){if(Math.abs(sample(s).k)>.0065)for(const side of [-1,1])slash(g,s,side,.32,1.8)}
 });
}
// Profiles are authored in metres beyond the actual playable halfwidth. Each
// strip is batched around both sides; all physical elements stay out of lanes.
const EDGE_PROFILES={
 neon:[[0,0],[.58,.04],[.91,.50],[1.22,.50],[1.45,-.45]],
 glacier:[[0,0],[.45,.12],[.92,.62],[1.37,.72],[1.66,.20],[1.72,-.48]],
 coast:[[0,0],[.66,.035],[.91,.20],[1.40,.20],[1.48,-.50]],
 thermal:[[0,0],[.42,.06],[.56,.68],[1.36,.68],[1.48,-.50]],
 sky:[[0,0],[.65,0],[1.12,.39],[1.62,.42],[1.88,.09],[1.56,-.55]],
 industrial:[[0,0],[.76,.04],[.93,.20],[1.36,.20],[1.52,-.50]],
 sand:[[0,0],[.48,.11],[1.06,.48],[1.48,.38],[1.68,-.48]],
 crystal:[[0,0],[.52,.12],[1.08,.71],[1.52,.39],[1.66,-.46]],
 orbit:[[0,0],[.54,.03],[.85,.19],[1.37,.19],[1.58,-.49]]
};
function edgeStrip(scene,material,pairs,segment=STEP*1.65){
 return flatShapes(scene,material,g=>{
  const n=Math.ceil(LENGTH/segment);
  for(let i=0;i<n;i++){const a=LENGTH*i/n,b=LENGTH*(i+1)/n;
   for(const side of [-1,1])for(let j=0;j<pairs.length-1;j++){
    let p=pairs[j],q=pairs[j+1];if(side<0)[p,q]=[q,p];
    let x=side*(HALF_WIDTH+p[0]),y=side*(HALF_WIDTH+q[0]);g.quad(trackPoint(a,x,p[1]),trackPoint(a,y,q[1]),trackPoint(b,y,q[1]),trackPoint(b,x,p[1]));
   }
  }
 });
}
function buildDeck(scene,palette,road){
 const style=trackStyle(),X=v=>v*HALF_WIDTH/8.2,id=getCourse().id,railStep=STEP*(style.edge==='industrial'?2.65:style.edge==='coast'?2.2:1.75);
 const side=mat(style.side,.55,.57,{side:THREE.DoubleSide}),body=mat(style.rail,id==='stratos'?.25:.56,id==='frostline'?.56:.42,{side:THREE.DoubleSide});
 addRibbon(scene,palette.dark,X(-9.25),X(9.25),-.52);
 addRibbon(scene,road,-HALF_WIDTH,HALF_WIDTH,0);
 if(style.edge==='classic'){
  addRibbon(scene,side,X(-9.25),X(-8.2),-.45,0);addRibbon(scene,side,X(8.2),X(9.25),0,-.45);
  for(const sign of [-1,1]){addRibbon(scene,palette.dark,sign*X(9.25),sign*X(9.25),-.52,-1.55);addRibbon(scene,palette.body,sign*X(8.98),sign*X(8.98),.48,-.5);addRibbon(scene,body,sign<0?X(-9.12):X(8.84),sign<0?X(-8.84):X(9.12),.48)}
  edgeStrip(scene,palette.cyan,[[.64,.494],[.76,.494]]);return;
 }
 const profile=EDGE_PROFILES[style.edge];edgeStrip(scene,body,profile,railStep);const last=profile[profile.length-1];
 edgeStrip(scene,side,[[last[0],last[1]],[last[0],-1.55]],railStep*1.15);
 if(['coast','industrial','orbit'].includes(style.edge)){
  // Two thin structural open guardrails with visibility through the gap, not a solid parapet.
  const x=style.edge==='orbit'?1.21:1.13,h=style.light;
  edgeStrip(scene,body,[[x-.14,h-.07],[x+.11,h-.07],[x+.11,h+.04],[x-.14,h+.04]],railStep*1.08);
  edgeStrip(scene,side,[[x-.06,h*.58-.04],[x+.07,h*.58-.04],[x+.07,h*.58+.055]],railStep*1.2);
  edgeStrip(scene,palette.cyan,[[x-.11,h+.048],[x-.02,h+.048]],railStep*1.2);
 }else{
  let hi=profile.reduce((a,b)=>b[1]>a[1]?b:a);
  // Neon inlay on the lip, physically and visually distinct from the asphalt line.
  edgeStrip(scene,style.edge==='thermal'||style.edge==='sand'?palette.amber:palette.cyan,[[hi[0]-.08,hi[1]+.025],[hi[0]+.08,hi[1]+.025]],railStep);
 }
}
function buildPads(scene){
 const shell=mat(0x0d6b87,.55,.42,{emissive:0x035470,emissiveIntensity:.65});
 const bright=emissive(0x6cf4ff,2.0),white=emissive(0xb4f8ff,2.0);
 for(const pad of PADS){addRibbon(scene,shell,pad.lane-1.7,pad.lane+1.7,.075,.075,pad.s,pad.s+pad.len,3);}
 flatShapes(scene,bright,g=>{
  for(const p of PADS){
   let l=p.lane;
   for(let s=p.s+1.2;s<p.s+p.len-3.5;s+=5.2){
    g.quad(trackPoint(s,l-1.46,.11),trackPoint(s,l-.45,.11),trackPoint(s+2.4,l,.11),trackPoint(s+3.55,l,.11));
    g.quad(trackPoint(s,l+.45,.11),trackPoint(s,l+1.46,.11),trackPoint(s+3.55,l,.11),trackPoint(s+2.4,l,.11));
   }
  }
 });
 flatShapes(scene,white,g=>{
  for(const p of PADS){
   for(let s=p.s+2;s<p.s+p.len-1;s+=3.7)for(const side of [-1,1]){
    let l=p.lane+side*1.56;
    g.quad(trackPoint(s,l-.06,.12),trackPoint(s,l+.06,.12),trackPoint(s+1.9,l+.06,.12),trackPoint(s+1.9,l-.06,.12));
   }
  }
 });
}
function instanced(scene,geometry,material,records){
 if(!records.length)return null;
 let mesh=new THREE.InstancedMesh(geometry,material,records.length),matrix=new THREE.Matrix4(),quat=new THREE.Quaternion(),scale=V(1,1,1),color=new THREE.Color();
 for(let i=0;i<records.length;i++){
  const a=records[i];matrix.compose(a.pos,a.q||quat,a.scale||scale);mesh.setMatrixAt(i,matrix);
  if(a.color!==undefined)mesh.setColorAt(i,color.set(a.color));
 }
 mesh.computeBoundingSphere();mesh.instanceMatrix.needsUpdate=true;mesh.userData.staticTrackBatch=true;scene.add(mesh);return mesh;
}
function at(s,x,y,z,sx,sy,sz,rotation=null,color=undefined){
 const p=sample(s,{}),q=qFromSample(p);if(rotation)q.multiply(rotation);
 return {pos:worldOffset(p,x,y,z),q,scale:V(sx,sy,sz),color};
}
const qz=a=>new THREE.Quaternion().setFromAxisAngle(V(0,0,1),a);
const qx=a=>new THREE.Quaternion().setFromAxisAngle(V(1,0,0),a);
const qy=a=>new THREE.Quaternion().setFromAxisAngle(V(0,1,0),a);
function nearestTrack(x,z){
 let min=Infinity,best=course[0];
 for(let i=0;i<course.length;i+=7){
  let p=course[i],dd=(x-p.x)**2+(z-p.z)**2;if(dd<min){min=dd;best=p}
 }
 return {p:best,d:Math.sqrt(min)};
}
function canyonWeight(s){return .25+.75*Math.max(
 Math.exp(-(((wrap(s,LENGTH)/LENGTH-.13)*6.3)**2)),
 Math.exp(-(((wrap(s,LENGTH)/LENGTH-.84)*8.2)**2))
);}
function terrainY(x,z,near=nearestTrack(x,z)){
 const {p,d}=near,k=canyonWeight(p.s),n=noise(x,z);
 if(getCourse().id==='nocturne')return -15+2.5*n;
 if(getCourse().id==='frostline'){
  const s=p.s/LENGTH,ridge=.35+.65*Math.max(Math.exp(-(((s-.18)*7)**2)),Math.exp(-(((s-.54)*7)**2)),Math.exp(-(((s-.89)*7)**2)));
  const bed=p.y-34-10*(1-ridge)+n*5,cliff=smoothstep(28,90,d)*(35+65*ridge+31*n);
  const far=smoothstep(110,520,d)*(88+52*n+33*Math.sin(x*.0042-z*.004));
  const basin=1-smoothstep(.73,1.18,Math.hypot((x-390)/312,(z-800)/254));
  return mix(bed+cliff+far,-5+n*2.3,basin*.94);
 }
 const bed=p.y-23+Math.min(d,300)*-.017;
 const wall=smoothstep(23,68,d)*(9+42*k+20*n*k);
 const far=smoothstep(80,420,d)*(40+35*n+17*Math.sin(x*.006-z*.003));
 // Low valley under track; the canyon rises organically outside its safety envelope.
 const original=bed+wall+far+n*(2+smoothstep(18,60,d)*6);
 // GLASSLINE's central salt basin is a natural low-lying, shallow sheet of brine.
 // It opens the view through sectors 03–04, replacing the unbroken rocky valley.
 const radius=Math.hypot((x-356)/231,(z-153)/303),basin=1-smoothstep(.87,1.13,radius);
 return mix(original,-9+n*1.8,basin);
}
function buildTerrain(scene,mobile,basaltMaps,loadOptions){
 const nx=mobile?138:174,nz=mobile?165:198,positions=[],colors=[],inds=[],uvs=[];
 const low=C(0x4a4d58),sand=C(0x8b7161),basalt=C(0x29313b),ridge=C(0x976d53);
 const rn=rng(95);const xmin=-1120,xmax=1470,zmin=-1260,zmax=1630;
 for(let iz=0;iz<=nz;iz++)for(let ix=0;ix<=nx;ix++){
  const x=mix(xmin,xmax,ix/nx)+(ix%2?2.6:-1.4),z=mix(zmin,zmax,iz/nz);
  const nt=nearestTrack(x,z),y=terrainY(x,z,nt),k=canyonWeight(nt.p.s);
  const c=low.clone().lerp(sand,(1-k)*.58+Math.max(0,1-nt.d/120)*.18);
  const radius=Math.hypot((x-356)/231,(z-153)/303),salt=1-smoothstep(.88,1.18,radius);
  c.lerp(C(0xd4d0b9),salt*.72);
  c.lerp(basalt,smoothstep(18,75,nt.d)*k*.62*(1-salt));
  c.lerp(ridge,clamp((y-32)/130,0,.54)*(1-salt));
  c.multiplyScalar(.86+rn()*.18);positions.push(x,y,z);colors.push(c.r,c.g,c.b);uvs.push(x/45,z/45);
 }
 for(let iz=0;iz<nz;iz++)for(let ix=0;ix<nx;ix++){
  let a=iz*(nx+1)+ix,b=a+1,c=a+nx+1,d=c+1;
  // XY winding should point up in the XZ plane.
  if((ix+iz)%2)inds.push(a,c,b,b,c,d);else inds.push(a,c,d,a,d,b);
 }
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));g.setIndex(inds);g.computeVertexNormals();
 // Weathered sediment bands on true cliff normals: dark basalt joints,
 // oxidized ochre layers and a pale crystalline shoreline near the brine.
 const ns=g.getAttribute('normal'),cs=g.getAttribute('color'),ps=g.getAttribute('position'),oxide=C(0x9c6c50),charcoal=C(0x26303e),chalk=C(0xd5cbb6),c=new THREE.Color();
 for(let i=0;i<ps.count;i++){
  const x=ps.getX(i),y=ps.getY(i),z=ps.getZ(i),ny=clamp(ns.getY(i),0,1),sl=Math.sqrt(1-ny*ny);
  const band=.5+.5*Math.sin(y*.25+x*.021-z*.013+2*noise(x*.45,z*.52));
  const rad=Math.hypot((x-356)/231,(z-153)/303),shore=1-smoothstep(.85,1.2,rad),exposed=smoothstep(.40,.94,sl)*(1-shore*.92);
  c.setRGB(cs.getX(i),cs.getY(i),cs.getZ(i));c.lerp(charcoal.clone().lerp(oxide,band*.72),exposed*.73);c.lerp(chalk,shore*.22*(.4+.6*band));cs.setXYZ(i,c.r,c.g,c.b);
 }cs.needsUpdate=true;
 const saltTexture=loadTrackTexture('assets/materials/salt-color.webp',loadOptions);saltTexture.wrapS=saltTexture.wrapT=THREE.RepeatWrapping;saltTexture.colorSpace=THREE.SRGBColorSpace; saltTexture.anisotropy=mobile?2:4;
 const material=new THREE.MeshStandardMaterial({map:saltTexture,vertexColors:true,flatShading:false,roughness:.95,metalness:.03,...(!mobile?{normalMap:basaltMaps.normalMap,normalScale:new THREE.Vector2(.42,.42)}:{})});const terrain=new THREE.Mesh(g,material);terrain.userData.staticTrackBatch=true;scene.add(terrain);
}
function rockGeometry(seed=1,kind=0){
 const rand=rng(seed),pos=[],colors=[],inds=[],uvs=[],rings=5,sides=kind===0?6:7,angle=rand()*TAU;
 const base=C(0x87929e),warm=C(0xb5a18f),dark=C(0x627181),cap=C(0xc0afa0);
 const offsets=Array.from({length:sides},()=>.85+rand()*.30),crest=Array.from({length:sides},()=>.90+rand()*.17);
 const radii=kind===0?[1,.99,.94,.91,.83]:kind===1?[1,.89,.75,.53,.33]:[1,.92,.85,.72,.51];
 for(let j=0;j<rings;j++){
  const h=j/(rings-1),radius=radii[j],cx=(kind===0?.04:.11)*(rand()-.5)*j,cz=(kind===0?.05:.13)*(rand()-.5)*j;
  for(let i=0;i<sides;i++){
   const a=angle+TAU*i/sides,r=radius*offsets[i]*(.94+rand()*.12);
   pos.push(Math.cos(a)*r+cx,h*(j===rings-1?crest[i]:1),Math.sin(a)*r+cz);
   const c=base.clone().lerp(warm,h*.40).lerp(dark,j===1||j===3?.33:.09).lerp(cap,j===4?.28:0).multiplyScalar(.86+rand()*.20);colors.push(c.r,c.g,c.b);uvs.push(i/(sides-1),h);
  }
 }
 for(let j=0;j<rings-1;j++)for(let i=0;i<sides;i++){let a=j*sides+i,b=j*sides+(i+1)%sides,c=(j+1)*sides+i,d=(j+1)*sides+(i+1)%sides;inds.push(a,c,b,b,c,d)}
 for(let i=1;i<sides-1;i++)inds.push((rings-1)*sides,(rings-1)*sides+i+1,(rings-1)*sides+i);
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));g.setIndex(inds);g.computeVertexNormals();return g;
}
function buildRocks(scene,mobile,basaltMaps){
 const records=[[],[],[]],r=rng(621);
 for(let s=0;s<LENGTH;s+=mobile?25:19){
  const k=canyonWeight(s),f=s/LENGTH,saltReach=f>.42&&f<.615;
  for(const side of [-1,1]){
   if(r()>(saltReach&&side<0?.28:.34+k*.57))continue;
   const count=k>.64?(mobile?2:3):1;
   for(let a=0;a<count;a++){
    const width=6+r()*9,type=k>.6&&a===0?0:r()<.52?1:2,p=offsetAt(s+(r()-.5)*16,side*(HALF_WIDTH+16+width*.85+r()*31+a*8),0),nt=nearestTrack(p.x,p.z);
    if(nt.d<HALF_WIDTH+width+7)continue;
    const y=terrainY(p.x,p.z,nt),h=type===0?18+r()*33*k:type===1?7+r()*13:12+r()*24*k;
    records[type].push({pos:V(p.x,y-2.3,p.z),q:qy(r()*TAU),scale:V(width,h,width*(.63+r()*.47)),color:new THREE.Color().setRGB(.79+r()*.18,.81+r()*.18,.85+r()*.14)});
    // Adjacent narrow hex-jointed columns step down in clusters like actual cooled basalt.
    if(type===0&&a===0&&r()<.72){const n=mobile?2:3;for(let j=0;j<n;j++){const q=offsetAt(s+(j+1)*6.3,side*(HALF_WIDTH+17+width*.8+r()*9),0),nr=nearestTrack(q.x,q.z),w=width*(.37+r()*.16);if(nr.d<HALF_WIDTH+w+8)continue;
     records[0].push({pos:V(q.x,terrainY(q.x,q.z,nr)-1.75,q.z),q:qy(r()*TAU),scale:V(w,h*(.48+r()*.34),w*.88),color:new THREE.Color().setRGB(.82,.87,.92)})}}
   }
  }
 }
 // A compact exposed column joint field beside the signature salt reach.
 for(let i=0;i<9;i++){
  const s=LENGTH*.561+i*8.4,off=HALF_WIDTH+25+(i%3)*11,p=offsetAt(s,off,0),nt=nearestTrack(p.x,p.z),w=3.5+r()*3.8;
  if(nt.d<HALF_WIDTH+w+9)continue;
  records[0].push({pos:V(p.x,terrainY(p.x,p.z,nt)-1.8,p.z),q:qy(r()*TAU),scale:V(w,15+r()*19+Math.sin(i*.9)*5,w*.83),color:new THREE.Color().setRGB(.87,.86,.89)});
 }
 // Purpose-built geology/engineering zones replace scattered blocks, without
 // changing random placement in any other stretch (including Salt Mirror).
 const bridgeS=LENGTH*.732,bridgeFeet=[-1,1].map(side=>offsetAt(bridgeS,side*(HALF_WIDTH+15.4),0));
 for(let i=0;i<records.length;i++)records[i]=records[i].filter(a=>{
  const nt=nearestTrack(a.pos.x,a.pos.z),f=nt.p.s/LENGTH,side=Math.sign((a.pos.x-nt.p.x)*nt.p.rx+(a.pos.z-nt.p.z)*nt.p.rz);
  return !(f>.305&&f<.353&&side<0&&nt.d<85)&&!bridgeFeet.some(b=>Math.hypot(a.pos.x-b.x,a.pos.z-b.z)<a.scale.x+9.5);
 });
 const m=new THREE.MeshStandardMaterial({color:0xffffff,vertexColors:true,flatShading:true,roughness:.92,metalness:.04,...basaltMaps});
 for(let i=0;i<3;i++){const o=instanced(scene,rockGeometry(77+i*20,i),m,records[i]);if(o)o.name='GLASSLINE_BASALT_'+i}
 buildGlasslineBasaltTerrace(scene,mobile,basaltMaps);
}
function basaltTerraceColumnGeometry(){
 const p=[],uv=[],color=[],idx=[],rings=[[-.06,1],[.03,.99],[.44,.98],[.70,.96],[.93,.95],[1,.91]];
 const shades=[C(0x535760),C(0x858b8e),C(0x666a72),C(0x9e9a91),C(0x7e766c),C(0xbdb1a1)];
 // True six-jointed column cross-section and flat weathered top, unlike the
 // eroded generic boulder geometry. Face normals remain discrete basalt facets.
 for(let j=0;j<rings.length;j++)for(let k=0;k<6;k++){
  const a=k*TAU/6+Math.PI/6,r=rings[j][1],v=shades[j].clone().multiplyScalar(k%2?.92:1.03);
  p.push(Math.cos(a)*r,rings[j][0],Math.sin(a)*r);uv.push(k/6,rings[j][0]);color.push(v.r,v.g,v.b);
 }
 for(let j=0;j<rings.length-1;j++)for(let k=0;k<6;k++){const a=j*6+k,b=j*6+(k+1)%6,c=a+6,d=b+6;idx.push(a,c,b,b,c,d)}
 const top=(rings.length-1)*6,center=p.length/3;p.push(0,1,0);uv.push(.5,.5);color.push(shades[5].r,shades[5].g,shades[5].b);
 for(let k=0;k<6;k++)idx.push(center,top+(k+1)%6,top+k);
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setAttribute('color',new THREE.Float32BufferAttribute(color,3));g.setIndex(idx);g.computeVertexNormals();return g;
}
function buildGlasslineBasaltTerrace(scene,mobile,basaltMaps){
 const rows=[],r=rng(4921),n=mobile?19:24,side=-1;
 // Basalt Rise's hexagonal jointed cliff terraces are laid as tightly packed
 // staggered natural columns. The outer rows climb toward the existing ridge.
 for(let row=0;row<4;row++)for(let i=0;i<n;i++){
  const step=3.85,s=LENGTH*.324+(i-(n-1)/2)*step+(row%2)*step*.5,off=HALF_WIDTH+13.3+row*3.45+(r()-.5)*.48;
  const a=offsetAt(s,side*off,0),nt=nearestTrack(a.x,a.z),w=2.12+r()*.27;
  if(nt.d<HALF_WIDTH+w+7.5)continue;
  const y=terrainY(a.x,a.z,nt),hill=.5+.5*Math.sin(i*.52+row*.66),cut=(i===Math.floor(n*.52)||i===Math.floor(n*.52)+1)?4.7:0,H=15.5+row*8.1+hill*9.5+r()*4.8-cut;
  rows.push({pos:V(a.x,y-2.0,a.z),q:qy(Math.atan2(-a.tx,-a.tz)+Math.PI/6+(r()-.5)*.035),scale:V(w,H,w),color:new THREE.Color().setRGB(.90+r()*.10,.91+r()*.09,.92+r()*.08)});
 }
 // Subtle real mineral grain lets the individual hexagonal joints and
 // weathered strata read at dusk; the much darker basalt boulder atlas would
 // flatten the closely packed terrace into an undifferentiated black wall.
 const rnd=rng(822),surface=canvasTexture(128,256,(ctx,w,h)=>{
  const d=ctx.createImageData(w,h);for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const n=(rnd()-.5)*13+5*Math.sin(y*.29+Math.sin(x*.11)*1.8)+2.4*Math.sin(x*.92),k=(y*w+x)*4;d.data[k]=190+n;d.data[k+1]=186+n;d.data[k+2]=181+n;d.data[k+3]=255;
  }ctx.putImageData(d,0,0);
 });surface.wrapS=surface.wrapT=THREE.RepeatWrapping;surface.anisotropy=2;
 const m=new THREE.MeshStandardMaterial({color:0xffffff,vertexColors:true,flatShading:true,map:surface,...(!mobile&&basaltMaps.normalMap?{normalMap:basaltMaps.normalMap,normalScale:new THREE.Vector2(.42,.42)}:{}),roughness:.91,metalness:.05});
 const o=instanced(scene,basaltTerraceColumnGeometry(),m,rows);if(o)o.name='GLASSLINE_BASALT_JOINT_TERRACE';
}

function signTexture(text,sub,theme='amber'){
 const t=canvasTexture(1024,192,(ctx,w,h)=>{
  const grad=ctx.createLinearGradient(0,0,w,0);grad.addColorStop(0,'#10191f');grad.addColorStop(.5,'#182630');grad.addColorStop(1,'#0d171f');ctx.fillStyle=grad;ctx.fillRect(0,0,w,h);
  ctx.fillStyle=theme==='cyan'?'#71f2ff':theme==='amber'?'#ffbc69':theme;ctx.fillRect(0,0,8,h);ctx.fillRect(w-8,0,8,h);ctx.fillRect(20,17,984,3);ctx.fillRect(20,h-20,984,2);
  ctx.fillStyle='#edf6f6';ctx.font='bold 82px Arial, sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,w/2,76);
  ctx.fillStyle=theme==='cyan'?'#71f2ff':theme==='amber'?'#ffbc69':theme;ctx.font='bold 24px Arial, sans-serif';ctx.fillText(sub,w/2,140);
  for(let i=0;i<4;i++){let x=26+i*22;ctx.fillRect(x,44,10,h-88);ctx.fillRect(w-x-10,44,10,h-88)}
 });
 return t;
}
function buildArchitecture(scene,palette,mobile,groundY=terrainY){
 const meta=getCourse(),style=trackStyle(),X=v=>v*HALF_WIDTH/8.2,edge=HALF_WIDTH,boxes=[],metal=[],glows=[],warm=[],supports=[],dark=[],box=new THREE.BoxGeometry(1,1,1);
 // Batch trackside fixtures by material, preserving outside clearance; each map's
 // support and lamp family derives from its setting rather than a palette swap.
 const postSpacing=style.edge==='classic'?25:style.edge==='coast'||style.edge==='industrial'||style.edge==='orbit'?14:style.edge==='thermal'?18:28;
 for(let s=13;s<LENGTH;s+=postSpacing){
  for(const side of [-1,1]){
   const e=side*(edge+1.15);
   if(style.edge==='classic'){metal.push(at(s,side*X(8.79),.31,0,.25,.90,.35));boxes.push(at(s,side*X(8.85),-.18,0,.51,.35,1.6));glows.push(at(s,side*X(8.87),.83,0,.15,.17,1.35))}
   else if(['coast','industrial','orbit'].includes(style.edge)){
    metal.push(at(s,e,style.light*.5,0,style.edge==='industrial'?.25:.16,style.light+.08,.27));
    if(style.edge==='industrial'){dark.push(at(s,e,.45,-.5,.15,.82,1.0,qx(.6)));dark.push(at(s,e,.45,.5,.15,.82,1.0,qx(-.6)))}
    else if(style.edge==='orbit')boxes.push(at(s,e,.26,0,.45,.38,.95));
    if(Math.floor(s/postSpacing)%2===0)glows.push(at(s,e,style.light+.08,0,.25,.14,.56));
   }else if(style.edge==='thermal'){
    boxes.push(at(s,e,.54,0,.53,.62,1.10));warm.push(at(s,e,.86,0,.37,.14,.78));
   }else if(style.edge==='glacier'){
    metal.push(at(s,e,.72,0,.36,.20,.85));glows.push(at(s,e,.84,0,.22,.16,.68));
   }else if(style.edge==='sand'){
    boxes.push(at(s,e,.49,0,.52,.33,.83,qz(side*.18)));warm.push(at(s,e,.67,0,.34,.12,.52));
   }else if(style.edge==='crystal'){
    metal.push(at(s,e,.63,0,.25,.67,.35,qz(side*.35)));glows.push(at(s,e-side*.07,.90,0,.15,.27,.31,qz(side*.35)));
   }else{
    boxes.push(at(s,e,.27,0,.42,.30,1.2));glows.push(at(s,e,style.light+.06,0,.35,.15,.86));
   }
  }
 }
 // Actual under-deck structure is compressed into instanced solid beams.
 const pierSpacing=style.edge==='classic'?42:style.edge==='coast'?64:style.edge==='industrial'?34:style.edge==='orbit'||style.edge==='sky'?52:48;
 for(let s=20;s<LENGTH;s+=pierSpacing){
  let p=sample(s,{}),span=style.edge==='thermal'?1.5:style.edge==='sky'?.52:.8;
  boxes.push(at(s,0,-1.55,0,X(17.7),span,style.edge==='industrial'?2.5:1.9));
  for(const side of [-1,1]){
   const base=offsetAt(s,side*X(5.6),-2,{}),ground=groundY(base.x,base.z),h=Math.max(3,base.y-ground);
   if(meta.allowGroundSupports!==false){
    const wide=style.edge==='thermal'?3.2:style.edge==='coast'?2.2:style.edge==='industrial'?1.65:2.5;
    supports.push({pos:V(base.x,ground+h*.5,base.z),q:qy(Math.atan2(-p.tx,-p.tz)),scale:V(wide,h,wide*1.15)});
   }
   dark.push(at(s,side*X(7.1),-2.65,0,style.edge==='sky'?2.15:3.1,style.edge==='orbit'?2.35:1.6,2.8,qz(side*(style.edge==='orbit'?.7:.36))));
  }
 }
 // Local light fixture families: metro LED bollards, ice and cave beacons,
 // marine navigation stanchions, industrial flood lights, aerospace edge units.
 const lampStep=style.lamp==='classic'?mobile?44:32:style.lamp==='metro'?48:style.lamp==='factory'?58:style.lamp==='coast'?72:style.lamp==='thermal'?65:style.lamp==='snow'?42:style.lamp==='sky'?49:style.lamp==='orbit'?46:style.lamp==='crystal'?54:68;
 for(let s=25;s<LENGTH;s+=lampStep){
  for(const side of [-1,1]){
   let x=side*(edge+2.45),f=s/LENGTH;
   if(style.lamp==='classic'){
    if(f>.43&&f<.58&&side===-1)continue;
    metal.push(at(s,side*X(11.05),1.4,0,.23,3.6,.40));boxes.push(at(s,side*X(10.65),3.0,0,1.05,.34,.5));glows.push(at(s,side*X(10.25),2.87,0,.58,.1,.30));
   }else if(style.lamp==='metro'){
    dark.push(at(s,x,.85,0,.34,1.7,.44,qz(side*.10)));glows.push(at(s,x-side*.14,1.24,.16,.16,1.02,.14));warm.push(at(s,x,1.74,0,.38,.10,.45));
   }else if(style.lamp==='snow'){
    metal.push(at(s,x,.53,0,.61,1.26,.62,qz(side*.09)));glows.push(at(s,x,1.25,0,.72,.21,.72));
   }else if(style.lamp==='coast'){
    metal.push(at(s,x,1.21,0,.28,2.43,.31));boxes.push(at(s,x,2.52,0,.68,.23,.62));glows.push(at(s,x,2.39,0,.54,.17,.48));
   }else if(style.lamp==='thermal'){
    boxes.push(at(s,x,.86,0,.78,1.9,.95));for(let j=0;j<3;j++)warm.push(at(s,x-side*.4,.5+j*.43,.30,.12,.26,.27));
   }else if(style.lamp==='sky'){
    metal.push(at(s,x,.36,0,.72,.72,1.7,qz(side*.29)));glows.push(at(s,x-side*.25,.72,0,.33,.14,1.42));
   }else if(style.lamp==='factory'){
    metal.push(at(s,x,2.22,0,.28,4.55,.42));dark.push(at(s,x-side*.4,4.22,0,1.3,.29,.80,qz(side*.12)));
    warm.push(at(s,x-side*.7,4.0,0,.50,.14,.72));
   }else if(style.lamp==='sand'){
    boxes.push(at(s,x,.65,0,.70,1.52,1.07,qz(side*.18)));warm.push(at(s,x-side*.19,1.27,0,.45,.24,.80,qz(side*.18)));
   }else if(style.lamp==='crystal'){
    metal.push(at(s,x,.74,0,.47,1.72,.50,qz(side*.23)));glows.push(at(s,x-side*.24,1.43,0,.29,.74,.35,qz(side*.23)));
   }else{
    metal.push(at(s,x,.48,0,.76,.76,1.8,qz(side*.25)));glows.push(at(s,x,.88,0,.56,.15,1.34));warm.push(at(s,x-side*.28,.34,0,.20,.13,1.1));
   }
  }
 }
 function bar(array,s,a,b,w,d,z=0){
  const dx=b[0]-a[0],dy=b[1]-a[1],x=(a[0]+b[0])*.5,y=(a[1]+b[1])*.5;
  array.push(at(s,x,y,z,w,Math.hypot(dx,dy),d,qz(-Math.atan2(dx,dy))));
 }
 function arch(s,r,h,n,w,d,glow=true){
  for(let j=0;j<n;j++){
   const a=Math.PI*j/n,b=Math.PI*(j+1)/n,p=[r*Math.cos(a),1.1+(h-1.1)*Math.sin(a)],q=[r*Math.cos(b),1.1+(h-1.1)*Math.sin(b)];
   bar(metal,s,p,q,w,d);if(glow)bar(glows,s,p,q,.14,.20,d*.55+.12);
  }
  for(const side of [-1,1])boxes.push(at(s,side*r,.9,0,w*1.7,1.8,d*1.15));
 }
 const glassGates=[{s:0,label:'GLASSLINE',sub:'VANTA / HORIZON • DIVISION 07',h:11},{s:LENGTH*.205,label:'BASALT RISE',sub:'SECTOR 02 / ELEVATION +41',h:15},{s:LENGTH*.408,label:'SALT MIRROR',sub:'SECTOR 03 / OPEN THROTTLE',h:13.5},{s:LENGTH*.615,label:'MONOLITH REACH',sub:'SECTOR 04 / ENERGISE',h:16},{s:LENGTH*.805,label:'NIGHTFALL PASS',sub:'SECTOR 05 / FINAL APPROACH',h:13}];
 const gates=meta.id==='glassline'?glassGates:SECTORS.map((sec,i)=>({s:sec.s,label:i?sec.name:meta.name,sub:'VANTA HORIZON  /  '+(i?'SECTOR '+String(i+1).padStart(2,'0'):meta.location),h:14.9+i%3*1.55}));
 for(const g of gates){
  const s=g.s,h=g.h,p=sample(s,{}),q=qFromSample(p);let zSign=2.55,signH=h,signWidth=X(16.8),signHeight=2.65;
  if(style.gate==='classic'){
   for(const side of [-1,1]){boxes.push(at(s,side*X(11.7),1.65,0,4.6,3.3,7.3));metal.push(at(s,side*X(11.4),h*.42,-.25,2.7,h*.85,4.5,qz(side*.13)));dark.push(at(s,side*X(12.7),h*.44,.6,1.3,h*.9,5.1,qz(side*.16)));glows.push(at(s,side*X(10.27),h*.42,2.16,.2,h*.74,.15,qz(side*.13)));warm.push(at(s,side*X(12.1),h*.57,2.38,.24,h*.46,.14,qz(side*.13)));metal.push(at(s,side*X(9.45),h-1.22,0,3.5,4.1,3.9,qz(side*-.33)))}
   boxes.push(at(s,0,h,0,X(22),2.35,5));metal.push(at(s,0,h+.93,0,X(23.7),.44,5.5));glows.push(at(s,0,h-1.25,2.3,X(21.1),.12,.17));warm.push(at(s,0,h+1.19,2.75,X(13.7),.14,.16));
  }else if(style.gate==='metro'){
   const r=edge+2.4;
   for(const side of [-1,1]){metal.push(at(s,side*r,h*.5,0,1.2,h,1.8));glows.push(at(s,side*(r-.55),h*.57,.96,.13,h*.80,.12));dark.push(at(s,side*r,1.1,0,2.1,2.2,2.4))}
   boxes.push(at(s,0,h,0,r*2+1.2,2.2,1.8));warm.push(at(s,0,h-1.12,1.02,r*2,.15,.14));zSign=1.1;
  }else if(style.gate==='arc'||style.gate==='octagon'||style.gate==='ring'||style.gate==='shard'){
   const r=edge+(style.gate==='ring'?5.0:style.gate==='octagon'?4.1:4.6),n=style.gate==='ring'?14:style.gate==='arc'?9:style.gate==='octagon'?5:7,w=style.gate==='shard'?1.75:style.gate==='ring'?.85:1.25,d=style.gate==='shard'?2.9:style.gate==='arc'?2.1:1.55;
   arch(s,r,h+2.3,n,w,d);signH=h-1.1;signWidth=X(13.0);signHeight=2.10;zSign=d*.7;
   boxes.push(at(s,0,signH,0,signWidth+.65,signHeight+.24,d*.65));glows.push(at(s,0,signH-signHeight*.64,zSign,signWidth,.10,.14));
   if(style.gate==='shard'||style.gate==='ring')for(const side of [-1,1]){bar(dark,s,[side*(r+2),.35],[side*(r-.25),h*.45],style.gate==='shard'?.85:.52,1.1);warm.push(at(s,side*r,1.25,d*.55,.45,.23,.35))}
  }else if(style.gate==='bridge'||style.gate==='gantry'){
   const r=edge+3.5,w=style.gate==='bridge'?1.25:1.65,d=style.gate==='bridge'?2.0:2.7;
   for(const side of [-1,1]){bar(metal,s,[side*r,0],[side*r,h+2.5],w,d);bar(dark,s,[side*(r+2),.4],[side*r,h*.65],.76,1.1);glows.push(at(s,side*r,h+2.1,d*.55,.55,.45,.28))}
   for(let k=0;k<2;k++)boxes.push(at(s,0,h+k*2.15,0,r*2+1,.64,d));
   for(let j=0;j<8;j++){const x=-r+j*r/4;bar(metal,s,[x,h],[x+r/4,h+2.15],.23,.32)}
   signH=h-1.28;signHeight=2.10;zSign=d*.57;boxes.push(at(s,0,signH,0,signWidth+.4,2.25,d*.4));
  }else if(style.gate==='forge'){
   const r=edge+3.5;for(const side of [-1,1]){boxes.push(at(s,side*r,h*.45,0,2.5,h*.91,4.5));bar(metal,s,[side*(r+2.3),.1],[side*(r-1),h],.95,1.4);for(let k=0;k<3;k++)warm.push(at(s,side*r,h*(.22+k*.23),2.42,1.17,.30,.15))}
   boxes.push(at(s,0,h,0,r*2+4.1,3.2,4.6));metal.push(at(s,0,h+1.7,0,r*2+.3,.55,2.4));warm.push(at(s,0,h-1.65,2.52,r*2+.4,.14,.17));
  }else if(style.gate==='blade'){
   const r=edge+3.8;for(const side of [-1,1]){bar(metal,s,[side*(r+1.5),0],[side*(r-.9),h],1.9,2.7);bar(dark,s,[side*(r+1.1),.4],[side*(r+1.8),h*.55],.9,1.55);warm.push(at(s,side*r,h*.58,1.7,.18,h*.7,.18,qz(side*.12)))}
   boxes.push(at(s,0,h,0,r*2+2.5,1.9,2.7,qx(-.08)));metal.push(at(s,0,h+1.3,0,r*2+4.4,.50,3.3,qx(-.1)));zSign=1.6;
  }
  const sign=signTexture(g.label,g.sub,meta.color),signMat=basic(0xffffff,{map:sign,side:THREE.DoubleSide});
  meshAt(new THREE.PlaneGeometry(signWidth,signHeight),signMat,worldOffset(p,0,signH,zSign),q,null,scene);
  meshAt(new THREE.PlaneGeometry(signWidth*.92,signHeight*.90),signMat,worldOffset(p,0,signH,-zSign),q.clone().multiply(qy(Math.PI)),null,scene);
 }
 if(meta.id==='glassline')for(let i=0;i<8;i++){const s=LENGTH*.279+i*11.2;for(const side of [-1,1]){boxes.push(at(s,side*X(10.25),3.65,0,1.05,7.7,1.2,qz(side*.12)));metal.push(at(s,side*X(8.15),8.7,0,5.35,.9,1.2,qz(side*.46)));glows.push(at(s,side*X(10.06),5.0,.66,.13,3.8,.1,qz(side*.12)))}metal.push(at(s,0,9.85,0,X(11.8),.85,1.2));warm.push(at(s,0,9.45,.6,X(11.4),.10,.18))}
 instanced(scene,box,palette.dark,boxes);instanced(scene,box,palette.metal,metal);instanced(scene,box,palette.body,dark);instanced(scene,box,palette.support,supports);instanced(scene,box,palette.cyan,glows);instanced(scene,box,palette.amber,warm);
}
// Single instanced emissive lens layer, not a full-screen bloom pass. Adds convincing halos
// around physical light sources without the expensive half-float + blur pipeline on phones.
function buildTrackLightHalos(scene,mobile){
 const meta=getCourse(),style=trackStyle(),X=v=>v*HALF_WIDTH/8.2,cyanRecords=[],amberRecords=[],step=mobile?85:62;
 for(let s=25;s<LENGTH;s+=step){
  for(const side of [-1,1]){
   cyanRecords.push(at(s,side*(HALF_WIDTH+1.07),style.light+.08,1.0,.96,.96,1));
   if(Math.floor(s/step)%3===0)amberRecords.push(at(s,side*(HALF_WIDTH+1.1),style.light+.05,.85,.85,.85,1));
  }
 }
 if(meta.id==='glassline')for(const sector of SECTORS)for(const side of [-1,1])cyanRecords.push(at(sector.s,side*X(10.4),4.4,2.48,3.5,8.2,1));
 const material=(color,opacity,glow)=>basic(color,{map:glowTexture(glow),side:THREE.DoubleSide,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,opacity,toneMapped:false});
 const plane=new THREE.PlaneGeometry(1,1);
 const cyan=instanced(scene,plane,material(meta.accent,.25,'rgba(100,235,255,.85)'),cyanRecords);
 const amber=instanced(scene,plane,material(meta.color,.18,'rgba(255,192,105,.85)'),amberRecords);
 if(cyan)cyan.renderOrder=7;if(amber)amber.renderOrder=7;
}
// GLASSLINE race-control facility in the narrow departure canyon. A sloped
// cantilevered roof and long glazed observation gallery face the race deck;
// its separate bedrock piers carry the upper floor down to the canyon bed.
function buildGlasslineRaceControl(scene,palette,mobile){
 const s=LENGTH*.0155,p=sample(s,{}),q=qFromSample(p),body=[],frame=[],glass=[],lights=[],foundation=[],box=new THREE.BoxGeometry(1,1,1);
 const row=(a,x,y,z,w,h,d,rot=null,col)=>a.push(at(s,x,y,z,w,h,d,rot,col));
 const beam=(a,x0,y0,z0,x1,y1,z1,w,d)=>{
  const start=worldOffset(p,x0,y0,z0),end=worldOffset(p,x1,y1,z1),dir=end.clone().sub(start);
  a.push({pos:start.clone().add(end).multiplyScalar(.5),q:new THREE.Quaternion().setFromUnitVectors(V(0,1,0),dir.clone().normalize()),scale:V(w,dir.length(),d)});
 };
 // Four independently bedded concrete piers and diagonal cantilever braces.
 for(const z of [-12.8,12.8])for(const x of [-25,-17.5]){
  const foot=worldOffset(p,x,-2.1,z),ground=terrainY(foot.x,foot.z)-1.2,h=foot.y-ground;
  if(h>0)foundation.push({pos:V(foot.x,ground+h*.5,foot.z),q:qy(Math.atan2(-p.tx,-p.tz)),scale:V(2.6,h,3.2)});
  beam(frame,x,-7.3,z,-13,-1.0,z,1.15,1.05);
 }
 // Thick load-bearing lower deck, rail-side balcony and asymmetrical roof.
 row(foundation,-21,-1.9,0,12.6,2.1,33.6);
 row(body,-20.9,.15,0,13.0,1.15,34.1);
 row(frame,-24.7,2.15,0,3.0,3.25,30.2);
 row(frame,-20.3,.78,0,8.8,.32,29.7);
 row(body,-21.7,4.82,0,11.7,.68,33.9,qz(-.092));
 row(body,-15.4,4.22,0,4.9,.50,35.2,qz(-.085));
 row(frame,-14.9,1.0,0,3.0,.20,33.4);
 row(frame,-13.48,1.85,0,.13,.12,33.25);
 row(lights,-13.42,4.14,0,.12,.18,34.3);
 // Recessed panoramic windows, independent frames, a shallow front end bay.
 row(glass,-15.95,2.8,0,.20,2.92,29.8);
 for(let z=-14.4;z<=14.5;z+=3.6){row(frame,-15.79,2.8,z,.22,3.04,.25);row(frame,-13.49,1.43,z,.13,.85,.13);}
 for(const z of [-15.05,15.05]){
  row(body,-20.78,2.67,z,9.66,3.46,.42);
  row(glass,-20.1,2.97,z+(z>0?.24:-.24),6.55,1.42,.10);
  for(let k=-1;k<=1;k++)row(frame,-20.1+k*2.18,2.97,z+(z>0?.31:-.31),.19,1.57,.10);
 }
 // Roof service fins and a small antenna above the sculpted structural canopy.
 for(let z=-11.2;z<12;z+=3.7)row(frame,-24.1,5.25,z,3.0,.23,.23);
 row(frame,-24,6.39,-8,.24,2.6,.24);row(lights,-24,7.7,-8,.30,.24,.30);
 row(lights,-13.43,1.04,0,.10,.09,33.8);
 const materials=[['PIERS',palette.support,foundation],['SHELL',mat(0xb9c0b8,.21,.64),body],['FRAMING',mat(0x344955,.49,.54),frame],['GLAZING',mat(0x103b50,.63,.27,{emissive:0x124963,emissiveIntensity:.37}),glass],['GUIDE',emissive(0x83deeb,.85),lights]];
 for(const [name,m,records] of materials){const o=instanced(scene,box,m,records);if(o)o.name='GLASSLINE_RACE_CONTROL_'+name;}
 const sign=signTexture('RACE CONTROL','DIVISION 07 / GLASSLINE','cyan'),m=basic(0xffffff,{map:sign,side:THREE.DoubleSide});
 const label=meshAt(new THREE.PlaneGeometry(8.6,1.48),m,worldOffset(p,-20.78,1.84,15.35),q,null,scene);label.name='GLASSLINE_RACE_CONTROL_LABEL';
}
function monoGeometry(){
 const g=new THREE.CylinderGeometry(.42,.78,1,6,1,false);g.translate(0,.5,0);return g;
}
function buildMonoliths(scene,palette,mobile){
 const r=rng(508),body=[],trim=[],lights=[],cap=[],plinths=[],box=new THREE.BoxGeometry(1,1,1),baseGeo=new THREE.CylinderGeometry(1.0,1.19,1,6,1,false);
 // A series of deliberate basalt-grounded pylon groups, rather than a uniform
 // avenue of identical upright columns. At low basin ground, build dry platforms.
 const groups=[{f:.435,side:-1,n:3},{f:.484,side:1,n:3},{f:.533,side:-1,n:2},{f:.553,side:1,n:3},{f:.601,side:1,n:3},{f:.635,side:-1,n:2}];
 for(const a of groups)for(let j=0;j<a.n;j++){
  const s=LENGTH*(a.f+j*.0068),p=offsetAt(s,a.side*(45+j*16+r()*12),0),nt=nearestTrack(p.x,p.z),ground=terrainY(p.x,p.z,nt),w=5.3+r()*4.8,height=32+r()*35+j*5;
  if(nt.d<HALF_WIDTH+w+10)continue;
  const foot=Math.max(ground,-2.0),h=Math.max(1.4,foot-ground+1.8),q=qy(r()*.4-.2+Math.atan2(-p.tx,-p.tz));
  plinths.push({pos:V(p.x,ground+h*.5,p.z),q,scale:V(w*1.02,h,w*.88)});
  const y=ground+h;
  body.push({pos:V(p.x,y,p.z),q,scale:V(w,height,w*.69)});
  trim.push({pos:V(p.x,y+height*.49,p.z),q,scale:V(w*.39,height*.77,w*.71)});
  const dx=Math.sin(Math.atan2(-p.tx,-p.tz))*w*.4,dz=Math.cos(Math.atan2(-p.tx,-p.tz))*w*.4;
  lights.push({pos:V(p.x+dx,y+height*.60,p.z+dz),q,scale:V(.16,height*.42,.18)});
  cap.push({pos:V(p.x,y+height-.82,p.z),q,scale:V(w*.52,.53,w*.39)});
 }
 instanced(scene,baseGeo,palette.dark,plinths);instanced(scene,monoGeometry(),palette.body,body);instanced(scene,box,palette.metal,trim);instanced(scene,box,palette.cyan,lights);instanced(scene,box,palette.amber,cap);
 // Salt Mirror heliostat: a monumental standing segmented collector ring on a
 // grounded hexagonal island; real material geometry and visible structural forks.
 // Position is in the salt bowl, ahead-left of the signature race camera.
 const p=offsetAt(LENGTH*.588,-58,0),bed=terrainY(p.x,p.z),water=-2.5,plinthTop=Math.max(bed+4.2,water+2.55),center=V(p.x,plinthTop+34.1,p.z);
 const view=offsetAt(LENGTH*.55-28,0,0),angle=Math.atan2(view.x-p.x,view.z-p.z),group=new THREE.Group();group.name='GLASSLINE_HELIOSTAT';group.position.copy(center);group.rotation.y=angle;scene.add(group);
 const baseHeight=plinthTop-bed;
 const base=meshAt(baseGeo,mat(0x52505a,.10,.83),V(p.x,bed+baseHeight*.5,p.z),qy(angle),V(19,baseHeight,12.8),scene);base.name='GLASSLINE_HELIOSTAT_ISLAND';
 meshAt(baseGeo,palette.dark,V(p.x,plinthTop-.29,p.z),qy(angle),V(16.7,1.4,11.3),scene);
 const radius=28.2,outer=new THREE.Mesh(new THREE.TorusGeometry(radius,2.0,6,mobile?52:72,TAU),palette.body);group.add(outer);
 const inner=new THREE.Mesh(new THREE.TorusGeometry(radius-2.5,.53,5,mobile?52:72,TAU),palette.metal);inner.position.z=.55;group.add(inner);
 const inlay=new THREE.Mesh(new THREE.TorusGeometry(radius+.1,.18,5,mobile?52:72,TAU),palette.amber);inlay.position.z=1.72;group.add(inlay);
 // Segmented radial panels divide the ring into twelve engineered collector sectors.
 const panels=[],bolts=[],spines=[];
 for(let i=0;i<12;i++){
  const a=TAU*i/12,ap=a+.11,x=Math.cos(a)*radius,y=Math.sin(a)*radius;
  panels.push({pos:V(x,y,0),q:qz(a),scale:V(5.5,4.0,5.05)});
  bolts.push({pos:V(Math.cos(ap)*(radius-2.45),Math.sin(ap)*(radius-2.45),1.6),q:qz(ap),scale:V(.4,1.65,.21)});
 }
 for(const side of [-1,1]){
  // Angled supports from physical plinth to lower collector, outside all lanes.
  const a=V(side*12.5,-34.3,0),b=V(side*18.4,-20.0,0),d=b.clone().sub(a);
  spines.push({pos:a.clone().add(b).multiplyScalar(.5),q:new THREE.Quaternion().setFromUnitVectors(V(0,1,0),d.normalize()),scale:V(4.3,a.distanceTo(b),5.8)});
  const a2=V(side*10.4,-34.4,-4.2),b2=V(side*20.3,-18.3,-2.0),d2=b2.clone().sub(a2);
  spines.push({pos:a2.clone().add(b2).multiplyScalar(.5),q:new THREE.Quaternion().setFromUnitVectors(V(0,1,0),d2.normalize()),scale:V(2.0,a2.distanceTo(b2),2.9)});
 }
 instanced(group,box,palette.metal,panels);instanced(group,box,palette.cyan,bolts);instanced(group,box,palette.dark,spines);
 buildGlasslineCanyonTraverse(scene,palette,mobile);
}
function buildGlasslineCanyonTraverse(scene,palette,mobile){
 // Monolith Reach: the old canyon crossing is a genuine elevated maintenance
 // truss, with massive separate angled basalt-steel abutments grounded into
 // the canyon walls. This is engineering scenery, not another common race gate.
 const s=LENGTH*.732,p=sample(s),q=qFromSample(p),ext=HALF_WIDTH+15.4,h=17.4,box=new THREE.BoxGeometry(1,1,1),spans=[],pylons=[],cables=[],rail=[],warm=[],baseGeo=new THREE.CylinderGeometry(.74,1,1,6,1,false);
 const bar=(a,b,w,d,arr)=>{const delta=b.clone().sub(a);arr.push({pos:a.clone().add(b).multiplyScalar(.5),q:new THREE.Quaternion().setFromUnitVectors(V(0,1,0),delta.clone().normalize()),scale:V(w,delta.length(),d)})};
 const v=(x,y,z=0)=>worldOffset(p,x,y,z);
 for(const side of [-1,1]){
  const footprint=offsetAt(s,side*(ext+1.7),0),gy=terrainY(footprint.x,footprint.z),deck=v(side*ext,h,0),crown=v(side*(ext+1.1),h+11.6,-1.0),base=V(footprint.x,gy-.45,footprint.z);
  const H=Math.max(2.3,Math.min(7.0,deck.y-gy*.99));
  pylons.push({pos:V(footprint.x,gy+H*.40,footprint.z),q:qy(Math.atan2(-p.tx,-p.tz)),scale:V(5.6,H,4.0)});
  bar(base,crown,3.75,5.5,spans);bar(base.clone().add(V(0,0,4.0)),deck.clone().add(V(0,0,1.7)),2.35,3.1,spans);
  const mid=base.clone().lerp(crown,.63);bar(mid,crown,1.1,5.9,rail);
  warm.push({pos:crown.clone(),q,scale:V(.72,.55,.82)});
  for(const t of [.35,.74])bar(crown,v(side*ext*t,h+.65,-1.9),.13,.13,cables);
 }
 // True Warren truss with open spaces between chords, an elevated inspection
 // catwalk and visible diagonal supports; all underside heights > 15m.
 spans.push(at(s,0,h,0,ext*2+1.1,1.02,4.1));
 for(const z of [-2.18,2.18]){
  spans.push(at(s,0,h+.68,z,ext*2,.32,.32));
  spans.push(at(s,0,h+4.05,z,ext*2,.43,.37));
  for(let j=0;j<10;j++){
   const a=-ext+j*ext*2/10,b=-ext+(j+1)*ext*2/10;
   bar(v(a,h+.7,z),v(b,h+4.05,z),.30,.35,rail);
   if(j%2===0)bar(v(a,h+4.05,z),v(a,h+.7,z),.25,.31,rail);
  }
  warm.push(at(s,0,h-.57,z,ext*2,.13,.16));
 }
 const a=instanced(scene,baseGeo,palette.support,pylons);if(a)a.name='GLASSLINE_CANYON_TRAVERSE_FOUNDATIONS';
 const b=instanced(scene,box,palette.dark,spans);if(b)b.name='GLASSLINE_CANYON_TRAVERSE_CHORDS';
 instanced(scene,box,palette.metal,rail);instanced(scene,new THREE.CylinderGeometry(.5,.5,1,mobile?6:9),palette.support,cables);instanced(scene,box,palette.amber,warm);
 meshAt(new THREE.PlaneGeometry(15.6,2.45),basic(0xffffff,{map:signTexture('MONOLITH REACH','GEO-TRANSIT / CANYON SPAN 04','#ffbf76'),side:THREE.DoubleSide}),v(0,h+1.9,2.42),q,null,scene);
}

function createSky(scene,loadOptions){
 const tex=loadTrackTexture('assets/'+getCourse().sky,loadOptions);
 tex.colorSpace=THREE.SRGBColorSpace;tex.wrapS=THREE.RepeatWrapping;tex.minFilter=THREE.LinearMipmapLinearFilter;
 const material=new THREE.ShaderMaterial({
  uniforms:{skyMap:{value:tex},skyElevation:{value:({frostline:.39,orbital:.52,stratos:.40}[getCourse().id]??.225)},skyStretch:{value:({frostline:.78,orbital:.67,stratos:.68}[getCourse().id]??.62)}},side:THREE.BackSide,depthWrite:false,depthTest:true,toneMapped:false,
  vertexShader:'varying vec3 vDir;void main(){ vDir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
  fragmentShader:`uniform sampler2D skyMap; uniform float skyElevation; uniform float skyStretch; varying vec3 vDir;
    void main(){vec3 d=normalize(vDir); float u=fract(atan(d.z,d.x)/6.28318530718+.75);
     float v=clamp(skyElevation+asin(clamp(d.y,-1.,1.))*skyStretch,.035,.985);
     vec3 a=texture2D(skyMap,vec2(u,v)).rgb,b=texture2D(skyMap,vec2(1.-u,v)).rgb;
     vec3 col=mix((a+b)*.5,a,smoothstep(0.,.085,min(u,1.-u))); 
     gl_FragColor=vec4(col,1.); 
     #include <colorspace_fragment>
    }`
 });
 const mesh=new THREE.Mesh(new THREE.SphereGeometry(2100,44,24),material);mesh.frustumCulled=false;mesh.renderOrder=-100;scene.add(mesh);
 return {mesh,texture:tex};
}
// A physical saline lake basin under the moving sky-reflection layer. The
// mineral color field and raised broken crust are real opaque 3D surfaces,
// visible even without the custom mobile reflection shader.
function brineBaseTexture(){
 const r=rng(803);return canvasTexture(512,512,(ctx,w,h)=>{
  const d=ctx.createImageData(w,h);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const u=x/w*2-1,v=y/h*2-1,theta=Math.atan2(v,u),rad=Math.hypot(u,v),bend=.022*Math.sin(theta*7)+.019*Math.sin(theta*12+1.5),a=clamp((rad+bend-.55)/.4,0,1);
   const wave=Math.sin(u*31+v*13+Math.sin(v*19))*2.8+Math.cos(v*44-u*17)*1.8+(r()-.5)*4.5;
   const c=mix(0,1,a),b=smoothstep(.77,1,rad+bend),k=(y*w+x)*4;
   d.data[k]=mix(44,166,c)+b*20+wave;d.data[k+1]=mix(120,179,c)+b*11+wave;d.data[k+2]=mix(137,173,c)+b*6+wave;d.data[k+3]=255;
  }ctx.putImageData(d,0,0);
 });
}
function buildSaltCrust(scene,mobile){
 const pos=[],cols=[],uv=[],idx=[],n=mobile?82:128,cx=356,cz=153,rx=253,rz=333;
 const mineral=[C(0x79a9b1),C(0x98a8a5),C(0xbeb09b),C(0xe0d8c3),C(0xeae7d8)];
 const bands=[.76,.82,.88,.945,1.0],r=rng(811);
 // Irregular evaporite shore layers; their continuously varying outline avoids
 // a painted synthetic ellipse and gives dry salt, rusty mud and wet brine bands.
 for(let j=0;j<bands.length;j++)for(let i=0;i<=n;i++){
  const a=i*TAU/n,dr=.025*Math.sin(a*7+.8)+.013*Math.sin(a*13-1.3)+.006*Math.sin(a*23+j*.8);
  const rad=bands[j]+dr*(.58+j*.16),x=cx+Math.cos(a)*rx*rad,z=cz+Math.sin(a)*rz*rad;
  const y=-2.42+.031*j+.011*Math.sin(a*9+j*2);
  const c=mineral[j].clone().lerp(mineral[Math.max(0,j-1)],(.5+.5*Math.sin(a*11+1.4*j))*.26).multiplyScalar(.88+r()*.17);
  pos.push(x,y,z);cols.push(c.r,c.g,c.b);uv.push(x/32,z/32);
 }
 for(let j=0;j<bands.length-1;j++)for(let i=0;i<n;i++){const a=j*(n+1)+i,b=a+1,c=a+n+1,d=c+1;idx.push(a,b,c,b,d,c)}
 const shoreG=new THREE.BufferGeometry();shoreG.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));shoreG.setAttribute('color',new THREE.Float32BufferAttribute(cols,3));shoreG.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));shoreG.setIndex(idx);shoreG.computeVertexNormals();
 const shore=new THREE.Mesh(shoreG,mat(0xffffff,.035,.83,{vertexColors:true,side:THREE.DoubleSide}));shore.name='GLASSLINE_EVAPORITE_SHORE';scene.add(shore);
 // Small irregular raised salt polygons around the exposed margin. These
 // geometric tiles and seams catch real directional light on the approach.
 const tiles=[],tc=[],tu=[],ti=[],step=mobile?17:13.5,pale=C(0xf0e9d5),sand=C(0xc9b79d);
 for(let row=-26;row<=26;row++)for(let col=-21;col<=21;col++){
  const x=cx+step*(col+(row%2)*.5)+(r()-.5)*2.5,z=cz+step*.866*row+(r()-.5)*2.5;
  const rad=Math.hypot((x-cx)/rx,(z-cz)/rz);
  const a=Math.atan2((z-cz)/rz,(x-cx)/rx),shift=.026*Math.sin(a*7+.8)+.013*Math.sin(a*13-1.3);
  if(rad<.806+shift+(r()-.5)*.044||rad>.995+shift||r()<.19)continue;
  const y=-2.38+rad*.097+r()*.012,rr=step*(.536+r()*.019),base=tiles.length/3,color=pale.clone().lerp(sand,r()*.24).multiplyScalar(.93+r()*.09);
  tiles.push(x,y+.014,z);tc.push(color.r,color.g,color.b);tu.push(.5,.5);
  for(let k=0;k<6;k++){const angle=k*TAU/6+Math.PI/6,rad2=rr*(.985+r()*.025);tiles.push(x+Math.cos(angle)*rad2,y,z+Math.sin(angle)*rad2);const c=color.clone().multiplyScalar(.92+r()*.08);tc.push(c.r,c.g,c.b);tu.push(.5+Math.cos(angle)*.5,.5+Math.sin(angle)*.5)}
  for(let k=0;k<6;k++)ti.push(base,base+1+(k+1)%6,base+1+k);
 }
 // The signature route skims a shallow salt tongue extending inland from
 // the western margin. Unlike the distant ring of crust, this physical bank
 // is readable at race-camera height and frames the brine collector island.
 const shoals=[{x:293,z:274,rx:47,rz:33,phase:.3},{x:335,z:317,rx:34,rz:21,phase:1.8}];
 const saltBankPos=[],saltBankCol=[],saltBankIdx=[],saltBankUV=[],steps=mobile?52:72;
 const bankColors=[C(0xf5ebd8),C(0xe4dcca),C(0xcab79c),C(0x9ea6a0),C(0x719ba8)];
 for(const a of shoals){
  const base=saltBankPos.length/3,radii=[.08,.45,.70,.90,1.08];
  for(let j=0;j<radii.length;j++)for(let k=0;k<=steps;k++){
   const theta=k*TAU/steps,shape=.92+.08*Math.sin(theta*5+a.phase)+.055*Math.sin(theta*9-a.phase)+.022*Math.sin(theta*13);
   const rad=radii[j]*shape,x=a.x+Math.cos(theta)*a.rx*rad,z=a.z+Math.sin(theta)*a.rz*rad,y=-2.18-j*.051+.025*Math.sin(theta*6+j*.8);
   const c=bankColors[j].clone().multiplyScalar(.94+r()*.10);saltBankPos.push(x,y,z);saltBankCol.push(c.r,c.g,c.b);saltBankUV.push(x/18,z/18);
  }
  for(let j=0;j<radii.length-1;j++)for(let k=0;k<steps;k++){const i=base+j*(steps+1)+k,b=i+1,c=i+steps+1,d=c+1;saltBankIdx.push(i,b,c,b,d,c)}
  const cell=mobile?7.9:6.5;
  for(let row=-8;row<=8;row++)for(let col=-9;col<=9;col++){
   const x=a.x+cell*(col+(row%2)*.5)+(r()-.5)*.22,z=a.z+cell*.866*row+(r()-.5)*.22,
     rad=Math.hypot((x-a.x)/a.rx,(z-a.z)/a.rz);
   if(rad>.85+r()*.025||r()<.045)continue;
   const y=-2.125-rad*.205+r()*.009,rr=cell*(.545+r()*.012),base=tiles.length/3,c=pale.clone().lerp(sand,r()*.28).multiplyScalar(.95+r()*.06);
   tiles.push(x,y+.012,z);tc.push(c.r,c.g,c.b);tu.push(.5,.5);
   for(let k=0;k<6;k++){const th=k*TAU/6+Math.PI/6,w=rr*(.982+r()*.032);tiles.push(x+Math.cos(th)*w,y,z+Math.sin(th)*w);const v=c.clone().multiplyScalar(.92+r()*.08);tc.push(v.r,v.g,v.b);tu.push(.5+Math.cos(th)*.5,.5+Math.sin(th)*.5)}
   for(let k=0;k<6;k++)ti.push(base,base+1+(k+1)%6,base+1+k);
  }
 }
 const bankG=new THREE.BufferGeometry();bankG.setAttribute('position',new THREE.Float32BufferAttribute(saltBankPos,3));bankG.setAttribute('color',new THREE.Float32BufferAttribute(saltBankCol,3));bankG.setAttribute('uv',new THREE.Float32BufferAttribute(saltBankUV,2));bankG.setIndex(saltBankIdx);bankG.computeVertexNormals();
 const bank=new THREE.Mesh(bankG,mat(0xffffff,.025,.88,{vertexColors:true,side:THREE.DoubleSide}));bank.name='GLASSLINE_SALT_TONGUE_SHOALS';scene.add(bank);
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(tiles,3));g.setAttribute('color',new THREE.Float32BufferAttribute(tc,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(tu,2));g.setIndex(ti);g.computeVertexNormals();
 const crust=new THREE.Mesh(g,mat(0xffffff,.035,.81,{vertexColors:true}));crust.name='GLASSLINE_SALT_POLYGON_CRUST';scene.add(crust);
}
function createSaltMirror(scene,skyTexture,mobile){
 const lakeGeo=new THREE.CircleGeometry(1,mobile?74:112),base=new THREE.Mesh(lakeGeo,mat(0xe6f1ea,.15,.29,{map:brineBaseTexture()}));
 base.name='GLASSLINE_BRINE_BASIN';base.rotation.x=-Math.PI/2;base.position.set(356,-2.57,153);base.scale.set(253,333,1);scene.add(base);
 const uniforms={skyMap:{value:skyTexture},clockTime:{value:0},mobileQuality:{value:mobile?1:0},waterOpacity:{value:.62}};
 const material=new THREE.ShaderMaterial({uniforms,transparent:true,opacity:.62,depthWrite:false,side:THREE.DoubleSide,
  vertexShader:`varying vec3 vWorld;varying vec2 vUV;void main(){vUV=uv;vec4 w=modelMatrix*vec4(position,1.);vWorld=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
  fragmentShader:`uniform sampler2D skyMap;uniform float clockTime;uniform float mobileQuality;uniform float waterOpacity;varying vec3 vWorld;varying vec2 vUV;
  vec3 skyAt(vec3 d){float u=fract(atan(d.z,d.x)/6.28318530718+.75);float v=clamp(.225+asin(clamp(d.y,-1.,1.))*.62,.035,.985);
    vec3 a=texture2D(skyMap,vec2(u,v)).rgb,b=texture2D(skyMap,vec2(1.-u,v)).rgb;
    return mix((a+b)*.5,a,smoothstep(0.,.085,min(u,1.-u)));}
  void main(){
    float radial=length(vUV*2.-1.);if(radial>1.)discard;
    vec3 eye=normalize(cameraPosition-vWorld);
    float wave=sin(vWorld.x*.087+vWorld.z*.044+clockTime*.56),wave2=cos(vWorld.x*.026-vWorld.z*.129-clockTime*.31);
    vec3 n=normalize(vec3(.008*wave,1.,.009*wave2)),d=reflect(-eye,n),reflection=skyAt(d);
    float fresnel=.36+.59*pow(1.-clamp(dot(eye,n),0.,1.),3.);
    float shimmer=.018*sin(vWorld.x*.46+vWorld.z*.28+clockTime*.35)+.011*cos(vWorld.x*.58-vWorld.z*.38);
    vec3 mineral=mix(vec3(.047,.124,.147),vec3(.17,.20,.17),smoothstep(.52,.88,radial))+shimmer;
    vec3 col=mix(mineral,reflection,fresnel);
    float glint=pow(max(dot(d,normalize(vec3(.06,.19,-1.))),0.),110.);col+=vec3(.31,.125,.036)*glint;
    float haze=1.-exp(-.0000019*dot(cameraPosition-vWorld,cameraPosition-vWorld));col=mix(col,vec3(.27,.31,.36),haze*.47);
    gl_FragColor=vec4(col,(1.-smoothstep(.88,1.,radial))*waterOpacity);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`});
 const lake=new THREE.Mesh(lakeGeo,material);lake.name='GLASSLINE_SALT_MIRROR';lake.rotation.x=-Math.PI/2;lake.position.set(356,-2.5,153);lake.scale.set(253,333,1);lake.renderOrder=1;scene.add(lake);
 buildSaltCrust(scene,mobile);
 return {mesh:lake,uniforms};
}
// NOCTURNE: individually authored facade and emission atlases; three physical tower silhouettes.
function cityFacade(seed,accent,style){
 function fac(emission){
  const r=rng(seed);
  const tex=canvasTexture(256,512,(ctx,w,h)=>{
   const bg=ctx.createLinearGradient(0,0,w,0);bg.addColorStop(0,emission?'#000000':'#111e2a');bg.addColorStop(.47,emission?'#02040a':style?'#293349':'#21334a');bg.addColorStop(1,emission?'#000000':'#0b1422');ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
   const cols=style?5:8,rows=style?32:25,cw=w/cols,ch=h/rows;
   for(let row=0;row<rows;row++){
    const service=row%(style?9:7)===0;
    if(service){ctx.fillStyle=emission?'#030508':'#0c192b';ctx.fillRect(0,row*ch,w,ch*.8);for(let k=0;k<8;k++){ctx.fillStyle=emission?(k%3===0?accent:'#030508'):(k%3===0?accent:'#34485d');ctx.fillRect(k*w/8+6,row*ch+ch*.32,w/8-12,2)}}
    for(let col=0;col<cols;col++){
     const lit=r()<.24+(row%6===2?.19:0),warm=r()<.23,variation=r(),frame=r();if(service)continue;
     const x=col*cw+3,y=row*ch+3,inset=style?cw*.14:0,ww=cw-6-inset*2,hh=ch-(style?4:7);
     ctx.fillStyle=lit?(warm?'#e6b071':accent):emission?'#000207':(variation<.43?'#243852':'#14293b');ctx.fillRect(x+inset,y,ww,hh);
     if(lit){ctx.fillStyle=emission?'rgba(240,250,255,.64)':'rgba(238,246,255,.40)';ctx.fillRect(x+inset+2,y+1,ww-4,2)}
     ctx.fillStyle=emission?'#010306':frame>.3?'#0c1b2a':'#34495c';ctx.fillRect(x+inset+ww*.52,y,1,hh);
     if(!emission){ctx.fillStyle='rgba(109,160,190,.17)';ctx.fillRect(x+1,y+1,1,hh)}
    }
   }
   for(let col=0;col<=cols;col++){ctx.fillStyle=emission?'#010204':'#0b1827';ctx.fillRect(col*cw-1,0,3,h)}
   ctx.fillStyle=emission?accent:'#42647c';ctx.fillRect(0,0,1,h);ctx.fillRect(w-1,0,1,h);
  });tex.anisotropy=4;return tex;
 }return {map:fac(false),emissiveMap:fac(true)};
}
function cityTowerGeometry(tapered=false){
 const pos=[],uv=[],idx=[],ring=[[-.36,-.5],[.36,-.5],[.5,-.36],[.5,.36],[.36,.5],[-.36,.5],[-.5,.36],[-.5,-.36]];
 const levels=tapered?[[-.5,1],[.16,1],[.32,.79],[.5,.70]]:[[-.5,1],[.38,1],[.50,.88]];
 for(let i=0;i<8;i++){const a=ring[i],b=ring[(i+1)%8],k=pos.length/3;
  for(const [y,r] of levels){pos.push(a[0]*r,y,a[1]*r,b[0]*r,y,b[1]*r);uv.push(0,y+.5,1,y+.5)}
  for(let j=0;j<levels.length-1;j++){const q=k+j*2;idx.push(q,q+2,q+1,q+1,q+2,q+3)}
 }
 for(let which=0;which<2;which++){const [y,r]=levels[which?levels.length-1:0],base=pos.length/3;pos.push(0,y,0);uv.push(.5,.5);
  for(const [x,z] of ring){pos.push(x*r,y,z*r);uv.push(x+.5,z+.5)}
  for(let i=0;i<8;i++){const a=base+1+i,b=base+1+(i+1)%8;idx.push(base,which?b:a,which?a:b)}
 }
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return g;
}
// One compact authored atlas for all wayfinding and corporate physical signage.
// The graphics are restrained commuter/transport typography rather than random neon.
function citySignAtlas(entries){
 const cols=3,rows=4,tw=384,th=128;
 const map=canvasTexture(cols*tw,rows*th,(ctx,w,h)=>{
  ctx.fillStyle='#07121e';ctx.fillRect(0,0,w,h);
  entries.forEach((e,i)=>{
   const x=(i%cols)*tw,y=Math.floor(i/cols)*th;ctx.save();ctx.translate(x,y);
   const commercial=e.kind==='brand',light=e.kind==='way',bg=light?'#e1e8e9':'#0c1a29',fg=light?'#1c3346':'#e8f3f4',accent=e.accent||'#75c7d8';
   ctx.fillStyle=bg;ctx.fillRect(3,3,tw-6,th-6);ctx.strokeStyle=light?'#72919c':'#4c687e';ctx.lineWidth=2;ctx.strokeRect(5,5,tw-10,th-10);
   if(commercial){
    ctx.fillStyle=accent;ctx.fillRect(18,24,6,80);ctx.fillRect(31,24,3,80);
    ctx.textAlign='left';ctx.textBaseline='middle';ctx.fillStyle=fg;ctx.font='900 47px Arial';ctx.fillText(e.title,48,49);ctx.fillStyle=accent;ctx.font='bold 18px Arial';ctx.fillText(e.sub,48,94);
   }else{
    ctx.fillStyle=accent;ctx.fillRect(12,12,72,104);ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=light?'#112c3d':'#071521';ctx.font='900 31px Arial';ctx.fillText(e.num||'04',48,38);
    ctx.lineWidth=8;ctx.strokeStyle=ctx.fillStyle;ctx.lineCap='square';ctx.lineJoin='miter';
    ctx.beginPath();if(e.dir==='left'){ctx.moveTo(63,80);ctx.lineTo(32,80);ctx.lineTo(46,66);ctx.moveTo(32,80);ctx.lineTo(46,94)}else if(e.dir==='right'){ctx.moveTo(33,80);ctx.lineTo(64,80);ctx.lineTo(50,66);ctx.moveTo(64,80);ctx.lineTo(50,94)}else{ctx.moveTo(48,99);ctx.lineTo(48,66);ctx.lineTo(34,80);ctx.moveTo(48,66);ctx.lineTo(62,80)}ctx.stroke();
    ctx.textAlign='left';ctx.fillStyle=fg;ctx.font='900 31px Arial';ctx.fillText(e.title,100,41);ctx.font='bold 17px Arial';ctx.fillStyle=light?'#43616f':accent;ctx.fillText(e.sub,101,83);ctx.font='bold 11px Arial';ctx.fillText('CITYLINK TRANSPORT AUTHORITY',102,106);
   }
   ctx.restore();
  });
 });map.anisotropy=4;return map;
}
function buildCitySigns(scene,records,entries){
 const positions=[],uv=[],indices=[],ncols=3,nrows=4;
 for(const r of records){
  const a=positions.length/3,u0=(r.tile%ncols+.012)/ncols,u1=(r.tile%ncols+.988)/ncols,v0=1-(Math.floor(r.tile/ncols)+.988)/nrows,v1=1-(Math.floor(r.tile/ncols)+.012)/nrows;
  for(const [x,y] of [[-1,-1],[1,-1],[1,1],[-1,1]]){const p=V(x*r.w*.5,y*r.h*.5,0).applyQuaternion(r.q).add(r.pos);positions.push(p.x,p.y,p.z)}
  uv.push(u0,v0,u1,v0,u1,v1,u0,v1);indices.push(a,a+1,a+2,a,a+2,a+3);
 }
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();
 const m=new THREE.Mesh(g,basic(0xffffff,{map:citySignAtlas(entries),side:THREE.DoubleSide}));m.name='NOCTURNE_CIVIC_WAYFINDING';scene.add(m);
}
function buildCity(scene,palette,mobile){
 const rnd=rng(4041),grid=[],bodies=Array.from({length:3},()=>[[],[]]),roofs=[],crowns=[],vertical=[],warm=[],antenna=[],street=[],collars=[],box=new THREE.BoxGeometry(1,1,1);
 const facMat=[cityFacade(116,'#83c8de',0),cityFacade(177,'#c4a9d7',1)].map(maps=>mat(0x96adbe,.37,.34,{...maps,emissive:0xffffff,emissiveIntensity:.91})),roofMat=mat(0x23394f,.48,.5);
 const beams=[],glass=[],lights=[],signBacks=[],signs=[],sites=[],districtSites=[];
 const atriumShells=[],atriumFloors=[],atriumCores=[],atriumRings=[],reactorStacks=[],reactorVessels=[],pipeRuns=[],collarRings=[],serviceWalks=[];
 const paletteGlass=mat(0x294b69,.25,.34,{transparent:true,opacity:.45,depthWrite:false});
 const entries=[
  {kind:'way',num:'01',title:'METRO GATE',sub:'CENTRAL / MAINLINE',dir:'ahead',accent:'#8fcbd4'},
  {kind:'way',num:'02',title:'SKYLINE',sub:'SWITCHBACK / SLOW',dir:'right',accent:'#d6b37a'},
  {kind:'way',num:'03',title:'CHICANE',sub:'AIRBRAKE / TECHNICAL',dir:'left',accent:'#d6b37a'},
  {kind:'way',num:'04',title:'GLASS DIST.',sub:'EAST / CITYLINK',dir:'ahead',accent:'#8fcbd4'},
  {kind:'way',num:'05',title:'NIGHT LOOP',sub:'INTERCHANGE / EXIT 05',dir:'right',accent:'#8fcbd4'},
  {kind:'way',num:'06',title:'REACTOR',sub:'SERVICE / KEEP CLEAR',dir:'ahead',accent:'#d6b37a'},
  {kind:'brand',title:'NEXUS',sub:'EXCHANGE / TOWER 03',accent:'#a8d9e2'},
  {kind:'brand',title:'PHASE',sub:'CENTRAL METRO / 03',accent:'#d6b37a'},
  {kind:'brand',title:'CITYLINK',sub:'SKY TRANSIT TERMINAL',accent:'#91bdc8'},
  {kind:'brand',title:'VECTOR',sub:'ENERGY SYSTEMS / 06',accent:'#d6b37a'},
  {kind:'way',num:'03',title:'HARD LEFT',sub:'AIRBRAKE / NEON CHICANE',dir:'left',accent:'#e6b979'},
  {kind:'brand',title:'ARRAY 06',sub:'COOLING / SERVICE ACCESS',accent:'#d6b37a'}
 ];
 meshAt(new THREE.PlaneGeometry(2360,2700),mat(0x142537,.25,.56),V(150,-16.5,145),qx(-Math.PI/2),null,scene);
 for(let x=-870;x<1260;x+=67)street.push({pos:V(x,-15.8,130),scale:V(.8,.12,2180)});
 for(let z=-930;z<1220;z+=67)street.push({pos:V(180,-15.8,z),scale:V(2180,.12,.65)});
 instanced(scene,box,basic(0x385b7c),street);
 function site(f,side,off,w,d){
  for(let k=0;k<8;k++){const p=offsetAt(LENGTH*f,side*(off+k*6),0),r=Math.hypot(w,d)*.52,nt=nearestTrack(p.x,p.z);
   if(nt.d>HALF_WIDTH+12+r&&sites.every(a=>Math.hypot(p.x-a.x,p.z-a.z)>a.r+r+4)){const a={x:p.x,z:p.z,deck:p.y,base:terrainY(p.x,p.z)+.1,r,w,d,f,side};sites.push(a);return a}}
  return null;
 }
 // Bespoke skyline landmarks reserve their own ground footprints first.
 const phase=site(.374,-1,43,26,22),nexusA=site(.384,1,65,26,22),nexusB=site(.397,1,75,22,21),
  terminalA=site(.58,1,59,31,27),terminalB=site(.602,1,67,25,23),vector=site(.879,-1,57,29,26);
 // Precinct reservations are a second layer. Keep the original site list and RNG
 // consumption unchanged, so PHASE/NEXUS and the signature chicane don't drift.
 function precinct(f,side,off,w,d,reserve=24){
  for(let k=0;k<9;k++){const p=offsetAt(LENGTH*f,side*(off+k*5),0),r=Math.hypot(w,d)*.53,nt=nearestTrack(p.x,p.z);
   if(nt.d>HALF_WIDTH+12+r&&[...sites,...districtSites].every(a=>Math.hypot(p.x-a.x,p.z-a.z)>a.r+r+5)){
    const a={x:p.x,z:p.z,deck:p.y,base:terrainY(p.x,p.z)+.10,r,w,d,f,side,reserve};districtSites.push(a);return a}
  }
  return null;
 }
 const glassA=precinct(.637,-1,58,28,24,26),glassB=precinct(.652,1,55,26,23,23),
  energyA=precinct(.956,-1,58,31,29,29),energyB=precinct(.970,-1,76,29,27,29),energyC=precinct(.960,1,53,31,24,26);

 function addBuilding(x,z,w,d,h,variant=0,hero=false){
  const rot=Math.floor(rnd()*2)?Math.PI/2:0,q=qy(rot),base=terrainY(x,z)+.1;
  const shape=hero?2:(h>95&&rnd()<.52?2:rnd()<.57?1:0),top=shape===2?.70:shape===1?.88:1;
  bodies[shape][variant].push({pos:V(x,base+h*.5,z),q,scale:V(w,h,d)});roofs.push({pos:V(x,base+h+.38,z),q,scale:V(w*top+.65,.78,d*top+.65)});
  if(shape!==2&&h>83){collars.push({pos:V(x,base+h*.53,z),q,scale:V(w+.58,1.25,d+.58)});const light=variant?warm:vertical,sx=rot===0?w/2:d/2,sz=rot===0?d/2:w/2;light.push({pos:V(x,base+h*.53,z+sz+.31),scale:V(sx*1.98,.18,.15)})}
  if(hero||rnd()<.38){const wh=w*top*(.51+rnd()*.18),dh=d*top*(.57+rnd()*.12),sh=4+rnd()*12;
   crowns.push({pos:V(x,base+h+sh*.5,z),q,scale:V(wh,sh,dh)});const az=rnd()<.5?1:-1;
   antenna.push({pos:V(x+az*w*.13,base+h+sh+4,z),scale:V(.45,8,.45)});warm.push({pos:V(x+az*w*.13,base+h+sh+8.1,z),scale:V(.56,.56,.56)});
  }
  if(hero||rnd()<.37){const sx=rot===0?w/2:d/2,sz=rot===0?d/2:w/2,c=variant?warm:vertical,lower=shape===2?.64:.84;
   c.push({pos:V(x-sx-.1,base+h*(lower*.5+.02),z+sz*.31),scale:V(.13,h*lower,.17)});
   c.push({pos:V(x+sx+.1,base+h*(lower*.5+.02),z-sz*.31),scale:V(.13,h*lower,.17)});
   c.push({pos:V(x,base+h-.35,z+sz*top+.16),scale:V(sx*top*1.55,.16,.18)});
  }grid.push({x,z,r:Math.hypot(w,d)*.46});
 }
 const spacing=mobile?57:47;for(let gx=-710;gx<1050;gx+=spacing)for(let gz=-750;gz<1020;gz+=spacing){
  const x=gx+(rnd()-.5)*15,z=gz+(rnd()-.5)*15,nt=nearestTrack(x,z),w=13+rnd()*22,d=13+rnd()*24,radius=Math.hypot(w,d)*.5;
  // Exclusion radius creates purposeful public precincts around our landmarks.
  if(nt.d<HALF_WIDTH+13+radius||nt.d>350+60*rnd()||sites.some(a=>Math.hypot(x-a.x,z-a.z)<a.r+radius+9))continue;
  const near=1-smoothstep(45,220,nt.d),h=22+rnd()*53+near*(nt.p.y*.9+19)+rnd()*near*28;
  const excluded=districtSites.some(a=>Math.hypot(x-a.x,z-a.z)<a.r+radius+a.reserve);
  // Even excluded generic blocks consume exactly their original random sequence.
  const lists=excluded?[...bodies.flat(),roofs,crowns,vertical,warm,antenna,collars,grid]:null,counts=lists?.map(a=>a.length);
  addBuilding(x,z,w,d,h,Math.floor(rnd()*2));
  if(excluded)lists.forEach((a,i)=>{a.length=counts[i]});
 }
 function panel(tile,pos,q,w,h,support=false){
  signBacks.push({pos:pos.clone().add(V(0,0,-.15).applyQuaternion(q)),q,scale:V(w+.34,h+.30,.31)});
  signs.push({tile,pos:pos.clone().add(V(0,0,.018).applyQuaternion(q)),q,w,h});
  if(support){const base=terrainY(pos.x,pos.z),h=Math.max(3,pos.y-base-.5);antenna.push({pos:V(pos.x,base+h*.5,pos.z),scale:V(.62,h,.69)})}
 }
 function facadePanel(a,tile,height,w,h,previewF=a.f){
  if(!a)return;const target=offsetAt(LENGTH*(previewF-.033),0,0),dx=target.x-a.x,dz=target.z-a.z;
  // Signs supported on the actual axis-aligned building facade, facing the approaching view.
  if(Math.abs(dx/a.w)>Math.abs(dz/a.d)){const sign=Math.sign(dx);panel(tile,V(a.x+sign*(a.w*.5+.35),height,a.z),qy(sign*Math.PI*.5),w,h)}
  else{const sign=Math.sign(dz);panel(tile,V(a.x,height,a.z+sign*(a.d*.5+.35)),qy(sign===1?0:Math.PI),w,h)}
 }
 function tower(a,shape,variant,bottom,top,scale=1,dx=0,dz=0){
  if(!a)return;const h=top-bottom;if(h<1)return;
  const w=a.w*scale,d=a.d*scale; bodies[shape][variant].push({pos:V(a.x+dx,(bottom+top)*.5,a.z+dz),scale:V(w,h,d)});
  const cap=shape===2?.70:shape===1?.88:1;roofs.push({pos:V(a.x+dx,top+.42,a.z+dz),scale:V(w*cap+.73,.83,d*cap+.73)});
 }
 function brace(a,b,w,d,arr=beams){const delta=b.clone().sub(a);arr.push({pos:a.clone().add(b).multiplyScalar(.5),q:new THREE.Quaternion().setFromUnitVectors(V(0,1,0),delta.clone().normalize()),scale:V(w,delta.length(),d)})}
 // PHASE station: a broad layered transit concourse and covered platform, low enough
 // to frame the skyline rather than becoming another monotonous high-rise.
 if(phase){
  const top=phase.deck+11;
  tower(phase,0,0,phase.base,top);tower(phase,1,1,top,top+12,.58);
  roofs.push({pos:V(phase.x,phase.deck+4,phase.z),scale:V(phase.w+2.8,.7,phase.d+2.8)});
  const ext=phase.w*.52;
  for(const side of [-1,1]){beams.push({pos:V(phase.x+side*ext,phase.deck+6,phase.z),scale:V(.8,12,phase.d*.95)});lights.push({pos:V(phase.x+side*(ext+.25),phase.deck+4.4,phase.z),scale:V(.15,.16,phase.d*.84)})}
  facadePanel(phase,7,phase.deck+5.9,15.8,4.8,.36);
 }
 // NEXUS Exchange: visibly asymmetric high-rise pair, structured crown and sky lobby.
 function exchange(a,variant,h,topShift=0){
  if(!a)return;
  const mid=a.deck+8,upper=a.deck+h,lower=a.base;
  tower(a,0,variant,lower,mid,1);tower(a,1,1-variant,mid,upper,.83,topShift,0);
  tower(a,2,variant,upper,upper+22,.52,topShift,0);
  crowns.push({pos:V(a.x+topShift,upper+24,a.z),scale:V(4.7,4,.9*a.d*.5)});
  for(const side of [-1,1]){
   let px=a.x+side*(a.w*.46),z=a.z+a.d*.51;
   brace(V(px,mid-1,z),V(a.x+topShift+side*a.w*.30,upper+1,a.z+a.d*.44),.52,.64);
   lights.push({pos:V(px,mid+3,z+.15),scale:V(.16,5.5,.15)});
  }
  roofs.push({pos:V(a.x,mid,a.z),scale:V(a.w+1.4,1.05,a.d+1.4)});
 }
 exchange(nexusA,0,53,1.7);exchange(nexusB,1,36,-1.4);
 if(nexusA)facadePanel(nexusA,6,nexusA.deck+5.0,16.7,4.3,.36);
 function skyLobby(a,b,height,tile){
  if(!a||!b)return;
  const dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz),q=qy(-Math.atan2(dz,dx)),mid=V((a.x+b.x)*.5,height,(a.z+b.z)*.5);
  // Glass sky lobby links the two independent towers above the urban streets.
  beams.push({pos:mid.clone().add(V(0,-1.3,0)),q,scale:V(len,1.0,5.3)},{pos:mid.clone().add(V(0,2.2,0)),q,scale:V(len,.68,5.3)});
  glass.push({pos:mid.clone().add(V(0,.5,0)),q,scale:V(len,2.9,4.95)});
  const n=Math.ceil(len/4.6);for(let j=0;j<=n;j++)for(const side of [-1,1]){const loc=V(-len*.5+j*len/n,.5,side*2.6).applyQuaternion(q).add(mid);beams.push({pos:loc,q,scale:V(.24,3.02,.24)})}
  const approach=offsetAt(LENGTH*(a.f-.035),0,0),normal=V(0,0,1).applyQuaternion(q),sgn=normal.dot(V(approach.x-mid.x,0,approach.z-mid.z))>=0?1:-1,face=q.clone().multiply(qy(sgn<0?Math.PI:0)),signPos=mid.clone().add(V(0,2.1,sgn*2.84).applyQuaternion(q));
  panel(tile,signPos,face,Math.min(21,len*.54),3.4);
 }
 skyLobby(nexusA,nexusB,nexusA?nexusA.deck+24:80,6);
 // Glass District transit hub: bulky multi-level podium with taller, offset
 // faceted tower and functional sky concourse rather than more ad boards.
 if(terminalA){tower(terminalA,0,1,terminalA.base,terminalA.deck+8);tower(terminalA,2,0,terminalA.deck+8,terminalA.deck+54,.79,2.5,0);roofs.push({pos:V(terminalA.x,terminalA.deck+6,terminalA.z),scale:V(terminalA.w+2.3,.84,terminalA.d+2.3)});facadePanel(terminalA,8,terminalA.deck+4.1,19,4.8)}
 if(terminalB){tower(terminalB,1,0,terminalB.base,terminalB.deck+38);tower(terminalB,2,1,terminalB.deck+38,terminalB.deck+68,.6);}
 skyLobby(terminalA,terminalB,terminalA?terminalA.deck+19:65,8);
 // Reactor avenue service building: wider terraced volumes, dense ventilation
 // ribs, amber service-light indicators rather than saturated outline lighting.
 if(vector){tower(vector,0,0,vector.base,vector.deck+18);tower(vector,2,1,vector.deck+18,vector.deck+50,.64,0,1);
  for(let k=0;k<7;k++)crowns.push({pos:V(vector.x-vector.w*.43+k*vector.w*.86/6,vector.deck+16,vector.z+vector.d*.51),scale:V(.83,8,.8)});
  facadePanel(vector,9,vector.deck+5.6,17,4.6);
 }
 // GLASS DISTRICT / the sky atrium. A curved glazed shell around visible
 // circular floorplates and silver diagonal exoskeleton, visually unlike offices.
 function atrium(a,height,crownSide){
  if(!a)return;
  const base=a.base+2.3,top=a.deck+height,h=top-base,R=a.w*.46,D=a.d*.46,center=V(a.x,base,a.z),q=qy(crownSide*.28);
  // Grounded octagonal podium and arrival lobby; no hovering glass boxes.
  tower(a,1,0,a.base,a.deck-12,1);
  atriumShells.push({pos:center,q,scale:V(R,h,D)});
  atriumCores.push({pos:V(a.x,base+h*.48,a.z),q,scale:V(R*.40,h*.96,D*.40)});
  function profile(t){return t<.12?mix(.78,1,t/.12):t<.62?1-.05*(t-.12)/.50:t<.85?mix(.95,.66,(t-.62)/.23):mix(.66,.26,(t-.85)/.15)}
  for(let i=1;i<=10;i++){
   const t=i/11,rad=profile(t);
   atriumFloors.push({pos:V(a.x,base+h*t,a.z),q,scale:V(R*rad*.91,.62,D*rad*.91)});
   if(i%2===0)atriumRings.push({pos:V(a.x,base+h*t,a.z),q:qx(-Math.PI/2),scale:V(R*rad,D*rad,R*.85)});
  }
  for(let k=0;k<12;k++){
   const a0=k*TAU/12+crownSide*.28,a1=a0+crownSide*.17,at=(r,y,t)=>V(a.x+Math.cos(t)*R*r,base+h*y,a.z+Math.sin(t)*D*r);
   brace(at(.80,.01,a0),at(1.025,.32,a0),.35,.43,crowns);
   brace(at(1.025,.32,a0),at(.96,.62,a1),.35,.43,crowns);
   brace(at(.96,.62,a1),at(.63,.86,a1),.35,.43,crowns);
   brace(at(.63,.86,a1),at(.22,.997,a1),.29,.36,crowns);
   if(k%3===0)brace(at(1.02,.32,a0),at(.96,.62,a1+TAU/12),.26,.28,crowns);
  }
  // Illuminated civic entry bands, not saturated neon. Attach sign to actual podium.
  const target=offsetAt(LENGTH*(a.f-.03),0,0),dx=target.x-a.x,dz=target.z-a.z,n=V(dx,0,dz).normalize(),signQ=qy(Math.atan2(n.x,n.z)),loc=V(a.x,a.deck+4.1,a.z).addScaledVector(n,Math.max(R,D)+.15);
  signBacks.push({pos:loc.clone().addScaledVector(n,-.38),q:signQ,scale:V(9.4,3.8,.7)});
  panel(8,loc,signQ,9.1,3.3);
  lights.push({pos:V(a.x,a.deck+6.3,a.z).addScaledVector(n,Math.max(R,D)+.30),q:signQ,scale:V(9.4,.18,.23)});
 }
 atrium(glassA,46,1);atrium(glassB,29,-1);
 // Replace the stock city crossing with a curved transparent skywalk between
 // atriums. Its actual transverse arch ribs and steel floor are fully grounded.
 if(glassA||glassB){
  const s=LENGTH*.651,p=sample(s),q=qFromSample(p),h=16.8,ext=HALF_WIDTH+21.5,roofR=3.35;
  const roofPos=[],roofUv=[],roofIdx=[],seg=mobile?12:18;
  for(let x=0;x<2;x++)for(let j=0;j<=seg;j++){
   const a=j*Math.PI/seg,v=worldOffset(p,x?ext:-ext,h+Math.sin(a)*roofR,Math.cos(a)*3.10);roofPos.push(v.x,v.y,v.z);roofUv.push(x,j/seg);
  }
  for(let j=0;j<seg;j++){const a=j,b=j+1,c=seg+1+j,d=c+1;roofIdx.push(a,c,b,b,c,d)}
  const rg=new THREE.BufferGeometry();rg.setAttribute('position',new THREE.Float32BufferAttribute(roofPos,3));rg.setAttribute('uv',new THREE.Float32BufferAttribute(roofUv,2));rg.setIndex(roofIdx);rg.computeVertexNormals();
  const roof=new THREE.Mesh(rg,mat(0x719aad,.34,.22,{transparent:true,opacity:.60,depthWrite:false,side:THREE.DoubleSide,emissive:0x23465a,emissiveIntensity:.14}));roof.name='NOCTURNE_GLASS_DISTRICT_SKYWALK';scene.add(roof);
  beams.push(at(s,0,h-.20,0,ext*2+.5,.92,6.35));
  for(let j=0;j<11;j++){
   const x=mix(-ext,ext,j/10);
   for(let k=0;k<9;k++){const a=k*Math.PI/9,b=(k+1)*Math.PI/9;brace(worldOffset(p,x,h+Math.sin(a)*roofR,Math.cos(a)*3.11),worldOffset(p,x,h+Math.sin(b)*roofR,Math.cos(b)*3.11),.22,.24,crowns)}
  }
  for(const side of [-1,1]){beams.push(at(s,0,h+.02,side*3.13,ext*2,.25,.28));lights.push(at(s,0,h-.66,side*3.18,ext*2,.13,.17));
   const a=offsetAt(s,side*ext,-1),g=terrainY(a.x,a.z),H=Math.max(6,a.y-g+h);beams.push({pos:V(a.x,g+H*.5,a.z),scale:V(2.6,H,3.7)})}
  panel(8,worldOffset(p,0,h+.70,3.28),q,15.0,2.6);
 }
 // REACTOR AVENUE / VECTOR utility precinct: recognizable flared cooling
 // towers with real rings, mechanical manifolds, tanks and a conduit gantry.
 function coolingTower(a,height,radius){
  if(!a)return;const h=a.deck+height-a.base,R=radius,D=radius*.94;
  reactorStacks.push({pos:V(a.x,a.base,a.z),scale:V(R,h,D)});
  const bands=[[.045,.96],[.23,.71],[.51,.65],[.77,.75],[.975,.92]];
  for(const [t,rr] of bands){collarRings.push({pos:V(a.x,a.base+h*t,a.z),q:qx(-Math.PI/2),scale:V(R*rr,D*rr,R*.92)})}
  for(let j=0;j<10;j++){const a0=j*TAU/10,px=Math.cos(a0)*R*.90,pz=Math.sin(a0)*D*.90;
   brace(V(a.x+px,a.base+1.1,a.z+pz),V(a.x+px*.78,a.base+h*.24,a.z+pz*.78),.59,.62,crowns);
  }
  crowns.push({pos:V(a.x,a.base+4.3,a.z),scale:V(R*2.06,1.9,D*2.06)});
  // Real circular service platforms and guard rails allow access to the
  // cooling envelope, with grounded narrow mechanical risers and two amber markers.
  for(const [t,rr] of [[.52,.79],[.84,.96]]){
   const y=a.base+h*t,rx=R*rr,rz=D*rr;serviceWalks.push({pos:V(a.x,y,a.z),q:qx(-Math.PI/2),scale:V(rx,rz,1)});
   collarRings.push({pos:V(a.x,y+.89,a.z),q:qx(-Math.PI/2),scale:V(rx,rz,R*.72)});
   for(let j=0;j<10;j++){const t=j*TAU/10,p=V(a.x+Math.cos(t)*rx*.995,y+.45,a.z+Math.sin(t)*rz*.995);crowns.push({pos:p,scale:V(.14,.92,.14)})}
  }
  const approach=offsetAt(LENGTH*(a.f-.027),0,0),rad=V(approach.x-a.x,0,approach.z-a.z).normalize(),side=V(-rad.z,0,rad.x);
  for(const dir of [-1,1]){
   const x=V(a.x,a.base+1.2,a.z).addScaledVector(rad,R*.91).addScaledVector(side,dir*2.4),mid=V(a.x,a.base+h*.49,a.z).addScaledVector(rad,R*.69).addScaledVector(side,dir*2.4);
   pipe(x,mid,.38);warm.push({pos:mid.clone().add(V(0,.6,0)),scale:V(.39,.38,.39)});
  }
  if(a===energyA){const p=V(a.x,a.deck+2.4,a.z).addScaledVector(rad,R*.69+.45),q=qy(Math.atan2(rad.x,rad.z));panel(11,p,q,10.8,3.2)}
  return {x:a.x,y:a.base+h*.42,z:a.z};
 }
 function pipe(a,b,r,arr=pipeRuns){const d=b.clone().sub(a),len=d.length();if(len<.01)return;arr.push({pos:a.clone().add(b).multiplyScalar(.5),q:new THREE.Quaternion().setFromUnitVectors(V(0,1,0),d.normalize()),scale:V(r,len,r)})}
 const stackA=coolingTower(energyA,32,15.0),stackB=coolingTower(energyB,44,13.3);
 if(stackA&&stackB){
  const a=V(stackA.x,Math.min(stackA.y,stackB.y),stackA.z),b=V(stackB.x,a.y,stackB.z);
  pipe(a,b,1.8);pipe(a.clone().add(V(0,-3.3,0)),b.clone().add(V(0,-3.3,0)),1.0);
 }
 if(energyC){
  const a=energyC,level=a.deck+6;
  // The service building supports vertical pressure vessels on a real roof deck.
  tower(a,1,1,a.base,level,1);roofs.push({pos:V(a.x,level+.7,a.z),scale:V(a.w+1.6,1.26,a.d+1.4)});
  for(let j=0;j<3;j++){
   const x=a.x+(j-1)*8.2,top=level+13+j*2.2,base=level+1.34,R=3.65,h=top-base;
   reactorVessels.push({pos:V(x,base,a.z),scale:V(R,h,R)});
   for(const t of [.18,.78])collarRings.push({pos:V(x,base+h*t,a.z),q:qx(-Math.PI/2),scale:V(R,R,R)});
   pipe(V(x,top-.35,a.z),V(x,top+2.5,a.z),.68);
   warm.push({pos:V(x,base+h*.84,a.z+R*.98),scale:V(.6,.39,.25)});
  }
  pipe(V(a.x-10.1,level+3,a.z-5),V(a.x+10.1,level+3,a.z-5),.85);
  facadePanel(a,9,a.deck+1.7,17.0,4.3,.942);
 }
 if(energyA||energyB||energyC){
  const s=LENGTH*.975,p=sample(s),q=qFromSample(p),h=17.2,ext=HALF_WIDTH+17.8;
  for(const [z,r,y] of [[-1.6,1.45,h],[1.7,1.05,h+1.2]]){
   pipe(worldOffset(p,-ext,y,z),worldOffset(p,ext,y,z),r);
   for(const side of [-1,1]){
    const a=offsetAt(s,side*ext,0),g=terrainY(a.x,a.z),base=V(a.x,g,a.z),end=worldOffset(p,side*ext,y,z);
    pipe(base,end,r*.88);
   }
  }
  for(const side of [-1,1]){
   const a=offsetAt(s,side*(ext+.9),0),g=terrainY(a.x,a.z),H=Math.max(5,a.y-g+h);
   beams.push({pos:V(a.x,g+H*.5,a.z),scale:V(2.2,H,3.2)});
   warm.push(at(s,side*(ext-1),h-1.9,2.6,.65,.34,.25));
  }
  beams.push(at(s,0,h-2.1,0,ext*2+.6,.82,4.4));panel(9,worldOffset(p,0,h-2.05,2.45),q,13.2,2.5);
 }
 // Road navigation is physically angled toward approaching drivers. Sector labels
 // use restrained civic typography and actual course-curvature direction.
 const fList=[.036,.167,.348,.526,.704,.872];
 for(let i=0;i<fList.length;i++){
  const f=fList[i],s=LENGTH*f,p=sample(s),side=i%2?-1:1;
  let k=0;for(let ahead=18;ahead<=108;ahead+=9){const v=sample(s+ahead).k;if(Math.abs(v)>Math.abs(k))k=v}
  entries[i].dir=Math.abs(k)>.003?(k>0?'right':'left'):'ahead';
  const loc=worldOffset(p,side*(HALF_WIDTH+4.55),3.45,0),approach=offsetAt(s-42,0,3),q=qy(Math.atan2(approach.x-loc.x,approach.z-loc.z));
  panel(i,loc,q,7.2,2.6,true);
  // Explicit physical warning before the tight left turn in the signature scene.
  if(i===2){const j=LENGTH*.367,sp=sample(j),loc=worldOffset(sp,-(HALF_WIDTH+5.1),3.9,0),eye=offsetAt(j-46,0,3),q=qy(Math.atan2(eye.x-loc.x,eye.z-loc.z));panel(10,loc,q,6.8,2.5,true)}
 }
 // Existing physical skywalks remain for transit continuity. Distinct terminal
 // structure and office geometry above are visible as unique landmarks.
 for(const f of [.096,.289,.456,.918]){
  const s=LENGTH*f,h=14+(Math.floor(f*10)%3)*2,ext=HALF_WIDTH+18;
  beams.push(at(s,0,h,0,2*ext+3,1,5.5),at(s,0,h+3.1,0,2*ext+3,.55,5.5));
  for(let k=0;k<=8;k++){const x=mix(-ext,ext,k/8);beams.push(at(s,x,h+1.52,2.73,.22,3.25,.22),at(s,x,h+1.52,-2.73,.22,3.25,.22))}
  glass.push(at(s,0,h+1.6,0,ext*2,2.8,5.3));lights.push(at(s,0,h+.38,2.87,ext*2.05,.14,.17),at(s,0,h+.38,-2.87,ext*2.05,.14,.17));
  for(const side of [-1,1]){const p=offsetAt(s,side*ext,-1),g=terrainY(p.x,p.z),height=Math.max(6,p.y-g+h);beams.push({pos:V(p.x,g+height*.5,p.z),scale:V(2.8,height,4.2)})}
 }
 [box,cityTowerGeometry(false),cityTowerGeometry(true)].forEach((g,i)=>{for(let v=0;v<2;v++)instanced(scene,g,facMat[v],bodies[i][v])});
 instanced(scene,box,roofMat,roofs);instanced(scene,box,roofMat,collars);instanced(scene,box,palette.metal,crowns);instanced(scene,box,palette.cyan,vertical);instanced(scene,box,palette.amber,warm);instanced(scene,box,palette.body,antenna);
 // Native curved glass and utility equipment use a few instanced geometry batches.
 const lathe=(points,segments=mobile?12:18)=>new THREE.LatheGeometry(points.map(([x,y])=>new THREE.Vector2(x,y)),segments);
 const shell=lathe([[.78,0],[1,.12],[1,.36],[.95,.62],[.66,.85],[.26,.98],[.05,1]]),floorGeo=new THREE.CylinderGeometry(1,1,1,mobile?12:18,1);
 const glassShellMat=mat(0x93b6c5,.42,.22,{transparent:true,opacity:.52,depthWrite:false,side:THREE.DoubleSide,emissive:0x3c6675,emissiveIntensity:.185});
 const shellMesh=instanced(scene,shell,glassShellMat,atriumShells);if(shellMesh)shellMesh.name='NOCTURNE_ELLIPTIC_GLASS_ATRIUMS';
 instanced(scene,floorGeo,mat(0xb8c9d2,.40,.41,{emissive:0x345466,emissiveIntensity:.19}),atriumFloors);instanced(scene,floorGeo,palette.dark,atriumCores);
 const cooling=lathe([[1,0],[.96,.045],[.71,.23],[.65,.51],[.75,.77],[.92,.975],[.94,1],[.84,1],[.81,.965]],mobile?14:20);
 const coolMat=mat(0x82939a,.23,.65,{map:palette.metal.map,side:THREE.DoubleSide,emissive:0x252c31,emissiveIntensity:.07}),stackMesh=instanced(scene,cooling,coolMat,reactorStacks);if(stackMesh)stackMesh.name='NOCTURNE_VECTOR_COOLING_STACKS';
 const vessel=lathe([[0,0],[.62,.035],[.91,.105],[1,.19],[1,.81],[.91,.895],[.62,.965],[0,1]],mobile?12:16);
 const vesselMesh=instanced(scene,vessel,mat(0x75919c,.61,.37),reactorVessels);if(vesselMesh)vesselMesh.name='NOCTURNE_VECTOR_PRESSURE_VESSELS';
 instanced(scene,new THREE.CylinderGeometry(1,1,1,mobile?8:12,1),mat(0x53656e,.58,.5),pipeRuns);
 const ringGeo=new THREE.TorusGeometry(1,.035,4,mobile?14:20);instanced(scene,ringGeo,palette.metal,collarRings);
 instanced(scene,ringGeo,mat(0xc2d4da,.58,.36,{emissive:0x315c6a,emissiveIntensity:.16}),atriumRings);
 instanced(scene,new THREE.RingGeometry(.79,1,mobile?16:24),mat(0xa0aeb2,.49,.60,{side:THREE.DoubleSide}),serviceWalks);
 instanced(scene,box,palette.body,beams);instanced(scene,box,paletteGlass,glass);instanced(scene,box,palette.cyan,lights);
 instanced(scene,box,palette.dark,signBacks);buildCitySigns(scene,signs,entries);
 for(const [start,end,side] of [[.08,.22,-1],[.51,.63,1],[.80,.91,-1]]){const l=side*(HALF_WIDTH+15.5),a=LENGTH*start,b=LENGTH*end;
  addRibbon(scene,palette.dark,l-3,l+3,-7.5,-7.5,a,b,4.5);addRibbon(scene,palette.cyan,l-2.75,l-2.58,-7.34,-7.34,a,b,4.5);addRibbon(scene,palette.amber,l+2.58,l+2.75,-7.34,-7.34,a,b,4.5)}
}
function createWetRoad(scene,skyTexture){
 const uniforms={skyMap:{value:skyTexture},clockTime:{value:0}};
 const material=new THREE.ShaderMaterial({uniforms,transparent:true,depthWrite:false,
  vertexShader:`varying vec3 vWorld;varying vec2 vUV;void main(){vUV=uv;vec4 w=modelMatrix*vec4(position,1.);vWorld=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
  fragmentShader:`uniform sampler2D skyMap;uniform float clockTime;varying vec3 vWorld;varying vec2 vUV;
  vec3 skyAt(vec3 d){float u=fract(atan(d.z,d.x)/6.28318530718+.75);float v=clamp(.225+asin(clamp(d.y,-1.,1.))*.62,.035,.985);return texture2D(skyMap,vec2(u,v)).rgb;}
  void main(){vec3 eye=normalize(cameraPosition-vWorld);vec3 n=normalize(vec3(sin(vWorld.x*.21+vWorld.z*.09+clockTime)*.018,1.,cos(vWorld.z*.18-vWorld.x*.19-clockTime)*.018));vec3 refl=skyAt(reflect(-eye,n));
   float f=.22+.65*pow(1.-max(dot(eye,n),0.),3.);float bands=pow(abs(vUV.x*2.-1.),6.);vec3 col=refl+mix(vec3(.19,.015,.14),vec3(.014,.16,.22),vUV.x)*bands*.85;gl_FragColor=vec4(col,f*.45);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
  }`});
 const mesh=addRibbon(scene,material,-HALF_WIDTH+.06,HALF_WIDTH-.06,.025);mesh.name='NOCTURNE_WET_ROAD';mesh.renderOrder=1;return {mesh,uniforms};
}
// FROSTLINE: sculpted glacial terrain, actual normal-driven exposed blue rock, ice bridges and snow.
function buildSnowTerrain(scene,mobile,maps){
 const nx=mobile?115:151,nz=mobile?138:172,positions=[],colors=[],inds=[],uvs=[],rn=rng(640);
 const blue=C(0x9db6cf),white=C(0xf0f6ff),ice=C(0x82c8de),shadow=C(0x64819e);
 for(let iz=0;iz<=nz;iz++)for(let ix=0;ix<=nx;ix++){
  const x=mix(-1280,1510,ix/nx)+(ix%2?2.4:-1.8),z=mix(-1280,1880,iz/nz),nt=nearestTrack(x,z),y=terrainY(x,z,nt),n=noise(x,z);
  const c=blue.clone().lerp(white,clamp(.42+n*.27+(y-35)*.004,0,.88));c.lerp(shadow,clamp(-n*.35,0,.22));
  const basin=1-smoothstep(.65,1.15,Math.hypot((x-390)/312,(z-800)/254));c.lerp(ice,basin*.71);c.multiplyScalar(.88+rn()*.17);
  positions.push(x,y,z);colors.push(c.r,c.g,c.b);uvs.push(x/45,z/45);
 }
 for(let z=0;z<nz;z++)for(let x=0;x<nx;x++){const a=z*(nx+1)+x,b=a+1,c=a+nx+1,d=c+1;if((x+z)%2)inds.push(a,c,b,b,c,d);else inds.push(a,c,d,a,d,b)}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.setIndex(inds);g.computeVertexNormals();
 const ns=g.getAttribute('normal'),cs=g.getAttribute('color'),ps=g.getAttribute('position'),stone=C(0x263b59),strata=C(0x657b99),cold=C(0x6baeb8),c=new THREE.Color();
 for(let i=0;i<ps.count;i++){
  const x=ps.getX(i),y=ps.getY(i),z=ps.getZ(i),ny=clamp(ns.getY(i),0,1),nx=ns.getX(i),nz=ns.getZ(i),n=noise(x*.80+37,z*.91-21),folds=Math.sin(y*.18+x*.032+z*.015+n*1.9)*.5+.5;
  const sl=Math.sqrt(1-ny*ny),slope=smoothstep(.43,.96,sl),exposed=clamp(slope*(.43+.57*folds)+smoothstep(.76,.97,sl)*.24+n*.13,0,.96);
  c.setRGB(cs.getX(i),cs.getY(i),cs.getZ(i));c.lerp(stone.clone().lerp(strata,folds*.48+n*.11),exposed).lerp(cold,clamp((nx*.58+nz*.30)*.11,0,.095)*(1-exposed));cs.setXYZ(i,c.r,c.g,c.b);
 }
 cs.needsUpdate=true;const snow=new THREE.Mesh(g,mat(0xd7eaff,.055,.91,{...maps,vertexColors:true,flatShading:false}));snow.name='FROSTLINE_SNOW_TERRAIN';snow.userData.staticTrackBatch=true;scene.add(snow);
}
// True layered seracs: irregular weathered glacial ice slabs with a broad,
// broken crown, sediment bands, pale snow crust and deeply blue shaded clefts.
// Native low-poly geometry, but not regular gemstones or repeated tall prisms.
function iceShardGeometry(seed,kind=0){
 const r=rng(seed),positions=[],colors=[],uv=[],idx=[],sides=8,rings=5;
 const low=C(0x628fb4),ice=C(0xaedbe7),milky=C(0xe4f3fa),snow=C(0xf9fdff),deep=C(0x467aa1);
 const angles=Array.from({length:sides},(_,i)=>i*TAU/sides+(r()-.5)*.19);
 const outline=angles.map((a,i)=>({x:Math.cos(a)*(.83+r()*.23),z:Math.sin(a)*(.79+r()*.27),crest:.76+r()*.24}));
 const widths=kind===0?[1,.94,.88,.84,.65]:kind===1?[1,.91,.78,.68,.42]:[1,.94,.88,.81,.72];
 const leanX=(r()-.5)*(kind===1?.58:.38),leanZ=(r()-.5)*.42;
 for(let j=0;j<rings;j++){
  const t=j/(rings-1),w=widths[j];
  for(let k=0;k<sides;k++){
   const a=outline[k],step=(r()-.5)*.13,crest=j===rings-1?a.crest:1;
   const y=t*crest+(j===0?0:(r()-.5)*.075);
   // Pressed, displaced horizontal layers with chipped and partially collapsed crowns.
   const x=a.x*(w+step)+leanX*t*t+(k%2?.052:-.055)*j,rZ=a.z*(w+step)+leanZ*t*t;
   positions.push(x,y,rZ);uv.push(k/(sides-1),t);
   const c=low.clone().lerp(ice,.25+.63*t).lerp(milky,smoothstep(.45,.95,t)*.58);
   c.lerp(deep,((j===1||j===3)?.34:.04)+(r()<.18?.13:0));
   if(j===2)c.lerp(milky,.29);if(j===rings-1)c.lerp(snow,.78+r()*.17);
   c.multiplyScalar(.88+r()*.19);colors.push(c.r,c.g,c.b);
  }
 }
 for(let j=0;j<rings-1;j++)for(let k=0;k<sides;k++){
  const a=j*sides+k,b=j*sides+(k+1)%sides,c=(j+1)*sides+k,d=(j+1)*sides+(k+1)%sides;
  if((j+k)%2)idx.push(a,c,b,b,c,d);else idx.push(a,c,d,a,d,b);
 }
 const base=(rings-1)*sides,top=positions.length/3;
 positions.push(leanX*.84,.91+r()*.06,leanZ*.87);uv.push(.5,1);colors.push(snow.r,snow.g,snow.b);
 for(let k=0;k<sides;k++)idx.push(top,base+(k+1)%sides,base+k);
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.setIndex(idx);g.computeVertexNormals();return g;
}
function buildIceRidges(scene,palette,mobile,maps){
 const r=rng(8345),records=[[],[],[]],iceMat=mat(0xf3fbff,.13,.43,{...maps,vertexColors:true,flatShading:true,emissive:0x4a8fac,emissiveIntensity:.075});
 const stationSites=[[.569,1,43],[.845,-1,46]].map(([f,side,off])=>offsetAt(LENGTH*f,side*off,0));
 // Glacial pressure fields grow in clustered bands along selected faces; alternate
 // lower fractured shelves and larger distant seracs to retain open aurora vistas.
 for(let s=0;s<LENGTH;s+=mobile?40:31){
  const t=s/LENGTH,heavy=(t>.085&&t<.255)||(t>.40&&t<.585)||(t>.83&&t<.97),hero=t>.535&&t<.584;
  for(const side of [-1,1]){
   if(r()>(heavy?.88:.42))continue;const n=heavy?(mobile?2:3):1;
   for(let j=0;j<n;j++){
    const width=(7+r()*10)*(hero?.88:1),depth=width*(.56+r()*.32),height=(hero?7:12)+r()*(hero?19:heavy?27:15)+(j>0?9:0);
    const l=side*(HALF_WIDTH+22+width*.80+r()*29+j*12+(hero?4:0)),p=offsetAt(s+(r()-.5)*23,l,0),nt=nearestTrack(p.x,p.z);
    if(nt.d<HALF_WIDTH+width+9||stationSites.some(a=>Math.hypot(a.x-p.x,a.z-p.z)<width+15))continue;
    const y=terrainY(p.x,p.z,nt),type=j===0?0:Math.floor(r()*3);
    const angle=Math.atan2(-p.tx,-p.tz)+(r()-.5)*.86+Math.PI*.5;
    records[type].push({pos:V(p.x,y-2,p.z),q:qy(angle).multiply(qz((r()-.5)*.19)),scale:V(width,height,depth)});
   }
  }
 }
 // Broken ice at the frozen lake margin: real smaller pressure blocks and ridges.
 for(let i=0;i<(mobile?48:78);i++){
  const theta=r()*TAU,rad=.82+r()*.25,x=390+Math.cos(theta)*300*rad,z=800+Math.sin(theta)*234*rad,nt=nearestTrack(x,z),w=3.5+r()*7;
  if(nt.d<HALF_WIDTH+w+14)continue;
  const y=terrainY(x,z,nt);records[Math.floor(r()*3)].push({pos:V(x,Math.max(.75,y-1.3),z),q:qy(theta+(r()-.5)*1.4).multiply(qz((r()-.5)*.15)),scale:V(w,3.5+r()*11,w*(.55+r()*.31))});
 }
 // Preserve PRNG placement across the rest of the route; replace isolated
 // blocks only at new science precinct and connected glacial-facies walls.
 const research=offsetAt(LENGTH*.089,38,0),spanFeet=[-1,1].map(side=>offsetAt(LENGTH*.934,side*(HALF_WIDTH+13.8),0));
 for(let i=0;i<records.length;i++)records[i]=records[i].filter(a=>{
  const nt=nearestTrack(a.pos.x,a.pos.z),f=nt.p.s/LENGTH,side=Math.sign((a.pos.x-nt.p.x)*nt.p.rx+(a.pos.z-nt.p.z)*nt.p.rz);
  if(Math.hypot(a.pos.x-research.x,a.pos.z-research.z)<a.scale.x+26)return false;
  if(f>.067&&f<.107&&side<0&&nt.d<65)return false;
  if(f>.580&&f<.623&&side<0&&nt.d<91)return false;
  // The new continuous hanging glacier occupies this local outer face.
  // Leave the surrounding original seracs in place but clear those that
  // would visibly protrude through its sculpted ice tongues.
  if(f>.407&&f<.449&&side<0&&nt.d>25&&nt.d<105)return false;
  if(f>.918&&f<.952&&side>0&&nt.d<74)return false;
  if(f>.902&&f<.947&&side<0&&nt.d<58&&a.scale.y>25)return false;
  if(spanFeet.some(b=>Math.hypot(a.pos.x-b.x,a.pos.z-b.z)<a.scale.x+12))return false;
  return true;
 });
 for(let i=0;i<3;i++){const o=instanced(scene,iceShardGeometry(802+i*13,i),iceMat,records[i]);if(o)o.name='FROSTLINE_LAYERED_SERACS_'+i}
 buildFrostGlacialFace(scene,mobile,maps,.583,.621,-1,false);
 buildFrostGlacialFace(scene,mobile,maps,.920,.950,1,true);
 buildCrystalDescentIcefall(scene,mobile,maps);
}
function buildFrostGlacialFace(scene,mobile,maps,start,end,side,polar=false){
 // Continuous native glacial facies with actual erosion grooves and broad
 // inclined strata. Plate geometry blends back into the existing terrain, not
 // separate crystals hovering against a slope.
 const seg=mobile?(polar?31:44):(polar?46:65),layers=7,positions=[],uvs=[],colors=[],idx=[],r=rng(polar?3778:8935);
 const deep=C(polar?0x6999b7:0x4d94bd),blue=C(polar?0xb6d9e5:0x98ccdf),snow=C(0xf1fbff),cleft=C(0x31557a),stone=C(0x7894ab);
 const profile=polar?[2.2,.65,-1.2,.35,4.2,11.8,21.2]:[3.0,-.8,-1.45,-1.15,.8,9.1,20.0];
 const frac=[0,.22,.45,.72,1,.89,.48];
 for(let i=0;i<=seg;i++){
  const t=i/seg,s=LENGTH*mix(start,end,t),p=sample(s),taper=smoothstep(0,.12,t)*(1-smoothstep(.88,1,t)),ridge=.5+.5*Math.sin(t*TAU*(polar?4.6:7.8)+.65);
  const groove= .55+.45*Math.sin(i*1.11+1.1*Math.sin(i*.31)),bump=(ridge-.42)*4.5+(r()-.5)*1.0;
  const baseL=HALF_WIDTH+(polar?25.2:18.8)+bump+3*(1-taper),base=offsetAt(s,side*baseL,0),g=terrainY(base.x,base.z);
  const wanted=p.y+(polar?7.5:19.0)+ridge*(polar?6.5:6.8),H=Math.max(9,wanted-g)*(polar?(.31+.69*taper):(.49+.51*taper));
  for(let j=0;j<layers;j++){
   const l=baseL+profile[j]+(j>0&&j<5?groove*2.3*Math.sin(j*.75):0),a=offsetAt(s,side*l,0),ground=terrainY(a.x,a.z);
   let y=g-2.5+H*frac[j]+Math.sin(t*33+j*1.4)*(.45+frac[j]*.65);
   if(j===0)y=Math.min(y,ground-1.7);if(j===6)y=Math.max(ground+.34,Math.min(y,ground+2.6));if(j===5)y=Math.max(ground+.28,y);
   const c=deep.clone().lerp(blue,.22+frac[j]*.35).lerp(snow,j>=4?.56+(j-4)*.12:.07);
   const dark=(1-smoothstep(.16,.65,groove))*(j>0&&j<4?.70:.16);
   c.lerp(cleft,dark).lerp(stone,j===1?.24:0);if(j===2)c.lerp(snow,.30);if(j===3)c.lerp(blue,.24);if(j===4)c.lerp(snow,.35);c.multiplyScalar(.91+r()*.13);
   positions.push(a.x,y,a.z);uvs.push(t*4,j/5);colors.push(c.r,c.g,c.b);
  }
 }
 for(let i=0;i<seg;i++)for(let j=0;j<layers-1;j++){const a=i*layers+j,b=a+1,c=a+layers,d=b+layers;if((i+j)%2)idx.push(a,c,b,b,c,d);else idx.push(a,c,d,a,d,b)}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.setIndex(idx);g.computeVertexNormals();
 const o=new THREE.Mesh(g,mat(0xf5fcff,.08,.48,{...maps,vertexColors:true,flatShading:false,side:THREE.DoubleSide,emissive:0x5894af,emissiveIntensity:.062}));o.name=polar?'FROSTLINE_POLAR_MORAINAL_RIDGE':'FROSTLINE_SWITCHBACK_ICEFALL_FACE';scene.add(o);
 // Jagged fracture veins lie on the actual continuous ice face and follow
 // its 3D curvature; thin surface strips, not vertical block props.
 const fissures=shapeGeo(),pt=(i,j)=>V(positions[(i*layers+j)*3],positions[(i*layers+j)*3+1],positions[(i*layers+j)*3+2]);
 for(let i=3;i<seg-3;i+=polar?6:4){
  const sp=sample(LENGTH*mix(start,end,i/seg)),toward=V(-side*sp.rx,0,-side*sp.rz).multiplyScalar(.07);
  for(let j=1;j<4;j++){
   const a=pt(i,j).add(toward),b=pt(i,j+1).add(toward),a2=a.clone().lerp(pt(i+1,j).add(toward),.07+r()*.05),b2=b.clone().lerp(pt(i+1,j+1).add(toward),.06+r()*.06);
   fissures.quad(a,a2,b2,b);
  }
 }
 const crack=new THREE.Mesh(fissures.build(),basic(0x416a8c,{transparent:true,opacity:.44,depthWrite:false,side:THREE.DoubleSide}));crack.name=polar?'FROSTLINE_MORAINE_FRACTURES':'FROSTLINE_ICEFALL_FRACTURES';scene.add(crack);
 if(!polar){
  const bands=shapeGeo();
  // Continuous compressed ice strata wind along the actual front. Their
  // pale physical fracture shelves follow the facies, with varied thickness.
  for(let k=0;k<3;k++)for(let i=2;i<seg-2;i++){
   const j=k+1,sp=sample(LENGTH*mix(start,end,i/seg)),to=V(-side*sp.rx,0,-side*sp.rz).multiplyScalar(.085);
   const x=.29+.13*Math.sin(i*.42+k*1.7),y=.29+.13*Math.sin((i+1)*.42+k*1.7),w=.04+.024*Math.sin(i*.82+k);
   const a=pt(i,j).lerp(pt(i,j+1),x).add(to),b=pt(i,j).lerp(pt(i,j+1),x+w).add(to),c=pt(i+1,j).lerp(pt(i+1,j+1),y+w).add(to),d=pt(i+1,j).lerp(pt(i+1,j+1),y).add(to);
   bands.quad(a,b,c,d);
  }
  const strata=new THREE.Mesh(bands.build(),basic(0xc7e6ee,{side:THREE.DoubleSide,transparent:true,opacity:.30,depthWrite:false}));strata.name='FROSTLINE_GLACIAL_PRESSURE_STRATA';scene.add(strata);
 }

}

// Crystal Descent hanging glacier. Compressed ice tongues descend from
// a broad snow ridge into separated fractured lobes. The crevasses are
// real gaps between curving masses: not repeated crystalline prisms or
// color changes to the old wall. This exists solely beyond the road.
function buildCrystalDescentIcefall(scene,mobile,maps){
 const snowTerrain=scene.getObjectByName('FROSTLINE_SNOW_TERRAIN'),r=rng(20261229);
 // The actual native terrain uses an alternating diagonal rectangular
 // grid. Interpolate its own Float32 vertices in the correct triangle
 // instead of raycasting the entire ~32k/52k-triangle sheet 1,000 times.
 const a=snowTerrain.geometry.attributes.position,nx=mobile?115:151,nz=mobile?138:172,row=nx+1;
 const cell=(v,N,at)=>{let lo=0,hi=N;while(hi-lo>1){const m=(lo+hi)>>1;if(at(m)<=v)lo=m;else hi=m}return lo};
 const ground=(x,z)=>{
  if(x<a.getX(0)||x>a.getX(nx)||z<a.getZ(0)||z>a.getZ(nz*row))return terrainY(x,z);
  const i=cell(x,nx,k=>a.getX(k)),j=cell(z,nz,k=>a.getZ(k*row)),k=j*row+i;
  const u=(x-a.getX(k))/(a.getX(k+1)-a.getX(k)),v=(z-a.getZ(k))/(a.getZ(k+row)-a.getZ(k));
  const y0=a.getY(k),y1=a.getY(k+1),y2=a.getY(k+row),y3=a.getY(k+row+1);
  if((i+j)%2)return u+v<=1?y0*(1-u-v)+y1*u+y2*v:y1*(1-v)+y2*(1-u)+y3*(u+v-1);
  return u<=v?y0*(1-v)+y2*(v-u)+y3*u:y0*(1-u)+y3*v+y1*(u-v);
 };
 const p=[],c=[],uv=[],idx=[],icicles=[],cols=[0x315f8d,0x659fc3,0xa1d4e6,0x72b6d0,0xe7f6fc].map(C);
 function vertex(x,y,z,level,sideFade,snow){
  const fold=.5+.5*Math.sin(y*.43+x*.038-z*.022+1.4*Math.sin(x*.08+z*.035)),grain=.5+.5*Math.sin(x*.13+z*.12+y*.15);
  const col=cols[0].clone().lerp(cols[1],.33+.42*level).lerp(cols[2],(.23+.26*fold)*level);
  col.lerp(cols[3],(.19+.17*grain)*level).lerp(cols[4],snow);col.multiplyScalar((.86+.14*r())*(.76+.24*sideFade));
  p.push(x,y,z);c.push(col.r,col.g,col.b);uv.push((x-z*.48)/34,(y+x*.037)/19);
 }
 // Lateral positions follow the outer track arc without changing it.
 // Separate lobes have real deep recesses, a thick upper snow crust
 // and splayed lower face with exposed blue ice.
 const specs=[
  [.414,13.7,38.5,34,45,.42],
  [.423,16.0,37.5,42,55,1.9],
  [.432,18.0,41.0,40,52,3.2],
  [.441,14.6,46.0,39,44,4.7]
 ];
 const rings=mobile?13:18,N=mobile?20:30,side=-1;
 for(const [f,width,near,depth,height,phase] of specs){
  let base=p.length/3;
  const center=offsetAt(f*LENGTH,side*(near+depth*.54),0),target=ground(center.x,center.z)+height*.54;
  for(let j=0;j<=rings;j++){
   const t=j/rings;
   // A flared foot and an upper pressure bench, undercut at mid-height.
   const frontRad=1.10-.24*smoothstep(.0,.23,t)+.19*smoothstep(.34,.62,t)-.20*smoothstep(.78,1,t);
   const depthRad=1.02-.34*smoothstep(0,.32,t)+.64*smoothstep(.39,.70,t)-.21*smoothstep(.86,1,t)+.04*Math.sin(t*12+phase),lean=t*t*depth*.10;
   for(let i=0;i<N;i++){
    const a=i/N*TAU,flute=.11*Math.sin(a*5+phase)+.065*Math.sin(a*9+t*4+phase)+.04*Math.cos(a*13-t*2);
    const ar=(1+flute)*frontRad,dr=(1+.07*Math.sin(a*4+phase)+.055*Math.sin(a*8+t*5))*depthRad;
    const s=f*LENGTH+width*Math.cos(a)*ar+(t*t*2.7*Math.sin(phase));
    const l=near+depth*.5+depth*.5*Math.sin(a)*dr+lean;
    const q=offsetAt(s,side*l,0),g=ground(q.x,q.z);
    const anchor=g-6;
    // Actual snow terrain under the formation; rise to a fixed irregular crest
    // rather than merely following the old slope's height.
    const top=target+5.3*Math.cos(a*2+phase)+3.7*Math.sin(a*5-phase)+3*Math.sin(t*7+a*3);
    const y=j===0?anchor:mix(anchor,Math.max(g+4,top),t)+Math.sin(a*7+phase)*2.0*Math.sin(t*Math.PI);
    const crest=smoothstep(.78,1,t)*(.62+.23*Math.cos(a*3+phase)**2),front=smoothstep(-1,.5,Math.sin(a));
    vertex(q.x,y,q.z,t,front,crest);
   }
  }
  for(let j=0;j<rings;j++)for(let i=0;i<N;i++){
   let a=base+j*N+i,b=base+j*N+(i+1)%N,d=a+N,e=b+N;idx.push(a,b,d,b,e,d)
  }
  // Jagged snow cap folded toward the rear, connected to every outer
  // crown edge, ending in a rough broad plateau instead of a point.
  let prev=base+rings*N;
  for(const scale of [.68,.38]){
   const start=p.length/3;
   for(let i=0;i<N;i++){
    const k=(base+rings*N+i)*3,x=mix(center.x,p[k],scale),z=mix(center.z,p[k+2],scale),y=mix(target+6,p[k+1],scale)+1.8*Math.sin(i/N*TAU*3+phase);
    vertex(x,y,z,1,.9,.92);
   }
   for(let i=0;i<N;i++){const a=prev+i,b=prev+(i+1)%N,d=start+i,e=start+(i+1)%N;idx.push(a,b,d,b,e,d)}prev=start;
  }
  const top=p.length/3;vertex(center.x,target+6,center.z,1,.9,1);
  for(let i=0;i<N;i++)idx.push(prev+i,prev+(i+1)%N,top);
  // Natural lips of the icefall carry downward meltwater tongues. Each
  // ice dagger starts in the surface, extends into the near-side cleft,
  // and tapers to a pointed free end above the underlying snow.
  const count=mobile?4:6;
  for(let k=0;k<count;k++){
   const a=1.5*Math.PI+(k-(count-1)/2)*.24+.055*Math.sin(phase+k*2),i=Math.round(a/TAU*N)%N,j=Math.round(rings*(.76+.055*Math.sin(k*2.11+phase))),ix=(base+j*N+i)*3;
   const toward=V(p[ix]-center.x,0,p[ix+2]-center.z).normalize(),anchor=V(p[ix],p[ix+1],p[ix+2]).addScaledVector(toward,-.55);
   const desired=height*(.22+.20*(.5+.5*Math.sin(k*2.37+phase))),end=anchor.clone().addScaledVector(toward,1.5+1.2*r());
   const len=Math.min(desired,anchor.y-ground(end.x,end.z)-2.2);
   if(len>6.2){end.y=anchor.y-len;icicles.push({anchor,end,toward,wide:1.0+1.2*r(),phase:phase+k})}
  }
 }
 // Icicle geometry in the same material/draw stream as the glacier.
 for(const q of icicles){
  const base=p.length/3,n=mobile?7:9,steps=mobile?6:8,side=V(-q.toward.z,0,q.toward.x);
  for(let j=0;j<=steps;j++){
   const t=j/steps,mid=q.anchor.clone().lerp(q.end,t).addScaledVector(q.toward,.38*Math.sin(t*Math.PI));
   const scale=q.wide*(1-.96*t)**.83*(.94+.12*Math.sin(18*t+q.phase));
   for(let i=0;i<n;i++){
    const a=i/n*TAU,rr=scale*(.89+.14*Math.sin(a*3+q.phase+t*4));
    const v=mid.clone().addScaledVector(q.toward,Math.cos(a)*rr).addScaledVector(side,Math.sin(a)*rr*.80);
    vertex(v.x,v.y,v.z,.88-.20*t,.89,.23*(1-t));
   }
  }
  for(let j=0;j<steps;j++)for(let i=0;i<n;i++){const a=base+j*n+i,b=base+j*n+(i+1)%n,d=a+n,e=b+n;idx.push(a,b,d,b,e,d)}
 }
 const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3));geo.setAttribute('color',new THREE.Float32BufferAttribute(c,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geo.setIndex(idx);geo.computeVertexNormals();
 // High frequency aligned flow bands and sparse dark mineral inclusions;
 // original coherent texture over actual native curved ice geometry.
 const n=128,bytes=new Uint8Array(n*n*4),rr=rng(9832);
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
  const u=i/n*TAU,v=j/n*TAU,k=(j*n+i)*4;
  const crack=Math.pow(.5+.5*Math.sin(7*u+.64*Math.sin(2*v)+.37*Math.sin(5*v+u)),22);
  const bed=Math.pow(.5+.5*Math.sin(11*v+1.15*Math.sin(u*2+v)+.32*Math.sin(u*4-v*3)),10);
  const fine=.5+.5*Math.sin(19*u+22*v+.4*Math.sin(u*4-v*8));
  const a=239-24*crack-15*bed+7*fine+7*(rr()-.5);
  bytes[k]=Math.round(a-4*crack);bytes[k+1]=Math.round(a);bytes[k+2]=Math.min(255,Math.round(a+6*crack));bytes[k+3]=255;
 }
 const map=new THREE.DataTexture(bytes,n,n);map.colorSpace=THREE.SRGBColorSpace;map.wrapS=map.wrapT=THREE.RepeatWrapping;map.minFilter=THREE.LinearMipmapLinearFilter;map.magFilter=THREE.LinearFilter;map.generateMipmaps=true;map.anisotropy=2;map.needsUpdate=true;
 const o=new THREE.Mesh(geo,mat(0xf5fbff,.08,.44,{...maps,map,vertexColors:true,flatShading:false,side:THREE.DoubleSide,emissive:0x5085ae,emissiveIntensity:.052}));
 o.name='FROSTLINE_CRYSTAL_DESCENT_HANGING_GLACIER';scene.add(o);
}

function glacierArchGeometry(radius,height,depth,seed,mobile){
 const r=rng(seed),segments=mobile?18:25,profile=[[0,-.71],[0,.72],[.30,.84],[.64,.91],[1,.55],[1.12,-.08],[.95,-.62],[.66,-.94],[.34,-.88],[.13,-.77]],positions=[],uv=[],colors=[],idx=[];
 const deep=C(0x6cb0d4),ice=C(0xc0e6ed),white=C(0xf1faff);
 // The inner clearance envelope is deliberately untouched by the irregularity;
 // only outer mass/crown facets vary. Form a deep ice tunnel mouth, not a torus.
 for(let i=0;i<=segments;i++){
  const a=Math.PI*i/segments,ca=Math.cos(a),sa=Math.sin(a),thick=3.8+1.65*Math.sin(a*5+.4)+r()*1.5;
  const zShift=(r()-.5)*1.45;
  for(let j=0;j<profile.length;j++){
   const [v,z]=profile[j],x=ca*(radius+thick*v),y=-.9+sa*(height+thick*v*.91),zz=depth*z+zShift*v;
   positions.push(x,y,zz);uv.push(i/segments,j/profile.length);
   const col=deep.clone().lerp(ice,clamp(.22+sa*.32+v*.41,0,1)).lerp(white,clamp(v*.58+Math.max(0,sa-.74)*.35,0,.94));
   if(j===2||j===7||j===9)col.lerp(white,.37);if(j===3||j===8)col.lerp(deep,.25);if(j===5)col.lerp(white,.66);
   col.multiplyScalar(.91+r()*.17);colors.push(col.r,col.g,col.b);
  }
 }
 for(let i=0;i<segments;i++)for(let j=0;j<profile.length;j++){const a=i*profile.length+j,b=i*profile.length+(j+1)%profile.length,c=a+profile.length,d=b+profile.length;if((i+j)%2)idx.push(a,c,b,b,c,d);else idx.push(a,c,d,a,d,b)}
 for(const offset of [0,segments*profile.length])for(let j=1;j<profile.length-1;j++)idx.push(offset,offset+j,offset+j+1);
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.setIndex(idx);g.computeVertexNormals();return g;
}
function createIceBasin(scene,maps){
 const geo=new THREE.PlaneGeometry(615,488,32,25),p=geo.getAttribute('position'),cols=[],blue=C(0x679fb8),white=C(0xcde7ec);
 for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),n=noise(x*.45,y*.45),edge=smoothstep(.63,1.05,Math.hypot(x/306,y/243)),ridges=.5+.5*Math.sin(x*.084+y*.045+2.4*n);
  p.setZ(i,.08*Math.sin(x*.11+y*.058)+.09*n);const c=blue.clone().lerp(white,clamp(.39+n*.22+edge*.45+ridges*.12,0,.91));cols.push(c.r,c.g,c.b)}
 geo.setAttribute('color',new THREE.Float32BufferAttribute(cols,3));geo.computeVertexNormals();
 const mesh=meshAt(geo,mat(0xcce9ed,.18,.30,{...maps,vertexColors:true}),V(390,1,800),qx(-Math.PI/2),null,scene);mesh.name='FROSTLINE_ICE_BASIN';
 const r=rng(9128),lines=[],cracks=shapeGeo();
 function add(a,b,c,d){const y=1.23;lines.push(a,y,b,c,y,d);const dx=c-a,dz=d-b,len=Math.hypot(dx,dz)||1,w=.12+r()*.20,nx=-dz/len*w,nz=dx/len*w;
  cracks.quad(V(a-nx,y,b-nz),V(a+nx,y,b+nz),V(c+nx,y,d+nz),V(c-nx,y,d-nz))}
 for(let i=0;i<92;i++){let x=390+(r()-.5)*565,z=800+(r()-.5)*438,a=r()*TAU;
  for(let j=0;j<4+Math.floor(r()*3);j++){a+=(r()-.5)*1.05;const step=6+r()*18,bx=x+Math.cos(a)*step,bz=z+Math.sin(a)*step;if(Math.abs(bx-390)>304||Math.abs(bz-800)>240)break;add(x,z,bx,bz);if(j&&r()<.42){const t=a+(r()<.5?-1:1)*(1+r()),l=5+r()*14;add(x,z,x+Math.cos(t)*l,z+Math.sin(t)*l)}x=bx;z=bz}
 }
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(lines,3));const obj=new THREE.LineSegments(g,new THREE.LineBasicMaterial({color:0x2b6988,transparent:true,opacity:.50,depthWrite:false}));obj.name='FROSTLINE_ICE_FRACTURES';scene.add(obj);
 const fissures=new THREE.Mesh(cracks.build(),basic(0x3e7893,{side:THREE.DoubleSide,transparent:true,opacity:.59,depthWrite:false}));fissures.name='FROSTLINE_BROAD_PRESSURE_CRACKS';scene.add(fissures);
}
function frostStationModuleGeometry(){
 // Insulated octagonal laboratory habitat, actual bevelled cross-section.
 const ring=[[-.5,-.29],[-.39,-.50],[.39,-.50],[.50,-.29],[.50,.27],[.30,.50],[-.30,.50],[-.50,.27]],p=[],uv=[],idx=[];
 for(let i=0;i<8;i++){const a=ring[i],b=ring[(i+1)%8],k=p.length/3;p.push(a[0],a[1],-.5,b[0],b[1],-.5,a[0],a[1],.5,b[0],b[1],.5);uv.push(0,0,1,0,0,1,1,1);idx.push(k,k+1,k+2,k+1,k+3,k+2)}
 for(const z of [-.5,.5]){const c=p.length/3;p.push(0,0,z);uv.push(.5,.5);for(const [x,y] of ring){p.push(x,y,z);uv.push(x+.5,y+.5)}for(let i=0;i<8;i++){const a=c+1+i,b=c+1+(i+1)%8;idx.push(c,z<0?b:a,z<0?a:b)}}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return g;
}
function buildFrostLandmarks(scene,palette,mobile,iceMaps){
 const ribs=[],inlays=[],pillars=[],beams=[],cables=[],lights=[],box=new THREE.BoxGeometry(1,1,1),ice=mat(0xb4e1f3,.22,.34,{...iceMaps,flatShading:true}),radius=HALF_WIDTH+4.1;
 for(const f of [.298,.503])for(let k=0;k<(mobile?8:10);k++){const s=LENGTH*f+k*12.4,p=sample(s),q=qFromSample(p);
  ribs.push({pos:worldOffset(p,0,.9,0),q,scale:V(1,1,1.65)});inlays.push({pos:worldOffset(p,0,.9,1.12),q,scale:V(1,1,.6)});
  for(const side of [-1,1])pillars.push(at(s,side*radius,-1.1,0,3.4,3.6,4,qz(side*.13)));
 }
 instanced(scene,new THREE.TorusGeometry(radius,1.05,5,26,Math.PI),ice,ribs);
 instanced(scene,new THREE.TorusGeometry(radius,.15,5,26,Math.PI),palette.cyan,inlays);instanced(scene,box,palette.metal,pillars);
 function beam(a,b,w,d){const delta=b.clone().sub(a);return {pos:a.clone().add(b).multiplyScalar(.5),q:new THREE.Quaternion().setFromUnitVectors(V(0,1,0),delta.clone().normalize()),scale:V(w,delta.length(),d)}}
 for(const f of [.675,.718,.761]){const s=LENGTH*f,h=28,outer=HALF_WIDTH+5.4;
  for(const side of [-1,1]){const p=sample(s),base=worldOffset(p,side*outer,-1,0),top=worldOffset(p,side*(outer-1.7),h,0);
   beams.push(beam(base,top,2.2,2.8));lights.push(at(s,side*(outer-1.7),h,0,.65,.65,1.2));
   for(const sign of [-1,1])for(let j=1;j<=4;j++)cables.push(beam(top.clone().lerp(base,(j-1)*.105),trackPoint(s+sign*j*11.8,side*(HALF_WIDTH+.9),.75),.12,.12));
  }beams.push(at(s,0,h-1,0,(outer-1.4)*2,1.35,2));lights.push(at(s,0,h-1,1.1,(outer-1.7)*2,.18,.12));
 }
 // Polar Span is a separate triangular Arctic traverse, not the earlier
 // Icebridge's rectangular cable towers. Two inclined overhead frames and
 // their longitudinal stays are physically anchored into glacier footings.
 const polarS=LENGTH*.934,polarExt=HALF_WIDTH+13.8,polarFrames=[polarS,polarS+24],foots=[];
 for(const ps of polarFrames){
  const geo=sample(ps),apex=worldOffset(geo,0,25.8,0);
  for(const side of [-1,1]){
   const v=offsetAt(ps,side*polarExt,0),ground=terrainY(v.x,v.z),base=V(v.x,ground-1.2,v.z),knee=worldOffset(geo,side*(polarExt-1.3),9.9,0);
   beams.push(beam(base,knee,2.35,3.4));beams.push(beam(knee,apex,1.45,2.65));
   const foot=worldOffset(geo,side*(polarExt-1.3),4.4,0);beams.push(beam(base.clone().add(V(0,0,3.2)),foot,1.2,1.8));
   foots.push({pos:V(v.x,ground+1.1,v.z),q:qy(Math.atan2(-v.tx,-v.tz)),scale:V(4.4,4.1,4.7)});
   for(const dir of [-1,1]){const e=offsetAt(ps+dir*26,side*(HALF_WIDTH+4.9),1.0);cables.push(beam(apex,V(e.x,e.y,e.z),.12,.12))}
   lights.push(at(ps,side*(polarExt-1.3),9.9,.96,.43,.44,.34));
  }
  lights.push(at(ps,0,25.2,.7,1.4,.18,.35));
 }
 const a0=sample(polarFrames[0]),a1=sample(polarFrames[1]);
 beams.push(beam(worldOffset(a0,0,25.8,0),worldOffset(a1,0,25.8,0),.8,1.16));
 for(const side of [-1,1]){
  const u=worldOffset(a0,side*(polarExt-1.3),9.9,0),v=worldOffset(a1,side*(polarExt-1.3),9.9,0);
  beams.push(beam(u,v,.78,.93));
  cables.push(beam(u,worldOffset(a1,side*polarExt*.54,18.1,0),.13,.13));
 }
 const footMesh=instanced(scene,new THREE.CylinderGeometry(.74,1,1,6,1),palette.support,foots);if(footMesh)footMesh.name='FROSTLINE_POLAR_TRAVERSE_ANCHORS';
 const pb=sample(polarS);beams.push(at(polarS,0,19.05,0,15.2,.38,1.0));for(const side of [-1,1])beams.push(beam(worldOffset(pb,side*5.7,19.15,0),worldOffset(pb,side*5.7,22.05,0),.22,.27));meshAt(new THREE.PlaneGeometry(14.4,2.35),basic(0xffffff,{map:signTexture('POLAR SPAN','ICE SURVEY / TRAVERSE 06','#b9eaff'),side:THREE.DoubleSide}),worldOffset(pb,0,18.7,1.12),qFromSample(pb),null,scene);
  instanced(scene,box,palette.metal,beams);instanced(scene,new THREE.CylinderGeometry(.5,.5,1,6),palette.support,cables);instanced(scene,box,palette.cyan,lights);
 // Natural icefall crossing beyond the signature chicane: genuine variegated
 // arched ice mass with snow cap, side anchoring seracs and safe envelope.
 const archS=LENGTH*.562,p=sample(archS),q=qFromSample(p),ar=HALF_WIDTH+5.7,ah=17.6;
 const glacialIce=mat(0xf2fbff,.11,.37,{...iceMaps,vertexColors:true,flatShading:true,side:THREE.DoubleSide,emissive:0x589db8,emissiveIntensity:.10});
 const gate=meshAt(glacierArchGeometry(ar,ah,4.1,1987,mobile),glacialIce,worldOffset(p,0,0,0),q,null,scene);gate.name='FROSTLINE_NATURAL_ICEFALL_ARCH';
 const anchors=[];
 for(const side of [-1,1]){
  const v=offsetAt(archS,side*(ar+2.0),0),nt=nearestTrack(v.x,v.z),y=terrainY(v.x,v.z,nt),h=Math.max(5,v.y-y+3.3);
  anchors.push({pos:V(v.x,y-1.6,v.z),q:qy(Math.atan2(-v.tx,-v.tz)),scale:V(4.1,h,5.2)});
 }
 const anchorMesh=instanced(scene,iceShardGeometry(441,0),glacialIce,anchors);if(anchorMesh)anchorMesh.name='FROSTLINE_ICEFALL_ANCHORS';
 // Two compact polar monitoring outposts, anchored into the nearby glacier.
 // Carefully separated from race corridor; warm windows distinguish habitation.
 const shelters=[],roofs=[],trim=[],warm=[],posts=[],domes=[],stationPods=[],solarPanels=[],stationAccent=[];
 for(const [f,side,off] of [[.569,1,43],[.845,-1,46]]){
  const a=offsetAt(LENGTH*f,side*off,0),nearest=nearestTrack(a.x,a.z);
  if(nearest.d<HALF_WIDTH+24)continue;
  const ground=terrainY(a.x,a.z,nearest),base=ground+.85,q=qy(Math.atan2(-a.tx,-a.tz));
  const place=(x,y,z)=>V(x,y,z).applyQuaternion(q).add(V(a.x,base,a.z));
  shelters.push({pos:place(0,2.6,0),q,scale:V(12,5.2,8.2)});
  shelters.push({pos:place(-6.1,1.8,4.25),q,scale:V(5.8,3.6,5.7)});
  for(const sign of [-1,1]){
   roofs.push({pos:place(sign*3.1,5.98,0),q:q.clone().multiply(qz(sign*-.32)),scale:V(6.9,.61,9.4)});
   for(let j=0;j<4;j++)warm.push({pos:place(-4.6+j*3.05,2.80,sign*4.15),q,scale:V(1.85,1.12,.17)});
   for(let j=0;j<2;j++)posts.push({pos:place(sign*4.85,-.2,-3+j*6),q,scale:V(.81,1.48,.81)});
  }
  trim.push({pos:place(0,1.0,-4.24),q,scale:V(10,.48,.18)});
  trim.push({pos:place(5.2,3.4,-4.25),q,scale:V(.9,2.6,.19)});
  domes.push({pos:place(-3.7,7.34,1.4),q,scale:V(2.35,1.82,2.35)});
  posts.push({pos:place(5.2,8.65,-1.9),q,scale:V(.30,7.1,.30)});
  warm.push({pos:place(5.2,12.18,-1.9),q,scale:V(.48,.34,.48)});
  // A compact gantry marker on the station's race-facing side, not a road sign.
  const toward=offsetAt(LENGTH*(f-.017),0,0),dir=V(toward.x-a.x,0,toward.z-a.z).normalize(),signQ=qy(Math.atan2(dir.x,dir.z)),signP=V(a.x,base+3.82,a.z).addScaledVector(dir,6.55);
  meshAt(new THREE.PlaneGeometry(7.3,1.7),basic(0xffffff,{map:signTexture(f<.6?'ICE FIELD 04':'POLAR LAB 06','AURORA  /  CLIMATE MONITORING','#9dd9ef'),side:THREE.DoubleSide}),signP,signQ,null,scene);
 }
 // AURORA STATION / flagship field complex visible on the opening sector.
 // The elevated insulated habitats sit on a real polar scaffold planted in
 // the glacier. Warm interior windows and white radome signal habitation.
 const site=offsetAt(LENGTH*.089,38,0),nt=nearestTrack(site.x,site.z),ground=terrainY(site.x,site.z,nt);
 if(nt.d>HALF_WIDTH+26){
  const level=Math.max(site.y+1.75,ground+1.1),q=qy(Math.atan2(-site.tx,-site.tz)),base=V(site.x,level,site.z),place=(x,y,z)=>V(x,y,z).applyQuaternion(q).add(base);
  // Long, raised service deck with diagonally braced feet of individual height.
  roofs.push({pos:place(0,-.4,0),q,scale:V(27.8,1.18,36.0)});
  for(const x of [-11.1,11.1])for(const z of [-14,0,14]){
   const top=place(x,-.55,z),g=terrainY(top.x,top.z);
   posts.push(beam(V(top.x,g-1.2,top.z),top,1.35,1.38));
  }
  for(const side of [-1,1]){
   for(const z of [-14,0]){const a=place(side*11.1,-.65,z),b=place(side*11.1,-.65,z+14),g=terrainY(b.x,b.z);posts.push(beam(a,V(b.x,g+1.1,b.z),.62,.65))}
   trim.push({pos:place(side*13.7,.44,0),q,scale:V(.13,.17,35.2)});
   for(const z of [-15,-8,0,8,15])trim.push({pos:place(side*13.7,.28,z),q,scale:V(.18,.57,.18)});
  }
  stationPods.push({pos:place(-3.4,3.4,-5.2),q,scale:V(11.8,6.8,22.0)},{pos:place(8.0,2.66,-5.1),q,scale:V(7.8,5.3,15.2)});
  // High-visibility warm insulated fascia gives this station an industrial
  // science identity distinct from the blue glacier.
  for(const side of [-1,1]){
   stationAccent.push({pos:place(-3.4+side*6.02,1.92,-5.2),q,scale:V(.12,.76,20.4)});
   stationAccent.push({pos:place(8+side*3.96,1.35,-5.1),q,scale:V(.12,.55,13.8)});
  }
  shelters.push({pos:place(2.5,1.6,1.1),q,scale:V(8.9,3.2,4.3)});
  // Long window strip on both faces of laboratory capsule and shorter module.
  for(const side of [-1,1]){
   for(let i=0;i<7;i++){
    trim.push({pos:place(-3.4+side*5.90,3.35,-14.2+i*3.0),q,scale:V(.19,1.36,2.10)});
    warm.push({pos:place(-3.4+side*6.02,3.35,-14.2+i*3.0),q,scale:V(.12,.96,1.75)});
   }
   for(let i=0;i<4;i++)warm.push({pos:place(8.0+side*3.96,2.64,-10.8+i*3.4),q,scale:V(.12,.84,1.68)});
  }
  domes.push({pos:place(-3.1,7.3,1.6),q,scale:V(3.0,2.3,3.0)});
  posts.push({pos:place(10.9,7.4,4.3),q,scale:V(.38,10.5,.38)});
  warm.push({pos:place(10.9,12.8,4.3),q,scale:V(.62,.4,.62)});
  for(const x of [-6.4,5.8]){
   const pvQ=q.clone().multiply(qx(-.43)),pvP=place(x,2.35,12.8);solarPanels.push({pos:pvP,q:pvQ,scale:V(8.1,.18,6.0)});
   trim.push({pos:pvP.clone().add(V(0,.13,0).applyQuaternion(pvQ)),q:pvQ,scale:V(8.1,.06,.11)});
   for(let j=1;j<6;j++)trim.push({pos:pvP.clone().add(V(0,.14,-3+j).applyQuaternion(pvQ)),q:pvQ,scale:V(8.0,.065,.075)});
   for(let j=1;j<5;j++)trim.push({pos:pvP.clone().add(V(-4+j*1.6,.14,0).applyQuaternion(pvQ)),q:pvQ,scale:V(.055,.07,5.9)});
   posts.push({pos:place(x,1.1,13.0),q,scale:V(.52,2.2,.64)});
  }
  const eye=offsetAt(LENGTH*.0795-10,0,0),dir=V(eye.x-site.x,0,eye.z-site.z).normalize(),signQ=qy(Math.atan2(dir.x,dir.z)),face=V(site.x,level+7.45,site.z).addScaledVector(dir,12.2);
  const across=V(-dir.z,0,dir.x);for(const side of [-1,1]){
   const top=face.clone().addScaledVector(across,side*5.4).addScaledVector(dir,-.32).add(V(0,-1.1,0)),base=top.clone();base.y=level;
   posts.push(beam(base,top,.38,.43));
  }
  meshAt(new THREE.BoxGeometry(13.7,2.9,.45),palette.dark,face.clone().addScaledVector(dir,-.26),signQ,null,scene);
  meshAt(new THREE.PlaneGeometry(13.4,2.62),basic(0xffffff,{map:signTexture('AURORA STATION','FIELD LAB 07 / POLAR SCIENCE','#e9bd83'),side:THREE.DoubleSide}),face,signQ,null,scene);
 }
 const pod=instanced(scene,frostStationModuleGeometry(),mat(0xe2e9e7,.26,.58),stationPods);if(pod)pod.name='FROSTLINE_AURORA_LAB_MODULES';
 const solar=instanced(scene,box,mat(0x24435a,.42,.35),solarPanels);if(solar)solar.name='FROSTLINE_AURORA_SOLAR_ARRAY';
 instanced(scene,box,mat(0xd68c48,.27,.59),stationAccent);
  instanced(scene,box,mat(0xc0d1d9,.36,.58),shelters);instanced(scene,box,palette.dark,roofs);instanced(scene,box,palette.metal,trim);instanced(scene,box,emissive(0xffc68f,.79),warm);instanced(scene,box,palette.support,posts);
 instanced(scene,new THREE.SphereGeometry(1,mobile?10:14,6,0,TAU,0,Math.PI*.52),mat(0xcfdde5,.32,.48),domes);
 const markers=[],caps=[];for(let s=40;s<LENGTH;s+=mobile?80:65)for(const side of [-1,1]){
  const p=offsetAt(s,side*(HALF_WIDTH+7.5),0),y=terrainY(p.x,p.z),h=Math.max(5,p.y+3.1-y);
  markers.push({pos:V(p.x,y+h*.5,p.z),scale:V(.7,h,.7)});caps.push({pos:V(p.x,y+h,p.z),scale:V(1.1,.55,1.1)});
 }instanced(scene,box,palette.body,markers);instanced(scene,box,palette.amber,caps);
}
function createWeather(scene,id,mobile){
 const rain=id==='nocturne',n=rain?(mobile?105:215):(mobile?95:185),r=rng(rain?2351:4611),state=Array.from({length:n},()=>({x:(r()-.5)*76,y:(r()-.5)*34,z:(r()-.5)*92,v:.55+r()*.65}));
 const positions=new Float32Array(n*(rain?6:3)),g=new THREE.BufferGeometry(),a=new THREE.BufferAttribute(positions,3);a.setUsage(THREE.DynamicDrawUsage);g.setAttribute('position',a);
 const m=rain?new THREE.LineBasicMaterial({color:0xa8d4fb,transparent:true,opacity:.18,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false}):new THREE.PointsMaterial({color:0xe1f6ff,size:mobile?.17:.14,transparent:true,opacity:.54,depthWrite:false,sizeAttenuation:true,toneMapped:false});
 const obj=rain?new THREE.LineSegments(g,m):new THREE.Points(g,m);obj.name=rain?'NOCTURNE_RAIN':'FROSTLINE_SNOW';obj.frustumCulled=false;scene.add(obj);let intensity=1;
 return {update(camera,dt,fx,geo){
  const d=clamp(dt||0,0,.12);intensity+=(fx.particles-intensity)*(1-Math.exp(-d*3.2));
  const vx=(rain?-3:.62)+fx.wind*(geo?.rx??1)*1.8,vz=fx.wind*(geo?.rz??0)*1.8;
  m.opacity=clamp((rain?.18:.54)*intensity,rain?.04:.25,rain?.33:.77);
  const shown=Math.max(4,Math.round(n*Math.min(1,intensity)));g.setDrawRange(0,shown*(rain?2:1));
  obj.position.copy(camera.position);
  for(let i=0;i<n;i++){
   const p=state[i];p.y-=d*p.v*(rain?24:3.5);p.x+=d*vx;p.z+=d*vz;
   if(p.y<-17)p.y+=34;if(p.x<-38)p.x+=76;if(p.x>38)p.x-=76;if(p.z<-46)p.z+=92;if(p.z>46)p.z-=92;
   const k=i*(rain?6:3);positions[k]=p.x;positions[k+1]=p.y;positions[k+2]=p.z;
   if(rain){positions[k+3]=p.x+.19-vx*.035;positions[k+4]=p.y+1.6*(.8+.2*intensity);positions[k+5]=p.z+.06-vz*.035}
  }
  a.needsUpdate=true;
 }};
}
// A tiny local 3D wind/heat field, visible only while the actual physics zone
// applies force. No screen overlay, damage, extra mechanics or permanent density.
function createLocalGust(scene,id,mobile){
 const supported=['glassline','tideline','caldera','stratos'];if(!supported.includes(id))return null;
 const hot=id==='caldera',color=hot?0xffa96c:id==='glassline'?0xffdfc0:id==='tideline'?0xabe9e7:0xd4efff;
 const n=mobile?27:49,r=rng(1203+supported.indexOf(id)*317),state=new Float32Array(n*4),positions=new Float32Array(n*6);
 for(let i=0;i<n;i++){state[i*4]=(r()-.5)*72;state[i*4+1]=(r()-.5)*28;state[i*4+2]=(r()-.5)*96;state[i*4+3]=.5+r()*.5}
 const g=new THREE.BufferGeometry(),a=new THREE.BufferAttribute(positions,3).setUsage(THREE.DynamicDrawUsage);g.setAttribute('position',a);
 const m=new THREE.LineBasicMaterial({color,transparent:true,opacity:0,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false});
 const obj=new THREE.LineSegments(g,m);obj.name='LOCAL_CONDITION_PARTICLES';obj.visible=false;obj.frustumCulled=false;scene.add(obj);let strength=0;
 return {update(camera,dt,fx,geo){
  const d=clamp(dt||0,0,.12);strength+=(fx.gust-strength)*(1-Math.exp(-d*4.5));obj.visible=strength>.025;
  if(!obj.visible)return;
  const direction=Math.sign(fx.wind)||1,dx=(geo?.rx??1)*direction,dz=(geo?.rz??0)*direction;
  m.opacity=(hot?.33:.23)*strength;obj.position.copy(camera.position);
  for(let i=0;i<n;i++){
   const k=i*4,j=i*6,s=state[k+3],speed=(4+Math.abs(fx.wind)*2.2)*s,stride=(hot?.65:1.3)+strength*(hot?1.6:3.6);
   let x=state[k]+dx*speed*d*(hot?.42:1),y=state[k+1]+(hot?4.5+fx.heat*6:.35)*d*s,z=state[k+2]+dz*speed*d;
   if(x>36)x-=72;if(x<-36)x+=72;if(y>14)y-=28;if(y<-14)y+=28;if(z>48)z-=96;if(z<-48)z+=96;
   state[k]=x;state[k+1]=y;state[k+2]=z;
   positions[j]=x;positions[j+1]=y;positions[j+2]=z;positions[j+3]=x-dx*stride*s*(hot?.35:1);positions[j+4]=y-(hot?stride*.9:stride*.06)*s;positions[j+5]=z-dz*stride*s;
  }
  a.needsUpdate=true;
 }};
}

const EXTRA_BUILDERS=new Map([['tideline',buildExtraA],['caldera',buildExtraA],['stratos',buildExtraB],['ironworks',buildExtraB],['dunefall',buildExtraC],['abyss',buildExtraC],['orbital',buildExtraC]]);
function disposeWorld(root,scene,skyTexture){
 const gs=new Set(),ms=new Set(),ts=new Set();
 root.traverse(o=>{if(o.geometry)gs.add(o.geometry);if(o.isInstancedMesh)o.dispose?.();for(const m of (Array.isArray(o.material)?o.material:[o.material])){
  if(!m||ms.has(m))continue;ms.add(m);
  for(const item of Object.values(m))if(item?.isTexture)ts.add(item);
  for(const u of Object.values(m.uniforms||{}))if(u?.value?.isTexture)ts.add(u.value);
 }});if(skyTexture)ts.add(skyTexture);
 scene.environment=null;scene.remove(root);
 gs.forEach(g=>g.dispose());ms.forEach(m=>m.dispose());ts.forEach(t=>t.dispose());
 return {geometries:gs.size,materials:ms.size,textures:ts.size};
}
// Spatial culling for the largest static mobile geometry. A single whole-course
// bound causes off-screen geometry to be submitted even while racing the opposite
// side of a circuit. Split a measured, bounded number of static opaque batches
// into 2x2/3x3 geographic cells, using the exact same vertex attributes, materials
// and instance matrices. No decimation or visual/physics changes.
function meshTriangles(o){const p=o.geometry?.getAttribute('position');return p?(o.geometry.index?.count??p.count)/3*(o.isInstancedMesh?o.count:1):0}
function splitStatic(mesh,resolution,frusta,metrics){
 const g=mesh.geometry,p=g.getAttribute('position');
 if(!p||mesh.parent===null)return 0;
 // Split only directly authored world-coordinate geometry and instanced transforms.
 if(mesh.position.lengthSq()>.0001||mesh.quaternion.w<.9999||!mesh.scale.equals(V(1,1,1)))return 0;
 const bounds=new THREE.Box3();
 const groups=Array.from({length:resolution*resolution},()=>[]),centers=mesh.isInstancedMesh?new Float64Array(mesh.count*2):null,m4=new THREE.Matrix4(),v=V(),parent=mesh.parent;
 const chunks=[];
 if(mesh.isInstancedMesh){
  metrics.centroidClonesAvoided+=mesh.count;
  for(let i=0;i<mesh.count;i++){mesh.getMatrixAt(i,m4);v.setFromMatrixPosition(m4);centers[i*2]=v.x;centers[i*2+1]=v.z;bounds.expandByPoint(v)}
 }else{
  g.computeBoundingBox();bounds.copy(g.boundingBox);
 }
 const size=bounds.getSize(v);if(Math.min(size.x,size.z)<250)return 0;
 // Bounds do not change after the centroids are collected. Reuse their
 // extents per triangle/instance instead of allocating a Vector3 per cell.
 const minX=bounds.min.x,minZ=bounds.min.z,extentX=Math.max(1,size.x),extentZ=Math.max(1,size.z);
 const cell=(x,z)=>{const ix=clamp(Math.floor((x-minX)/extentX*resolution),0,resolution-1),iz=clamp(Math.floor((z-minZ)/extentZ*resolution),0,resolution-1);return iz*resolution+ix};
 metrics.cellVectorsAvoided+=mesh.isInstancedMesh?mesh.count:(g.index?.count??p.count)/3;
 if(mesh.isInstancedMesh){
  for(let i=0;i<mesh.count;i++)groups[cell(centers[i*2],centers[i*2+1])].push(i);
 }else{
  const idx=g.index?.array,count=idx?.length??p.count;
  for(let i=0;i<count;i+=3){const a=idx?idx[i]:i,b=idx?idx[i+1]:i+1,c=idx?idx[i+2]:i+2;
   groups[cell((p.getX(a)+p.getX(b)+p.getX(c))/3,(p.getZ(a)+p.getZ(b)+p.getZ(c))/3)].push(a,b,c);
  }
 }
 const nonempty=groups.filter(a=>a.length);if(nonempty.length<2)return 0;
 let n=0;
 for(const group of nonempty){
  let o;
  if(mesh.isInstancedMesh){
   o=new THREE.InstancedMesh(g,mesh.material,group.length);let col=new THREE.Color();
   for(let i=0;i<group.length;i++){mesh.getMatrixAt(group[i],m4);o.setMatrixAt(i,m4);if(mesh.instanceColor){mesh.getColorAt(group[i],col);o.setColorAt(i,col)}}
   o.instanceMatrix.needsUpdate=true;o.computeBoundingSphere();o.computeBoundingBox();
  }else{
   const geo=new THREE.BufferGeometry();for(const [attr,value] of Object.entries(g.attributes))geo.setAttribute(attr,value);
   geo.setIndex(new THREE.BufferAttribute(p.count>65535?new Uint32Array(group):new Uint16Array(group),1));
   const box=new THREE.Box3();for(const id of group){v.fromBufferAttribute(p,id);box.expandByPoint(v)}
   geo.boundingBox=box;geo.boundingSphere=box.getBoundingSphere(new THREE.Sphere());o=new THREE.Mesh(geo,mesh.material);
  }
  o.name=(mesh.name||'STATIC_TRACK')+'_CELL_'+n++;o.userData={...mesh.userData,spatialCell:true};o.renderOrder=mesh.renderOrder;o.frustumCulled=true;o.updateMatrixWorld(true);chunks.push(o);
 }
 // Test the candidate against representative real chase views. Reject splits
 // that move too little vertex work off screen or cost too many draw submissions.
 mesh.updateMatrixWorld(true);
 let beforeT=0,afterT=0,beforeD=0,afterD=0;const triangleCount=meshTriangles(mesh),chunkTriangles=chunks.map(meshTriangles);
 for(const fr of frusta){
  if(fr.intersectsObject(mesh)){beforeT+=triangleCount;beforeD++}
  for(let i=0;i<chunks.length;i++)if(fr.intersectsObject(chunks[i])){afterT+=chunkTriangles[i];afterD++}
 }
 const savings=(beforeT-afterT)/frusta.length,extraDraw=Math.max(0,(afterD-beforeD)/frusta.length);
 if(savings<1800||savings<extraDraw*1550){
  for(const o of chunks){if(o.isInstancedMesh)o.dispose();else o.geometry.dispose()}return 0;
 }
 for(const o of chunks)parent.add(o);parent.remove(mesh);
 if(mesh.isInstancedMesh)mesh.dispose();else g.dispose();
 return nonempty.length-1;
}
function optimizeStaticMobile(root){
 const candidates=[];let count=0;
 const frusta=[],camera=new THREE.PerspectiveCamera(74,1.95,.1,2400);
 for(let i=0;i<24;i++){
  const s=LENGTH*i/24,a=offsetAt(s-15.5,0,5),b=offsetAt(s+34,0,1.5);
  camera.position.set(a.x,a.y,a.z);camera.lookAt(b.x,b.y,b.z);camera.updateMatrixWorld(true);
  frusta.push(new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)));
 }
 root.traverse(o=>{if(o.isMesh||o.isSprite||o.isLine||o.isPoints)count++;if(o.isMesh&&o.userData.staticTrackBatch&&!o.material?.transparent&&!o.material?.isShaderMaterial&&!Array.isArray(o.material)&&meshTriangles(o)>5500)candidates.push(o)});
 candidates.sort((a,b)=>meshTriangles(b)-meshTriangles(a));
 // Full world stays below conservative whole-scene 240 object budget, while
 // actual submitted draw calls can still be smaller due to frustum rejection.
 let added=0,split=0;const metrics={cellVectorsAvoided:0,centroidClonesAvoided:0};
 const budget=Math.max(0,Math.min(32,156-count));
 // Scene also includes up to ~85 craft draw objects; choose a lower target when
 // the route is already complex. At least one 4-cell split on simpler tracks.
 for(const o of candidates){
  const remaining=budget-added;if(remaining<3||split>=6)break;
  const n=remaining>=8&&meshTriangles(o)>12000?3:2;
  const k=splitStatic(o,n,frusta,metrics);if(k){added+=k;split++}
 }
 root.userData.spatialBatches=split;root.userData.spatialAdded=added;root.userData.spatialBuildMetrics=metrics;
}
export function freezeStaticTransforms(root){
 let count=0;
 // Only objects explicitly tagged as static track batches (including split cells).
 // Dynamic sky, weather, moving station machinery and craft keep auto-updates.
 root.updateMatrix();root.matrixAutoUpdate=false;
 root.traverse(o=>{if(o!==root&&o.userData.staticTrackBatch){o.updateMatrix();o.matrixAutoUpdate=false;count++}});
 root.updateMatrixWorld(true);root.userData.frozenStaticTransforms=count;return count;
}
export function buildWorld(scene,{mobile=false,spatialCull=true,loadingManager,materialImageCache}={}){
 const loadOptions={manager:loadingManager,materialCache:materialImageCache};
 const meta=getCourse(),id=meta.id,root=new THREE.Group();root.name='WORLD_'+id;scene.add(root);
 const X=v=>v*HALF_WIDTH/8.2,metalMaps=materialMaps('metal',mobile,[2,2],loadOptions);
 const roadMapName=meta.roadMaterial||(id==='nocturne'?'wet-road':id==='frostline'?'ice':'road');
 const roadMaps=materialMaps(roadMapName,mobile,id==='frostline'?[5,5]:[4,6],loadOptions);
 let palette;
 if(id==='glassline'){
  palette={dark:mat(0x202a35,.48,.73,{side:THREE.DoubleSide}),body:mat(0x313e49,.53,.66,{side:THREE.DoubleSide}),
   metal:mat(0xa7b8cd,.68,.5,metalMaps),support:mat(0x34414a,.47,.75),cyan:emissive(0x2ecde8,1.75),amber:emissive(0xffa94e,1.30)};
 }else if(id==='nocturne'){
  palette={dark:mat(0x111924,.48,.54,{side:THREE.DoubleSide}),body:mat(0x23364e,.62,.37,{side:THREE.DoubleSide}),
   metal:mat(0x849ec2,.72,.31,metalMaps),support:mat(0x23334a,.65,.53),cyan:emissive(0x39deff,2.2),amber:emissive(0xff67d0,1.85)};
 }else if(id==='frostline'){
  palette={dark:mat(0x283e57,.24,.57,{side:THREE.DoubleSide}),body:mat(0x85a9c5,.38,.42,{side:THREE.DoubleSide}),
   metal:mat(0xc1ddec,.54,.42,metalMaps),support:mat(0x617f96,.46,.63),cyan:emissive(0x95e9ff,1.62),amber:emissive(0xbca6ff,1.45)};
 }else{
  palette={dark:mat(meta.darkColor??0x22313d,.46,.66,{side:THREE.DoubleSide}),body:mat(meta.bodyColor??0x526978,.52,.50,{side:THREE.DoubleSide}),
   metal:mat(meta.metalColor??0xa5b8ca,.66,.46,metalMaps),support:mat(meta.supportColor??0x526474,.42,.64),cyan:emissive(meta.accent??0x6be8f5,1.82),amber:emissive(meta.color??0xffb55e,1.5)};
 }
 let fogColor=0x7e8797,fogDensity=.00145,background=0x6a7183;
 let skyLight=0xbdd7fc,groundLight=0x392c29,hemiPower=2.03,keyColor=0xffba75,keyPower=3.,fillColor=0x8abffb,fillPower=1.05,rimColor=0x81eaff,rimPower=.72;
 if(id==='nocturne'){fogColor=0x27394d;fogDensity=.00165;background=0x142034;skyLight=0x99b9f7;groundLight=0x302643;hemiPower=1.34;keyColor=0xaac7ff;keyPower=1.78;fillColor=0xc59bd5;fillPower=.92;rimColor=0x65c6dd;rimPower=1.20;}
 else if(id==='frostline'){fogColor=0x678cad;fogDensity=.00105;background=0x2d5278;skyLight=0xbddeff;groundLight=0x486988;hemiPower=1.89;keyColor=0xb7e1ff;keyPower=2.25;fillColor=0x8cd6d8;fillPower=.93;rimColor=0xb9a4f5;rimPower=1.14;}
 else if(id!=='glassline'){fogColor=meta.fogColor??0x6b849a;fogDensity=meta.fogDensity??.0014;background=meta.backgroundColor??fogColor;skyLight=meta.ambientColor??0xb7d4f2;groundLight=meta.groundLight??0x394b5d;hemiPower=meta.ambientIntensity??1.95;keyColor=meta.lightColor??0xffd7aa;keyPower=meta.lightIntensity??2.65;fillColor=meta.fillColor??0x7eb7fa;fillPower=meta.fillIntensity??1.05;rimColor=meta.accent??0x81eaff;rimPower=meta.rimIntensity??.73;}
 scene.fog=new THREE.FogExp2(fogColor,fogDensity);scene.background=C(background);
 const sky=createSky(root,loadOptions);
 if(!mobile){sky.texture.mapping=THREE.EquirectangularReflectionMapping;scene.environment=sky.texture;scene.environmentIntensity=id==='nocturne'?.38:id==='frostline'?.36:.27;}
 const hemi=new THREE.HemisphereLight(skyLight,groundLight,hemiPower);root.add(hemi);
 const sun=new THREE.DirectionalLight(keyColor,keyPower);sun.position.set(105,58,-165);root.add(sun);
 const fill=new THREE.DirectionalLight(fillColor,fillPower);fill.position.set(-140,75,90);root.add(fill);
 const rim=new THREE.DirectionalLight(rimColor,rimPower);rim.position.set(30,0,110);root.add(rim);
 let saltMirror=null,wet=null,weather=null,extra=null,groundY=terrainY;
 if(id==='glassline'){const basaltMaps=materialMaps('basalt',mobile,[2,4],loadOptions);buildTerrain(root,mobile,basaltMaps,loadOptions);buildRocks(root,mobile,basaltMaps);saltMirror=createSaltMirror(root,sky.texture,mobile);}
 else if(id==='nocturne'){buildCity(root,palette,mobile);weather=createWeather(root,id,mobile);}
 else if(id==='frostline'){const snowMaps=materialMaps('snow',mobile,[2,2],loadOptions),iceMaps=repeatedMaps(roadMaps,[2,3]);buildSnowTerrain(root,mobile,snowMaps);buildIceRidges(root,palette,mobile,iceMaps);createIceBasin(root,iceMaps);buildFrostLandmarks(root,palette,mobile,iceMaps);weather=createWeather(root,id,mobile);}
 else {const builder=EXTRA_BUILDERS.get(id);if(!builder)throw Error('Scenery builder missing '+id);extra=builder(root,{mobile,meta,skyTexture:sky.texture})||{};groundY=typeof extra.groundY==='function'?extra.groundY:()=>meta.groundY??-12;}
 const roadColor=id==='nocturne'?0x9aadc4:id==='frostline'?0xa8c0d2:id==='glassline'?0xb0bfd0:meta.roadColor??0xb0bfd0;
 const roadMetal=id==='nocturne'?.50:id==='frostline'?.25:id==='glassline'?.32:meta.roadMetal??.32;
 const roadRoughness=id==='nocturne'?.31:id==='frostline'?.40:id==='glassline'?.76:meta.roadRoughness??.65;
 const road=mat(roadColor,roadMetal,roadRoughness,id==='abyss'?{...roadMaps,emissive:0x2e4b61,emissiveIntensity:.72}:roadMaps);
 buildDeck(root,palette,road);
 if(id==='nocturne')wet=createWetRoad(root,sky.texture);
 roadMarkings(root,palette);buildPads(root);buildArchitecture(root,palette,mobile,groundY);if(id==='glassline'){buildMonoliths(root,palette,mobile);buildGlasslineRaceControl(root,palette,mobile);}buildTrackLightHalos(root,mobile);
 const gust=createLocalGust(root,id,mobile),weatherScratch={},geoScratch={},duneWind=root.getObjectByName('DUNEFALL_SAND_WIND'),abyssAir=root.getObjectByName('ABYSS_LUMINOUS_AIR');
 if(mobile&&spatialCull)optimizeStaticMobile(root);
 freezeStaticTransforms(root);
 let disposed=false,windAngle=0,airStrength=1;return {id,root,sky:sky.mesh,skyTexture:sky.texture,palette,update(camera,dt,racer=null){
  if(disposed)return;const d=dt||0,fx=environmentResponse(id,racer?.conditions,weatherScratch),geo=racer?sample(racer.pos,geoScratch):null;
  const rate=1-Math.exp(-clamp(d,0,.12)*3.2);scene.fog.density+=(fogDensity*fx.fog-scene.fog.density)*rate;
  sky.mesh.position.copy(camera.position);if(saltMirror)saltMirror.uniforms.clockTime.value+=d;if(wet)wet.uniforms.clockTime.value+=d;
  weather?.update(camera,d,fx,geo);extra?.update?.(camera,d);gust?.update(camera,d,fx,geo);
  if(duneWind||abyssAir){airStrength+=(fx.particles-airStrength)*rate;const air=duneWind||abyssAir;air.material.opacity=clamp(.15*airStrength,.07,.28)}
  if(duneWind){const target=geo&&Math.abs(fx.wind)>.06?Math.atan2(-geo.rz*Math.sign(fx.wind),geo.rx*Math.sign(fx.wind)):0;const delta=Math.atan2(Math.sin(target-windAngle),Math.cos(target-windAngle));windAngle+=delta*(1-Math.exp(-clamp(d,0,.12)*2.6));duneWind.rotation.y=windAngle}
 },dispose(){if(disposed)return {geometries:0,materials:0,textures:0};disposed=true;extra?.dispose?.();return disposeWorld(root,scene,sky.texture)}};
}
// Six visually distinctive native 3D chassis. Seven material batches per craft, fixed nozzle anchors.
const craftCache={};
const HULL_PROFILE=[[-1,0],[-.86,.63],[-.47,1],[.47,1],[.86,.63],[1,0],[.72,-.52],[-.72,-.52]];
const GLASS_OVAL=[[-1,0],[-.94,.36],[-.77,.70],[-.45,.91],[0,1],[.45,.91],[.77,.70],[.94,.36],[1,0],[.73,-.46],[-.73,-.46]];
const ARMOR_PROFILE=[[-1,-.09],[-.94,.47],[-.61,.91],[.61,.91],[.94,.47],[1,-.09],[.79,-.50],[-.79,-.50]];
function loft(sections,profile=HULL_PROFILE){
 let pos=[],uv=[],idx=[];
 // Faceted XY cross-section swept through the actual longitudinal hull.

 for(let j=0;j<sections.length;j++){
  const [z,width,height,cy=0,cx=0]=sections[j];
  for(let i=0;i<profile.length;i++){
   const [x,y]=profile[i];pos.push(cx+x*width,cy+y*height,z);uv.push(i/(profile.length-1),j/(sections.length-1));
  }
 }
 const n=profile.length;
 for(let j=0;j<sections.length-1;j++)for(let i=0;i<n;i++){
  const a=j*n+i,b=j*n+(i+1)%n,c=(j+1)*n+i,d=(j+1)*n+(i+1)%n;idx.push(a,c,b,b,c,d);
 }
 for(let i=1;i<n-1;i++){idx.push(0,i,i+1);let a=(sections.length-1)*n;idx.push(a,a+i+1,a+i)}
 let g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return g;
}
function part(geometry,pos=[0,0,0],scale=[1,1,1],rotation=null){return {geometry,pos:V(...pos),scale:V(...scale),q:rotation||new THREE.Quaternion()}}
function combined(parts){
 const positions=[],normals=[],uvs=[],matrix=new THREE.Matrix4();
 for(const p of parts){
  matrix.compose(p.pos,p.q,p.scale);const geo=(p.geometry.index?p.geometry.toNonIndexed():p.geometry.clone()).applyMatrix4(matrix);
  if(!geo.getAttribute('normal'))geo.computeVertexNormals();
  const a=geo.getAttribute('position'),n=geo.getAttribute('normal'),u=geo.getAttribute('uv');
  for(let i=0;i<a.count;i++){positions.push(a.getX(i),a.getY(i),a.getZ(i));normals.push(n.getX(i),n.getY(i),n.getZ(i));uvs.push(u?u.getX(i):0,u?u.getY(i):0)}
  geo.dispose();
 }
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));g.computeBoundingSphere();return g;
}
const CHASSIS=[
 {front:1,shoulder:1,canopy:1,height:1,length:1,collar:12,body:0xe0e2dc},
 {front:.73,shoulder:.87,canopy:.82,height:.96,length:1,collar:10,body:0xcaa1a3},
 {front:1.15,shoulder:1.03,canopy:.91,height:.91,length:.90,collar:12,body:0x8fa9c4},
 {front:.88,shoulder:.90,canopy:1.16,height:1.06,length:.97,collar:12,body:0xd9cde9},
 {front:1.20,shoulder:1.09,canopy:.94,height:1.06,length:.83,collar:6,body:0x495960},
 {front:.96,shoulder:.93,canopy:.84,height:.91,length:.94,collar:8,body:0xa6cdbb}];
// Six individually authored airframe assemblies. Shared physics/jet anchor
// dimensions remain untouched; the visible noses, canopy glass and wing
// planforms now differ structurally, not merely through paint.
const NOSE_ASSEMBLY=[
 // VANTA VX-07 / balanced wedge, twin shoulder intakes and floating crown.
 {core:[[-3.35,.08,.12,.08],[-2.9,.34,.26,.06],[-2.1,.75,.40,.03],[-.8,.98,.48,-.02],[.6,1.05,.43,-.04],[1.80,.88,.37,-.07],[2.67,.57,.25,-.1]],
  shell:[[-3.22,.07,.11,.18],[-2.72,.28,.16,.28],[-1.85,.62,.19,.40],[-.6,.76,.19,.46],[.65,.82,.18,.35],[1.55,.68,.15,.22],[2.45,.40,.10,.15]],
  stripe:[[-3.25,.065,.035,.24],[-2.8,.12,.055,.40],[-2.0,.16,.065,.56],[-1.45,.20,.05,.60]],
  canopy:[[-2.2,.13,.07,.44],[-1.58,.42,.24,.49],[-.65,.58,.39,.44],[.13,.54,.34,.34],[.72,.31,.16,.29]],
  glass:[[-2.13,.10,.06,.47],[-1.54,.35,.22,.54],[-.68,.50,.32,.53],[.09,.47,.28,.43],[.61,.24,.10,.39]]},
 // KAIROS / elongated narrow dart, long thin visor and swept shoulders.
 {core:[[-3.35,.055,.11,.06],[-2.98,.18,.20,.045],[-2.32,.42,.31,.02],[-1.55,.66,.40,-.02],[-.72,.94,.47,-.02],[.60,1.05,.43,-.04],[1.80,.88,.37,-.07],[2.67,.57,.25,-.1]],
  shell:[[-3.30,.045,.085,.15],[-2.88,.16,.13,.22],[-2.24,.38,.17,.34],[-1.31,.54,.20,.43],[-.52,.74,.18,.46],[.65,.82,.18,.35],[1.55,.68,.15,.22],[2.45,.40,.1,.15]],
  stripe:[[-3.31,.041,.025,.20],[-2.89,.082,.042,.34],[-2.24,.10,.044,.49],[-1.54,.13,.036,.58]],
  canopy:[[-2.42,.075,.05,.40],[-1.88,.30,.16,.51],[-1.16,.48,.35,.48],[-.38,.47,.39,.42],[.43,.25,.17,.34]],
  glass:[[-2.37,.055,.035,.425],[-1.84,.25,.14,.56],[-1.14,.41,.30,.55],[-.38,.40,.32,.51],[.35,.19,.12,.38]]},
 // ORBIT / broad catamaran cutter, blunt center air tunnel and twin prows.
 {core:[[-2.95,.39,.17,.045],[-2.67,.61,.27,.035],[-1.94,.78,.37,.02],[-.85,1.0,.45,-.02],[.60,1.05,.43,-.04],[1.80,.88,.37,-.07],[2.67,.57,.25,-.1]],
  shell:[[-2.91,.36,.095,.19],[-2.55,.64,.13,.28],[-1.68,.77,.18,.38],[-.45,.82,.19,.42],[.65,.82,.18,.35],[1.55,.68,.15,.22],[2.45,.40,.10,.15]],
  stripe:[[-2.92,.21,.025,.31],[-2.53,.33,.045,.40],[-2.03,.28,.045,.50],[-1.58,.19,.032,.54]],
  canopy:[[-2.02,.28,.085,.43],[-1.50,.53,.20,.49],[-.60,.63,.29,.48],[.16,.60,.26,.37],[.70,.31,.11,.30]],
  glass:[[-1.97,.09,.065,.46],[-1.50,.24,.18,.54],[-.65,.28,.24,.54],[.12,.26,.22,.46],[.62,.12,.075,.37]],split:true},
 // AURORA / smooth panoramic teardrop canopy and sculptural flow lines.
 {core:[[-3.35,.095,.11,.08],[-2.83,.32,.23,.035],[-2.02,.67,.38,.025],[-1.02,.89,.46,-.01],[.60,1.05,.43,-.04],[1.80,.88,.37,-.07],[2.67,.57,.25,-.1]],
  shell:[[-3.24,.08,.09,.17],[-2.69,.26,.16,.28],[-1.89,.59,.18,.42],[-.63,.76,.19,.46],[.65,.82,.18,.35],[1.55,.68,.15,.22],[2.45,.4,.10,.15]],
  stripe:[[-3.24,.052,.027,.27],[-2.66,.10,.035,.42],[-2.1,.13,.039,.54],[-1.67,.16,.034,.57]],
  canopy:[[-2.23,.12,.08,.44],[-1.67,.42,.27,.47],[-.83,.58,.40,.46],[-.02,.56,.35,.35],[.78,.29,.17,.29]],
  glass:[[-2.17,.10,.06,.48],[-1.62,.37,.24,.51],[-.82,.50,.34,.53],[-.04,.49,.30,.43],[.69,.22,.115,.36]],oval:true},
 // ONYX / robust armoured cutter with short squared nose, protected cockpit.
 {core:[[-3.13,.62,.20,.05],[-2.82,.81,.29,.045],[-2.13,.91,.42,.015],[-.85,1.03,.47,-.02],[.60,1.05,.43,-.04],[1.80,.88,.37,-.07],[2.67,.57,.25,-.1]],
  shell:[[-3.08,.57,.12,.20],[-2.66,.79,.16,.32],[-1.81,.82,.20,.42],[-.53,.85,.20,.47],[.65,.82,.18,.35],[1.55,.68,.15,.22],[2.45,.40,.1,.15]],
  stripe:[[-3.07,.42,.026,.34],[-2.66,.49,.055,.47],[-2.12,.34,.05,.59],[-1.73,.22,.035,.60]],
  canopy:[[-1.95,.30,.075,.46],[-1.46,.54,.21,.54],[-.67,.61,.30,.51],[.05,.54,.25,.40],[.62,.32,.11,.32]],
  glass:[[-1.84,.19,.052,.50],[-1.37,.38,.14,.59],[-.66,.45,.22,.60],[.0,.41,.18,.46],[.52,.21,.075,.37]],armor:true},
 // RIVAL / split short prow and agile bird-wing outriggers.
 {core:[[-2.99,.16,.14,.07],[-2.61,.39,.25,.04],[-1.87,.67,.37,.025],[-.76,.95,.44,-.02],[.60,1.05,.43,-.04],[1.80,.88,.37,-.07],[2.67,.57,.25,-.1]],
  shell:[[-2.96,.12,.105,.16],[-2.54,.33,.13,.30],[-1.84,.59,.18,.42],[-.55,.75,.19,.45],[.65,.82,.18,.35],[1.55,.68,.15,.22],[2.45,.40,.10,.15]],
  stripe:[[-2.96,.09,.031,.28],[-2.57,.17,.042,.42],[-2.07,.18,.039,.55],[-1.62,.13,.035,.58]],
  canopy:[[-2.14,.16,.06,.43],[-1.58,.38,.22,.48],[-.75,.51,.32,.45],[.09,.40,.26,.35],[.58,.22,.105,.29]],
  glass:[[-2.08,.11,.048,.47],[-1.55,.31,.19,.52],[-.73,.42,.27,.52],[.03,.34,.22,.43],[.49,.16,.065,.34]]}
];
function craftPanel(side,points,thick=.06){
 // Native solid (not texture) wing/armour planform with a thin bevel depth.
 const p=[],uv=[],idx=[],n=points.length,xmin=Math.min(...points.map(a=>a[0])),xmax=Math.max(...points.map(a=>a[0])),zmin=Math.min(...points.map(a=>a[1])),zmax=Math.max(...points.map(a=>a[1]));
 for(let layer=0;layer<2;layer++)for(const [x,z,y] of points){p.push(side*x,y-layer*thick,z);uv.push((x-xmin)/(xmax-xmin||1),(z-zmin)/(zmax-zmin||1))}
 const corners=points.map(([x,z])=>new THREE.Vector2(side*x,z));
 for(const [a,b,c] of THREE.ShapeUtils.triangulateShape(corners,[])){
  const A=corners[a],B=corners[b],C=corners[c],w=(B.x-A.x)*(C.y-A.y)-(B.y-A.y)*(C.x-A.x);
  if(w>0)idx.push(a,c,b,a+n,b+n,c+n);else idx.push(a,b,c,a+n,c+n,b+n);
 }
 // Both sides of a thin physical plate remain visible in bank.
 const signed=corners.reduce((sum,a,i)=>sum+a.x*corners[(i+1)%n].y-a.y*corners[(i+1)%n].x,0);
 for(let j=0;j<n;j++){const a=j,b=(j+1)%n,c=a+n,d=b+n;if(signed>0)idx.push(a,b,c,b,d,c);else idx.push(a,c,b,b,c,d)}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return g;
}
function outriggerProfile(id,side,isShell=false){
 // Same rear stations and nozzle centres on every model; actual forward
 // volumes are model-specific and converge into the common tail housing.
 const s=side, rear=isShell?[[.68,.38,.17,.22,s*1.4],[1.60,.34,.10,.15,s*1.46],[2.44,.28,.065,.10,s*1.40]]:[[.64,.46,.33,-.08,s*1.42],[1.81,.42,.28,-.06,s*1.45],[2.69,.35,.22,-.04,s*1.40]];
 const fronts=isShell?[
  [[-2.49,.055,.05,.10,s*.60],[-1.68,.17,.15,.16,s*1.04],[-.67,.33,.18,.25,s*1.29]],
  [[-2.76,.045,.038,.065,s*.50],[-2.12,.085,.085,.15,s*.81],[-1.34,.24,.15,.20,s*1.10],[-.57,.29,.16,.27,s*1.30]],
  [[-3.29,.20,.074,.12,s*.88],[-2.99,.34,.11,.15,s*.93],[-2.20,.38,.15,.18,s*1.08],[-.68,.38,.17,.25,s*1.30]],
  [[-2.80,.045,.05,.09,s*.46],[-2.16,.13,.125,.18,s*.80],[-1.43,.25,.18,.22,s*1.10],[-.63,.32,.20,.24,s*1.31]],
  [[-3.29,.29,.11,.13,s*.60],[-2.90,.45,.15,.19,s*.76],[-2.10,.42,.19,.24,s*1.04],[-.56,.38,.18,.29,s*1.29]],
  [[-3.29,.055,.05,.12,s*.55],[-2.71,.13,.12,.17,s*.76],[-1.83,.26,.16,.19,s*1.07],[-.62,.35,.17,.26,s*1.30]]
 ]:[
  [[-2.65,.07,.10,-.04,s*.50],[-1.89,.25,.20,-.07,s*1.03],[-.8,.40,.32,-.08,s*1.28]],
  [[-2.91,.055,.09,-.035,s*.46],[-2.22,.13,.17,-.035,s*.75],[-1.40,.28,.23,-.055,s*1.08],[-.55,.38,.31,-.08,s*1.30]],
  [[-3.35,.24,.13,-.025,s*.86],[-3.02,.37,.19,-.04,s*.92],[-2.22,.43,.24,-.04,s*1.06],[-.70,.48,.31,-.08,s*1.30]],
  [[-2.94,.065,.09,-.035,s*.42],[-2.20,.19,.18,-.045,s*.78],[-1.40,.30,.26,-.055,s*1.10],[-.59,.41,.32,-.08,s*1.29]],
  [[-3.35,.33,.17,-.02,s*.55],[-2.98,.47,.23,-.035,s*.76],[-2.10,.47,.29,-.048,s*1.04],[-.56,.47,.33,-.08,s*1.30]],
  [[-3.35,.075,.11,-.04,s*.53],[-2.74,.16,.17,-.035,s*.76],[-1.83,.32,.24,-.06,s*1.06],[-.62,.42,.32,-.08,s*1.30]]
 ];return [...fronts[id],...rear];
}
function warpCraft(g,id){
 if(!id)return g;const p=g.getAttribute('position'),n=g.getAttribute('normal'),shape=CHASSIS[id];
 for(let i=0;i<p.count;i++){
  let x=p.getX(i),y=p.getY(i),z=p.getZ(i);const aft=1-smoothstep(1.4,2.4,z),front=1-smoothstep(-2,-.3,z),shoulder=1-Math.abs(clamp(z/2.7,-1,1));
  const sx=1+aft*((shape.front-1)*front+(shape.shoulder-1)*shoulder),sy=1+aft*(shape.height-1)+aft*(1-smoothstep(.42,1.24,Math.abs(x)))*(shape.canopy-1)*smoothstep(.19,.77,y);
  x=clamp(x*sx,-2.04,2.04);y*=sy;if(z<0)z*=shape.length;p.setXYZ(i,x,y,z);
  const nx=n.getX(i)/sx,ny=n.getY(i)/sy,nz=n.getZ(i)/(z<0?shape.length:1),l=Math.hypot(nx,ny,nz)||1;n.setXYZ(i,nx/l,ny/l,nz/l);
 }p.needsUpdate=true;n.needsUpdate=true;g.computeBoundingBox();g.computeBoundingSphere();return g;
}
function nozzleFrame(w,h){
 const ring=[[-1,-.45],[-.72,-1],[.72,-1],[1,-.45],[1,.45],[.72,1],[-.72,1],[-1,.45]],verts=[],uv=[],idx=[];
 for(const [xScale,yScale,z] of [[1,1,-.15],[1.03,1.03,.038],[.79,.65,.038],[.77,.62,-.16]])for(const [x,y] of ring){verts.push(x*w*xScale,y*h*yScale,z);uv.push((x+1)*.5,(y+1)*.5)}
 for(let r=0;r<3;r++)for(let k=0;k<8;k++){const a=r*8+k,b=r*8+(k+1)%8,c=a+8,d=b+8;idx.push(a,b,c,b,d,c)}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return g;
}
function craftGeometries(id=0){
 if(craftCache[id])return craftCache[id];
 const groups={structure:[],body:[],livery:[],trim:[],glass:[],cyan:[],amber:[]};
 const box=new THREE.BoxGeometry(1,1,1);
 const add=(name,geo,p=[0,0,0],scale=[1,1,1],q=null)=>groups[name].push(part(geo,p,scale,q));
 // Individual monocoque, nose armor and canopy assembly.
 const design=NOSE_ASSEMBLY[id],shellProfile=design.oval?GLASS_OVAL:design.armor?ARMOR_PROFILE:HULL_PROFILE;
 add('structure',loft(design.core,id===4?ARMOR_PROFILE:HULL_PROFILE));
 add('body',loft(design.shell,shellProfile));
 add('livery',loft(design.stripe));
 add('livery',loft([[.45,.18,.05,.56],[.95,.27,.05,.46],[1.80,.21,.04,.28],[2.40,.14,.025,.24]]));
 add('trim',loft(design.canopy,design.oval?GLASS_OVAL:design.armor?ARMOR_PROFILE:HULL_PROFILE));
 if(design.split){
  // ORBIT's low double-glass cockpit includes a genuine center frame.
  for(const side of [-1,1])add('glass',loft(design.glass.map(a=>[a[0],a[1],a[2],a[3],side*.275]),ARMOR_PROFILE));
  add('body',loft([[-1.97,.060,.05,.53],[-1.50,.064,.055,.695],[-.65,.058,.063,.78],[.12,.052,.048,.63],[.62,.035,.03,.43]]));
 }else add('glass',loft(design.glass,design.oval?GLASS_OVAL:design.armor?ARMOR_PROFILE:HULL_PROFILE));
 // A recessed front ventilation frame, slotted depth and a dark inner wall;
 // no external nozzle locations or rear propulsion geometry are changed.
 function intake(x,y,z,w,h,slats=2){
  const q=qy(Math.PI);
  add('trim',nozzleFrame(w,h),[x,y,z],[1,1,1],q);
  add('structure',new THREE.PlaneGeometry(w*1.61,h*1.32),[x,y,z+.060],[1,1,1],q);
  for(let k=0;k<slats;k++){
   const off=slats===1?0:(k/(slats-1)-.5)*h*.78;
   add('trim',box,[x,y+off,z-.030],[w*1.40,.018,.024]);
  }
 }
 if(id===2)intake(0,.14,-3.035,.32,.13,3);
 if(id===4)for(const side of [-1,1])intake(side*.33,.12,-3.235,.242,.12,3);
 if(id===5)intake(0,.13,-3.065,.185,.105,2);
 for(const side of [-1,1]){
  // Individually swept forward pods lead into exactly the same fixed rear
  // propulsion housings. Side panels are actual solid swept planforms.
  add('structure',loft(outriggerProfile(id,side,false),id===4?ARMOR_PROFILE:HULL_PROFILE));
  add('body',loft(outriggerProfile(id,side,true),id===3?GLASS_OVAL:id===4?ARMOR_PROFILE:HULL_PROFILE));
  if(id===0){
   add('livery',loft([[-1.8,.10,.07,.28,side*1.06],[-.72,.24,.065,.34,side*1.31],[.45,.27,.07,.31,side*1.42],[1.27,.20,.045,.24,side*1.45]]));
   // Flagship twin shoulder air passages shaped as real embedded intakes.
   add('structure',loft([[-2.40,.13,.10,.13,side*.80],[-1.88,.19,.14,.15,side*.96],[-1.42,.23,.15,.20,side*1.11]]));
   intake(side*.79,.15,-2.405,.13,.085,2);
   add('trim',craftPanel(side,[[.82,-2.26,.20],[1.07,-1.79,.32],[1.26,-1.38,.35],[1.04,-1.54,.33]],.035));
  }else if(id===1){
   add('body',craftPanel(side,[[.69,-2.35,.135],[1.15,-1.62,.28],[1.77,-.35,.26],[1.65,.55,.23],[1.03,.10,.34]],.060));
   add('livery',craftPanel(side,[[.75,-2.16,.18],[1.15,-1.50,.31],[1.64,-.39,.31],[1.40,-.22,.34],[1.0,-.99,.32]],.018));
   add('structure',loft([[-2.39,.11,.075,.11,side*.73],[-1.89,.15,.10,.16,side*.94],[-1.49,.18,.13,.18,side*1.07]]));
   intake(side*.73,.125,-2.405,.11,.075,2);
  }else if(id===2){
   // Broad twin cutter prows and large flat winglets give ORBIT its distinct
   // catamaran stance from a front racing view.
   add('body',craftPanel(side,[[.59,-2.76,.16],[1.14,-2.71,.20],[1.77,-1.65,.27],[1.91,-.44,.22],[1.94,.48,.21],[1.12,.54,.31],[.81,-1.12,.30]],.075));
   add('livery',craftPanel(side,[[.62,-3.16,.205],[1.16,-3.10,.205],[1.24,-2.66,.25],[.75,-2.56,.255]],.035));
   add('livery',craftPanel(side,[[1.08,-1.68,.31],[1.64,-1.16,.30],[1.82,-.43,.25],[1.50,-.35,.32],[1.15,-.87,.35]],.023));
  }else if(id===3){
   // Panoramic canopy and sculptural upper strake, deliberately lighter and
   // more flowing than the other angular racers.
   add('body',craftPanel(side,[[.52,-2.36,.14],[.95,-1.78,.30],[1.48,-.74,.39],[1.73,.32,.34],[1.33,.91,.33],[.91,.15,.38]],.065));
   add('livery',craftPanel(side,[[.72,-1.93,.24],[1.11,-1.38,.36],[1.49,-.68,.42],[1.61,.25,.38],[1.32,.54,.36],[1.04,-.15,.41]],.021));
   add('trim',loft([[-1.48,.030,.035,.74,side*.40],[-.80,.043,.025,.83,side*.46],[-.12,.035,.024,.70,side*.45],[.58,.026,.028,.47,side*.25]]));
  }else if(id===4){
   // Thick modular nose armour and squared side shields built into the
   // actual broad front shape rather than paint/decoration.
   add('body',craftPanel(side,[[.29,-3.23,.22],[.88,-3.25,.23],[1.36,-2.64,.31],[1.76,-1.40,.38],[1.74,-.19,.35],[1.15,.42,.35],[.62,-1.07,.49]],.135));
   add('trim',craftPanel(side,[[.46,-3.20,.27],[.96,-3.12,.30],[1.19,-2.64,.36],[.72,-2.50,.39]],.085));
   add('livery',craftPanel(side,[[.72,-2.39,.42],[1.24,-2.15,.42],[1.52,-1.48,.42],[1.15,-1.22,.47],[.88,-1.80,.48]],.021));
   add('trim',loft([[-1.62,.072,.055,.66,side*.44],[-.87,.07,.050,.78,side*.60],[-.12,.062,.05,.68,side*.54],[.55,.034,.028,.40,side*.34]]));
  }else{
   // RIVAL's split compact fork and forward swept thin winglets differ even
   // when its color livery is removed.
   add('body',craftPanel(side,[[.55,-2.91,.15],[.83,-2.67,.22],[1.44,-1.70,.33],[1.77,-.87,.31],[1.56,.23,.32],[.95,.48,.36],[.78,-.75,.32]],.065));
   add('livery',loft([[-3.30,.048,.024,.18,side*.55],[-2.70,.11,.046,.29,side*.74],[-1.88,.18,.047,.34,side*1.06]]));
   add('livery',craftPanel(side,[[1.02,-1.73,.34],[1.39,-1.42,.38],[1.65,-.85,.34],[1.36,-.36,.38],[1.03,-.64,.40]],.023));
  }
  if(id===0||id===1||id===3||id===5){
   add('livery',loft([[.08,.10,.045,.31,side*1.35],[.68,.21,.054,.30,side*1.42],[1.27,.16,.038,.23,side*1.45]]));
  }else{
   add('livery',loft([[.1,.20,.045,.33,side*1.35],[.68,.25,.05,.31,side*1.42],[1.27,.17,.035,.23,side*1.45]]));
  }
  // Lift plate: a narrow dark lip at the outer profile, with glowing edge strip.
  add('trim',loft([[-1.46,.06,.04,-.18,side*1.28],[-.43,.15,.05,-.23,side*1.70],[.93,.16,.05,-.23,side*1.82],[2.00,.11,.05,-.18,side*1.71]]));
  add('cyan',loft([[-1.05,.045,.018,-.18,side*1.52],[-.37,.045,.018,-.23,side*1.82],[.83,.045,.018,-.23,side*1.95],[1.65,.045,.018,-.21,side*1.82]]));
  // Segmented anti-gravity sled lift strip under nacelle, visible in bank.
  add('structure',loft([[-1.45,.20,.04,-.36,side*1.05],[-.40,.33,.06,-.40,side*1.28],[1.65,.32,.06,-.39,side*1.38],[2.32,.23,.04,-.32,side*1.35]]));
  for(let k=0;k<4;k++)add('cyan',box,[side*(1.20+k*.055),-.387,.18+k*.41],[.38,.035,.21],qy(side*.04));
  // Wing root structural bracket, integrated without detached shapes.
  add('trim',box,[side*.92,-.03,-.32],[.66,.19,1.65],qy(side*.14));
  add('structure',box,[side*1.15,-.09,1.4],[.63,.20,1.65],qy(-side*.07));
  // Four recessed cooling louvers on each nacelle, following hull geometry.
  for(let i=0;i<4;i++){
   add('structure',box,[side*1.44,.32,1.18+i*.19],[.42,.07,.095],qy(side*.20));
   add('trim',box,[side*1.44,.356,1.11+i*.19],[.37,.02,.052],qy(side*.20));
  }
  // Rear vectoring plasma outlets: physically recessed chamfered rectangular
  // apertures and horizontal luminous slots. No rubber/wheel-shaped discs.
  const portW=id===4?.47:id===1?.40:.455,portH=id===3?.235:id===2?.195:.22;
  add('structure',loft([[2.37,portW*.84,portH*.9,-.01,side*1.4],[2.60,portW,portH,-.01,side*1.4],[2.79,portW*.97,portH*.98,-.01,side*1.4]]));
  add('trim',nozzleFrame(portW,portH),[side*1.4,-.01,2.81]);
  add('structure',new THREE.PlaneGeometry(portW*1.58,portH*1.36),[side*1.4,-.01,2.833]);
  for(let k=0;k<3;k++){
   const y=(k-1)*portH*.46-.01,W=portW*(k===1?1.52:1.35);
   add('cyan',box,[side*1.4,y,2.86],[W,portH*.18,.024]);
  }
  for(const t of [-1,0,1])add('trim',box,[side*1.4+t*portW*.44,-.01,2.878],[.032,portH*1.27,.020],qz(t*.11));
  // Heat sink fins and pale rim anchor the plasma in a metal vent housing.
  for(const sideFin of [-1,1])for(let k=0;k<3;k++)add('trim',box,[side*1.4+sideFin*portW*.88,-.01+(k-1)*portH*.42,2.79],[.05,.033,.11]);
  add('amber',box,[side*1.77,.14,2.56],[.075,.075,.27],qy(side*.16));
  add('amber',box,[side*.64,.18,2.52],[.16,.09,.15],qy(side*.25));
  if(id===1){
   add('body',loft([[.62,.06,.15,.24,side*.77],[1.53,.09,.64,.25,side*.95],[2.40,.045,.46,.21,side*.79]]));
   add('livery',loft([[1.30,.04,.028,.76,side*.91],[1.66,.05,.03,.86,side*.93],[2.27,.034,.022,.65,side*.81]]));
  }else if(id===2){
   add('body',loft([[.72,.085,.11,.21,side*.80],[1.60,.20,.19,.27,side*1.03],[2.40,.18,.09,.22,side*1.19]]));
   add('livery',loft([[1.29,.12,.04,.43,side*.92],[1.87,.10,.028,.4,side*1.12],[2.42,.12,.025,.30,side*1.18]]));
   add('trim',loft([[.94,.22,.04,-.13,side*1.72],[1.65,.29,.065,-.12,side*1.69],[2.18,.16,.065,-.13,side*1.70]]));
  }else if(id===3){
   add('body',loft([[.93,.05,.1,.20,side*.64],[1.57,.065,.35,.23,side*.75],[2.53,.055,.21,.17,side*.87]]));
   add('livery',loft([[1.35,.05,.028,.55,side*.73],[1.69,.055,.025,.56,side*.76],[2.30,.036,.02,.35,side*.85]]));
  }else if(id===4){
   add('body',loft([[1.07,.11,.13,.17,side*.80],[1.80,.20,.28,.19,side*.91],[2.42,.19,.25,.18,side*.98]]));
   add('trim',box,[side*1.52,.29,2.12],[.57,.16,.72],qy(side*.06));add('livery',box,[side*1.58,.378,2.28],[.45,.045,.22]);
   for(let k=0;k<3;k++)add('structure',box,[side*1.77,-.07+k*.14,2.58],[.14,.085,.4]);
  }else if(id===5){
   add('body',loft([[.81,.065,.11,.28,side*.71],[1.54,.08,.35,.27,side*.87],[2.40,.05,.34,.16,side*.92]]));
   add('trim',loft([[.8,.045,.055,.10,side*1.65],[1.58,.085,.20,.16,side*1.78],[2.35,.05,.12,.13,side*1.71]]));
   add('cyan',loft([[1.42,.034,.025,.36,side*1.77],[1.75,.036,.025,.30,side*1.78],[2.34,.032,.022,.23,side*1.71]]));
  }else{
   add('body',loft([[1.07,.06,.20,.24,side*.69],[1.75,.11,.47,.21,side*.84],[2.45,.06,.24,.17,side*.77]]));
   add('livery',loft([[1.57,.07,.035,.61,side*.80],[1.89,.055,.037,.66,side*.82],[2.15,.038,.03,.48,side*.80]]));
  }
  add('livery',loft([[.04,.033,.035,.11,side*1.72],[.72,.035,.035,.14,side*1.80],[1.35,.03,.035,.10,side*1.80],[2.10,.026,.026,.07,side*1.72]]));
  add('amber',box,[side*.42,.19,2.62],[.092,.075,.22],qy(side*.19));
 }
 if(id===3){add('body',loft([[.73,.042,.16,.33],[1.52,.11,.50,.30],[2.38,.08,.28,.17]]));add('livery',loft([[1.15,.04,.028,.65],[1.65,.05,.036,.78],[2.12,.037,.025,.47]]))}
 if(id===0)for(const side of [-1,1]){add('livery',box,[side*.26,.215,2.25],[.37,.05,.11],qy(side*.54));add('amber',box,[side*.24,.14,2.62],[.24,.045,.08],qz(side*.36));}

 add('trim',box,[0,.11,2.04],[1.14,.18,.26]);
 add('amber',box,[0,.11,2.19],[.88,.06,.05]);
 add('structure',box,[0,-.14,2.39],[.73,.36,.37]);
 for(let i=0;i<3;i++)add('trim',box,[0,-.13,2.59+i*.035],[.48,.06,.10]);
 const out={};for(const key of Object.keys(groups))out[key]=warpCraft(combined(groups[key]),id);out.livery=addAirbrakes(out.livery,id);craftCache[id]=out;return out;
}
let sharedCraftTextures=null;
function ensureCraftTextures(){
 if(!sharedCraftTextures){
  const paintSkin=worn=>{const r=rng(219),tex=canvasTexture(128,256,(ctx,w,h)=>{
   const d=ctx.createImageData(w,h);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4,v=239+(r()-.5)*10+(Math.sin(x*.8)*2);d.data[i]=v;d.data[i+1]=v;d.data[i+2]=v;d.data[i+3]=255}ctx.putImageData(d,0,0);
   ctx.fillStyle='rgba(70,87,95,.075)';for(const y of [30,116,202])ctx.fillRect(0,y,w,1);
   ctx.fillStyle='rgba(45,55,64,.15)';for(const x of [12,116])for(const y of [31,117,203])ctx.fillRect(x,y,2,2);
   if(worn){
    // Directional abrasion along the actual longitudinal hull UV. Paired
    // graphite grooves and thin exposed-ceramic shoulders avoid sticker noise.
    const scratches=rng(9731);
    for(let j=0;j<24;j++){const x=12+scratches()*104,y=15+scratches()*220,len=8+scratches()*31,dx=(scratches()-.5)*8,thick=.82+scratches()*2.05;
     ctx.strokeStyle='rgba(45,51,56,'+(.19+scratches()*.27)+')';ctx.lineWidth=thick;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+dx,y+len);ctx.stroke();
     ctx.strokeStyle='rgba(255,255,250,.32)';ctx.lineWidth=.55;ctx.beginPath();ctx.moveTo(x+.9,y+1);ctx.lineTo(x+dx+.9,y+len);ctx.stroke();
    }
   }
  });tex.anisotropy=4;return tex;};
  const skin=paintSkin(false),wornSkin=paintSkin(true);
  sharedCraftTextures={glow:glowTexture(),exhaust:exhaustTexture(),shadow:shadowTexture(),skin,wornSkin};
 }
 return sharedCraftTextures;
}
function racerDecal(info){
 return canvasTexture(256,128,(ctx,w,h)=>{
  ctx.clearRect(0,0,w,h);ctx.fillStyle='rgba(10,17,22,.72)';ctx.fillRect(0,0,w,h);
  ctx.strokeStyle='#b3c3ca';ctx.lineWidth=3;ctx.strokeRect(5,5,w-10,h-10);
  ctx.fillStyle=info.hex;ctx.font='bold 78px Arial';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(info.number,w/2,49);
  ctx.fillStyle='#dce7e9';ctx.font='bold 20px Arial';ctx.fillText(info.name,w/2,104);
 });
}
export function createCraft(scene,index=0,{mobile=false}={}){
 const info=RACERS[index],geos=craftGeometries(index),root=new THREE.Group(),fx=ensureCraftTextures();root.name='CRAFT_'+index;scene.add(root);
 const materials={
  structure:mat(0x1b252d,.65,.43),
  body:mobile?mat(CHASSIS[index].body,.36,.37,{flatShading:true,map:fx.skin}):new THREE.MeshPhysicalMaterial({color:CHASSIS[index].body,metalness:.34,roughness:.32,flatShading:true,map:fx.skin,clearcoat:.48,clearcoatRoughness:.21}),
  livery:mat(info.color,.36,.32),
  trim:mat(0x607c91,.79,.29),
  glass:new THREE.MeshPhysicalMaterial({color:0x15232e,metalness:.50,roughness:.16,clearcoat:mobile?.0:.84,clearcoatRoughness:.12,
    emissive:0x183442,emissiveIntensity:.32}),
  cyan:emissive(info.accent,2.3),
  amber:emissive(info.color,1.25)
 };
 let airbrake=null;for(const key of Object.keys(geos)){const mesh=new THREE.Mesh(geos[key],materials[key]);if(key==='livery'){mesh.name='CRAFT_LIVERY_AIRBRAKE';airbrake=mesh}root.add(mesh);}
 const decalGeo=combined([
  part(new THREE.PlaneGeometry(.63,.38),[0,.43,1.50],[1,1,1],qx(-Math.PI/2)),
  part(new THREE.PlaneGeometry(.62,.21),[0,.085,2.82]),
  part(new THREE.PlaneGeometry(.63,.25),[-1.85,.11,.78],[1,1,1],qy(-Math.PI/2)),
  part(new THREE.PlaneGeometry(.63,.25),[1.85,.11,.78],[1,1,1],qy(Math.PI/2))
 ]);
 root.add(new THREE.Mesh(warpCraft(decalGeo,index),basic(0xffffff,{map:racerDecal(info),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2})));
 const shadowMat=basic(0xffffff,{map:fx.shadow,transparent:true,depthWrite:false,opacity:.73,polygonOffset:true,polygonOffsetFactor:-1});
 const shadow=new THREE.Mesh(new THREE.PlaneGeometry(5.15,8.25),shadowMat);shadow.name='CRAFT_SHADOW_'+index;scene.add(shadow);
 const jets=[],halos=[];
 const spill=index===0?new THREE.PointLight(info.accent,32,11,2):null;
 if(spill){spill.position.set(0,-.42,3.48);root.add(spill);}

 for(const side of [-1,1]){
  const common=new THREE.MeshBasicMaterial({color:info.accent,map:fx.exhaust,transparent:true,blending:THREE.AdditiveBlending,
    side:THREE.DoubleSide,depthWrite:false,toneMapped:false,opacity:.74});
  // Crossed engine ribbons read as a volumetric plume in motion from chase or replay cameras.
  for(let i=0;i<(mobile?1:2);i++){
   const plane=new THREE.Mesh(new THREE.PlaneGeometry(.81,3.6),common);
   plane.rotation.x=-Math.PI/2;
   if(i===1)plane.quaternion.copy(qz(Math.PI/2).multiply(qx(-Math.PI/2)));
   plane.position.set(side*1.4,-.01,4.35);root.add(plane);jets.push({plane,side});
  }
  const halo=new THREE.Sprite(new THREE.SpriteMaterial({map:fx.glow,color:info.accent,transparent:true,blending:THREE.AdditiveBlending,
    depthWrite:false,toneMapped:false,opacity:.7}));halo.position.set(side*1.4,-.01,2.91);halo.scale.set(1.34,.51,1);root.add(halo);halos.push(halo);
 }
 // Soft projected hover glow, fused with the craft's contact shadow.
 const under=new THREE.Mesh(new THREE.PlaneGeometry(3.85,6.8),basic(info.accent,{map:fx.glow,transparent:true,blending:THREE.AdditiveBlending,
  depthWrite:false,opacity:.18,polygonOffset:true,polygonOffsetFactor:-2,toneMapped:false}));under.name='CRAFT_GLOW_'+index;scene.add(under);
 const craft={root,shadow,under,jets,halos,materials,info,index,spill,airbrake};craft.motion=createCraftMotion(craft,fx.skin,fx.wornSkin);return craft;
}
// Craft poses are evaluated for all six racers every render frame. Reuse local
// vectors/matrices/quaternions instead of allocating temporary objects on phones.
const poseAxisX=V(1,0,0),poseAxisY=V(0,1,0),poseAxisZ=V(0,0,1);
function poseScratch(craft){return craft._poseScratch??=( {geo:{},right:V(),up:V(),tangent:V(),matrix:new THREE.Matrix4(),q:new THREE.Quaternion(),rot:new THREE.Quaternion(),flat:new THREE.Quaternion()} )}
function writeOffset(out,p,x,y,z){out.set(p.x+p.rx*x+p.ux*y-p.tx*z,p.y+p.ry*x+p.uy*y-p.ty*z,p.z+p.rz*x+p.uz*y-p.tz*z);return out}
export function poseCraft(craft,racer,time,visible=true){
 craft.root.visible=craft.shadow.visible=craft.under.visible=visible;
 if(!visible)return;
 const work=poseScratch(craft),geo=sample(racer.pos,work.geo),speed=racer.speed/MAX_SPEED;
 const hover=1.05+Math.sin(time*5.6+craft.index*1.8)*(.035+.055*speed);
 writeOffset(craft.root.position,geo,racer.lane,hover,0);
 work.right.set(geo.rx,geo.ry,geo.rz).normalize();work.up.set(geo.ux,geo.uy,geo.uz).normalize();work.tangent.set(geo.tx,geo.ty,geo.tz).normalize().negate();
 const q=work.q.setFromRotationMatrix(work.matrix.makeBasis(work.right,work.up,work.tangent)),roll=clamp(-racer.steer*.21-racer.laneV*.008,-.39,.39);
 const rot=work.rot;
 craft.root.quaternion.copy(q).multiply(rot.setFromAxisAngle(poseAxisY,-racer.yaw*(racer.drift>.38?.52:.39))).multiply(rot.setFromAxisAngle(poseAxisZ,roll)).multiply(rot.setFromAxisAngle(poseAxisX,racer.brake?.06:racer.boost?-.04:.015));
 const flat=work.flat.copy(q).multiply(rot.setFromAxisAngle(poseAxisX,-Math.PI/2));
 writeOffset(craft.shadow.position,geo,racer.lane,.085,0);craft.shadow.quaternion.copy(flat);
 craft.shadow.scale.set(.94+hover*.05,1.0+hover*.055,1);
 writeOffset(craft.under.position,geo,racer.lane,.092,.15);craft.under.quaternion.copy(flat);
 craft.under.material.opacity=racer.boost?.35:.10+.12*speed;
 const driveBreath=updateCraftMotion(craft,racer,time);
 const jetScale=(.42+speed*.62+(racer.boost?.88:0)+Math.sin(time*31+craft.index)*.035)*driveBreath;
 for(const a of craft.jets){const p=a.plane;p.scale.y=jetScale;p.scale.x=racer.boost?1.32:1;p.position.z=2.89+1.8*jetScale;
  p.material.opacity=(racer.boost?.95:.43+.39*speed)*driveBreath}
 for(const h of craft.halos){const s=racer.boost?1.92:1.02+speed*.42;h.scale.set(s*1.24,s*.46,1);h.material.opacity=(racer.boost?.92:.55+.22*speed)*driveBreath}
 craft.materials.cyan.emissiveIntensity=(racer.boost?3.5:1.6+speed*.9)*driveBreath;
 if(craft.spill)craft.spill.intensity=(racer.boost?70:18+speed*22);
}

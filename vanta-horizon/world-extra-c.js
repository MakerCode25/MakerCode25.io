// Original 3D terrain, architecture and weather for DUNEFALL, ABYSS, ORBITAL.
// Reconstruction after transient workspace reset. Deterministic, mobile instancing.
import * as THREE from './three.module.js';
import {course,LENGTH,HALF_WIDTH,sample,offsetAt} from './course.js';
const TAU=Math.PI*2,V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z),C=x=>new THREE.Color(x);
const mix=(a,b,t)=>a+(b-a)*t,clamp=(v,a,b)=>Math.min(b,Math.max(a,v)),smooth=(a,b,v)=>{let t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t)};
const mat=(color,metalness=.12,roughness=.72,extra={})=>new THREE.MeshStandardMaterial({color,metalness,roughness,...extra}),glow=(color,power=1.4)=>mat(color,.18,.46,{emissive:color,emissiveIntensity:power});
const qx=t=>new THREE.Quaternion().setFromAxisAngle(V(1,0,0),t),qy=t=>new THREE.Quaternion().setFromAxisAngle(V(0,1,0),t),qz=t=>new THREE.Quaternion().setFromAxisAngle(V(0,0,1),t);
const rng=(seed=1)=>()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
const noise=(x,z)=>Math.sin(x*.016+z*.011)*.47+Math.sin(.036*x-.023*z+2.4)*.30+Math.sin(.078*x+.053*z-1.4)*.17+Math.sin(.135*x-.118*z)*.06;
function frame(s){const p=sample(s,{}),r=V(p.rx,p.ry,p.rz).normalize(),u=V(p.ux,p.uy,p.uz).normalize(),f=V(p.tx,p.ty,p.tz).normalize();return {p,q:new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(r,u,f.negate()))}}
function wp(s,x=0,y=0,z=0){const p=sample(s,{});return V(p.x+p.rx*x+p.ux*y-p.tx*z,p.y+p.ry*x+p.uy*y-p.ty*z,p.z+p.rz*x+p.uz*y-p.tz*z)}
const rec=(pos,scale,q=null,color)=>({pos,scale,q,color});
function local(s,x,y,z,sx,sy,sz,q=null,color){const f=frame(s);if(q)f.q.multiply(q);return rec(wp(s,x,y,z),V(sx,sy,sz),f.q,color)}
function batch(g,name,geo,material,records){if(!records.length){geo.dispose();material.dispose();return null}const m=new THREE.InstancedMesh(geo,material,records.length),mx=new THREE.Matrix4(),q=new THREE.Quaternion(),c=new THREE.Color();m.name=name;records.forEach((a,i)=>{mx.compose(a.pos,a.q||q,a.scale);m.setMatrixAt(i,mx);if(a.color!==undefined)m.setColorAt(i,c.set(a.color))});m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true;m.computeBoundingSphere();g.add(m);return m}
function place(g,name,geo,m,p,q=null,scale=null){let mesh=new THREE.Mesh(geo,m);mesh.name=name;mesh.position.copy(p);if(q)mesh.quaternion.copy(q);if(scale)mesh.scale.copy(scale);g.add(mesh);return mesh}
const boxes=(g,n,m,r)=>batch(g,n,new THREE.BoxGeometry(1,1,1),m,r),cyls=(g,n,m,r,sides=8,top=1,bottom=1)=>batch(g,n,new THREE.CylinderGeometry(top,bottom,1,sides,1),m,r);
function nearestTrack(stride=7){const points=[];for(let i=0;i<course.length;i+=stride)points.push(course[i]);return (x,z)=>{let best=points[0],d=Infinity;for(const p of points){const d2=(p.x-x)**2+(p.z-z)**2;if(d2<d){d=d2;best=p}}return {p:best,d:Math.sqrt(d)}}}
function bounds(pad=350){let xmin=Infinity,xmax=-Infinity,zmin=Infinity,zmax=-Infinity;for(const p of course){xmin=Math.min(xmin,p.x);xmax=Math.max(xmax,p.x);zmin=Math.min(zmin,p.z);zmax=Math.max(zmax,p.z)}return {xmin:xmin-pad,xmax:xmax+pad,zmin:zmin-pad,zmax:zmax+pad}}
function texture(kind){const w=128,h=kind==='solar'?64:128,d=new Uint8Array(w*h*4),r=rng(551);for(let y=0;y<h;y++)for(let x=0;x<w;x++){let k=(y*w+x)*4,u=x/w*TAU,v=y/h*TAU;
if(kind==='solar'){const edge=x%16===0||y%16===0||x===w-1||y===h-1,bus=x%16===8,f=.78+.24*Math.sin((x+y)*.07)+r()*.11;d[k]=edge?108:bus?70:19*f;d[k+1]=edge?147:bus?105:57*f;d[k+2]=edge?158:bus?132:102*f}else{let a=kind==='sand'?232+Math.sin(v*16+u*3+Math.sin(u*2)*.85)*7+Math.sin(u*7+v*2)*3+(r()-.5)*11:206+11*Math.sin(u*5+Math.sin(v*3)*1.5+v*7)+10*Math.sin(u*14-v*11)+(r()-.5)*14;d[k]=d[k+1]=d[k+2]=clamp(Math.round(a),0,255)}d[k+3]=255}
const t=new THREE.DataTexture(d,w,h,THREE.RGBAFormat);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.minFilter=THREE.LinearMipmapLinearFilter;t.magFilter=THREE.LinearFilter;t.generateMipmaps=true;t.anisotropy=2;t.needsUpdate=true;return t}
function terrain(g,n,mobile,ground,col,b,resD,resM,tex){const nx=mobile?resM:resD,nz=Math.ceil(nx*(b.zmax-b.zmin)/(b.xmax-b.xmin)),p=[],uv=[],cs=[],idx=[],r=rng(4021);for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){const dx=(b.xmax-b.xmin)/nx,dz=(b.zmax-b.zmin)/nz,x=b.xmin+i*dx+((i&&i<nx)?(r()-.5)*dx*.24:0),z=b.zmin+j*dz+((j&&j<nz)?(r()-.5)*dz*.24:0),y=ground(x,z),c=col(x,z,y,r());p.push(x,y,z);uv.push(x/24,z/24);cs.push(c.r,c.g,c.b)}for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){let a=j*(nx+1)+i,b=a+1,c=a+nx+1,d=c+1;idx.push(a,c,b,b,c,d)}let geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geo.setAttribute('color',new THREE.Float32BufferAttribute(cs,3));geo.setIndex(idx);geo.computeVertexNormals();return place(g,n,geo,mat(0xffffff,.02,.92,{vertexColors:true,side:THREE.DoubleSide,map:tex}),V())}
function wind(g,n,mobile,{color,amount,length,speed,vertical,seed}){const count=mobile?Math.ceil(amount*.52):amount,r=rng(seed),state=new Float32Array(count*4),arr=new Float32Array(count*6);for(let i=0;i<count;i++){state[i*4]=(r()-.5)*140;state[i*4+1]=-3+r()*29;state[i*4+2]=(r()-.5)*175;state[i*4+3]=.55+r()}const geo=new THREE.BufferGeometry(),a=new THREE.BufferAttribute(arr,3);a.setUsage(THREE.DynamicDrawUsage);geo.setAttribute('position',a);let mesh=new THREE.LineSegments(geo,new THREE.LineBasicMaterial({color,transparent:true,opacity:.15,depthWrite:false}));mesh.name=n;mesh.frustumCulled=false;g.add(mesh);return (camera,dt)=>{let d=Number.isFinite(dt)?clamp(dt,0,.1):0;for(let i=0;i<count;i++){let k=i*4,j=i*6,s=state[k+3],x=state[k]+speed*s*d,y=state[k+1]+vertical*d,z=state[k+2]+.8*d;if(x>70)x-=140;if(y>26)y=-3;if(z>87.5)z-=175;state[k]=x;state[k+1]=y;state[k+2]=z;arr[j]=x;arr[j+1]=y;arr[j+2]=z;arr[j+3]=x+length*s;arr[j+4]=y+.16*s;arr[j+5]=z+length*.17*s}a.needsUpdate=true;mesh.position.copy(camera.position)}}
function solarFields(g,mobile,h){const spans=[[.02,.14,-1],[.15,.26,-1],[.27,.33,1],[.37,.45,1],[.75,.85,-1],[.86,.96,1]],base=[],posts=[],frames=[],panels=[],status=[],r=rng(538);for(const [a,b,side]of spans){const cols=mobile?8:12,rows=mobile?3:4;for(let i=0;i<cols;i++)for(let j=0;j<rows;j++){const s=LENGTH*mix(a,b,(i+.5)/cols),p=offsetAt(s,side*(HALF_WIDTH+32+j*25),0,{}),y=h(p.x,p.z),q=qy(.16+side*.10+(r()-.5)*.14).multiply(qx(-Math.PI*.34));base.push(rec(V(p.x,y+.5,p.z),V(5.8,1,4.5)));posts.push(rec(V(p.x,y+4.3,p.z),V(1.15,7.6,1.15)));frames.push(rec(V(p.x,y+8.3,p.z),V(14.8,8.1,.6),q));panels.push(rec(V(0,0,.42).applyQuaternion(q).add(V(p.x,y+8.3,p.z)),V(14.2,7.6,.16),q));if(!mobile||(i%2===0&&j===0))status.push(rec(V(p.x,y+3.8,p.z),V(.15,3.8,.15)))}}boxes(g,'DUNEFALL_HELIOSTAT_CONCRETE',mat(0xb8a28a,.03,.84),base);cyls(g,'DUNEFALL_HELIOSTAT_MASTS',mat(0x756e65,.7,.5),posts,mobile?6:8);boxes(g,'DUNEFALL_HELIOSTAT_FRAMES',mat(0x9da8ab,.7,.45),frames);boxes(g,'DUNEFALL_HELIOSTAT_CELLS',mat(0xa4c5ff,.64,.40,{map:texture('solar')}),panels);boxes(g,'DUNEFALL_HELIOSTAT_STATUS',glow(0x70f7ed,1.1),status)}
function solarCrown(g,mobile,h){const p=offsetAt(LENGTH*.337,-142,0,{}),y=h(p.x,p.z),c=V(p.x,y,p.z),stone=mat(0xc78f52,.08,.73),alloy=mat(0xd0b688,.69,.38),light=glow(0xffe0a0,1.5);for(let i=0;i<4;i++){let w=60-i*10;place(g,'DUNEFALL_CROWN_TERRACE_'+i,new THREE.BoxGeometry(w,4.6,w),stone,c.clone().add(V(0,2+i*4.35,0)),qy(Math.PI/4))}place(g,'DUNEFALL_CROWN_SPIRE',new THREE.CylinderGeometry(6,14,55,5,1),alloy,c.clone().add(V(0,41,0)),qy(Math.PI/5));place(g,'DUNEFALL_CROWN_HEART',new THREE.IcosahedronGeometry(8.5,1),light,c.clone().add(V(0,72,0)));place(g,'DUNEFALL_CROWN_OUTER_RING',new THREE.TorusGeometry(37,2.8,8,mobile?44:72),alloy,c.clone().add(V(0,56,0)),qx(-.58));place(g,'DUNEFALL_CROWN_EMISSIVE_INLAY',new THREE.TorusGeometry(36.8,.45,5,mobile?40:64),light,c.clone().add(V(0,56,0)),qx(-.58));let stands=[],frames=[],cells=[],n=mobile?14:20;for(let i=0;i<n;i++){let a=i/n*TAU,x=p.x+Math.cos(a)*74,z=p.z+Math.sin(a)*74,b=h(x,z),q=qy(-a+Math.PI/2).multiply(qx(-.85));stands.push(rec(V(x,b+2.5,z),V(5.5,5,5.5)));frames.push(rec(V(x,b+8,z),V(12.4,8.2,.58),q));cells.push(rec(V(0,0,.35).applyQuaternion(q).add(V(x,b+8,z)),V(11.7,7.6,.12),q))}boxes(g,'DUNEFALL_CROWN_MIRROR_PEDESTALS',stone,stands);boxes(g,'DUNEFALL_CROWN_MIRROR_FRAMES',alloy,frames);boxes(g,'DUNEFALL_CROWN_MIRROR_CELLS',mat(0xdbedff,.82,.24,{map:texture('solar')}),cells)}
function obelisks(g,mobile,h){const sides=[],caps=[],stands=[],r=rng(883),ledges=[],n=mobile?24:36;for(let i=0;i<n;i++){let s=LENGTH*(.49+.17*i/n),side=i%2?1:-1,p=offsetAt(s,side*(HALF_WIDTH+33+r()*25),0,{}),y=h(p.x,p.z),height=18+r()*25,w=7+r()*7,q=qy(Math.PI/4+.25*r()).multiply(qz(side*(.12+.12*r())));sides.push(rec(V(p.x,y+height*.5,p.z),V(w,height,w*.7),q,0xc69c66));stands.push(rec(V(p.x,y+1.5,p.z),V(w*1.5,3,w*1.2),qy(Math.PI/4)));caps.push(rec(V(p.x,y+height*.88,p.z),V(w*.55,height*.13,w*.62),q));ledges.push(rec(V(p.x,y+height*.47,p.z),V(w*1.08,.4,w*.84),q))}cyls(g,'DUNEFALL_OBELISKS',mat(0xffffff,.14,.8),sides,4,.64,1);boxes(g,'DUNEFALL_OBELISK_BASES',mat(0xab8052,.06,.85),stands);cyls(g,'DUNEFALL_OBELISK_GOLD_CAPS',mat(0xf1c57a,.7,.4),caps,4,.62,1);boxes(g,'DUNEFALL_OBELISK_INLAYS',glow(0xffdf9f,1.1),ledges)}
// DUNEFALL solar settlement: concentrated-heat receivers, servicing architecture,
// utility conduit and a small number of real rotating windcatchers. This is a
// desert energy campus in the race world, not skyline imagery or palette swap.
function duneInfrastructure(g,mobile,groundY){
 const stone=mat(0xd1ae7e,.06,.84),sandstone=mat(0xb88e60,.09,.77),alloy=mat(0xbeb3a2,.65,.48),dark=mat(0x344952,.48,.49),blue=mat(0x89b8c5,.57,.36,{map:texture('solar')}),amber=glow(0xffc56f,1.05),cyan=glow(0x76dbe2,.9);
 // Terrain under a wide building may vary by many metres. Extend the
 // podium into the lowest sampled corner, avoiding floating blocks on slopes.
 function embeddedFoundation(x,z,q,w,l,top){
  let lowest=groundY(x,z);
  for(const sx of [-.5,0,.5])for(const sz of [-.5,0,.5]){
   const p=V(sx*w,0,sz*l).applyQuaternion(q);lowest=Math.min(lowest,groundY(x+p.x,z+p.z));
  }
  const bottom=lowest-7;return rec(V(x,(top+bottom)*.5,z),V(w,Math.max(2,top-bottom),l),q);
 }
 const ped=[],shaft=[],topCollar=[],receiver=[],caps=[],fins=[],coreWindows=[],ringBases=[],condenser=[],towers=[];
 for(const [fraction,side,offset,height] of [[.353,1,113,48],[.391,1,117,48],[.215,-1,139,46],[.595,-1,89,59],[.78,1,125,45]]){
  const p=offsetAt(fraction*LENGTH,side*offset,0,{}),y=groundY(p.x,p.z),c=V(p.x,y,p.z),rot=(fraction+.18)*TAU;towers.push({x:p.x,z:p.z});
  ped.push(embeddedFoundation(p.x,p.z,qy(rot),31,31,y+3.2));ringBases.push(rec(c.clone().add(V(0,4,0)),V(15,3.6,15),qy(rot)));
  shaft.push(rec(c.clone().add(V(0,height*.52,0)),V(8.4,height,8.4),qy(rot)));
  topCollar.push(rec(c.clone().add(V(0,height*.91,0)),V(12,5,12),qy(rot)));
  receiver.push(rec(c.clone().add(V(0,height+4,0)),V(12.6,11.5,12.6),qy(rot)));
  caps.push(rec(c.clone().add(V(0,height+11.5,0)),V(10.4,4,10.4),qy(rot)));
  for(let i=0;i<12;i++){
   const a=i/12*TAU+rot,x=Math.cos(a),z=Math.sin(a),q=qy(Math.PI/2-a);
   fins.push(rec(c.clone().add(V(x*12.5,height+3.9,z*12.5)),V(4.5,9.3,1.0),q));
   coreWindows.push(rec(c.clone().add(V(x*13.05,height+3.4,z*13.05)),V(2,5.1,.18),q));
   if(i%3===0)condenser.push(rec(c.clone().add(V(x*10.2,height*.43,z*10.2)),V(1.15,height*.63,1.15),qy(a)));
  }
 }
 boxes(g,'DUNEFALL_HEAT_RECEIVER_FOUNDATIONS',sandstone,ped);
 cyls(g,'DUNEFALL_HEAT_RECEIVER_PLINTHS',stone,ringBases,8,.82,1);
 cyls(g,'DUNEFALL_HEAT_RECEIVER_TOWER',stone,shaft,8,.60,1);
 cyls(g,'DUNEFALL_HEAT_RECEIVER_COLLARS',alloy,topCollar,12,.76,1);
 cyls(g,'DUNEFALL_HEAT_RECEIVER_CORE',dark,receiver,12,1,1);
 cyls(g,'DUNEFALL_HEAT_RECEIVER_CAPS',alloy,caps,12,.72,1);
 boxes(g,'DUNEFALL_HEAT_CONCENTRATOR_FINS',dark,fins);
 boxes(g,'DUNEFALL_HEAT_RECEIVER_WINDOWS',amber,coreWindows);
 cyls(g,'DUNEFALL_HEAT_TOWER_CONDENSATE_PIPES',alloy,condenser,6);

 // Low, stepped desert architecture. Ample negative space remains between
 // solar farms and these compact service districts; no generic city blocks.
 const bases=[],blocks=[],roofSlabs=[],roofCells=[],vents=[],windowBands=[],accentBands=[],r=rng(2781),occupied=[];
 const districts=[[.316,.373,1,144],[.315,.375,-1,193],[.615,.655,1,90],[.755,.801,-1,118]];
 for(const [start,end,side,offset] of districts){
  const count=mobile?5:9;
  for(let i=0;i<count;i++){
   const f=mix(start,end,(i+.5)/count),p=offsetAt(LENGTH*f,side*(offset+(i%2)*32+9*r()),0,{}),x=p.x,z=p.z;
   if(towers.some(q=>Math.hypot(x-q.x,z-q.z)<46)||occupied.some(q=>Math.hypot(x-q.x,z-q.z)<34))continue;
   occupied.push({x,z});const y=groundY(x,z),w=18+r()*13,l=24+r()*15,h=11+r()*11,q=qy(.32+.3*side+r()*.5);
   bases.push(embeddedFoundation(x,z,q,w+5,l+4,y+2.6));
   blocks.push(rec(V(x,y+h*.50,z),V(w,h,l),q,0xe0c29a));
   const cap=V(x,y+h+1.2,z);
   roofSlabs.push(rec(cap,V(w*.86,2.4,l*.92),q));
   const top=V(0,1.45,0).applyQuaternion(q).add(cap);
   roofCells.push(rec(top,V(w*.62,.35,l*.77),q));
   // Slots on all faces: at least one patterned facade is seen from
   // either approach on the racing loop. Deep blue low-backed window strips.
   for(const sign of [-1,1])for(let j=0;j<2;j++){
    const along=(j-.5)*.43,front=V(along*w,h*.64,sign*l*.511).applyQuaternion(q).add(V(x,y,z)),sideSlot=V(sign*w*.511,h*.64,along*l).applyQuaternion(q).add(V(x,y,z));
    windowBands.push(rec(front,V(w*.26,2.8,.55),q));windowBands.push(rec(sideSlot,V(.55,2.8,l*.26),q));
   }
   const vent=V(w*.43,h*.72,0).applyQuaternion(q).add(V(x,y,z));vents.push(rec(vent,V(1.1,h*.30,l*.52),q));
   const ventTop=V(w*.17,0,-l*.33).applyQuaternion(q).add(cap);vents.push(rec(ventTop,V(w*.22,4.2,3.4),q));
   accentBands.push(rec(V(-w*.50,h*.12,0).applyQuaternion(q).add(V(x,y,z)),V(.28,.32,l*.74),q));
  }
 }
 boxes(g,'DUNEFALL_SOLAR_CITY_PODIUMS',sandstone,bases);
 boxes(g,'DUNEFALL_SOLAR_CITY_MODULES',mat(0xffffff,.10,.72),blocks);
 boxes(g,'DUNEFALL_SOLAR_CITY_ROOF_CAPS',alloy,roofSlabs);
 boxes(g,'DUNEFALL_SOLAR_CITY_SUN_ROOFS',blue,roofCells);
 boxes(g,'DUNEFALL_SOLAR_CITY_AIR_VENTS',dark,vents);
 boxes(g,'DUNEFALL_SOLAR_CITY_WINDOW_SLOTS',dark,windowBands);
 boxes(g,'DUNEFALL_SOLAR_CITY_SERVICE_LIGHTS',cyan,accentBands);

 // Tall paired heliostat sails above the low field rows. In plan, every
 // service frame sits well outside the 19.2m road and its race camera corridor.
 const sails=[],sailCells=[],sailMasts=[],sailBases=[],sailFrames=[];
 for(const [f,side,off] of [[.287,1,77],[.316,1,128],[.351,-1,123],[.406,1,90],[.566,1,72],[.705,-1,74],[.915,-1,72]]){
  const p=offsetAt(LENGTH*f,side*off,0,{}),x=p.x,z=p.z,y=groundY(x,z),q=qy(-.55+side*.25);
  sailBases.push(rec(V(x,y+1,z),V(11.5,2.3,9),q));
  sailMasts.push(rec(V(x,y+8,z),V(1.4,16,1.4),q));sailFrames.push(rec(V(x,y+15,z),V(24,.8,1.8),q));
  for(const k of [-1,1]){
   const hinge=V(k*8.2,18.2,0).applyQuaternion(q).add(V(x,y,z)),panelQ=q.clone().multiply(qx(-.40)).multiply(qz(k*.16));
   sails.push(rec(hinge.clone(),V(15.5,12,.75),panelQ));sailCells.push(rec(V(0,0,.44).applyQuaternion(panelQ).add(hinge),V(14.4,11.1,.16),panelQ));
  }
 }
 boxes(g,'DUNEFALL_SAIL_CONCRETE_ANCHORS',stone,sailBases);
 cyls(g,'DUNEFALL_SAIL_MASTS',alloy,sailMasts,8);
 boxes(g,'DUNEFALL_SAIL_CROSSBEAMS',alloy,sailFrames);
 boxes(g,'DUNEFALL_SAIL_PANEL_FRAMES',alloy,sails);
 boxes(g,'DUNEFALL_SAIL_PHOTOVOLTAIC_SURFACES',blue,sailCells);

 // Road-edge thermal service pipe and insulator supports, not obstacles.
 // Frames use the local tangent, so the conduits follow the actual road arcs.
 const conduits=[],insulators=[],pipePosts=[],pipeBoxes=[];
 for(const [begin,end,side] of [[.275,.33,1],[.455,.52,-1],[.78,.823,1]]){
  const n=Math.max(1,Math.ceil((end-begin)*LENGTH/(mobile?34:25))),span=(end-begin)*LENGTH/n;
  for(let i=0;i<n;i++){
   const s0=LENGTH*begin+i*span,s=s0+.5*span,x=side*(HALF_WIDTH+17.5),a=wp(s0,x,1.7),b=wp(s0+span,x,1.7),delta=b.clone().sub(a),spanLen=delta.length(),p=a.clone().lerp(b,.5),y=groundY(p.x,p.z),q=frame(s).q,pipeQ=new THREE.Quaternion().setFromUnitVectors(V(0,1,0),delta.normalize());
   // Real chord-to-chord connections make the pipe continuous through bends.
   conduits.push(rec(p,V(.77,spanLen+.28,.77),pipeQ));
   insulators.push(rec(b.clone(),V(1.13,2.4,1.13),pipeQ));
   const foot=Math.min(y,p.y-2)-1.5;pipePosts.push(rec(V(p.x,(p.y+foot)*.5,p.z),V(1.2,p.y-foot,1.2),q));
   if(i%4===0)pipeBoxes.push(local(s,x+side*1.6,2.35,0,2.8,2.4,4.4,null,0xc8b298));
  }
 }
 cyls(g,'DUNEFALL_THERMAL_SERVICE_PIPES',mat(0xa7815d,.55,.49),conduits,7);
 cyls(g,'DUNEFALL_THERMAL_PIPE_INSULATORS',dark,insulators,7);
 boxes(g,'DUNEFALL_THERMAL_PIPE_SUPPORTS',alloy,pipePosts);
 boxes(g,'DUNEFALL_THERMAL_JUNCTION_CASES',mat(0xffffff,.43,.57),pipeBoxes);

 // Small rotating vertical-axis windcatchers act as live energy-campus
 // details. One mesh per rotor, static supports instanced, no timers.
 const windBases=[],windMasts=[],windCaps=[],rotors=[];
 const vertex=[],index=[];for(let k=0;k<3;k++)for(let j=0;j<=5;j++){
  const a=k/3*TAU+(j/5-.5)*1.15,y=(j/5-.5)*10;
  vertex.push(Math.cos(a)*5.4,y,Math.sin(a)*5.4,Math.cos(a+.32)*6.2,y,Math.sin(a+.32)*6.2);
  if(j<5){const i=k*12+j*2;index.push(i,i+1,i+2,i+1,i+3,i+2)}
 }
 const rotorGeo=new THREE.BufferGeometry();rotorGeo.setAttribute('position',new THREE.Float32BufferAttribute(vertex,3));rotorGeo.setIndex(index);rotorGeo.computeVertexNormals();
 const rotorMat=mat(0x76a7b8,.56,.36,{side:THREE.DoubleSide});
 for(const [f,side,off] of [[.297,1,32],[.34,-1,40],[.48,1,36],[.725,-1,35],[.91,1,38]]){
  const p=offsetAt(LENGTH*f,side*(HALF_WIDTH+off),0,{}),y=groundY(p.x,p.z),x=p.x,z=p.z;
  windBases.push(rec(V(x,y+1,z),V(8,3.1,8)));
  windMasts.push(rec(V(x,y+10,z),V(1.4,20,1.4)));
  windCaps.push(rec(V(x,y+28.5,z),V(.65,1.2,.65)));
  const rotor=place(g,'DUNEFALL_LIVE_WINDCATCHER',rotorGeo,rotorMat,V(x,y+23,z),qy(f*TAU));rotors.push({mesh:rotor,speed:.32+.14*f});
 }
 boxes(g,'DUNEFALL_WINDCATCHER_ANCHORS',stone,windBases);
 cyls(g,'DUNEFALL_WINDCATCHER_COLUMNS',alloy,windMasts,8,.64,1);
 cyls(g,'DUNEFALL_WINDCATCHER_STATUS',cyan,windCaps,6);
 return dt=>{const step=Number.isFinite(dt)?clamp(dt,0,.1):0;for(const x of rotors)x.mesh.rotation.y+=x.speed*step};
}
// Purpose-built energy infrastructure on three formerly sparse sectors.
// Two engineered gates have very different silhouettes: a high launch
// photovoltaic canopy and an open heat-transfer Sun Gate. The final
// straight keeps the desert horizon open, with selective wind control.
function duneSectorLandmarks(g,mobile,groundY){
 const stone=mat(0xc9a77c,.07,.79),sandstone=mat(0xad8158,.09,.79),alloy=mat(0xb8b1a3,.63,.46),dark=mat(0x3f5159,.52,.53),blue=mat(0xa2c2d8,.58,.37,{map:texture('solar')}),cyan=glow(0x75dbe5,1.05),amber=glow(0xffc17d,.92);
 const foot=[],columns=[],beams=[],web=[],panelFrames=[],panelCells=[],decks=[],housings=[],ports=[],markers=[],manifolds=[],fins=[];
 const beam=(a,b,w,d=w)=>{const delta=b.clone().sub(a),len=delta.length(),q=new THREE.Quaternion().setFromUnitVectors(V(0,1,0),delta.normalize());return rec(a.clone().lerp(b,.5),V(w,len+.12,d),q)};
 function footing(s,l,z,w=8,d=8){
  const c=wp(s,l,0,z),q=frame(s).q,y=groundY(c.x,c.z);let min=y;
  for(const a of [-1,1])for(const b of [-1,1]){const v=wp(s,l+a*w*.5,0,z+b*d*.5);min=Math.min(min,groundY(v.x,v.z))}
  const top=y+2.2,bottom=min-5;foot.push(rec(V(c.x,(top+bottom)*.5,c.z),V(w,top-bottom,d),qy(Math.atan2(-sample(s).tz,sample(s).tx))));return V(c.x,top,c.z);
 }
 // Solar Launch: photovoltaic shade/energy bridge, tapered masonry piers
 // anchored to the dune floor and a high open-lattice truss. Four broad
 // panels are tilted toward the solar field; actual clear span >18 m.
 {
  const s=LENGTH*.102,l=HALF_WIDTH+12.4;
  for(const z of [-9.8,9.8])for(const side of [-1,1]){
   const p=footing(s,side*l,z,9.6,9.5),top=wp(s,side*(l-.8),24.8,z);
   columns.push(beam(p,top,3.9,3.4));
   const braceRoot=wp(s,side*(l+3.0),7.4,z),braceTop=wp(s,side*(l-1.2),24.1,z);
   web.push(beam(braceRoot,braceTop,1.1,1.25));
   housings.push(local(s,side*l,22.8,z,5.2,2.0,4.9));
   markers.push(local(s,side*l-side*2.1,22.5,z-2.2,.32,.48,1.2));
  }
  for(const z of [-9.8,9.8]){
   beams.push(beam(wp(s,-l,24.4,z),wp(s,l,24.4,z),1.7,2.4));
   web.push(beam(wp(s,-l,26.2,z),wp(s,0,26.2,z),.85,.85));
   web.push(beam(wp(s,0,26.2,z),wp(s,l,26.2,z),.85,.85));
  }
  for(const side of [-1,1]){
   beams.push(beam(wp(s,side*l,24.5,-9.8),wp(s,side*l,24.5,9.8),1.65,1.5));
   for(const z of [-5.0,5.0]){
    const orient=qx(.38).multiply(qz(side*.28)),x=side*10.6,y=27.0;
    panelFrames.push(local(s,x,y,z,21.5,1.1,9.7,orient));
    panelCells.push(local(s,x-side*.18,y+.72,z,20.3,.22,8.9,orient));
   }
   // Lateral heat-exchange manifold, entirely outside racing width.
   manifolds.push(local(s,side*(l+1.8),20.8,0,11.2,1.6,1.6));
  }
  // Small launch energy service dock raised to road level and founded to
  // the real terrain, not a floating building on the far dune.
  const ss=LENGTH*.116,x=HALF_WIDTH+32;
  for(const z of [-8,8])for(const side of [-1,1]){
   const lx=x+side*8,p=footing(ss,lx,z,4.2,4.4),top=wp(ss,lx,-2.7,z);columns.push(beam(p,top,1.9,1.9));
  }
  decks.push(local(ss,x,-2.6,0,21.4,2.4,23.8));
  housings.push(local(ss,x,2.0,0,17.2,7.1,17.5));
  panelFrames.push(local(ss,x,6.1,0,18.1,1.1,18.5));
  panelCells.push(local(ss,x,6.9,0,16.4,.22,17.2));
  for(let i=0;i<3;i++){ports.push(local(ss,x-8.75,3.2,(i-1)*5.1,.24,1.9,3.2));fins.push(local(ss,x+8.3,4.0,(i-1)*4.7,1.1,2.8,3.1));}
  markers.push(local(ss,x-9.1,.8,0,.28,.38,6.4));
 }
 // Sun Gate: two tall open thermal-collector towers with separate vertical
 // reflective solar wings and a high transfer manifold, not a generic ring.
 {
  const s=LENGTH*.771,l=HALF_WIDTH+14.5;
  for(const side of [-1,1]){
   const p=footing(s,side*l,0,11.0,9.7),top=wp(s,side*(l-1.6),30.8,0);
   columns.push(beam(p,top,4.4,3.9));
   const buttress=footing(s,side*(l+9.3),3.3,5.8,6.3);
   web.push(beam(buttress,wp(s,side*l,25.8,1.1),2.1,1.9));
   housings.push(local(s,side*(l-1.5),29.5,0,6.8,3.8,7.1));
   // Outboard angle-tilted photovoltaic sails on each receiver mast.
   for(const wing of [-1,1]){
    // The inner and outer solar wings form a swept, asymmetric petal
    // silhouette. Cell faces point toward the approach (+local Z), not
    // away from the race camera. Both actual panel faces and structure
    // are preserved with the thick frame behind the thin cell surface.
    const x=side*(l+6.2+(wing>0?10.2:0)),y=wing>0?25.3:28.6,z=wing>0?-.7:1.3;
    const orient=qy(side*.22).multiply(qz(side*(wing>0?-.48:.31))).multiply(qx(.12));
    panelFrames.push(local(s,x,y,z,13.4,15.6,.82,orient));
    const normal=V(0,0,.56).applyQuaternion(orient),frameQ=orient.clone();
    panelCells.push(local(s,x+normal.x,y+normal.y,z+normal.z,12.3,14.5,.20,frameQ));
   }
   beams.push(beam(wp(s,side*l,28.3,0),wp(s,side*(l+13.2),20.5,0),1.7,1.6));
   ports.push(local(s,side*(l-3.8),29.4,-3.6,.25,1.3,1.25));
   markers.push(local(s,side*(l-2.3),29.8,-3.7,1.35,.42,.26));
  }
  // Elevated heat transfer pipe and cross brace keep the gate airy.
  beams.push(beam(wp(s,-l,27.1,0),wp(s,l,27.1,0),1.7,2.8));
  for(const side of [-1,1])web.push(beam(wp(s,side*(l-1.8),30.7,0),wp(s,0,27.3,0),1.05,1.3));
  manifolds.push(local(s,0,29.2,0,l*1.75,1.4,1.4));
  housings.push(local(s,0,27.2,0,7.7,1.9,3.4));
  markers.push(local(s,0,27.25,-1.8,6.2,.36,.21));
 }
 boxes(g,'DUNEFALL_SECTOR_ENERGY_EMBEDDED_FOOTINGS',sandstone,foot);
 boxes(g,'DUNEFALL_SECTOR_ENERGY_LOAD_COLUMNS',stone,columns);
 boxes(g,'DUNEFALL_SECTOR_ENERGY_CROSSBEAMS',alloy,beams);
 boxes(g,'DUNEFALL_SECTOR_ENERGY_BRACES',dark,web);
 boxes(g,'DUNEFALL_SECTOR_ENERGY_SOLAR_FRAMES',alloy,panelFrames);
 boxes(g,'DUNEFALL_SECTOR_ENERGY_SOLAR_CELLS',blue,panelCells);
 boxes(g,'DUNEFALL_SECTOR_ENERGY_SERVICE_DECKS',alloy,decks);
 boxes(g,'DUNEFALL_SECTOR_ENERGY_EQUIPMENT',stone,housings);
 boxes(g,'DUNEFALL_SECTOR_ENERGY_SERVICE_PORTS',dark,ports);
 boxes(g,'DUNEFALL_SECTOR_ENERGY_TRANSFER_PIPES',mat(0xb38e60,.57,.43),manifolds);
 boxes(g,'DUNEFALL_SECTOR_ENERGY_RADIATOR_FINS',dark,fins);
 boxes(g,'DUNEFALL_SECTOR_ENERGY_MARKER_STRIPS',cyan,markers);

 // Sand Sea Straight: a few grounded, wind-cut sedimentary rock forms
 // and a short actual slatted windbreak. Leave the long sightline and
 // sweeping desert sky deliberately open.
 const r=rng(1918),pos=[],colors=[],idx=[],n=7,levels=[0,.27,.58,.81,1],radii=[1,.89,.67,.48,.64],bands=[0x936b40,0xbc8d53,0xc6a16a,0x9f794c,0xe0be85];
 for(let j=0;j<levels.length;j++)for(let i=0;i<n;i++){
  const a=i/n*TAU+j*.08,rad=radii[j]*(.86+.24*r()),y=levels[j]+(j&&j<4?(.045*(r()-.5)):0),cc=C(bands[j]).multiplyScalar(.88+.16*r());
  pos.push(Math.cos(a)*rad+j*.025,y,Math.sin(a)*rad+j*.018);colors.push(cc.r,cc.g,cc.b);
 }
 for(let j=0;j<4;j++)for(let i=0;i<n;i++){let a=j*n+i,b=j*n+(i+1)%n,c=a+n,d=b+n;idx.push(a,c,b,b,c,d)}
 let tip=pos.length/3;pos.push(.16,1.01,.10);const color=C(0xddbb82);colors.push(color.r,color.g,color.b);for(let i=0;i<n;i++)idx.push(4*n+i,tip,4*n+(i+1)%n);
 const rockGeo=new THREE.BufferGeometry();rockGeo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));rockGeo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));rockGeo.setIndex(idx);rockGeo.computeVertexNormals();
 const rocks=[],rockMat=mat(0xffffff,.02,.91,{vertexColors:true,flatShading:true});
 for(const [f,side,offset,w,h,d]of [[.928,-1,42,12,19,14],[.932,-1,53,9,25,11],[.938,-1,49,18,15,16],[.951,-1,61,16,22,14],[.957,-1,58,11,27,11],[.967,1,61,18,13,16]]){
  const p=offsetAt(LENGTH*f,side*offset,0,{}),y=groundY(p.x,p.z);rocks.push(rec(V(p.x,y-3.4,p.z),V(w,h,d),qy(f*TAU+.25*r()).multiply(qz((r()-.5)*.09))));
 }
 batch(g,'DUNEFALL_SAND_SEA_WIND_CUT_STRATA',rockGeo,rockMat,rocks);
 const windPosts=[],windSlats=[],windFeet=[];
 for(let i=0;i<(mobile?6:8);i++){
  const s=LENGTH*mix(.929,.949,(i+.5)/(mobile?6:8)),l=-(HALF_WIDTH+19),p=wp(s,l,0),floor=groundY(p.x,p.z),deck=sample(s).y,top=Math.max(deck+5.2,floor+6.6),q=frame(s).q;
  windFeet.push(rec(V(p.x,floor+.4,p.z),V(3.8,2.0,3.0),q));
  windPosts.push(rec(V(p.x,(top+floor-1)*.5,p.z),V(1.1,top-floor+1,1.1),q));
  for(let k=0;k<3;k++){const h=top-1.3-k*1.6;windSlats.push(rec(V(p.x,h,p.z),V(.33,1.12,6.8),q.clone().multiply(qz(-.20))));}
 }
 boxes(g,'DUNEFALL_SAND_SEA_WINDBREAK_ANCHORS',stone,windFeet);
 boxes(g,'DUNEFALL_SAND_SEA_WINDBREAK_POSTS',alloy,windPosts);
 boxes(g,'DUNEFALL_SAND_SEA_SLATTED_WIND_DEFLECTORS',sandstone,windSlats);
}
// Wind-cut sandstone bridge, isolated from the energy campus and race deck.
// A continuous natural arch with two deeply embedded tapered abutments;
// horizontal sediment bedding runs across the arch and surrounding buttes.
function duneCrestGeology(g,mobile,groundY){
 const p=[],c=[],uv=[],index=[],rand=rng(20261229),segments=mobile?38:54,sides=mobile?11:15;
 const sandstone=[0xc39868,0xb18456,0xcdab77,0xb98356,0xd4b07d].map(x=>C(x));
 function rockVertex(x,y,z,shade=1){
  const bedding=(y+.055*x+.026*z+2.1*Math.sin(x*.039+z*.022))/14,layer=Math.floor(bedding);
  const t=bedding-layer,band=sandstone[((layer%5)+5)%5].clone().lerp(sandstone[(((layer+1)%5)+5)%5],smooth(.76,1,t));
  band.multiplyScalar(shade*(.93+.09*rand())*(.88+.14*smooth(0,.19,t)));
  p.push(x,y,z);c.push(band.r,band.g,band.b);uv.push((x+z*.37)/55,(y+x*.055+z*.026)/28);
 }
 function connect(start,rows,n){
  for(let j=0;j<rows-1;j++)for(let i=0;i<n;i++){
   let a=start+j*n+i,b=start+j*n+(i+1)%n,d=a+n,e=b+n;
   index.push(a,b,d,b,e,d);
  }
 }
 // These survey coordinates are chosen for the outer Dune Crest (no road
 // or solar equipment under the bridge). The arch plane is skewed into
 // the prevailing wind; offset shape and slab profile avoid a perfect torus.
 const center=V(894,0,-146),axis=V(.988,0,-.154),depth=V(-axis.z,0,axis.x);
 const localPoint=(x,y,z)=>center.clone().addScaledVector(axis,x).addScaledVector(depth,z).add(V(0,y,0));
 const a=localPoint(-39,-5,0),b=localPoint(42,-5,0);a.y=groundY(a.x,a.z)-14;b.y=groundY(b.x,b.z)-13;
 const spine=new THREE.CatmullRomCurve3([a,localPoint(-41,35,-6),localPoint(-34,76,-5),localPoint(-25,112,1),localPoint(-3,135,3),localPoint(24,122,1),localPoint(42,81,-8),localPoint(43,38,1),b],false,'centripetal');
 let first=p.length/3;
 for(let j=0;j<=segments;j++){
  const t=j/segments,o=spine.getPoint(t),dir=spine.getTangent(t).normalize(),radial=depth.clone().cross(dir).normalize();
  const foot=Math.pow(Math.abs(2*t-1),3),waist=12+16*foot+4.6*Math.sin(t*17)+1.8*Math.cos(t*41);
  const breadth=13+15*foot+3.4*Math.sin(t*14+1)+2*Math.cos(t*27);
  for(let i=0;i<sides;i++){
   const theta=i/sides*TAU,irregular=1+.15*Math.sin(3*theta+t*12)+.085*Math.cos(5*theta-t*10)+.095*(rand()-.5);
   const v=o.clone().addScaledVector(radial,Math.cos(theta)*waist*irregular).addScaledVector(depth,Math.sin(theta)*breadth*irregular);
   rockVertex(v.x,v.y,v.z,.95+.10*Math.sin(theta+t*2));
  }
 }
 connect(first,segments+1,sides);
 // Broken detached bedrock behind each grounded arch foot, ascending
 // through different heights and sloping layers. Rock skirt is embedded
 // below sampled terrain around its entire footprint.
 const buttes=[
  [-68,12,27,24,94,21,.23],[-80,42,27,27,115,20,-.13],
  [70,11,24,25,90,23,.49],[62,42,28,30,112,25,-.32],
  [-12,52,20,29,46,19,.81],[93,36,30,25,78,23,-.51],
  [-70,58,24,20,72,22,.38]
 ];
 for(const [x,z,rx,rz,height,baseW,rot] of buttes){
  const o=localPoint(x,0,z),n=mobile?10:13,layers=mobile?10:14,base=p.length/3;
  let bottom=groundY(o.x,o.z);
  for(let i=0;i<16;i++){const a=i/16*TAU;bottom=Math.min(bottom,groundY(o.x+rx*Math.cos(a),o.z+rz*Math.sin(a)))}
  bottom-=12;
  const top=groundY(o.x,o.z)+height,phase=rand()*TAU;
  for(let j=0;j<=layers;j++){
   const t=j/layers,radius=(1-.40*t)*(.98+.075*Math.sin(t*13+phase))+.065*Math.sin(t*26+phase)-.21*smooth(.78,1,t);
   for(let i=0;i<n;i++){
    const theta=i/n*TAU+rot,irreg=1+.15*Math.sin(theta*3+phase)+.10*Math.cos(theta*5+t*8)+.05*(rand()-.5);
    rockVertex(o.x+rx*radius*irreg*Math.cos(theta)+t*baseW*.18*Math.sin(phase),mix(bottom,top,t)+(j===0?0:2.4*Math.sin(theta*2+phase)*Math.sin(t*Math.PI)),o.z+rz*radius*irreg*Math.sin(theta)+t*baseW*.16*Math.cos(phase),.95+.1*Math.cos(theta+phase));
   }
  }
  connect(base,layers+1,n);
  const cap=p.length/3;rockVertex(o.x+baseW*.18*Math.sin(phase),top+1.3,o.z+baseW*.16*Math.cos(phase));
  for(let i=0;i<n;i++)index.push(base+layers*n+i,base+layers*n+(i+1)%n,cap);
 }
 const geo=new THREE.BufferGeometry();
 geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
 geo.setAttribute('color',new THREE.Float32BufferAttribute(c,3));
 geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
 geo.setIndex(index);geo.computeVertexNormals();
 // Small continuous sediment map, not a billboard or a new downloaded image.
 const w=128,h=128,texels=new Uint8Array(w*h*4),r=rng(3251);
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){
  const u=i/w*TAU,v=j/h*TAU,k=(j*w+i)*4;
  const bed=.5+.5*Math.sin(9*v+.68*Math.sin(2*u+v)+.34*Math.sin(3*u+v*2)+1.2*Math.sin(v*3));
  const grain=.5+.5*Math.sin(23*v+5*u+.45*Math.sin(u*4+2*v));
  const mineral=.5+.5*Math.sin(7*u+3*v+.7*Math.sin(3*u-2*v));
  const fissure=Math.pow(.5+.5*Math.sin(5*u+.7*Math.sin(v)+.24*Math.sin(v*5)),15);
  const value=220+14*Math.pow(bed,.45)-14*Math.pow(1-bed,9)+5*grain+6*mineral-15*fissure+12*(r()-.5);
  texels[k]=Math.round(value);texels[k+1]=Math.round(value-3*mineral);texels[k+2]=Math.round(value-5*mineral);texels[k+3]=255;
 }
 const map=new THREE.DataTexture(texels,w,h,THREE.RGBAFormat);
 map.colorSpace=THREE.SRGBColorSpace;map.wrapS=map.wrapT=THREE.RepeatWrapping;map.minFilter=THREE.LinearMipmapLinearFilter;map.magFilter=THREE.LinearFilter;map.generateMipmaps=true;map.anisotropy=2;map.needsUpdate=true;
 const land=place(g,'DUNEFALL_CREST_NATURAL_STONE_BRIDGE_AND_BUTTES',geo,mat(0xffffff,.015,.95,{vertexColors:true,map,flatShading:true,side:THREE.DoubleSide}),V());
 land.geometry.computeBoundingSphere();
}
function dune(g,mobile){const near=nearestTrack(8),b=bounds(440);function h(x,z){const n=near(x,z),wave=x*.0067+z*.0046+.83*Math.sin(x*.003-z*.004),d=Math.pow(.5+.5*Math.sin(wave),2.85)*68,cr=Math.pow(.5+.5*Math.sin(z*.014-x*.006+1.1),2)*17,bare=2+d+cr+noise(x*.62,z*.62)*6;return mix(Math.min(bare,n.p.y-17),bare,smooth(HALF_WIDTH+6,HALF_WIDTH+64,n.d))}const a=C(0xe6b36c),l=C(0xbe8149),u=C(0xf5cc86);terrain(g,'DUNEFALL_ROLLING_DUNES',mobile,h,(x,z,y,r)=>{let q=Math.sin(x*.0067+z*.0046+.83*Math.sin(x*.003-z*.004));return a.clone().lerp(l,.22+.36*Math.max(0,-q)).lerp(u,.32*Math.max(0,q)).multiplyScalar(.94+.11*r+.025*Math.sin(z*.047+x*.015))},b,124,86,texture('sand'));solarFields(g,mobile,h);solarCrown(g,mobile,h);obelisks(g,mobile,h);const infrastructure=duneInfrastructure(g,mobile,h);duneSectorLandmarks(g,mobile,h);duneCrestGeology(g,mobile,h);const w=wind(g,'DUNEFALL_SAND_WIND',mobile,{color:0xffd08f,amount:100,length:5,speed:8,vertical:.1,seed:850});return {groundY:h,update(camera,dt){w(camera,dt);infrastructure(dt)}}}
// Quartz-like column: six independently faceted sides, a beveled growth
// shoulder and an asymmetric pyramidal termination. UVs preserve each facet
// instead of stretching the final face across the seam.
function crystalGeometry(){
 const p=[],c=[],uv=[],r=rng(992),n=6,base=[],belt=[],shoulder=[];
 for(let i=0;i<n;i++){
  const a=i/n*TAU,rad=.67+.07*r(),dx=Math.cos(a),dz=Math.sin(a);
  base.push([dx*rad*.83,0,dz*rad*.83]);
  belt.push([dx*(rad+.07),.15+.035*r(),dz*(rad+.07)]);
  shoulder.push([dx*(rad+.035)+.045,.66+.055*r(),dz*(rad+.035)-.025]);
 }
 const tip=[.13,1,-.09],tones=[.93,.77,.66,1.0,.84,.70];
 const tri=(a,b,d,uvA,uvB,uvD,t)=>{p.push(...a,...d,...b);uv.push(...uvA,...uvD,...uvB);for(let k=0;k<3;k++){const q=t*(.94+.10*r());c.push(q,q*.99,Math.min(1,q*1.03))}};
 for(let i=0;i<n;i++){const j=(i+1)%n,u=i/n,v=(i+1)/n,t=tones[i];
  tri(base[i],base[j],belt[i],[u,0],[v,0],[u,.15],t*.83);tri(base[j],belt[j],belt[i],[v,0],[v,.15],[u,.15],t*.83);
  tri(belt[i],belt[j],shoulder[i],[u,.15],[v,.15],[u,.68],t);tri(belt[j],shoulder[j],shoulder[i],[v,.15],[v,.68],[u,.68],t);
  tri(shoulder[i],shoulder[j],tip,[u,.68],[v,.68],[(u+v)*.5,1],Math.min(1,t*1.13));
 }
 const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geo.setAttribute('color',new THREE.Float32BufferAttribute(c,3));geo.computeVertexNormals();return geo;
}
// Weathered rock spire, not a recolored crystal: rings shift laterally and
// expand irregularly to create fractured supporting strata.
function abyssRockGeometry(){
 const p=[],uv=[],cols=[],indices=[],n=7,r=rng(717),heights=[0,.29,.64,.86],radii=[1,.84,.61,.38];
 for(let j=0;j<heights.length;j++)for(let i=0;i<n;i++){
  let a=i/n*TAU+j*.17,rad=radii[j]*(.81+.36*r()),y=heights[j]+(j?(.06*(r()-.5)):0);
  p.push(Math.cos(a)*rad+j*.038,y,Math.sin(a)*rad-j*.023);uv.push(i/n,y);const q=.60+.32*r();cols.push(q*.94,q,q*1.02);
 }
 const tip=n*heights.length;p.push(.17,1,-.08);uv.push(.52,1);cols.push(.82,.88,.96);
 for(let j=0;j<heights.length-1;j++)for(let i=0;i<n;i++){let a=j*n+i,b=j*n+(i+1)%n,c=a+n,d=b+n;indices.push(a,c,b,b,c,d)}
 for(let i=0;i<n;i++)indices.push((heights.length-1)*n+i,tip,(heights.length-1)*n+(i+1)%n);
 const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geo.setAttribute('color',new THREE.Float32BufferAttribute(cols,3));geo.setIndex(indices);geo.computeVertexNormals();return geo;
}
// Four materially and structurally different cave sections. These profiles
// are also used to embed roots, so nothing hangs as an unattached polygon.
function tunnels(g,mobile,groundY){
 const configs=[
  {id:'FAULT_GATE',a:.068,b:.286,w:32,h:33,pow:.70,seed:961,color:0x39475f,accent:0x667f96,emit:0x9baac7,ribs:[.112,.232,.273],sites:[.104,.133,.171,.229,.258]},
  {id:'PRISM_GALLERY',a:.516,b:.722,w:29,h:30,pow:.92,seed:962,color:0x3e4168,accent:0x77618d,emit:0xaca0df,ribs:[.552,.612,.683],sites:[.547,.582,.615,.649,.688]},
  {id:'STALACTITE_NAVE',a:.714,b:.866,w:44,h:46,pow:.58,seed:963,color:0x2c3e55,accent:0x526576,emit:0x8aa8bc,ribs:[.744,.797,.852],sites:[.742,.769,.795,.823,.847]},
  {id:'MICA_TERRACES',a:.858,b:.986,w:34,h:36,pow:.67,seed:964,color:0x414a68,accent:0x797794,emit:0xaeb4d6,ribs:[.887,.942,.971],sites:[.88,.914,.943,.968]}
 ];
 const rockMap=texture('rock'),mineralMap=mineralEmissionTexture('roof'),crystalMap=mineralEmissionTexture('crystal');
 const stoneMat=mat(0xffffff,.11,.87,{vertexColors:true,flatShading:true,map:rockMap,emissive:0x7f8fab,emissiveMap:mineralMap,emissiveIntensity:.96});
 const crystalMat=mat(0xffffff,.27,.30,{vertexColors:true,flatShading:true,emissive:0x62aee0,emissiveMap:crystalMap,emissiveIntensity:1.13});
 const roots=[],ledges=[],crystals=[],chips=[],wayBases=[],wayLights=[];
 const palettes=[0x69caff,0x5cf2e5,0xa18bff,0xc388ff,0x6ca4fd];
 for(const cfg of configs){
  const s0=cfg.a*LENGTH,s1=cfg.b*LENGTH,nSeg=Math.ceil((s1-s0)/(mobile?27:19)),nArc=mobile?14:20,r=rng(cfg.seed),base=C(cfg.color),accent=C(cfg.accent);
  // Distinct profiles: wide fractured entry, tight angular prism bend,
  // high jagged stalactite chamber and taller sloping mica terraces.
  function profile(s,angle){
   const t=clamp((s-s0)/(s1-s0),0,1),u=t*nSeg,v=angle/Math.PI*nArc,open=1+.22*(1-smooth(0,.13,t))+.18*smooth(.84,1,t);
   const ripple=2.7*Math.sin(u*.54+v*.81)+1.55*Math.sin(u*.23-v*1.47)+.95*Math.sin(u*1.3+v*1.9);
   const width=(cfg.w+4.1*Math.sin(t*10+cfg.seed*.01)+1.6*Math.sin(t*21))*open;
   const height=(cfg.h+4.4*Math.cos(t*9+cfg.seed*.02)+2.8*Math.sin(t*19))*open;
   const x=Math.cos(angle)*(width+ripple)+1.9*Math.sin(t*8),y=-8+Math.pow(Math.max(0,Math.sin(angle)),cfg.pow)*(height+8+ripple*.81);
   return {x,y};
  }
  function buildSurface(){
   const pos=[],col=[],uv=[],idx=[];
   for(let j=0;j<=nSeg;j++)for(let k=0;k<=nArc;k++){
    const t=j/nSeg,s=mix(s0,s1,t),angle=k/nArc*Math.PI,p=profile(s,angle),v=wp(s,p.x,p.y);
    pos.push(v.x,v.y,v.z);uv.push(t*3.6,k/nArc*1.7);
    const stratum=.48+.31*Math.sin(k*.56+j*.44+cfg.seed*.1)+.16*Math.sin(k*1.18-j*.28),c=base.clone().lerp(accent,stratum*.61).multiplyScalar(.78+.26*r());
    col.push(c.r,c.g,c.b);
   }
   for(let j=0;j<nSeg;j++)for(let k=0;k<nArc;k++){let p=j*(nArc+1)+k,q=p+1,t=p+nArc+1,u=t+1;idx.push(p,t,q,q,t,u)}
   const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));geo.setAttribute('color',new THREE.Float32BufferAttribute(col,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geo.setIndex(idx);geo.computeVertexNormals();
   return geo;
  }
  const vaultMat=mat(0xffffff,.07,.88,{map:rockMap,vertexColors:true,flatShading:true,side:THREE.DoubleSide,emissive:cfg.emit,emissiveMap:mineralMap,emissiveIntensity:1.06});
  place(g,'ABYSS_SECTOR_'+cfg.id+'_VAULT',buildSurface(),vaultMat,V());
  // Irregular longitudinal strata and isolated transverse fold geometry
  // are attached to the actual cave profile. They have real volumetric
  // silhouettes, not uniform luminous rings.
  const pp=[],cc=[],uu=[],ii=[];
  function addGrid(rows,cols,vertex){
   const start=pp.length/3;
   for(let j=0;j<rows;j++)for(let k=0;k<cols;k++){
    const a=vertex(j,k),p=a.p;pp.push(p.x,p.y,p.z);uu.push(a.u,a.v);cc.push(a.c.r,a.c.g,a.c.b);
   }
   for(let j=0;j<rows-1;j++)for(let k=0;k<cols-1;k++){const a=start+j*cols+k,b=a+1,c=a+cols,d=c+1;ii.push(a,c,b,b,c,d)}
  }
  const layers=cfg.id==='MICA_TERRACES'?3:cfg.id==='STALACTITE_NAVE'?1:2;
  for(const side of [-1,1])for(let layer=0;layer<layers;layer++){
   addGrid(nSeg+1,3,(j,k)=>{
    const t=j/nSeg,s=mix(s0,s1,t),delta=cfg.id==='MICA_TERRACES'?.17:.29,wave=cfg.id==='FAULT_GATE'?.10:cfg.id==='PRISM_GALLERY'?.075:.045;
    const arc0=.37+layer*delta+wave*Math.sin(t*15+layer*1.7),arc=side>0?arc0+(k-1)*.07:Math.PI-(arc0+(k-1)*.07),p=profile(s,arc),inset=(k===1?3.4+1.1*Math.sin(t*20+layer+cfg.seed*.01):-.55);
    const v=wp(s,p.x-side*inset,p.y-Math.sin(arc)*inset*.65);
    const c=accent.clone().lerp(base,.34+layer*.19).multiplyScalar(.76+.12*Math.sin(j*.73+layer));
    return {p:v,u:t*3.6,v:k*.31,c};
   });
  }
  for(const [n,f]of cfg.ribs.entries()){
   const width=cfg.id==='STALACTITE_NAVE'?7.2:5.2,depth=cfg.id==='PRISM_GALLERY'?4.8:5.3,steps=mobile?12:18;
   addGrid(4,steps+1,(j,k)=>{
    const arc=.11+(Math.PI-.22)*k/steps,s=LENGTH*f+(j-1.5)*width*.5+Math.sin(k*.91+n)*1.7,p=profile(s,arc),inset=(j===1||j===2)?depth*(.8+.2*Math.sin(k*.72+n)):-.65;
    const v=wp(s,p.x-Math.cos(arc)*inset,p.y-Math.sin(arc)*inset);
    return {p:v,u:k/steps*1.1,v:j/3,c:accent.clone().lerp(base,.58-.19*Math.sin(k*.47+n)).multiplyScalar(.83+.16*r())};
   });
  }
  const strata=new THREE.BufferGeometry();strata.setAttribute('position',new THREE.Float32BufferAttribute(pp,3));strata.setAttribute('color',new THREE.Float32BufferAttribute(cc,3));strata.setAttribute('uv',new THREE.Float32BufferAttribute(uu,2));strata.setIndex(ii);strata.computeVertexNormals();
  place(g,'ABYSS_SECTOR_'+cfg.id+'_FOLDED_STRATA',strata,vaultMat,V());

  for(const [j,f]of cfg.sites.entries()){
   const s=LENGTH*f,side=j%2===0?-1:1,l=side*(HALF_WIDTH+16.2+(j%3)*2.2),bp=wp(s,l,0),floor=groundY(bp.x,bp.z),deck=sample(s).y,rose=Math.max(9,deck-floor+3.2);
   let width=cfg.id==='FAULT_GATE'?6.9:5.5,stoneScale=cfg.id==='MICA_TERRACES'?1.05:.90;
   const q=qy(f*TAU).multiply(qz(-side*.08));
   ledges.push(rec(V(bp.x,floor-1.8,bp.z),V(width,rose*stoneScale,width*.82),q,cfg.accent));
   const yy=floor+rose*.66,w=cfg.id==='PRISM_GALLERY'?3.8:2.8,H=deck-yy+8.5+3*r();
   const palette=cfg.id==='PRISM_GALLERY'?[0xa18bff,0xc388ff]:cfg.id==='MICA_TERRACES'?[0x6ca4fd,0x5cf2e5]:[0x69caff,0x5cf2e5];
   crystals.push(rec(V(bp.x,yy,bp.z),V(w,H,w*.85),q.clone().multiply(qz(-side*.12)),palette[j%2]));
   // A small family member growing along the same parent shelf.
   chips.push(rec(V(bp.x-side*1.8,yy-1.5,bp.z+3.2),V(w*.56,H*.55,w*.53),q.clone().multiply(qz(side*.16)),palette[(j+1)%2]));
   // Stable ceiling-root placement. The broad rock emerges directly from
   // the profile and may carry one narrower luminous mineral termination.
   const arc=side>0?1.00:Math.PI-1.00,pr=profile(s+5.2,arc),rootP=wp(s+5.2,pr.x+side*1.3,pr.y+3.1),rq=frame(s+5.2).q.multiply(qz(Math.PI+side*.10));
   const tall=cfg.id==='STALACTITE_NAVE'?22:cfg.id==='MICA_TERRACES'?14:11,rootW=cfg.id==='STALACTITE_NAVE'?6.7:4.6;
   roots.push(rec(rootP,V(rootW,tall+3*r(),rootW*.80),rq,cfg.accent));
   if(j%2===0){const cr=profile(s+9,arc+side*.08),cq=frame(s+9).q.multiply(qz(Math.PI+side*.13));chips.push(rec(wp(s+9,cr.x+side*.3,cr.y+2.4),V(2.4,tall*.65,2.1),cq,palette[(j+1)%2]));}
  }
  // Hand-positioned sector-specific hero minerals ahead of the audit
  // camera, distinguishable by physical silhouette and clustered growth.
  const hero=cfg.id==='FAULT_GATE'?[[.113,-1],[.119,1]]:
    cfg.id==='PRISM_GALLERY'?[[.617,1],[.631,-1],[.66,1]]:
    cfg.id==='MICA_TERRACES'?[[.935,-1],[.95,1]]:[];
  for(const [f,side]of hero){
   const ss=LENGTH*f,l=side*(HALF_WIDTH+13.8),bp=wp(ss,l,0),floor=groundY(bp.x,bp.z),deck=sample(ss).y,q=qy(f*TAU).multiply(qz(-side*.10)),baseH=Math.max(11,deck-floor+2);
   if(cfg.id==='FAULT_GATE'){
    // Broken basalt gateposts: massive fractured shafts with a smaller
    // mineral seam embedded in their exposed approach-facing surface.
    ledges.push(rec(V(bp.x,floor-1.8,bp.z),V(7.9,baseH+13,6.7),q,0x74849a));
    chips.push(rec(V(bp.x-side*2.2,floor+baseH*.73,bp.z+1.5),V(2.1,deck-floor-baseH*.73+10,2.6),q,0x5cf2e5));
   }else if(cfg.id==='PRISM_GALLERY'){
    ledges.push(rec(V(bp.x,floor-1.6,bp.z),V(6.8,baseH*.92,6.1),q,0x655778));
    const yy=floor+baseH*.63,H=deck-yy+18;
    crystals.push(rec(V(bp.x,yy,bp.z),V(4.7,H,4.3),q.clone().multiply(qz(-side*.11)),0xa18bff));
    for(let k=0;k<3;k++){let offs=V(side*(.9+k*1.25),-1.2,(k-1)*3.4).applyQuaternion(frame(ss).q);chips.push(rec(V(bp.x,yy,bp.z).add(offs),V(2.4,H*(.45+.13*k),2.3),qy(f*TAU+k).multiply(qz(side*.17)),palettes[(k+2)%palettes.length]));}
   }else{
    ledges.push(rec(V(bp.x,floor-1.9,bp.z),V(7.7,baseH*.86,6.3),q,0x788097));
    const yy=floor+baseH*.57,H=deck-yy+13;
    // Broad flatter mica blades catch the light as layered mineral faces
    // instead of repeating the gallery's pointed purple spires.
    for(let k=0;k<3;k++)crystals.push(rec(V(bp.x+side*k*1.8,yy,bp.z+(k-1)*2.8),V(3.2,H*(.76+.09*k),1.5),qy(f*TAU+k*.36).multiply(qz(-side*.14)),k%2?0x5cf2e5:0x6ca4fd));
   }
  }
  // A high nave deserves central hanging mineral teeth. Every one begins
  // at the actual roof and terminates well above the 12m clearance tube.
  if(cfg.id==='STALACTITE_NAVE')for(const [j,f]of [.756,.778,.806,.837].entries()){
   const s=LENGTH*f,arc=Math.PI/2+(.14*(j%2?1:-1)),pr=profile(s,arc),height=Math.min(30,pr.y-17),p=wp(s,pr.x,pr.y+2.6),q=frame(s).q.multiply(qz(Math.PI+(j%2?.10:-.08)));
   roots.push(rec(p,V(5.7,height+2.7,4.7),q,0x607487));
   if(j%2===0){const arc2=arc+.18,rr=profile(s+4,arc2);crystals.push(rec(wp(s+4,rr.x,rr.y+1.9),V(3.0,Math.min(16,rr.y-19),2.5),frame(s+4).q.multiply(qz(Math.PI+.10)),0x69caff));}
  }
  // Restrained wayfinding at the structural transitions: physically fixed
  // marker housings outside the race ribbon, never ceiling neon patterns.
  for(const f of [cfg.a+.013,(cfg.a+cfg.b)*.5,cfg.b-.015])for(const side of [-1,1]){
   const s=LENGTH*f,x=side*(HALF_WIDTH+6.9);wayBases.push(local(s,x,1.12,0,.9,1.7,1.65));
   wayLights.push(local(s,x-side*.51,1.35,0,.16,.42,1.12));
  }
 }
 batch(g,'ABYSS_SECTOR_STALACTITE_STONE_ROOTS',abyssRockGeometry(),stoneMat,roots);
 batch(g,'ABYSS_SECTOR_BANK_ROCK_SHELVES',abyssRockGeometry(),stoneMat.clone(),ledges);
 coloredMineralBatches(g,'ABYSS_SECTOR_MINERAL_FAMILIES',crystals,crystalMat);
 batch(g,'ABYSS_SECTOR_SECONDARY_MINERAL_GROWTH',crystalGeometry(),crystalMat.clone(),chips);
 boxes(g,'ABYSS_SECTOR_WAYFINDING_HOUSINGS',mat(0x304657,.52,.45),wayBases);
 boxes(g,'ABYSS_SECTOR_WAYFINDING_LAMPS',glow(0x6be1df,1.12),wayLights);
}
function radialGlow(){let n=64,d=new Uint8Array(n*n*4);for(let y=0;y<n;y++)for(let x=0;x<n;x++){let k=(y*n+x)*4,r=Math.max(0,1-Math.hypot((x+.5-n/2)/(n/2),(y+.5-n/2)/(n/2)));d[k]=d[k+1]=d[k+2]=255;d[k+3]=Math.round(255*r*r*r)}let t=new THREE.DataTexture(d,n,n,THREE.RGBAFormat);t.colorSpace=THREE.SRGBColorSpace;t.minFilter=t.magFilter=THREE.LinearFilter;t.needsUpdate=true;return t}
function crystals(g,mobile,h){let r=rng(1883),large=[],small=[],base=[],hanging=[],halo=[],palette=[0x5ce9fa,0xa592ff,0x43d7c9,0x6fb0ff,0xd299ff],n=mobile?64:88;for(let j=0;j<n;j++){let s=LENGTH*(j+.65)/n,side=j%2===0?-1:1,f=s/LENGTH,inTunnel=(f>.068&&f<.286)||(f>.516&&f<.986),kN=inTunnel?(mobile?2:3):(mobile?3:5);for(let k=0;k<kN;k++){let ds=s+(r()-.5)*20,l=side*(HALF_WIDTH+15+r()*(inTunnel?12:50)),p=offsetAt(ds,l,0,{}),y=h(p.x,p.z),height=(inTunnel?8:12)+r()*(inTunnel?12:35),w=1.5+r()*4.6,q=qy(r()*TAU).multiply(qz(side*(r()-.18)*.38)).multiply(qx((r()-.5)*.24)),color=palette[Math.floor(r()*palette.length)];large.push(rec(V(p.x,y-.4,p.z),V(w,height,w*(.62+r()*.36)),q,color));if(!inTunnel&&k===0){let tip=V(p.x,y+height*.64,p.z),sc=V(w*4.4,height*.95,1);halo.push(rec(tip,sc,qy(j*.53),color));halo.push(rec(tip.clone(),sc.clone(),qy(j*.53+Math.PI*.5),color))}if(!inTunnel||k%2===0)small.push(rec(V(p.x+w*.75,y-.25,p.z-w*.72),V(w*.45,height*.57,w*.38),qy(r()*TAU).multiply(qz(-side*.25)),color));if(k===0)base.push(rec(V(p.x,y+1,p.z),V(w*1.6,3.5,w*1.45),qy(r()*TAU),0x424960))}if(inTunnel&&j%2===0){r();r();r();r();r();r();}}let crystalMat=mat(0xffffff,.32,.30,{vertexColors:true,flatShading:true,emissive:0x19344e,emissiveIntensity:.92}),brightMat=mat(0xffffff,.17,.25,{vertexColors:true,flatShading:true,emissive:0x2e6c83,emissiveIntensity:1.8});batch(g,'ABYSS_GIANT_CRYSTAL_CLUSTERS',crystalGeometry(),crystalMat,large);batch(g,'ABYSS_LUMEN_SHARDS',crystalGeometry(),brightMat,small);batch(g,'ABYSS_VAULT_ICICLES',crystalGeometry(),crystalMat.clone(),hanging);batch(g,'ABYSS_OBSIDIAN_CRYSTAL_BASES',new THREE.DodecahedronGeometry(1,0),mat(0xffffff,.07,.88,{flatShading:true}),base);let haloMat=new THREE.MeshBasicMaterial({color:0xffffff,map:radialGlow(),transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,opacity:.25,side:THREE.DoubleSide,toneMapped:false});let mesh=batch(g,'ABYSS_SOFT_CRYSTAL_AURA',new THREE.PlaneGeometry(1,1),haloMat,halo);if(mesh)mesh.renderOrder=5}
function lake(g){let uniforms={time:{value:0}},material=new THREE.ShaderMaterial({uniforms,side:THREE.DoubleSide,depthWrite:true,vertexShader:'varying vec3 vW;varying vec2 vUV;void main(){vUV=uv;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',fragmentShader:`uniform float time;varying vec3 vW;varying vec2 vUV;void main(){vec2 p=vUV*2.-1.;if(length(p)>1.)discard;vec3 eye=normalize(cameraPosition-vW);float r1=sin(vW.x*.13+vW.z*.19+time*.55);float r2=cos(vW.x*.071-vW.z*.087-time*.43);float ripple=sin(r1*2.0+r2*2.2+vW.z*.48)*.5+.5;float fres=pow(1.-max(eye.y,0.),3.);vec3 base=mix(vec3(.008,.018,.055),vec3(.025,.17,.21),ripple*.38+fres*.52);float vein=pow(.5+.5*sin(vW.x*.028+vW.z*.037+r1*.6),12.);base+=vec3(.016,.06,.10)*vein*(.30+fres*.65);gl_FragColor=vec4(base,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`});place(g,'ABYSS_LUMEN_LAKE',new THREE.PlaneGeometry(740,780,1,1),material,V(84,-7,93),qx(-Math.PI/2));return uniforms}
// Mineral luminescence maps are small, repeatable baked gradients, not a bloom pass.
function mineralEmissionTexture(kind){
 const w=kind==='roof'?256:128,h=128,d=new Uint8Array(w*h*4),r=rng(kind==='roof'?9011:2259);
 function hash(x,y){let n=(Math.imul(x+3991,374761393)+Math.imul(y+811,668265263))|0;n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967295}
 function value(u,v,scale,seed){let x=u*scale,y=v*scale,i=Math.floor(x),j=Math.floor(y),a=x-i,b=y-j;a=a*a*(3-2*a);b=b*b*(3-2*b);const wrap=q=>((q%scale)+scale)%scale;return mix(mix(hash(wrap(i)+seed,wrap(j)),hash(wrap(i+1)+seed,wrap(j)),a),mix(hash(wrap(i)+seed,wrap(j+1)),hash(wrap(i+1)+seed,wrap(j+1)),a),b)}
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const u=x/w,v=y/h,k=(y*w+x)*4;
  if(kind==='roof'){
   // Irregular mineral fracture networks and mottled stone deposits. Low-key
   // and non-periodic-looking rather than repeating luminous zigzag bands.
   const broad=value(u,v,4,41),middle=value(u,v,11,177),detail=value(u,v,29,281),grain=value(u,v,59,97);
   const distort=broad*.56+middle*.29+detail*.15;
   const vein=Math.pow(Math.max(0,1-Math.abs(distort-.53)*12),4)*smooth(.30,.68,value(u,v,7,66));
   const amount=30+25*broad+21*middle+74*vein+6*grain;
   d[k]=amount*(.77+.28*broad);d[k+1]=amount*(.84+.19*middle);d[k+2]=Math.min(255,amount*1.36);
  }else{
   const angle=u*TAU,facet=.67+.33*(.5+.5*Math.cos(angle*3));
   const tip=clamp(v,0,1),grain=.94+.06*value(u,v,13,87);
   let amount=(48+159*Math.pow(tip,.76))*facet*grain;
   d[k]=d[k+1]=d[k+2]=amount;
  }
  d[k+3]=255;
 }
 let t=new THREE.DataTexture(d,w,h,THREE.RGBAFormat);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.minFilter=THREE.LinearMipmapLinearFilter;t.magFilter=THREE.LinearFilter;t.generateMipmaps=true;t.needsUpdate=true;return t;
}
function coloredMineralBatches(g,name,records,base){
 const groups=[[],[],[]],colors=[0x4a9bfa,0x49e4d6,0x9a72fa];
 for(const a of records){let id=[0xa18bff,0xc388ff].includes(a.color)?2:a.color===0x5cf2e5?1:0;groups[id].push(a)}
 for(let i=0;i<3;i++)if(groups[i].length){let m=base.clone();m.emissive.setHex(colors[i]);m.emissiveIntensity=1.42;batch(g,name+'_'+i,crystalGeometry(),m,groups[i])}
}
// LUMEN CATHEDRAL: a wide lake cavern with layered rock vaults. All visual
// roots attach to the authored surface or lake bed; huge overhangs frame the
// roadway without occupying its navigable envelope.
function lumenCathedral(g,mobile,groundY){
 const a=.292*LENGTH,b=.522*LENGTH,nS=Math.ceil((b-a)/(mobile?18:12)),nA=mobile?20:28,r=rng(1772);
 const positions=[],colors=[],uv=[],indices=[],rockA=C(0x39445f),rockB=C(0x594667),rockC=C(0x304757);
 function surface(s,arc){
  const t=clamp((s-a)/(b-a),0,1),j=t*nS,i=arc/Math.PI*nA,end=1+.18*(1-smooth(0,.1,t))+.16*smooth(.9,1,t);
  const width=(49+7*Math.sin(t*Math.PI*3)+4*Math.sin(t*13))*end,height=(49+6*Math.cos(t*15)+4*Math.sin(t*28))*end;
  const ss=Math.sin(arc),lx=Math.cos(arc),bulge=2.7*Math.sin(j*.66+i*1.34)+3.5*Math.sin(j*.29+i*.39)+1.5*Math.sin(j*1.5+i*.9);
  const x=lx*(width+bulge),y=-14+Math.pow(ss,.72)*(height+19+bulge*.9);
  return {x,y};
 }
 for(let j=0;j<=nS;j++){
  const t=j/nS,s=mix(a,b,t);
  for(let i=0;i<=nA;i++){
   const p=surface(s,i/nA*Math.PI),v=wp(s,p.x,p.y);positions.push(v.x,v.y,v.z);uv.push(t*4,i/nA*1.8);
   let c=rockA.clone().lerp(rockB,.22+.23*Math.sin(j*.37+i*.42)).lerp(rockC,.20+.23*Math.sin(j*.74-i*.7)).multiplyScalar(.78+.35*r());
   colors.push(c.r,c.g,c.b);
  }
 }
 for(let j=0;j<nS;j++)for(let i=0;i<nA;i++){let p=j*(nA+1)+i,q=p+1,t=p+nA+1,u=t+1;indices.push(p,t,q,q,t,u)}
 const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geometry.setIndex(indices);geometry.computeVertexNormals();
 let wallTex=texture('rock');wallTex.repeat.set(1,1);const roofEmission=mineralEmissionTexture('roof');
 const roofMat=mat(0xffffff,.08,.83,{map:wallTex,vertexColors:true,side:THREE.DoubleSide,flatShading:true,emissive:0x9ba6cc,emissiveMap:roofEmission,emissiveIntensity:.98});
 place(g,'ABYSS_LUMEN_CATHEDRAL_ROOF',geometry,roofMat,V());

 // Two natural folded calcite buttresses trace the actual vaulted geologic
 // section. Low-detail stepped cross-sections give readable spatial depth.
 function foldedRidge(fraction,seed){
  const rn=rng(seed),s=LENGTH*fraction,segments=mobile?16:22,pos=[],col=[],uv=[],idx=[],zOffsets=[-6,-2.8,2.5,5.8],inset=[-.6,4.8,5.4,-.6];
  for(let j=0;j<4;j++)for(let i=0;i<=segments;i++){
   const arc=(.14+.86*i/segments)*Math.PI-.07*Math.PI,at=s+zOffsets[j]+(Math.sin(i*.86)*1.7),v=surface(at,arc),d=inset[j]*(.80+.35*Math.sin(i*1.2+seed));
   const p=wp(at,v.x-Math.cos(arc)*d,v.y-Math.sin(arc)*d);
   pos.push(p.x,p.y,p.z);uv.push(i/segments*1.1,j/3*.85);
   const shade=.69+.14*rn()+.13*Math.sin(i*.57+j*1.4),c=rockB.clone().lerp(rockC,.35+.25*Math.sin(i*.73)).multiplyScalar(shade);
   col.push(c.r,c.g,c.b);
  }
  for(let j=0;j<3;j++)for(let i=0;i<segments;i++){let p=j*(segments+1)+i,q=p+1,t=p+segments+1,u=t+1;idx.push(p,t,q,q,t,u)}
  const gg=new THREE.BufferGeometry();gg.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));gg.setAttribute('color',new THREE.Float32BufferAttribute(col,3));gg.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));gg.setIndex(idx);gg.computeVertexNormals();place(g,'ABYSS_FOLDED_CALCITE_BUTTRESS_'+seed,gg,roofMat,V());
 }
 foldedRidge(.402,221);foldedRidge(.467,347);

 const hanging=[],roofRoots=[],shards=[],banks=[],satellites=[],rockBanks=[],colCrystals=[],plates=[],columns=[];
 const stoneMat=mat(0xffffff,.08,.91,{vertexColors:true,map:wallTex,flatShading:true,emissive:0x657697,emissiveMap:roofEmission,emissiveIntensity:.83});
 const crystalMat=mat(0xffffff,.26,.31,{vertexColors:true,flatShading:true,emissive:0x559ad2,emissiveMap:mineralEmissionTexture('crystal'),emissiveIntensity:1.12});
 const palettes=[0x69caff,0x5cf2e5,0xa18bff,0xc388ff,0x6ca4fd],n=mobile?26:42;
 for(let i=0;i<n;i++){
  const s=LENGTH*mix(.307,.507,(i+.5)/n),side=i%2?1:-1;
  // Stalactite roots are embedded directly into the roof's generated profile.
  let arc=.78+r()*.34;if(side<0)arc=Math.PI-arc;
  let roof=surface(s,arc),q=frame(s).q.multiply(qz(Math.PI+side*(.05+.12*r())));
  let p=wp(s,roof.x+side*.8,roof.y+2.7),height=8+r()*8,width=2.1+r()*3.8;
  hanging.push(rec(p,V(width,height,width*.82),q,palettes[i%palettes.length]));
  const outerArc=side>0?arc-.19:arc+.19,root=surface(s+2.4,outerArc);
  roofRoots.push(rec(wp(s+2.4,root.x+side*1.8,root.y+4.1),V(5+r()*4,10+r()*8,5+r()*4),frame(s+2.4).q.multiply(qz(Math.PI+side*.10)),0x53647b));
  if(i%2===0){const adjacent=surface(s+3.9,arc+.045*side),qq=frame(s+3.9).q.multiply(qz(Math.PI+side*.12));shards.push(rec(wp(s+3.9,adjacent.x,adjacent.y+2),V(width*.45,height*.57,width*.54),qq,palettes[(i+3)%palettes.length]));}
  // Bank formations grow as families from the same basalt shelf, rather
  // than isolated needles scattered evenly in space.
  const l=side*(HALF_WIDTH+15+r()*12),bp=wp(s,l,0),floor=groundY(bp.x,bp.z),deck=sample(s).y,H0=Math.max(8,deck-floor-1),w=4.8+r()*3.7;
  const spin=qy(r()*TAU);rockBanks.push(rec(V(bp.x,floor-1.6,bp.z),V(w,H0*1.02,w*.87),spin,0x4b566d));
  const yy=floor+H0*.66,pal=palettes[(i+1)%palettes.length],H=deck-yy+9+r()*14,cr=2.4+r()*3.4;
  banks.push(rec(V(bp.x,yy,bp.z),V(cr,H,cr*.79),spin.clone().multiply(qz(-side*.07)),pal));
  for(let k=0;k<2;k++){
   const off=V(side*(1.8+k*1.6),-1.2,(k?1:-1)*(2.4+r()*1.5)).applyQuaternion(frame(s).q);
   const b2=V(bp.x,yy,bp.z).add(off),q2=qy(r()*TAU).multiply(qz((k?1:-1)*(.13+r()*.13)));
   satellites.push(rec(b2,V(cr*(.43+.08*k),H*(.44+.15*r()),cr*.43),q2,palettes[(i+k+2)%palettes.length]));
  }
 }
 // Selected broad hanging crystal families are scaled to read clearly
 // above the bend while still attaching to the roof, not floating in air.
 for(const [f,side] of [[.386,1],[.403,-1],[.445,1],[.477,-1]]){
  const s=f*LENGTH,arc=side>0?1.02:Math.PI-1.02,roof=surface(s,arc);
  const p=wp(s,roof.x+side*1.2,roof.y+3.1),q=frame(s).q.multiply(qz(Math.PI+side*.08));
  const height=18+3*r(),pal=side>0?0x69caff:0xa18bff;
  hanging.push(rec(p,V(5.8,height,5.0),q,pal));
  roofRoots.push(rec(wp(s,roof.x+side*4.8,roof.y+4.3),V(8.1,10.4,7.2),q,0x4e607a));
  for(let k=0;k<2;k++){const sa=s+(k?4.8:-3.8),angle=arc+side*(k?-.075:.05),rr=surface(sa,angle),qq=frame(sa).q.multiply(qz(Math.PI+side*.15));
   shards.push(rec(wp(sa,rr.x+side*.8,rr.y+2.4),V(2.9,height*(.56+k*.12),3.1),qq,palettes[(k+2)%palettes.length]));
  }
 }
 // The Lumen Heart: recognisable near-track geode towers, comprising a
 // weathered parent ledge and several mineral eruptions of varying heights.
 // The main pair sits beyond the preview bend, not over the racing line.
 for(const [f,side,size] of [[.398,1,1.15],[.407,-1,1.03],[.459,1,.9],[.744,-1,.86],[.04,1,.74]]){
  const s=LENGTH*f,l=side*(HALF_WIDTH+23),bp=wp(s,l,0),floor=groundY(bp.x,bp.z),deck=sample(s).y,H0=Math.max(11,deck-floor+2.6),rootWidth=8.9*size;
  const baseQ=qy(f*TAU),y=floor+H0*.68;
  rockBanks.push(rec(V(bp.x,floor-1.9,bp.z),V(rootWidth,H0*1.04,rootWidth*.82),baseQ,0x4b556f));
  const q0=baseQ.clone().multiply(qz(-side*.11));banks.push(rec(V(bp.x,y,bp.z),V(7.0*size,21*size+deck-y,6.2*size),q0,side>0?0xa18bff:0x5cf2e5));
  for(let k=0;k<5;k++){
   const theta=(k*.79+f)*TAU,x=Math.cos(theta)*4.2*size,z=Math.sin(theta)*4.1*size,yy=y-2-r()*3;
   const qq=qy(theta).multiply(qz(.17+.13*r()));satellites.push(rec(V(bp.x+x,yy,bp.z+z),V((2.0+r()*1.8)*size,(11+r()*8)*size+Math.max(0,deck-y),2.4*size),qq,palettes[(k+(side>0?2:0))%palettes.length]));
  }
 }
 for(let i=0;i<(mobile?12:20);i++){
  const s=LENGTH*mix(.315,.5,(i+.35)/(mobile?12:20)),side=i%2?1:-1,l=side*(HALF_WIDTH+28+r()*8),p=wp(s,l,0),base=groundY(p.x,p.z),height=sample(s).y-base+17+r()*12,w=5.8+r()*4.6,q=qy(r()*TAU).multiply(qz(-side*.09));
  columns.push(rec(V(p.x,base-1.2,p.z),V(w,height,w*.78),q,0x4f6075));
  colCrystals.push(rec(V(p.x-side*2.1,base+height*.38,p.z),V(w*.26,height*.54,w*.27),q,palettes[(i+2)%palettes.length]));
  plates.push(rec(V(p.x+side*1.2,base+height*.65,p.z+1),V(w*.24,height*.23,w*.26),q,palettes[(i+1)%palettes.length]));
 }
 coloredMineralBatches(g,'ABYSS_CATHEDRAL_HANGING_ARCH_CRYSTALS',hanging,crystalMat);
 batch(g,'ABYSS_CATHEDRAL_OBSIDIAN_HANGING_ROCK',abyssRockGeometry(),stoneMat,roofRoots);
 coloredMineralBatches(g,'ABYSS_CATHEDRAL_EDGE_CROWN',banks,crystalMat);
 coloredMineralBatches(g,'ABYSS_CATHEDRAL_EDGE_SATELLITE',satellites,crystalMat);
 batch(g,'ABYSS_CATHEDRAL_MINERAL_TEETH',crystalGeometry(),crystalMat.clone(),shards);
 batch(g,'ABYSS_CATHEDRAL_GEODE_PARENT_ROCK',abyssRockGeometry(),stoneMat.clone(),rockBanks);
 batch(g,'ABYSS_CATHEDRAL_BASALT_COLUMNADE',abyssRockGeometry(),stoneMat.clone(),columns);
 batch(g,'ABYSS_CATHEDRAL_CRYSTAL_INLAY',crystalGeometry(),crystalMat.clone(),colCrystals);
 batch(g,'ABYSS_CATHEDRAL_CRYSTAL_DEPOSITS',crystalGeometry(),crystalMat.clone(),plates);
}
function abyss(g,mobile){let near=nearestTrack(6),b=bounds(220);function h(x,z){let n=near(x,z),d=n.d,dist=Math.hypot((x-84)/340,(z-93)/365),v=noise(x,z),base=mix(-24+v*3,12+v*18,smooth(.72,1.22,dist)),wall=smooth(HALF_WIDTH+17,HALF_WIDTH+98,d)*(11+14*Math.max(0,v)),bare=base+wall;return mix(Math.min(bare,n.p.y-17),bare,smooth(HALF_WIDTH+4,HALF_WIDTH+51,d))}const a=C(0x252f49),b2=C(0x4c567d),v=C(0x53466c);terrain(g,'ABYSS_OBSIDIAN_TERRAIN',mobile,h,(x,z,y,r)=>a.clone().lerp(b2,smooth(-12,40,y)*.6).lerp(v,(.5+.5*Math.sin(x*.019-z*.011))*.22).multiplyScalar(.85+.20*r+.12*noise(x,z)),b,90,64,texture('rock'));const l=lake(g);tunnels(g,mobile,h);crystals(g,mobile,h);lumenCathedral(g,mobile,h);const w=wind(g,'ABYSS_LUMINOUS_AIR',mobile,{color:0x8df4ed,amount:70,length:.8,speed:1.1,vertical:.13,seed:72});const lumenLight=new THREE.PointLight(0xa8ddff,620,86,2);lumenLight.name='ABYSS_CAMERA_MINERAL_BOUNCE';g.add(lumenLight);return {groundY:h,update(camera,dt){l.time.value+=Number.isFinite(dt)?dt:0;w(camera,dt);lumenLight.position.copy(camera.position);lumenLight.position.y+=12;}}}
function orbitalPlanet(g,mobile){const shader=new THREE.ShaderMaterial({vertexShader:'varying vec3 vN;varying vec3 vP;void main(){vN=normalize(normalMatrix*normal);vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`varying vec3 vN;varying vec3 vP;void main(){vec3 n=normalize(vP);float f=sin(n.y*23.+sin(n.x*12.+n.z*7.)*2.),f2=sin(n.x*43.+n.z*31.+sin(n.y*41.));float land=smoothstep(.19,.6,f*.63+f2*.17);vec3 base=mix(vec3(.09,.095,.21),vec3(.27,.21,.32),land);float haze=pow(abs(sin(n.y*14.+n.z*3.)),7.);base=mix(base,vec3(.42,.37,.52),haze*.27);float shade=.27+.73*max(dot(normalize(vN),normalize(vec3(-.52,.62,.59))),0.);float fres=pow(1.-max(vN.z,0.),3.);gl_FragColor=vec4(base*shade+vec3(.12,.12,.28)*fres,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`});let center=V(-140,-800,510),radius=540,p=place(g,'ORBITAL_ALIEN_WORLD',new THREE.SphereGeometry(radius,mobile?32:48,mobile?20:32),shader,center.clone());let atmosphere=place(g,'ORBITAL_PLANET_ATMOSPHERE',new THREE.SphereGeometry(radius*1.018,mobile?32:48,mobile?20:32),new THREE.ShaderMaterial({transparent:true,side:THREE.BackSide,depthWrite:false,blending:THREE.AdditiveBlending,vertexShader:'varying vec3 n;void main(){n=normalize(normalMatrix*normal);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec3 n;void main(){float f=pow(1.-abs(normalize(n).z),3.);gl_FragColor=vec4(.25,.35,.86,f*.32);}'}),center.clone());return p}
function hub(g,mobile,boxBatch,cylBatch,solarMap){let hub=new THREE.Group();hub.name='ORBITAL_ROTATING_STATION';hub.position.set(-96,-60,30);g.add(hub);let metal=mat(0xb5c9db,.67,.35),dark=mat(0x283a50,.55,.54),rim=glow(0x64d2ff,1.55),amber=glow(0xffa361,1.25);place(hub,'ORBITAL_HUB_SPINDLE',new THREE.CylinderGeometry(33,45,190,mobile?12:24,1),dark,V(0,0,0));place(hub,'ORBITAL_HUB_TOWER',new THREE.CylinderGeometry(17,29,80,12,1),metal,V(0,110,0));place(hub,'ORBITAL_HUB_CROWN',new THREE.CylinderGeometry(7,17,31,12),metal,V(0,157,0));let deck=[],windows=[],beams=[],sails=[],lights=[],n=mobile?32:48;for(const [radius,y]of [[150,-18],[185,45]]){place(hub,'ORBITAL_RING_DECK',new THREE.TorusGeometry(radius,8,8,mobile?52:88),metal,V(0,y,0),qx(Math.PI/2));place(hub,'ORBITAL_RING_LIGHT_BAND',new THREE.TorusGeometry(radius+8.5,.85,4,mobile?48:72),rim,V(0,y+.5,0),qx(Math.PI/2));for(let i=0;i<n;i++){let a=i/n*TAU,x=Math.cos(a)*radius,z=Math.sin(a)*radius,q=qy(Math.PI/2-a);deck.push(rec(V(x,y+8,z),V(19,8,9),q));windows.push(rec(V(x+Math.cos(a)*8,y+8,z+Math.sin(a)*8),V(10,2,1),q));if(i%4===0){let x2=Math.cos(a)*radius*.48,z2=Math.sin(a)*radius*.48;beams.push(rec(V(x2,y-3,z2),V(radius*.9,4,5),qy(-a)));sails.push(rec(V(Math.cos(a)*(radius+14),y-2,Math.sin(a)*(radius+14)),V(19,2,31),q));lights.push(rec(V(x,y+16,z),V(2,5,2),q))}}}boxBatch(hub,'ORBITAL_STATION_MODULES',dark,deck);boxBatch(hub,'ORBITAL_WINDOWS',rim,windows);boxBatch(hub,'ORBITAL_RADIAL_BEAMS',metal,beams);boxBatch(hub,'ORBITAL_SOLAR_WINGS',mat(0x839bd8,.55,.42,{map:solarMap}),sails);boxBatch(hub,'ORBITAL_MARKERS',amber,lights);return hub}
// Beam endpoints follow the bank and tangent, so girders are connected in
// actual three-dimensional space rather than floating tangent approximations.
function orbitalBeam(a,b,w,d=w){
 const delta=b.clone().sub(a),length=delta.length(),q=new THREE.Quaternion().setFromUnitVectors(V(0,1,0),delta.normalize());
 return rec(a.clone().lerp(b,.5),V(w,length+.12,d),q);
}
// Static, identical-material box families are compacted into two or three spatial
// clusters. The split follows real geometry, not arbitrary draw-count
// shortcuts: widely separated orbital yards should never share one huge
// sphere just because their materials happen to match.
function orbitalClusterBoxes(g,name,material,records,boxBatch,count=2){
 if(records.length<4){boxBatch(g,name,material,records);return}
 let first=records[0].pos,a=first,b=first,dist=-1;
 for(const r of records){const d=r.pos.distanceToSquared(first);if(d>dist){dist=d;a=r.pos}}
 dist=-1;for(const r of records){const d=r.pos.distanceToSquared(a);if(d>dist){dist=d;b=r.pos}}
 const centers=[a,b];
 while(centers.length<count){let candidate=first,dmax=-1;for(const r of records){let d=Math.min(...centers.map(c=>r.pos.distanceToSquared(c)));if(d>dmax){dmax=d;candidate=r.pos}}centers.push(candidate)}
 const parts=centers.map(()=>[]);for(const r of records){let k=0,min=Infinity;for(let i=0;i<centers.length;i++){const d=r.pos.distanceToSquared(centers[i]);if(d<=min){min=d;k=i}}parts[k].push(r)}
 for(let k=0;k<parts.length;k++)if(parts[k].length)boxBatch(g,name+'_'+k,material,parts[k]);
}
function orbitalTransit(g,mobile,boxBatch,cylBatch){
 const metal=mat(0xb1c8d6,.72,.32),dark=mat(0x304258,.48,.49),rim=glow(0x73dff5,1.5),orange=glow(0xff8458,1.55);
 const mount=[],lights=[],sectors=[],ringGeo=new THREE.TorusGeometry(22,1.5,7,mobile?36:56),inlayGeo=new THREE.TorusGeometry(22,.32,4,mobile?32:48);
 for(const f of [.137,.312,.651,.875]){
  const s=LENGTH*f,q=frame(s).q;
  place(g,'ORBITAL_TRANSIT_RING_'+f,ringGeo,metal,wp(s,0,0),q);place(g,'ORBITAL_TRANSIT_RING_INLAY_'+f,inlayGeo,rim,wp(s,0,.2,.95),q);
  for(let i=0;i<12;i++){
   const a=i/12*TAU,x=Math.cos(a)*22,y=Math.sin(a)*22;
   sectors.push(local(s,x,y,0,3,3,1.25,qz(a)));lights.push(local(s,x,y,1.15,2.1,.50,.24,qz(a)));
   if(i%3===0)mount.push(local(s,Math.cos(a)*23.7,Math.sin(a)*23.7,0,3.8,2.3,4.6,qz(a)));
  }
 }
 boxBatch(g,'ORBITAL_TRANSIT_SEGMENT_LIGHTS',orange,lights);
 // Segmented, triangulated Warren bridge around the suspended roadway.
 // Upper and lower chords, alternating diagonal webs, vertical members
 // and transverse beams make the underpass structure legible in the sky.
 const upper=[],lower=[],web=[],cross=[],nodes=[],marker=[],n=mobile?102:148;
 for(let i=0;i<n;i++){
  const a=LENGTH*i/n,b=LENGTH*(i+1)/n,l=HALF_WIDTH+1.6;
  for(const side of [-1,1]){
   const x=l*side,A=wp(a,x,-2.8),B=wp(b,x,-2.8),C=wp(a,x,-9.0),D=wp(b,x,-9.0);
   upper.push(orbitalBeam(A,B,1.08,1.35));lower.push(orbitalBeam(C,D,.95,1.22));
   web.push(orbitalBeam(i%2?A:C,i%2?D:B,.97,.90));
   if(i%2===0)web.push(orbitalBeam(A,C,.84,.90));
   if(i%4===0){nodes.push(local(a,x,-8.95,0,2.2,1.8,2.55));marker.push(local(a,x+side*.9,-8.65,0,.22,.55,1.2));}
  }
  cross.push(orbitalBeam(wp(a,-l,-9),wp(a,l,-9),1.25,1.45));
  if(i%3===0)cross.push(orbitalBeam(wp(a,-l,-8.9),wp(b,l,-8.9),.62,.58));
 }
 boxBatch(g,'ORBITAL_TRUSS_UPPER_CHORDS',mat(0x637b92,.63,.45),upper);
 orbitalClusterBoxes(g,'ORBITAL_TRANSIT_METAL_NODES',metal,[...mount,...lower,...nodes],boxBatch,3);
 boxBatch(g,'ORBITAL_TRUSS_WARREN_WEBS',mat(0x526c86,.62,.48),web);
 orbitalClusterBoxes(g,'ORBITAL_TRANSIT_DARK_JOINTS',dark,[...sectors,...cross],boxBatch);
 boxBatch(g,'ORBITAL_TRUSS_INSPECTION_LIGHTS',rim,marker);
}
function orbitalDocks(g,mobile,boxBatch,cylBatch,solarMap){let hull=[],trim=[],windows=[],struts=[],solar=[],beacon=[],r=rng(330),n=mobile?4:6;const stations=[[.05,-1],[.30,1],[.49,-1],[.71,1],[.92,-1]];for(const [f,side]of stations){let s=LENGTH*f;for(let j=0;j<n;j++){let ss=s+(j-(n-1)*.5)*23,l=side*(HALF_WIDTH+32),q=frame(ss).q;hull.push(local(ss,l,-6,0,38,11,22));trim.push(local(ss,l,-.2,0,36,1.8,21));windows.push(local(ss,l-side*18,-2.6,0,.22,1.9,16));struts.push(local(ss,l,-14.5,0,2.4,9,19));solar.push(local(ss,l+side*25,-2,0,15,.5,22,qz(side*.24)));beacon.push(local(ss,l-side*14,2.8,-6,1.1,5,1.1));if(j%2===0){hull.push(local(ss,l+side*5,2.8,0,12,7,10));windows.push(local(ss,l+side*5,5.0,5.1,9,1.7,.2))}}}boxBatch(g,'ORBITAL_DOCKING_CARGO_MODULES',mat(0x617e9b,.55,.38),hull);boxBatch(g,'ORBITAL_DOCKING_DECKS',mat(0xadbac8,.56,.40),trim);boxBatch(g,'ORBITAL_DOCKING_WINDOWS',glow(0x66d4fb,1.45),windows);boxBatch(g,'ORBITAL_DOCKING_SUPPORTS',mat(0x2c4257,.6,.51),struts);boxBatch(g,'ORBITAL_DOCKING_SOLAR_PANELS',mat(0x9eb8ec,.58,.38,{map:solarMap}),solar);boxBatch(g,'ORBITAL_DOCKING_BEACONS',glow(0xff9858,1.1),beacon)}
// NADIR EXCHANGE and the Zenith service yard. Pressurised modules, actual
// structural arms and solar/radiator equipment read as productive orbital
// infrastructure, not repeated rings or decorative monoliths.
function orbitalExchange(g,mobile,boxBatch,cylBatch,solarMap){
 const alloy=mat(0xc0d0dc,.72,.35),ceramic=mat(0xa6b9ca,.40,.45),dark=mat(0x37506a,.62,.44),shadow=mat(0x1d3045,.55,.54),cell=mat(0x8ba8e2,.60,.35,{map:solarMap}),cyan=glow(0x6cdfff,1.42),gold=glow(0xffa876,1.05);
 const platform=[],chords=[],webs=[],habs=[],collars=[],baffles=[],hatches=[],windows=[],frames=[],cells=[],radiators=[],equipment=[],markers=[],clamps=[];
 for(const [fraction,side,scale] of [[.663,1,1],[.189,-1,.82],[.429,1,.72]]){
  const s=LENGTH*fraction,l=side*(HALF_WIDTH+53),q=frame(s).q,span=78*scale,width=29*scale;
  platform.push(local(s,l,-3.5,0,width,2.8,span));
  // Main platform is cantilevered from the rail by open structural linkages.
  for(const z of [-span*.31,span*.31]){
   const root=side*(HALF_WIDTH+3.4),edge=l-side*width*.48;
   chords.push(orbitalBeam(wp(s,root,-4.8,z),wp(s,edge,-4.8,z),1.9,1.9));
   chords.push(orbitalBeam(wp(s,root,-9.3,z),wp(s,edge,-7.9,z),1.45,1.65));
   webs.push(orbitalBeam(wp(s,root,-9.3,z),wp(s,edge,-4.8,z),.95,.95));
   webs.push(orbitalBeam(wp(s,root,-4.8,z),wp(s,edge,-7.9,z),.9,.85));
   equipment.push(local(s,edge,-4.1,z,3.4,2.2,4.2));
   markers.push(local(s,edge-side*.95,-3.5,z,.32,.35,2.4));
  }
  // A pair of pressurised hex-column habitation / logistics modules
  // with contrasting collar rings, insulated end caps and viewport slots.
  for(const z of [-span*.24,span*.24]){
   const radius=6.8*scale,length=29*scale,y=5*scale,axial=qx(Math.PI/2);
   habs.push(local(s,l,y,z,radius,length,radius,axial));
   collars.push(local(s,l,y,z-length*.43,radius*1.08,2.05*scale,radius*1.08,axial));
   collars.push(local(s,l,y,z+length*.43,radius*1.08,2.05*scale,radius*1.08,axial));
   baffles.push(local(s,l,y,z-length*.53,radius*.76,2.4*scale,radius*.76,axial));
   baffles.push(local(s,l,y,z+length*.53,radius*.76,2.4*scale,radius*.76,axial));
   for(const sign of [-1,1]){
    const end=z+sign*(length*.53+1.34*scale);
    hatches.push(local(s,l,y,end,radius*.46,.48*scale,radius*.46,axial));
    // Four actual docking-alignment tabs on the insulated endplate.
    for(let k=0;k<4;k++){const aa=k*Math.PI/2;markers.push(local(s,l+Math.cos(aa)*radius*.59,y+Math.sin(aa)*radius*.59,end+sign*.25,.43*scale,.53*scale,.22*scale,qz(aa)))}
    equipment.push(local(s,l,y,end+sign*.29,radius*.72,.48*scale,.20*scale));
   }
   for(let i=0;i<4;i++){
    const zz=z+(i-1.5)*length*.205;
    windows.push(local(s,l-side*radius*.91,y+radius*.32,zz,.25*scale,1.55*scale,3.6*scale));
    windows.push(local(s,l+side*radius*.91,y+radius*.32,zz,.25*scale,1.55*scale,3.6*scale));
   }
   equipment.push(local(s,l,-3.4,z,9.3*scale,2.1*scale,8.8*scale));
  }
  // Radiator fins and articulated photovoltaic wings on the far side;
  // large blue cell grids are recognisable silhouettes against the planet.
  for(const z of [-span*.27,span*.27]){
   const solarL=l+side*(width*.51+17*scale),y=7.8*scale;
   chords.push(orbitalBeam(wp(s,l+side*width*.46,1.5,z),wp(s,solarL,y,z),1.5*scale,1.5*scale));
   equipment.push(local(s,solarL,y,z,2.8*scale,2.8*scale,3.0*scale));
   const orient=qz(side*.53);
   frames.push(local(s,solarL+side*3*scale,y+1.1,z,26*scale,1.2*scale,17*scale,orient));
   // The cell plate is slightly above the structural frame so both remain visible.
   cells.push(local(s,solarL+side*3*scale-.35*side,y+1.8,z,24.5*scale,.24*scale,15.5*scale,orient));
   for(let k=0;k<4;k++)radiators.push(local(s,l+side*(width*.39+k*2.2),3.3*scale,z,1.05*scale,6.8*scale,11*scale,qz(side*.14)));
   markers.push(local(s,solarL+side*15.5*scale,y+5.2*scale,z,.35*scale,.55*scale,1.5*scale));
  }
  // Clearly civilian logistics gantry with rigid lifting jaw and cargo
  // pallet. The arm points outboard away from the roadway.
  const towerL=l+side*width*.44,towerZ=-span*.02,towerH=19*scale;
  chords.push(orbitalBeam(wp(s,towerL,-2.5,towerZ),wp(s,towerL,towerH,towerZ),2.4*scale,2.4*scale));
  const armL=towerL+side*18*scale;chords.push(orbitalBeam(wp(s,towerL,towerH,towerZ),wp(s,armL,towerH-4*scale,towerZ),1.7*scale,2.3*scale));
  webs.push(orbitalBeam(wp(s,towerL,towerH*.55,towerZ),wp(s,armL,towerH-4*scale,towerZ),.92*scale,.92*scale));
  equipment.push(local(s,towerL,towerH,towerZ,3.8*scale,3.2*scale,4.2*scale));
  clamps.push(local(s,armL,towerH-8.5*scale,towerZ,5.9*scale,4.4*scale,5.5*scale));
  equipment.push(local(s,armL,towerH-11.3*scale,towerZ,6.4*scale,3.8*scale,6.8*scale));
  markers.push(local(s,towerL,towerH+2.7*scale,towerZ,.55,.78,.55));
 }
 boxBatch(g,'ORBITAL_EXCHANGE_DOCK_PLATFORMS',ceramic,platform);
 orbitalClusterBoxes(g,'ORBITAL_EXCHANGE_ALLOY_STRUCTURE',alloy,[...chords,...frames,...radiators],boxBatch);
 orbitalClusterBoxes(g,'ORBITAL_EXCHANGE_DARK_STRUCTURE',dark,[...webs,...equipment],boxBatch);
 cylBatch(g,'ORBITAL_EXCHANGE_PRESSURISED_HABITATS',ceramic,habs,10,.91,1);
 cylBatch(g,'ORBITAL_EXCHANGE_AIRLOCK_COLLARS',dark,collars,10);
 cylBatch(g,'ORBITAL_EXCHANGE_INSULATION_ENDCAPS',alloy,baffles,10,.82,1);
 cylBatch(g,'ORBITAL_EXCHANGE_DOCKING_HATCHES',shadow,hatches,8);
 boxBatch(g,'ORBITAL_EXCHANGE_HABITAT_VIEWPORTS',cyan,windows);
 boxBatch(g,'ORBITAL_EXCHANGE_PHOTOVOLTAIC_WINGS',cell,cells);
 boxBatch(g,'ORBITAL_EXCHANGE_CARGO_HANDLING_JAWS',shadow,clamps);
 boxBatch(g,'ORBITAL_EXCHANGE_NAVIGATION_MARKERS',gold,markers);
}

// Quiet non-racing freight tugs inhabit the station's service corridor and
// far orbital arcs. These are civilian vehicles, no game collision/score
// coupling. Their paths remain separated from the actual driveable ribbon.
function orbitalTraffic(g,mobile,unitBox){
 const hullMat=mat(0xb4cbd9,.46,.46),podMat=mat(0x394e66,.63,.49),navMat=glow(0x79dfff,1.45),amber=glow(0xffa96d,1.15);
 const hullGeo=new THREE.CylinderGeometry(.46,1,1,6,1),podGeo=unitBox,navGeo=unitBox;
 const ships=[];
 function shuttle(name,size){
  const ship=new THREE.Group();ship.name=name;ship.scale.setScalar(size);g.add(ship);
  // Long tapered pressure body with attached freight modules and low-key
  // navigation lamps. Reusable low-poly materials/geometry across vehicles.
  place(ship,'ORBITAL_FREIGHT_HULL',hullGeo,hullMat,V(0,0,.5),qx(Math.PI/2),V(2.7,12,2.4));
  place(ship,'ORBITAL_FREIGHT_PALLET',podGeo,podMat,V(0,-1.65,-1.4),null,V(5.8,2.2,6.7));
  place(ship,'ORBITAL_FREIGHT_NAV_PORT',navGeo,navMat,V(-2.55,.15,-3.4),null,V(.7,.42,1.1));
  place(ship,'ORBITAL_FREIGHT_NAV_STARBOARD',navGeo,amber,V(2.55,.15,-3.4),null,V(.7,.42,1.1));
  return ship;
 }
 const localShip=shuttle('ORBITAL_LIVE_NADIR_SERVICE_TUG',1.13);
 ships.push({ship:shuttle('ORBITAL_LIVE_ORBITAL_FREIGHT_01',1.2),radius:1010,theta:2.10,y:235,speed:.012});
 if(!mobile)ships.push({ship:shuttle('ORBITAL_LIVE_ORBITAL_FREIGHT_02',.96),radius:1200,theta:2.72,y:302,speed:-.009});
 let phase=.28;
 function update(dt){
  const d=Number.isFinite(dt)?clamp(dt,0,.1):0;phase+=d*.18;const s=LENGTH*.673+Math.sin(phase)*34,l=HALF_WIDTH+94+Math.cos(phase)*10,y=32+Math.sin(phase+.6)*5;
  localShip.position.copy(wp(s,l,y));localShip.quaternion.copy(frame(s).q).multiply(qy(.18+.16*Math.sin(phase)));
  for(const x of ships){x.theta+=x.speed*d;x.ship.position.set(Math.cos(x.theta)*x.radius,x.y+7*Math.sin(x.theta*2),Math.sin(x.theta)*x.radius);x.ship.rotation.y=-x.theta+(x.speed<0?Math.PI:0);}
 }
 update(0);return update;
}
// Four purposeful orbital facilities, one for each sparse audited sector.
// Their support trusses attach below the existing race ribbon. Compact
// pressurised structures occupy alternating sides, keeping the horizon open.
function orbitalSectorFacilities(g,mobile,boxBatch,cylBatch,solarMap){
 const ceramic=mat(0xc0cfd9,.48,.42),metal=mat(0xb3c9dc,.72,.36),dark=mat(0x344b64,.55,.49),glass=mat(0x315775,.68,.28,{emissive:0x306c9a,emissiveIntensity:.72}),solar=mat(0x91b1ee,.64,.35,{map:solarMap}),cyan=glow(0x65d9fb,1.15),orange=glow(0xffa35e,1.10);
 const platforms=[],chords=[],web=[],hulls=[],collars=[],ports=[],viewports=[],solarFrames=[],solarCells=[],radiators=[],cargo=[],markers=[],dishes=[];
 // Unit-length pressurised cabin with angled ceramic shoulders and
 // independent octagonal wall planes, capped for visible docking faces.
 function cabinGeometry(){
  const p=[],uv=[],idx=[],shape=[[-.72,-1],[.72,-1],[1,-.58],[1,.58],[.72,1],[-.72,1],[-1,.58],[-1,-.58]],z=[-.5,-.35,.35,.5],k=[.68,1,1,.68];
  for(let j=0;j<4;j++)for(let i=0;i<8;i++){p.push(shape[i][0]*k[j],shape[i][1]*k[j],z[j]);uv.push(i/8,j/3)}
  for(let j=0;j<3;j++)for(let i=0;i<8;i++){const a=j*8+i,b=j*8+(i+1)%8,c=a+8,d=b+8;idx.push(a,b,c,b,d,c)}
  for(let i=1;i<7;i++){idx.push(0,i+1,i);idx.push(24,24+i,24+i+1)}
  const gg=new THREE.BufferGeometry();gg.setAttribute('position',new THREE.Float32BufferAttribute(p,3));gg.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));gg.setIndex(idx);gg.computeVertexNormals();return gg;
 }
 const cabinGeo=cabinGeometry();
 function support(s,side,x,width,length){
  platforms.push(local(s,x,-3.7,0,width,2.3,length));
  for(const z of [-length*.31,length*.31]){
   const root=side*(HALF_WIDTH+3.0),edge=x-side*width*.47,a=wp(s,root,-4.7,z),b=wp(s,edge,-4.7,z),c=wp(s,root,-9.7,z),d=wp(s,edge,-8.3,z);
   chords.push(orbitalBeam(a,b,1.9,1.9));chords.push(orbitalBeam(c,d,1.55,1.55));
   web.push(orbitalBeam(a,d,.9,.9));web.push(orbitalBeam(c,b,.9,.9));
   chords.push(orbitalBeam(wp(s,edge,-8.3,z),wp(s,x+side*width*.47,-8.3,z),1.3,1.5));
   markers.push(local(s,edge,-2.9,z,1.8,.30,.35));
  }
 }
 function solarWing(s,l,y,z,w,d,side,tilt=.46){
  const q=qz(side*tilt).multiply(qx(.14));
  solarFrames.push(local(s,l,y,z,w,1.05,d,q));
  const n=V(0,.67,0).applyQuaternion(q);
  solarCells.push(local(s,l+n.x,y+n.y,z+n.z,w-1.3,.23,d-1.1,q));
 }
 function antenna(s,l,z,baseY,h,side){
  const top=baseY+h,p=wp(s,l,baseY,z),q=wp(s,l,top,z);
  chords.push(orbitalBeam(p,q,1.2,1.2));web.push(orbitalBeam(wp(s,l+side*5,baseY,z),q,.7,.8));
  dishes.push(local(s,l,top+1.3,z,4.3,1.2,4.3,qz(side*.30).multiply(qx(-.52))));
  markers.push(local(s,l,top+1.9,z,.55,.7,.55));
 }
 // DOCKING RING: rectangular transfer terminal with chamfered pressure
 // modules, real nose docking ports, passenger observation windows and a
 // quiet comms mast. Unlike the existing cylindrical Nadir Exchange.
 {
  const s=LENGTH*.092,l=HALF_WIDTH+40,side=1,w=28,len=66;
  support(s,side,l,w,len);
  for(const z of [-15,15]){
   hulls.push(local(s,l,4.5,z,10.2,6.0,29));
   collars.push(local(s,l,4.5,z+12.9,6.5,2.0,6.5,qx(Math.PI/2)));
   ports.push(local(s,l,4.5,z+14.05,4.8,.48,4.8,qx(Math.PI/2)));
   // Visible dark flanking observation/airlock panels on the approach
   // bulkhead make the transfer interface legible at a distance.
   for(const sign of [-1,1]){
    viewports.push(local(s,l+sign*5.2,5.5,z+13.9,2.45,3.0,.25));
    markers.push(local(s,l+sign*4.2,8.3,z+14.1,1.45,.44,.24));
   }
   for(let k=0;k<4;k++){
    const zz=z+(k-1.5)*5.1;
    viewports.push(local(s,l-side*10.28,6.7,zz,.25,1.5,3.7));
    viewports.push(local(s,l+side*10.28,6.7,zz,.25,1.5,3.7));
   }
   cargo.push(local(s,l,-1.1,z,15.5,2.0,11.4));
  }
  // Raised air-traffic control cabin with its panoramic viewport.
  hulls.push(local(s,l,12.2,-2,6.4,3.1,12.8));
  viewports.push(local(s,l,13.1,4.2,8.8,1.5,.28));
  viewports.push(local(s,l-6.5,13.1,-2,.26,1.5,8.8));
  antenna(s,l+side*10,-18,-2.6,26,side);
  for(const z of [-15,15]){
   const x=l+side*25;
   chords.push(orbitalBeam(wp(s,l+side*13,1,z),wp(s,x,7.3,z),1.5,1.4));
   solarWing(s,x,7.8,z,23,15,side,.50);
  }
 }
 // ZENITH CROSSING: elevated observation habitat and two slim wing arrays.
 // The tall octagonal capsule floats visually above a clearly attached
 // open support trestle, with a contrasting dark panoramic glass band.
 {
  const s=LENGTH*.255,side=-1,l=side*(HALF_WIDTH+49),w=27,len=48;
  support(s,side,l,w,len);
  for(const z of [-7,7]){
   const a=wp(s,l+side*9,-2.6,z),b=wp(s,l,14,z);
   chords.push(orbitalBeam(a,b,2.4,2.0));
   web.push(orbitalBeam(wp(s,l-side*9,-2.6,z),b,1.45,1.4));
  }
  hulls.push(local(s,l,13.8,0,9.8,8.0,27.0,qx(Math.PI/2)));
  collars.push(local(s,l,12.2,0,10.35,2.2,8.5));
  collars.push(local(s,l,20.6,0,8.9,2.4,7.5));
  for(let i=0;i<8;i++){
   const a=i*TAU/8,x=l+Math.cos(a)*10.45,z=Math.sin(a)*8.7;
   // The glass band sits just outside the outer pressure-shell planes,
   // rather than hidden under its bevels.
   viewports.push(local(s,x,18.0,z,6.15,4.42,.30,qy(Math.PI/2-a)));
   markers.push(local(s,x,20.8,z,.88,.44,.28,qy(Math.PI/2-a)));
  }
  hulls.push(local(s,l-side*6,1.2,17,7.0,4.0,20));
  viewports.push(local(s,l-side*13.15,2.9,17,.22,1.5,11.3));
  antenna(s,l+side*8,-11,5,25,side);
  for(const z of [-11,11]){
   const x=l+side*22;
   chords.push(orbitalBeam(wp(s,l+side*7,13.8,z),wp(s,x,18.1,z),1.5,1.6));
   solarWing(s,x,18.5,z,25,11,side,.57);
  }
 }
 // NADIR UNDERPASS: a near-field logistics handling dock, open triangular
 // structure visible beside the lower ramp. Civilian cargo pallet cradles
 // and a slotted radiator bay are physically supported below the rail.
 {
  const s=LENGTH*.768,side=1,l=HALF_WIDTH+33,w=24,len=67;
  support(s,side,l,w,len);
  for(const z of [-22,0,22]){
   const x=l+side*4;
   cargo.push(local(s,x,-.15,z,15.5,5.2,15.7,null,z===0?0xa4bccd:0x91a9bf));
   cargo.push(local(s,x,3.8,z-3,10.3,3.1,8.6,null,z===0?0xc28d61:0x7691a8));
   ports.push(local(s,x-side*8.1,1.4,z,.23,2.1,4.5));
   markers.push(local(s,x-side*8.3,4.7,z,.34,.45,3.4));
  }
  const crane=l+side*10.1,towerH=19;
  chords.push(orbitalBeam(wp(s,crane,-3,0),wp(s,crane,towerH,0),2.3,2.2));
  const arm=crane+side*15;
  chords.push(orbitalBeam(wp(s,crane,towerH,0),wp(s,arm,towerH-3.4,0),1.8,2.1));
  web.push(orbitalBeam(wp(s,crane,towerH*.51,0),wp(s,arm,towerH-3.4,0),.95,.95));
  chords.push(orbitalBeam(wp(s,arm,towerH-3.4,0),wp(s,arm,towerH-5.7,0),.95,1.05));
  cargo.push(local(s,arm,towerH-8,0,6.8,6.1,7.0,null,0xc28d61));
  markers.push(local(s,crane,towerH+1.15,0,.62,.76,.62));
  for(let i=0;i<5;i++){
   const x=l+side*18.6,z=(i-2)*6.1;
   radiators.push(local(s,x,5.1,z,11.9,.70,4.7,qz(side*.68)));
  }
  chords.push(orbitalBeam(wp(s,l+side*11,-1.2,-13.4),wp(s,l+side*20,4.9,-13.4),1.3,1.3));
  chords.push(orbitalBeam(wp(s,l+side*11,-1.2,13.4),wp(s,l+side*20,4.9,13.4),1.3,1.3));
 }
 // ORBITAL ASCENT: a genuine twin-pod centrifuge, not another ring.
 // Opposed pressure cabins rotate around a fixed bearing. Radiator panels
 // and station deck are grounded in under-road triangulated support.
 const ss=LENGTH*.946,side=1,l=HALF_WIDTH+52,w=29,len=48;
 support(ss,side,l,w,len);
 for(const z of [-6.8,6.8]){
  const a=wp(ss,l+side*9,-2.6,z),b=wp(ss,l,17.6,0);
  chords.push(orbitalBeam(a,b,2.8,2.5));
  web.push(orbitalBeam(wp(ss,l-side*8,-2.6,z),b,1.5,1.6));
 }
 collars.push(local(ss,l,17.6,0,4.1,6.0,4.1,qx(Math.PI/2)));
 for(let k=0;k<4;k++){
  const x=l+side*24,z=(k-1.5)*9.2;
  radiators.push(local(ss,x,3.3,z,19.3,1.05,7.6,qz(side*.63)));
 }
 for(const z of [-14,14])chords.push(orbitalBeam(wp(ss,l+side*12,-2.3,z),wp(ss,l+side*24,3.3,z),1.4,1.45));
 antenna(ss,l+side*7,-14,-2.7,20,side);
 const rotorBase=new THREE.Group();rotorBase.name='ORBITAL_ASCENT_CENTRIFUGE_BEARING';rotorBase.position.copy(wp(ss,l,17.6,0));rotorBase.quaternion.copy(frame(ss).q);g.add(rotorBase);
 const rotor=new THREE.Group();rotor.name='ORBITAL_ASCENT_LIVE_CENTRIFUGE';rotor.rotation.z=.37;rotorBase.add(rotor);
 place(rotor,'ORBITAL_ASCENT_CENTRIFUGE_BALANCE_BEAM',new THREE.BoxGeometry(36,2.6,3.1),metal,V());
 for(const sign of [-1,1]){
  place(rotor,'ORBITAL_ASCENT_CENTRIFUGE_CABIN',cabinGeo,ceramic,V(sign*16.8,0,0),qy(Math.PI*.5),V(4.0,4.4,12.7));
 }
 // All recurring details are instanced, leaving very few scene draw
 // submissions despite the four completely different engineering yards.
 orbitalClusterBoxes(g,'ORBITAL_SECTOR_DARK_PLATFORM_STRUCTURE',dark,[...platforms,...web,...ports.filter(p=>p.scale.y>=.65)],boxBatch);
 orbitalClusterBoxes(g,'ORBITAL_SECTOR_METAL_LOAD_FRAMEWORK',metal,[...chords,...solarFrames,...radiators],boxBatch,3);
 batch(g,'ORBITAL_SECTOR_PRESSURIZED_CABINS',cabinGeo,ceramic,hulls);
 cylBatch(g,'ORBITAL_SECTOR_AIRLOCK_BEARINGS',metal,collars,10);
 cylBatch(g,'ORBITAL_SECTOR_DOCKING_PORTS',dark,ports.filter(p=>p.scale.y<.65),10);
 boxBatch(g,'ORBITAL_SECTOR_OBSERVATION_VIEWPORTS',glass,viewports);
 boxBatch(g,'ORBITAL_SECTOR_ARTICULATED_SOLAR_CELLS',solar,solarCells);
 boxBatch(g,'ORBITAL_SECTOR_CIVILIAN_FREIGHT_PALLETS',mat(0xffffff,.45,.49),cargo);
 boxBatch(g,'ORBITAL_SECTOR_NAVIGATION_TABS',cyan,markers);
 cylBatch(g,'ORBITAL_SECTOR_COMMS_DISHES',metal,dishes,10,1,.2);
 return dt=>{rotor.rotation.z+=Math.min(.1,Math.max(0,Number.isFinite(dt)?dt:0))*.16};
}
function orbital(g,mobile){
 const unitBox=new THREE.BoxGeometry(1,1,1),cylinders=new Map(),solarMap=texture('solar');
 const boxBatch=(parent,name,material,records)=>{if(!records.length){material.dispose();return null}return batch(parent,name,unitBox,material,records)};
 const cylBatch=(parent,name,material,records,sides=8,top=1,bottom=1)=>{
  if(!records.length){material.dispose();return null}
  const key=sides+'|'+top+'|'+bottom;
  if(!cylinders.has(key))cylinders.set(key,new THREE.CylinderGeometry(top,bottom,1,sides,1));
  return batch(parent,name,cylinders.get(key),material,records);
 };
 let planet=orbitalPlanet(g,mobile),station=hub(g,mobile,boxBatch,cylBatch,solarMap);
 orbitalTransit(g,mobile,boxBatch,cylBatch);orbitalDocks(g,mobile,boxBatch,cylBatch,solarMap);orbitalExchange(g,mobile,boxBatch,cylBatch,solarMap);
 const traffic=orbitalTraffic(g,mobile,unitBox),sectorFacilities=orbitalSectorFacilities(g,mobile,boxBatch,cylBatch,solarMap);
 return {update(camera,dt){let d=Number.isFinite(dt)?clamp(dt,0,.1):0;station.rotation.y+=d*.012;planet.rotation.y+=d*.0012;traffic(d);sectorFacilities(d)}};
}
export function buildExtraEnvironment(scene,{mobile=false,meta={},skyTexture}={}){const id=meta.id||meta.theme,group=new THREE.Group();if(!['dunefall','abyss','orbital'].includes(id))return null;group.name='EXTRA_ENV_'+id.toUpperCase();scene.add(group);const result=id==='dunefall'?dune(group,mobile):id==='abyss'?abyss(group,mobile):orbital(group,mobile);return {group,...result}}

// VANTA HORIZON — STRATOS and IRONWORKS originally authored 3D scenery.
// All structure coordinates reference the live course, nothing is recolored from another map.
import * as THREE from './three.module.js';
import {course,LENGTH,HALF_WIDTH,sample,offsetAt,clamp,mix} from './course.js';
const TAU=Math.PI*2,Y=new THREE.Vector3(0,1,0),V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z),Q=()=>new THREE.Quaternion(),
 qX=a=>Q().setFromAxisAngle(V(1,0,0),a),qY=a=>Q().setFromAxisAngle(Y,a),qZ=a=>Q().setFromAxisAngle(V(0,0,1),a);
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)};
const random=(seed=1)=>()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
const mater=(color,metalness=.2,roughness=.68,extra={})=>new THREE.MeshStandardMaterial({color,metalness,roughness,...extra});
const emit=(color,power=1.3)=>mater(color,.12,.56,{emissive:color,emissiveIntensity:power});
function cv(s,l=0,h=0,back=0){const g=sample(s,{});return V(g.x+g.rx*l+g.ux*h-g.tx*back,g.y+g.ry*l+g.uy*h-g.ty*back,g.z+g.rz*l+g.uz*h-g.tz*back)}
function cq(s){const g=sample(s,{});return Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(g.rx,g.ry,g.rz).normalize(),V(g.ux,g.uy,g.uz).normalize(),V(-g.tx,-g.ty,-g.tz).normalize()))}
function vq(s){const g=sample(s,{});return qY(Math.atan2(-g.tx,-g.tz))}
function near(x,z){let m=Infinity;for(let i=0;i<course.length;i+=5){const p=course[i];m=Math.min(m,(x-p.x)**2+(z-p.z)**2)}return Math.sqrt(m)}
function site(s,side,lateral,radius,max=200){for(let a=0;a<=max;a+=13){const p=cv(s,side*(lateral+a));if(near(p.x,p.z)>radius+HALF_WIDTH+22)return p}return null}
function at(c,q,x=0,y=0,z=0){return V(x,y,z).applyQuaternion(q).add(c)}
function mesh(scene,g,m,p=V(),q=Q(),s=V(1,1,1)){const o=new THREE.Mesh(g,m);o.position.copy(p);o.quaternion.copy(q);o.scale.copy(s);scene.add(o);return o}
function texture(w,h,data,repeat=true){const t=new THREE.DataTexture(data,w,h,THREE.RGBAFormat);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=repeat?THREE.RepeatWrapping:THREE.ClampToEdgeWrapping;t.generateMipmaps=true;t.minFilter=THREE.LinearMipmapLinearFilter;t.magFilter=THREE.LinearFilter;t.needsUpdate=true;return t}
function hash(x,y,s=1){let v=(Math.imul(x+1,374761393)^Math.imul(y+5,668265263)^Math.imul(s,1274126177))>>>0;v=Math.imul(v^(v>>>13),1274126177);return ((v^(v>>>16))>>>0)/4294967295}
function noise(u,v,n,seed){const x=u*n,y=v*n,i=Math.floor(x),j=Math.floor(y),a=x-i,b=y-j,tx=a*a*(3-2*a),ty=b*b*(3-2*b);const h=(x,y)=>hash((x%n+n)%n,(y%n+n)%n,seed);return mix(mix(h(i,j),h(i+1,j),tx),mix(h(i,j+1),h(i+1,j+1),tx),ty)}
function cloudLevel(u,v){let w=noise(u,v,4,117)-.5;return .52*noise(u+w*.06,v-w*.04,7,91)+.26*noise(u,v,15,109)+.13*noise(u,v,30,101)+.06*noise(u,v,61,52)+.03*noise(u,v,123,44)}
function cloudTexture(n){const d=new Uint8Array(n*n*4);for(let y=0;y<n;y++)for(let x=0;x<n;x++){let u=x/n,v=y/n,f=cloudLevel(u,v),a=smooth(.28,.69,f),edge=clamp((f-cloudLevel(u-.01,v-.006))*1.9,-.13,.13);a=clamp(a+edge,0,1);let i=(y*n+x)*4;d[i]=mix(126,246,a)+edge*22;d[i+1]=mix(165,245,a)+edge*10;d[i+2]=mix(199,251,a);d[i+3]=255}return texture(n,n,d)}
function puff(n=96){const d=new Uint8Array(n*n*4);for(let y=0;y<n;y++)for(let x=0;x<n;x++){let u=(x+.5)/n,v=(y+.5)/n,a=noise(u,v,8,17)*.6+noise(u,v,20,20)*.4,dist=Math.hypot((u-.5)*2,(v-.5)*2)*(1+(a-.5)*.38),i=(y*n+x)*4;d[i]=220+a*32;d[i+1]=224+a*30;d[i+2]=229+a*25;d[i+3]=255*(1-smooth(.28,.98,dist))*smooth(.16,.54,a)}return texture(n,n,d,false)}
function panelTexture(type,n=128){const d=new Uint8Array(n*n*4),r=random(64);for(let y=0;y<n;y++)for(let x=0;x<n;x++){let rgb,grain=(r()-.5)*8;if(type==='solar'){const edge=x%32<2||y%32<2,cell=x%8===0;rgb=edge?[107,157,174]:cell?[24,66,88]:[18+(x+y)%69*.18,48+(x+y)%69*.18,75+(x+y)%69*.18]}else if(type==='freight'){let v=x%16<2?114:x%16===2||x%16===15?170:213;rgb=[v,v,v]}else{let v=x%32===0||y%64===0?61:141+8*Math.sin(x*.64);rgb=[v,v+7,v+10]}let i=(y*n+x)*4;d[i]=rgb[0]+grain;d[i+1]=rgb[1]+grain;d[i+2]=rgb[2]+grain;d[i+3]=255}return texture(n,n,d)}
function pavement(){const n=256,d=new Uint8Array(n*n*4),r=random(74211);for(let y=0;y<n;y++)for(let x=0;x<n;x++){let f=noise(x/n,y/n,7,160)*.69+noise(x/n,y/n,20,49)*.31,v=177+(r()-.5)*15+(f-.5)*34;if(x%64<2||y%128<2)v*=.71;v*=1-Math.max(0,1-Math.abs(x-32)/15)*.18;let yellow=((x===100||x===101||x===220||x===221)&&y>38&&y<217)||((y===38||y===39||y===216||y===217)&&x>99&&x<222);let tick=y%44<2&&y>39&&y<218&&((x>100&&x<119)||(x>201&&x<221)),white=Math.abs(x-32)<2&&y%45<24,alpha=yellow||tick||white?.77:0,c=white?[221,218,199]:[218,174,65],i=(y*n+x)*4;d[i]=mix(v+1,c[0],alpha);d[i+1]=mix(v+2,c[1],alpha);d[i+2]=mix(v,c[2],alpha);d[i+3]=255}return texture(n,n,d)}
class Batch{
 constructor(scene,mobile,industrial=false){this.scene=scene;this.mobile=mobile;this.groups=new Map;this.geos=new Map;this.fact={
 box:()=>new THREE.BoxGeometry(1,1,1),tube:()=>new THREE.CylinderGeometry(.5,.5,1,mobile?(industrial?8:10):14),taper:()=>new THREE.CylinderGeometry(.44,.5,1,mobile?8:12),lower:()=>new THREE.CylinderGeometry(.5,.12,1,mobile?8:12),dish:()=>new THREE.CylinderGeometry(.5,.28,1,mobile?12:20),spire:()=>new THREE.CylinderGeometry(.07,.5,1,mobile?6:10),
 hoop:()=>new THREE.TorusGeometry(1,.051,mobile?4:6,mobile?28:44),collar:()=>new THREE.TorusGeometry(1,.09,mobile?5:6,mobile?28:40),smallHoop:()=>new THREE.TorusGeometry(1,.051,mobile?3:4,mobile?12:18),smallCollar:()=>new THREE.TorusGeometry(1,.09,mobile?4:5,mobile?12:18),plane:()=>new THREE.PlaneGeometry(1,1),ball:()=>new THREE.SphereGeometry(.5,mobile?10:14,8)}}
 add(shape,m,p,s=V(1,1,1),q=Q(),color){let key=shape+m.uuid;if(!this.groups.has(key))this.groups.set(key,{shape,m,rows:[]});this.groups.get(key).rows.push({p:p.clone(),s:s.clone(),q:q.clone(),color})}
 beam(m,a,b,w=.3,d=w,shape='box'){const e=b.clone().sub(a),len=e.length();if(len<.01)return;this.add(shape,m,a.clone().lerp(b,.5),V(w,len,d),Q().setFromUnitVectors(Y,e.normalize()))}
 ring(m,p,r,thick=false,q=Q()){this.add(r<7?(thick?'smallCollar':'smallHoop'):(thick?'collar':'hoop'),m,p,V(r,r,r),q)}
 box(m,p,x,y,z,q=Q(),color){this.add('box',m,p,V(x,y,z),q,color)}
 frame(m,c,q,x,y,z,w,h,d,extra){this.box(m,at(c,q,x,y,z),w,h,d,extra?q.clone().multiply(extra):q)}
 finish(){const matrix=new THREE.Matrix4(),color=new THREE.Color();
  // Mobile: split only high-population pools into four spatial batches. The
  // full world otherwise gives huge bounding spheres, causing all its distant
  // instances to enter each draw even if far outside the current camera.
  const halve=(rows,key)=>{let a=rows.slice().sort((x,y)=>x.p[key]-y.p[key]),mid=Math.ceil(a.length/2);return [a.slice(0,mid),a.slice(mid)]};
  for(const {shape,m,rows} of this.groups.values()){
   if(!this.geos.has(shape))this.geos.set(shape,this.fact[shape]());
   const chunks=this.mobile&&rows.length>400?halve(rows,'x').flatMap(a=>halve(a,'z')):[rows];
   for(const chunk of chunks){if(!chunk.length)continue;const o=new THREE.InstancedMesh(this.geos.get(shape),m,chunk.length);
    for(let i=0;i<chunk.length;i++){const a=chunk[i];matrix.compose(a.p,a.q,a.s);o.setMatrixAt(i,matrix);if(a.color!==undefined)o.setColorAt(i,color.set(a.color));}
    o.name='VANTA/B/'+shape+'/'+chunk.length;o.instanceMatrix.needsUpdate=true;o.computeBoundingSphere();this.scene.add(o);
   }
  }
 }
}
function ribbon(s0,s1,l,h0,r,h1,step=9){let n=Math.ceil((s1-s0)/step),pos=[],uv=[],idx=[];for(let i=0;i<=n;i++){let s=mix(s0,s1,i/n),a=offsetAt(s,l,h0,{}),b=offsetAt(s,r,h1,{});pos.push(a.x,a.y,a.z,b.x,b.y,b.z);uv.push(0,s/28,1,s/28);if(i<n){let k=i*2;idx.push(k,k+1,k+2,k+1,k+3,k+2)}}let g=new THREE.BufferGeometry;g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return g}
function join(gs){const pos=[],uv=[],idx=[];let base=0;for(const g of gs){pos.push(...g.attributes.position.array);uv.push(...g.attributes.uv.array);for(const t of g.index.array)idx.push(t+base);base+=g.attributes.position.count;g.dispose()}let g=new THREE.BufferGeometry;g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return g}
function fleet(scene,count,parts,name){let dummy=new THREE.Object3D;for(let a of parts){a.o=new THREE.InstancedMesh(a.geo,a.mat,count);a.o.name=name;a.o.frustumCulled=false;a.o.instanceMatrix.setUsage(THREE.DynamicDrawUsage);scene.add(a.o)}return {pose(i,p,q){for(let a of parts){dummy.position.copy(a.p).applyQuaternion(q).add(p);dummy.quaternion.copy(q).multiply(a.q||Q());dummy.scale.copy(a.s);dummy.updateMatrix();a.o.setMatrixAt(i,dummy.matrix)}},finish(){for(let a of parts)a.o.instanceMatrix.needsUpdate=true}}}

function stratos(scene,mobile){
 const r=random(4651),b=new Batch(scene,mobile),ceramic=mater(0xd7e1e6,.28,.37),satin=mater(0x9eb6c7,.38,.48),dark=mater(0x2b495b,.53,.54),glass=mater(0x5689ab,.64,.22),mist=mater(0x779eac,.40,.49),cyan=emit(0x8adeff,1.65),amber=emit(0xffc483,1.3),solar=mater(0x7eaccc,.43,.31,{map:panelTexture('solar')}),graphite=mater(0x20394e,.58,.42),bronze=mater(0xb49565,.63,.43),blueGlass=mater(0x2d5475,.62,.28),navGold=emit(0xffbd61,.88);
 const clouds=cloudTexture(mobile?256:512);clouds.repeat.set(3.2,3.2);mesh(scene,new THREE.PlaneGeometry(7200,7200),new THREE.MeshBasicMaterial({color:0xf3f6fa,map:clouds,fog:true}),V(100,11,80),qX(-Math.PI/2)).name='STRATOS: CLOUD OCEAN';
 const wisp=new THREE.MeshBasicMaterial({color:0xf6fbff,map:puff(mobile?64:96),transparent:true,depthWrite:false,opacity:.78,side:THREE.DoubleSide,fog:true});
 for(let i=0;i<(mobile?28:52);i++){let a=r()*TAU,d=190+Math.sqrt(r())*1640;b.add('plane',wisp,V(80+Math.cos(a)*d,27+r()*70,170+Math.sin(a)*d),V(210+r()*420,140+r()*280,1),qX(-Math.PI/2).multiply(qZ(r()*TAU)))}
 // Floating suspension cells — no supports to ground.
 for(let s=55;s<LENGTH;s+=mobile?132:94){const p=cv(s,0,-10),q=vq(s);b.add('dish',ceramic,p.clone().add(V(0,2,0)),V(13.6,4.5,11),q);b.add('lower',dark,p.clone().add(V(0,-1,0)),V(9.2,12,9.2),q);b.ring(cyan,p.clone().add(V(0,-5.8,0)),4.2,false,qX(Math.PI/2));b.add('tube',satin,p.clone().add(V(0,-9.7,0)),V(5.8,3,5.8));for(const a of [-1,1]){const e=cv(s,a*HALF_WIDTH*.82,-1.8),y=p.clone().add(V(0,4.5,0));b.beam(dark,e,y,.52,.8);b.beam(ceramic,e.clone().add(V(0,-.33,0)),y.clone().add(V(0,-.4,0)),.25,.25)}if(Math.floor(s/94)%3===1){b.add('spire',mist,p.clone().add(V(0,-12.7,0)),V(3.1,5.2,3.1),qX(Math.PI));b.add('ball',amber,p.clone().add(V(0,-15.4,0)),V(1.05,1.05,1.05))}}
 // Circular skyports with passenger glazing, solar fans, ring lighting.
 for(const [f,side,large] of [[.055,-1,0],[.311,1,1],[.367,-1,0],[.566,1,0],[.745,-1,1],[.905,1,0]]){
  const s=f*LENGTH,rad=large?42:32,c=site(s,side,large?100:83,rad);if(!c)continue;c.y-=large?14:8;const q=vq(s),h=large?29:17;
  b.add('tube',ceramic,c.clone().add(V(0,-.4,0)),V(rad*2,3.3,rad*2));b.add('lower',dark,c.clone().add(V(0,-8.6,0)),V(rad*1.82,14,rad*1.82));b.ring(satin,c.clone().add(V(0,1.3,0)),rad*.95,true,qX(Math.PI/2));b.ring(cyan,c.clone().add(V(0,-3,0)),rad*.92,false,qX(Math.PI/2));b.add('dish',satin,c.clone().add(V(0,-18,0)),V(rad*.8,9,rad*.8));b.ring(amber,c.clone().add(V(0,-21.5,0)),rad*.35,false,qX(Math.PI/2));
  // The large terminal is an architectural landmark, not a tall white
  // cylinder. Multi-storey dark-blue glazing between aerodynamic floor plates,
  // bronze engineering collars and a central air-control pinnacle distinguish
  // it from the small round outposts. Its real glass wings project above deck.
  if(large){
   b.add('dish',graphite,c.clone().add(V(0,3.2,0)),V(31.5,5.8,31.5),q);
   b.add('taper',blueGlass,c.clone().add(V(0,17.3,0)),V(25.6,25.4,25.6),q);
   for(const y of [8.4,18.7,28.9]){
    b.add('tube',ceramic,c.clone().add(V(0,y,0)),V(29.2-(y-8.4)*.13,1.60,29.2-(y-8.4)*.13),q);
    b.add('tube',graphite,c.clone().add(V(0,y+.94,0)),V(27-(y-8.4)*.12,.48,27-(y-8.4)*.12),q);
   }
   b.add('dish',bronze,c.clone().add(V(0,31.0,0)),V(30.3,3.7,30.3),q);
   b.ring(cyan,c.clone().add(V(0,33.05,0)),13.3,false,qX(Math.PI/2));
   // Narrow control tower rises a further 40m, tapering to a radio mast.
   b.add('taper',graphite,c.clone().add(V(0,47,0)),V(13,29,13),q);
   b.add('tube',blueGlass,c.clone().add(V(0,55.3,0)),V(14.9,12.7,14.9),q);
   b.add('dish',ceramic,c.clone().add(V(0,62.3,0)),V(19.2,3.4,19.2),q);
   b.add('spire',satin,c.clone().add(V(0,73,0)),V(10,19,10),q);
   b.add('ball',navGold,c.clone().add(V(0,83,0)),V(2.2,2.2,2.2));
   // Three contiguous bridge petals set at a higher level like an airborne
   // airport concourse. Bronze/gold undertrusses support glass walkways.
   for(let j=0;j<3;j++){
    const a=j*TAU/3+.22,w=q.clone().multiply(qY(a));
    b.frame(graphite,c,w,0,17.8,-21,12.2,2.6,23);
    b.frame(blueGlass,c,w,0,22.0,-21,10.5,6.6,22);
    b.frame(ceramic,c,w,0,25.8,-21,12.7,1.1,24);
    b.frame(bronze,c,w,0,26.6,-29.0,13.1,.4,6.4);
    b.frame(cyan,c,w,0,25.8,-33,10,.22,.24);
    for(const side of [-1,1]){
     b.beam(graphite,at(c,w,side*5.8,17.1,-31),at(c,w,side*4.4,4.0,-8),1.25,1.25);
     b.beam(bronze,at(c,w,side*5.8,17.5,-26),at(c,w,side*4.4,5.0,-8),.43,.75);
     b.frame(satin,c,w,side*5.65,22,-21,.5,6.8,22.5);
     for(let k=-1;k<=1;k++)b.frame(ceramic,c,w,side*5.7,22,-21+k*7.1,.6,6.7,.45);
     b.frame(navGold,c,w,side*6.2,18.9,-21,.14,.18,19.6);
    }
    b.add('lower',dark,at(c,w,0,-6.5,-29),V(8.2,11.4,8.2));
    b.ring(cyan,at(c,w,0,-12.4,-29),3.5,false,qX(Math.PI/2));
   }
   // Roof solar collectors face the morning sun, showing actual panel texture.
   for(let x=-1;x<=1;x++)for(const z of [-1,1]){
    const p=at(c,q,x*8.2,35.1,z*10.2),tilt=q.clone().multiply(qX(-.31));
    b.box(graphite,p,7.5,1.05,10.0,tilt);b.box(solar,p.clone().add(V(0,.66,0)),7.0,.12,9.5,tilt);
   }
  }else{
   b.add('taper',ceramic,c.clone().add(V(0,h*.5+1.6,0)),V(rad*.58,h,rad*.58),q);
   b.add('tube',glass,c.clone().add(V(0,h*.48+4,0)),V(rad*.62,h*.38,rad*.62),q);
   b.add('dish',satin,c.clone().add(V(0,h+2,0)),V(rad*.67,4.2,rad*.67),q);
   b.ring(cyan,c.clone().add(V(0,h+4.5,0)),rad*.26,false,qX(Math.PI/2));
  }
  for(let j=0;j<6;j++){let a=j*TAU/6,x=Math.cos(a)*rad*.71,z=Math.sin(a)*rad*.71,q2=qY(-a);b.box(dark,c.clone().add(V(x,3,z)),9.2,2.8,3.8,q2);b.box(glass,c.clone().add(V(x,4.85,z)),8.1,1.5,3.5,q2);b.box(cyan,c.clone().add(V(x,5.65,z)),5.9,.12,.25,q2);b.add('tube',dark,c.clone().add(V(x,-5.8,z)),V(5.4,6,5.4));b.ring(cyan,c.clone().add(V(x,-8.4,z)),2.3,false,qX(Math.PI/2))}
  // Glass band mullions, narrow docking bays and struts, visible when sailing
  // next to the platform at road level. Use the same actual structural material.
  for(let j=0;j<(mobile?10:16);j++){let a=j*TAU/(mobile?10:16),rad2=rad*.313,p=c.clone().add(V(Math.cos(a)*rad2,h*.48+4,Math.sin(a)*rad2));b.box(satin,p,.38,h*.39,.38,qY(-a));if(j%2===0){let d=rad*.965,k=c.clone().add(V(Math.cos(a)*d,-1,Math.sin(a)*d));b.box(dark,k,2.75,.62,.82,qY(-a));b.box(cyan,k.clone().add(V(0,.46,0)),1.7,.12,.25,qY(-a));}}
  // Compact glazed docking arm projects over the lift deck rim, not the race.
  for(const a of [-1,1]){let d=a*rad*.71;
    b.frame(satin,c,q,d,4.2,-rad*.16,7.2,1.2,10.8);
    b.frame(glass,c,q,d,6.7,-rad*.16,5.6,3.6,9.2);
    b.frame(ceramic,c,q,d,8.7,-rad*.16,6.5,.5,10.1);
    b.frame(cyan,c,q,d,8.98,-rad*.16-5.1,4.4,.13,.16);
  }
  for(let j=-2;j<=2;j++){const p=at(c,q,j*6.6,6.5,large?-16:-12);b.box(dark,p.clone().add(V(0,-1.35,0)),.4,3,.6,q);b.box(satin,p,6.1,.32,9.4,q.clone().multiply(qX(-.36)));b.box(solar,p.clone().add(V(0,.21,0)),5.8,.12,9.05,q.clone().multiply(qX(-.36)))}if(!large){b.beam(dark,c.clone().add(V(0,h+5.6,0)),c.clone().add(V(0,h+18,0)),.45,.45,'tube');b.add('ball',amber,c.clone().add(V(0,h+18.8,0)),V(1,1,1))}
 }
 // Hero orbital elevator with three radial research decks.
 let hS=LENGTH*.231,hook=site(hS,1,118,68);if(hook){hook.y=sample(hS,{}).y-55;b.add('dish',dark,hook.clone().add(V(0,-4,0)),V(86,18,86));b.add('taper',ceramic,hook.clone().add(V(0,79,0)),V(36,162,36));b.add('tube',glass,hook.clone().add(V(0,75,0)),V(39,63,39));b.add('tube',dark,hook.clone().add(V(0,153,0)),V(20,34,20));b.add('spire',ceramic,hook.clone().add(V(0,188,0)),V(21,41,21));b.add('ball',amber,hook.clone().add(V(0,209,0)),V(3.5,3.5,3.5));for(let i=0;i<3;i++){let y=28+i*48,rad=46-i*4,c=hook.clone().add(V(0,y,0));b.ring(ceramic,c,rad,true,qX(Math.PI/2));b.ring(cyan,c.clone().add(V(0,-1.7,0)),rad*.87,false,qX(Math.PI/2));for(let k=0;k<8;k++){let a=k*TAU/8,outer=c.clone().add(V(Math.cos(a)*rad,0,Math.sin(a)*rad)),inner=c.clone().add(V(Math.cos(a)*15,-4.2,Math.sin(a)*15));b.beam(satin,inner,outer,.94,1.6);b.box(dark,outer.clone().add(V(0,1.85,0)),7,3.6,4,qY(-a));b.box(glass,outer.clone().add(V(0,4.15,0)),6.2,1.05,3.5,qY(-a))}}for(let k=0;k<8;k++){let a=k*TAU/8,from=hook.clone().add(V(Math.cos(a)*10,137,Math.sin(a)*10)),to=hook.clone().add(V(Math.cos(a)*34,13,Math.sin(a)*34));b.beam(dark,from,to,2.8,2.8);b.beam(cyan,from.clone().add(V(0,1,0)),to.clone().add(V(0,1,0)),.14,.14)}}
 // Four traversable windgates at authored fractions.
 for(const f of [.190,.399,.646,.820]){const s=f*LENGTH,q=cq(s),c=cv(s,0,11.8),rad=26;b.ring(dark,c,rad,true,q);b.ring(ceramic,c,rad*.975,false,q);b.ring(cyan,at(c,q,0,0,1.5),rad*.89,false,q);for(let j=0;j<8;j++){let a=j*TAU/8,p=at(c,q,Math.cos(a)*rad,Math.sin(a)*rad,0),q2=q.clone().multiply(qZ(a));b.box(ceramic,p,4.5,2.8,3.1,q2);b.box(amber,at(c,q2,rad*.975,0,1.9),1.25,.37,.24,q2)}for(const a of [-1,1]){let p=cv(s,a*23);b.add('lower',satin,p.clone().add(V(0,-15,0)),V(9,21,9));b.beam(dark,cv(s,a*11.3,-1.9),p.clone().add(V(0,-7,0)),1.55,2.1)}}
 // Blade-shaped atmospheric measuring facilities, second visual layer.
 for(const [f,side,scale] of [[.106,1,.90],[.332,-1,1.2],[.431,1,.86],[.519,-1,1.12],[.675,1,1.25],[.862,-1,1],[.965,1,.92]]){let s=f*LENGTH,c=site(s,side,67,26);if(!c)continue;c.y-=18;let q=vq(s),h=64*scale,w=16*scale;b.add('dish',ceramic,c.clone().add(V(0,5,0)),V(w*1.75,4.1*scale,w*1.75));b.add('taper',satin,c.clone().add(V(0,h*.3,0)),V(w*.76,h*.7,w*.76),q);b.add('tube',glass,c.clone().add(V(0,h*.42,0)),V(w*.8,h*.24,w*.8),q);b.add('spire',ceramic,c.clone().add(V(0,h*.83,0)),V(w*.91,h*.36,w*.91));b.add('lower',dark,c.clone().add(V(0,-h*.25,0)),V(w*1.38,h*.52,w*1.38));for(let j=0;j<3;j++){let a=j*TAU/3,d=V(Math.cos(a),0,Math.sin(a)),p=c.clone().addScaledVector(d,w*1.32).add(V(0,h*.14,0)),t=c.clone().addScaledVector(d,w*.29).add(V(0,h*.62,0)),bt=c.clone().addScaledVector(d,w*.40).add(V(0,-h*.46,0));b.beam(ceramic,p,t,3.2*scale,2.1*scale);b.beam(dark,p,bt,2.4*scale,2.1*scale);b.beam(cyan,p.clone().add(V(0,.6,0)),t.clone().add(V(0,.6,0)),.24,.24);b.add('dish',satin,p,V(5.1*scale,6.6*scale,5.1*scale))}b.ring(cyan,c.clone().add(V(0,h*.2,0)),w*.71,false,qX(Math.PI/2));b.ring(amber,c.clone().add(V(0,-h*.41,0)),w*.48,false,qX(Math.PI/2));b.add('ball',amber,c.clone().add(V(0,h*1.015,0)),V(1.8,1.8,1.8))}
 // MERIDIAN OBSERVATORIES — the flagship new architectural silhouette on
 // the preview descent. A double-gimballed interferometer feeds a floating
 // station with cantilevered decks, fine glazing and docking pylons. The
 // smaller second installation is encountered in the lower circuit relay.
 for(const [f,side,size] of [[.320,-1,1.0],[.538,1,.85]]){
  let s=f*LENGTH,c=site(s,side,60,27);if(!c)continue;const q=vq(s),D=size;
  c.y-=18;
  // Elliptical floating foundation and visibly braced central spindle.
  b.add('dish',ceramic,c.clone().add(V(0,-2,0)),V(45*D,4.6*D,36*D),q);
  b.add('lower',dark,c.clone().add(V(0,-9*D,0)),V(37*D,12*D,28*D),q);
  b.add('taper',satin,c.clone().add(V(0,10*D,0)),V(8*D,18*D,8*D),q);
  b.ring(cyan,c.clone().add(V(0,-4*D,0)),16*D,false,qX(Math.PI/2));
  // Three long external docking wings end in lit glazed stations, lending
  // a real transportation purpose to the suspended megastructure.
  for(let j=0;j<3;j++){let a=j*TAU/3,wing=q.clone().multiply(qY(a)),p=at(c,wing,0,1,-14*D);
   b.frame(dark,p,wing,0,-.7,0,7.5*D,1.5*D,17*D);
   b.frame(ceramic,p,wing,0,.5,0,8.4*D,.55*D,17.5*D);
   b.frame(glass,p,wing,0,3.1*D,-2.9*D,6.6*D,3.6*D,7.5*D);
   b.frame(ceramic,p,wing,0,5.25*D,-2.9*D,7.4*D,.7*D,8.2*D);
   for(const a of [-1,1]){
    b.frame(cyan,p,wing,a*3.95*D,1,2.5*D,.12,.15,8.4*D);
    b.beam(satin,at(p,wing,a*3*D,-.7,-6.8*D),at(c,wing,a*2*D,-8*D,-5*D),.55,.55);
    b.frame(dark,p,wing,a*3.2*D,3.25*D,-2.9*D,.23,3.55*D,7.3*D);
   }
  }
  // Large tilted outer and inner instrument rings foregrounding the sunrise.
  const dome=c.clone().add(V(0,32*D,0)),outer=q.clone().multiply(qX(.12)).multiply(qZ(.13)),
   inner=q.clone().multiply(qX(.72)).multiply(qZ(-.30)),rad=20*D;
  b.ring(dark,dome,rad,true,outer);b.ring(ceramic,at(dome,outer,0,0,.95),rad*.95,true,outer);
  b.ring(cyan,at(dome,outer,0,0,1.7),rad*.86,false,outer);
  b.ring(satin,dome,rad*.64,true,inner);b.ring(amber,at(dome,inner,0,0,.65),rad*.59,false,inner);
  b.add('ball',glass,dome,V(13.0*D,11.0*D,12.5*D),inner);
  for(let k=0;k<8;k++){
    let a=k*TAU/8,p=at(dome,outer,Math.cos(a)*rad,Math.sin(a)*rad,0),q2=outer.clone().multiply(qZ(a));
    b.box(ceramic,p,3.1*D,1.95*D,3*D,q2);
    b.box(amber,at(p,q2,0,0,1.69*D),1.2*D,.27*D,.18*D,q2);
    if(k%2===0)b.beam(satin,at(dome,outer,Math.cos(a)*rad*.82,Math.sin(a)*rad*.82,0),at(dome,inner,Math.cos(a)*rad*.67,Math.sin(a)*rad*.67,0),.46,.61);
  }
  for(const a of [-1,1]){
   b.beam(dark,at(c,q,a*14*D,0,-4*D),at(dome,outer,a*rad,0,0),1.7*D,2.4*D);
   b.beam(ceramic,at(c,q,a*12*D,0,5.1*D),at(dome,outer,a*rad,0,0),1.2*D,1.2*D);
   b.add('dish',satin,at(c,q,a*15*D,-9*D,0),V(6.4*D,8.4*D,6.4*D));
   b.ring(amber,at(c,q,a*15*D,-12*D,0),2.8*D,false,qX(Math.PI/2));
  }
 }
 // High-altitude transport city silhouettes in a distinct far-distance layer.
 // Suspended triad towers are deliberately lower than the race deck, so their
 // stacked terraces and horizontal truss links catch the sky on both the
 // climb and freefall. Three real interconnected elevated pylons per hub.
 const distantHubs=[[.149,-1,176,.88],[.325,-1,260,1.08],[.573,1,168,.92],[.721,-1,199,1.0],[.920,-1,164,.88]];
 for(const [f,side,lateral,scale] of distantHubs){
  const s=f*LENGTH,c=site(s,side,lateral,76);if(!c)continue;const q=vq(s),D=scale;c.y-=48*D;
  // Huge triangular suspended transfer base with three tapered lift nacelles.
  b.add('dish',graphite,c.clone().add(V(0,-3*D,0)),V(88*D,6.4*D,75*D),q);
  b.add('lower',dark,c.clone().add(V(0,-19*D,0)),V(78*D,27*D,68*D),q);
  b.add('dish',bronze,c.clone().add(V(0,-35*D,0)),V(41*D,8*D,37*D),q);
  b.ring(cyan,c.clone().add(V(0,-38*D,0)),17*D,false,qX(Math.PI/2));
  const nodes=[];
  for(let j=0;j<3;j++){
   let angle=j*TAU/3+.18,p=at(c,q,Math.cos(angle)*26*D,0,Math.sin(angle)*26*D),H=(j===0?112:j===1?81:68)*D;nodes.push({p,H});
   b.add('tube',graphite,p.clone().add(V(0,4*D,0)),V(20*D,7*D,20*D));
   b.add('taper',ceramic,p.clone().add(V(0,H*.37,0)),V(16.5*D,H*.72,16.5*D),q);
   b.add('tube',blueGlass,p.clone().add(V(0,H*.53,0)),V(18.0*D,H*.46,18.0*D));
   for(let y of [H*.34,H*.55,H*.72]){
    b.add('dish',graphite,p.clone().add(V(0,y,0)),V(25*D,3.2*D,25*D));
    b.add('tube',bronze,p.clone().add(V(0,y+1.9*D,0)),V(23*D,.55*D,23*D));
   }
   b.add('dish',ceramic,p.clone().add(V(0,H*.78,0)),V(23*D,4*D,23*D));
   b.add('spire',graphite,p.clone().add(V(0,H*.91,0)),V(13.4*D,H*.25,13.4*D));
   b.add('ball',navGold,p.clone().add(V(0,H*1.045,0)),V(1.9,1.9,1.9));
   const base=p.clone().add(V(0,-20*D,0));
   b.add('lower',satin,base,V(14*D,17*D,14*D));
   b.ring(cyan,base.clone().add(V(0,-9*D,0)),6*D,false,qX(Math.PI/2));
   // Elegant tapering external fins, not little skyscrapers on discs.
   for(const dir of [-1,1]){
    let v=at(p,q,dir*9*D,H*.53,0),tip=at(p,q,dir*16.5*D,H*.18,0);
    b.beam(graphite,v,tip,1.3*D,3.4*D);
    b.beam(bronze,v.clone().add(V(0,.65,0)),tip.clone().add(V(0,.65,0)),.42,.58);
   }
  }
  // Triangular circulation bridge system carried at the same control level.
  for(let j=0;j<3;j++){
   let a=nodes[j].p.clone().add(V(0,48*D,0)),b2=nodes[(j+1)%3].p.clone().add(V(0,48*D,0));
   b.beam(graphite,a,b2,7*D,5.5*D);b.beam(blueGlass,a.clone().add(V(0,3.6*D,0)),b2.clone().add(V(0,3.6*D,0)),6.1*D,6.1*D);
   b.beam(ceramic,a.clone().add(V(0,7*D,0)),b2.clone().add(V(0,7*D,0)),7.9*D,3.2*D);
   b.beam(bronze,a.clone().add(V(0,1.2*D,0)),b2.clone().add(V(0,1.2*D,0)),7.5*D,.45*D);
   for(let k=1;k<4;k++){let p=a.clone().lerp(b2,k/4);b.beam(satin,p.clone().add(V(0,-3.2*D,0)),p.clone().add(V(0,6.9*D,0)),.95,6.9*D);}
  }
 }
 // Closer low-position edge service masts add parallax at racing speeds.
 // Open-frame triangular structures with long illuminated stabiliser fins.
 for(const [f,side] of [[.084,1],[.256,-1],[.379,1],[.502,-1],[.622,1],[.713,1],[.847,-1],[.940,1]]){
  let s=f*LENGTH,c=site(s,side,43,18);if(!c)continue;let q=vq(s);c.y-=12;const z=9,h=42;
  b.add('lower',graphite,c.clone().add(V(0,-8,0)),V(17,19,17));
  b.frame(blueGlass,c,q,0,11,0,7.6,18,7.6);
  b.frame(ceramic,c,q,0,h-3,0,7.8,7.2,7.8);
  for(const a of [-1,1]){
   b.beam(graphite,at(c,q,a*9,-4,z),at(c,q,a*2.6,h,0),2.1,2.8);
   b.beam(satin,at(c,q,a*9,-4,-z),at(c,q,a*2.6,h,0),1.3,2.8);
   b.beam(bronze,at(c,q,a*8,-3,z),at(c,q,a*2.5,h-1,0),.22,.42);
   b.frame(cyan,c,q,a*3.9,15.2,0,.12,13.4,.26);
  }
  b.ring(cyan,c.clone().add(V(0,-16,0)),6.7,false,qX(Math.PI/2));
  b.add('ball',navGold,c.clone().add(V(0,h+1.1,0)),V(1.5,1.5,1.5));
 }
 // MERIDIAN GARDENS — actual floating horticultural landscape. Two open
 // terraced cultivation parks flank the route on approach to the wind gate.
 // Low polygon foliage uses one shared geometry/material pool and coloured
 // instances, not hundreds of expensive individual leaves or particles.
 const leaf=mater(0xffffff,.035,.84),greens=[0x4f9963,0x3b8965,0x80ab60,0x34785a,0x98b96a,0x5f9e58];
 b.fact.crown=()=>new THREE.IcosahedronGeometry(.5,0);
 const greenRnd=random(81394);
 function foliage(p,w,h,d,index=0){b.add('crown',leaf,p,V(w,h,d),qY(greenRnd()*TAU),greens[index%greens.length]);}
 function plantTree(c,q,x,z,h,index){
  const ground=at(c,q,x,.8,z),top=ground.clone().add(V(0,h*.68,0));
  b.beam(bronze,ground,top,.43,.48);
  const bend=at(ground,q,.62,h*.62,-.55);
  b.beam(bronze,ground.clone().add(V(0,h*.38,0)),bend,.26,.28);
  foliage(top.clone().add(V(0,h*.22,0)),h*.78,h*.74,h*.66,index);
  foliage(at(top,q,h*.24,h*.05,-h*.08),h*.53,h*.52,h*.55,index+1);
  foliage(at(top,q,-h*.24,h*.12,h*.09),h*.46,h*.54,h*.45,index+2);
 }
 function garden(frac,side,variant){
  const s=frac*LENGTH,c=site(s,side,67,29);if(!c)return;
  c.y-=6.5;const q=vq(s),W=34,D=43;
  // Layered floating deck, exposed lifting cells and bronze mechanical ribs.
  b.frame(graphite,c,q,0,-2.3,0,W-1.2,5.3,D-1.3);
  b.frame(ceramic,c,q,0,.9,0,W,1.0,D);
  b.frame(bronze,c,q,0,1.52,-D*.5+.6,W-1.0,.20,.32);
  for(const x of [-11,11])for(const z of [-14,14]){
   const p=at(c,q,x,-7.2,z);
   b.add('lower',dark,p,V(9.4,12.8,9.4));
   b.ring(cyan,p.clone().add(V(0,-6.15,0)),3.8,false,qX(Math.PI/2));
   b.beam(satin,at(c,q,x,-3,z),at(c,q,x*.62,-8.8,z*.56),.83,.83);
  }
  // Main paved spine divides planted beds and recreation decks.
  b.frame(satin,c,q,0,1.6,0,5.4,.55,D-3.0);
  b.frame(ceramic,c,q,0,1.88,0,4.5,.16,D-3.5);
  for(const x of [-1,1]){
   b.frame(bronze,c,q,x*2.50,1.96,0,.18,.14,D-4.1);
   for(const z of [-13,-4,7,15])b.frame(ceramic,c,q,x*14.7,2.05,z,1.3,1.15,1.3);
   b.frame(dark,c,q,x*15.0,2.88,0,.19,.19,D-5);
  }
  // Eight raised bordered planters with genuine lawn patches and low shrubs.
  for(const x of [-8.2,8.2])for(const z of [-12,0,12]){
   const bed=at(c,q,x,1.62,z);
   b.frame(bronze,bed,q,0,.28,0,9.8,.58,10.3);
   b.frame(graphite,bed,q,0,.65,0,9.25,.42,9.75);
   b.box(leaf,at(bed,q,0,.93,0),8.8,.16,9.3,q,greens[(variant+(z+12)/12+(x>0?2:0))%greens.length]);
   for(const px of [-2.9,2.9])for(const pz of [-3.1,3.1]){
    const n=Math.floor(greenRnd()*greens.length);
    foliage(at(bed,q,px,1.55,pz),2.1+greenRnd(),1.4+greenRnd()*.65,2.3,n);
   }
   // Wind-sheltered flowering trees, varied sizes and crown silhouettes.
   const underGlass=Math.sign(x)===side&&z<=0;if(!underGlass&&(z!==0||variant===1))plantTree(bed,q,0,0,5.2+greenRnd()*2.8,Math.floor(greenRnd()*greens.length));
  }
  // A narrow blue irrigation reservoir sits inside the central spine;
  // copper/brass pumps and conduits visibly connect the cultivation terraces.
  const pond=at(c,q,0,2.0,variant===1?-8.0:8.0);
  b.frame(graphite,pond,q,0,0,0,4.2,.55,12.0);
  b.frame(glass,pond,q,0,.32,0,3.75,.13,11.3);
  b.frame(bronze,pond,q,0,.27,-6.0,4.25,.30,.3);
  for(const a of [-1,1]){
   b.frame(bronze,c,q,a*3.1,2.3,0,.25,.18,D-5.5);
   b.frame(satin,c,q,a*3.1,2.36,-2.4,.49,.30,3.3);
  }
  // Greenhouse climate chamber at the outer edge, with individually angled
  // glass roof panels on a real ribbed A-frame and open planting beds below.
  const chamber=at(c,q,side*7.4,3.0,-6.4),w=12.2,len=21.0;
  for(const x of [-1,1]){
   b.frame(blueGlass,chamber,q,x*3.0,5.9,0,6.9,.35,len,qZ(-x*.50));
   b.frame(ceramic,chamber,q,x*3.0,6.18,0,.38,.40,len,qZ(-x*.50));
   b.frame(satin,chamber,q,x*6.1,2.45,0,.26,.26,len);
  }
  for(const z of [-10.4,-3.4,3.4,10.4]){
   for(const x of [-1,1]){
    b.frame(satin,chamber,q,x*6.1,1.7,z,.38,3.4,.38);
    b.beam(ceramic,at(chamber,q,x*6.1,3.4,z),at(chamber,q,0,7.75,z),.36,.46);
   }
   b.frame(bronze,chamber,q,0,7.78,z,1.1,.25,.36);
  }
  // Insulated glazing stops below canopy; crops remain visible sideways.
  for(const z of [-10.7,10.7]){
   b.frame(glass,chamber,q,0,4.44,z,11.15,1.8,.13);
   b.frame(cyan,chamber,q,0,3.5,z,10.6,.12,.22);
  }
 }
 garden(.389,-1,0);garden(.395,1,1);
 // SOLAR TERRACE — floating power farms instead of generic structures.
 // A pair of independent dark-blue photovoltaic fields with real tilting
 // supports, collection manifolds and power converter bridges frame the
 // lower-cloud descent just after the .82 wind gate. Panels face the race
 // line at a readable oblique angle and leave the cloud backdrop open.
 function powerTerrace(frac,side,variant){
  const s=frac*LENGTH,c=site(s,side,79,39);if(!c)return;
  c.y-=12.0;const q=vq(s),W=45,D=58;
  b.frame(graphite,c,q,0,-2.3,0,W,5.4,D);
  b.frame(satin,c,q,0,.85,0,W+1.2,1.0,D+1.0);
  b.frame(bronze,c,q,0,1.45,-D*.5,W-1.7,.18,.3);
  for(const a of [-1,1]){
   const p=at(c,q,a*15,-10,0);
   b.add('lower',dark,p,V(13.0,19.5,13.0));
   b.ring(cyan,p.clone().add(V(0,-9.4,0)),5.4,false,qX(Math.PI/2));
   b.beam(graphite,at(c,q,a*21,-3,-18),at(c,q,a*14,-11,0),1.0,1.3);
   b.beam(graphite,at(c,q,a*21,-3,18),at(c,q,a*14,-11,0),1.0,1.3);
  }
  // Actual large blue solar collector modules, spaced into inverter rows.
  // On the left bank they form steep sail-like terraces with visible cell
  // grid, on the right bank they form a lower open rooftop array.
  const tilt=variant===0?.76:.48,sgn=side,ang=q.clone().multiply(qY(.18*side)).multiply(qZ(sgn*tilt));
  for(let z=-2;z<=2;z++)for(const x of [-1,1]){
   const p=at(c,q,x*11.2,variant===0?7.45:6.0,z*10.6);
   b.box(graphite,p.clone().add(V(0,-.24,0)),18.3,.82,9.7,ang);
   b.box(solar,at(p,ang,0,.52,0),17.65,.16,9.15,ang);
   b.frame(bronze,p,ang,-8.72,.62,0,.18,.23,9.07);
   b.frame(bronze,p,ang,8.72,.62,0,.18,.23,9.07);
   const ground=at(c,q,x*11.2,1.4,z*10.6);
   b.beam(satin,ground,at(p,ang,0,-.5,0),.58,.68);
   b.beam(graphite,at(ground,q,sgn*4.8,0,0),at(p,ang,sgn*5.8,-.42,0),.42,.49);
   b.frame(bronze,ground,q,0,.16,0,.3,.20,9.4);
  }
  // Dedicated inverter/control house, with real linked collector conduit.
  const pod=at(c,q,0,2.0,19.5);
  b.frame(graphite,pod,q,0,2.9,0,8.5,5.1,10.5);
  b.frame(blueGlass,pod,q,0,5.65,0,7.25,1.8,9.3);
  b.frame(ceramic,pod,q,0,6.75,0,9.0,.55,10.9);
  b.frame(cyan,pod,q,0,5.4,-4.75,6.9,.17,.19);
  b.frame(bronze,c,q,0,1.8,-5,1.2,.72,D-14.0);
  for(const a of [-1,1]){
   b.frame(bronze,c,q,a*4.4,2.05,0,.23,.26,D-6.4);
   b.frame(satin,c,q,a*4.4,2.15,16.8,.48,.45,4.0);
  }
  b.add('tube',graphite,at(c,q,0,-5.0,19.5),V(6.7,9.0,6.7));
  b.ring(amber,at(c,q,0,-8.7,19.5),3.3,false,qX(Math.PI/2));
 }
 powerTerrace(.834,-1,0);powerTerrace(.843,1,1);
 // Independent commuter networks below raceway.
 const spans=[[.039,.144,1,39,31],[.294,.358,-1,44,40],[.462,.557,1,46,35],[.692,.749,-1,40,33],[.882,.960,1,47,32]],ribs=[];
 for(const [f0,f1,side,l,d] of spans){let s0=f0*LENGTH,s1=f1*LENGTH,L=side*l,h=-d;ribs.push(ribbon(s0,s1,L-2.1,h,L+2.1,h,mobile?14:10));for(let s=s0+5;s<s1-4;s+=mobile?29:20){let e=Math.min(s+(mobile?29:20),s1);b.beam(dark,cv(s,L,h-1.1),cv(e,L,h-1.1),1.8,1.4);for(const a of [-1,1])b.beam(satin,cv(s,L+a*2.2,h+.35),cv(e,L+a*2.2,h+.35),.23,.23);if(Math.floor(s/23)%3===0){let p=cv(s,L,h-5);b.add('lower',ceramic,p,V(4.4,7,4.4));b.ring(cyan,p.clone().add(V(0,-3.7,0)),1.9,false,qX(Math.PI/2));b.box(amber,cv(s,L+side*1.7,h+.59),.29,.16,1.4,vq(s))}}for(const s of [s0,s1]){let p=cv(s,L,h-2.3),q=vq(s);b.frame(satin,p,q,0,.8,0,12,2.3,21);b.frame(ceramic,p,q,0,2.4,0,12.7,.74,21.8);b.frame(glass,p,q,side*4.7,4,0,2.4,2.4,17);b.frame(ceramic,p,q,side*4.7,5.5,0,3,.58,18.2);for(const j of [-5,5])b.frame(cyan,p,q,side*5.95,3.98,j,.09,.15,7.5);b.add('dish',dark,p.clone().add(V(0,-3.1,0)),V(8,4.3,8))}}
 mesh(scene,join(ribs),ceramic).name='STRATOS: SUSPENDED COMMUTER GUIDEWAYS';
 let solS=LENGTH*.778,c=site(solS,1,122,64);if(c){c.y-=30;let q=vq(solS);b.frame(dark,c,q,0,-2,0,96,6.4,66);b.frame(ceramic,c,q,0,2.3,0,98,2.15,68);b.frame(cyan,c,q,0,3.55,-34.1,96,.16,.21);for(let z=-2;z<=2;z++)for(let x=-4;x<=4;x++){if(Math.abs(x)===4&&Math.abs(z)===2)continue;let p=at(c,q,x*10.1,6.9,z*12.8),t=q.clone().multiply(qX(-.32));b.box(dark,p.clone().add(V(0,-2.3,0)),.42,4.8,.6,q);b.box(satin,p,9.4,.4,10.6,t);b.box(solar,p.clone().add(V(0,.28,0)),9,.13,10.2,t)}for(const a of [-34,34]){let p=at(c,q,a,-10,0);b.add('lower',dark,p,V(19,19,19));b.ring(amber,p.clone().add(V(0,-8,0)),7,false,qX(Math.PI/2))}}
 // Native mobile spatial pooling, tuned against actual STRATOS CHASE/CLOSE
 // frusta. The globally pooled illuminated rings/collars are the expensive
 // culprits: distant floating structures should not submit thousands of
 // torus vertices simply because one other ring is in view. The selected
 // balanced partition retains the same authored geometry and a full mobile
 // scene below 240 draw objects. No per-frame culling logic or compaction.
 if(mobile){
  b.mobile=false; // captured mobile geometry tessellation is unchanged
  const splits=new Map([
   ['smallHoop 8adeff',3],['hoop 8adeff',6],['hoop ffc483',4],['box 9eb6c7',2],
   ['dish 20394e',2],['taper 2d5475',2],['taper 20394e',2],['spire 9eb6c7',2],
   ['box ffbd61',2],['collar d7e1e6',2],['collar 2b495b',4],['hoop d7e1e6',3],
   ['ball 5689ab',2],['tube b49565',2]
  ]);
  function spatialClusters(rows,k){
   if(rows.length<k)return [rows];
   const centers=[rows.reduce((a,r)=>r.p.x<a.p.x?r:a,rows[0]).p.clone()];
   const distance=(p,c)=>(p.x-c.x)**2+(p.z-c.z)**2+.08*(p.y-c.y)**2;
   for(let i=1;i<k;i++){
    let far=-1,ix=0;
    for(let j=0;j<rows.length;j++){
     let d=Infinity;for(const c of centers)d=Math.min(d,distance(rows[j].p,c));
     if(d>far){far=d;ix=j;}
    }
    centers.push(rows[ix].p.clone());
   }
   let parts;
   for(let iter=0;iter<12;iter++){
    parts=Array.from({length:k},()=>[]);
    for(const row of rows){let best=0,d=Infinity;for(let j=0;j<k;j++){const v=distance(row.p,centers[j]);if(v<d){d=v;best=j;}}parts[best].push(row);}
    for(let j=0;j<k;j++)if(parts[j].length){const p=V();for(const row of parts[j])p.add(row.p);centers[j]=p.multiplyScalar(1/parts[j].length);}
   }
   return parts.filter(rows=>rows.length);
  }
  function kdClusters(rows,k){
   let parts=[rows];
   while(parts.length<k){
    let best=-1,id=-1,axis='x';
    for(let i=0;i<parts.length;i++){
     const a=parts[i];if(a.length<2)continue;
     let lx=Infinity,hx=-Infinity,lz=Infinity,hz=-Infinity;
     for(const r of a){lx=Math.min(lx,r.p.x);hx=Math.max(hx,r.p.x);lz=Math.min(lz,r.p.z);hz=Math.max(hz,r.p.z);}
     const x=hx-lx,z=hz-lz,v=Math.max(x,z)*Math.sqrt(a.length);
     if(v>best){best=v;id=i;axis=x>=z?'x':'z';}
    }
    if(id<0)break;
    const a=parts[id].slice().sort((x,y)=>x.p[axis]-y.p[axis]),n=Math.floor(a.length*.5);
    parts.splice(id,1,a.slice(0,n),a.slice(n));
   }
   return parts;
  }
  for(const [key,group] of [...b.groups.entries()]){
   if(group.m.transparent)continue;
   const label=group.shape+' '+group.m.color.getHexString(),k=splits.get(label)||1;
   if(k===1||group.rows.length<k)continue;
   const chunks=label==='collar 2b495b'?kdClusters(group.rows,k):spatialClusters(group.rows,k);
   b.groups.delete(key);
   chunks.forEach((rows,i)=>b.groups.set(key+'-stratos-'+i,{...group,rows}));
  }
 }
 const staticStart=scene.children.length;
 b.finish();
 // Exact transformed-vertex native enclosing spheres at construction only.
 // The original THREE sphere uses maximum axis scale per instance, which
 // overestimates elongated structural braces. Tight candidates are fully
 // enclosing and padded; never mutate matrices, colours or geometry buffers.
 const uniqueVertices=new Map();
 function boundVertices(g){
  let v=uniqueVertices.get(g);if(v)return v;
  const a=g.attributes.position.array,seen=new Set,coords=[];
  for(let i=0;i<a.length;i+=3){
   const key=a[i]+','+a[i+1]+','+a[i+2];
   if(!seen.has(key)){seen.add(key);coords.push(a[i],a[i+1],a[i+2]);}
  }
  v=Float32Array.from(coords);uniqueVertices.set(g,v);return v;
 }
 if(mobile)for(const o of scene.children.slice(staticStart)){
  if(!o.isInstancedMesh||!o.name.startsWith('VANTA/B/')||!o.count||o.material.transparent)continue;
  const a=boundVertices(o.geometry),m=o.instanceMatrix.array,
   points=new Float64Array(a.length*o.count),ext=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity],extIndex=new Int32Array(6);
  let n=0;
  for(let i=0;i<o.count;i++){
   const k=i*16;
   for(let j=0;j<a.length;j+=3){
    const x=a[j],y=a[j+1],z=a[j+2],
     tx=m[k]*x+m[k+4]*y+m[k+8]*z+m[k+12],
     ty=m[k+1]*x+m[k+5]*y+m[k+9]*z+m[k+13],
     tz=m[k+2]*x+m[k+6]*y+m[k+10]*z+m[k+14];
    points[n]=tx;points[n+1]=ty;points[n+2]=tz;
    for(let v=0;v<3;v++){
     const d=points[n+v];if(d<ext[v]){ext[v]=d;extIndex[v]=n;}
     if(d>ext[v+3]){ext[v+3]=d;extIndex[v+3]=n;}
    }
    n+=3;
   }
  }
  if(!n)continue;
  const c0=V((ext[0]+ext[3])*.5,(ext[1]+ext[4])*.5,(ext[2]+ext[5])*.5);
  let far=-1,pa=0,pb=0;
  for(let i=0;i<6;i++)for(let j=i+1;j<6;j++){
   const a=extIndex[i],b=extIndex[j],dx=points[a]-points[b],dy=points[a+1]-points[b+1],dz=points[a+2]-points[b+2],d=dx*dx+dy*dy+dz*dz;
   if(d>far){far=d;pa=a;pb=b;}
  }
  const c1=V((points[pa]+points[pb])*.5,(points[pa+1]+points[pb+1])*.5,(points[pa+2]+points[pb+2])*.5);
  let r=Math.sqrt(Math.max(0,far))*.5;
  for(let i=0;i<n;i+=3){
   const x=points[i]-c1.x,y=points[i+1]-c1.y,z=points[i+2]-c1.z,d2=x*x+y*y+z*z;
   if(d2>r*r){const d=Math.sqrt(d2),nr=(r+d)*.5,f=(nr-r)/d;c1.x+=x*f;c1.y+=y*f;c1.z+=z*f;r=nr;}
  }
  // Max vertex distance for each candidate, with an explicit centimetre
  // scale float-rounding margin; no guessed camera-distance truncation.
  let rr0=0,rr1=0;
  for(let i=0;i<n;i+=3){
   const x=points[i],y=points[i+1],z=points[i+2];
   rr0=Math.max(rr0,(x-c0.x)**2+(y-c0.y)**2+(z-c0.z)**2);
   rr1=Math.max(rr1,(x-c1.x)**2+(y-c1.y)**2+(z-c1.z)**2);
  }
  const center=rr0<rr1?c0:c1,minR=Math.sqrt(Math.min(rr0,rr1)),radius=minR+.04+minR*1e-6;
  if(Number.isFinite(radius)&&radius<o.boundingSphere.radius)o.boundingSphere.set(center,radius);
 }
 // Full-sized airborne ferries use the same carefully instanced body mesh
 // set as commuter shuttles, plus one lightweight swept-wing mesh. This adds
 // just one draw to the air traffic while creating two very different scales.
 const smallCount=mobile?5:7,heavyCount=2,count=smallCount+heavyCount,box=()=>new THREE.BoxGeometry(1,1,1),
 bodyParts=[
  {geo:new THREE.CylinderGeometry(.38,.49,1,10),mat:ceramic,p:V(),s:V(3.4,13.8,3.4),q:qX(Math.PI/2)},
  {geo:box(),mat:blueGlass,p:V(0,.35,-1.8),s:V(2.9,1.2,6.75)},
  {geo:box(),mat:dark,p:V(0,-.85,0),s:V(4.7,.27,8.8)},
  {geo:box(),mat:cyan,p:V(0,-.95,5.7),s:V(3.5,.2,.5)}
 ],baseParts=bodyParts.map(p=>({p:p.p.clone(),s:p.s.clone()})),
 ships=fleet(scene,count,bodyParts,'STRATOS: COMMUTER AND AEROLIFT FERRY FLEET');
 // True swept wing solids and small vertical tailplanes, not screen decals.
 const wpos=[],wind=[];
 function prism(quad,thick,mirror=1){
  const i=wpos.length/3;
  for(const dy of [-thick*.5,thick*.5])for(const [x,y,z] of quad)wpos.push(x*mirror,y+dy,z);
  const fs=[[0,2,1],[0,3,2],[4,5,6],[4,6,7],[0,1,5],[0,5,4],[1,2,6],[1,6,5],[2,3,7],[2,7,6],[3,0,4],[3,4,7]];
  for(const f of fs){const g=mirror>0?f:[f[0],f[2],f[1]];wind.push(...g.map(k=>i+k));}
 }
 for(const mirror of [-1,1]){
  prism([[3.4,0,-7.5],[16.3,.6,3.7],[13.2,.4,8.1],[3.4,0,5.5]],.6,mirror);
  prism([[2.2,1.05,10.8],[6.9,1.8,15.3],[6.2,1.6,17.8],[2.2,1.05,15.1]],.48,mirror);
 }
 const wingGeo=new THREE.BufferGeometry();wingGeo.setAttribute('position',new THREE.Float32BufferAttribute(wpos,3));wingGeo.setIndex(wind);wingGeo.computeVertexNormals();
 const wings=new THREE.InstancedMesh(wingGeo,graphite,heavyCount);wings.name='STRATOS: AEROLIFT FERRY SWEPT WINGS';wings.instanceMatrix.setUsage(THREE.DynamicDrawUsage);wings.frustumCulled=false;scene.add(wings);const wingDummy=new THREE.Object3D;
 const motions=[[.041,.141,1,39,31,.35,.020],[.292,.36,-1,44,40,.48,.021],[.462,.557,1,46,35,.34,.018],[.882,.960,1,47,32,.56,.023],[.29,.38,-1,105,-16,.20,.010],[.692,.749,-1,40,33,.25,.020],[.145,.428,1,121,-22,.2,.013]];
 // Flight corridors well above or outboard of every race surface.
 const heavyRoutes=[[.282,.405,-1,132,-112,.49,.008],[.287,.430,1,180,-128,.41,.007]];
 let time=0;function update(camera,dt){
  time+=Math.min(dt||0,.05);clouds.offset.x=time*.0012;clouds.offset.y=time*.00084;
  for(let i=0;i<count;i++){
   const big=i>=smallCount,m=big?heavyRoutes[i-smallCount]:motions[i];
   let [from,to,side,l,drop,phase,speed]=m,a=(phase+time*speed)%2,reverse=a>1,s=mix(from,to,reverse?2-a:a)*LENGTH;
   const p=cv(s,side*l,-drop+1.75+Math.sin(time*.75+i)*(big?.65:.1)),q=vq(s).multiply(qY(reverse?Math.PI:0));
   if(big)q.multiply(qZ(Math.sin(time*.37+i)*.058));
   const sc=big?2.28:1;
   for(let k=0;k<bodyParts.length;k++){bodyParts[k].p.copy(baseParts[k].p).multiplyScalar(sc);bodyParts[k].s.copy(baseParts[k].s).multiplyScalar(sc);}
   ships.pose(i,p,q);
   if(big){wingDummy.position.copy(p);wingDummy.quaternion.copy(q);wingDummy.scale.set(1,1,1);wingDummy.updateMatrix();wings.setMatrixAt(i-smallCount,wingDummy.matrix);}
  }
  ships.finish();wings.instanceMatrix.needsUpdate=true;
 }update(null,0);return {update}
}

function hull(){const sections=[[-130,1.2],[-102,18],[-75,25],[91,25],[115,20],[130,13]],profile=[[-1,0],[-.92,-2.4],[-.68,-8.2],[0,-9.5],[.68,-8.2],[.92,-2.4],[1,0]],pos=[],idx=[],uv=[],n=profile.length;for(let j=0;j<sections.length;j++)for(let i=0;i<n;i++){let [x,y]=profile[i],[z,w]=sections[j];pos.push(x*w,y,z);uv.push(i/(n-1),j/(sections.length-1))}for(let j=0;j<sections.length-1;j++){for(let i=0;i<n-1;i++){let a=j*n+i,b=a+1,c=a+n,d=c+1;idx.push(a,c,b,b,c,d)}let a=j*n,b=a+n-1,c=a+n,d=b+n;idx.push(a,b,d,a,d,c)}for(let i=1;i<n-1;i++){idx.push(0,i,i+1);let a=(sections.length-1)*n;idx.push(a,a+i+1,a+i)}let g=new THREE.BufferGeometry;g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return g}
function canal(scene,sky,cx,w){const phase={value:0};let m=sky?new THREE.ShaderMaterial({uniforms:{skyMap:{value:sky},phase},side:THREE.DoubleSide,vertexShader:`varying vec3 pWorld;void main(){vec4 w=modelMatrix*vec4(position,1.);pWorld=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,fragmentShader:`varying vec3 pWorld;uniform sampler2D skyMap;uniform float phase;
 void main(){vec3 eye=normalize(cameraPosition-pWorld);float a=sin(pWorld.x*.12+pWorld.z*.025+phase*.54);float b=sin(pWorld.z*.22-pWorld.x*.073-phase*.37);vec3 n=normalize(vec3(a*.026,1.,b*.034));vec3 d=reflect(-eye,n);float u=fract(atan(d.z,d.x)/6.28318530718+.75);float v=clamp(.225+asin(clamp(d.y,-1.,1.))*.62,.035,.985);vec3 reflected=texture2D(skyMap,vec2(u,v)).rgb;float fr=.28+.56*pow(1.-clamp(dot(eye,n),0.,1.),3.);vec3 col=mix(vec3(.033,.060,.070)+(a+b)*.009,reflected,fr);float haze=1.-exp(-.0000013*dot(cameraPosition-pWorld,cameraPosition-pWorld));col=mix(col,vec3(.15,.20,.24),haze*.6);gl_FragColor=vec4(col,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`}):mater(0x375b66,.45,.27);mesh(scene,new THREE.PlaneGeometry(w,3400),m,V(cx,-12.2,120),qX(-Math.PI/2)).name='IRONWORKS: FOUNDRY CANAL';return phase}
// Compact 5x7 bitmap glyphs for authentic industrial sign boards, no remote font.
const glyph={
 A:'01110 10001 10001 11111 10001 10001 10001',B:'11110 10001 10001 11110 10001 10001 11110',C:'01111 10000 10000 10000 10000 10000 01111',D:'11110 10001 10001 10001 10001 10001 11110',E:'11111 10000 10000 11110 10000 10000 11111',F:'11111 10000 10000 11110 10000 10000 10000',G:'01111 10000 10000 10111 10001 10001 01111',H:'10001 10001 10001 11111 10001 10001 10001',I:'111 010 010 010 010 010 111',J:'00111 00010 00010 00010 00010 10010 01100',K:'10001 10010 10100 11000 10100 10010 10001',L:'10000 10000 10000 10000 10000 10000 11111',M:'10001 11011 10101 10101 10001 10001 10001',N:'10001 11001 10101 10011 10001 10001 10001',O:'01110 10001 10001 10001 10001 10001 01110',P:'11110 10001 10001 11110 10000 10000 10000',Q:'01110 10001 10001 10001 10101 10010 01101',R:'11110 10001 10001 11110 10100 10010 10001',S:'01111 10000 10000 01110 00001 00001 11110',T:'11111 00100 00100 00100 00100 00100 00100',U:'10001 10001 10001 10001 10001 10001 01110',V:'10001 10001 10001 10001 10001 01010 00100',W:'10001 10001 10001 10101 10101 11011 10001',X:'10001 10001 01010 00100 01010 10001 10001',Y:'10001 10001 01010 00100 00100 00100 00100',Z:'11111 00001 00010 00100 01000 10000 11111',0:'01110 10001 10011 10101 11001 10001 01110',1:'010 110 010 010 010 010 111',2:'01110 10001 00001 00010 00100 01000 11111',3:'11110 00001 00001 01110 00001 00001 11110',4:'00010 00110 01010 10010 11111 00010 00010',5:'11111 10000 10000 11110 00001 00001 11110',6:'01110 10000 10000 11110 10001 10001 01110',7:'11111 00001 00010 00100 01000 01000 01000',8:'01110 10001 10001 01110 10001 10001 01110',9:'01110 10001 10001 01111 00001 00001 01110','/':'00001 00010 00010 00100 01000 01000 10000',' ':'00 00 00 00 00 00 00'};
function signs(scene,rows){if(!rows.length)return;const W=388,H=100,cols=4,w=W*cols,h=H*Math.ceil(rows.length/cols),data=new Uint8Array(w*h*4),gs=[];rows.forEach((row,i)=>{let ox=i%cols*W,oy=Math.floor(i/cols)*H;function fill(x0,y0,x1,y1,c){for(let y=Math.max(0,y0);y<Math.min(y1,H);y++)for(let x=Math.max(0,x0);x<Math.min(x1,W);x++){let n=((oy+y)*w+ox+x)*4;data[n]=c[0];data[n+1]=c[1];data[n+2]=c[2];data[n+3]=255}}fill(0,0,W,H,[21,28,32]);fill(3,3,W-3,H-3,[194,135,65]);fill(7,7,W-7,H-7,[29,36,42]);fill(14,14,W-14,17,[130,150,156]);fill(14,H-18,W-14,H-15,[130,150,156]);let chars=Array.from(row.name).map(k=>(glyph[k]||glyph[' ']).split(' ')),n=chars.reduce((a,c)=>a+c[0].length+1,0)-1,sz=Math.min(7,Math.max(3,Math.floor((W-50)/n))),x=Math.floor((W-n*sz)/2);for(const g of chars){for(let y=0;y<7;y++)for(let j=0;j<g[y].length;j++)if(g[y][j]==='1')fill(x+j*sz,Math.floor((H-7*sz)/2)+(6-y)*sz,x+(j+1)*sz,Math.floor((H-7*sz)/2)+(7-y)*sz,[253,240,211]);x+=(g[0].length+1)*sz}let g=new THREE.PlaneGeometry(row.w,row.h),u=g.attributes.uv;for(let j=0;j<u.count;j++)u.setXY(j,(ox+2+u.getX(j)*(W-4))/w,(oy+2+u.getY(j)*(H-4))/h);g.applyQuaternion(row.q);g.translate(row.p.x,row.p.y,row.p.z);gs.push(g)});mesh(scene,join(gs),new THREE.MeshBasicMaterial({map:texture(w,h,data,false),side:THREE.DoubleSide})).name='IRONWORKS: MILL SIGNAGE'}

function ironworks(scene,mobile,sky){
 const r=random(17821),b=new Batch(scene,mobile,true),steel=mater(0x687b84,.60,.48),dark=mater(0x263238,.46,.69),gun=mater(0x435359,.60,.55),concrete=mater(0x565e5d,.16,.83),roof=mater(0x727d82,.58,.61,{map:panelTexture('wall')}),red=mater(0x91483b,.36,.62),cargo=mater(0xe9edf1,.35,.63,{map:panelTexture('freight')}),trim=mater(0x222e32,.55,.63),yellow=mater(0xdca044,.43,.51),glass=mater(0x4a6869,.48,.31),warm=emit(0xffa454,1.7),white=emit(0xf4eada,.8),coal=mater(0x271e21,.23,.84),hullMat=mater(0x263b49,.32,.66,{side:THREE.DoubleSide}),shipWhite=mater(0xb4bdbe,.38,.53);
 const L=39,R=324,groundY=(x,z)=>x>L&&x<R?-19:-4,paint=pavement();paint.repeat.set(36,34);let ground=mater(0xa4a6a1,.15,.87,{map:paint});mesh(scene,new THREE.PlaneGeometry(L+1700,3400),ground,V((L-1700)/2,-4.01,120),qX(-Math.PI/2));mesh(scene,new THREE.PlaneGeometry(1700-R,3400),ground,V((R+1700)/2,-4.01,120),qX(-Math.PI/2));let water=canal(scene,sky,(L+R)/2,R-L+2);
 for(const side of [-1,1]){let x=side===-1?L:R;b.box(concrete,V(x,-8,120),2.9,8,3400);b.box(dark,V(x,-4.02,120),4,.34,3400);b.box(yellow,V(x-side*2.72,-3.87,120),.16,.09,3400);for(let z=-1240;z<1430;z+=mobile?95:52){b.add('tube',dark,V(x-side*1.7,-2.75,z),V(1.6,2.5,1.6));b.add('tube',yellow,V(x-side*1.7,-1.39,z),V(1.76,.23,1.76));b.box(steel,V(x-side*3.4,-1.2,z),.19,5.6,.22);b.box(white,V(x-side*3.4,1.76,z+.65),.38,.13,1.36)}}
 const colors=[0xc6a07c,0x688d91,0xa65d4b,0x738b9b,0xa49e71,0xc2b6a2,0x658875,0x7f747e],stacks=[],boards=[],sectorBoards=[],localHoists=[];
 function crate(c,q,len=8.2,w=2.78,h=2.92,color=colors[Math.floor(r()*colors.length)]){b.box(cargo,c,w,h,len,q,color);let d=near(c.x,c.z);if(!mobile&&d<118){for(const a of [-1,1]){b.box(trim,at(c,q,a*(w*.5-.055),0,len*.5-.07),.1,h+.035,.1,q);b.box(trim,at(c,q,a*(w*.5-.05),h*.5-.035,0),.105,.1,len,q)}for(const x of [-w*.25,w*.25])b.box(steel,at(c,q,x,0,len*.5+.029),.075,h*.82,.07,q)}if(d<(mobile?(c.y>9?80:47):160))b.box(trim,at(c,q,0,0,len*.5+.012),.085,h*.85,.045,q)}
 for(const [z,turn] of [[-540,0],[565,Math.PI]]){let c=V((L+R)/2+(z>0?29:-22),-3.4,z),q=qY(turn);mesh(scene,hull(),hullMat,c,q);b.frame(red,c,q,0,-2.1,2,50.6,.5,202);b.frame(dark,c,q,0,.3,0,44.4,.8,213);for(const a of [-1,1]){b.frame(steel,c,q,a*24,.95,-2,.22,.34,184);for(let p=-90;p<91;p+=24)b.frame(yellow,c,q,a*23.8,1.05,p,.32,.43,2.8)}for(let j=-6;j<=5;j++)for(let x=mobile?-2:-3;x<=(mobile?2:3);x++){if(r()<.11)continue;let count=1+(r()>.3?1:0)+(!mobile&&r()>.75?1:0);for(let k=0;k<count;k++)crate(at(c,q,x*4.17,2.2+k*3.14,j*11.5-7),q,10.2,3.5,3.05)}b.frame(shipWhite,c,q,0,6,95,29,10.5,17.3);b.frame(glass,c,q,0,13.2,95,30.5,3.6,18.2);b.frame(steel,c,q,0,15.5,95,32.1,1.25,19.5);b.frame(dark,c,q,0,10.8,107,8.2,8.9,5.3);b.frame(warm,c,q,0,15.5,107,6.2,.55,4.1);b.frame(white,c,q,0,16.7,94,1.12,.56,1.12)}
 function shore(s,side,lateral,radius){let c=site(s,side,lateral,radius,210);if(!c)return null;if(c.x>L-radius-9&&c.x<R+radius+9)c.x=Math.abs(c.x-L)<Math.abs(c.x-R)?L-radius-13:R+radius+13;let dir=c.x<L?-1:1;for(let i=0;i<11;i++){if(near(c.x,c.z)>radius+HALF_WIDTH+19){c.y=-4;return c}c.x+=dir*14}return null}
 for(const [f,side] of [[.052,1],[.146,-1],[.279,-1],[.419,-1],[.47,-1],[.602,1],[.742,1],[.843,-1],[.931,1]]){let s=LENGTH*f,c=shore(s,side,59,26);if(!c)continue;let q=vq(s);b.frame(concrete,c,q,0,.1,0,49,.24,47);for(const x of [-17,17]){b.frame(yellow,c,q,x,.27,0,.22,.025,44);b.frame(steel,c,q,x,.34,0,.08,.055,44)}for(let z=-1;z<=1;z++)for(let x=mobile?-1:-2;x<=(mobile?1:2);x++){if(r()<.15)continue;let count=f===.419?3+(r()<.40?1:0):1+(r()<.62?1:0)+(!mobile&&r()<.31?1:0);for(let k=0;k<count;k++)crate(at(c,q,x*6.7,1.69+3.01*k,z*13.2),q,10.4,3.05,2.92)}}
 // Original roof-monitor mill complexes, furnace-lit windows and pipes.
 for(const [f,side,name,big] of [[.071,-1,'COIL WORKS',1],[.215,1,'MILL 04',0],[.358,-1,'PORT 12',0],[.529,1,'ROLL SHOP',0],[.705,-1,'FOUNDRY',1],[.893,-1,'DEPOT 9',0]]){
 let s=f*LENGTH,W=big?78:58,D=big?88:66,H=big?29:23,c=shore(s,side,85,Math.hypot(W,D)*.5);if(!c)continue;let q=vq(s),inner=-side,rr=W*.25*Math.tan(.31);b.frame(concrete,c,q,0,1,0,W+5,2,D+4);b.frame(roof,c,q,0,H*.5+2,0,W,H,D);b.frame(dark,c,q,0,H+.7,0,W+1.5,3.2,D+1.8);
 for(const a of [-1,1]){b.frame(roof,c,q,a*W*.25,H+2.5+rr,0,W*.55,.65,D+2.1,qZ(-a*.31));b.frame(steel,c,q,a*2.5,H+8+rr,0,.83,3.4,D*.78);b.frame(glass,c,q,a*2.96,H+8.4+rr,0,.18,2.1,D*.73)}b.frame(dark,c,q,0,H+10.4+rr,0,7.6,1.2,D*.81);
 for(let z=-D*.46;z<D*.48;z+=mobile?12:9)for(const a of [-1,1]){b.frame(steel,c,q,a*(W*.5+.6),H*.54+2,z,.8,H+1.2,.83);b.frame(dark,c,q,a*(W*.5+.73),H*.72+2,z,1.05,3.4,7.2);b.frame(a===inner?warm:glass,c,q,a*(W*.5+1.24),H*.73+2,z,.13,1.7,5.6)}
 for(let j=-1;j<=1;j++){let z=j*D*.27,x=inner*(W*.5+.7);b.frame(trim,c,q,x,6.95,z,.9,10.1,9.8);b.frame(steel,c,q,x+inner*.5,6.5,z,.18,8.9,8.5);for(let i=0;i<5;i++)b.frame(dark,c,q,x+inner*.64,3.5+i*1.37,z,.08,.14,8.2);b.frame(warm,c,q,x+inner*.65,12.35,z,.21,.28,7.25);for(const a of [-1,1])b.frame(yellow,c,q,x+inner*2.6,1.65,z+a*5.4,.38,3.25,.38)}
 for(const a of [-1,1]){let p=at(c,q,a*W*.34,H+5,D*.23);b.add('tube',steel,p.clone().add(V(0,12.6,0)),V(6.3,25.2,6.3));for(let y of [3.5,13.5,23.9])b.add('tube',dark,p.clone().add(V(0,y,0)),V(6.9,1.08,6.9));b.add('tube',red,p.clone().add(V(0,24.8,0)),V(7.1,3,7.1));b.add('tube',coal,p.clone().add(V(0,26.45,0)),V(5.7,.18,5.7));if(a===inner)stacks.push(p.clone().add(V(0,27.1,0)))}boards.push({name,p:at(c,q,inner*(W*.5+1.44),H-3.2,0),q:q.clone().multiply(qY(inner*Math.PI/2)),w:24,h:6})}
 // Foundry stacks; hot vents around the base and gas crosspipes.
 for(const f of [.177,.638,.801]){let s=f*LENGTH,c=shore(s,f===.638?1:-1,89,37);if(!c)continue;let q=vq(s);for(const a of [-1,1]){let p=at(c,q,a*17,0,0);b.add('tube',dark,p.clone().add(V(0,2.1,0)),V(25,4.2,25));b.add('taper',steel,p.clone().add(V(0,10.4,0)),V(21,14,21));b.add('lower',roof,p.clone().add(V(0,26.7,0)),V(20,18,20),qX(Math.PI));b.add('tube',gun,p.clone().add(V(0,38.8,0)),V(16.2,10,16.2));b.add('tube',red,p.clone().add(V(0,43.8,0)),V(19,3.9,19));b.add(mobile?'smallCollar':'collar',steel,p.clone().add(V(0,46.1,0)),V(8.8,8.8,5),qX(Math.PI/2));b.add('tube',coal,p.clone().add(V(0,45.3,0)),V(16.5,.2,16.5));for(let j=0;j<10;j++){let a=j*TAU/10,p2=p.clone().add(V(Math.cos(a)*10.2,10.9,Math.sin(a)*10.2));b.box(trim,p2,2.9,7.6,.38,qY(Math.PI/2-a));b.box(warm,p2.clone().add(V(Math.cos(a)*.2,0,Math.sin(a)*.2)),2.25,6.9,.18,qY(Math.PI/2-a))}if(a===1)stacks.push(p.clone().add(V(0,47,0)))}b.beam(steel,at(c,q,-17,24,0),at(c,q,17,24,0),3.4,3.4,'tube');b.frame(dark,c,q,0,16,0,44,1.05,4.6);for(const a of [-1,1])b.frame(yellow,c,q,0,17.28,a*2.24,44,.13,.15)}
 // High cracker columns and huge sinter halls.
 for(const [f,side] of [[.126,-1],[.284,1],[.397,1],[.445,-1],[.590,1],[.844,-1],[.974,1]]){let s=f*LENGTH,c=shore(s,side,95,34);if(!c)continue;let q=vq(s),H=95+r()*41;for(const a of [-1,1]){let p=at(c,q,a*14,0,0),h=H*(a===1?.78:1);b.add('tube',dark,p.clone().add(V(0,2,0)),V(18,4,18));b.add('taper',steel,p.clone().add(V(0,h*.5+3,0)),V(11.8,h,11.8));for(const t of [.17,.38,.61,.82]){let y=h*t+3;b.add('tube',gun,p.clone().add(V(0,y,0)),V(14.6,1.2,14.6));if(!mobile)b.add('smallHoop',yellow,p.clone().add(V(0,y+1.05,0)),V(7.2,7.2,7.2),qX(Math.PI/2))}b.add('tube',red,p.clone().add(V(0,h+1,0)),V(12.2,4.5,12.2));b.add('tube',coal,p.clone().add(V(0,h+3.3,0)),V(10.3,.22,10.3));b.add('tube',warm,p.clone().add(V(0,h+3.7,0)),V(8.5,.16,8.5));b.box(gun,at(p,q,a*6.3,h*.5,0),.7,h,.7,q);if(a<0)stacks.push(p.clone().add(V(0,h+4.3,0)))}for(const y of [H*.34,H*.61]){b.beam(steel,at(c,q,-14,y,0),at(c,q,14,y,0),2.5,2.5,'tube');b.frame(gun,c,q,0,y-2.4,0,27,.85,5.2);b.frame(yellow,c,q,0,y-1,2.5,27,.16,.16)}}
 for(const [x,z,angle] of [[739,231,0],[-725,-249,Math.PI],[610,851,Math.PI*.5]]){let c=V(x,-4,z),q=qY(angle);if(near(x,z)<121)continue;b.frame(concrete,c,q,0,1.1,0,109,2.2,136);b.frame(roof,c,q,0,29.2,0,99,54,128);for(const a of [-1,1]){b.frame(gun,c,q,a*50.1,27,0,2.2,56,130);b.frame(glass,c,q,a*51.4,42,0,.5,7.3,121);b.frame(warm,c,q,a*51.8,42,0,.3,1.2,121);for(let j=-2;j<=2;j++){b.frame(steel,c,q,a*52,26,j*25,1.5,53.7,1.8);b.frame(yellow,c,q,a*52.6,5,j*25,.45,8,.5)}}for(let j=-1;j<=1;j++){b.frame(roof,c,q,j*31.5,58.8,0,34,1.6,128,qZ(.23));b.frame(steel,c,q,j*31.5+12.3,60.7,0,.8,6.4,128);b.frame(glass,c,q,j*31.5+12.9,62.3,0,.24,2.7,128)}for(const a of [-1,1]){let p=at(c,q,a*31,0,-40),h=a===1?116:99;b.add('tube',dark,p.clone().add(V(0,62,0)),V(25,14,25));b.add('taper',steel,p.clone().add(V(0,82,0)),V(23,30,23));b.add('tube',gun,p.clone().add(V(0,93,0)),V(17.5,10,17.5));b.add('tube',red,p.clone().add(V(0,h-8,0)),V(11,14,11));b.add('tube',coal,p.clone().add(V(0,h,0)),V(12,.7,12));for(let j=0;j<3;j++)b.add('tube',dark,p.clone().add(V(0,73+j*9,0)),V(24.3,1.5,24.3));stacks.push(p.clone().add(V(0,h+1.4,0)))}b.beam(steel,at(c,q,-31,83,-40),at(c,q,31,83,-40),5,5,'tube');b.frame(gun,c,q,0,75,-40,63,1.15,8.2);b.frame(yellow,c,q,0,76.7,-44,63,.3,.3);
 // Front and back walls are operational loading facades, not featureless
 // blocks: real structural vertical seams, dock doorways and service catwalk.
 for(const side of [-1,1]){
  const z=side*64.4;
  b.frame(trim,c,q,0,40.4,z,93,5.4,.85);
  b.frame(glass,c,q,0,40.6,z+side*.48,91,2.9,.16);
  b.frame(warm,c,q,0,38.95,z+side*.59,88,.22,.18);
  for(const x of [-40,-20,0,20,40]){
   b.frame(steel,c,q,x,27.4,z+side*.76,1.4,53.8,1.8);
   b.frame(dark,c,q,x,40.6,z+side*1.14,1.8,5.4,.35);
  }
  b.frame(gun,c,q,0,25.9,z+side*1.1,95,1.1,3.1);
  b.frame(yellow,c,q,0,27.1,z+side*2.57,94,.19,.16);
  for(const x of [-29,0,29]){
   b.frame(trim,c,q,x,6.0,z+.65*side,13.1,10.7,.72);
   b.frame(steel,c,q,x,5.7,z+side*1.1,11.9,9.2,.19);
   b.frame(yellow,c,q,x,11.0,z+side*1.27,13.6,.4,.46);
   b.frame(warm,c,q,x,12.1,z+side*1.29,7.4,.26,.3);
  }
 }
 }
 // FURNACE BENDS: purpose-built charging and hot-blast works. At the
 // high approach to the canal there are now sizeable real industrial
 // process structures on both sides, rather than only the elevated roadway.
 // The left facility is founded on a piled canal-side pier, right is a
 // shore-side blast furnace charging tower with an inclined feed conveyor.
 {
  const f=.239,s=f*LENGTH,c=shore(s,1,70,32);
  if(c){
   const q=vq(s),W=28,D=31,H=110;
   // Broad concrete base, sheltered furnace hearth and large actual vessel.
   b.frame(concrete,c,q,0,1.1,0,W+3,2.2,D+3);
   b.add('tube',dark,c.clone().add(V(0,9,0)),V(24,16,24));
   b.add('taper',steel,c.clone().add(V(0,31,0)),V(23,31,23));
   b.add('tube',gun,c.clone().add(V(0,55.3,0)),V(19,18,19));
   b.add('tube',red,c.clone().add(V(0,63.0,0)),V(20.2,2.4,20.2));
   b.add('tube',warm,c.clone().add(V(0,63.1,0)),V(20.55,.30,20.55));
   b.add('lower',roof,c.clone().add(V(0,71.6,0)),V(24,17,24));
   b.add('tube',red,c.clone().add(V(0,82.2,0)),V(22.6,5.7,22.6));
   b.add('tube',dark,c.clone().add(V(0,87.5,0)),V(20.8,5,20.8));
   // Inverted charging hopper, its steel feed-lock and pressure throat.
   b.add('lower',roof,c.clone().add(V(0,94.6,0)),V(26,15.5,26));
   b.add('tube',gun,c.clone().add(V(0,105,0)),V(25.0,9.5,25.0));
   b.add('dish',steel,c.clone().add(V(0,H,0)),V(27,4.2,27));
   b.add('tube',red,c.clone().add(V(0,H+3.2,0)),V(10,5.8,10));
   b.add('tube',coal,c.clone().add(V(0,H+6.4,0)),V(10.2,.55,10.2));
   // Four load-bearing lattice uprights and three process catwalk levels.
   for(const x of [-13,13])for(const z of [-12.5,12.5]){
    const base=at(c,q,x,1.8,z),top=at(c,q,x*.82,H-3.6,z*.84);
    b.beam(gun,base,top,2.15,2.2);b.box(concrete,base,5.1,3.2,5.0,q);
    for(const y of [24,54,84,102])b.frame(steel,c,q,x*.91,y,z*.90,3.1,.9,3.3);
   }
   for(const y of [30,60,86]){
    for(const a of [-1,1]){
     b.beam(steel,at(c,q,a*12.2,y-19,-11.7),at(c,q,a*11.6,y+6.6,11.1),.85,1.1);
     b.frame(gun,c,q,a*11.8,y,0,3.25,.95,25.0);
     b.frame(yellow,c,q,a*13.45,y+1.2,0,.16,.18,25.2);
     b.frame(gun,c,q,0,y,a*11.8,25.1,.95,3.4);
     b.frame(yellow,c,q,0,y+1.2,a*13.45,25.1,.18,.16);
    }
   }
   // Blast duct routes are plainly visible at bridge height: 90-degree
   // risers with reinforced joints and restrained hot process collars.
   for(const x of [-1,1]){
    const p=at(c,q,x*8.2,55,0),v=at(c,q,x*16.1,55,0),top=at(c,q,x*16.1,77.5,0);
    b.beam(steel,p,v,3.10,3.10,'tube');
    b.beam(gun,v,top,3.0,3.0,'tube');
    b.add('tube',red,at(c,q,x*16.1,62,0),V(3.65,2,3.65));
    b.beam(steel,top,at(c,q,x*7.8,77.5,0),3.05,3.05,'tube');
    b.frame(warm,c,q,x*12.85,60.3,11.65,.18,.31,5.7);
   }
   // Enclosed skip-hoist incline loads the tower from a visible storage
   // hopper; heavy truss supports hold the sloping conveyor, not magic beams.
   const bottom=at(c,q,0,13,32),head=at(c,q,0,96,12.7);
   b.beam(gun,bottom,head,6.8,4.9);
   b.beam(roof,bottom.clone().add(V(0,1.8,0)),head.clone().add(V(0,1.8,0)),6.1,1.45);
   for(const a of [-1,1]){
    const r0=at(c,q,a*3.35,13,32),r1=at(c,q,a*3.35,96,12.7);
    b.beam(yellow,r0,r1,.24,.24);
    for(let t of [.26,.60,.87]){
     const p=r0.clone().lerp(r1,t),base=V(p.x,-3.2,p.z);b.beam(steel,base,p,1.4,1.4);
    }
   }
   b.frame(roof,c,q,0,7.5,32,17.1,13.5,15.5);
   b.frame(gun,c,q,0,14.6,32,17.9,1.4,16.1);
   // Rail-mounted ore hoppers and raw feed piles establish actual ground
   // operations beneath the high race deck; geometry kept coarse for mobile.
   for(const x of [-8,8]){
    b.frame(dark,c,q,x,.20,23,.18,.2,30.4);
    b.add('spire',coal,at(c,q,x,3.5,21),V(13.5,7,13.5),q);
   }
   sectorBoards.push({name:'FURNACE 12',p:at(c,q,0,88.9,14.85),q:q.clone(),w:22,h:4.5});
  }
 }
 {
  const f=.238,s=f*LENGTH,c=site(s,-1,65,26);
  if(c){
   const q=vq(s),waterBank=c.x>L&&c.x<R,base=waterBank?-12.2:-4,deck=waterBank?10:6;
   c.y=base;
   // Steel piled wharf base, inspection access and high-level exchanger deck.
   b.frame(concrete,c,q,0,deck-.65,0,30.2,2.2,41.8);
   b.frame(gun,c,q,0,deck+1,0,29,1.2,40.5);
   for(const x of [-12,12])for(const z of [-17,17]){
    const p=at(c,q,x,deck-.2,z),foot=V(p.x,waterBank?-19:-4,p.z);
    b.beam(concrete,foot,p,2.5,2.5);
   }
   const bottom=60-base,top=96-base;
   // Two large visible banks of finned heat exchangers elevated to the
   // road's level. Cooling fins are real rectangular plates; the outer frame
   // and circular hot-blast header visibly connect to the main pipe manifold.
   for(const x of [-7.4,7.4]){
    const center=at(c,q,x,bottom+13,0);
    b.frame(gun,c,q,x,bottom+13,0,11.0,27,29.4);
    b.frame(dark,c,q,x,bottom+13,0,11.4,28.8,30.0);
    b.frame(roof,c,q,x,bottom+13,0,11.6,24.5,28.9);
    // 9 broad fins (mobile) or 14 narrower fins (desktop) carry texture and
    // silhouette without paying for hundreds of small pipe sections.
    const n=mobile?9:14;
    for(let j=0;j<n;j++){
     const y=bottom+1.8+j*24.5/(n-1);
     b.frame(steel,c,q,x,y,0,13.0,.56,30.6);
     if(j%3===0)b.frame(gun,c,q,x,y+.43,0,13.5,.25,31.2);
    }
    b.frame(roof,c,q,x,bottom+27.8,0,13.5,2.4,31.2);
    for(const z of [-15,15]){
     const a=at(c,q,x,bottom+15,z),b2=at(c,q,x,bottom+15,z+Math.sign(z)*4.3);
     b.beam(steel,a,b2,5.8,5.8,'tube');
     b.add('tube',red,b2,V(6.5,.75,6.5),q.clone().multiply(qX(Math.PI/2)));
     b.frame(warm,c,q,x,bottom+5.2,z,.98,.28,.23);
    }
   }
   // The massive trussed pedestal transfers exchanger load into pier piles.
   for(const x of [-12,12])for(const z of [-15.5,15.5]){
    const b0=at(c,q,x,deck+1.7,z),t=at(c,q,x,bottom-1.8,z);
    b.beam(gun,b0,t,2.1,2.1);
    b.beam(steel,b0.clone().add(V(0,13,0)),at(c,q,-x,bottom-3.0,z),.82,.82);
   }
   b.frame(gun,c,q,0,bottom-1.6,0,30.4,2.1,34);
   for(const x of [-7.4,7.4]){
    const header=at(c,q,x,bottom+14.8,16.1),joint=at(c,q,x,bottom+14.8,19.0),lower=at(c,q,x,bottom+1.0,19.0);
    b.beam(steel,header,joint,2.2,2.2,'tube');b.beam(gun,joint,lower,2.15,2.15,'tube');
    b.add('tube',red,at(c,q,x,bottom+9.4,19.0),V(2.75,.7,2.75));
   }
   b.frame(yellow,c,q,0,bottom+.05,-16.4,29.5,.18,.19);
   b.frame(roof,c,q,0,bottom+3.1,13.1,5.6,5.4,6.8);
   b.frame(glass,c,q,0,bottom+4.5,16.6,4.7,1.9,.19);
   b.frame(warm,c,q,0,bottom+2.9,16.74,4.4,.26,.21);
   // Long elevated common duct connecting both exchangers, complete with
   // headers and two return pipes down to the process floor.
   for(const x of [-1,1]){
    const p=at(c,q,x*7.4,bottom+25.8,-10.5),r0=at(c,q,x*7.4,bottom+33.0,-10.5);
    b.beam(steel,p,r0,3.25,3.25,'tube');b.add('tube',red,r0,V(3.85,.75,3.85));
   }
   b.beam(gun,at(c,q,-7.4,bottom+33.0,-10.5),at(c,q,7.4,bottom+33.0,-10.5),3.4,3.4,'tube');
   sectorBoards.push({name:'HOT BLAST 2',p:at(c,q,0,bottom+6.3,16.9),q:q.clone(),w:13.7,h:2.9});
  }
 }
 // RETURN WORKS: a genuine steel coil loadout facility, completely
 // different from the freight container racks on the signature harbour.
 // The roll geometry is an actual hollow annular cylinder, so coiled steel
 // reads immediately in the close race view and in the ground stockyard.
 const coilSize=128,coilPixels=new Uint8Array(coilSize*coilSize*4),coilRnd=random(41829);
 for(let y=0;y<coilSize;y++)for(let x=0;x<coilSize;x++){
  const u=(x+.5)/coilSize-.5,v=(y+.5)/coilSize-.5,r0=Math.hypot(u,v),
   seam=Math.abs(Math.sin(r0*TAU*66)),base=166+seam*31+(coilRnd()-.5)*9,i=(y*coilSize+x)*4;
  coilPixels[i]=base;coilPixels[i+1]=Math.min(255,base+6);coilPixels[i+2]=Math.min(255,base+10);coilPixels[i+3]=255;
 }
 const coilMetal=mater(0xb7c7d2,.66,.40,{map:texture(coilSize,coilSize,coilPixels,false)});
 b.fact.coil=()=>{
  const n=mobile?10:16,pos=[],idx=[],uv=[];
  for(const z of [-.5,.5])for(const rad of [.5,.195])for(let i=0;i<n;i++){
   const a=i*TAU/n,x=Math.cos(a)*rad,y=Math.sin(a)*rad;pos.push(x,y,z);uv.push(.5+x,.5+y);
  }
  for(let i=0;i<n;i++){
   const j=(i+1)%n;
   idx.push(i,j,n+i,j,n+j,n+i,2*n+i,3*n+i,2*n+j,2*n+j,3*n+i,3*n+j,
    i,2*n+i,j,j,2*n+i,2*n+j,n+i,n+j,3*n+i,n+j,3*n+j,3*n+i);
  }
  // Reverse the authored interior-first face winding so the outer shell
  // and annular front/back faces remain visible under WebGL front-face culling.
  for(let i=0;i<idx.length;i+=3){const t=idx[i+1];idx[i+1]=idx[i+2];idx[i+2]=t;}
  const g=new THREE.BufferGeometry;g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return g;
 };
 {
  const f=.960,s=f*LENGTH,c=shore(s,-1,67,32);
  if(c){
   const q=vq(s),deck=32,W=39,D=52;
   // Open two-level steel stockyard with genuinely load-bearing rack frame.
   b.frame(concrete,c,q,0,.9,0,W+2.5,1.8,D+2.2);
   b.frame(gun,c,q,0,deck-.9,0,W,2.0,D);
   b.frame(roof,c,q,0,deck+.4,0,W+.65,.75,D+.8);
   for(const x of [-16,16])for(const z of [-20,0,20]){
    const p=at(c,q,x,1.6,z),top=at(c,q,x,deck-2.1,z);
    b.beam(gun,p,top,2.1,2.1);b.box(concrete,p,4.6,3.2,4.8,q);
    b.beam(steel,p.clone().add(V(0,8,0)),at(c,q,-x,deck-2.7,z),.68,.90);
   }
   for(const x of [-16,16]){
    b.frame(steel,c,q,x,deck-4.5,0,1.3,1.3,D);
    b.frame(yellow,c,q,x,deck+.95,0,.18,.19,D-3);
    b.frame(gun,c,q,x,deck+1.8,0,.19,.15,D-3);
   }
   // Distinct large rows of rolled strip on real dark cradle beds.
   for(const x of [-11,11])for(const z of [-16,-5,6,17]){
    const p=at(c,q,x,deck+3.5,z),rot=q.clone();
    b.frame(dark,c,q,x,deck+1.3,z,8.0,1.3,8.7);
    b.add('coil',coilMetal,p,V(5.6,5.6,4.8),rot);
    b.frame(yellow,c,q,x,deck+.95,z-4.3,7.3,.14,.17);
   }
   // Upper coil storage bay with a second row and a heavy exposed hoist
   // gantry across the center aisle. No duplicated container transfer rack.
   for(const x of [-13,13]){
    b.frame(gun,c,q,x,deck+11.5,0,8,1.25,D-3);
    for(const z of [-13,11])b.add('coil',coilMetal,at(c,q,x,deck+15,z),V(6.1,6.1,4.8),q);
    for(const z of [-19,0,19])b.beam(steel,at(c,q,x,deck,z),at(c,q,x*.91,deck+22,z),1.35,1.35);
    b.frame(gun,c,q,x*.94,deck+22,0,1.8,1.6,D-1);
   }
   const craneY=deck+25;
   for(const z of [-18,18]){
    b.frame(gun,c,q,0,craneY,z,29.1,1.9,2.6);
    b.frame(steel,c,q,0,craneY+3,z,29.1,1.2,2.5);
    for(let x=-12;x<12;x+=6)b.beam(yellow,at(c,q,x,craneY+.95,z),at(c,q,x+6,craneY+3,z),.40,.56);
   }
   b.frame(yellow,c,q,0,craneY-1.45,0,9.1,1.15,8.5);
   for(const x of [-2.3,2.3])b.beam(dark,at(c,q,x,craneY-2,0),at(c,q,x,deck+14.1,0),.085,.085);
   b.add('coil',coilMetal,at(c,q,0,deck+10.8,0),V(6.6,6.6,5.4),q);
   b.frame(warm,c,q,0,craneY-2.2,0,6.7,.22,.26);
   // Ground winding and outbound stockyard: actual coils on a flatbed rail
   // spur alongside the raised facility, not empty painted concrete.
   const trackX=-20.0;
   b.frame(dark,c,q,trackX,.13,5,6.1,.22,68);
   for(const x of [-1,1])b.frame(steel,c,q,trackX+x*1.4,.37,5,.17,.15,67.5);
   for(let z=-25;z<37;z+=mobile?10:6)b.frame(gun,c,q,trackX,.20,z,3.7,.23,.55);
   for(const z of [-18,-4,10]){
    const p=at(c,q,trackX,1.35,z);b.frame(gun,p,q,0,0,0,4.7,.92,12.1);
    for(const a of [-1,1])for(const dz of [-3.15,3.15])b.add('tube',coal,at(p,q,a*1.7,-.52,dz),V(1.65,.66,1.65),q.clone().multiply(qZ(Math.PI/2)));
    b.add('coil',coilMetal,at(p,q,0,2.6,0),V(4.2,4.2,4.0),q);
   }
   for(const x of [-8,8])for(const z of [-12,0,12]){
    b.frame(dark,c,q,x,.38,z,7.7,.65,9.4);b.add('coil',coilMetal,at(c,q,x,3.0,z),V(5.0,5.0,4.2),q);
   }
   sectorBoards.push({name:'COIL RETURN 9',p:at(c,q,0,craneY+4.8,19.1),q:q.clone(),w:22,h:4.3});
  }
 }
 // Close processing cells: elevated inspection galleries and compact separators.
 for(const [f,side,type] of [[.120,-1,'receiving'],[.217,1,'gas'],[.339,-1,'receiving'],[.374,-1,'gas'],[.431,-1,'finishing'],[.479,-1,'receiving'],[.633,-1,'gas'],[.694,-1,'finishing'],[.847,1,'gas'],[.891,-1,'receiving'],[.938,-1,'finishing']]){
  let s=f*LENGTH,g=sample(s,{}),c=shore(s,side,51,30);if(!c)continue;let q=vq(s),inner=-side,H=Math.min(78,Math.max(43,g.y+10));
  if(type==='gas'){b.frame(concrete,c,q,0,.5,0,31,1,46);for(const z of [-13,13]){let p=at(c,q,0,0,z),h=H*(z>0?.82:1);b.add('tube',dark,p.clone().add(V(0,2.5,0)),V(19,5,19));b.add('tube',roof,p.clone().add(V(0,h*.49+3,0)),V(16.3,h*.87,16.3),q);b.add('dish',steel,p.clone().add(V(0,h*.94+3,0)),V(16.7,h*.09,16.7),q);b.add('tube',gun,p.clone().add(V(0,h+1,0)),V(7.5,5.2,7.5),q);for(const t of [.28,.58,.85]){b.add('tube',dark,p.clone().add(V(0,h*t,0)),V(18.2,1.28,18.2),q);if(!mobile)b.add('smallHoop',yellow,p.clone().add(V(0,h*t+1.05,0)),V(9,9,9),qX(Math.PI/2))}let a=at(p,q,inner*8.7,0,0);b.box(steel,a.clone().add(V(0,h*.43,0)),.55,h*.83,.75,q);for(let y=9;y<h;y+=14)b.box(yellow,a.clone().add(V(0,y,0)),1,.18,2.8,q)}b.beam(steel,at(c,q,0,H*.73,-13),at(c,q,0,H*.73,13),2.65,2.65,'tube');b.frame(dark,c,q,inner*8.1,H*.57,0,4.8,1.25,43);b.frame(yellow,c,q,inner*10.6,H*.57+1.6,0,.14,.14,43);b.frame(warm,c,q,inner*10.8,H*.57-.14,0,.10,.15,13.3)}
  else{let W=28,D=46;b.frame(concrete,c,q,0,.7,0,W+2.2,1.4,D+1.5);b.frame(type==='finishing'?gun:roof,c,q,0,H*.45+1.3,0,W,H*.9,D);b.frame(steel,c,q,0,H*.9+2,0,W+1.7,2.3,D+2);for(const a of [-1,1]){b.frame(roof,c,q,a*7,H*.9+4.5,0,15.6,.74,D+1.1,qZ(-a*.26));b.frame(steel,c,q,a*3,H*.9+8.5,-9,2.8,7.1,7.2)}b.frame(glass,c,q,inner*(W*.5+.34),H*.73,0,.44,5.4,D-5);b.frame(warm,c,q,inner*(W*.5+.6),H*.705,0,.18,.31,D-6);for(let z=-19;z<=19;z+=mobile?12:9.6){b.frame(steel,c,q,inner*(W*.5+.8),H*.47,z,1.3,H*.9,.72);b.frame(gun,c,q,inner*(W*.5+1),H*.74,z,.56,5.8,.95);b.frame(yellow,c,q,inner*(W*.5+.95),H*.67,z,.52,.15,2.4)}let y=Math.min(g.y+1.2,H*.58);b.frame(dark,c,q,inner*(W*.5+1.7),y,0,3.3,1.1,D-4);b.frame(yellow,c,q,inner*(W*.5+3.4),y+1.2,0,.18,.18,D-4);for(const z of [-17,0,17]){b.frame(steel,c,q,inner*(W*.5+3.2),y+.60,z,.21,1.4,.21);b.frame(warm,c,q,inner*(W*.5+1.2),y+4.7,z,.17,.26,4.9)}b.frame(gun,c,q,-inner*7,H*.93+5.4,12,4.1,13.5,4.2);b.frame(red,c,q,-inner*7,H*.93+12.1,12,4.6,1.6,4.7)}
 }
 // Foreground transfer terminal with visible load-handling engineering.
 // The flagship on the preview bend sits at race-deck height, rather than
 // spreading tiny cargo across the empty far-away ground. Two complementary
 // areas (gantry and open freight rack) flank the bend.
 for(const [f,side,kind] of [[.407,-1,0],[.422,1,1],[.885,-1,1]]){
  const s=f*LENGTH,g=sample(s,{}),c=shore(s,side,48,20);if(!c)continue;
  const q=vq(s),inner=-side,deck=Math.max(16,g.y-10);
  // Reinforced elevated steel service deck; structural bracing runs to the quay.
  b.frame(concrete,c,q,0,1,0,27,2,37);
  b.frame(gun,c,q,0,deck-.8,0,26,2.2,36);
  b.frame(roof,c,q,0,deck+.55,0,26.3,.7,36.4);
  for(const a of [-1,1])for(const z of [-13,13]){
   const bot=at(c,q,a*9,1,z),top=at(c,q,a*9,deck-1,z);
   b.beam(dark,bot,top,2.2,2.2);b.box(concrete,bot,4.4,3.3,4.4,q);
   b.beam(steel,at(c,q,a*9,deck*.39,z),at(c,q,-a*8,deck-.8,z),.64,.64);
  }
  for(const a of [-1,1]){
   b.frame(yellow,c,q,a*12.9,deck+.8,0,.19,.16,35);
   for(let z=-15;z<=15;z+=7.5)b.frame(steel,c,q,a*12.7,deck+1.1,z,.2,1.7,.2);
   b.frame(gun,c,q,a*12.7,deck+1.9,0,.16,.17,34.2);
  }
  // This isn't a table floating over the quay: these supports form a real
  // raised logistics building with a ground-level maintenance shed, elevator
  // head-house, structural mezzanine and diagonally braced longitudinal bays.
  const mid=deck*.47;
  b.frame(roof,c,q,side*3.8,mid*.48,0,15.4,mid*.95,23);
  b.frame(gun,c,q,side*3.8,mid+.32,0,16.1,.96,24);
  for(const z of [-7,7]){
   b.frame(trim,c,q,-side*4.25,mid*.42,z,.85,mid*.76,7.2);
   b.frame(steel,c,q,-side*4.73,mid*.42,z,.18,mid*.67,6.65);
   b.frame(warm,c,q,-side*4.84,mid*.81,z,.19,.28,5.6);
  }
  for(const a of [-1,1]){
   b.beam(steel,at(c,q,a*9,1.8,-13),at(c,q,a*9,deck-1,13),.74,.92);
   b.beam(gun,at(c,q,a*9,deck-1,-13),at(c,q,a*9,deck-1,13),1.3,1.3);
   b.frame(dark,c,q,a*10,deck-6.0,0,2.1,1.15,30.4);
   for(const z of [-9,9])b.frame(warm,c,q,a*10.1,deck-5.2,z,.22,.24,5.1);
  }
  // Lift shaft and cage physically connect the ground and transfer level.
  const liftX=side*10, liftZ=-15;
  for(const a of [-1,1]){
   b.frame(gun,c,q,liftX+a*1.9,deck*.51,liftZ,.66,deck+2,.95);
   b.frame(yellow,c,q,liftX+a*2.4,deck*.55,liftZ,.18,deck+2.1,.26);
  }
  b.frame(steel,c,q,liftX,deck+2.2,liftZ,5.5,2.1,5.8);
  b.frame(glass,c,q,liftX,deck*.73,liftZ,4.5,4.8,4.7);
  b.frame(gun,c,q,liftX,deck*.73-2.55,liftZ,5.1,.55,5.2);
  b.frame(warm,c,q,liftX,deck+3.35,liftZ,2.8,.19,.28);
  if(kind===0){
   // Hopper carcass, handling frame, corrugated rear bulkhead, twin high pipes.
   b.frame(roof,c,q,side*5.75,deck+8,-7,12,14.5,19);
   b.frame(steel,c,q,side*5.75,deck+15.7,-7,12.6,.9,20.1);
   b.frame(glass,c,q,-side*.45,deck+12.2,-7,.25,2.4,16.5);
   for(let z=-15;z<=0;z+=5){b.frame(dark,c,q,-side*.7,deck+7.8,z,.7,14.5,.86);b.frame(warm,c,q,-side*.95,deck+10,z,.18,.24,2.6)}
   // Slender high pressure pipe coils and flanged risers read against the sky.
   for(const z of [-12,-3]){
    let p=at(c,q,side*8,deck+14,z),h=z===-12?17:13;
    b.add('tube',steel,p.clone().add(V(0,h*.5,0)),V(4.1,h,4.1));
    for(const y of [2.2,h*.58,h-1])b.add('tube',gun,p.clone().add(V(0,y,0)),V(4.8,.55,4.8));
    b.add('tube',red,p.clone().add(V(0,h+.3,0)),V(4.2,1.2,4.2));
   }
   // Substantial rail-mounted portal crane rises above the chase horizon.
   // Cross-braced lattice bridge with actual trolley travel and taut cables.
   const H=26,gantryZ=8.4,span=22;
   for(const z of [2,14])for(const a of [-1,1]){
    b.frame(gun,c,q,a*10.4,deck+H*.48,z,2.2,H,2.2);
    b.frame(yellow,c,q,a*10.4,deck+H*.24,z,2.35,2.3,2.35);
    b.frame(steel,c,q,a*10.4,deck+H,z,3.0,2.2,2.8);
    b.beam(steel,at(c,q,a*10.4,deck+4.4,z),at(c,q,a*6.7,deck+H-2,z),.70,.92);
   }
   for(const a of [-1,1]){
    b.beam(gun,at(c,q,a*10.4,deck+H-.8,1.2),at(c,q,a*10.4,deck+H-.8,15.1),1.7,2.1);
    b.beam(steel,at(c,q,a*10.4,deck+5.8,2),at(c,q,a*10.4,deck+H-2,14),.72,.92);
   }
   b.frame(gun,c,q,0,deck+H,gantryZ,span,2.2,3.4);
   b.frame(steel,c,q,0,deck+H+3.25,gantryZ,span,1.45,3.1);
   for(let j=0;j<5;j++){let x=-10+4*j;b.beam(yellow,at(c,q,x,deck+H+1,gantryZ),at(c,q,x+4,deck+H+3.25,gantryZ),.46,.62)}
   b.frame(glass,c,q,side*8.8,deck+H-2.45,gantryZ,3.5,3.4,4.5);
   b.frame(yellow,c,q,side*8.8,deck+H-4.25,gantryZ,4.1,.55,5.2);
   b.frame(warm,c,q,0,deck+H-1.28,gantryZ,10.4,.22,.25);
   // The trolley route runs across the portal; load remains comfortably above
   // the deck and away from the rack. Its geometry is dynamically instanced.
   localHoists.push({p:at(c,q,0,deck+H-2.5,gantryZ),q:q.clone(),axis:V(1,0,0).applyQuaternion(q),range:5.3,phase:1.4,drop:13.9,scale:.85,color:0xa65d4b});
   boards.push({name:'TRANSFER 08',p:at(c,q,0,deck+H+4.7,gantryZ+1.75),q:q.clone(),w:15,h:3.2});
  }else{
   // Elevated stacked container yard with real ribbing, handling gantry and
   // dock-lane paint. Tapered servicing tank behind gives a distinct skyline.
   // Two stacked loading rows with a real central crane aisle. Leave a
   // handling route between containers, rather than solid decorative cubes.
   for(const x of [-1,1])for(let z=-1;z<=1;z++){
    let n=(x+z+2)%3===0?3:2;
    for(let k=0;k<n;k++)crate(at(c,q,x*7.6,deck+2.4+3.02*k,z*10.7),q,9.25,4.25,2.85);
   }
   const H=19.3;
   for(const a of [-1,1]){
    b.frame(gun,c,q,a*11,deck+H*.48,-12,1.65,H,1.65);
    b.frame(yellow,c,q,a*11,deck+H*.48,14,1.65,H,1.65);
    b.beam(steel,at(c,q,a*11,deck+3,-12),at(c,q,a*11,deck+H-1,14),.67,.79);
    b.beam(gun,at(c,q,a*11,deck+H-.75,-12),at(c,q,a*11,deck+H-.75,14),2.0,2.1);
   }
   for(const z of [-12,14]){
    b.frame(gun,c,q,0,deck+H,z,23.2,2.1,2.7);
    b.frame(steel,c,q,0,deck+H+2.8,z,23.2,1.05,2.25);
    for(let x=-10;x<9;x+=5)b.beam(yellow,at(c,q,x,deck+H+.9,z),at(c,q,x+5,deck+H+2.7,z),.32,.48);
   }
   b.frame(gun,c,q,0,deck+H-1.25,0,6.7,1.47,27.1);
   b.frame(warm,c,q,inner*10.2,deck+H-.85,14,.40,.35,1.6);
   // Ground rail spur and short intermodal train alongside the elevated yard.
   // The train and its steel rails establish real logistics scale and link the
   // previously isolated platform into the surrounding port.
   const trackX=side*19;
   b.frame(dark,c,q,trackX,.1,0,5.9,.20,72);
   for(const a of [-1,1])b.frame(steel,c,q,trackX+a*1.45,.32,0,.17,.16,72);
   for(let z=-31;z<=31;z+=mobile?9:5)b.frame(gun,c,q,trackX,.18,z,3.9,.21,.55);
   for(const z of [-22,-8,6]){
    const p=at(c,q,trackX,1.25,z);
    b.frame(gun,p,q,0,0,0,4.5,.86,12.4);
    for(const a of [-1,1])for(const d of [-3.25,3.25])b.add('tube',coal,at(p,q,a*1.72,-.55,d),V(1.6,.62,1.6),q.clone().multiply(qZ(Math.PI/2)));
    if(z===-22){
     b.frame(steel,p,q,0,1.8,1.3,3.8,2.9,8.6);
     b.frame(glass,p,q,0,2.5,-3.2,3.9,1.7,2.45);
     b.frame(yellow,p,q,0,1.0,-5.6,3.65,.40,.9);
     b.frame(warm,p,q,0,1.4,-6.0,1.7,.32,.25);
    }else crate(at(p,q,0,1.94,0),q,10.6,3.7,3.05);
   }
   if(f<.5)localHoists.push({p:at(c,q,0,deck+H-2.8,0),q:q.clone(),axis:V(0,0,1).applyQuaternion(q),range:8.2,phase:.3,drop:3.5,scale:.78,color:0x688d91});
   boards.push({name:'CARGO BAY 4',p:at(c,q,0,deck+H+4.55,14.8),q,w:15,h:2.8});
  }
 }
 // Working outboard conveyor guideways with moving freight carriers.
 const conveyors=[];
 for(const [f0,f1,side,d] of [[.113,.153,-1,31],[.349,.392,-1,29],[.425,.466,-1,29],[.673,.712,-1,31],[.872,.921,-1,30]]){let s0=f0*LENGTH,s1=f1*LENGTH,l=side*d,h=7.8,valid=true;for(let s=s0;s<=s1;s+=9){let p=cv(s,l,h);if((p.x>L-6&&p.x<R+6)||near(p.x,p.z)<HALF_WIDTH+16){valid=false;break}}if(!valid)continue;conveyors.push({s0,s1,l,h});for(let s=s0;s<s1-.6;s+=mobile?19:12){let e=Math.min(s+(mobile?19:12),s1);for(const a of [-1,1]){b.beam(gun,cv(s,l+a*2.36,h),cv(e,l+a*2.36,h),1,.86);b.beam(steel,cv(s,l+a*2.4,h+4.2),cv(e,l+a*2.4,h+4.2),.53,.54);b.beam(steel,cv(s,l+a*2.43,h),cv(e,l+a*2.43,h+4.25),.34,.36)}b.beam(roof,cv(s,l,h-.55),cv(e,l,h-.55),.57,4.95);b.beam(yellow,cv(s,l+2.86,h+.46),cv(e,l+2.86,h+.46),.12,.20);if(Math.floor((s-s0)/(mobile?19:12))%3===1){let q=vq(s),p=cv(s,l,h);for(const a of [-1,1]){let t=cv(s,l+a*2.55,h-.6),bt=V(t.x,-3.5,t.z);b.beam(gun,bt,t,1.45,1.45);b.box(concrete,bt.clone().add(V(0,1.1,0)),3.4,2.1,3.4,q);b.beam(steel,t.clone().add(V(0,-7,0)),p.clone().add(V(0,-.8,0)),.46,.52)}b.box(warm,cv(s,l,h+3.9),3.65,.17,.25,q)}}for(const s of [s0,s1]){let p=cv(s,l,h-.6),q=vq(s);b.frame(gun,p,q,0,1.4,0,7.3,5,9);b.frame(roof,p,q,0,4,0,7.7,.6,9.4);b.frame(glass,p,q,side*3.79,2.9,0,.12,2.1,6.9);b.frame(yellow,p,q,side*3.91,1.5,0,.2,.2,8.3)}}
 // Real 95m waterfront cranes, diagonal braced lattice booms and live hoists.
 const loads=localHoists.slice();let offshoreCount=0;
 for(const side of [-1,1]){let x=side===-1?L-22:R+22,dir=-side;for(const z0 of [-785,-360,82,495,907]){let z=z0+(side===1?40:0),placed=false;for(let i=0;i<12;i++){if(Math.min(near(x-5,z-13),near(x-5,z+13),near(x+5,z-13),near(x+5,z+13))>HALF_WIDTH+27){placed=true;break}z+=21}if(!placed)continue;let Y=-4,H=95,y=Y+H;
 for(const a of [-1,1])for(const d of [-1,1]){let p=V(x+a*5,Y+.3,z+d*13),t=V(x+a*3,y-2,z+d*10);b.beam(gun,p,t,3,3.2);b.box(concrete,p.clone().add(V(0,1.3,0)),6.5,2.6,6.5);for(let i=1;i<=3;i++)b.box(steel,V(p.x,Y+i*H*.235,p.z),3.6,1.2,3.6)}for(const a of [-1,1]){b.beam(steel,V(x+a*4,Y+7,z-13),V(x+a*3,Y+H*.5,z+10),1.4,1.8);b.beam(steel,V(x+a*4,Y+H*.5,z-10),V(x+a*3,y-3,z+10),1.4,1.8)}
 b.box(steel,V(x,y-1,z),15.1,5.8,31.3);let front=x+dir*150,back=x-dir*36;for(const dz of [-4.7,4.7]){b.beam(gun,V(back,y,z+dz),V(front,y,z+dz),2.5,2.5);b.beam(gun,V(back+dir*4,y+9.4,z+dz),V(front-dir*6,y+5.2,z+dz),1.8,1.8);let n=mobile?6:10;for(let i=0;i<n;i++)b.beam(steel,V(mix(back,front,i/n),y,z+dz),V(mix(back,front,(i+1)/n),y+mix(9,5,i/n),z+dz),.73,1.15)}
 for(let i=0;i<4;i++)b.box(roof,V(back+dir*i*4.4,y+2.1,z),3.8,4.2,12.6);b.beam(gun,V(x,y,z-1),V(x-dir*2.7,y+28,z-1),3,3);b.beam(steel,V(x-dir*2.7,y+27.2,z),V(front-dir*17,y+6,z),.52,.52);b.beam(steel,V(x-dir*2.7,y+27.2,z),V(back+dir*4,y+6,z),.52,.52);b.box(glass,V(x+dir*11,y-5,z+6.2),6.8,5.3,5.8);b.box(yellow,V(x+dir*11,y-8,z+6.2),7.5,.67,6.4);b.box(warm,V(front,y+2,z),.65,.55,4.2);
 let hx=x+dir*(48+r()*45),drop=31+r()*14;if(near(hx,z)<HALF_WIDTH+21)drop=9;if(offshoreCount<(mobile?1:3)&&drop>15){offshoreCount++;loads.push({p:V(hx,y-8,z),q:Q(),axis:V(1,0,0),range:Math.max(0,Math.min(15,near(hx,z)-HALF_WIDTH-24)),phase:r()*TAU,drop,scale:1,color:colors[offshoreCount%colors.length]})}else{b.box(yellow,V(hx,y-7,z),5.6,2.1,6.4);for(const dx of [-1.6,1.6])b.box(dark,V(hx+dx,y-8.1-drop*.5,z),.075,drop,.075);b.box(cargo,V(hx,y-8-drop-1.7,z),3.7,2.95,9.8,Q(),colors[Math.floor(r()*colors.length)])}
 }}
 // Genuine curving roofed sectors, with warm task lights, repeated trusses.
 const cover=mater(0x71848c,.40,.64,{side:THREE.DoubleSide,map:panelTexture('wall'),emissive:0x27333c,emissiveIntensity:.25}),walls=mater(0x596a73,.30,.71,{side:THREE.DoubleSide,map:panelTexture('wall'),emissive:0x202b32,emissiveIntensity:.32}),roofs=[],sides=[];
 for(const [f0,f1,name] of [[.032,.101,'COIL MILL / 7'],[.738,.813,'FOUNDRY / 12']]){let s0=f0*LENGTH,s1=f1*LENGTH,o=HALF_WIDTH+8.8,H=24;for(const a of [-1,1]){roofs.push(ribbon(s0,s1,a*o,H-4.6,a*4.4,H+1.9,10));sides.push(ribbon(s0+11,s1-9,a*o,-1.6,a*o,H-4.6,10));roofs.push(ribbon(s0,s1,a*o,-1.45,a*(HALF_WIDTH+1),-1.45,12))}
 for(let s=s0;s<s1;s+=mobile?18:12){let q=cq(s);for(const a of [-1,1]){b.box(steel,cv(s,a*o,9.4),1.5,21.5,1.8,q);b.box(dark,cv(s,a*(o-.9),17.6),.8,3.2,1.5,q.clone().multiply(qZ(a*.22)));b.beam(steel,cv(s,a*(o-.1),H-5.2),cv(s,a*4.3,H+1),1.1,1.8);b.beam(dark,cv(s,a*(o-.6),14.1),cv(s,a*(o-5.8),H-.9),.6,.95);b.box(warm,cv(s,a*(o-1.1),7.2,.72),.26,5.4,.22,q);b.box(white,cv(s,a*HALF_WIDTH*.55,H-.9),3.1,.22,4.7,q);b.box(warm,cv(s,a*(o-.6),15.4),.22,.28,mobile?9.5:7.5,q);b.box(trim,cv(s,a*(o-.15),4.8),.45,5.7,9,q);b.box(glass,cv(s,a*(o-.40),4.8),.1,4.5,8.25,q);if(!mobile)for(let j=0;j<3;j++)b.box(dark,cv(s,a*(o-.53),3.4+j*1.35),.09,.12,8.4,q)}b.box(steel,cv(s,0,H+1.7),9.2,.9,1.8,q);b.box(yellow,cv(s,0,H+.99),7.8,.18,.25,q)}boards.push({name,p:cv(s0-.2,0,17.6,1.2),q:cq(s0),w:HALF_WIDTH*2+1.3,h:4.2})}
 mesh(scene,join(roofs),cover);mesh(scene,join(sides),walls);signs(scene,boards);
 // Keep the signature cargo/mill signage atlas byte-for-byte stable; new
 // sector placards share a separate single-row atlas (one extra draw).
 signs(scene,sectorBoards);
 // Pressurized pipe-bridge gates clear all race lanes.
 for(const f of [.204,.582,.904]){let s=f*LENGTH,o=HALF_WIDTH+7.5,q=cq(s);for(const a of [-1,1]){b.box(dark,cv(s,a*o,10.8),2.35,26.1,5.2,q);b.box(steel,cv(s,a*(o-.55),14),1.25,13.2,4,q)}for(const d of [-2.4,2.4]){let h=23.8+(d>0?4.4:0);b.beam(red,cv(s,-o,h,d),cv(s,o,h,d),3.2,3.2,'tube');let n=mobile?4:6;for(let j=0;j<n;j++)b.ring(steel,cv(s,mix(-o+1.1,o-1.1,j/(n-1)),h,d),1.75,true,q.clone().multiply(qY(Math.PI/2)));b.box(warm,cv(s,0,h-1.72,d),9,.16,.18,q)}}
 // Static native batching is tuned for this actual harbour layout.
 // In the same six-chunk budget, representative CHASE/CLOSE frusta found
 // more visible triangle reduction by pooling steel structural boxes into
 // five compact spatial clusters and splitting the dark pipe and steel
 // collar pools into two each. The broad dark box pool is kept whole;
 // the long quay cap would otherwise inflate a nominally local cluster.
 // No instance transforms/colours/geometry or traffic changed, and no
 // per-frame buffer compaction or artificial visibility toggles are used.
 if(mobile){
  b.mobile=false; // factories still use their captured mobile tessellation.
  function spatialClusters(rows,k){
   if(rows.length<k)return [rows];
   const centers=[rows.reduce((a,r)=>r.p.x<a.p.x?r:a,rows[0]).p.clone()];
   const distance=(p,c)=>(p.x-c.x)**2+(p.z-c.z)**2+.08*(p.y-c.y)**2;
   for(let i=1;i<k;i++){
    let far=-1,ix=0;
    for(let j=0;j<rows.length;j++){
     let d=Infinity;for(const c of centers)d=Math.min(d,distance(rows[j].p,c));
     if(d>far){far=d;ix=j;}
    }
    centers.push(rows[ix].p.clone());
   }
   let parts;
   for(let iter=0;iter<12;iter++){
    parts=Array.from({length:k},()=>[]);
    for(const row of rows){let best=0,d=Infinity;for(let j=0;j<k;j++){const v=distance(row.p,centers[j]);if(v<d){d=v;best=j;}}parts[best].push(row);}
    for(let j=0;j<k;j++)if(parts[j].length){const p=V();for(const row of parts[j])p.add(row.p);centers[j]=p.multiplyScalar(1/parts[j].length);}
   }
   return parts.filter(rows=>rows.length);
  }
  for(const [key,group] of [...b.groups.entries()]){
   const k=group.shape==='box'&&group.m===steel?5:
    group.shape==='tube'&&group.m===dark?2:
    group.shape==='smallCollar'&&group.m===steel?2:1;
   if(k===1||group.rows.length<k)continue;
   b.groups.delete(key);
   spatialClusters(group.rows,k).forEach((rows,i)=>b.groups.set(key+'-ironworks-'+i,{...group,rows}));
  }
 }
 const staticStart=scene.children.length;
 b.finish();
 // Tighten native static InstancedMesh bounding spheres once at construction.
 // Three's default sphere is the union of each geometry sphere transformed
 // by the MAX axis scale. A 3,400m thin quay strip consequently gets a
 // roughly 2,944m bounding radius and keeps unrelated scenery submitted.
 // Here all transformed actual vertices establish a conservative enclosing
 // sphere; an AABB-centred and Ritter candidate are tested, and the smaller
 // one is used ONLY if it improves the already-conservative native bound.
 // Both candidates are validated against every vertex and slightly padded.
 // Duplicate local vertices (box faces, cylinder cap seams, torus UV
 // seams) do not affect a sphere. Deduplicate their exact coordinates once
 // per shared geometry before expanding instances, preserving first-vertex
 // order. Rendering buffers and UVs remain untouched.
 const uniqueVertices=new Map();
 function boundVertices(g){
  let v=uniqueVertices.get(g);if(v)return v;
  const a=g.attributes.position.array,seen=new Set,coords=[];
  for(let i=0;i<a.length;i+=3){
   const key=a[i]+','+a[i+1]+','+a[i+2];
   if(!seen.has(key)){seen.add(key);coords.push(a[i],a[i+1],a[i+2]);}
  }
  v=Float32Array.from(coords);uniqueVertices.set(g,v);return v;
 }
 if(mobile)for(const o of scene.children.slice(staticStart)){
  if(!o.isInstancedMesh||!o.name.startsWith('VANTA/B/')||!o.count)continue;
  const a=boundVertices(o.geometry),m=o.instanceMatrix.array,
   points=new Float64Array(a.length*o.count),ext=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity],extIndex=new Int32Array(6);
  let n=0;
  for(let i=0;i<o.count;i++){
   const k=i*16;
   for(let j=0;j<a.length;j+=3){
    const x=a[j],y=a[j+1],z=a[j+2],
     tx=m[k]*x+m[k+4]*y+m[k+8]*z+m[k+12],
     ty=m[k+1]*x+m[k+5]*y+m[k+9]*z+m[k+13],
     tz=m[k+2]*x+m[k+6]*y+m[k+10]*z+m[k+14];
    points[n]=tx;points[n+1]=ty;points[n+2]=tz;
    for(let v=0;v<3;v++){
     const d=points[n+v];if(d<ext[v]){ext[v]=d;extIndex[v]=n;}
     if(d>ext[v+3]){ext[v+3]=d;extIndex[v+3]=n;}
    }
    n+=3;
   }
  }
  if(!n)continue;
  const c0=V((ext[0]+ext[3])*.5,(ext[1]+ext[4])*.5,(ext[2]+ext[5])*.5);
  let far=-1,pa=0,pb=0;
  for(let i=0;i<6;i++)for(let j=i+1;j<6;j++){
   const a=extIndex[i],b=extIndex[j],dx=points[a]-points[b],dy=points[a+1]-points[b+1],dz=points[a+2]-points[b+2],d=dx*dx+dy*dy+dz*dz;
   if(d>far){far=d;pa=a;pb=b;}
  }
  const c1=V((points[pa]+points[pb])*.5,(points[pa+1]+points[pb+1])*.5,(points[pa+2]+points[pb+2])*.5);
  let r=Math.sqrt(Math.max(0,far))*.5;
  for(let i=0;i<n;i+=3){
   const x=points[i]-c1.x,y=points[i+1]-c1.y,z=points[i+2]-c1.z,d2=x*x+y*y+z*z;
   if(d2>r*r){const d=Math.sqrt(d2),nr=(r+d)*.5,f=(nr-r)/d;c1.x+=x*f;c1.y+=y*f;c1.z+=z*f;r=nr;}
  }
  // Max vertex distance for each candidate, with an explicit centimetre
  // scale float-rounding margin; no guessed camera-distance truncation.
  let rr0=0,rr1=0;
  for(let i=0;i<n;i+=3){
   const x=points[i],y=points[i+1],z=points[i+2];
   rr0=Math.max(rr0,(x-c0.x)**2+(y-c0.y)**2+(z-c0.z)**2);
   rr1=Math.max(rr1,(x-c1.x)**2+(y-c1.y)**2+(z-c1.z)**2);
  }
  const center=rr0<rr1?c0:c1,minR=Math.sqrt(Math.min(rr0,rr1)),radius=minR+.04+minR*1e-6;
  if(Number.isFinite(radius)&&radius<o.boundingSphere.radius)o.boundingSphere.set(center,radius);
 }
 const box=()=>new THREE.BoxGeometry(1,1,1),carriers=conveyors.length?fleet(scene,conveyors.length,[{geo:box(),mat:cargo,p:V(0,1.23,0),s:V(3.65,2.25,5.45)},{geo:box(),mat:dark,p:V(0,.14,0),s:V(3.95,.36,5.7)},{geo:box(),mat:warm,p:V(0,2.45,2.76),s:V(1.3,.21,.13)}],'IRONWORKS: WORKING CONVEYOR CARRIERS'):null;
 // A single four-draw dynamic fleet replaces the previous six individual
 // meshes per moving crane. The shore-side transfer cranes share it with the
 // large waterfront crane, keeping mobile draw count stable or lower.
 const cableMeshes=[];
 for(const a of [-1,1])for(const d of [-1,1])cableMeshes.push(new THREE.BoxGeometry(.06,1,.06).translate(a*1.6,-.5,d*3));
 const cables=join(cableMeshes),hoistParts=[
  {geo:box(),mat:yellow,p:V(),s:V(5.5,2,7)},
  {geo:cables,mat:dark,p:V(),s:V(1,1,1)},
  {geo:box(),mat:cargo,p:V(),s:V(4.4,3.1,9.4)},
  {geo:box(),mat:warm,p:V(),s:V(1.4,.28,.16)}
 ],hoistFleet=loads.length?fleet(scene,loads.length,hoistParts,'IRONWORKS: LIVE PORTAL AND DOCK CRANE TROLLEYS'):null;
 if(hoistFleet)for(let j=0;j<loads.length;j++)hoistParts[2].o.setColorAt(j,new THREE.Color(loads[j].color));
 const steam=[],map=puff(96);for(let i=0;i<Math.min(stacks.length,mobile?4:8);i++)for(let j=0;j<(mobile?1:2);j++){let mat=new THREE.SpriteMaterial({map,color:0xa8b3b3,transparent:true,opacity:.32,depthWrite:false,fog:true}),sp=new THREE.Sprite(mat);sp.name='IRONWORKS: VENT STEAM';scene.add(sp);steam.push({sp,base:stacks[i],offset:(i*.37+j*.52)%1})}
 let time=0;function update(camera,dt){time+=Math.min(dt||0,.05);water.value=time;for(let j=0;j<loads.length;j++){
  const a=loads[j],k=a.scale,travel=Math.sin(time*.16+a.phase)*a.range,
   p=a.p.clone().addScaledVector(a.axis,travel),drop=a.drop+Math.sin(time*.27+a.phase)*Math.min(.8,a.drop*.055);
  hoistParts[0].p.set(0,0,0);hoistParts[0].s.set(5.5*k,2*k,7*k);
  hoistParts[1].p.set(0,0,0);hoistParts[1].s.set(k,drop,k);
  hoistParts[2].p.set(0,-drop-1.55*k,0);hoistParts[2].s.set(4.4*k,3.1*k,9.4*k);
  hoistParts[3].p.set(0,.38*k,3.54*k);hoistParts[3].s.set(1.4*k,.28*k,.16*k);
  hoistFleet.pose(j,p,a.q);
 }if(hoistFleet)hoistFleet.finish();
 for(let i=0;i<conveyors.length;i++){let c=conveyors[i],a=(time*.043+i*.385)%2,s=mix(c.s0+8,c.s1-8,a<1?a:2-a);carriers.pose(i,cv(s,c.l,c.h+.55),vq(s))}if(carriers)carriers.finish();
 for(const p of steam){let a=(time*.058+p.offset)%1;p.sp.position.set(p.base.x+Math.pow(a,1.5)*18,p.base.y+3+a*47,p.base.z+Math.sin(a*4)*5);let scale=10+a*25;p.sp.scale.set(scale,scale*1.28,1);p.sp.material.opacity=.33*smooth(0,.12,a)*(1-smooth(.65,1,a))}}
 update(null,0);return {update,groundY};
}
export function buildExtraEnvironment(scene,{mobile=false,meta,skyTexture}={}){if(meta?.id==='stratos')return stratos(scene,mobile);if(meta?.id==='ironworks')return ironworks(scene,mobile,skyTexture);return null}

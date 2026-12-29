// Short pooled ion trails. Two ribbons with a fixed vertex/index budget, no per-frame allocations.
import * as THREE from './three.module.js';
import {sample,clamp} from './course.js';
const vertexShader='attribute float alpha;varying float vAlpha;void main(){vAlpha=alpha;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}';
const fragmentShader=`uniform vec3 glowColor;
varying float vAlpha;
void main(){
 gl_FragColor=vec4(glowColor,vAlpha);
 #include <colorspace_fragment>
}`;
export function createIonTrail(scene,{mobile=false}={}){
 const capacity=mobile?16:24,life=.48;
 const states=[-1,1].map(side=>{
  const pos=new Float32Array(capacity*2*3),alpha=new Float32Array(capacity*2),history=new Float32Array(capacity*8),indices=[];
  for(let i=0;i<capacity-1;i++){const a=i*2;indices.push(a,a+1,a+2,a+1,a+3,a+2)}
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(pos,3).setUsage(THREE.DynamicDrawUsage));geometry.setAttribute('alpha',new THREE.BufferAttribute(alpha,1).setUsage(THREE.DynamicDrawUsage));geometry.setIndex(indices);
  const material=new THREE.ShaderMaterial({uniforms:{glowColor:{value:new THREE.Color('#84dfff')}},vertexShader,fragmentShader,transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,toneMapped:false});
  const mesh=new THREE.Mesh(geometry,material);mesh.frustumCulled=false;mesh.visible=false;mesh.renderOrder=2;scene.add(mesh);
  return {side,history,pos,alpha,geometry,material,mesh,count:0,cursor:0}
 });
 let acc=0,age=0,lastS=-1e9,geo={};
 const reset=()=>{for(const a of states){a.count=a.cursor=0;a.mesh.visible=false;a.geometry.setDrawRange(0,0)}acc=0;age=0;lastS=-1e9};
 function update(racer,dt,active=true){
  if(!active||!racer||dt<=0){if(!active)reset();return}
  dt=clamp(dt,0,.12);age+=dt;acc+=dt;
  const power=racer.boost?.95:(racer.brake||racer.drift>.55)?.44:0;
  const sampleNew=power>.01&&racer.speed>38&&(acc>.023||Math.abs(racer.pos-lastS)>4.7);
  if(sampleNew){sample(racer.pos,geo);acc=0;lastS=racer.pos}
  for(const a of states){
   if(sampleNew){
    const off=racer.lane+a.side*1.38,h=1.02,back=3.6,k=a.cursor*8,H=a.history;
    H[k]=geo.x+geo.rx*off+geo.ux*h-geo.tx*back;
    H[k+1]=geo.y+geo.ry*off+geo.uy*h-geo.ty*back;
    H[k+2]=geo.z+geo.rz*off+geo.uz*h-geo.tz*back;
    H[k+3]=geo.rx;H[k+4]=geo.ry;H[k+5]=geo.rz;H[k+6]=age;H[k+7]=power;
    a.cursor=(a.cursor+1)%capacity;a.count=Math.min(capacity,a.count+1)
   }
   let used=0;
   for(let i=0;i<a.count;i++){
    const index=(a.cursor-1-i+capacity)%capacity,k=index*8,H=a.history,elapsed=age-H[k+6];
    if(elapsed>life)break;
    const f=1-clamp(elapsed/life,0,1),width=(.10+(1-f)*.45)*H[k+7],alpha=H[k+7]*f*f;
    for(let j=0;j<2;j++){const sign=j?1:-1,l=(used*2+j)*3;
     a.pos[l]=H[k]+H[k+3]*width*sign;a.pos[l+1]=H[k+1]+H[k+4]*width*sign;a.pos[l+2]=H[k+2]+H[k+5]*width*sign;a.alpha[used*2+j]=alpha}
    used++;
   }
   a.mesh.visible=used>=2;a.geometry.setDrawRange(0,Math.max(0,(used-1)*6));
   a.geometry.attributes.position.needsUpdate=true;a.geometry.attributes.alpha.needsUpdate=true;
   a.material.uniforms.glowColor.value.set(racer.boost?'#83eaff':'#ffe4b5');
  }
 }
 return {reset,update,meshes:states.map(x=>x.mesh),dispose(){for(const a of states){scene.remove(a.mesh);a.geometry.dispose();a.material.dispose()}}}
}

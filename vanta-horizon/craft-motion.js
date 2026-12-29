// A pair of actual rear hinged airbrake plates is merged into the existing
// livery batch. A single native morph target animates both plates without an
// extra mesh, material, or draw call per sled.
import * as THREE from './three.module.js';
import {clamp} from './course.js';
const profiles=[
 {w:.60,l:.73,y:.365,z:1.78,a:1.02,sweep:.035},
 {w:.50,l:.76,y:.363,z:1.76,a:1.03,sweep:.08},
 {w:.68,l:.65,y:.36,z:1.83,a:.96,sweep:.10},
 {w:.55,l:.76,y:.38,z:1.76,a:1.04,sweep:.025},
 {w:.67,l:.66,y:.405,z:1.86,a:1.09,sweep:.015},
 {w:.52,l:.74,y:.372,z:1.78,a:.99,sweep:.07}
];
function plateGeometry(profile,side){
 const {w,l,sweep}=profile,half=w*.5,taper=side*sweep;
 const shape=new THREE.Shape();
 shape.moveTo(-half+.055,0);shape.lineTo(half-.055,0);
 shape.lineTo(half,.08);shape.lineTo(half-.055+taper,l-.10);
 shape.lineTo(half-.12+taper,l);shape.lineTo(-half+.12+taper,l);
 shape.lineTo(-half+.055+taper,l-.10);shape.lineTo(-half,.08);shape.closePath();
 const g=new THREE.ExtrudeGeometry(shape,{depth:.055,bevelEnabled:true,bevelThickness:.012,bevelSize:.012,bevelSegments:1,steps:1});
 g.rotateX(Math.PI/2).translate(0,.049,0);
 return g.index?g.toNonIndexed():g;
}
export function addAirbrakes(base,index=0){
 const q=profiles[index]||profiles[0],a=base.attributes,position=Array.from(a.position.array),normal=Array.from(a.normal.array),uv=Array.from(a.uv.array);
 const dp=position.slice(),dn=normal.slice(),c=Math.cos(-q.a),s=Math.sin(-q.a);
 const originalVertexCount=a.position.count,starts=[];
 for(const side of [-1,1]){
  const g=plateGeometry(q,side),v=g.attributes.position,n=g.attributes.normal,u=g.attributes.uv;
  starts.push(position.length/3);
  for(let i=0;i<v.count;i++){
   const x=v.getX(i),y=v.getY(i),z=v.getZ(i),nx=n.getX(i),ny=n.getY(i),nz=n.getZ(i);
   // Real longitudinal hinge around local X at the plate's forward edge.
   position.push(x+side*1.40,y+q.y,z+q.z);normal.push(nx,ny,nz);uv.push(u.getX(i),u.getY(i));
   dp.push(x+side*1.40,y*c-z*s+q.y,y*s+z*c+q.z);dn.push(nx,ny*c-nz*s,ny*s+nz*c);
  }
  g.dispose();
 }
 const out=new THREE.BufferGeometry();
 out.setAttribute('position',new THREE.Float32BufferAttribute(position,3));out.setAttribute('normal',new THREE.Float32BufferAttribute(normal,3));out.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
 // Absolute target gives Three an exact union of both physical endpoint
 // bounds; relative deltas would conservatively inflate the hull AABB.
 out.morphTargetsRelative=false;
 const pose=new THREE.Float32BufferAttribute(dp,3),poseN=new THREE.Float32BufferAttribute(dn,3);pose.name=poseN.name='airbrake';
 out.morphAttributes.position=[pose];out.morphAttributes.normal=[poseN];
 out.userData.airbrake={baseVertices:originalVertexCount,starts,angle:q.a};
 out.computeBoundingBox();out.computeBoundingSphere();
 base.dispose();return out;
}
export function createCraftMotion(craft,cleanMap,wornMap){
 return {amount:0,lastTime:null,damageStep:-1,worn:false,basePaint:craft.materials.body.color.clone(),baseRoughness:craft.materials.body.roughness,cleanMap,wornMap};
}
export function updateCraftMotion(craft,racer,time){
 const state=craft.motion;if(!state)return 1;
 const dt=state.lastTime===null?1/60:clamp(time-state.lastTime,0,.12);state.lastTime=time;
 const target=racer.brake?1:0;state.amount+=(target-state.amount)*(1-Math.exp(-dt*(racer.brake?11:8)));
 if(Math.abs(target-state.amount)<.003)state.amount=target;
 if(Number.isFinite(racer.replayBrake))state.amount=clamp(racer.replayBrake,0,1);
 if(craft.airbrake?.morphTargetInfluences)craft.airbrake.morphTargetInfluences[0]=state.amount;
 // Wear is quantized to avoid repeated shader uniform updates; the low-cost
 // shared abrasion texture only switches at a health boundary with hysteresis.
 const h=clamp(Number.isFinite(racer.health)?racer.health:100,0,100),step=Math.round((100-h)*.1);
 if(step!==state.damageStep){state.damageStep=step;const damage=step/10,body=craft.materials.body;
  body.color.copy(state.basePaint).multiplyScalar(1-.40*damage);body.roughness=state.baseRoughness+.24*damage;
 }
 const worn=typeof racer.replayWorn==='boolean'?racer.replayWorn:state.worn?h<72:h<62;
 if(worn!==state.worn){state.worn=worn;craft.materials.body.map=worn?state.wornMap:state.cleanMap;}
 craft.materials.amber.emissiveIntensity=1.25+state.amount*1.85;
 // A damaged drive's weak asymmetric power breathing stays subtle and
 // bounded, while the UI/solver still report the true energy and integrity.
 const critical=clamp((35-h)/35,0,1);
 return 1-critical*(.10+.055*(1+Math.sin(time*19+craft.index*1.4)));
}

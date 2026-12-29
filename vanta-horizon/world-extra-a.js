// Route-specific 3D worlds for TIDELINE and CALDERA.
// All distances in metres. No scenery intrudes into the racing envelope.
import * as THREE from './three.module.js';
import {sample,offsetAt,LENGTH,HALF_WIDTH} from './course.js';
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z), C=x=>new THREE.Color(x);
const PI=Math.PI, TAU=PI*2, clamp=(x,a,b)=>Math.min(b,Math.max(a,x)), mix=(a,b,t)=>a+(b-a)*t;
const smooth=(a,b,x)=>{let v=clamp((x-a)/(b-a),0,1);return v*v*(3-2*v)};
const noise=(x,z)=>.45*Math.sin(x*.019+z*.023)+.28*Math.sin(x*.013-z*.017+1.9)+.17*Math.sin(x*.083+z*.045)+.10*Math.sin(x*.129-z*.092);
const rng=seed=>()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
const std=(color,metalness=.1,roughness=.8,extra={})=>new THREE.MeshStandardMaterial({color,metalness,roughness,...extra});
const glow=(color,emissiveIntensity=.8)=>std(color,.2,.4,{emissive:color,emissiveIntensity});
function mesh(group,geo,mat,pos=V(),rot=null,scale=null,name=''){
 const m=new THREE.Mesh(geo,mat);m.position.copy(pos);if(rot instanceof THREE.Quaternion)m.quaternion.copy(rot);else if(rot)m.rotation.set(...rot);
 if(scale)m.scale.copy(scale);m.name=name;group.add(m);return m;
}
const point=(s,side=0,h=0)=>{const p=offsetAt(s,side,h,{});return V(p.x,p.y,p.z)};
function yaw(s){const p=sample(s,{});return Math.atan2(p.tx,p.tz)}
function corridor(){
 const cell=100, bins=new Map();
 for(let s=0;s<LENGTH;s+=8){const p=sample(s,{}),gx=Math.floor(p.x/cell),gz=Math.floor(p.z/cell),k=gx+','+gz;
  if(!bins.has(k))bins.set(k,[]);bins.get(k).push(p)}
 return (x,z,h)=>{
  const gx=Math.floor(x/cell),gz=Math.floor(z/cell);let cap=h;
  for(let iz=-1;iz<=1;iz++)for(let ix=-1;ix<=1;ix++)for(const p of bins.get((gx+ix)+','+(gz+iz))||[]){
   const d=Math.hypot(x-p.x,z-p.z);if(d<94){const blend=smooth(27,94,d); cap=Math.min(cap,mix(p.y-19,h,blend))}
  }return cap;
 };
}
function routeDistance(){
 const list=[];for(let s=0;s<LENGTH;s+=14)list.push(sample(s,{}));
 return (x,z)=>{let d=Infinity;for(const p of list)d=Math.min(d,(x-p.x)**2+(z-p.z)**2);return Math.sqrt(d)}
}
function denseAxis(lo,a,b,hi,N,left=.21,center=.58){
 const out=[],nl=Math.round(N*left),nc=Math.round(N*center),nr=N-nl-nc;
 for(let i=0;i<nl;i++)out.push(mix(lo,a,i/nl));
 for(let i=0;i<nc;i++)out.push(mix(a,b,i/nc));
 for(let i=0;i<=nr;i++)out.push(mix(b,hi,i/nr));
 return out
}
function coastalBeachAxis(lo,hi,N){
 const bounds=[lo,-1060,-240,735,1120,hi],weights=[.14,.43,.15,.22,.06],out=[];
 let used=0;for(let k=0;k<5;k++){const n=k===4?N-used:Math.max(3,Math.round(N*weights[k]));for(let i=0;i<n;i++)out.push(mix(bounds[k],bounds[k+1],i/n));used+=n}
 out.push(hi);return out
}
function axisCell(axis,value){
 let lo=0,hi=axis.length-1;
 while(hi-lo>1){const m=(lo+hi)>>1;if(axis[m]<=value)lo=m;else hi=m}
 return [lo,clamp((value-axis[lo])/(axis[lo+1]-axis[lo]),0,1)]
}
function heightfield(group,formula,palette,bounds,mobile,name){
 const [x0,x1,z0,z1]=bounds,N=mobile?108:168,dx=(x1-x0)/N,dz=(z1-z0)/N,vertices=[],colors=[],uv=[],inds=[],ys=new Float32Array((N+1)**2);
 const carve=corridor(),dist=routeDistance(),coastal=name==='TIDELINE_ARCHIPELAGO';
 const xs=coastal?denseAxis(x0,-350,650,x1,N):Array.from({length:N+1},(_,i)=>x0+i*dx);
 const zs=coastal?coastalBeachAxis(z0,z1,N):Array.from({length:N+1},(_,i)=>z0+i*dz);
 for(let j=0;j<=N;j++)for(let i=0;i<=N;i++){
  const x=xs[i],z=zs[j],y=carve(x,z,formula(x,z)),k=j*(N+1)+i;ys[k]=y;
  vertices.push(x,y,z);uv.push(x/64,z/64);const col=palette(x,z,y);colors.push(col.r,col.g,col.b);
  if(i<N&&j<N){const a=k,b=a+1,c=a+N+1,d=c+1;inds.push(a,c,b,b,c,d)}
 }
 // The coarse outer adaptive cells can span the track between sample points.
 // Correct only the affected triangle vertices, guaranteeing real deck clearance
 // without flattening the surrounding high-resolution coastline.
 if(coastal)for(let s=0;s<LENGTH;s+=1.5)for(const side of [-1,0,1]){
  const p=offsetAt(s,side*HALF_WIDTH,0,{});if(p.x<x0||p.x>x1||p.z<z0||p.z>z1)continue;
  const [i,u]=axisCell(xs,p.x),[j,v]=axisCell(zs,p.z),a=j*(N+1)+i,b=a+1,c=a+N+1,d=c+1;
  const low=u+v<=1,actual=low?ys[a]*(1-u-v)+ys[b]*u+ys[c]*v:ys[b]*(1-v)+ys[c]*(1-u)+ys[d]*(u+v-1),delta=actual-(p.y-18.5);
  if(delta<=0)continue;
  for(const k of low?[a,b,c]:[b,c,d]){
   ys[k]-=delta;vertices[k*3+1]=ys[k];const color=palette(vertices[k*3],vertices[k*3+2],ys[k]);colors[k*3]=color.r;colors[k*3+1]=color.g;colors[k*3+2]=color.b;
  }
 }
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(inds);g.computeVertexNormals();
 const tile=128,data=new Uint8Array(tile*tile*4),rand=rng(459),extra={};
 let bump=null;
 if(coastal){
  const layers=[5,13,31].map(n=>({n,v:Array.from({length:n*n},rand)}));
  function fractal(x,y){let val=0;for(let i=0;i<layers.length;i++){
   const {n,v}=layers[i],u=((x/tile*n%n)+n)%n,w=((y/tile*n%n)+n)%n,ix=Math.floor(u),iz=Math.floor(w),fx=smooth(0,1,u-ix),fz=smooth(0,1,w-iz);
   val+=mix(mix(v[iz*n+ix],v[iz*n+(ix+1)%n],fx),mix(v[((iz+1)%n)*n+ix],v[((iz+1)%n)*n+(ix+1)%n],fx),fz)*[.53,.32,.15][i]
  }return val}
  bump=new Uint8Array(tile*tile*4);
  for(let y=0;y<tile;y++)for(let x=0;x<tile;x++){
   const f=(y*tile+x)*4,h=fractal(x,y),grain=190+(h-.5)*115+rand()*9;data[f]=data[f+1]=data[f+2]=clamp(grain,128,255);data[f+3]=255;
   const nx=(fractal(x-1,y)-fractal(x+1,y))*1.4,ny=(fractal(x,y-1)-fractal(x,y+1))*1.4,len=Math.hypot(nx,ny,1);
   bump[f]=Math.round(127.5+127.5*nx/len);bump[f+1]=Math.round(127.5+127.5*ny/len);bump[f+2]=Math.round(127.5+127.5/len);bump[f+3]=255;
  }
 } else for(let y=0;y<tile;y++)for(let x=0;x<tile;x++){
  const f=(y*tile+x)*4,grain=210+rand()*39+.14*Math.sin(x*.049+y*.027);data[f]=data[f+1]=data[f+2]=clamp(grain,170,255);data[f+3]=255;
 }
 function tex(bytes){const t=new THREE.DataTexture(bytes,tile,tile);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.needsUpdate=true;return t}
 const map=tex(data);
 if(bump){extra.normalMap=tex(bump);extra.normalScale=new THREE.Vector2(.41,.41)}
 const m=mesh(group,g,std(0xffffff,.03,.97,{vertexColors:true,map,...extra}),V(),null,null,name);
 // Interpolate the actual triangle, not the continuous generator.
 const groundY=(x,z)=>{
  if(x<x0||z<z0||x>x1||z>z1)return carve(x,z,formula(x,z));
  const [i,u]=axisCell(xs,x),[j,v]=axisCell(zs,z);
  const a=j*(N+1)+i,b=a+1,c=a+N+1,d=c+1;
  return u+v<=1?ys[a]*(1-u-v)+ys[b]*u+ys[c]*v:ys[b]*(1-v)+ys[c]*(1-u)+ys[d]*(u+v-1);
 };
 return {groundY,dist,mesh:m};
}
// Exact static TIDELINE native culling. Coast terrain is large and the same
// palm/material instance arrays span several islands, so whole-map spheres
// submit almost every triangle on each racing view. Partition only measured
// opaque batches; never recalculate normals, change winding/UVs or animate
// culling state. All groups use the original material and geometry attributes.
function nativeSpatialBins(rows,plan){
 if(plan.cluster){
  // Deterministic farthest-spread geographic seeds and a few Lloyd updates
  // fit the actual island groves better than a fixed rectangular grid.
  // Only the small instance-row metadata is clustered, never vertex data.
  const k=Math.min(rows.length,plan.cluster),centers=[{x:rows[0].x,z:rows[0].z}],d=(a,b)=>(a.x-b.x)**2+(a.z-b.z)**2;
  while(centers.length<k){let far=rows[0],max=-1;for(const p of rows){let near=Infinity;for(const c of centers)near=Math.min(near,d(p,c));if(near>max){max=near;far=p}}centers.push({x:far.x,z:far.z})}
  let bins=[];
  for(let n=0;n<8;n++){
   bins=Array.from({length:k},()=>[]);for(const p of rows){let j=0,best=Infinity;for(let i=0;i<k;i++){const q=d(p,centers[i]);if(q<best){best=q;j=i}}bins[j].push(p)}
   for(let i=0;i<k;i++)if(bins[i].length){let x=0,z=0;for(const p of bins[i]){x+=p.x;z+=p.z}centers[i].x=x/bins[i].length;centers[i].z=z/bins[i].length}
  }
  return bins.filter(b=>b.length)
 }
 if(plan.kd){
  const bins=[];
  function split(nodes,depth){if(!depth||nodes.length<2){if(nodes.length)bins.push(nodes);return}
   let ax=Infinity,az=Infinity,bx=-Infinity,bz=-Infinity;
   for(const n of nodes){ax=Math.min(ax,n.x);az=Math.min(az,n.z);bx=Math.max(bx,n.x);bz=Math.max(bz,n.z)}
   const axis=bx-ax>=bz-az?'x':'z';nodes.sort((l,r)=>l[axis]-r[axis]||l.i-r.i);
   const mid=nodes.length>>1;split(nodes.slice(0,mid),depth-1);split(nodes.slice(mid),depth-1)
  }
  split(rows,plan.kd);return bins
 }
 const n=plan.grid;let ax=Infinity,az=Infinity,bx=-Infinity,bz=-Infinity;
 for(const row of rows){ax=Math.min(ax,row.x);az=Math.min(az,row.z);bx=Math.max(bx,row.x);bz=Math.max(bz,row.z)}
 const bins=Array.from({length:n*n},()=>[]),sx=Math.max(1,bx-ax),sz=Math.max(1,bz-az);
 for(const row of rows){const x=clamp(Math.floor((row.x-ax)/sx*n),0,n-1),z=clamp(Math.floor((row.z-az)/sz*n),0,n-1);bins[z*n+x].push(row)}
 return bins.filter(b=>b.length)
}
function spatialFlags(from,to,name){
 to.name=name;to.renderOrder=from.renderOrder;to.visible=from.visible;to.castShadow=from.castShadow;to.receiveShadow=from.receiveShadow;to.layers.mask=from.layers.mask;
 to.frustumCulled=true;to.position.copy(from.position);to.quaternion.copy(from.quaternion);to.scale.copy(from.scale);
 to.userData={...from.userData,tidelineNativeCell:true};to.updateMatrix();to.matrixAutoUpdate=false;
}
function nativeBounds(minX,minY,minZ,maxX,maxY,maxZ,pad=.003){
 // Bound the actual Float32 coordinates after applying instance rows (not
 // just the transform translation); a small extra margin protects roundoff.
 const box=new THREE.Box3(V(minX-pad,minY-pad,minZ-pad),V(maxX+pad,maxY+pad,maxZ+pad)),sphere=box.getBoundingSphere(new THREE.Sphere());
 sphere.radius+=pad;return {box,sphere}
}
function splitNativeTerrain(original){
 const g=original.geometry,p=g.getAttribute('position'),indices=g.index.array,rows=[];
 for(let i=0;i<indices.length;i+=3){const a=indices[i],b=indices[i+1],c=indices[i+2];rows.push({x:(p.getX(a)+p.getX(b)+p.getX(c))/3,z:(p.getZ(a)+p.getZ(b)+p.getZ(c))/3,i})}
 // Eight balanced geographic cells amortize the route-wide terrain: measured
 // 432+ CHASE/CLOSE lane views save ~9.3k mobile / ~22.5k desktop triangles
 // per representative frame, with fewer submitted draws than a dense grid.
 const bins=nativeSpatialBins(rows,{kd:3}),parent=original.parent;
 for(let n=0;n<bins.length;n++){
  const bin=bins[n],subset=new indices.constructor(bin.length*3),geo=new THREE.BufferGeometry();let a=Infinity,b=Infinity,c=Infinity,d=-Infinity,e=-Infinity,f=-Infinity,k=0;
  // Share exactly the same attributes and full mesh normals. Only the index
  // buffer is new: all original ordered triangles occur exactly once.
  for(const [key,attr] of Object.entries(g.attributes))geo.setAttribute(key,attr);
  for(const row of bin)for(let j=0;j<3;j++){
   const id=indices[row.i+j];subset[k++]=id;const x=p.getX(id),y=p.getY(id),z=p.getZ(id);a=Math.min(a,x);b=Math.min(b,y);c=Math.min(c,z);d=Math.max(d,x);e=Math.max(e,y);f=Math.max(f,z)
  }
  geo.setIndex(new THREE.BufferAttribute(subset,1));const bound=nativeBounds(a,b,c,d,e,f),center=bound.sphere.center;let r2=0;
  for(let i=0;i<subset.length;i++){const id=subset[i],x=p.getX(id)-center.x,y=p.getY(id)-center.y,z=p.getZ(id)-center.z;r2=Math.max(r2,x*x+y*y+z*z)}
  bound.sphere.radius=Math.sqrt(r2)+.005;geo.boundingBox=bound.box;geo.boundingSphere=bound.sphere;
  const chunk=new THREE.Mesh(geo,original.material);spatialFlags(original,chunk,'TIDELINE_ARCHIPELAGO_CELL_'+n);parent.add(chunk)
 }
 parent.remove(original);g.dispose();
}
function splitNativeInstances(original,plan,label){
 const g=original.geometry,p=g.getAttribute('position'),src=original.instanceMatrix.array,rows=[];
 for(let i=0;i<original.count;i++)rows.push({x:src[i*16+12],z:src[i*16+14],i});
 const bins=nativeSpatialBins(rows,plan),parent=original.parent;if(bins.length<2)return false;
 for(let n=0;n<bins.length;n++){
  const bin=bins[n],chunk=new THREE.InstancedMesh(g,original.material,bin.length),dst=chunk.instanceMatrix.array;
  let a=Infinity,b=Infinity,c=Infinity,d=-Infinity,e=-Infinity,f=-Infinity;
  if(original.instanceColor)chunk.instanceColor=new THREE.InstancedBufferAttribute(new Float32Array(bin.length*original.instanceColor.itemSize),original.instanceColor.itemSize,original.instanceColor.normalized);
  for(let i=0;i<bin.length;i++){
   const k=bin[i].i*16;dst.set(src.subarray(k,k+16),i*16); // retain exact Float32 row bits
   if(original.instanceColor){const item=original.instanceColor.itemSize,j=bin[i].i*item;chunk.instanceColor.array.set(original.instanceColor.array.subarray(j,j+item),i*item)}
   for(let j=0;j<p.count;j++){const x=p.getX(j),y=p.getY(j),z=p.getZ(j),tx=src[k]*x+src[k+4]*y+src[k+8]*z+src[k+12],ty=src[k+1]*x+src[k+5]*y+src[k+9]*z+src[k+13],tz=src[k+2]*x+src[k+6]*y+src[k+10]*z+src[k+14];a=Math.min(a,tx);b=Math.min(b,ty);c=Math.min(c,tz);d=Math.max(d,tx);e=Math.max(e,ty);f=Math.max(f,tz)}
  }
  const bound=nativeBounds(a,b,c,d,e,f),center=bound.sphere.center;let r2=0;
  for(let i=0;i<bin.length;i++){const k=bin[i].i*16;for(let j=0;j<p.count;j++){const x=p.getX(j),y=p.getY(j),z=p.getZ(j),tx=src[k]*x+src[k+4]*y+src[k+8]*z+src[k+12]-center.x,ty=src[k+1]*x+src[k+5]*y+src[k+9]*z+src[k+13]-center.y,tz=src[k+2]*x+src[k+6]*y+src[k+10]*z+src[k+14]-center.z;r2=Math.max(r2,tx*tx+ty*ty+tz*tz)}}
  bound.sphere.radius=Math.sqrt(r2)+.005;chunk.boundingBox=bound.box;chunk.boundingSphere=bound.sphere;
  chunk.instanceMatrix.needsUpdate=true;if(chunk.instanceColor)chunk.instanceColor.needsUpdate=true;
  spatialFlags(original,chunk,'TIDELINE_NATIVE_'+label+'_'+n);parent.add(chunk)
 }
 parent.remove(original);original.dispose();return true;
}
// Batches identical geometry/material pairs. No hundreds of draw calls for foliage/girder pieces.
class Batch{
 constructor(group,mobile){this.group=group;this.mobile=mobile;this.list=new Map();this.cube=new THREE.BoxGeometry(1,1,1);this.tube=new THREE.CylinderGeometry(1,1,1,mobile?6:10);this.rock=new THREE.IcosahedronGeometry(1,0)}
 add(geo,material,pos,scale,q=null){
  const id=geo.uuid+material.uuid;if(!this.list.has(id))this.list.set(id,{geo,material,matrices:[]});
  this.list.get(id).matrices.push(new THREE.Matrix4().compose(pos,q||new THREE.Quaternion(),scale))
 }
 box(mat,pos,scale,q){this.add(this.cube,mat,pos,scale,q)}
 column(mat,pos,scale,q){this.add(this.tube,mat,pos,scale,q)}
 beam(mat,a,b,r,round=false){const d=b.clone().sub(a),len=d.length();if(len<.01)return;
  const q=new THREE.Quaternion().setFromUnitVectors(V(0,1,0),d.normalize());this.add(round?this.tube:this.cube,mat,a.clone().add(b).multiplyScalar(.5),V(r,len,r),q)
 }
 flush(nativePlan=null){for(const v of this.list.values()){
  const m=new THREE.InstancedMesh(v.geo,v.material,v.matrices.length);v.matrices.forEach((matrix,i)=>m.setMatrixAt(i,matrix));m.instanceMatrix.needsUpdate=true;this.group.add(m);
  const plan=nativePlan?.(v);if(!plan||!splitNativeInstances(m,plan,plan.label))m.computeBoundingSphere()
 }}
}
function palmCanopy(mobile,lite=false){
 const pos=[],uv=[],inds=[];
 function triangle(a,b,c){const i=pos.length/3;pos.push(...a.toArray(),...b.toArray(),...c.toArray());uv.push(0,0,1,0,.5,1);inds.push(i,i+1,i+2)}
 const fronds=lite?(mobile?6:8):(mobile?6:9);for(let i=0;i<fronds;i++){
  const a=i*TAU/fronds,d=V(Math.cos(a),0,Math.sin(a)),r=V(-d.z,0,d.x),length=.51+.12*Math.sin(i*2.1);
  const center=t=>d.clone().multiplyScalar(t*length).add(V(0,.21*Math.sin(t*PI)-.07*t,0));
  // A bowed central leaf blade and staggered pointed pinnae, merged into one canopy mesh.
  const N=lite?(mobile?3:4):(mobile?4:6);
  for(let j=0;j<N;j++){
   const t=j/N,u=(j+1)/N,A=center(t),B=center(u),wa=.055*Math.sin(PI*t),wb=.055*Math.sin(PI*u);
   for(let sign of [-1,1]){
    if(lite)triangle(A,B,A.clone().addScaledVector(r,sign*(wa+wb)*.9));else {triangle(A,B,A.clone().addScaledVector(r,sign*wa));triangle(B,B.clone().addScaledVector(r,sign*wb),A.clone().addScaledVector(r,sign*wa))}
    if(j>0){const tip=center(Math.min(1,u+.1)).addScaledVector(r,sign*(.12*Math.sin(PI*t)+.022)).add(V(0,-.05,0));
     triangle(A.clone().addScaledVector(r,sign*wa*.6),B.clone().addScaledVector(r,sign*wb*.4),tip)}
   }
  }
 }
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(inds);g.computeVertexNormals();return g;
}
function palm(B,x,y,z,height,angle,leaf,trunk,lite=false){
 const p=V(x,y,z),tip=p.clone().add(V(Math.sin(angle)*height*.16,height,Math.cos(angle)*height*.16));
 const middle=p.clone().lerp(tip,.54);middle.y+=height*.04;if(lite)B.beam(trunk,p,tip,height*.061,true);else {B.beam(trunk,p,middle,height*.075,true);B.beam(trunk,middle,tip,height*.057,true)}
 if(!B.palmGeo)B.palmGeo=palmCanopy(B.mobile);if(lite&&!B.palmLiteGeo)B.palmLiteGeo=palmCanopy(B.mobile,true);
 const q=new THREE.Quaternion().setFromEuler(new THREE.Euler(0,angle,(Math.sin(angle)*.16)));
 B.add(lite?B.palmLiteGeo:B.palmGeo,leaf,tip,V(height,height,height),q);
}
function pfx(group,list,kind){
 const g=new THREE.BufferGeometry(),pos=[],seed=[];
 for(let i=0;i<list.length;i++){pos.push(...list[i]);seed.push((i*.6180339)%1)}
 g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('seed',new THREE.Float32BufferAttribute(seed,1));
 const smoke=kind==='smoke',spray=kind==='spray',time={value:0};
 const m=new THREE.ShaderMaterial({uniforms:{time,pointColor:{value:C(smoke?0x38343a:spray?0xe3fffa:0xffad53)}},
  transparent:true,depthWrite:false,blending:smoke||spray?THREE.NormalBlending:THREE.AdditiveBlending,
  vertexShader:`uniform float time;attribute float seed;varying float fade;void main(){float t=fract(time*${smoke?'.085':spray?'.12':'.21'}+seed); vec3 p=position; p.y+=t*${smoke?'124.0':spray?'12.0':'18.0'};p.x+=sin(seed*31.0+t*3.0)*t*${smoke?'29.0':'10.0'};p.z+=cos(seed*19.0+t*3.0)*t*8.0;fade=sin(t*3.14159);vec4 v=modelViewMatrix*vec4(p,1.0);gl_Position=projectionMatrix*v;gl_PointSize=clamp(${smoke?'10500.0':spray?'850.0':'300.0'}/max(1.0,-v.z),1.0,${smoke?'160.0':spray?'23.0':'7.0'});}`,
  fragmentShader:`uniform vec3 pointColor;varying float fade;void main(){float r=length(gl_PointCoord-.5);float a=1.-smoothstep(.12,.5,r);if(a<.01)discard;gl_FragColor=vec4(pointColor,a*fade*${smoke?'.22':spray?'.4':'.8'});}`});
 const p=new THREE.Points(g,m);p.frustumCulled=false;group.add(p);return time;
}
const ISLANDS=[
 [-900,-30,340,460,73],[-680,-340,270,300,45],[-1170,660,330,470,92],
 [746,-239,340,380,94],[620,295,290,220,56],[695,835,395,390,82],
 [50,1070,525,300,55],[-460,610,330,440,70],
 [270,-342,168,130,67],[42,-742,123,110,44], [495,-758,177,121,74], [84,-920,143,109,38]
];
const iRock=(cx,cz)=>cz<-320&&cx>-10;
const TIDE_POCKETS=[[145,850,25,16],[87,858,23,15],[35,849,23,15],[-18,847,20,13]];

function coastGround(x,z){
 let h=-13;
 for(const [cx,cz,rx,rz,peak] of ISLANDS){const xx=(x-cx)/rx,zz=(z-cz)/rz,d=Math.hypot(xx,zz);
  const ind=d+Math.sin(xx*9+zz*8)*.055+Math.sin(xx*14-zz*5)*.045+noise(x,z)*.11;
  if(ind<1.3){const shape=1-smooth(.08,1.06,ind);const coastalStack=iRock(cx,cz)?Math.max(0,1-smooth(.56,.93,ind))*peak*(.26+.16*Math.sin(xx*8.8+zz*5.4)+.08*Math.sin(xx*19.5+zz*17.3)):0;h=Math.max(h,-9+peak*shape**.66+coastalStack+noise(x,z)*Math.max(0,shape)*17)}
 }
 // A shallow sea-connected recess and irregular potholes eroded in the limestone
 // on the north face of the southern island. The track is >60m away.
 const bay=Math.hypot((x-107)/104,(z-816)/57),irreg=noise(x*.7,z*.7)*.09;
 h=Math.min(h,mix(-2.4,h,smooth(.44,1.22,bay+irreg)));
 for(const [cx,cz,rx,rz] of TIDE_POCKETS){const dx=(x-cx)/rx,dz=(z-cz)/rz,d=Math.hypot(dx,dz)+.055*Math.sin(dx*7+dz*8)+.07*noise(x,z);h=Math.min(h,mix(-1.15,h,smooth(.55,1.28,d)))}
 return h;
}
const seaFloor=C(0xd2c3a4),sand=C(0xd4bc88),green=C(0x53734a),forest=C(0x2c5132),cliff=C(0xa6a18b);
function coastColor(x,z,y){
 const grad=Math.hypot(coastGround(x+6,z)-coastGround(x-6,z),coastGround(x,z+6)-coastGround(x,z-6))/12;
 const n=noise(x,z),strip=Math.sin(y*.38+x*.013+z*.021);
 if(y<0)return seaFloor.clone().lerp(sand,smooth(-12,3,y)).multiplyScalar(1+n*.11);
 return sand.clone().lerp(green,smooth(2,13,y)).lerp(forest,smooth(.15,.65,n)*smooth(12,30,y)*.8)
 .lerp(cliff,smooth(.28,.72,grad)*smooth(7,19,y)*(.68+strip*.16)).multiplyScalar(1+n*.18)
}
function seaGeometry(groundY,mobile){
 const N=mobile?48:74,span=1850,xs=[-4200,-2300,...denseAxis(-span,-350,650,span,N),2300,4200],zs=[-4200,-2300,...denseAxis(-span,-1060,-240,span,N),2300,4200];
 const positions=[],colors=[],uv=[],idx=[],K=xs.length,deep=C(0x185f78),mid=C(0x259c9e),shall=C(0x81dbcf);
 for(let j=0;j<K;j++)for(let i=0;i<K;i++){
  const x=xs[i],z=zs[j],h=groundY(x,z),n=noise(x*.5,z*.5),t=smooth(-12.4,-.6,h);
  const c=deep.clone().lerp(mid,smooth(0,.62,t)).lerp(shall,smooth(.55,1,t)*.65).multiplyScalar(1+n*.05);
  positions.push(x,-.12,z);colors.push(c.r,c.g,c.b);uv.push(x/98,z/98);
  if(i<K-1&&j<K-1){let a=j*K+i,b=a+1,c=a+K,d=c+1;idx.push(a,c,b,b,c,d)}
 }
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return g;
}
function shorelineFoam(group,groundY,mobile){
 const p=[],c=[],idx=[],N=mobile?38:66;
 for(const [cx,cz,rx,rz] of ISLANDS){
  const rings=[];
  for(let i=0;i<=N;i++){
   const a=i/N*TAU,vx=rx*Math.cos(a),vz=rz*Math.sin(a);let l=.34,h=1.48;
   for(let j=0;j<11;j++){let m=(l+h)*.5;if(groundY(cx+vx*m,cz+vz*m)>0)l=m;else h=m}
   const s=(l+h)*.5,amp=1.8+1.3*Math.sin(a*6+cx*.04)+.7*Math.cos(a*17),tr=V(vx,0,vz).normalize();
   rings.push([V(cx+vx*s+tr.x*1.2,.22,cz+vz*s+tr.z*1.2),V(cx+vx*s+tr.x*(5.0+amp),.22,cz+vz*s+tr.z*(5.0+amp))])
  }
  for(let i=0;i<N;i++){if(Math.sin(i*.89+cx)> .88)continue;const a=rings[i],b=rings[i+1],k=p.length/3;
   for(const point of [a[0],a[1],b[0],b[1]])p.push(...point.toArray());
   const pale=C(0xe1f3e9),outer=C(0x67bcb2);for(const col of [pale,outer,pale,outer])c.push(col.r,col.g,col.b);
   idx.push(k,k+2,k+1,k+1,k+2,k+3)
  }
 }
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('color',new THREE.Float32BufferAttribute(c,3));g.setIndex(idx);g.computeVertexNormals();
 const m=std(0xffffff,.02,.72,{vertexColors:true,transparent:true,opacity:.67,depthWrite:false,side:THREE.DoubleSide});
 const foam=mesh(group,g,m,V(),null,null,'TIDELINE_SHORE_BREAKERS');foam.renderOrder=7;return m;
}
function water(skyTexture){
 const time={value:0};const m=new THREE.ShaderMaterial({uniforms:{time,skyMap:{value:skyTexture}},defines:skyTexture?{USE_SKY:1}:{},vertexColors:true,transparent:false,depthWrite:true,
 vertexShader:`varying vec3 wp;varying vec3 coastalTone;uniform float time;void main(){coastalTone=color;vec3 q=position;vec3 p=(modelMatrix*vec4(q,1.)).xyz;p.y+=.10*sin(p.x*.035+time*.9)+.14*cos(p.z*.028-time*.7);wp=p;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
 fragmentShader:`varying vec3 wp;varying vec3 coastalTone;uniform float time;uniform sampler2D skyMap;
 void main(){vec3 v=normalize(cameraPosition-wp);
 vec2 p=wp.xz;float w=sin(p.x*.039+p.y*.012+time*.8)+sin(-p.x*.024+p.y*.061-time*1.1)*.62+sin((p.x+p.y)*.25+time*1.4)*.12;
 vec3 n=normalize(vec3(.077*cos(p.x*.039+p.y*.012+time*.8)+.044*cos(p.x*.17-p.y*.21+time),1.,.083*cos(-p.x*.024+p.y*.061-time*1.1)+.032*sin(p.y*.31+time*1.4)));
 float fr=pow(1.-max(0.,dot(n,v)),4.5);
 float shoal=0.;${ISLANDS.map(([x,z,rx,rz])=>`shoal=max(shoal,1.-smoothstep(.89,1.3,length((p-vec2(${x}.0,${z}.0))/vec2(${rx}.0,${rz}.0))));`).join('')}
 vec3 color=mix(coastalTone,vec3(.055,.54,.48),shoal*.39);vec3 refl=vec3(.36,.52,.59);
 #ifdef USE_SKY
 vec3 direction=reflect(-v,n);vec2 skyuv=vec2(fract(atan(direction.z,direction.x)/6.2831853+.75),clamp(.225+asin(clamp(direction.y,-1.,1.))*.62,.035,.985));
 refl=texture2D(skyMap,skyuv).rgb;
 #endif
 color=mix(color,refl,fr*.82);
 float glint=pow(max(0.,dot(reflect(-normalize(vec3(-.5,.53,-.61)),n),v)),130.);color+=vec3(1.,.84,.57)*glint*1.4;float foam=pow(max(0.,w*.45+.16),5.)*shoal;color+=foam*vec3(.74,.88,.75)*.32;
 color=mix(color,vec3(.26,.39,.42),smoothstep(900.,3000.,length(cameraPosition.xz-wp.xz))*.66);
 gl_FragColor=vec4(color,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`});m.name='TIDELINE_OCEAN_DYNAMIC';m.color=C(0xffffff);m.roughness=.34;m.metalness=.46;return {m,time}
}
function buildBridge(B,groundY,mobile){
 const white=std(0xbcd0cd,.35,.52),dark=std(0x3e555c,.55,.52),cable=std(0x819ea4,.58,.45),light=glow(0x85f3ef);
 // Span length within open straight, towers outside the rail.
 const s1=LENGTH*.163,s2=LENGTH*.239;
 const top=[];
 for(const s of [s1,s2]){
  const p=sample(s,{}),q=new THREE.Quaternion().setFromEuler(new THREE.Euler(0,yaw(s),0)),height=p.y+48,ends=[];
  for(const sign of [-1,1]){
   const pos=point(s,sign*(HALF_WIDTH+6));const foot=Math.min(groundY(pos.x,pos.z),-1),end=V(pos.x,height,pos.z);
   B.box(white,V(pos.x,(foot+height)/2,pos.z),V(5.2,height-foot,6.2),q);
   B.box(dark,V(pos.x,p.y+17,pos.z),V(6.4,4.0,7.4),q);
   B.box(dark,V(pos.x,height-2,pos.z),V(6.7,4.0,7.8),q);B.box(light,V(pos.x,height+.4,pos.z),V(1.7,1.1,1.7),q);ends.push(end)
  }
  B.beam(white,ends[0],ends[1],4.8);const a=ends[0].clone().add(V(0,-13,0)),b=ends[1].clone().add(V(0,-13,0));B.beam(dark,a,b,2.0);
  top.push(ends)
 }
 for(const sign of [-1,1]){
  let prev=null;const N=mobile?38:64;
  for(let i=0;i<=N;i++){let s=mix(s1,s2,i/N),t=i/N,p=point(s,sign*(HALF_WIDTH+6));p.y=mix(top[0][0].y,top[1][0].y,t)-40*4*t*(1-t);
   if(prev)B.beam(cable,prev,p,.66,true);prev=p;
   if(i%(mobile?3:2)===0){const deck=point(s,sign*(HALF_WIDTH+1.5),1.0);B.beam(cable,p,deck,.23,true)}
  }
  for(const [at,dir] of [[s1,-1],[s2,1]]){let last=null;for(let i=0;i<=18;i++){let t=i/18,p=point(at+dir*130*t,sign*(HALF_WIDTH+6));p.y=mix(sample(at,{}).y+48,sample(at+dir*130,{}).y+2,t);if(last)B.beam(cable,last,p,.63,true);last=p}}
 }
}
function karstGeometry(mobile){
 const N=mobile?12:17,H=8,p=[],c=[],idx=[];
 const stone=C(0x9b9788),wet=C(0x4d5f5a),green=C(0x365338),band=C(0xc1b9a0),profile=[1.0,.98,.87,.82,.79,.81,.68,.59,.46];
 for(let j=0;j<=H;j++)for(let i=0;i<=N;i++){
  const a=i/N*TAU,t=j/H,d=profile[j]*(.92+.16*Math.sin(a*3.0+2*t)+.11*Math.cos(a*5.0+.9*t)+.09*Math.sin(a*7.0-3*t));
  const x=Math.cos(a)*d+t*.18,z=Math.sin(a)*d+t*.11,y=t+.033*Math.sin(a*4+t*9)*Math.sin(t*PI*.81);
  p.push(x,y,z);const col=stone.clone().lerp(wet,1-smooth(.04,.22,t)).lerp(band,(Math.sin(t*26+a)*.5+.5)*.42).lerp(green,smooth(.66,.91,t)*(.77+.18*Math.sin(a*5+t)));
  c.push(col.r,col.g,col.b);
  if(i<N&&j<H){let a=j*(N+1)+i,b=a+1,c=a+N+1,d=c+1;idx.push(a,b,c,b,d,c)}
 }
 const tip=p.length/3;p.push(.15,1.04,.12);c.push(green.r,green.g,green.b);
 for(let i=0;i<N;i++)idx.push(H*(N+1)+i,H*(N+1)+i+1,tip);
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('color',new THREE.Float32BufferAttribute(c,3));g.setIndex(idx);g.computeVertexNormals();return g;
}
function lagoonMarina(B,groundY,dist,materials){
 // A low stepped marine-observatory pavilion on stilts, deck and boardwalk beside the bridge.
 // Distances are well outside the racing envelope; shoreline is terrain, not billboard.
 const {shell,glass,trim,light,pillar}=materials;
 const x=108,z=-438,y=Math.max(4.2,groundY(x,z)+2);
 const q=new THREE.Quaternion().setFromEuler(new THREE.Euler(0,-.62,0)),at=(a,b,h)=>V(a,h,b).applyQuaternion(q).add(V(x,0,z));
 // Long pale decks, sunshades, inset teal window bands and structural stilts.
 for(const [u,v,w,d,level] of [[0,0,39,19,0],[18,13,24,15,3],[-15,13,24,13,1]]){
  const center=at(u,v,0),g=Math.max(y+level,groundY(center.x,center.z)+2),roof=g+8.5;
  for(const a of [-1,1])for(const b of [-1,1]){
   const p=at(u+a*(w*.39),v+b*d*.35,0),foot=groundY(p.x,p.z);B.column(pillar,V(p.x,(foot+g)/2,p.z),V(1.1,Math.max(1,g-foot),1.1));
  }
  B.box(shell,V(center.x,g,center.z),V(w,1.4,d),q);B.box(glass,V(center.x,g+3.8,center.z),V(w*.87,5.8,d*.78),q);
  B.box(shell,V(center.x,roof,center.z),V(w+3,1.15,d+3),q);B.box(trim,V(center.x,roof+.9,center.z),V(w*.82,.55,d*.74),q);
  for(let i=0;i<Math.ceil(w/4);i++){
   let u2=u-w*.41+i*4;for(let s of [-1,1])B.box(shell,at(u2,v+s*d*.405,g+3.8),V(.38,6.1,.45),q)
  }
  for(let i=0;i<4;i++)B.box(light,at(u-w*.34+i*w*.22,v-d*.40,g+1.55),V(2.4,.4,.25),q)
 }
 // The central observatory's raised roof and silver photovoltaic louvers are readable
 // from the bridge, while dark blue glazing gives the facade depth.
 const center=at(0,0,0),g=Math.max(y,groundY(center.x,center.z)+2),roof=g+10;
 for(let i=0;i<5;i++){
  const tilt=new THREE.Quaternion().setFromEuler(new THREE.Euler(.24,-.62,0));
  B.box(glass,at(-13+i*6.6,0,roof+.35),V(5.8,.4,12.0),tilt)
 }
 const masts=[at(-17,-9,g+1),at(18,-9,g+1)];for(const p of masts)B.column(shell,V(p.x,g+5.8,p.z),V(.45,11.3,.45));
 // Thin tension canopy over the waterside public deck.
 const verts=[at(-17,-9,g+11.4),at(18,-9,g+10.8),at(0,-22,g+7.6),at(-2,-4,g+10.2)];
 const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(verts.flatMap(v=>v.toArray()),3));geo.setIndex([0,1,2,0,3,1]);geo.computeVertexNormals();
 mesh(B.group,geo,std(0xf3e6c8,.08,.78,{side:THREE.DoubleSide}),V(),null,null,'TIDELINE_MARITIME_CANOPY');
 // A walkway and pontoon extending toward the water.
 for(let i=0;i<6;i++){
  const p=at(-6,-8-i*8,0),floor=groundY(p.x,p.z),h=Math.max(1.4,y-(i+1)*.31);
  if(dist(p.x,p.z)<36)continue;
  B.box(trim,V(p.x,h,p.z),V(8.4,1.0,8.1),q);
  for(let sign of [-1,1]){
   const c=at(-6+sign*3.6,-8-i*8,0),f=groundY(c.x,c.z);
   B.column(pillar,V(c.x,(f+h)/2,c.z),V(.8,Math.max(.7,h-f),.8));
   if(i%2===0)B.column(light,V(c.x,h+1.6,c.z),V(.28,.8,.28));
  }
 }
}
// Open rock shelves and actual shallow turquoise pools on the island's northern shore.
// These are individual terrain-rooted 3D basins, not painted circles or displaced road geometry.
function coastalRockPools(group,groundY,mobile){
 const rock=[],rc=[],ri=[],water=[],wc=[],wi=[],N=mobile?22:34;
 const specs=[...TIDE_POCKETS,[123,1003,13,10,2.2],[170,910,16,11,3.5],[113,905,12,9,2.7]];
 const dry=C(0xb6a88b),wet=C(0x767d69),outer=C(0x8d9882),deep=C(0x13928d),shallow=C(0x69d5c2);
 for(const [cx,cz,rx,rz,raised=0] of specs){
  const ring=rock.length/3,inner=water.length/3,phase=cx*.15;
  const outline=t=>.93+.075*Math.sin(t*3+phase)+.065*Math.cos(t*5-phase)+.035*Math.sin(t*9+.3);
  let level=.34;for(let i=0;i<N;i++){const t=i/N*TAU,d=outline(t);level=Math.max(level,groundY(cx+Math.cos(t)*rx*d*.72,cz+Math.sin(t)*rz*d*.72)+.4+raised)}
  for(let i=0;i<=N;i++){
   const t=i/N*TAU,k=outline(t);
   for(const [r,h,col] of [[1.25,0,outer],[1.02,1.35,dry],[.82,.95,dry],[.73,-.65,wet]]){
    const x=cx+Math.cos(t)*rx*k*r,z=cz+Math.sin(t)*rz*k*r,g=groundY(x,z),y=r>1.2?g-.12:Math.max(g-.10,level+h+.26*Math.sin(t*7+phase));
    rock.push(x,y,z);let tint=col.clone().multiplyScalar(.86+.22*(.5+.5*Math.sin(t*7+phase)));rc.push(tint.r,tint.g,tint.b)
   }
   for(const r of [0,.50,.75]){
    const x=cx+Math.cos(t)*rx*k*r,z=cz+Math.sin(t)*rz*k*r;water.push(x,level,z);
    const tint=deep.clone().lerp(shallow,r*r);wc.push(tint.r,tint.g,tint.b)
   }
   if(i<N){for(let j=0;j<3;j++){let a=ring+i*4+j,b=a+1,c=a+4,d=c+1;ri.push(a,c,b,b,c,d)}for(let j=0;j<2;j++){let a=inner+i*3+j,b=a+1,c=a+3,d=c+1;wi.push(a,c,b,b,c,d)}}
  }
 }
 function geo(p,c,i){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('color',new THREE.Float32BufferAttribute(c,3));g.setIndex(i);g.computeVertexNormals();return g}
 mesh(group,geo(rock,rc,ri),std(0xffffff,.04,.92,{vertexColors:true,side:THREE.DoubleSide}),V(),null,null,'TIDELINE_TIDAL_LIMESTONE_SHELF');
 const m=std(0xffffff,.22,.29,{vertexColors:true,side:THREE.DoubleSide,emissive:0x0a3633,emissiveIntensity:.18});mesh(group,geo(water,wc,wi),m,V(),null,null,'TIDELINE_TIDE_POOL_WATER');
}
function coastalTerrace(B,groundY,dist,palette){
 // Low stepped limestone garden and lookout with physical flagstones, slat pavilion,
 // rails and palms at the high seaward-facing headland alongside the ocean viaduct.
 const {concrete,stone,white,metal,glass,leaf,trunk}=palette,r=rng(5811),cx=159,cz=1010,base=groundY(cx,cz)+1.8;
 const p=[],c=[],idx=[],N=B.mobile?28:44,col0=C(0x918d7e),col1=C(0xc5bca2),col2=C(0xe0d6c0);
 for(let i=0;i<=N;i++){
  const a=i/N*TAU,k=.97+.05*Math.sin(a*5)+.035*Math.cos(a*9);
  for(const [rad,lvl,col] of [[28,0,col0],[25,.50,col0],[25,2.05,col1],[19,2.05,col1],[19,3.55,col0],[13,3.55,col1],[13,4.9,col2],[0,4.9,col2]]){
   const x=cx+Math.cos(a)*rad*k,z=cz+Math.sin(a)*rad*.81*k,y=rad===28?groundY(x,z)-.2:Math.max(groundY(x,z)+.1,base+lvl);
   p.push(x,y,z);const colr=col.clone().multiplyScalar(.92+.12*Math.sin(a*7));c.push(colr.r,colr.g,colr.b)
  }
  if(i<N)for(let j=0;j<7;j++){let a=i*8+j,b=a+1,c=a+8,d=c+1;idx.push(a,c,b,b,c,d)}
 }
 const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3));geo.setAttribute('color',new THREE.Float32BufferAttribute(c,3));geo.setIndex(idx);geo.computeVertexNormals();
 mesh(B.group,geo,std(0xffffff,.03,.88,{vertexColors:true,side:THREE.DoubleSide}),V(),null,null,'TIDELINE_OCEAN_LOOKOUT_TERRACE');
 // A breezy pavilion and thin coastal timber railing are outside the lane envelope.
 const y=base+5.3;
 for(const [x,z] of [[-9,-7],[-9,7],[9,-7],[9,7]])B.box(white,V(cx+x,y+6.5,cz+z),V(1.35,13,1.35));
 // A sculptural tension canopy rises on the seaward side, not a flat billboard.
 const sp=[],si=[],U=B.mobile?12:20,K=6;
 for(let j=0;j<=K;j++)for(let i=0;i<=U;i++){
  const u=i/U,v=j/K,x=(u-.5)*27,z=(v-.5)*20,roofY=y+12.7+5.1*Math.sin(PI*u)*(.59+.41*Math.cos(PI*v))+.9*Math.sin(v*PI*2);
  sp.push(cx+x,roofY,cz+z);if(i<U&&j<K){const a=j*(U+1)+i,b=a+1,c=a+U+1,d=c+1;si.push(a,b,c,b,d,c)}
 }
 const canopy=new THREE.BufferGeometry();canopy.setAttribute('position',new THREE.Float32BufferAttribute(sp,3));canopy.setIndex(si);canopy.computeVertexNormals();
 mesh(B.group,canopy,std(0xf5e8c9,.06,.72,{side:THREE.DoubleSide}),V(),null,null,'OCEAN_LOOKOUT_LINEN_CANOPY');
 for(let i=0;i<5;i++)B.box(trunk,V(cx-9.0+i*4.5,y+12.9,cz),V(1.0,.42,19.0));
 for(let i=0;i<18;i++){const a=i/18*TAU,x=cx+Math.cos(a)*19.1,z=cz+Math.sin(a)*15.3,f=Math.max(base+2.2,groundY(x,z));if(dist(x,z)<25)continue;B.column(metal,V(x,f+1.25,z),V(.30,2.5,.30));
  const b=(i+1)/18*TAU,xx=cx+Math.cos(b)*19.1,zz=cz+Math.sin(b)*15.3;B.beam(metal,V(x,f+2.3,z),V(xx,Math.max(base+2.2,groundY(xx,zz))+2.3,zz),.18,true)
 }
 for(const a of [0,.8,1.9,2.8,3.4,4.6,5.6]){
  const x=cx+Math.cos(a)*34,z=cz+Math.sin(a)*28,gy=groundY(x,z);if(dist(x,z)>37&&gy>2)palm(B,x,gy,z,13+r()*6,r()*TAU,leaf,trunk,true)
 }
}
function landmarkLighthouse(B,groundY,dist,palette){
 const {concrete,white,red,dark,glass,metal,leaf,trunk}=palette;
 // Ahead of the Lighthouse Point mid-sector camera, rooted on a true headland.
 const x=711,z=-53,rad=11,r=rng(849);let foot=groundY(x,z);
 for(let t=0;t<TAU;t+=TAU/12)foot=Math.min(foot,groundY(x+Math.cos(t)*rad,z+Math.sin(t)*rad));
 const y=Math.max(0,groundY(x,z))+1.1,base=foot-.8,shaft=44;
 // Footing extends into the terrain so the actual lighthouse never floats.
 B.column(concrete,V(x,(base+y+2.0)*.5,z),V(11,y+2-base,11));
 B.column(white,V(x,y+2.8,z),V(8.4,2.2,8.4));
 // Distinct narrowing masonry bands and alternating weatherproof paint.
 for(let i=0;i<9;i++){const taper=5.7-i*.235,segy=y+4.1+(i+.5)*4.7;B.column(Math.floor(i/2)%2?red:white,V(x,segy,z),V(taper,4.8,taper))}
 const top=y+4.1+shaft;B.column(dark,V(x,top,z),V(6.4,1.9,6.4));
 B.column(white,V(x,top+1.1,z),V(5.8,1.0,5.8));B.column(glass,V(x,top+4.3,z),V(4.0,4.8,4.0));
 // Lantern cage and balcony rail. Same shared material/geometry batches.
 for(let i=0;i<10;i++){const a=i/10*TAU,b=(i+1)/10*TAU,p=V(x+Math.cos(a)*5.9,top+1.4,z+Math.sin(a)*5.9),q=V(x+Math.cos(b)*5.9,top+1.4,z+Math.sin(b)*5.9);
  B.beam(dark,p.clone().add(V(0,.7,0)),q.clone().add(V(0,.7,0)),.19,true);
  B.column(dark,p.clone().add(V(0,.30,0)),V(.18,1.5,.18));
  B.column(metal,V(x+Math.cos(a)*4.15,top+4.3,z+Math.sin(a)*4.15),V(.20,5.1,.20));
 }
 B.column(red,V(x,top+7.15,z),V(5.0,1.3,5.0));
 mesh(B.group,new THREE.ConeGeometry(5.3,4.6,12),red,V(x,top+10.0,z),null,null,'TIDELINE_HEADLAND_LIGHTHOUSE_ROOF');
 B.column(dark,V(x,top+13.6,z),V(.35,3.1,.35));
 // Keeper's cottage with real pitched roof and broad lower terrace.
 const hx=x-18,hz=z-4,hy=groundY(hx,hz);if(dist(hx,hz)>37){
  B.box(concrete,V(hx,hy+3.2,hz),V(15,7,10));B.box(dark,V(hx,hy+3.6,hz-5.1),V(9,3.5,.25));
  const roof=new THREE.CylinderGeometry(1,1,16,3);mesh(B.group,roof,red,V(hx,hy+8,hz),[0,0,Math.PI/2],V(5.9,1,5.5),'LIGHTHOUSE_KEEPER_COTTAGE_ROOF');
 }
 for(let i=0;i<9;i++){const a=i/9*TAU,xp=x+Math.cos(a)*24,zp=z+Math.sin(a)*22,gy=groundY(xp,zp);if(gy>4&&dist(xp,zp)>40)palm(B,xp,gy,zp,10+r()*7,r()*TAU,leaf,trunk,true)}
 // Small warm rotating lens inside the lantern (no light/shadow draw overhead).
 const lens=new THREE.Group();lens.name='TIDELINE_ROTATING_LANTERN';lens.position.set(x,top+4.5,z);B.group.add(lens);
 mesh(lens,new THREE.BoxGeometry(6.3,.95,.8),glow(0xffefbb,1.4),V(),null,null,'LIGHTHOUSE_LENS');
 return lens
}
function palmCoastGroves(B,groundY,dist,leaf,trunk,stone,shrub){
 const r=rng(3788);
 // Close two-sided palm groves ahead of the 91% viewpoint. Heights account for
 // the elevated road and roots are on the actual triangular terrain.
 for(const side of [-1,1]){
  const N=B.mobile?15:24;
  for(let i=0;i<N;i++){
   const s=LENGTH*mix(.910,.965,i/(N-1)),p=point(s,side*(42+r()*29)),y=groundY(p.x,p.z);
   if(y<1||dist(p.x,p.z)<38)continue;
   const road=sample(s,{}),h=clamp(road.y-y+7+r()*5,11,23);
   palm(B,p.x,y-.13,p.z,h,r()*TAU,leaf,trunk,true);
   if(i%3===0){const h=2+r()*3;B.add(B.rock,shrub,V(p.x+side*5,y+h*.26,p.z+5),V(h*1.4,h*.68,h))}
  }
 }
 // A second smaller slope-side grove frames the lighthouse approach and terrace view.
 for(const f of [.410,.418,.430,.750,.765,.783])for(const side of [-1,1]){
  const p=point(LENGTH*f,side*(54+r()*16)),g=groundY(p.x,p.z),road=sample(LENGTH*f,{});
  if(g>2&&dist(p.x,p.z)>38)palm(B,p.x,g,p.z,clamp(road.y-g+7+r()*3,10,20),r()*TAU,leaf,trunk,true);
 }
}
function coastProps(group,mobile,groundY,dist){
 const B=new Batch(group,mobile),r=rng(7971),leaf=std(0x426e37,.05,.94,{side:THREE.DoubleSide}),trunk=std(0x806b45),stone=std(0x747e77),shrub=std(0x58703e),concrete=std(0xdad5bd,.12,.8),dark=std(0x30474c,.4,.74),red=std(0xa54b3f,.1,.7),white=std(0xf3ecd2),glass=glow(0xc5f1ef,.55),metal=std(0x415b65,.66,.45),safety=std(0xd79d49,.3,.66);
 buildBridge(B,groundY,mobile);
 for(let i=0;i<(mobile?125:230);i++){
  const isl=ISLANDS[i%ISLANDS.length],a=r()*TAU,k=Math.sqrt(r())*.85,x=isl[0]+Math.cos(a)*isl[2]*k,z=isl[1]+Math.sin(a)*isl[3]*k,y=groundY(x,z),d=dist(x,z);
  if(y<3||d<25)continue;
  if(i%3===0)palm(B,x,y-.2,z,7+r()*8,r()*TAU,leaf,trunk);
  else {const h=2+r()*7;B.add(B.rock,i%2?stone:shrub,V(x,y+h*.3,z),V(h,h*.7,h*(.7+r()*.7)))}
 }
 for(const s of [LENGTH*.335,LENGTH*.358,LENGTH*.52,LENGTH*.82,LENGTH*.89])for(let i=0;i<(mobile?5:9);i++){
  const p=point(s+(i-2)*18,i%2?37:-37);const y=groundY(p.x,p.z);if(y>3) palm(B,p.x,y,p.z,10+r()*5,r()*TAU,leaf,trunk)
 }
 // Close-up island vista beyond the suspension bridge: layered carbonate cliffs, palm groves and sea stacks.
 for(const isl of ISLANDS.slice(8)){
  const [cx,cz,rx,rz,peak]=isl;
  for(let i=0;i<(mobile?17:32);i++){
   const a=(i/(mobile?17:32))*TAU+r()*.14, d=.61+r()*.20,x=cx+Math.cos(a)*rx*d,z=cz+Math.sin(a)*rz*d,y=groundY(x,z);
   if(y>4&&dist(x,z)>32)palm(B,x,y,z,8.5+r()*4.7,r()*TAU,leaf,trunk)
  }
  for(let i=0;i<(mobile?6:10);i++){
   const a=i/8*TAU+r()*.3,x=cx+Math.cos(a)*rx*.91,z=cz+Math.sin(a)*rz*.91,y=groundY(x,z),len=10+r()*14;
   if(dist(x,z)<30)continue;
   const q=new THREE.Quaternion().setFromEuler(new THREE.Euler(0,a,.1*(r()-.5)));
   B.add(B.rock,stone,V(x,y+len*.25,z),V(len,len*.6,len*.8),q)
  }
 }
 // Steep freestanding limestone needles and layered sea stacks, placed where the bridge
 // camera sees them in profile; much finer silhouette than the coarse background landmass.
 const stackGeo=karstGeometry(mobile),stackMat=std(0xffffff,.03,.86,{vertexColors:true,side:THREE.DoubleSide});
 for(const [x,z,rx,rz,h] of [[245,-440,20,17,37],[292,-449,26,20,54],[332,-431,19,17,39],[48,-683,16,14,35],[10,-714,23,20,53],[-37,-702,14,12,30],[566,-667,19,16,45],[151,-379,18,17,36]]){
  if(dist(x,z)<HALF_WIDTH+rx+10)continue;
  const y=groundY(x,z),q=new THREE.Quaternion().setFromEuler(new THREE.Euler(0,r()*TAU,0));let foot=y;
  for(let a=0;a<TAU;a+=TAU/12)foot=Math.min(foot,groundY(x+Math.cos(a)*rx,z+Math.sin(a)*rz));
  B.add(stackGeo,stackMat,V(x,foot-4,z),V(rx,h+(y-foot)*.65,rz),q);
 }
 lagoonMarina(B,groundY,dist,{shell:concrete,glass:dark,trim:trunk,light:glass,pillar:metal});
 // A natural coastal limestone window: actual open arch made from rough, layered rock,
 // across the inlet to starboard of the suspension span (not a painted sky landmark).
 {
  const x=164,z=-463,span=61,lo=groundY(x,z-span*.5),hi=groundY(x,z+span*.5),top=Math.max(lo,hi)+34;
  const path=new THREE.CatmullRomCurve3([V(x,lo-3,z-span*.5),V(x-3,lo+12,z-span*.49),V(x+1,top-6,z-span*.32),V(x+3,top,z),V(x-1,top-4,z+span*.31),V(x-3,hi+11,z+span*.48),V(x,hi-3,z+span*.5)]);
  const tubes=mobile?24:40,radial=mobile?7:10,g=new THREE.TubeGeometry(path,tubes,8.0,radial,false),p=g.attributes.position,cols=[];
  const c1=C(0xb2a58c),c2=C(0x777e6b),c3=C(0x45623e);
  for(let i=0;i<p.count;i++){let a=p.getX(i),b=p.getY(i),c=p.getZ(i),n=noise(a,b+c*.2),band=Math.sin(b*.63+a*.11);
   const t=Math.floor(i/(radial+1))/tubes,center=path.getPointAt(t),ridge=1+.24*Math.sin(t*23.3)+.18*Math.cos(t*11.7)+.30*(1-Math.sin(t*PI));
   p.setXYZ(i,center.x+(a-center.x)*ridge+n*3.6,center.y+(b-center.y)*ridge+n*2.8,center.z+(c-center.z)*ridge+n*3.1);const col=c1.clone().lerp(c2,smooth(-.45,.75,band)*.67).lerp(c3,smooth(top-2,top+4,b)*.63);cols.push(col.r,col.g,col.b)
  }
  g.setAttribute('color',new THREE.Float32BufferAttribute(cols,3));g.computeVertexNormals();
  mesh(group,g,std(0xffffff,.03,.98,{vertexColors:true}),V(),null,null,'TIDELINE_LIMESTONE_WINDOW');
 }
 // Harbour beacon towers on the roadside islands give unmistakable silhouettes.
 for(const [x,z] of [[217,-337],[56,-782]]){
  const y=groundY(x,z);if(y<3||dist(x,z)<34)continue;
  B.column(concrete,V(x,y+6,z),V(2.5,12,2.5));B.column(red,V(x,y+12,z),V(3.1,2.4,3.1));B.column(glass,V(x,y+14,z),V(2.3,2,2.3));B.column(red,V(x,y+16,z),V(3,1.8,3))
 }
 const lens=landmarkLighthouse(B,groundY,dist,{concrete,white,red,dark,glass,metal,leaf,trunk});
 coastalTerrace(B,groundY,dist,{concrete,stone,white,metal,glass,leaf,trunk});
 palmCoastGroves(B,groundY,dist,leaf,trunk,stone,shrub);
 coastalRockPools(group,groundY,mobile);
 // Marina/harbor wharf separated from racing lanes.
 const pierX=-715,pierZ=105;
 for(let i=0;i<5;i++){const z=pierZ+i*27;B.box(concrete,V(pierX,5,z),V(35,2.8,24));for(const side of [-1,1])B.column(dark,V(pierX+side*14,-2,z),V(1.65,14,1.65))}
 const colors=[std(0x276b7b),std(0xab6851),std(0xd2bd8b)];
 for(let i=0;i<18;i++){let x=pierX-12+(i%3)*8,z=pierZ+20+Math.floor(i/3)*16;B.box(colors[i%3],V(x,8,z),V(3.8,3.8,12))}
 for(const z of [pierZ+5,pierZ+94]){
  const a=V(pierX-18,6,z),b=V(pierX-18,28,z),d=V(pierX+8,28,z);
  B.beam(metal,a,b,2.4);B.beam(safety,b,d,2.1);B.beam(metal,a.clone().add(V(0,16,0)),d,1.2);B.beam(dark,d,V(d.x,12,d.z),.19)
 }
 B.flush(v=>{
  // These plans are selected by paired native-frustum tests. All opaque original
  // rows are retained; leave ocean, small accents and dynamic props intact.
  if(v.geo===B.palmGeo&&v.material===leaf)return {cluster:mobile?6:9,label:'PALMS'};
  if(v.geo===B.palmLiteGeo&&v.material===leaf)return {grid:3,label:'PALMS_LITE'};
  if(v.geo===B.tube&&v.material===trunk)return {cluster:mobile?7:9,label:'PALM_TRUNKS'};
  if(v.geo===B.tube&&v.material===metal)return {grid:2,label:'COASTAL_METAL'};
  if(v.geo===B.tube&&v.material===dark)return {grid:2,label:'COASTAL_DARK'};
  return null
 });
 // Low-poly marina cutter hulls, cabin/windows. Move gently offshore.
 const boats=[];for(let i=0;i<(mobile?1:3);i++){
  let boat=new THREE.Group();group.add(boat);const hull=new THREE.CylinderGeometry(1,1,1,6);mesh(boat,hull,white,V(0,.1,0),null,V(3.5,2.0,8));mesh(boat,new THREE.BoxGeometry(4,2.3,4),dark,V(0,1.7,-1));mesh(boat,new THREE.BoxGeometry(4.2,.6,5),white,V(0,3,-1));
  mesh(boat,new THREE.BoxGeometry(.7,.7,7),red,V(0,1.1,0));boats.push({boat,i})
 }
 // Near-bridge sailboat in sheltered water. Its true triangular sails make the coast
 // read immediately as an occupied lagoon, and follow a slow safe offshore trajectory.
 const yacht=new THREE.Group();yacht.name='TIDELINE_LAGOON_SAILBOAT';group.add(yacht);
 const hullPts=[V(-2.2,.3,-8),V(2.2,.3,-8),V(3.0,.5,-2.2),V(2.2,.6,5.3),V(0,.8,9.4),V(-2.2,.6,5.3),V(-3,.5,-2.2)];
 const hullPos=[],hullIdx=[];for(const v of hullPts)hullPos.push(...v.toArray());for(const v of hullPts)hullPos.push(v.x*.65,v.y-1.45,v.z*.86);
 for(let i=0;i<hullPts.length;i++){const j=(i+1)%hullPts.length,k=hullPts.length;hullIdx.push(i,j,i+k,j,j+k,i+k)}
 for(let i=1;i<hullPts.length-1;i++)hullIdx.push(0,i,i+1);
 const yachtHull=new THREE.BufferGeometry();yachtHull.setAttribute('position',new THREE.Float32BufferAttribute(hullPos,3));yachtHull.setIndex(hullIdx);yachtHull.computeVertexNormals();
 const yachtParts=[{g:yachtHull,p:V(),c:C(0xf4eee0)},{g:new THREE.BoxGeometry(3.6,1.5,5.8),p:V(0,1,0),c:C(0x30474c)},{g:new THREE.CylinderGeometry(.11,.19,18.5,6),p:V(0,9.8,1.2),c:C(0x415b65)}];
 const sailData=[-.05,1.8,1.2,-.05,18.8,1.2,.7,3.1,-7.5, .07,2.8,1.2,.07,14.2,1.2,1.5,3.1,7.5];
 const sails=new THREE.BufferGeometry();sails.setAttribute('position',new THREE.Float32BufferAttribute(sailData,3));sails.computeVertexNormals();yachtParts.push({g:sails,p:V(),c:C(0xfff4d9)});
 const vp=[],vc=[],vi=[];for(const {g,p,c} of yachtParts){const a=g.attributes.position,n=vp.length/3;for(let i=0;i<a.count;i++){vp.push(a.getX(i)+p.x,a.getY(i)+p.y,a.getZ(i)+p.z);vc.push(c.r,c.g,c.b)}
  if(g.index)for(const i of g.index.array)vi.push(n+i);else for(let i=0;i<a.count;i++)vi.push(n+i);g.dispose()
 }
 const merged=new THREE.BufferGeometry();merged.setAttribute('position',new THREE.Float32BufferAttribute(vp,3));merged.setAttribute('color',new THREE.Float32BufferAttribute(vc,3));merged.setIndex(vi);merged.computeVertexNormals();
 mesh(yacht,merged,std(0xffffff,.14,.6,{side:THREE.DoubleSide,vertexColors:true}),V(),null,null,'SAILBOAT_HULL_AND_TWIN_SAILS');
 // Fine white foam beneath the stern (not a sprite; follows water visually).
 const wake=new THREE.BufferGeometry();wake.setAttribute('position',new THREE.Float32BufferAttribute([-1.8,.18,-8,1.8,.18,-8,-3.6,.16,-18,3.6,.16,-18],3));wake.setIndex([0,2,1,1,2,3]);wake.computeVertexNormals();
 mesh(yacht,wake,std(0xb6e5d9,.05,.6,{transparent:true,opacity:.43,depthWrite:false,side:THREE.DoubleSide}),V(),null,null,'SAILBOAT_WAKE');
 return {boats,yacht,lens};

}
// The western marina approach skirts a wave-cut headland, expressed as
// real irregular carbonate platforms, vertical scarps and detached sea
// needles. The rock sits beyond the original road and connects to the
// existing southern shore of the western island. No terrain/solver change.
function westernHeadland(group,mobile,groundY){
 const p=[],c=[],uv=[],ix=[],foamP=[],foamC=[],foamI=[],r=rng(521845),N=mobile?22:34;
 const limestone=[0x9e9a85,0xc1b69a,0xa7a48f,0xd0c5aa,0x989b8c].map(C);
 const damp=C(0x747c74),moss=C(0x587044),scree=C(0x9b9e83);
 const configs=[
  // mainland shelf, ridge taper in direction of wave erosion
  [-668,-530,54,42,57,-.33,.18],
  [-700,-566,37,39,48,.23,.70],
  [-638,-569,25,31,43,.35,.42],
  // detached stack and small wave-worn platform
  [-456,-602,17,23,67,-.2,.98],
  [-517,-651,13,16,44,.27,1.77],
  [-715,-616,22,25,13,.34,1.23]
 ];
 function vtx(x,y,z,cap,phase){
  const bed=(y+.060*x-.025*z+1.7*Math.sin(x*.07+z*.045))/7.2,layer=Math.floor(bed),t=bed-layer;
  const col=limestone[((layer%5)+5)%5].clone().lerp(limestone[(((layer+1)%5)+5)%5],smooth(.74,1,t));
  col.lerp(damp,(1-smooth(.2,7.5,y))*.79);col.lerp(scree,.13+.08*Math.sin(x*.17+z*.11));
  col.lerp(moss,cap*(.67+.28*Math.sin(x*.10-z*.14+phase)**2));
  col.multiplyScalar(.89+.13*r()+.06*Math.sin(x*.21+z*.12+y*.14));
  p.push(x,y,z);c.push(col.r,col.g,col.b);uv.push((x+z*.32)/38,(y+.06*x-.025*z)/21);
 }
 for(const [cx,cz,rx,rz,height,rot,phase] of configs){
  const start=p.length/3,cy=groundY(cx,cz),top=cy+height,steps=[
   [0,1.08],[.08,1.03],[.16,.87],[.23,.83],[.30,.94],[.42,.90],[.53,.92],
   [.63,.77],[.73,.81],[.84,.72],[.94,.73],[1,.65]
  ];
  // Base polygon sunk below rendered local ground at every azimuth;
  // ledges trace tilted sedimentary beds rather than uniform cylinders.
  const origin=[],co=Math.cos(rot),si=Math.sin(rot);
  for(let i=0;i<N;i++){
   const a=i/N*TAU,irreg=1+.12*Math.sin(a*3+phase)+.08*Math.cos(a*5-phase)+.045*Math.sin(a*9+phase);
   const xx=rx*Math.cos(a)*irreg,zz=rz*Math.sin(a)*irreg;const dx=xx*co-zz*si,dz=xx*si+zz*co;
   origin.push([dx,dz,a,groundY(cx+dx*1.08,cz+dz*1.08)-9]);
  }
  for(let j=0;j<steps.length;j++){
   const [f,rad0]=steps[j],needle=rx<20,rad=needle?rad0*(1-.24*f+.12*Math.sin(f*6+phase)):rad0;for(let i=0;i<N;i++){
    const [dx,dz,a,base]=origin[i],warp=1+.09*Math.sin(a*4+f*4+phase)+.06*Math.sin(a*7-f*3)+.055*Math.cos(a*11+phase);
    // High scarps have a poor soil layer; moss occupies the cap only.
    const x=cx+dx*rad*warp+f*rx*.11*Math.cos(phase),z=cz+dz*rad*warp+f*rz*.12*Math.sin(phase);
    const h=mix(base,top,f)+Math.sin(a*3+phase)*height*.063*f+Math.cos(a*5-phase)*height*.038*f;
    vtx(x,j===0?groundY(x,z)-9:h,z, j===steps.length-1?.48:j===steps.length-2?.15:0,phase);
   }
  }
  for(let j=0;j<steps.length-1;j++)for(let i=0;i<N;i++){
   const a=start+j*N+i,b=start+j*N+(i+1)%N,d=a+N,e=b+N;ix.push(a,b,d,b,e,d)
  }
  // Sloped weathered plateau crown rather than a single perfectly flat cap.
  let prev=start+(steps.length-1)*N;
  for(const [scale,rise,mossCoverage] of [[.44,2.2,.90],[.22,3.1,1]]){
   const base=p.length/3;
   for(let i=0;i<N;i++){const [dx,dz,a]=origin[i];vtx(cx+dx*scale+rx*.11*Math.cos(phase),top+rise+Math.sin(a*3+phase)*height*.031,cz+dz*scale+rz*.12*Math.sin(phase),mossCoverage,phase)}
   for(let i=0;i<N;i++){let a=prev+i,b=prev+(i+1)%N,d=base+i,e=base+(i+1)%N;ix.push(a,b,d,b,e,d)}prev=base;
  }
  const cap=p.length/3;vtx(cx+rx*.11*Math.cos(phase),top+3.4,cz+rz*.12*Math.sin(phase),1,phase);
  for(let i=0;i<N;i++)ix.push(prev+i,prev+(i+1)%N,cap);
  // New offshore stacks need their own narrow whitewater fringe, derived
  // from the actual mesh cross section at sea level (not an approximate
  // circle or a painted ring). Existing shoreline breaker bathymetry is
  // untouched. Cut away any sector ending on already-dry terrain.
  if(cz<-600){
   const rings=[],white=C(0xe1f3e9),outer=C(0x67bcb2);
   for(let i=0;i<N;i++){
    let a=start+i,b=a+N;
    while(b<start+steps.length*N&&p[b*3+1]<.22){a=b;b+=N}
    if(b>=start+steps.length*N||p[a*3+1]>.22){rings.push(null);continue}
    const t=clamp((.22-p[a*3+1])/(p[b*3+1]-p[a*3+1]),0,1);
    const x=mix(p[a*3],p[b*3],t),z=mix(p[a*3+2],p[b*3+2],t),dir=V(x-cx,0,z-cz).normalize(),amp=1.6+.8*Math.sin(i/N*TAU*5+phase);
    if(groundY(x+dir.x*amp,z+dir.z*amp)>.2){rings.push(null);continue}
    rings.push([V(x+dir.x*.25,.24,z+dir.z*.25),V(x+dir.x*amp,.24,z+dir.z*amp)]);
   }
   for(let i=0;i<N;i++){
    const a=rings[i],b=rings[(i+1)%N];if(!a||!b||Math.sin(i*1.13+phase)>.92)continue;
    const k=foamP.length/3;for(const v of [...a,...b])foamP.push(...v.toArray());
    for(const col of [white,outer,white,outer])foamC.push(col.r,col.g,col.b);
    foamI.push(k,k+2,k+1,k+1,k+2,k+3);
   }
  }
 }
 const geo=new THREE.BufferGeometry();
 geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3));geo.setAttribute('color',new THREE.Float32BufferAttribute(c,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
 geo.setIndex(ix);geo.computeVertexNormals();
 const q=128,texels=new Uint8Array(q*q*4),rand=rng(9823);
 for(let j=0;j<q;j++)for(let i=0;i<q;i++){
  const u=i/q*TAU,v=j/q*TAU,k=(j*q+i)*4;
  const thinBed=Math.pow(.5+.5*Math.sin(8*v+.65*Math.sin(u*2+v)+.38*Math.sin(u*5-v)),12);
  const channel=Math.pow(.5+.5*Math.sin(u*7+.48*Math.sin(v*3)+.5*Math.sin(v-u*2)),18);
  const grain=.5+.5*Math.sin(u*17+v*19+Math.sin(u*3-v*2)),mineral=.5+.5*Math.sin(u*5+v*3+.57*Math.sin(v*7));
  const value=226+8*mineral+5*grain-19*thinBed-21*channel+12*(rand()-.5);
  texels[k]=Math.round(value);texels[k+1]=Math.round(value-2*mineral);texels[k+2]=Math.round(value-5*mineral);texels[k+3]=255;
 }
 const map=new THREE.DataTexture(texels,q,q);map.colorSpace=THREE.SRGBColorSpace;map.wrapS=map.wrapT=THREE.RepeatWrapping;map.minFilter=THREE.LinearMipmapLinearFilter;map.magFilter=THREE.LinearFilter;map.generateMipmaps=true;map.anisotropy=2;map.needsUpdate=true;
 mesh(group,geo,std(0xffffff,.018,.94,{vertexColors:true,side:THREE.DoubleSide,map}),V(),null,null,'TIDELINE_WESTERN_WAVE_CUT_HEADLAND');
 const fg=new THREE.BufferGeometry();fg.setAttribute('position',new THREE.Float32BufferAttribute(foamP,3));fg.setAttribute('color',new THREE.Float32BufferAttribute(foamC,3));fg.setIndex(foamI);fg.computeVertexNormals();
 const foam=mesh(group,fg,std(0xffffff,.02,.72,{vertexColors:true,transparent:true,opacity:.62,depthWrite:false,side:THREE.DoubleSide}),V(),null,null,'TIDELINE_HEADLAND_BREAKERS');
 foam.renderOrder=7;return foam.material;
}
function buildTideline(group,mobile,skyTexture){
 const terrain=heightfield(group,coastGround,coastColor,[-1700,1750,-1500,1750],mobile,'TIDELINE_ARCHIPELAGO'),{groundY,dist}=terrain;splitNativeTerrain(terrain.mesh);
 const sea=water(skyTexture);mesh(group,seaGeometry(groundY,mobile),sea.m,V(),null,null,'TIDELINE_OCEAN');const surf=shorelineFoam(group,groundY,mobile);
 const {boats,yacht,lens}=coastProps(group,mobile,groundY,dist),r=rng(621),spray=[],headlandSurf=westernHeadland(group,mobile,groundY);
 for(let i=0;i<(mobile?54:95);i++){const is=ISLANDS[i%ISLANDS.length],a=r()*TAU;spray.push([is[0]+Math.cos(a)*is[2]*.97,.5,is[1]+Math.sin(a)*is[3]*.97])}
 const wind=pfx(group,spray,'spray');let t=0;
 return {groundY,update(camera,dt){t+=Number.isFinite(dt)?dt:0;sea.time.value=wind.value=t;surf.opacity=.58+.08*Math.sin(t*1.6);headlandSurf.opacity=surf.opacity;lens.rotation.y=t*.34;yacht.position.set(25+Math.sin(t*.025)*22,.27+Math.sin(t*1.5)*.12,-450+Math.cos(t*.025)*8);yacht.rotation.y=-.68+Math.sin(t*.025)*.15;yacht.rotation.z=Math.sin(t*1.2)*.035;for(const {boat,i} of boats){const a=t*.025+i*1.8;boat.position.set(-820-i*28+Math.sin(a)*22,Math.sin(a*2.1)*.24,90+i*68+Math.cos(a)*30);boat.rotation.y=-a;boat.rotation.z=Math.sin(a*4)*.025}}}
}
const VENT={x:-37,z:-260};
const LAVA_CHANNELS=[
 {w:30,points:[[-88,-176],[-190,-117],[-252,5],[-200,150],[-105,265],[24,320],[165,440],[300,470]]},
 {w:30,points:[[38,-188],[132,-115],[243,-40],[322,95],[385,155],[460,230],[510,390],[554,520]]},
 {w:34,points:[[-77,-300],[-170,-395],[-320,-385],[-450,-302],[-485,-140],[-405,-15],[-342,107],[-245,242]]}
];
const POOLS=[{x:32,z:322,rx:85,rz:48},{x:308,z:483,rx:90,rz:45},{x:535,z:570,rx:57,rz:55},{x:-240,z:260,rx:76,rz:47},{x:315,z:63,rx:89,rz:60},{x:398,z:251,rx:88,rz:62},{x:119,z:78,rx:64,rz:44}];
function segmentDist(x,z,a,b){const vx=b[0]-a[0],vz=b[1]-a[1],t=clamp(((x-a[0])*vx+(z-a[1])*vz)/(vx*vx+vz*vz),0,1);return Math.hypot(x-a[0]-vx*t,z-a[1]-vz*t)}
function baseCaldera(x,z){
 const xx=(x-VENT.x)/1.08,zz=(z-VENT.z)/.93,d=Math.hypot(xx,zz),a=Math.atan2(zz,xx);
 const peak=Math.exp(-(((d-172)/143)**2));
 let h=-12+peak*234+25*Math.sin(a*8+.4)*peak+12*Math.sin(a*17+1.3)*peak;
 const ravines=(Math.sin(a*11+d*.013)+.38*Math.sin(a*23+d*.022+1.8));h+=peak*(ravines*12+noise(x*1.6,z*1.6)*11);
 h+=Math.exp(-(((d-250)/175)**2))*(4.8*Math.sin(a*15+d*.034)+3.4*Math.sin(a*27-d*.047));
 h+=noise(x,z)*14+31*Math.exp(-(((Math.hypot(x+580,z-580)-140)/220)**2))*Math.sin(x*.013+z*.018+1.1);
 h+=35*Math.exp(-(((Math.hypot(x-760,z-130)-80)/220)**2));
 if(d<94)h=mix(153,h,smooth(65,94,d));
 return h
}
function calderaGround(x,z){
 let h=baseCaldera(x,z);
 for(const c of LAVA_CHANNELS){let d=Infinity;for(let i=1;i<c.points.length;i++)d=Math.min(d,segmentDist(x,z,c.points[i-1],c.points[i]));h-=15*(1-smooth(c.w*.38,c.w*2,d))}
 for(const p of POOLS){let d=Math.hypot((x-p.x)/p.rx,(z-p.z)/p.rz);h=Math.min(h,mix(-25,h,smooth(.80,1.32,d)))}
 return h
}
const basalt=C(0x4b4443),ash=C(0x786e60),rust=C(0x7d4b38),char=C(0x29282d);
function calderaColor(x,z,y){
 const g=Math.hypot(baseCaldera(x+4,z)-baseCaldera(x-4,z),baseCaldera(x,z+4)-baseCaldera(x,z-4))/8;
 let n=noise(x,z),stripe=.5+.5*Math.sin(y*.28+x*.014+z*.012+noise(x*.23,z*.23)*.6),oxid=.5+.5*Math.sin(y*.092+x*.018-z*.011);
 return basalt.clone().lerp(ash,smooth(.13,.65,n)*.52).lerp(rust,smooth(8,45,y)*smooth(.32,.85,oxid)*.6)
 .lerp(char,smooth(.16,.75,g)*.32).multiplyScalar(.78+.28*stripe+.18*n);
}
function thermalTile(N,data,srgb=true){
 const t=new THREE.DataTexture(data,N,N);if(srgb)t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=2;t.needsUpdate=true;return t
}
function lavaMaterial(){
 // Original periodic cell field: cool solid basalt rafts with orange-yellow incandescent
 // fissures and irregular convective eddies. Diffuse and emissive maps are independent.
 const N=256,data=new Uint8Array(N*N*4),emit=new Uint8Array(N*N*4),rand=rng(972),K=7,points=Array.from({length:K*K},()=>[.19+rand()*.62,.19+rand()*.62,rand()]);
 function cell(x,y){let ix=Math.floor(x),iy=Math.floor(y),d1=1e8,d2=1e8,seed=0;
  for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
   const cx=ix+i,cy=iy+j,p=points[((cy%K+K)%K)*K+(cx%K+K)%K],dx=x-cx-p[0],dy=(y-cy-p[1])*1.06,d=dx*dx+dy*dy;
   if(d<d1){d2=d1;d1=d;seed=p[2]}else if(d<d2)d2=d
  }return [Math.sqrt(d2)-Math.sqrt(d1),seed,Math.sqrt(d1)]
 }
 for(let y=0;y<N;y++)for(let x=0;x<N;x++){
  const u=x/N*K,w=y/N*K,warp=.34*Math.sin(w*TAU/K*3)+.22*Math.sin((u+w)*TAU/K*2)+.12*Math.cos(w*TAU/K*5),v=w+.36*Math.sin(u*TAU/K*2)+.12*Math.sin((u-w)*TAU/K*3);
  const [edge,seed,dist]=cell(u+warp,v);
  const ripple=.5+.5*Math.sin(u*TAU/K*5+v*TAU/K*3+Math.sin(v*TAU/K*6)),flow=.5+.23*Math.sin((u+v)*TAU/K*2)+.18*Math.sin((u-v)*TAU/K*3+Math.sin(v*TAU/K*2))+.09*Math.cos(u*TAU/K*5),melt=smooth(.33,.68,flow);
  const thin=1-smooth(.025+.03*seed,.14+.13*melt,edge),wide=1-smooth(.05,.26+.22*melt,edge);
  // The center can be a cooling plate or a hot opening; bright seams trace cell edges.
  const open=smooth(.62,.94,seed)*smooth(.17,.48,dist)*.42,hot=clamp(melt*.70+thin*(.82-.20*melt)+wide*.21+open+(.06+.10*ripple),0,1),k=(y*N+x)*4;
  const h=smooth(.24,.78,hot),glowLevel=hot**1.7;
  data[k]=Math.round(mix(38+seed*22,255,h));data[k+1]=Math.round(mix(29+seed*14,130,hot**2.25));data[k+2]=Math.round(mix(25+seed*10,31,hot**4));data[k+3]=255;
  emit[k]=Math.round(255*glowLevel);emit[k+1]=Math.round(168*hot**3.5);emit[k+2]=Math.round(44*hot**6);emit[k+3]=255;
 }
 const map=thermalTile(N,data),emissiveMap=thermalTile(N,emit);
 const m=std(0xffd2a0,.13,.82,{map,emissiveMap,emissive:0xffd0a0,emissiveIntensity:2.15,side:THREE.DoubleSide});m.name='Moving magma / cool basalt crust';
 const time={value:0};return {m,time,advance(t){map.offset.set(t*.012%1,t*.038%1);emissiveMap.offset.copy(map.offset);m.emissiveIntensity=2.04+.13*Math.sin(t*.8)}}
}
function calderaTerrainDetail(terrain){
 // Original coherent micro-relief tile (used only by the Caldera world).
 const N=128,d=new Uint8Array(N*N*4),b=new Uint8Array(N*N*4),r=rng(9031),grids=[5,13,29].map(n=>({n,v:Array.from({length:n*n},r)}));
 function field(x,y){let v=0;for(let i=0;i<grids.length;i++){
  const {n,v:g}=grids[i],u=((x/N*n%n)+n)%n,w=((y/N*n%n)+n)%n,a=Math.floor(u),b=Math.floor(w),fx=smooth(0,1,u-a),fz=smooth(0,1,w-b);
  v+=mix(mix(g[b*n+a],g[b*n+(a+1)%n],fx),mix(g[((b+1)%n)*n+a],g[((b+1)%n)*n+(a+1)%n],fx),fz)*[.57,.28,.15][i]
 }return v}
 for(let y=0;y<N;y++)for(let x=0;x<N;x++){const h=field(x,y),k=(y*N+x)*4,nx=(field(x-1,y)-field(x+1,y))*1.7,ny=(field(x,y-1)-field(x,y+1))*1.7,l=Math.hypot(nx,ny,1),val=clamp(195+(h-.5)*128+r()*6,124,255);d[k]=d[k+1]=d[k+2]=val;d[k+3]=255;b[k]=127.5+127.5*nx/l;b[k+1]=127.5+127.5*ny/l;b[k+2]=127.5+127.5/l;b[k+3]=255}
 const m=terrain.mesh.material;m.map?.dispose();m.map=thermalTile(N,d,false);m.normalMap=thermalTile(N,b,false);m.normalScale=new THREE.Vector2(.54,.54);m.needsUpdate=true;
}
function riverMesh(c,groundY){
 const positions=[],indices=[],uv=[],curve=new THREE.CatmullRomCurve3(c.points.map(p=>V(p[0],0,p[1])),false,'centripetal'),N=Math.ceil(curve.getLength()/5.5);
 const topLimit=corridor();
 for(let i=0;i<=N;i++){
  const t=i/N,p=curve.getPointAt(t),d=curve.getTangentAt(t),cross=V(d.z,0,-d.x),w=c.w*(.82+.23*Math.sin(t*19.1)+.09*Math.sin(t*71));
  for(let j=0;j<5;j++){let v=p.clone().addScaledVector(cross,(j/4-.5)*w),y=groundY(v.x,v.z)+1.05;positions.push(v.x,Math.min(topLimit(v.x,v.z,y),y),v.z);uv.push(j/4,t*curve.getLength()/49)}
  if(i<N)for(let j=0;j<4;j++){const a=i*5+j,b=a+1,c=a+5,d=c+1;indices.push(a,b,c,b,d,c)}
 }
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();
 return g
}
function lavaBanks(group,groundY,mobile){
 const positions=[],colors=[],idx=[],black=C(0x282529),brown=C(0x755742),ochre=C(0x9d6040),topLimit=corridor();
 for(const c of LAVA_CHANNELS){const path=new THREE.CatmullRomCurve3(c.points.map(q=>V(q[0],0,q[1])),false,'centripetal'),N=Math.ceil(path.getLength()/(mobile?10:6));
  for(const sign of [-1,1]){
   let base=positions.length/3;
   for(let i=0;i<=N;i++){
    const t=i/N,p=path.getPointAt(t),d=path.getTangentAt(t),cross=V(d.z,0,-d.x),w=c.w*(.82+.23*Math.sin(t*19.1)+.09*Math.sin(t*71));
    for(let j=0;j<3;j++){const q=p.clone().addScaledVector(cross,sign*(w*.5+j*(j===1?3.2:3.9))),n=noise(q.x,q.z),lift=j===1?2.4+n*1.7:.5,y=groundY(q.x,q.z)+lift;
     positions.push(q.x,Math.min(y,topLimit(q.x,q.z,y)),q.z);
     const color=(j===0?black:j===1?brown:ochre).clone().multiplyScalar(.87+n*.2);colors.push(color.r,color.g,color.b)
    }
    if(i<N)for(let j=0;j<2;j++){const a=base+i*3+j,b=a+1,c=a+3,d=c+1;idx.push(a,c,b,b,c,d)}
   }
  }
 }
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.setIndex(idx);g.computeVertexNormals();
 mesh(group,g,std(0xffffff,.08,.94,{vertexColors:true,side:THREE.DoubleSide}),V(),null,null,'FRACTURED_LAVA_CHANNEL_BANKS');
}
function poolMesh(p,groundY,mobile){
 const N=mobile?36:60,positions=[],inds=[],uv=[];
 for(let i=0;i<=N;i++){let a=TAU*i/N,d=.91+noise(Math.cos(a)*100,Math.sin(a)*100)*.07;
 for(const r of [0,.5,1]){const x=p.x+Math.cos(a)*p.rx*d*r,z=p.z+Math.sin(a)*p.rz*d*r;positions.push(x,groundY(x,z)+.7,z);uv.push(x/64,z/64)}
 if(i<N)for(let j=0;j<2;j++){const a=i*3+j,b=a+1,c=a+3,d=c+1;inds.push(a,b,c,b,d,c)}}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(inds);g.computeVertexNormals();return g;
}
function cooledLavaCrust(group,groundY,mobile){
 // Big fractured, dark rafts on the margins of molten pools. Slightly raised
 // above the emissive surface, they provide real occlusion and irregular silhouettes.
 const p=[],c=[],idx=[],r=rng(1847),center=C(0x2c292b),border=C(0x6b4434);
 for(const pool of POOLS)for(let n=0;n<(mobile?5:8);n++){
  const a=r()*TAU,d=.6+r()*.25,x=pool.x+Math.cos(a)*pool.rx*d,z=pool.z+Math.sin(a)*pool.rz*d,rad=3.1+r()*6.5,N=5+Math.floor(r()*3),base=p.length/3;
  const y=groundY(x,z)+1.8;p.push(x,y,z);c.push(center.r,center.g,center.b);
  for(let i=0;i<N;i++){const ang=a+TAU*i/N,rr=rad*(.68+r()*.42),xx=x+Math.cos(ang)*rr,zz=z+Math.sin(ang)*rr*.79,yy=groundY(xx,zz)+1.4+r()*.34;p.push(xx,yy,zz);const col=center.clone().lerp(border,.24+r()*.28);c.push(col.r,col.g,col.b)}
  for(let i=0;i<N;i++)idx.push(base,base+1+i,base+1+(i+1)%N)
 }
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('color',new THREE.Float32BufferAttribute(c,3));g.setIndex(idx);g.computeVertexNormals();mesh(group,g,std(0xffffff,.03,.95,{vertexColors:true,side:THREE.DoubleSide}),V(),null,null,'COOLED_LAVA_CRUST_RAFTS');
}
function signMat(text){
 if(typeof document==='undefined')return glow(0xf1bb75);
 const canvas=document.createElement('canvas');canvas.width=512;canvas.height=96;const ctx=canvas.getContext('2d');
 if(!ctx)return glow(0xf1bb75);
 ctx.fillStyle='#252c32';ctx.fillRect(0,0,512,96);ctx.strokeStyle='#c8a164';ctx.lineWidth=4;ctx.strokeRect(4,4,504,88);
 ctx.font='bold 34px sans-serif';ctx.textAlign='center';ctx.fillStyle='#f7e9bc';ctx.fillText(text,256,45);
 ctx.font='14px sans-serif';ctx.fillStyle='#d3b77e';ctx.fillText('VANTA ENERGY  /  SECTOR 05',256,70);
 const t=new THREE.CanvasTexture(canvas);t.colorSpace=THREE.SRGBColorSpace;return std(0xffffff,.05,.82,{map:t,emissive:0xffbb64,emissiveIntensity:.09})
}
function jointedBasalt(mobile){
 const N=mobile?6:8,H=5,p=[],c=[],idx=[],edge=C(0x353236),warm=C(0x68534a),dark=C(0x242427);
 const radii=[1.06,.98,.99,.89,.83,.71];
 for(let j=0;j<=H;j++)for(let i=0;i<=N;i++){
  const a=i/N*TAU,t=j/H,r=radii[j]*(.89+.1*Math.cos(a*3+.5)+.075*Math.sin(a*2+t*6));
  const x=Math.cos(a)*r+t*.10,z=Math.sin(a)*r-t*.09,y=t+(j===H?.075*Math.sin(a*3+.6):.019*Math.sin(a*4+t*9));
  p.push(x,y,z);const col=edge.clone().lerp(warm,(Math.sin(t*27+a*.7)*.5+.5)*.53).lerp(dark,smooth(.65,1,t)*.48);c.push(col.r,col.g,col.b);
  if(j<H&&i<N){const a=j*(N+1)+i,b=a+1,c=a+N+1,d=c+1;idx.push(a,b,c,b,d,c)}
 }
 const top=p.length/3;p.push(.1,1.02,-.09);c.push(dark.r,dark.g,dark.b);for(let i=0;i<N;i++)idx.push(H*(N+1)+i,H*(N+1)+i+1,top);
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('color',new THREE.Float32BufferAttribute(c,3));g.setIndex(idx);g.computeVertexNormals();return g
}
function geothermalExchange(B,groundY,dist,palette){
 // A purpose-built geothermal exchange station in the basin on the approach to the
 // preview bend, entirely outside the racing corridor. Tall separator stacks,
 // armored heat exchangers, bridge-facing catwalk and ribbed piping.
 const {metal,dark,concrete,safety,heat,lamp}=palette,base=V(280,0,270),steam=[];
 const gy=point=>groundY(point.x,point.z),floor=Math.max(20,groundY(base.x,base.z)+4),q=new THREE.Quaternion().setFromEuler(new THREE.Euler(0,.45,0)),at=(x,z,y)=>V(x,y,z).applyQuaternion(q).add(base);
 // Platform has deep stilt supports over uneven basalt, with amber perimeter lights.
 for(const x of [-29,0,29])for(const z of [-16,16]){const p=at(x,z,0),y=gy(p);if(dist(p.x,p.z)<22)continue;B.column(concrete,V(p.x,(y+floor)/2,p.z),V(2.0,Math.max(1,floor-y),2.0))}
 B.box(concrete,at(0,0,floor),V(68,3.1,42),q);
 B.box(dark,at(0,0,floor+2.3),V(66,1.7,40),q);
 for(const z of [-19,19])for(let i=0;i<9;i++)B.box(lamp,at(-30+i*7.5,z,floor+3.4),V(1.4,.5,1.2),q);
 // Main separator stacks and condenser blades.
 for(const [x,z,h,rad] of [[12,-14,52,8.2],[0,0,41,7],[-12,14,61,7.5]]){
  B.column(concrete,at(x,z,floor+3),V(rad+1,5,rad+1),q);
  B.column(metal,at(x,z,floor+4+h*.5),V(rad,h,rad),q);
  for(const t of [.12,.37,.63,.88])B.column(dark,at(x,z,floor+4+h*t),V(rad+.7,2.7,rad+.7),q);
  B.column(safety,at(x,z,floor+h+4.8),V(rad+.9,3,rad+.9),q);B.column(dark,at(x,z,floor+h+7),V(rad*.82,2.4,rad*.82),q);
  const a=at(x,z,floor+h+9);steam.push(a.toArray());
  for(const side of [-1,1]){const a=at(x+side*(rad+.6),z,floor+15),b=at(x+side*(rad+.6),z,floor+h-2);B.beam(lamp,a,b,.43,true)}
 }
 // A high service gantry connects the separator towers above the condenser hall.
 const a=at(12,-14,floor+35),b=at(-12,14,floor+35);
 B.beam(metal,a,b,3.2);B.beam(safety,a.clone().add(V(0,2.4,0)),b.clone().add(V(0,2.4,0)),.85);
 for(let i=0;i<5;i++){const p=a.clone().lerp(b,i/4);B.box(lamp,p.clone().add(V(0,1.4,0)),V(1.4,.65,1.4),q)}
 // Low equipment bank and working thick pipes to the stacks.
 for(let i=0;i<5;i++){
  const x=-26+i*13,center=at(x,-12,floor+5);B.box(metal,center,V(11,8.2,10),q);
  for(let j=0;j<4;j++)B.box(dark,at(x-4.2+j*2.8,-17.1,floor+5),V(.9,7,1.5),q);
  B.box(safety,at(x,-12,floor+9.5),V(10,1,9.3),q);
 }
 for(const z of [-17,17]){const a=at(-33,z,floor+13),b=at(33,z,floor+13);B.beam(metal,a,b,1.85,true);B.beam(heat,a.clone().add(V(0,2.1,0)),b.clone().add(V(0,2.1,0)),.46,true)}
 for(const x of [-29,0,29]){B.beam(dark,at(x,-17,floor+3),at(x,-17,floor+13),1.8,true);B.beam(dark,at(x,17,floor+3),at(x,17,floor+13),1.8,true)}
 // A gantry frame above the plant, not above the roadway.
 for(const x of [-30,30]){B.beam(safety,at(x,-10,floor+2),at(x,-10,floor+31),2.1);B.beam(dark,at(x,-10,floor+19),at(x,10,floor+30),1.5)}
 B.beam(safety,at(-30,-10,floor+31),at(30,-10,floor+31),2.4);B.beam(dark,at(-30,-10,floor+25),at(30,-10,floor+25),1.0);
 return {steam,sign:at(8,-10,floor+39),rotation:2.095}
}
// Late-sector loop cooling plant and high-return insulated pipe viaduct.
// The course's Thermal Station midpoint has its own real architectural landmark;
// all following piping is outside the lane except deliberately high-clearance gantries.
function exchangeFan(group,pos,rotation,mobile){
 const root=new THREE.Group();root.position.copy(pos);root.rotation.y=rotation;root.name='CALDERA_AXIAL_HEAT_EXCHANGER_FAN';group.add(root);
 // A real annular casing and protective spokes in front of an inset dark rotor.
 const N=mobile?16:24,positions=[],colors=[],idx=[],dark=C(0x21262b),steel=C(0x718087),gold=C(0xbc8b49);
 function tri(a,b,c,col){const k=positions.length/3;positions.push(...a,...b,...c);for(let i=0;i<3;i++)colors.push(col.r,col.g,col.b);idx.push(k,k+1,k+2)}
 for(let i=0;i<N;i++){
  const a=i/N*TAU,b=(i+1)/N*TAU,P=(r,t,z)=>[Math.cos(t)*r,Math.sin(t)*r,z];
  tri(P(0,a,-.35),P(4.25,a,-.35),P(4.25,b,-.35),dark);
  tri(P(3.72,a,.1),P(4.3,a,.1),P(4.3,b,.1),i%4===0?gold:steel);tri(P(3.72,a,.1),P(4.3,b,.1),P(3.72,b,.1),i%4===0?gold:steel)
 }
 for(let i=0;i<6;i++){const a=i/6*TAU,x=Math.cos(a),y=Math.sin(a),q=.07;
  tri([-.13*y,.13*x,.20],[.13*y,-.13*x,.20],[x*3.8+y*q,y*3.8-x*q,.20],steel);
  tri([-.13*y,.13*x,.20],[x*3.8+y*q,y*3.8-x*q,.20],[x*3.8-y*q,y*3.8+x*q,.20],steel)
 }
 const housing=new THREE.BufferGeometry();housing.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));housing.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));housing.setIndex(idx);housing.computeVertexNormals();
 mesh(root,housing,std(0xffffff,.4,.55,{vertexColors:true,side:THREE.DoubleSide}),V(),null,null,'HEAT_EXCHANGER_FAN_CASING');
 const blades=[],bi=[],bc=[],alloy=C(0x8d9ba0),bladeDark=C(0x58666d);
 for(let i=0;i<6;i++){
  const a=i/6*TAU,pts=[[.55,a-.23],[1.37,a-.35],[3.45,a-.08],[3.47,a+.21],[1.65,a+.22],[.55,a+.14]],n=blades.length/3;
  for(let j=0;j<pts.length;j++){let [r,t]=pts[j];blades.push(Math.cos(t)*r,Math.sin(t)*r,-.07+.035*Math.sin(j));const c=alloy.clone().lerp(bladeDark,j%2*.36);bc.push(c.r,c.g,c.b)}
  for(let j=1;j<pts.length-1;j++)bi.push(n,n+j,n+j+1)
 }
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(blades,3));g.setAttribute('color',new THREE.Float32BufferAttribute(bc,3));g.setIndex(bi);g.computeVertexNormals();
 return mesh(root,g,std(0xffffff,.55,.46,{vertexColors:true,side:THREE.DoubleSide}),V(),null,null,'HEAT_EXCHANGER_ROTATING_BLADES');
}
function thermalReturnLoop(B,groundY,dist,palette){
 const {metal,dark,concrete,safety,heat,lamp}=palette,steam=[],signs=[],fans=[];
 const s0=LENGTH*.709,s1=LENGTH*.773,side=1,off=HALF_WIDTH+24;
 // Twin elevated insulated return conduits follow the bend at a safe offset,
 // with regular structural supports rooted deeply in the actual caldera floor.
 for(let pipe=0;pipe<2;pipe++){
  let prev=null;const N=B.mobile?23:35;
  for(let i=0;i<=N;i++){
   const s=mix(s0,s1,i/N),p=point(s,side*(off+pipe*4.8),0),road=sample(s,{});
   p.y=road.y+4.7+pipe*3.1;
   if(prev)B.beam(pipe===0?metal:dark,prev,p,2.65,true);prev=p;
   if(i%3===0||i===N){
    const up=V(p.x,p.y,p.z),gy=groundY(p.x,p.z);
    B.column(dark,V(p.x,p.y,p.z),V(2.87,1.45,2.87),new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI/2,yaw(s),0)));
    if(pipe===0){
     const a=point(s,side*(off+2.4),0),g=groundY(a.x,a.z),h=road.y+1.4,q=new THREE.Quaternion().setFromEuler(new THREE.Euler(0,yaw(s),0));
     B.box(concrete,V(a.x,(g+h)/2,a.z),V(3.9,Math.max(1,h-g),3.9),q);B.box(safety,V(a.x,h-1.8,a.z),V(4.6,2.0,4.6),q);
     const l=point(s,side*(off-2),0),r=point(s,side*(off+9),0);l.y=r.y=h;B.beam(metal,l,r,1.75);
     B.beam(dark,V(a.x,g+Math.min(6,(h-g)*.18),a.z),V(l.x,h,l.z),.86);
     B.box(lamp,V(a.x,h+1,a.z),V(1.3,.72,1.3),q)
    }
   }
  }
 }
 // Two side-hung high-clearance pipe portals. Amber structural hazard bands,
 // insulated lines and high signboard communicate the thermal station theme.
 for(const f of [.731,.755]){
  const s=LENGTH*f,p=sample(s,{}),span=HALF_WIDTH+7.8,h=p.y+19.8,q=new THREE.Quaternion().setFromEuler(new THREE.Euler(0,yaw(s),0));
  for(const k of [-1,1]){
   const g=point(s,k*span,0),foot=groundY(g.x,g.z);
   B.box(concrete,V(g.x,(foot+h)/2,g.z),V(4.2,Math.max(1,h-foot),4.2),q);
   for(let j=0;j<3;j++)B.box(j===1?dark:safety,V(g.x,h-2.0-j*2.5,g.z),V(5.1,1.6,5.0),q);
   const outer=point(s,k*(span+5),0),a=V(g.x,h-9,g.z),b=V(outer.x,h+2.5,outer.z);B.beam(metal,a,b,1.55)
  }
  for(let i=0;i<2;i++){const a=point(s+(i-.5)*4.0,-span-1,0),b=point(s+(i-.5)*4.0,span+1,0);a.y=b.y=h+i*2.45;B.beam(i?dark:metal,a,b,2.2,true)}
  const l=point(s,-span,0),r=point(s,span,0);l.y=r.y=h+4.2;B.beam(safety,l,r,2.1);
  for(const k of [-1,1]){const p=point(s,k*(span-1.0),0);B.box(lamp,V(p.x,h-3,p.z),V(1.1,.75,1.1),q)}
  const board=point(s,0,0);board.y=h+6.6;signs.push({pos:board,rotation:yaw(s)+PI,txt:f<.74?'THERMAL RETURN LOOP':'PRESSURE RELIEF'});
 }
 // Heat exchanger and pressure-relief platform inside the turn at 73.7%.
 const s=LENGTH*.738,track=sample(s,{}),center=point(s,side*(HALF_WIDTH+78),0),q=new THREE.Quaternion().setFromEuler(new THREE.Euler(0,yaw(s),0)),floor=track.y-10.5;
 const at=(x,z,y)=>V(x,y,z).applyQuaternion(q).add(V(center.x,0,center.z));
 // Steel/stone piling beneath the platform, with diagonal braces to the true terrain.
 for(const x of [-28,0,28])for(const z of [-13,13]){
  const p=at(x,z,0),g=groundY(p.x,p.z);if(dist(p.x,p.z)<26)continue;
  B.column(concrete,V(p.x,(g+floor)/2,p.z),V(2.7,Math.max(1,floor-g),2.7));
  const b=at(x+7*Math.sign(-x||1),z,0);B.beam(dark,V(p.x,g+Math.min(6,(floor-g)*.18),p.z),V(b.x,floor,b.z),1.25)
 }
 B.box(concrete,at(0,0,floor),V(66,3.0,34),q);B.box(dark,at(0,0,floor+2.2),V(64,1.5,32),q);
 // Real two rows of ribbed fin banks with diagonal struts and bright pipe headers.
 for(const [x,z] of [[-21,-6],[0,-6],[21,-6]]){
  B.box(metal,at(x,z,floor+8),V(17,11.8,12),q);
  for(let k=0;k<7;k++)B.box(dark,at(x-7.1+k*2.35,z-6.2,floor+8),V(.7,11.3,1.2),q);
  B.box(safety,at(x,z,floor+14.3),V(17.8,.95,12.9),q);B.box(lamp,at(x,z-6.9,floor+12.6),V(12,.4,.4),q);
  const a=at(x-8,5,floor+14.0),b=at(x+8,5,floor+14.0);B.beam(metal,a,b,2.6,true)
 }
 // Two pressure-separator towers and hot-loop exhausts rise from behind the coolers.
 for(const [x,h,rd] of [[-15,31,5.4],[16,39,6.5]]){
  const z=8;B.column(metal,at(x,z,floor+3+h/2),V(rd,h,rd));
  for(const f of [.12,.45,.78])B.column(dark,at(x,z,floor+3+h*f),V(rd+.6,1.7,rd+.6));
  B.column(safety,at(x,z,floor+h+3),V(rd+.85,2.2,rd+.85));B.column(dark,at(x,z,floor+h+5.3),V(rd*.83,2.2,rd*.83));
  const p=at(x,z,floor+h+8.0);steam.push(p.toArray());
  for(const t of [-1,1])B.beam(lamp,at(x+t*rd*.8,z-1,floor+10),at(x+t*rd*.8,z-1,floor+h-1),.36,true)
 }
 // Service catwalks and return headers with clearly separated pedestrian rails.
 for(const z of [-15,15]){
  const a=at(-32,z,floor+5),b=at(32,z,floor+5);B.beam(safety,a,b,1.4);
  B.beam(metal,a.clone().add(V(0,1.5,0)),b.clone().add(V(0,1.5,0)),.22,true);
  for(let i=0;i<8;i++){const p=at(-28+i*8,z,floor+6.5);B.column(metal,p,V(.28,2.2,.28));B.box(lamp,at(-28+i*8,z,floor+4.8),V(1.0,.42,.9),q)}
 }
 const board=at(0,-13,floor+17.4);signs.push({pos:board,rotation:yaw(s)+PI,txt:'BASIN HEAT EXCHANGE'});
 // Road-facing banks have real slowly spinning axial fans on their exterior.
 for(const z of [-8,4]){
  const fan=exchangeFan(B.group,at(31,z,floor+9.0),yaw(s)+PI/2,B.mobile);fans.push(fan)
 }
 return {steam,signs,fans};
}
// Fractured volcanic glass shards: irregular faceted slabs with an uneven
// profile and true angular cleavage faces, not cylindrical scenery.
function obsidianGeometry(mobile,variant=0){
 const N=mobile?6:8,H=5,p=[],cols=[],idx=[];
 const cold=C(0x22282e),blue=C(0x455159),brown=C(0x5f4740),jet=C(0x151b20);
 const levels=[0,.13,.34,.59,.83,1],profiles=variant?[1.12,1.02,.95,.83,.70,.49]:[1.03,.95,.85,.71,.55,.29];
 for(let j=0;j<=H;j++)for(let i=0;i<=N;i++){
  const a=i/N*TAU,t=levels[j],r=profiles[j]*(.88+.12*Math.cos(a*3.0+t*4.7)+.11*Math.sin(a*2+t*2.8));
  const x=Math.cos(a)*r+t*(variant?.16:.29)+.08*Math.sin(t*6+a),z=Math.sin(a)*r-t*(variant?.10:.21)+.08*Math.cos(t*8-a),y=t+(j===H?(variant?.075:.12)*Math.sin(a*2+.39):.033*Math.sin(a*3+t*11)*Math.sin(t*PI));
  p.push(x,y,z);const edge=(Math.sin(a*2.4+t*4.8)*.5+.5),col=cold.clone().lerp(blue,edge*.56).lerp(brown,(Math.sin(t*18+a)*.5+.5)*.28).lerp(jet,smooth(.50,1,t)*.32);
  cols.push(col.r,col.g,col.b);if(j<H&&i<N){let a=j*(N+1)+i,b=a+1,c=a+N+1,d=c+1;idx.push(a,b,c,b,d,c)}
 }
 const tip=p.length/3;p.push(variant?.12:.24,variant?.99:1.03,variant?-.06:-.12);cols.push(jet.r,jet.g,jet.b);for(let i=0;i<N;i++)idx.push(H*(N+1)+i,H*(N+1)+i+1,tip)
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('color',new THREE.Float32BufferAttribute(cols,3));g.setIndex(idx);g.computeVertexNormals();return g;
}
function obsidianFaults(B,groundY,dist){
 const r=rng(6117),geo=obsidianGeometry(B.mobile),slab=obsidianGeometry(B.mobile,1),mat=std(0xffffff,.33,.47,{vertexColors:true,flatShading:true,side:THREE.DoubleSide}),chips=std(0x383940,.24,.60); 
 // Grouped natural fracture lines follow both sides of the late bend. Their bases
 // extend into actual terrain and their glassy angled planes catch the molten sky.
 // The corridor stays open, with no new collision objects.
 for(const cfg of [[.915,-1,70,4],[.932,1,80,4],[.950,-1,83,3],[.960,1,90,3]]){
  const [f,side,off,count]=cfg;
  for(let i=0;i<(B.mobile?count:count+1);i++){
   const s=LENGTH*f+(i-(count-1)*.5)*21.8+(r()-.5)*13,p=point(s,side*(off+r()*19),0),road=sample(s,{}),rad=10+10*r(),rz=rad*(.62+.34*r());
   if(dist(p.x,p.z)<HALF_WIDTH+rad*1.6+15)continue;
   const ground=groundY(p.x,p.z);let foot=ground;for(let a=0;a<TAU;a+=TAU/8)foot=Math.min(foot,groundY(p.x+Math.cos(a)*rad,p.z+Math.sin(a)*rz));
   const h=clamp(road.y-ground+12+20*r(),26,98),q=new THREE.Quaternion().setFromEuler(new THREE.Euler((r()-.5)*.09,r()*TAU,(r()-.5)*.085));
   B.add(i%3===0?slab:geo,mat,V(p.x,foot-3,p.z),V(rad,h+(ground-foot)*.52,rz),q);
   // Interlocking lower cleavage slabs make the formation read as a solid fault,
   // rather than an even line of detached crystals. Every block is terrain-rooted.
   for(let k=0;k<2;k++){
    const a=r()*TAU,rr=rad*(.52+r()*.48),x=p.x+Math.cos(a)*rr,z=p.z+Math.sin(a)*rr,baseY=groundY(x,z),rad2=rad*(.38+r()*.36);
    if(dist(x,z)<HALF_WIDTH+rad2*1.6+12)continue;let low=baseY;for(let t=0;t<TAU;t+=TAU/6)low=Math.min(low,groundY(x+Math.cos(t)*rad2,z+Math.sin(t)*rad2));
    const rot=new THREE.Quaternion().setFromEuler(new THREE.Euler((r()-.5)*.17,r()*TAU,(r()-.5)*.19));
    B.add(slab,mat,V(x,low-2,z),V(rad2,h*(.39+r()*.22)+(baseY-low)*.35,rad2*(.7+r()*.32)),rot)
   }
   // A few angular chips at the dark fault's feet; no free-floating rubble.
   if(i%2===0)for(let j=0;j<2;j++){let a=r()*TAU,rr=rad*(.95+r()*.45),x=p.x+Math.cos(a)*rr,z=p.z+Math.sin(a)*rr,y=groundY(x,z),k=3+r()*6;
    if(dist(x,z)>HALF_WIDTH+k+8)B.add(B.rock,chips,V(x,y+k*.17,z),V(k,k*.66,k*.78),new THREE.Quaternion().setFromEuler(new THREE.Euler(r()*.28,r()*TAU,r()*.28)))
   }
  }
 }
}
function thermalProps(group,mobile,groundY,dist){
 const B=new Batch(group,mobile),r=rng(2779),pillarGeo=jointedBasalt(mobile),pillarMat=std(0xffffff,.04,.94,{vertexColors:true,side:THREE.DoubleSide}),metal=std(0x61666d,.68,.46),dark=std(0x30363d,.54,.62),concrete=std(0x79716c,.1,.85),safety=std(0xc78d44,.34,.55),heat=glow(0xff783b,.94),lamp=glow(0xffd9a1,1.1);
 // Basalt columns as grouped formations rooted in terrain and outside road.
 for(const center of [[-510,-175],[510,-230],[-550,440],[740,610],[-195,680],[150,-586],[280,320],[220,10],[120,-150]])for(let i=0;i<(mobile?17:34);i++){
  let x=center[0]+(r()-.5)*115,z=center[1]+(r()-.5)*110,y=groundY(x,z),d=dist(x,z);if(d<35)continue;
  let h=7+r()*34,rad=3+r()*6.5,rot=new THREE.Quaternion().setFromEuler(new THREE.Euler(0,r()*TAU,(r()-.5)*.085));let foot=y;
  for(let a=0;a<TAU;a+=TAU/6)foot=Math.min(foot,groundY(x+Math.cos(a)*rad,z+Math.sin(a)*rad));
  B.add(pillarGeo,pillarMat,V(x,foot-2,z),V(rad,h+(y-foot)*.5,rad*(.87+r()*.22)),rot)
 }
 const stationAt=LENGTH*.612;
 // Real plant buildings, pipes and tanks built next to (not on) road.
 for(const sign of [-1,1]){
  for(let i=0;i<6;i++){
   const s=stationAt+(i-2)*32,p=point(s,sign*(HALF_WIDTH+34+(i%2)*17)),d=dist(p.x,p.z);
   if(d<22)continue;const y=groundY(p.x,p.z),height=12+r()*18,rad=6+r()*5;
   B.column(concrete,V(p.x,y+1.4,p.z),V(rad+1,2.8,rad+1));B.column(metal,V(p.x,y+height*.5+2.8,p.z),V(rad,height,rad));
   B.column(dark,V(p.x,y+height+3.8,p.z),V(rad+.5,2,rad+.5));
   for(const dy of [height*.24,height*.78])B.column(safety,V(p.x,y+dy+2.8,p.z),V(rad+.16,.8,rad+.16));
   B.column(lamp,V(p.x,y+height+5.0,p.z),V(.9,1.3,.9));
   const to=point(s+15,sign*(HALF_WIDTH+25));to.y=y+4;
   B.beam(dark,V(p.x,y+4,p.z),to,1.4,true)
  }
 }
 for(const f of [.284,.61]){
  let s=LENGTH*f,p=sample(s,{}),span=HALF_WIDTH+6.5,h=p.y+15,q=new THREE.Quaternion().setFromEuler(new THREE.Euler(0,yaw(s),0));
  for(const k of [-1,1]){
   let pos=point(s,k*span),floor=Math.min(p.y-12,groundY(pos.x,pos.z)),top=V(pos.x,h,pos.z);
   B.box(concrete,V(pos.x,(floor+h)/2,pos.z),V(4.8,h-floor,4.7),q);
   B.box(safety,V(pos.x,h-3.1,pos.z),V(5.6,4,5.6),q);B.box(lamp,V(pos.x,h+1,pos.z),V(1.6,1.2,1.6),q);
  }
  const a=point(s,-span),b=point(s,span);a.y=b.y=h;B.beam(metal,a,b,3.8);
  for(let i=0;i<3;i++){const a=point(s+(i-1)*3,-span-3),b=point(s+(i-1)*3,span+3);a.y=b.y=h-3.3;B.beam(i===1?heat:safety,a,b,.9,true)}
 }
 const exchange=geothermalExchange(B,groundY,dist,{metal,dark,concrete,safety,heat,lamp});
 const late=thermalReturnLoop(B,groundY,dist,{metal,dark,concrete,safety,heat,lamp});obsidianFaults(B,groundY,dist);
 B.flush()
 for(const sig of late.signs){
  const sign=mesh(group,new THREE.PlaneGeometry(33,5.2),signMat(sig.txt),sig.pos,[0,sig.rotation,0],null,'THERMAL_RETURN_SAFETY_SIGN');sign.material.side=THREE.DoubleSide
 }
 const exhSign=mesh(group,new THREE.PlaneGeometry(38,5.5),signMat('GEOTHERMAL EXCHANGE'),exchange.sign,[0,exchange.rotation,0],null,'GEOTHERMAL_EXCHANGE_SIGN');exhSign.material.side=THREE.DoubleSide;
 // Signs as separate panels only on station approach; unique destination label.
 for(const f of [.284,.61]){
  const s=LENGTH*f,p=sample(s,{}),pos=point(s,0,0);pos.y=p.y+17;
  let sign=mesh(group,new THREE.PlaneGeometry(HALF_WIDTH*2+6,4.5),signMat(f<.5?'CRATER RIM':'THERMAL STATION'),pos,[0,yaw(s)+PI,0],null,'THERMAL_SECTOR_GATE');
  sign.material.side=THREE.DoubleSide;
 }
 return {vents:exchange.steam.concat(late.steam),fans:late.fans};
}
function geothermalSteam(group,vents,mobile){
 const pts=[],seeds=[],r=rng(934);
 for(const v of vents)for(let i=0;i<(mobile?11:20);i++){pts.push(v[0]+(r()-.5)*6,v[1]+r()*3,v[2]+(r()-.5)*6);seeds.push(r())}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pts,3));g.setAttribute('seed',new THREE.Float32BufferAttribute(seeds,1));
 const time={value:0},m=new THREE.ShaderMaterial({uniforms:{time},transparent:true,depthWrite:false,
 vertexShader:`uniform float time;attribute float seed;varying float fade;void main(){float t=fract(seed+time*.115);vec3 p=position;p.y+=t*47.;p.x+=t*t*27.+sin(t*5.+seed*32.)*4.;p.z+=t*7.;vec4 v=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;fade=sin(t*3.14159)*(.6+.4*seed);gl_PointSize=clamp((1600.+t*3700.)/max(1.,-v.z),1.,105.);}`,
 fragmentShader:`varying float fade;void main(){float d=length(gl_PointCoord-.5);float a=1.-smoothstep(.08,.5,d);gl_FragColor=vec4(.72,.68,.61,a*fade*.21);}`});
 const p=new THREE.Points(g,m);p.frustumCulled=false;p.name='CALDERA_GEOTHERMAL_STEAM';group.add(p);return time
}
function buildCaldera(group,mobile){
 const terrain=heightfield(group,calderaGround,calderaColor,[-1600,1700,-1480,1760],mobile,'CALDERA_CRATER_TERRAIN'),{groundY,dist}=terrain;calderaTerrainDetail(terrain);
 const lava=lavaMaterial();lava.m.side=THREE.DoubleSide;
 for(const channel of LAVA_CHANNELS)mesh(group,riverMesh(channel,groundY),lava.m,V(),null,null,'MOLTEN_RIVER');lavaBanks(group,groundY,mobile);
 for(const p of POOLS)mesh(group,poolMesh(p,groundY,mobile),lava.m,V(),null,null,'MOLTEN_POOL');cooledLavaCrust(group,groundY,mobile);
 const craterMesh=poolMesh({x:VENT.x,z:VENT.z,rx:82,rz:77},groundY,mobile);mesh(group,craterMesh,lava.m,V(),null,null,'ACTIVE_CRATER_LAVA_LAKE');
 const {vents,fans}=thermalProps(group,mobile,groundY,dist),steamtime=geothermalSteam(group,vents,mobile);
 const r=rng(913),smoke=[],embers=[];
 for(let i=0;i<(mobile?67:110);i++){let a=r()*TAU,d=12+r()*59,x=VENT.x+Math.cos(a)*d,z=VENT.z+Math.sin(a)*d;smoke.push([x,groundY(x,z)+8+r()*12,z])}
 for(let i=0;i<(mobile?59:102);i++){let c=LAVA_CHANNELS[i%3],j=Math.floor(r()*(c.points.length-1)),a=c.points[j],b=c.points[j+1],t=r(),x=mix(a[0],b[0],t)+r()*8-4,z=mix(a[1],b[1],t)+r()*8-4;embers.push([x,groundY(x,z)+2+r()*5,z])}
 const smoketime=pfx(group,smoke,'smoke'),embertime=pfx(group,embers,'embers');let time=0;
 return {groundY,update(camera,dt){time+=Number.isFinite(dt)?dt:0;lava.time.value=smoketime.value=embertime.value=steamtime.value=time;lava.advance(time);for(let i=0;i<fans.length;i++)fans[i].rotation.z=time*(i?1.9:2.4)}}
}
export function buildExtraEnvironment(group,{mobile=false,meta,skyTexture}={}){
 if(meta?.id==='tideline')return buildTideline(group,mobile,skyTexture);
 if(meta?.id==='caldera')return buildCaldera(group,mobile);
 return null;
}

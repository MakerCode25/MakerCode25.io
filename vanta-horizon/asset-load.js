// Route-scoped native loading manager and a bounded cache of successfully
// loaded material image elements. No Texture, WebGL resource, or sky is retained
// by this cache; each new world owns and disposes its own native textures.
import * as THREE from './three.module.js';
const mib=1024*1024;
export const MATERIAL_CACHE_LIMITS=Object.freeze({mobile:{bytes:4*mib,entries:8},desktop:{bytes:12*mib,entries:16}});
function imageBytes(image){
 if(!image||image.complete!==true)return 0;
 const w=image.naturalWidth,h=image.naturalHeight;
 if(!Number.isFinite(w)||!Number.isFinite(h)||w<=0||h<=0)return 0;
 const n=w*h*4;return Number.isSafeInteger(n)&&n>0?n:0;
}
export function createMaterialImageCache({bytes=4*mib,entries=8}={}){
 const maxBytes=Math.max(0,Math.floor(Number(bytes)||0)),maxEntries=Math.max(0,Math.floor(Number(entries)||0));
 const map=new Map();let retained=0,hits=0,misses=0,evictions=0;
 function remove(key){const old=map.get(key);if(!old)return false;map.delete(key);retained-=old.weight;return true;}
 function get(key){
  const row=map.get(key);if(!row){misses++;return null;}
  if(imageBytes(row.image)!==row.weight){remove(key);misses++;return null;}
  map.delete(key);map.set(key,row);hits++;return row.image;
 }
 function remember(key,image){
  const weight=imageBytes(image);if(!weight||weight>maxBytes||!maxEntries)return false;
  remove(key);
  while(map.size&&(retained+weight>maxBytes||map.size>=maxEntries)){
   remove(map.keys().next().value);evictions++;
  }
  map.set(key,{image,weight});retained+=weight;
  return true;
 }
 return {get,remember,clear(){map.clear();retained=0;},status(){return {entries:map.size,estimatedRGBABytes:retained,maxBytes,maxEntries,hits,misses,evictions,keys:[...map.keys()]}}};
}
// No stale GPU resource is reused: each hit constructs a fresh Texture with
// its own Source, sampler configuration and lifetime, sharing only HTML image.
export function loadTrackTexture(url,{manager,materialCache}={}){
 const cacheable=materialCache&&url.startsWith('assets/materials/');
 if(cacheable){
  const image=materialCache.get(url);
  if(image){const texture=new THREE.Texture(image);texture.needsUpdate=true;return texture;}
 }
 return new THREE.TextureLoader(manager).load(url,cacheable?t=>materialCache.remember(url,t.image):undefined);
}
// Each world has an independent manager. Old timed-out asset requests cannot
// replace callbacks or extend a later route's deadline. Cached zero-request
// sessions finish on seal, rather than waiting for a timer that can never fire.
export function createAssetLoadSession({timeoutMs=1900,onProgress=()=>{},onError=()=>{},manager=new THREE.LoadingManager()}={}){
 let idle=true,sealed=false,settled=false,timer=null,resolve,loaded=0,total=0;
 const failures=[],startedAt=performance.now(),promise=new Promise(r=>{resolve=r});
 function done(status){
  if(settled)return;settled=true;if(timer!==null)clearTimeout(timer);
  resolve(Object.freeze({status,loaded,total,failures:[...failures],elapsedMs:performance.now()-startedAt}));
 }
 function settleReady(){done(failures.length?'fallback':'ready')}
 manager.onStart=(url,count,n)=>{if(settled)return;idle=false;loaded=count;total=n;onProgress(url,count,n);};
 manager.onProgress=(url,count,n)=>{if(settled)return;loaded=count;total=n;onProgress(url,count,n);};
 manager.onError=url=>{if(settled)return;failures.push(url);onError(url);};
 manager.onLoad=()=>{if(settled)return;idle=true;if(sealed)settleReady();};
 return {manager,promise,seal(){
  if(sealed||settled)return promise;sealed=true;
  if(idle)settleReady();else timer=setTimeout(()=>done('timeout'),Math.max(0,timeoutMs));
  return promise;
 },cancel(){done('cancelled')},status(){return {sealed,settled,idle,loaded,total,failures:[...failures]}}};
}

import {clamp} from './course.js';
import {responseSteering,stickBrakeDetent,gamepadNeutral} from './pilot-prefs.js';
export function pointerToLogical(x,y,rect,rotated=false){
 const dx=x-(rect.left+rect.width*.5),dy=y-(rect.top+rect.height*.5);
 return rotated?{x:dy,y:-dx}:{x:dx,y:dy};
}
export function stickVector(x,y,radius){
 const n=Math.hypot(x,y),scale=n>radius?radius/n:1;
 let a=x*scale/radius,b=y*scale/radius;
 if(Math.abs(a)<.075)a=0;else a=Math.sign(a)*(Math.abs(a)-.075)/.925;
 return {x:clamp(a,-1,1),y:clamp(b,-1,1),px:x*scale,py:y*scale}
}
export function shouldRotate(width,height,touch){
 return height>width&&(touch||width<=850);
}
// Standard Web Gamepad mapping (Xbox / compatible controllers). Input is clamped
// and dead-zoned before entering the same physics as keyboard/touch.
const INACTIVE_PAD=Object.freeze({steer:0,boost:false,brake:false,pause:false,enter:false,restart:false});
export function gamepadInput(pad){
 if(!pad||pad.connected===false||pad.mapping!=='standard')return INACTIVE_PAD;
 const pressed=i=>{const b=pad.buttons?.[i];return !!b&&(b.pressed||Number(b.value)>.45)};
 const raw=clamp(Number(pad.axes?.[0])||0,-1,1),dz=.14;
 const axis=Math.abs(raw)<=dz?0:Math.sign(raw)*(Math.abs(raw)-dz)/(1-dz);
 const dpad=(pressed(15)?1:0)-(pressed(14)?1:0);
 return {steer:clamp(axis+dpad,-1,1),boost:pressed(0)||pressed(7),brake:pressed(2)||pressed(6)||pressed(13),pause:pressed(9),enter:pressed(0),restart:pressed(3)};
}
// Separate menu interpretation of the standard mapping. Directional
// hysteresis and D-pad priority do not change racing controls.
const INACTIVE_MENU=Object.freeze({direction:null,back:false});
export function gamepadMenuInput(pad,previous=null){
 if(!pad||pad.connected===false||pad.mapping!=='standard')return INACTIVE_MENU;
 const pressed=i=>{const b=pad.buttons?.[i];return !!b&&(b.pressed||Number(b.value)>.45)};
 const dx=(pressed(15)?1:0)-(pressed(14)?1:0),dy=(pressed(13)?1:0)-(pressed(12)?1:0);
 const labels=(x,y)=>x>0?'ArrowRight':x<0?'ArrowLeft':y>0?'ArrowDown':y<0?'ArrowUp':null;
 const x=clamp(Number(pad.axes?.[0])||0,-1,1),y=clamp(Number(pad.axes?.[1])||0,-1,1);
 let direction=null;
 if(dx||dy){
  const h=labels(dx,0),v=labels(0,dy);direction=previous&&(previous===h||previous===v)?previous:h||v;
 }else if(pressed(12)||pressed(13)||pressed(14)||pressed(15)){
  direction=null; // opposed D-pad directions cancel rather than falling through
 }else{
  const ax=Math.abs(x),ay=Math.abs(y),h=labels(x,0),v=labels(0,y);
  if(previous===h&&ax>.36&&ay<ax+.16)direction=h;
  else if(previous===v&&ay>.36&&ax<ay+.16)direction=v;
  else if(Math.max(ax,ay)>.57)direction=ax>=ay?h:v;
 }
 return {direction,back:pressed(1)};
}
export function createControls({shell,joystick,knob,boostButton,brakeButton,onPause,onEnter,onRestart,onCamera,onMenuKey,onMenuMove,onMenuConfirm,onMenuBack,response='standard'}){
 const keys=new Set();let joyId=null,stick={x:0,y:0},boostId=null,brakeId=null,enabled=false,stickBrake=false;
 let controller=gamepadInput(null),previousPad=null,previousMenu=INACTIVE_MENU,connectedIndex=-1,focused=true,padArmed=true,analogResponse=response,menuArmed=true,repeatAt=Infinity;
 function pollGamepad(now=performance.now()){
  let p=null;try{if(!document.hidden&&focused){const pads=navigator.getGamepads?.();if(pads)for(let i=0;i<pads.length;i++){const g=pads[i];if(g?.connected&&g.mapping==='standard'){p=g;break}}}}catch{}
  const next=gamepadInput(p),menu=gamepadMenuInput(p,previousMenu.direction),index=p?.index??-1;controller=next;
  if(index!==connectedIndex)padArmed=!enabled||gamepadNeutral(next);
  else if(!padArmed&&gamepadNeutral(next))padArmed=true;
  // Never act on a held button or directional input when connecting.
  if(index!==connectedIndex||index<0){connectedIndex=index;previousPad=next;previousMenu=menu;menuArmed=!menu.direction;repeatAt=Infinity;return;}
  if(!menu.direction){menuArmed=true;repeatAt=Infinity}
  const suppressMotion=()=>{menuArmed=!menu.direction;repeatAt=Infinity};
  if(previousPad){
   if(next.pause&&!previousPad.pause){suppressMotion();onPause?.()}
   else if(!enabled&&menu.back&&!previousMenu.back){suppressMotion();onMenuBack?.()}
   else if(!enabled&&next.enter&&!previousPad.enter){suppressMotion();if(!onMenuConfirm?.())onEnter?.()}
   else if(!enabled&&next.restart&&!previousPad.restart){suppressMotion();onRestart?.()}
   else if(!enabled&&menuArmed&&menu.direction){
    if(menu.direction!==previousMenu.direction){onMenuMove?.(menu.direction);repeatAt=now+380}
    else if(now>=repeatAt){onMenuMove?.(menu.direction);repeatAt=now+155}
   }else if(enabled)suppressMotion();
  }
  previousPad=next;previousMenu=menu;
 }
 const gameplayKeys=new Set(['ArrowLeft','ArrowRight','ArrowDown','KeyA','KeyD','KeyS','Space','ShiftLeft','ShiftRight','KeyW','ArrowUp','Enter','KeyP','Escape','KeyR','KeyC']);
 const updateStick=e=>{
  const r=joystick.getBoundingClientRect(),p=pointerToLogical(e.clientX,e.clientY,r,shell.classList.contains('rotated'));
  const radius=Math.max(17,Math.min(r.width,r.height)*.285);
  const v=stickVector(p.x,p.y,radius);stick={x:v.x,y:v.y};
  // Hysteresis keeps the down-brake detent stable under a jittering thumb.
  stickBrake=stickBrakeDetent(v,stickBrake);if(stickBrake)joystick.classList.add('stick-braking');else joystick.classList.remove('stick-braking');knob.style.transform='translate('+v.px.toFixed(1)+'px,'+v.py.toFixed(1)+'px)';
 };
 function resetStick(){joyId=null;stick={x:0,y:0};stickBrake=false;joystick.classList.remove('stick-braking');knob.style.transform='translate(0,0)'}
 function capture(target,id){try{target.setPointerCapture(id)}catch{}}
 function release(target,id){try{if(target.hasPointerCapture(id))target.releasePointerCapture(id)}catch{}}
 function stopAll(){
  keys.clear();if(joyId!==null)release(joystick,joyId);resetStick();
  if(boostId!==null)release(boostButton,boostId);
  if(brakeId!==null)release(brakeButton,brakeId);
  boostId=brakeId=null;boostButton.classList.remove('pressed');brakeButton.classList.remove('pressed');
 }
 joystick.addEventListener('pointerdown',e=>{
  if(!enabled||joyId!==null)return;e.preventDefault();joyId=e.pointerId;capture(joystick,joyId);updateStick(e)
 });
 joystick.addEventListener('pointermove',e=>{if(joyId===e.pointerId){e.preventDefault();updateStick(e)}});
 for(const event of ['pointerup','pointercancel','lostpointercapture']){
  joystick.addEventListener(event,e=>{if(e.pointerId===joyId){e.preventDefault();const id=joyId;resetStick();release(joystick,id)}})
 }
 function bindHold(button,kind){
  button.addEventListener('pointerdown',e=>{
   if(!enabled)return;e.preventDefault();if(kind==='boost'){if(boostId!==null)return;boostId=e.pointerId}else{if(brakeId!==null)return;brakeId=e.pointerId}
   capture(button,e.pointerId);button.classList.add('pressed');
  });
  for(const event of ['pointerup','pointercancel','lostpointercapture'])button.addEventListener(event,e=>{
   const id=kind==='boost'?boostId:brakeId;if(id!==e.pointerId)return;e.preventDefault();
   if(kind==='boost')boostId=null;else brakeId=null;
   button.classList.remove('pressed');release(button,e.pointerId)
  });
 }
 bindHold(boostButton,'boost');bindHold(brakeButton,'brake');
 window.addEventListener('keydown',e=>{
  // Menu buttons retain native keyboard Enter/Space activation. Otherwise
  // shortcuts are applied only where gameplay is active or navigation is explicit.
  if(!enabled&&onMenuKey?.(e)){e.preventDefault();return;}
  if(!enabled&&(e.code==='Enter'||e.code==='Space')&&e.target?.closest?.('button:not(:disabled)')){if(e.repeat)e.preventDefault();return;}
  if(gameplayKeys.has(e.code)&&(enabled||['Escape','KeyP','Enter','KeyR'].includes(e.code)))e.preventDefault();
  if(e.code==='Escape'||e.code==='KeyP'){if(!e.repeat)onPause?.();return}
  if(e.code==='Enter'){if(!e.repeat)onEnter?.();return}
  if(e.code==='KeyR'){if(!e.repeat)onRestart?.();return}
  if(e.code==='KeyC'){if(!e.repeat)onCamera?.();return}
  if(enabled&&gameplayKeys.has(e.code))keys.add(e.code);
 },{passive:false});
 window.addEventListener('keyup',e=>{if(enabled&&gameplayKeys.has(e.code))e.preventDefault();keys.delete(e.code)},{passive:false});
 window.addEventListener('blur',()=>{focused=false;stopAll();controller=gamepadInput(null);connectedIndex=-1;previousPad=null;previousMenu=INACTIVE_MENU;menuArmed=true;repeatAt=Infinity});
 window.addEventListener('focus',()=>{focused=true});
 document.addEventListener('visibilitychange',()=>{if(document.hidden){stopAll();controller=gamepadInput(null);connectedIndex=-1;previousPad=null;previousMenu=INACTIVE_MENU;menuArmed=true;repeatAt=Infinity}});
 // Suppress double-tap/pinch browser gestures without asking for system orientation.
 document.addEventListener('dblclick',e=>e.preventDefault(),{passive:false});
 document.addEventListener('gesturestart',e=>e.preventDefault(),{passive:false});
 document.addEventListener('gesturechange',e=>e.preventDefault(),{passive:false});
 document.addEventListener('contextmenu',e=>e.preventDefault());
 return {
  setEnabled(v){const next=!!v;if(next&&!enabled)padArmed=gamepadNeutral(controller);if(!next&&previousMenu.direction){menuArmed=false;repeatAt=Infinity}enabled=next;if(!enabled)stopAll()},
  reset(){stopAll();padArmed=gamepadNeutral(controller)},setResponse(profile){analogResponse=profile;stopAll();padArmed=gamepadNeutral(controller)},pollGamepad,gamepadActive(){return connectedIndex>=0},gamepadAwaitingNeutral(){return enabled&&connectedIndex>=0&&!padArmed},
  state(){
   if(!enabled)return {steer:0,boost:false,brake:false};
   const pad=padArmed?controller:INACTIVE_PAD;
   const k=(keys.has('ArrowRight')||keys.has('KeyD')?1:0)-(keys.has('ArrowLeft')||keys.has('KeyA')?1:0);
   return {steer:clamp(k+responseSteering(stick.x,analogResponse)+responseSteering(pad.steer,analogResponse),-1,1),boost:pad.boost||boostId!==null||keys.has('Space')||keys.has('ShiftLeft')||keys.has('ShiftRight')||keys.has('KeyW')||keys.has('ArrowUp'),
    brake:pad.brake||brakeId!==null||keys.has('ArrowDown')||keys.has('KeyS')||stickBrake}
  }
 };
}

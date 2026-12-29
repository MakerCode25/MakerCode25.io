// Full-screen menu focus routing and directional navigation. UI is separate
// from driving input and no component changes physical keyboard semantics.
const PANEL_IDS=Object.freeze({
 menu:'menu',circuits:'circuits',championship:'championship',fleet:'fleet',briefing:'briefing',
 difficulty:'difficulty',mixer:'mixer','pilot-setup':'pilot-setup','training-guide':'training-guide',
 'training-result':'training-result',paused:'pause',result:'result',replay:'replay',analysis:'analysis',error:'error'
});
export function panelFor(mode){return PANEL_IDS[mode]??null}
export function defaultFocusSelector(next,previous){
 if(next==='menu')return ({
  circuits:'#circuit-btn',fleet:'#vehicle-btn',briefing:'#brief-btn',difficulty:'#difficulty-btn',
  mixer:'#menu-mix','pilot-setup':'#menu-pilot','training-guide':'#training-btn'
 })[previous]??'#race-btn';
 if(next==='circuits')return previous==='championship'?'#championship-btn':'.circuit-card.selected';
 if(next==='briefing')return previous==='difficulty'?'#brief-level':previous==='replay'?'#brief-replay':'#brief-layer-btn';
 if(next==='paused')return previous==='mixer'?'#pause-mix':previous==='pilot-setup'?'#pause-pilot':'#resume-btn';
 if(next==='result')return previous==='analysis'?'#analysis-btn':previous==='replay'?'#replay-btn':'#again-btn';
 return ({
  championship:'#tour-start',fleet:'.fleet-card.selected',difficulty:'.level-card.selected',
  mixer:'#mix-master','pilot-setup':'#pilot-back','training-guide':'#school-start',
  'training-result':'#school-race',replay:'#replay-play',analysis:'#analysis-back',error:'#copy-playtest'
 })[next]??null;
}
// Pick a nearby element in the requested direction, preferring aligned rows
// and columns. Geometry uses logical screen coordinates (also when rotated).
export function directionalNeighbor(rects,index,key){
 if(index<0||index>=rects.length)return -1;
 const direction=({ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]})[key];
 if(!direction)return -1;
 const from=rects[index];let best=-1,score=Infinity;
 for(let i=0;i<rects.length;i++){
  if(i===index)continue;
  const q=rects[i],dx=q.x-from.x,dy=q.y-from.y,forward=dx*direction[0]+dy*direction[1];
  if(forward<=.5)continue;
  const cross=Math.abs(dx*direction[1]-dy*direction[0]);
  if(cross>forward*1.8+12)continue; // do not jump almost perpendicular at a panel edge
  // Prioritize a neighboring aligned card, not a far diagonal at the edge.
  const n=forward+cross*2.35+cross*cross/Math.max(forward,10)*.63;
  if(n<score){best=i;score=n}
 }
 return best;
}
const FOCUSABLE='button:not([disabled]),input:not([disabled]),[role="slider"][tabindex="0"]';
function isAvailable(el){
 return !!el&&!el.disabled&&el.getAttribute('aria-disabled')!=='true'&&!el.closest('.hidden,[hidden],[inert]')&&el.getClientRects().length>0;
}
function candidates(panel){return [...panel.querySelectorAll(FOCUSABLE)].filter(isAvailable)}
function focus(el){if(!el)return false;try{el.focus({preventScroll:true});return true}catch{return false}}
export function focusMode(shell,panes,next,previous){
 const id=panelFor(next),panel=id?shell.querySelector('#'+id):null;
 // While the race overlay is visible in a pause screen, its pause control
 // is not a second hidden keyboard destination.
 const hud=panes.hud;hud.inert=!(next==='race'||next==='countdown');
 if(!panel){focus(shell);return}
 const preferred=defaultFocusSelector(next,previous),target=preferred&&panel.querySelector(preferred);
 if(isAvailable(target)&&focus(target))return;
 if(next==='error'&&focus(panel.querySelector('#reload-btn')))return;
 focus(candidates(panel)[0]??shell);
}
function logicalCenter(el,rotated){
 const r=el.getBoundingClientRect(),x=r.left+r.width*.5,y=r.top+r.height*.5;
 return rotated?{x:y,y:-x}:{x,y};
}
// Native range and replay slider arrows remain native. Only full-screen
// dialog modal boundaries wrap Tab; browser navigation remains possible
// on ordinary menu screens. Arrow navigation does not select or activate.
export function routeMenuKey(shell,mode,event){
 const panelId=panelFor(mode),panel=panelId?shell.querySelector('#'+panelId):null;
 if(!panel)return false;
 const items=candidates(panel);if(!items.length)return false;
 const active=panel.ownerDocument.activeElement,index=items.indexOf(active);
 if(event.code==='Tab'&&panel.getAttribute('aria-modal')==='true'){
  if(event.shiftKey&&(index===0||index<0)){focus(items.at(-1));return true}
  if(!event.shiftKey&&(index===items.length-1||index<0)){focus(items[0]);return true}
  return false;
 }
 if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.code)||(!event.gamepad&&active?.matches?.('input,[role="slider"]')))return false;
 if(index<0){focus(items[0]);return true}
 const rotated=shell.classList.contains('rotated'),target=directionalNeighbor(items.map(el=>logicalCenter(el,rotated)),index,event.code);
 if(target>=0)focus(items[target]);
 return true;
}


// Standard pad controls use the same geometric focus navigation as keyboard.
// Horizontal input adjusts a genuine focused range, rather than moving
// away from it; vertical input chooses another control. A confirm is a
// native button click only in the active visible menu.
export function routeMenuPad(shell,mode,direction,onReplaySeek){
 const id=panelFor(mode),panel=id?shell.querySelector('#'+id):null;if(!panel)return false;
 const active=panel.ownerDocument.activeElement,inside=panel.contains(active);
 if(inside&&['ArrowLeft','ArrowRight'].includes(direction)){
  const delta=direction==='ArrowRight'?1:-1;
  if(active.matches?.('input[type="range"]')){
   try{const value=active.value;if(delta>0)active.stepUp();else active.stepDown();if(active.value!==value)active.dispatchEvent(new Event('input',{bubbles:true}));return true}catch{}
  }
  if(active.id==='replay-scrub'&&onReplaySeek){onReplaySeek(delta);return true}
 }
 return routeMenuKey(shell,mode,{code:direction,gamepad:true});
}
export function confirmMenuPad(shell,mode){
 const id=panelFor(mode),panel=id?shell.querySelector('#'+id):null;if(!panel)return false;
 const el=panel.ownerDocument.activeElement;
 if(panel.contains(el)&&isAvailable(el)){if(el.matches?.('button'))el.click();return true;}
 const target=panel.querySelector(defaultFocusSelector(mode,null)??'button:not([disabled])');
 focus(isAvailable(target)?target:candidates(panel)[0]);return true;
}

// Personal input ergonomics, not race assists. All profiles retain the same
// full input range and the fixed-step solver receives ordinary [-1,1] steering.
export const PILOT_PREFS_KEY='vanta-pilot-setup-v1';
export const PILOT_DEFAULTS=Object.freeze({response:'standard',hand:'left',motion:'system',haptics:true});
export const RESPONSE_PROFILES=Object.freeze({precision:1.55,standard:1,direct:.72});
export function normalizePilotPrefs(value){
 const v=value&&typeof value==='object'?value:{};
 return {response:Object.prototype.hasOwnProperty.call(RESPONSE_PROFILES,v.response)?v.response:PILOT_DEFAULTS.response,
  hand:['left','right'].includes(v.hand)?v.hand:PILOT_DEFAULTS.hand,
  motion:['system','low'].includes(v.motion)?v.motion:PILOT_DEFAULTS.motion,
  haptics:typeof v.haptics==='boolean'?v.haptics:PILOT_DEFAULTS.haptics};
}
export function readPilotPrefs(storage){
 try{storage??=globalThis.localStorage;return normalizePilotPrefs(JSON.parse(storage?.getItem(PILOT_PREFS_KEY)||'{}'))}catch{return {...PILOT_DEFAULTS}}
}
export function writePilotPrefs(value,storage){
 const v=normalizePilotPrefs(value);try{storage??=globalThis.localStorage;if(!storage)return false;storage.setItem(PILOT_PREFS_KEY,JSON.stringify(v));return true}catch{return false}
}
export function responseSteering(value,profile='standard'){
 const v=Math.max(-1,Math.min(1,Number.isFinite(value)?value:0)),power=Object.prototype.hasOwnProperty.call(RESPONSE_PROFILES,profile)?RESPONSE_PROFILES[profile]:1;
 return power===1||v===0||Math.abs(v)===1?v:Math.sign(v)*Math.pow(Math.abs(v),power);
}
export function lowMotion(prefs,systemReduced=false){return !!systemReduced||prefs?.motion==='low'}
// A strongly deflected diagonal must be able to brake and steer in one thumb
// motion. Keep prior vertical detent, enter the diagonal cone only near the
// outside ring; a wider release cone prevents thumb jitter toggling brake.
export function stickBrakeDetent(v,held=false){
 const x=Math.abs(Number(v?.x)||0),y=Number(v?.y)||0,r=Math.hypot(x,y);
 return held?(y>.62||(r>=.72&&y>.46&&y>=x*.63)):(y>.75||(r>=.85&&y>.57&&y>=x*.80));
}
export function gamepadNeutral(g){return Math.abs(g?.steer||0)<.001&&!g?.boost&&!g?.brake}
export function feedbackOpacity(value,low=false,kind='impact'){
 const x=Math.max(0,Math.min(1,Number(value)||0));
 return low?Math.min(x*.24,kind==='boost'?.12:.16):x;
}
// Low-motion retains the same safe camera coordinates but removes speed/boost
// lens breathing. These fixed vertical FOVs lie inside the tested camera range.
export function comfortFov(normal,low=false,mode='CHASE'){
 return low?(mode==='WING'?61:mode==='CLOSE'?76:73):normal;
}

// Race/countdown interruptions must never silently resume acceleration. The
// interrupted race is retained and restored paused, pending explicit input.
const SAFE_SURFACES=new Set(['menu','circuits','championship','fleet','briefing','difficulty','analysis','replay','result','training-guide','training-result','paused','mixer','pilot-setup']);
export function recoverySurface(mode,ready,switching){
 if(!ready||switching)return null;
 if(mode==='race'||mode==='countdown')return{surface:'paused',phase:mode};
 if(SAFE_SURFACES.has(mode))return{surface:mode,phase:null};
 return null;
}

// Preserve only the loaded site path: query/fragment parameters may contain
// session information and do not belong in a copied playtest URL.
export function playtestLink(location){
 try{const u=new URL(location?.href??String(location));if(!['https:','http:'].includes(u.protocol))return '';return u.origin+u.pathname}catch{return ''}
}
// Clipboard on iOS/in-app browsers may be unavailable or reject. The input
// always remains selectable. Copy success is shown only if the API confirms it.
export async function copyPlaytestLink(value,{clipboard,select,legacyCopy}={}){
 if(!value)return 'unavailable';
 try{if(typeof clipboard?.writeText==='function'){await clipboard.writeText(value);return 'copied'}}catch{}
 try{if(typeof select!=='function')return 'unavailable';select()}catch{return 'unavailable'}
 try{if(typeof legacyCopy==='function'&&legacyCopy()===true)return 'copied'}catch{}
 return 'selected';
}

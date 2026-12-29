// Event copy uses actual clamped physical changes. A low-priority sector
// notice must not cover a damage, recharge, or final-lap warning immediately.
export function allowCallout(remaining,previousPriority,nextPriority){
 return remaining<=.28||nextPriority>=previousPriority;
}
export function padFeedback(e){
 const parts=[];if(e.energyGain>=.5)parts.push('ENERGY +'+Math.round(e.energyGain)+'%');
 if(e.hullGain>=.5)parts.push('HULL +'+Math.round(e.hullGain)+'%');
 if(e.speedGain*3.6>=.5&&parts.length<2)parts.push('+'+Math.round(e.speedGain*3.6)+' KM/H');
 return parts.join('  /  ')||'ENERGY & HULL READY';
}
export function damageFeedback(e,fallback){
 return e.damage>=.5?'HULL −'+Math.round(e.damage)+'%  /  '+fallback:fallback;
}

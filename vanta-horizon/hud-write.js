// Avoid redundant DOM/SVG mutations without layout reads. These compare
// attribute/string values only, never computed style or element geometry.
export function setAttr(el,key,value){
 const v=String(value);if(el.getAttribute(key)===v)return false;el.setAttribute(key,v);return true;
}
export function setData(el,key,value){
 const v=String(value);if(el.dataset[key]===v)return false;el.dataset[key]=v;return true;
}
export function setCSS(el,key,value){
 const v=String(value);if(el.style[key]===v)return false;el.style[key]=v;return true;
}
export function setText(el,value){
 const v=String(value);if(el.textContent===v)return false;el.textContent=v;return true;
}
export function show(el,on){
 const hidden=!on;if(el.classList.contains('hidden')===hidden)return false;el.classList.toggle('hidden',hidden);return true;
}
export function toggleClass(el,key,on){
 const v=!!on;if(el.classList.contains(key)===v)return false;el.classList.toggle(key,v);return true;
}
export function setClassName(el,value){
 if(el.className===value)return false;el.className=value;return true;
}
export function alphaValue(value){
 // At 8-bit alpha, .0005 is less than one sixth of a single representable
 // division. It stops subvisible exponential tails from updating DOM forever.
 return value<.0005?'0':String(Math.round(value*10000)/10000);
}

// Atomic sizing keeps both canvases in sync with the current adaptive ratio.
// Three.setPixelRatio() itself calls setSize(); using its native combined API
// avoids allocating the drawing buffer twice or reallocating on no-op events.
export function createRenderSizing(){return{renderer:null,w:0,h:0,ratio:0}}
export function applyRenderSizing(state,renderer,fx,w,h,ratio){
 w=Math.max(1,Math.floor(Number(w)||1));h=Math.max(1,Math.floor(Number(h)||1));ratio=Math.max(.1,Number(ratio)||1);
 let worldChanged=false,fxChanged=false;
 if(renderer&&(state.renderer!==renderer||state.w!==w||state.h!==h||Math.abs(state.ratio-ratio)>1e-6)){
  if(typeof renderer.setDrawingBufferSize==='function')renderer.setDrawingBufferSize(w,h,ratio);
  else{renderer.setPixelRatio(ratio);renderer.setSize(w,h,false);}
  state.renderer=renderer;state.w=w;state.h=h;state.ratio=ratio;worldChanged=true;
 }
 // Effects do not need supersampling; for reduced 3D resolution we can also
 // lower their backing store while CSS keeps full-screen composition fixed.
 const scale=Math.min(1,ratio),fw=Math.max(1,Math.floor(w*scale)),fh=Math.max(1,Math.floor(h*scale));
 if(fx.width!==fw){fx.width=fw;fxChanged=true}
 if(fx.height!==fh){fx.height=fh;fxChanged=true}
 return {worldChanged,fxChanged,width:Math.floor(w*ratio),height:Math.floor(h*ratio),fxWidth:fw,fxHeight:fh};
}

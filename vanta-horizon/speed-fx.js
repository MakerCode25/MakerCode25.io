// A single reusable additive gradient sprite replaces per-streak CanvasGradient
// objects and stroked paths each frame. Original radial positions and speeds.
const TAU=Math.PI*2;
export function createStreaks(){
 return Array.from({length:34},(_,i)=>{
  const a=(i*.6180339887%1)*TAU;
  return {dx:Math.cos(a),dy:Math.sin(a),r:((i*.3171+.2)%1),v:.61+(i*.27%1)*.78,l:.04+(i*.13%1)*.055}
 });
}
export function createStreakTexture(canvas=document.createElement('canvas')){
 canvas.width=96;canvas.height=4;
 const ctx=canvas.getContext('2d'),grad=ctx.createLinearGradient(0,0,96,0);
 grad.addColorStop(0,'rgba(135,230,255,0)');grad.addColorStop(.7,'rgba(167,238,255,.46)');grad.addColorStop(1,'rgba(233,249,255,.7)');
 ctx.fillStyle=grad;ctx.fillRect(0,0,96,4);return canvas;
}
export function drawSpeedStreaks(ctx,texture,streaks,dt,boost,power,w,h,limit,pixelScale=1){
 const cx=w*.5,cy=h*.42,maxR=Math.hypot(w,h)*.63,width=(boost?1.2:.65)*1.2*pixelScale;
 ctx.globalCompositeOperation='lighter';ctx.globalAlpha=power;
 for(let i=0;i<Math.min(limit,streaks.length);i++){
  const s=streaks[i];s.r=(s.r+dt*s.v*(boost?2.6:1.25))%1;if(s.r<.37)continue;
  const r=s.r*maxR,lr=(.06+s.l)*(boost?1.7:1)*maxR,x=cx+s.dx*r,y=cy+s.dy*r;
  if(x>w*.2&&x<w*.8&&y>h*.16&&y<h*.80)continue;
  ctx.setTransform(s.dx,s.dy,-s.dy,s.dx,x,y);ctx.drawImage(texture,0,-width/2,lr,width);
 }
 ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';
}

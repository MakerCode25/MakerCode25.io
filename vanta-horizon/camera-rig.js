// Camera profiles are independent of physics. Both use the same track coordinate
// system; only the chase perspective changes, with no advantage added to solver.
import {clamp} from './course.js';
export const CAMERA_MODES=Object.freeze(['CHASE','CLOSE']);
export function chaseGoals(speed,boost,intro,mode='CHASE',out={}){
 speed=clamp(speed,0,1);intro=clamp(intro,0,1);
 const close=mode==='CLOSE';
 out.dist=(close?8.9:11.8)+speed*(close?3.0:3.7)+(boost?(close?1.4:1.8):0)+intro*10;
 out.height=(close?3.4:4.45)+speed*(close?.65:.70)+(boost?.20:0)+intro*7.3;
 out.look=(close?19:25)+speed*(close?8:10);
 out.fov=(close?68:65)+speed*10+(boost?6.5:0);
 return out;
}

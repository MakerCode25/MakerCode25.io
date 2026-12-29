import * as THREE from './three.module.js';
import {createTrafficRadar,resetTrafficRadar,updateTrafficRadar} from './traffic-radar.js';
import {allowCallout,padFeedback,damageFeedback} from './feedback.js';
import {createRecoil,resetRecoil,impactRecoil,advanceRecoil} from './recoil.js';
import {recoverySurface,playtestLink,copyPlaytestLink} from './context-recovery.js';
import {focusMode,routeMenuKey,routeMenuPad,confirmMenuPad} from './ui-focus.js';
import {createRenderSizing,applyRenderSizing} from './render-size.js';
import {SCHOOL_SKILLS,createTraining,advanceTraining,lessonView,lessonControl} from './training.js';
import {LENGTH,HALF_WIDTH,MAX_LAPS,sample,samplePlanar,offsetAt,minimapPoints,sectorAt,nextPad,clamp,COURSES,getCourse,setCourse,SECTORS} from './course.js';
import {createRace,stepRace,drainEvents,STEP_DT,MAX_SPEED,RACERS,formatTime,conditionsAt} from './sim.js';
import {buildWorld,createCraft,poseCraft} from './world.js';
import {createControls,shouldRotate,pointerToLogical} from './controls.js';
import {createIonTrail} from './trail.js';
import {createAudio} from './audio.js';
import {MEDALS,readPassport,recordResult,passportSummary,raceRecordKey} from './progression.js';
import {TOUR_COURSES,readTour,tourSummary,finishTourRound,resetTour} from './championship.js';
import {buildBriefing,buildPaceIntelligence,mapSVG,elevationSVG} from './briefing.js';
import {turnAdvice,adviceText} from './advisor.js';
import {CAMERA_MODES,chaseGoals} from './camera-rig.js';
import {createStreakTexture,createStreaks,drawSpeedStreaks} from './speed-fx.js';
import {createRecorder,recordFrame,finishRecorder,loadGhost,saveGhost,ghostAt,ghostTimeAt,ghostData} from './ghost.js';
import {raceStandings,remainingLabel} from './standings.js';
import {createGrandPrixRecorder,beforeGrandPrixStep,recordGrandPrix,finishGrandPrix,grandPrixAt} from './race-film.js';
import {REPLAY_CAMERAS,REPLAY_RATES,replayable,createReplay,seekReplay,toggleReplay,advanceReplay,replayAt,replayTimeline,replayCamera} from './replay.js';
import {setAttr,setData,setCSS,setText,show,toggleClass,setClassName,alphaValue} from './hud-write.js';
import {createAssetLoadSession,createMaterialImageCache,MATERIAL_CACHE_LIMITS} from './asset-load.js';
import {PILOT_DEFAULTS,normalizePilotPrefs,readPilotPrefs,writePilotPrefs,responseSteering,lowMotion,feedbackOpacity,comfortFov} from './pilot-prefs.js';
import {compatibleGhost,snapshotCrossings,createGhostReference,preferGhost,checkpointSplit,compareGhostSectors,ghostOpacity} from './ghost-splits.js';

const $=id=>document.getElementById(id);
const shell=$('game-shell'),canvas=$('world'),fxCanvas=$('screen-fx'),fxCtx=fxCanvas.getContext('2d',{alpha:true});
const panes={loading:$('loading'),menu:$('menu'),trainingGuide:$('training-guide'),trainingResult:$('training-result'),difficulty:$('difficulty'),circuits:$('circuits'),championship:$('championship'),fleet:$('fleet'),briefing:$('briefing'),mixer:$('mixer'),pilot:$('pilot-setup'),hud:$('hud'),pause:$('pause'),result:$('result'),replay:$('replay'),analysis:$('analysis'),error:$('error'),touch:$('touch-controls')};
const isTouch=matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>0;
const mobile=isTouch||Math.min(window.innerWidth,window.innerHeight)<600;
const materialImageCache=createMaterialImageCache(MATERIAL_CACHE_LIMITS[mobile?'mobile':'desktop']);
const motionMedia=matchMedia('(prefers-reduced-motion: reduce)');
let pilotPrefs=readPilotPrefs(),reducedMotion=lowMotion(pilotPrefs,motionMedia.matches),pilotFrom='menu';
const hapticAvailable=isTouch&&typeof navigator.vibrate==='function';
shell.classList.toggle('right-stick',pilotPrefs.hand==='right');shell.classList.toggle('low-motion',reducedMotion);
let mode='loading',race=null,selectedMode='race',priorPhase='menu',ready=false,failed=false;
let renderer,scene,camera,world,crafts=[],fleet=[],fleetIndex=0,playerSpill=null,controls;
let frameRequest=0,contextRecovery=null,graphicsEpoch=0;
let time=0,lastTime=0,accum=0,uiAccum=0,elapsed=0,audioAccum=0,screenFxDirty=false;
let lastBrake=false,padConnected=false,padAwaiting=false,pausedRenderUntil=0;
let menuAge=0,resultAge=0,shake=0,impactFlash=0,boostFlash=0,goFlash=0,eventTimer=0,eventPriority=0,lastBoost=false;
let cameraLane=0,cameraDist=12,cameraHeight=4.5,cameraFov=64,renderRatio=1,ratioMax=1;
let perfAvg=16.7,perfTime=0,perfRuns=0,perfLow=0,perfHigh=0,logicalW=window.innerWidth,logicalH=window.innerHeight;
let muted=false,mixFrom='menu',quality='AUTO',cameraMode='CHASE',selectedDifficulty='standard',difficultyFrom='menu',activeRaceDifficulty='standard',switching=false,ghostCraft=null,ghostReplay=null,ghostRecorder=null,ghostReference=null;
let grandPrixRecorder=null;const filmPack={rivals:[]};
let lastReplay=null,bestReplay=null,film=null,filmSource='last',filmOrigin='result',filmBestKind='PB';const filmCamera={};
let tour=readTour(),seriesRunning=false,seriesResult=null,practice=null;const memoryGhosts=new Map();
let storageAvailable=false;try{localStorage.setItem('vanta-probe','1');localStorage.removeItem('vanta-probe');storageAvailable=true}catch{}
const passport=readPassport(),goldPars={glassline:45.5,nocturne:47,frostline:61.5,tideline:63,caldera:64,stratos:66.5,ironworks:59.5,dunefall:63,abyss:37.5,orbital:60.0};
let savedCourse='glassline';
try{savedCourse=localStorage.getItem('vanta-active-course')||'glassline';if(!getCourse(savedCourse))savedCourse='glassline';quality=localStorage.getItem('vanta-quality')||'AUTO';cameraMode=localStorage.getItem('vanta-camera')||'CHASE';selectedDifficulty=localStorage.getItem('vanta-difficulty')||'standard';{const savedFleet=Number(localStorage.getItem('vanta-fleet-index'));fleetIndex=Number.isInteger(savedFleet)&&savedFleet>=0&&savedFleet<6?savedFleet:0}}catch{}
if(!['AUTO','SMOOTH','DETAIL'].includes(quality))quality='AUTO';if(!CAMERA_MODES.includes(cameraMode))cameraMode='CHASE';if(!['rookie','standard','expert'].includes(selectedDifficulty))selectedDifficulty='standard';
setCourse(savedCourse);
try{muted=localStorage.getItem('vanta-remaster-muted')==='1'}catch{}
const audio=createAudio();audio.setMuted(muted);audio.setMode('menu');audio.setCourse?.(getCourse().id);
const mixDefaults=Object.freeze({master:.93,music:.74,engine:.74,effects:.86});
let audioMix={...mixDefaults};
try{const saved=JSON.parse(localStorage.getItem('vanta-audio-mix')||'{}');for(const k of Object.keys(mixDefaults)){if(Number.isFinite(saved[k]))audioMix[k]=clamp(saved[k],0,1)}}catch{}
audio.setVolumes(audioMix);

const damp=(v,target,rate,dt)=>THREE.MathUtils.lerp(v,target,1-Math.exp(-rate*dt));
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const cameraScratch={geo:{},offset:{},position:V(),target:V(),goals:{}};
const TAU=Math.PI*2,contactRecoil=createRecoil(),renderSizing=createRenderSizing();
function visible(el,on){show(el,on)}
function syncRenderSize(){
 const d=applyRenderSizing(renderSizing,failed?null:renderer,fxCanvas,logicalW,logicalH,renderRatio);
 if(d.fxChanged)screenFxDirty=false; // resizing already clears the overlay
 shell.dataset.renderSize=d.width+'×'+d.height;shell.dataset.fxSize=d.fxWidth+'×'+d.fxHeight;
 return d.worldChanged||d.fxChanged;
}
function touchControlHint(rot){
 const side=pilotPrefs.hand==='right'?'RIGHT STICK':'LEFT STICK';
 return rot?'TURN ON ROTATION LOCK · HOLD PHONE SIDEWAYS · '+side+' STEER':'AUTO DRIVE · '+side+' / DOWN BRAKE · HOLD SURGE';
}
function resize(){
 const oldW=logicalW,oldH=logicalH,oldRot=shell.classList.contains('rotated'),oldTouch=shell.classList.contains('touch-ui');
 const rot=shouldRotate(window.innerWidth,window.innerHeight,isTouch);
 shell.classList.toggle('rotated',rot);
 logicalW=Math.max(1,shell.clientWidth);logicalH=Math.max(1,shell.clientHeight);
 shell.classList.toggle('compact',logicalH<=510||logicalW<=770);shell.classList.toggle('short',logicalH<=365);
 const touchUI=isTouch||Math.min(window.innerWidth,window.innerHeight)<490;
 shell.classList.toggle('touch-ui',touchUI);
 const layoutChanged=oldW!==logicalW||oldH!==logicalH||oldRot!==rot||oldTouch!==touchUI;
 $('menu-controls').textContent=touchUI?touchControlHint(rot):(padConnected?'D-PAD / STICK SELECT  •  A CONFIRM  •  B BACK  •  START PAUSE':'A / D or ← / →  STEER  •  SPACE  SURGE  •  S / ↓  BRAKE');
 if(camera&&Math.abs(camera.aspect-logicalW/logicalH)>1e-7){camera.aspect=logicalW/logicalH;camera.updateProjectionMatrix()}
 ratioMax=qualityMax();
 if(renderer)renderRatio=clamp(renderRatio,Math.min(ratioMax,mobile?.66:.8),ratioMax);
 const sizeChanged=syncRenderSize();
 if((mode==='paused'||mode==='mixer')&&(layoutChanged||sizeChanged))pausedRenderUntil=performance.now()+350;
 if(controls&&layoutChanged)controls.reset();
 if(mode==='race'||mode==='countdown')visible(panes.touch,touchUI);
 shell.dataset.rotation=rot?'logical-landscape':'native-landscape';
 if(mode==='replay'&&film&&(layoutChanged||sizeChanged))film.dirty=true;
 if(mode==='training-guide')refreshSchool();if(practice&&mode==='race')updateCoach();
}
window.addEventListener('resize',resize,{passive:true});window.visualViewport?.addEventListener('resize',resize,{passive:true});
function qualityMax(){
 const cap=quality==='SMOOTH'?(mobile?780000:1550000):quality==='DETAIL'?(mobile?1500000:3000000):(mobile?1150000:2400000);
 return Math.max(mobile?.66:.8,Math.min(quality==='SMOOTH'?1:mobile?1.4:1.8,window.devicePixelRatio||1,Math.sqrt(cap/(logicalW*logicalH))));
}
function refreshPerfReadout(){
 $('perf-readout').textContent=perfRuns>=1?'~'+Math.round(1000/perfAvg)+' FPS · '+renderRatio.toFixed(2)+'× SCALE':'MEASURING IN RACE';
}
function resetPerf(){perfAvg=16.7;perfTime=0;perfRuns=0;perfLow=perfHigh=0;refreshPerfReadout()}
function qualityLabel(){ $('quality-btn').textContent=quality; }
function cameraLabel(){$('camera-btn').textContent='CAM: '+cameraMode;shell.dataset.camera=cameraMode}
function toggleCamera(){
 if(mode==='replay'){cycleFilmCamera();return}
 if(!['paused','race','countdown'].includes(mode))return;
 cameraMode=CAMERA_MODES[(CAMERA_MODES.indexOf(cameraMode)+1)%CAMERA_MODES.length];
 try{localStorage.setItem('vanta-camera',cameraMode)}catch{}
 cameraLabel();if(mode==='paused')pausedRenderUntil=performance.now()+1100;audio.cue('click');
}
$('camera-btn').addEventListener('click',toggleCamera);cameraLabel();
$('quality-btn').addEventListener('click',()=>{quality=['AUTO','SMOOTH','DETAIL'][(['AUTO','SMOOTH','DETAIL'].indexOf(quality)+1)%3];try{localStorage.setItem('vanta-quality',quality)}catch{}qualityLabel();renderRatio=qualityMax();resetPerf();resize();audio.cue('click')});qualityLabel();
function adaptiveQuality(dt){
 if(mode!=='race'&&mode!=='countdown')return;
 const ms=clamp(dt*1000,1,1000);perfAvg=perfRuns>0?perfAvg*.965+ms*.035:ms;perfRuns+=Math.min(dt,1);perfTime+=Math.min(dt,1);
 if(perfTime<2.5)return;
 perfTime=0;let change=false;
 if(perfAvg>24){perfLow++;perfHigh=0}else if(perfAvg<18){perfHigh++;perfLow=0}else{perfLow=perfHigh=0}
 const min=mobile ? .66 : .80;
 if(perfLow>=1&&renderRatio>min+.01){renderRatio=Math.max(min,renderRatio-.12);perfLow=0;change=true}
 if(perfHigh>=3&&renderRatio<ratioMax-.01){renderRatio=Math.min(ratioMax,renderRatio+.08);perfHigh=0;change=true}
 if(change)syncRenderSize();
 shell.dataset.dpr=renderRatio.toFixed(2);shell.dataset.fps=(1000/perfAvg).toFixed(1);
}
function setMode(next){
 const previous=mode;mode=next;shell.dataset.phase=next;if(next!=='race')drawTraffic(false);if(next==='paused'||next==='mixer')pausedRenderUntil=performance.now()+400;
 visible(panes.loading,next==='loading');visible(panes.menu,next==='menu');visible(panes.trainingGuide,next==='training-guide');visible(panes.trainingResult,next==='training-result');visible(panes.difficulty,next==='difficulty');visible(panes.circuits,next==='circuits');visible(panes.championship,next==='championship');visible(panes.fleet,next==='fleet');visible(panes.briefing,next==='briefing');visible(panes.mixer,next==='mixer');visible(panes.pilot,next==='pilot-setup');visible(panes.hud,['countdown','race','paused'].includes(next)||(next==='mixer'&&mixFrom==='paused'));
 visible(panes.touch,['countdown','race'].includes(next)&&shell.classList.contains('touch-ui'));
 visible($('race-intro'),next==='countdown');visible($('training-coach'),!!practice&&next==='race');visible(panes.pause,next==='paused');visible(panes.result,next==='result');visible(panes.replay,next==='replay');visible(panes.analysis,next==='analysis');visible(panes.error,next==='error');
 controls?.setEnabled(next==='race'||next==='countdown');
 padAwaiting=!!controls?.gamepadAwaitingNeutral();visible($('controller-neutral'),padAwaiting&&(next==='race'||next==='countdown'));
 audio.setMode(next==='replay'?(film?.playing?'race':'paused'):next==='mixer'?mixFrom==='paused'?'paused':'menu':next==='pilot-setup'?(pilotFrom==='paused'?'paused':'menu'):next==='training-result'?'result':['error','loading','circuits','championship','fleet','briefing','difficulty','training-guide'].includes(next)?'menu':next);
 focusMode(shell,panes,next,previous);
}
function setInterfaceIcon(el,name){
 const use=el.querySelector('svg.vh-icon use'),ref='#vh-'+name;
 if(use&&use.getAttribute('href')!==ref)use.setAttribute('href',ref);
}
function soundLabels(){
 for(const id of ['menu-sound','pause-sound']){
  let el=$(id);el.lastElementChild.textContent=muted?'AUDIO OFF':'AUDIO ON';setInterfaceIcon(el.firstElementChild,muted?'muted':'sound');
  el.setAttribute('aria-pressed',String(!muted));
 }
}
function refreshMix(){
 const keys=['master','music','engine','effects'];
 for(const k of keys){const n=Math.round(audioMix[k]*100),slider=$('mix-'+k);slider.value=String(n);$('mix-'+k+'-value').textContent=n+'%'}
 $('mix-status').textContent=muted?'MASTER AUDIO MUTED · ENABLE WITH AUDIO TOGGLE':'MASTER AUDIO ENABLED · CHANGES APPLY LIVE';
}
function applyMix(){audio.setVolumes(audioMix);refreshMix();try{localStorage.setItem('vanta-audio-mix',JSON.stringify(audioMix))}catch{}}
function openMix(){if(mode!=='menu'&&mode!=='paused')return;mixFrom=mode;void audio.unlock();audio.cue('click');refreshMix();setMode('mixer')}
function closeMix(){audio.cue('click');setMode(mixFrom)}
for(const k of ['master','music','engine','effects'])$('mix-'+k).addEventListener('input',e=>{audioMix[k]=clamp(Number(e.target.value)/100,0,1);applyMix()});
$('menu-mix').addEventListener('click',openMix);$('pause-mix').addEventListener('click',openMix);$('mix-back').addEventListener('click',closeMix);
$('mix-reset').addEventListener('click',()=>{audioMix={...mixDefaults};applyMix();audio.cue('click')});
function updatePilotMotion(){
 const was=reducedMotion;reducedMotion=lowMotion(pilotPrefs,motionMedia.matches);
 shell.classList.toggle('low-motion',reducedMotion);shell.dataset.motion=reducedMotion?'low':'full';
 if(reducedMotion&&!was){shake=0;resetRecoil(contactRecoil);ionTrail?.reset();}
 if(film)film.dirty=true;if(mode==='paused'||mode==='mixer')pausedRenderUntil=performance.now()+400;
}
function refreshPilotSetup(){
 for(const b of panes.pilot.querySelectorAll('[data-pref]')){
  const {pref,choice}=b.dataset;const current=String(pilotPrefs[pref]);
  b.setAttribute('aria-pressed',String(current===choice&&(pref!=='haptics'||hapticAvailable)));
  if(pref==='haptics')b.disabled=!hapticAvailable;
 }
 const points=[];for(let i=0;i<=20;i++){const u=i/20;points.push((i?'L':'M')+(4+62*u).toFixed(2)+' '+(41-37*responseSteering(u,pilotPrefs.response)).toFixed(2))}
 $('pilot-curve').setAttribute('d',points.join(' '));
 $('pilot-curve-detail').textContent=({precision:'Gentler small corrections; full lock unchanged.',standard:'Linear response, familiar control.',direct:'Quicker initial response; full lock unchanged.'})[pilotPrefs.response];
 $('pilot-layout-g').setAttribute('transform',pilotPrefs.hand==='right'?'translate(98 0) scale(-1 1)':'');
 $('pilot-hand-detail').textContent=pilotPrefs.hand==='left'?'Steer on the left, surge and brake on the right.':'Steer on the right, surge and brake on the left.';
 $('pilot-motion-detail').textContent=motionMedia.matches?'Device requests reduced motion; low effects active.':pilotPrefs.motion==='low'?'Stable lens, less shake/flash. HUD alerts stay on.':'Follows device motion preference.';
 $('pilot-vibe-detail').textContent=hapticAvailable?'Short pulses on contact and surge; hardware may vary.':'Vibration is not available in this browser/device.';
 $('pilot-vibe-status').textContent=hapticAvailable?(reducedMotion?'LOW MOTION OVERRIDES VIBRATION':'WHEN SUPPORTED BY HARDWARE'):'DEVICE API NOT AVAILABLE';
}
function applyPilotPrefs(value){
 const old=pilotPrefs;pilotPrefs=normalizePilotPrefs(value);writePilotPrefs(pilotPrefs);
 shell.classList.toggle('right-stick',pilotPrefs.hand==='right');
 shell.dataset.hand=pilotPrefs.hand;shell.dataset.response=pilotPrefs.response;
 if(old.response!==pilotPrefs.response)controls?.setResponse(pilotPrefs.response);else if(old.hand!==pilotPrefs.hand)controls?.reset();
 updatePilotMotion();refreshPilotSetup();
 if(shell.classList.contains('touch-ui'))$('menu-controls').textContent=touchControlHint(shell.classList.contains('rotated'));
}
function openPilotSetup(){
 if(!ready||!['menu','paused'].includes(mode)||switching)return;
 pilotFrom=mode;void audio.unlock();audio.cue('click');refreshPilotSetup();setMode('pilot-setup');
}
function closePilotSetup(){
 if(mode!=='pilot-setup')return;audio.cue('click');setMode(pilotFrom);
}
function pulseHaptic(ms){
 if(!hapticAvailable||!pilotPrefs.haptics||reducedMotion)return;
 try{navigator.vibrate(ms)}catch{}
}
$('menu-pilot').addEventListener('click',openPilotSetup);$('pause-pilot').addEventListener('click',openPilotSetup);
$('pilot-back').addEventListener('click',closePilotSetup);
$('pilot-reset').addEventListener('click',()=>{applyPilotPrefs(PILOT_DEFAULTS);audio.cue('click')});
panes.pilot.addEventListener('click',e=>{
 const b=e.target.closest('button[data-pref]');if(!b||b.disabled||mode!=='pilot-setup')return;
 const {pref,choice}=b.dataset;applyPilotPrefs({...pilotPrefs,[pref]:pref==='haptics'?choice==='true':choice});audio.cue('click');
});
const motionChanged=()=>{updatePilotMotion();if(mode==='pilot-setup')refreshPilotSetup()};if(motionMedia.addEventListener)motionMedia.addEventListener('change',motionChanged);else motionMedia.addListener?.(motionChanged);
shell.dataset.hand=pilotPrefs.hand;shell.dataset.response=pilotPrefs.response;shell.dataset.motion=reducedMotion?'low':'full';
function toggleSound(){void audio.unlock();muted=!muted;audio.setMuted(muted);soundLabels();try{localStorage.setItem('vanta-remaster-muted',muted?'1':'0')}catch{};if(!muted)audio.cue('click')}
$('menu-sound').addEventListener('click',toggleSound);$('pause-sound').addEventListener('click',toggleSound);soundLabels();
window.addEventListener('pointerdown',()=>{void audio.unlock()},{once:true,passive:true});
window.addEventListener('keydown',()=>{void audio.unlock()},{once:true,passive:true});
function errorScreen(message,browserHelp=false){
 failed=true;ready=false;$('error-message').textContent=message;
 $('error-title').textContent=browserHelp?'GRAPHICS UNAVAILABLE':'LINK LOST';
 visible($('browser-help'),browserHelp);visible($('copy-playtest'),browserHelp);
 $('copy-status').textContent='';if(browserHelp)$('playtest-url').value=playtestLink(location);
 setMode('error');
}
$('copy-playtest').addEventListener('click',async()=>{
 const input=$('playtest-url');let clipboard;try{clipboard=navigator.clipboard}catch{}
 const result=await copyPlaytestLink(input.value,{clipboard,select:()=>{input.focus({preventScroll:true});input.select();input.setSelectionRange(0,input.value.length)},legacyCopy:()=>document.execCommand('copy')});
 $('copy-status').textContent=result==='copied'?'Link copied. Paste it into Safari or Chrome.':result==='selected'?'Link selected. Use Copy, then paste in your browser.':'Copy the link from your address bar.';
});
$('reload-btn').addEventListener('click',()=>location.reload());
canvas.addEventListener('webglcontextlost',e=>{
 e.preventDefault();controls?.reset();
 if(contextRecovery){contextRecovery.epoch=++graphicsEpoch;return}
 const target=recoverySurface(mode,ready,switching);
 if(mode==='replay'&&film){film.playing=false;film.dirty=true;refreshFilmControls();}
 if(!target){errorScreen('The graphics context was interrupted during loading. Reload to reconnect.');return}
 contextRecovery={...target,epoch:++graphicsEpoch};
 if(target.phase)priorPhase=target.phase;
 if(frameRequest){cancelAnimationFrame(frameRequest);frameRequest=0}
 accum=0;lastTime=0;ready=false;failed=true;
 $('error-message').textContent='Graphics connection interrupted. Your session is preserved. Waiting for the browser to restore graphics, or reload if it cannot.';
 $('error-title').textContent='LINK LOST';visible($('browser-help'),false);visible($('copy-playtest'),false);setMode('error');audio.setMode('paused');shell.dataset.graphics='recovering';
});
canvas.addEventListener('webglcontextrestored',()=>{
 const saved=contextRecovery;if(!saved)return;const epoch=saved.epoch;
 // Three's own restoration listener also runs for this event. Yield to it
 // before attempting shader/resource uploads. Do not recreate the solver.
 requestAnimationFrame(()=>{
  if(contextRecovery!==saved||saved.epoch!==epoch)return;
  try{
   if(renderer?.getContext?.()?.isContextLost?.())throw Error('Context still lost');
   renderer.compile?.(scene,camera);renderer.render(scene,camera);
   contextRecovery=null;failed=false;ready=true;lastTime=0;accum=uiAccum=0;
   renderSizing.renderer=null;shell.dataset.graphics='restored';setMode(saved.surface);if(saved.surface==='paused')refreshPerfReadout();resize();scheduleFrame();
  }catch(e){console.warn('VANTA graphics restoration',e);contextRecovery=null;shell.dataset.graphics='failed';errorScreen('Graphics could not be restored. Reload the game to reconnect.')}
 });
});
window.addEventListener('pagehide',e=>{if(e.persisted){if(mode==='race'||mode==='countdown')pauseRace();if(mode==='replay')pauseFilm();lastTime=0}else audio.dispose()});
window.addEventListener('pageshow',e=>{if(e.persisted){lastTime=0;accum=0;resize()}});
document.addEventListener('visibilitychange',()=>{
 if(document.hidden&&(mode==='race'||mode==='countdown'))pauseRace();
 if(document.hidden&&mode==='replay')pauseFilm();
 lastTime=0;accum=0;
});
function pos(s,l=0,h=0,z=0,out=V(),scratch={}){
 const p=offsetAt(s,l,h,scratch);return out.set(p.x-p.tx*z,p.y-p.ty*z,p.z-p.tz*z);
}
function routeSvg(id){
 const p=minimapPoints(90,id),xs=p.map(x=>x.x),zs=p.map(x=>x.z),minx=Math.min(...xs),maxx=Math.max(...xs),minz=Math.min(...zs),maxz=Math.max(...zs),scale=Math.min(100/(maxx-minx),68/(maxz-minz)),cx=(maxx+minx)/2,cz=(maxz+minz)/2;
 const path=p.map((x,i)=>(i?'L':'M')+(60+(x.x-cx)*scale).toFixed(1)+' '+(40+(x.z-cz)*scale).toFixed(1)).join(' ')+' Z';
 return '<svg class="blueprint" viewBox="0 0 120 80" aria-hidden="true"><path d="'+path+'" fill="none" stroke="#07101c" stroke-width="5"/><path d="'+path+'" fill="none" stroke="var(--card-color)" stroke-width="2.4" stroke-linejoin="round"/></svg>';
}
function refreshBestTimes(){
 const records=passport[getCourse().id]||{},race=records[raceRecordKey(selectedDifficulty)],trial=records.trial;
 const raceText=race?'PB '+formatTime(race.time):'6 PILOTS',trialText=trial?'PB '+formatTime(trial.time):'SOLO RUN';
 for(const id of ['menu-race-best','brief-race-best'])$(id).textContent=raceText;
 for(const id of ['menu-trial-best','brief-trial-best'])$(id).textContent=trialText;
}
function refreshCircuitUI(){
 refreshBestTimes();const c=getCourse(),n=COURSES.indexOf(c)+1,summary=passportSummary(passport,COURSES.map(x=>x.id),selectedDifficulty),recordKey=raceRecordKey(selectedDifficulty);
 $('menu-track-name').textContent=c.name;$('menu-track-env').textContent=c.location.split('/')[0].trim();$('menu-track-desc').textContent=c.description;
 $('menu-distance').textContent=(c.length/1000).toFixed(2);$('menu-laps').textContent=String(c.laps).padStart(2,'0');
 $('menu-build').textContent=c.name+' / WORLD TOUR';$('circuit-index').textContent=String(n).padStart(2,'0')+' / '+COURSES.length;
 $('map-name').textContent=c.name;$('pause-track').textContent=c.name+' / '+c.difficulty;
 $('passport-count').textContent=summary.completed+' / '+summary.total+' COMPLETED'+(storageAvailable?'':' · SESSION');
 $('passport-summary').textContent=summary.completed+' / '+summary.total+' COMPLETED  •  '+summary.gold+' GOLD';
 $('passport-kicker').textContent='VANTA / '+selectedDifficulty.toUpperCase()+' PASSPORT';
 $('passport-footer').textContent=selectedDifficulty.toUpperCase()+' + TIME TRIAL · LOCAL RECORDS';
 menuRacer.pos=c.length*(c.previewFraction??c.menuFraction??.55);menuRacer.lane=.7;
 document.title='VANTA HORIZON — '+c.name;
 for(const button of $('circuit-grid').children){const id=button.dataset.id,m=Math.max(passport[id]?.[recordKey]?.medal||0,passport[id]?.trial?.medal||0);button.classList.toggle('selected',id===c.id);button.setAttribute('aria-current',id===c.id?'true':'false');button.querySelector('.card-status').textContent=m?'◆ '+MEDALS[m]:passport[id]?.[recordKey]||passport[id]?.trial?'COMPLETE':'UNRACED'}
}
function refreshDifficulty(){
 const label=selectedDifficulty.toUpperCase();$('difficulty-value').textContent=label;$('brief-level').querySelector('.vh-label').textContent=label;
 shell.dataset.difficulty=selectedDifficulty;
 for(const button of document.querySelectorAll('.level-card')){const active=button.dataset.level===selectedDifficulty;button.setAttribute('aria-pressed',String(active));button.classList.toggle('selected',active);button.querySelector('.level-state').textContent=active?'SELECTED':'SELECT'}
}
function openDifficulty(){if(mode!=='menu'&&mode!=='briefing')return;difficultyFrom=mode;audio.cue('click');refreshDifficulty();setMode('difficulty')}
function closeDifficulty(){audio.cue('click');setMode(difficultyFrom)}
$('difficulty-btn').addEventListener('click',openDifficulty);$('brief-level').addEventListener('click',openDifficulty);$('difficulty-back').addEventListener('click',closeDifficulty);
for(const button of document.querySelectorAll('.level-card'))button.addEventListener('click',()=>{
 const level=button.dataset.level;if(!['rookie','standard','expert'].includes(level))return;
 selectedDifficulty=level;try{localStorage.setItem('vanta-difficulty',level)}catch{}
 refreshDifficulty();refreshCircuitUI();closeDifficulty();
});
refreshDifficulty();
function setupCircuitCards(){
 const grid=$('circuit-grid');grid.textContent='';
 COURSES.forEach((c,i)=>{
 const b=document.createElement('button');b.type='button';b.className='circuit-card';b.dataset.id=c.id;b.style.setProperty('--card-color',c.color||'#7ee7fa');b.setAttribute('aria-label',c.name+' '+c.location+' '+(c.length/1000).toFixed(2)+' kilometres');
 b.innerHTML=routeSvg(c.id)+'<span class="card-id"><span class="card-index">'+String(i+1).padStart(2,'0')+'</span><img class="course-emblem" src="assets/brand/circuits/'+c.id+'.svg" alt=""></span><span class="card-info"><strong></strong><small></small><span class="card-status"></span></span>';
 b.querySelector('.card-info strong').textContent=c.name;b.querySelector('.card-info small').textContent=(c.length/1000).toFixed(2)+' KM · '+c.difficulty;
 const image=new Image();image.className='preview';image.alt='';image.loading='lazy';image.addEventListener('load',()=>b.classList.add('image-ready'));image.addEventListener('error',()=>image.remove());image.src='assets/previews/'+c.id+'.webp';b.prepend(image);
 b.addEventListener('click',()=>void chooseCircuit(c.id));grid.append(b);
 });
 refreshCircuitUI();
}
const chassisNames=['THE APEX SERIES','THE KESTREL','THE VECTOR','THE SPECTRE','THE MANTIS','THE INTERCEPTOR'];
let briefData=null,briefLayer='zones';
function renderBriefLayer(){
 if(!briefData)return;
 const pace=briefLayer==='pace';
 if(pace&&!briefData.pace)briefData.pace=buildPaceIntelligence(briefData.id);
 $('brief-map').innerHTML=mapSVG(briefData,briefLayer);
 const b=$('brief-layer-btn');b.textContent=pace?'ZONE MAP':'PACE MAP';b.setAttribute('aria-pressed',String(pace));b.setAttribute('aria-label',pace?'Switch map to environment zones':'Switch map to full surge pace guide');
 visible($('brief-zone-legend'),!pace);visible($('brief-zone-markers'),!pace);visible($('brief-pace-legend'),pace);visible($('brief-pace-markers'),pace);
 $('brief-footer').textContent=pace?'FULL SURGE ~'+briefData.pace.maxKmh+' KM/H · LOWEST LOCAL TARGET ~'+briefData.pace.minKmh+' KM/H · APPROXIMATE, NOT A LIMIT':'LIVE COURSE DATA · HEIGHT & HAZARD SECTIONS MATCH THE ACTUAL RACE SIMULATION';
}
$('brief-layer-btn').addEventListener('click',()=>{if(mode!=='briefing')return;audio.cue('click');briefLayer=briefLayer==='zones'?'pace':'zones';renderBriefLayer()});
function openBriefing(){
 if(!ready||mode!=='menu'||switching)return;
 refreshBestTimes();const b=buildBriefing(getCourse().id),c=b.course;audio.cue('click');
 const briefCaption='VANTA / TRACK '+String(COURSES.indexOf(c)+1).padStart(2,'0')+' / '+c.location;$('brief-kicker').textContent=briefCaption;$('brief-kicker').title=briefCaption;
 $('brief-title').textContent=c.name;$('brief-emblem').src='assets/brand/circuits/'+c.id+'.svg';$('brief-lap').textContent=(c.length/1000).toFixed(2)+' KM · '+c.laps+' LAPS';
 $('brief-difficulty').textContent=c.difficulty;
 const saved=savedCourseGhost(c),canReplay=replayable(c,saved);
 visible($('brief-replay'),canReplay);if(canReplay)$('brief-replay-best').textContent=(createGhostReference(c,saved,passport[c.id]?.trial?.time)?.kind||'GHOST')+' '+formatTime(saved.time);
 briefData=b;briefLayer='zones';renderBriefLayer();$('brief-elevation').innerHTML=elevationSVG(b);
 $('brief-sector-list').replaceChildren(...c.sectors.map((r,i)=>{const el=document.createElement('span');el.textContent=(i+1)+' '+r.short;el.title=r.name;return el}));
 const metrics=[['HEIGHT RANGE',Math.round(b.high-b.low)+' m'],['TOTAL CLIMB',Math.round(b.climb)+' m'],['PEAK GRADE',b.grade.toFixed(1)+'%'],['BASE GRIP',Math.round((b.base.grip??1)*100)+'%'],['SURGE PADS',String(b.padCount).padStart(2,'0')],['GOLD PAR',goldPars[c.id].toFixed(1)+' s']];
 const cell=(key,value)=>{const el=document.createElement('div'),k=document.createElement('span'),v=document.createElement('strong');k.textContent=key;v.textContent=value;el.append(k,v);return el};
 $('brief-metrics').replaceChildren(...metrics.map(([k,v])=>cell(k,v)));
 $('brief-zones').replaceChildren(...b.zones.map(z=>{
  const row=document.createElement('div'),title=document.createElement('strong'),range=document.createElement('span'),effect=document.createElement('small');
  row.className='brief-zone';row.style.setProperty('--zone-color',z.color);title.textContent=z.label;range.textContent=(z.start*c.length/1000).toFixed(2)+'–'+(z.end*c.length/1000).toFixed(2)+' km';effect.textContent=z.effects.join(' · ')+(z.effects.length?' · ':'')+z.advice;row.append(title,range,effect);return row;
 }));
 setMode('briefing');
}
$('brief-btn').addEventListener('click',openBriefing);$('brief-back').addEventListener('click',()=>{audio.cue('click');setMode('menu')});
$('brief-race').addEventListener('click',()=>startRace('race'));$('brief-trial').addEventListener('click',()=>startRace('trial'));
function refreshFleetUI(){
 const info=RACERS[fleetIndex];$('vehicle-number').textContent='VX-'+info.number+' / '+info.name;$('vehicle-name').textContent=chassisNames[fleetIndex];
 for(const el of $('fleet-grid').children){const selected=Number(el.dataset.index)===fleetIndex;el.classList.toggle('selected',selected);el.setAttribute('aria-current',selected?'true':'false');el.querySelector('.fleet-state').textContent=selected?'EQUIPPED':'SELECT'}
}
function equipCraft(index){
 if(!Number.isInteger(index)||!fleet[index])return;fleetIndex=index;audio.setCraft?.(fleetIndex);crafts=[fleet[index],...fleet.filter((_,i)=>i!==index)];
 if(playerSpill){playerSpill.parent?.remove(playerSpill);for(const c of fleet)c.spill=null;crafts[0].spill=playerSpill;playerSpill.color.set(crafts[0].info.accent);crafts[0].root.add(playerSpill)}
 for(const c of fleet)c.materials.body.emissive.setRGB(0,0,0);
 try{localStorage.setItem('vanta-fleet-index',String(index))}catch{}
 refreshFleetUI();if(map.dots.length)setupMap();
}
function setupFleetCards(){
 fleet=crafts.slice();playerSpill=fleet[0].spill;
 const grid=$('fleet-grid');grid.textContent='';fleet.forEach((car,i)=>{
 const b=document.createElement('button');b.className='fleet-card';b.dataset.index=i;b.style.setProperty('--card-color',car.info.hex);b.setAttribute('aria-label','Equip '+car.info.name+' racecraft');b.innerHTML='<span class="fleet-num">VX-'+car.info.number+'</span><span class="fleet-caption"><strong></strong><small></small></span><span class="fleet-state"></span>';
 b.querySelector('strong').textContent=car.info.name;b.querySelector('small').textContent=chassisNames[i];
 const im=new Image();im.className='fleet-img';im.alt='';im.addEventListener('error',()=>im.remove());im.src='assets/fleet/'+i+'.webp';b.prepend(im);
 b.addEventListener('click',()=>{audio.cue('click');equipCraft(i);setMode('menu')});grid.append(b);
 });equipCraft(fleetIndex)
}
$('vehicle-btn').addEventListener('click',()=>{if(!ready||mode!=='menu')return;audio.cue('click');refreshFleetUI();setMode('fleet')});
$('fleet-back').addEventListener('click',()=>{audio.cue('click');setMode('menu')});
function refreshTour(){
 const sum=tourSummary(tour),p=$('tour-points'),list=$('tour-stage-list');
 p.textContent=String(sum.points).padStart(2,'0');$('tour-bar').style.width=(sum.completed/10*100)+'%';$('tour-stage-label').textContent=sum.completed+' / 10 STAGES COMPLETE';$('tour-award').textContent=sum.trophy||'86+ POINTS FOR WORLD CHAMPION';if(!storageAvailable)$('tour-stage-label').textContent+=' · SESSION ONLY';
 $('tour-start').textContent=sum.completed===0?'START TOUR':sum.next?'CONTINUE / '+getCourse(sum.next).name:'RETURN TO CIRCUITS';
 visible($('tour-reset'),!!sum.trophy);$('tour-message').textContent=sum.trophy?'Tour completed with '+sum.wins+' victories. Your passport records remain saved.':'Race all ten circuits at Standard difficulty and earn points toward the world champion trophy.';
 list.textContent='';TOUR_COURSES.forEach((id,i)=>{const c=getCourse(id),r=tour.rounds[i],el=document.createElement('div');el.className='tour-stage'+(r?' done':sum.next===id?' next':'');el.innerHTML='<b>'+String(i+1).padStart(2,'0')+'</b><div><strong></strong><small></small></div><span></span>';el.querySelector('strong').textContent=c.name;el.querySelector('small').textContent=r?'P'+r.rank+' · '+formatTime(r.time):c.difficulty;el.querySelector(':scope > span').textContent=r?'+'+r.points+' PT':sum.next===id?'NEXT':'—';list.append(el)})
}
function openTour(){audio.cue('click');refreshTour();setMode('championship')}
$('championship-btn').addEventListener('click',openTour);$('tour-back').addEventListener('click',()=>{audio.cue('click');setMode('circuits')});
$('tour-reset').addEventListener('click',()=>{if(!tourSummary(tour).trophy)return;tour=resetTour();refreshTour();audio.cue('click')});
async function beginTourRound(){
 const id=tourSummary(tour).next;if(!id){setMode('circuits');return}await chooseCircuit(id);if(ready&&!failed&&getCourse().id===id)startRace('race',true);
}
$('tour-start').addEventListener('click',()=>void beginTourRound());
function openCircuits(){if(!ready||mode!=='menu'||switching)return;audio.cue('click');refreshCircuitUI();setMode('circuits')}
$('circuit-btn').addEventListener('click',openCircuits);$('close-circuits').addEventListener('click',()=>{audio.cue('click');setMode('menu')});
function trackAssetLoad(timeoutMs){
 return createAssetLoadSession({timeoutMs,onProgress:(url,count,total)=>{
  if(mode==='loading'&&total>0)$('loading-status').textContent='Loading course assets · '+Math.min(count,total)+' / '+total;
 },onError:url=>console.warn('VANTA resource fallback',url)});
}
async function completeAssetLoad(session){
 const info=await session.seal(),cache=materialImageCache.status();
 shell.dataset.assetState=info.status;shell.dataset.assetDone=String(info.loaded);shell.dataset.assetTotal=String(info.total);
 shell.dataset.materialCacheEntries=String(cache.entries);shell.dataset.materialCacheBytes=String(cache.estimatedRGBABytes);
 shell.dataset.materialCacheHits=String(cache.hits);shell.dataset.materialCacheMisses=String(cache.misses);
 return info;
}
async function warmPreview(){
 if(failed||!renderer||!world||!crafts.length)return;
 $('loading-status').textContent='Calibrating circuit shaders';
 // Yield the loading screen before the real renderer's compile and upload.
 await new Promise(resolve=>requestAnimationFrame(resolve));
 if(failed)return;
 poseCraft(crafts[0],menuRacer,time,true);
 for(let i=1;i<crafts.length;i++)poseCraft(crafts[i],menuRacer,time,false);
 if(ghostCraft)poseCraft(ghostCraft,menuRacer,time,false);
 applyCamera(menuRacer,1,true,false);world.update(camera,0);
 // Three's compile() prepares all scene materials (including hidden AI craft).
 // One hidden preview render uploads the camera-visible textures/buffers.
 try{renderer.compile?.(scene,camera);renderer.render(scene,camera);shell.dataset.warmed='true'}
 catch(e){console.warn('VANTA preview warmup fallback',e);shell.dataset.warmed='fallback'}
}
async function chooseCircuit(id){
 if(switching||!ready)return;
 if(id===getCourse().id){setMode('menu');return}
 switching=true;let assets=null;setMode('loading');$('loading-status').textContent='Constructing '+getCourse(id).name+' circuit';$('loading-name').textContent=getCourse(id).name+' / WORLD TOUR';audio.cue('click');
 try{await new Promise(resolve=>requestAnimationFrame(()=>resolve()));
 world?.dispose();setCourse(id);assets=trackAssetLoad(1900);world=buildWorld(scene,{mobile,loadingManager:assets.manager,materialImageCache});race=null;audio.setCourse?.(id);setupMap();refreshCircuitUI();await completeAssetLoad(assets);await warmPreview();try{localStorage.setItem('vanta-active-course',id)}catch{}
 if(failed)return;cameraFov=54;menuAge=0;race=null;ghostReplay=null;ghostRecorder=null;grandPrixRecorder=null;lastReplay=bestReplay=film=null;ghostReference=null;clearParticles();refreshCircuitUI();setMode('menu');resize();
 }catch(e){assets?.cancel();console.error('VANTA circuit',e);errorScreen('The circuit could not initialise. Reload to try again.')}finally{switching=false}
}
function schoolDevice(){return shell.classList.contains('touch-ui')?(pilotPrefs.hand==='right'?'touch-right':'touch'):padConnected?'gamepad':'keyboard'}
function refreshSchool(){
 const input=lessonControl(schoolDevice());$('school-intro').textContent=input.intro;$('school-steer').textContent=input.steer;
 $('school-brake').textContent=input.brake;$('school-surge').textContent=input.surge;$('school-course').textContent=getCourse().name+' / SOLO PRACTICE';
}
function openSchool(){if(!ready||mode!=='menu'||switching)return;audio.cue('click');refreshSchool();setMode('training-guide')}
function closeSchool(){audio.cue('click');setMode('menu')}
$('training-btn').addEventListener('click',openSchool);$('school-back').addEventListener('click',closeSchool);
$('school-start').addEventListener('click',()=>startRace('training'));$('school-retry').addEventListener('click',()=>startRace('training'));
$('school-race').addEventListener('click',()=>startRace('race'));$('school-result-back').addEventListener('click',garage);
function updateCoach(){
 if(!practice||!race||mode!=='race')return;
 const lesson=lessonView(practice,schoolDevice(),nextPad(race.player.pos));
 txt('coach-step',String(Math.min(4,practice.stage+1)).padStart(2,'0')+'/04');txt('coach-title',lesson.title);txt('coach-instruction',lesson.instruction);txt('coach-detail',lesson.detail);pct('coach-fill',lesson.progress*100);
 setData(shell,'trainingStage',practice.stage);
}
function finishTraining(){
 if(!practice||mode==='training-result')return;
 controls.reset();accum=0;const passed=practice.finished;
 $('school-result-kicker').textContent=getCourse().name+' / FLIGHT ACADEMY';
 $('school-result-title').replaceChildren(document.createTextNode(passed?'READY TO RACE':'PRACTICE COMPLETE'),Object.assign(document.createElement('span'),{className:'accent',textContent:'.'}));
 $('school-result-score').textContent=String(practice.stage).padStart(2,'0')+'/04';
 $('school-result-sub').textContent=passed?'ALL SKILLS VERIFIED':'SKILLS VERIFIED';
 $('school-result-stats').textContent=formatTime(race.time)+' TRAINING · HULL '+Math.round(race.player.health)+'%';
 $('school-result-grid').replaceChildren(...SCHOOL_SKILLS.map((name,i)=>{const cell=document.createElement('div'),mark=document.createElement('span');cell.className=i<practice.stage?'checked':'';cell.textContent=name;mark.textContent=i<practice.stage?'✓ VERIFIED':'TO PRACTISE';cell.append(mark);return cell}));
 setData(shell,'trainingStage',practice.stage);audio.cue(passed?'win':'finish');setMode('training-result');
}
function savedCourseGhost(c){const memory=memoryGhosts.get(c.id),stored=loadGhost(c.id);
 if(preferGhost(c,memory,stored))return memory;return compatibleGhost(c,stored)?stored:null;
}
function startRace(which=selectedMode,asSeries=false){
 if(!ready||failed||switching)return;seriesRunning=asSeries;seriesResult=null;
 void audio.unlock();audio.cue('click');selectedMode=which;practice=which==='training'?createTraining():null;shell.dataset.training=String(!!practice);shell.dataset.trainingStage=practice?'0':'';activeRaceDifficulty=which==='trial'||which==='training'||asSeries?'standard':selectedDifficulty;race=createRace(practice?'trial':which,activeRaceDifficulty);shell.dataset.activeRaceDifficulty=activeRaceDifficulty;lastReplay=bestReplay=film=null;ghostRecorder=which==='trial'?createRecorder(fleetIndex):null;grandPrixRecorder=which==='race'?createGrandPrixRecorder(fleetIndex):null;ghostReplay=which==='trial'?savedCourseGhost(getCourse()):null;ghostReference=ghostReplay?createGhostReference(getCourse(),ghostReplay,passport[getCourse().id]?.trial?.time):null;cameraLane=0;cameraDist=22;cameraHeight=11;cameraFov=65;
 controls.reset();resetPerf();resetRecoil(contactRecoil);accum=uiAccum=0;eventTimer=0;goFlash=0;shake=0;impactFlash=boostFlash=0;lastBoost=false;lastBrake=false;
 lastTime=performance.now();visible($('event-callout'),false);visible($('pad-hint'),false);setMode('countdown');
 $('position-label').textContent=practice?'PRACTICE':'POSITION';$('rank-total').textContent=which==='race'?'/ 06':'/ 01';$('rank-value').textContent=which==='race'?'06':'01';
 const circuit=getCourse();$('intro-kicker').textContent=seriesRunning?'CHAMPIONSHIP / STAGE '+(tourSummary(tour).completed+1)+' OF 10':(practice?'PILOT SCHOOL / SOLO PRACTICE':which==='trial'?'TIME TRIAL':activeRaceDifficulty.toUpperCase()+' / GRAND PRIX');$('intro-track').textContent=circuit.name;$('pause-track').textContent=circuit.name+' / '+(practice?'PILOT SCHOOL':which==='trial'?'TIME TRIAL':activeRaceDifficulty.toUpperCase());$('intro-meta').textContent=(circuit.length/1000).toFixed(2)+' KM · '+String(circuit.laps).padStart(2,'0')+' LAPS · '+circuit.difficulty;
 $('countdown').classList.remove('go');$('countdown').textContent='3';visible($('countdown'),true);
 audio.update({...race.player,maxSpeed:MAX_SPEED});updateHUD(true);clearParticles();
}
function garage(){
 if(!ready)return;seriesRunning=false;seriesResult=null;practice=null;shell.dataset.training='false';shell.dataset.trainingStage='';audio.cue('click');race=null;ghostReplay=null;ghostReference=null;ghostRecorder=null;grandPrixRecorder=null;lastReplay=bestReplay=film=null;menuAge=0;eventTimer=0;goFlash=0;resetRecoil(contactRecoil);controls.reset();clearParticles();setMode('menu');
}
function pauseRace(){
 if(mode!=='race'&&mode!=='countdown')return;
 priorPhase=mode;controls.reset();refreshPerfReadout();audio.cue('click');setMode('paused');accum=0;
}
function resumeRace(){
 if(mode!=='paused'||!race)return;void audio.unlock();audio.cue('click');accum=0;lastTime=performance.now();setMode(priorPhase);
}
function togglePause(){if(mode==='pilot-setup'){closePilotSetup();return}if(mode==='replay'){closeFilm();return}if(mode==='training-guide'){closeSchool();return}if(mode==='training-result'){garage();return}if(mode==='difficulty'){closeDifficulty();return}if(mode==='analysis'){setMode('result');return}if(mode==='mixer'){closeMix();return}if(mode==='fleet'||mode==='briefing')setMode('menu');else if(mode==='championship')setMode('circuits');else if(mode==='circuits')setMode('menu');else if(mode==='paused')resumeRace();else if(mode==='race'||mode==='countdown')pauseRace()}
$('race-btn').addEventListener('click',()=>startRace('race'));$('trial-btn').addEventListener('click',()=>startRace('trial'));
$('pause-btn').addEventListener('click',pauseRace);$('resume-btn').addEventListener('click',resumeRace);
$('restart-btn').addEventListener('click',()=>startRace(selectedMode,seriesRunning));$('garage-btn').addEventListener('click',garage);
function again(){if(seriesResult){if(tourSummary(tour).next)void beginTourRound();else openTour()}else startRace(selectedMode)}
$('again-btn').addEventListener('click',again);$('result-garage').addEventListener('click',garage);
function setupControls(){
 controls=createControls({shell,response:pilotPrefs.response,joystick:$('joystick'),knob:$('joy-knob'),boostButton:$('boost-btn'),brakeButton:$('brake-btn'),
 onMenuKey:e=>routeMenuKey(shell,mode,e),onMenuMove:key=>routeMenuPad(shell,mode,key,delta=>{if(film)seekFilm(film.t+delta)}),onMenuConfirm:()=>confirmMenuPad(shell,mode),onMenuBack:()=>mode==='result'?garage():togglePause(),onPause:togglePause,onCamera:toggleCamera,onEnter(){if(mode==='menu')startRace('race');else if(mode==='paused')resumeRace();else if(mode==='result')again();else if(mode==='replay')toggleFilm();else if(mode==='training-guide')startRace('training');else if(mode==='training-result')startRace('race')},
 onRestart(){if(mode==='paused')startRace(selectedMode,seriesRunning);else if(mode==='result')again();else if(mode==='replay')seekFilm(0);else if(mode==='training-result')startRace('training')}});
}
function finishRace(){
 if(practice){finishTraining();return}
 if(mode==='result'||!race?.result)return;
 const r=race.result;resultAge=0;controls.reset();
 if(grandPrixRecorder){const recorded=finishGrandPrix(grandPrixRecorder,race,getCourse());lastReplay=replayable(getCourse(),recorded)?recorded:null;grandPrixRecorder=null;}
 const trial=r.mode==='trial';const rank=r.rank,c=getCourse();
 const {newBest:record,medal,comparison}=recordResult(passport,c.id,trial?'trial':raceRecordKey(activeRaceDifficulty),r,goldPars[c.id]||60);
 // Keep cards and passport totals current even when the final Tour result
 // returns straight to circuits, bypassing the next course load.
 refreshCircuitUI();
 if(trial&&ghostRecorder&&finishRecorder(ghostRecorder,r.time,race.player)){
  ghostRecorder.splits=snapshotCrossings(race.timing);
  const candidate=ghostData(ghostRecorder,r.time,c.id),previous=savedCourseGhost(c);
  lastReplay=replayable(c,candidate)?candidate:null;bestReplay=replayable(c,previous)&&previous.time<candidate?.time-.005?previous:null;
  if(preferGhost(c,candidate,previous)){memoryGhosts.set(c.id,candidate);saveGhost(c.id,ghostRecorder,r.time,undefined,(fresh,old)=>preferGhost(c,fresh,old))}
 }
 $('result-kicker').textContent=c.name+(trial?' / TIME TRIAL COMPLETE':' / '+activeRaceDifficulty.toUpperCase()+' RACE COMPLETE');
 const pill=$('medal-pill');pill.textContent='◆ '+MEDALS[medal];pill.className='medal-pill '+MEDALS[medal].toLowerCase();visible(pill,medal>0);
 $('result-title').innerHTML=(trial?'RUN COMPLETE':rank===1?'VICTORY':rank<=3?'PODIUM':'RACE COMPLETE')+'<span class="accent">.</span>';
 $('result-rank').textContent=trial?'TT':String(rank).padStart(2,'0');$('result-rank-label').textContent=trial?'PERSONAL TIME TRIAL':'OF SIX PILOTS';
 const timeLabel=$('result-time-label');timeLabel.textContent=comparison.label;timeLabel.dataset.comparison=comparison.state;
 $('result-time').textContent=formatTime(r.time);
 $('result-lap').textContent=formatTime(Math.min(...r.lapTimes));
 $('result-speed').innerHTML=Math.round(r.topSpeed*3.6)+'<span> KM/H</span>';
 $('result-pads').textContent=String(r.gates).padStart(2,'0');$('result-detail').textContent='HULL '+Math.round(r.health)+'% · CONTACTS '+r.collisions+' · DRIFT '+Math.round(r.driftMetres||0)+' M';
 $('again-btn').firstElementChild.textContent=trial?'RUN AGAIN':'RACE AGAIN';
 visible($('new-record'),record);visible($('analysis-btn'),!!r.timing);$('analysis-btn').firstChild.textContent=trial?'SECTOR ANALYSIS ':'RACE DEBRIEF ';$('analysis-btn').setAttribute('aria-label',trial?'View sector timing analysis':'View field results and sector timing');visible($('replay-btn'),!!lastReplay);$('replay-btn').setAttribute('aria-label',trial?'Watch time trial replay':'Watch six-pilot Grand Prix replay');
 if(seriesRunning&&finishTourRound(tour,c.id,r)){seriesResult=tourSummary(tour);$('tour-result').textContent='STAGE '+seriesResult.completed+' / 10  ·  +'+tour.rounds.at(-1).points+(tour.rounds.at(-1).points===1?' POINT':' POINTS')+'  ·  '+seriesResult.points+' TOTAL';visible($('tour-result'),true);$('again-btn').firstElementChild.textContent=seriesResult.next?'NEXT STAGE':'VIEW TOUR';}
 else visible($('tour-result'),false);
 setMode('result');
}
// Independent playback of actual fixed-step time-trial samples. No solver,
// progression write or race controls are reachable from this surface.
function placeReplaySpill(car){
 if(!playerSpill||!car)return;
 playerSpill.parent?.remove(playerSpill);for(const c of fleet)c.spill=null;
 car.spill=playerSpill;playerSpill.color.set(car.info.accent);car.root.add(playerSpill);
}
function refreshFilmControls(){
 if(!film)return;
 const action=film.playing?'pause':film.t>=film.data.time?'restart':'play';
 setInterfaceIcon($('replay-play'),action);$('replay-play').querySelector('.vh-label').textContent=action==='restart'?'REPLAY':action.toUpperCase();
 $('replay-play').setAttribute('aria-label',film.playing?'Pause playback':film.t>=film.data.time?'Replay from beginning':'Play replay');
 $('replay-camera').textContent='CAM: '+film.camera;
 $('replay-rate').textContent=film.rate+'×';$('replay-rate').setAttribute('aria-label','Change playback speed, current '+film.rate+'×');
 $('replay-source').textContent=filmSource==='last'?'LAST RUN':filmBestKind==='GHOST'?'BEST GHOST':'PERSONAL BEST';
 $('replay-source').setAttribute('aria-pressed',String(filmSource==='best'));
 visible($('replay-source'),!!lastReplay&&!!bestReplay);
}
function drawFilmTimeline(){
 const {bands,ticks}=replayTimeline(film.data),path=rows=>rows.map(([a,b])=>'M'+(a*1000).toFixed(2)+' '+0+'H'+(b*1000).toFixed(2)).join(' ');
 $('replay-brake-bands').setAttribute('d',path(bands.brake));$('replay-surge-bands').setAttribute('d',path(bands.surge));
 $('replay-sector-ticks').setAttribute('d',ticks.filter(x=>!x.lap).map(x=>'M'+(x.x*1000).toFixed(2)+' 0V24').join(' '));
 $('replay-lap-tick').setAttribute('d',ticks.filter(x=>x.lap).map(x=>'M'+(x.x*1000).toFixed(2)+' 0V24').join(' '));
}
function selectFilm(source){
 const g=source==='best'?bestReplay:lastReplay;if(!g)return;
 const next=createReplay(getCourse(),g);if(!next)return;
 if(film){next.rate=film.rate;next.camera=film.camera;next.playing=false}
 else next.camera=cameraMode;
 film=next;filmSource=source;lastTime=0;clearParticles();placeReplaySpill(fleet[g.craft]);audio.setCraft?.(g.craft);
 const gp=g.type==='grand-prix';panes.replay.setAttribute('aria-label',gp?'Grand Prix replay':'Time trial replay');visible($('replay-field'),gp);$('replay-note').textContent=gp?'6 PILOTS · RECORDED 10 HZ':'RECORDED 10 HZ · RECONSTRUCTED FLIGHT';
 $('replay-course').textContent=getCourse().name+' / '+RACERS[g.craft].name+(gp?' / '+g.difficulty.toUpperCase()+' GRAND PRIX':'')+(filmOrigin==='briefing'?' / '+(filmBestKind==='PB'?'BEST RUN':'BEST GHOST'):'');
 $('replay-duration').textContent=formatTime(g.time);
 refreshFilmControls();drawFilmTimeline();
 if(mode==='replay')audio.setMode(film.playing?'race':'paused');
}
function openFilm(){
 if(mode!=='result'||!lastReplay)return;
 void audio.unlock();audio.cue('click');shake=impactFlash=boostFlash=0;resetRecoil(contactRecoil);
 $('impact-fx').style.opacity=$('boost-fx').style.opacity='0';
 filmOrigin='result';filmBestKind=ghostReference?.kind||'PB';selectFilm('last');if(!film)return;
 setMode('replay');
}
function openBestFilm(){
 if(mode!=='briefing')return;const c=getCourse(),g=savedCourseGhost(c);
 if(!replayable(c,g))return;
 filmOrigin='briefing';filmBestKind=createGhostReference(c,g,passport[c.id]?.trial?.time)?.kind||'GHOST';lastReplay=null;bestReplay=g;film=null;
 void audio.unlock();audio.cue('click');shake=impactFlash=boostFlash=0;resetRecoil(contactRecoil);
 $('impact-fx').style.opacity=$('boost-fx').style.opacity='0';selectFilm('best');if(!film)return;
 setMode('replay');
}
$('brief-replay').addEventListener('click',openBestFilm);
function closeFilm(){
 if(mode!=='replay'||!film)return;
 film=null;filmPointer=null;placeReplaySpill(crafts[0]);audio.setCraft?.(fleetIndex);clearParticles();lastTime=0;resultAge=0;
 // Leave the real finished race and its measured results untouched.
 audio.cue('click');if(filmOrigin==='briefing'){lastReplay=bestReplay=null;setMode('briefing')}
 else{setMode('result');}
}
function pauseFilm(){
 if(mode!=='replay'||!film||!film.playing)return;
 film.playing=false;film.dirty=true;audio.setMode('paused');refreshFilmControls();
}
function toggleFilm(){
 if(mode!=='replay'||!film)return;
 const before=film.t;toggleReplay(film);if(film.t<before)clearParticles();
 lastTime=0;audio.cue('click');audio.setMode(film.playing?'race':'paused');refreshFilmControls();
}
function seekFilm(t){
 if(mode!=='replay'||!film)return;
 seekReplay(film,t);clearParticles();audio.setMode('paused');refreshFilmControls();lastTime=0;
}
function cycleFilmCamera(){
 if(mode!=='replay'||!film)return;
 film.camera=REPLAY_CAMERAS[(REPLAY_CAMERAS.indexOf(film.camera)+1)%REPLAY_CAMERAS.length];film.dirty=true;refreshFilmControls();audio.cue('click');
}
$('replay-btn').addEventListener('click',openFilm);$('replay-back').addEventListener('click',closeFilm);
$('replay-play').addEventListener('click',toggleFilm);$('replay-camera').addEventListener('click',cycleFilmCamera);
$('replay-rate').addEventListener('click',()=>{if(!film)return;film.rate=REPLAY_RATES[(REPLAY_RATES.indexOf(film.rate)+1)%REPLAY_RATES.length];film.dirty=true;refreshFilmControls();audio.cue('click')});
$('replay-source').addEventListener('click',()=>{if(film)selectFilm(filmSource==='last'?'best':'last')});
const filmScrub=$('replay-scrub');let filmPointer=null;
function scrubPointer(e){
 if(!film)return;const rect=filmScrub.getBoundingClientRect(),rotated=shell.classList.contains('rotated'),pt=pointerToLogical(e.clientX,e.clientY,rect,rotated);
 seekFilm(clamp(.5+pt.x/(rotated?rect.height:rect.width),0,1)*film.data.time);
}
filmScrub.addEventListener('pointerdown',e=>{if(filmPointer!==null||!film)return;e.preventDefault();filmPointer=e.pointerId;filmScrub.focus({preventScroll:true});try{filmScrub.setPointerCapture(e.pointerId)}catch{}scrubPointer(e)});
filmScrub.addEventListener('pointermove',e=>{if(e.pointerId===filmPointer){e.preventDefault();scrubPointer(e)}});
for(const event of ['pointerup','pointercancel','lostpointercapture'])filmScrub.addEventListener(event,e=>{if(e.pointerId===filmPointer)filmPointer=null});
filmScrub.addEventListener('keydown',e=>{
 if(!film)return;let t=film.t;
 if(e.key==='ArrowRight'||e.key==='ArrowUp')t+=1;else if(e.key==='ArrowLeft'||e.key==='ArrowDown')t-=1;
 else if(e.key==='Home')t=0;else if(e.key==='End')t=film.data.time;
 else if(e.key==='PageUp')t+=film.data.time*.1;else if(e.key==='PageDown')t-=film.data.time*.1;else return;
 e.preventDefault();seekFilm(t);
});
function renderFilm(dt){
 const wasPlaying=film.playing;const redraw=film.dirty;advanceReplay(film,dt);const p=replayAt(film);
 if(!p){closeFilm();return}
 const car=fleet[film.data.craft],pack=grandPrixAt(film,filmPack);
 for(const c of fleet){const r=pack?.rivals.find(r=>r.craft===c.index);poseCraft(c,c===car?p:r||p,film.t,c===car||!!r);if(r){c.materials.body.emissive.setRGB(0,0,0);c.materials.body.emissiveIntensity=0}}
 car.materials.body.emissive.setRGB(0,0,0);car.materials.body.emissiveIntensity=0;
 if(ghostCraft)poseCraft(ghostCraft,p,time,false);
 const q=replayCamera(p,film.camera,HALF_WIDTH,MAX_SPEED,filmCamera);
 camera.position.set(q.position.x,q.position.y,q.position.z);camera.up.set(q.up.x,q.up.y,q.up.z).normalize();
 camera.lookAt(q.target.x,q.target.y,q.target.z);if(!reducedMotion)camera.rotateZ(q.roll);
 camera.fov=cameraFov=comfortFov(q.fov,reducedMotion,film.camera);camera.updateProjectionMatrix();
 p.conditions=conditionsAt(p.pos,getCourse().id,p.conditions||{});
 world?.update(camera,wasPlaying?dt*film.rate:0,p);
 ionTrail?.update(p,dt*film.rate,film.playing&&!reducedMotion);
 drawScreenFX(dt);renderer.render(scene,camera);
 const progress=clamp(film.t/film.data.time,0,1),sec=sectorAt(Math.max(0,Math.min(p.pos,LENGTH*MAX_LAPS-.001))),lap=Math.min(MAX_LAPS,Math.floor(Math.max(0,p.pos)/LENGTH)+1);
 film.uiClock=(film.uiClock||0)+dt;
 if(redraw||!film.playing||film.uiClock>=.066){film.uiClock=0;
 setText($('replay-time'),formatTime(film.t));
 setText($('replay-sector'),'L'+lap+' / '+sec.name);
 setText($('replay-speed'),Math.round(p.speed*3.6));
 setText($('replay-health'),Math.round(p.health)+'%');
 setText($('replay-energy'),Math.round(p.energy)+'%');
 if(pack)setText($('replay-rank'),String(pack.rank).padStart(2,'0')+'/06');
 setText($('replay-input'),p.brake?'AIRBRAKE':p.boost?'SURGE':p.steer<-.15?'STEER LEFT':p.steer>.15?'STEER RIGHT':'COAST / DRIVE');
 filmScrub.style.setProperty('--film-progress',(progress*100).toFixed(3)+'%');
 setAttr(filmScrub,'aria-valuenow',film.t.toFixed(2));setAttr(filmScrub,'aria-valuemax',film.data.time.toFixed(2));setAttr(filmScrub,'aria-valuetext',formatTime(film.t)+' of '+formatTime(film.data.time));
 }
 if(wasPlaying&&film.playing){audioAccum+=dt;if(audioAccum>=.033){audioAccum=0;audio.update({...p,maxSpeed:MAX_SPEED,finalLap:lap===MAX_LAPS,rivals:pack?pack.rivals.filter(r=>!r.finishTime).map(r=>({id:r.id,gap:((r.pos-p.pos+LENGTH*.5)%LENGTH+LENGTH)%LENGTH-LENGTH*.5,laneDelta:r.lane-p.lane,speed:r.speed})):[]})}}
 if(wasPlaying&&!film.playing){audio.setMode('paused');refreshFilmControls()}
 film.dirty=false;
}
function splitDelta(n){return Math.abs(n)<.005?'0.00':(n<0?'−':'+')+Math.abs(n).toFixed(2)}
let analysisMode='laps';
function analysisCell(key,val){let e=document.createElement('div'),k=document.createElement('small'),v=document.createElement('strong');k.textContent=key;v.textContent=val;e.append(k,v);return e}
function fieldStandings(){
 const c=getCourse(),pack=lastReplay?.type==='grand-prix'?grandPrixAt({data:lastReplay,t:lastReplay.time}):null;
 return raceStandings(c,race,crafts.map(car=>car.index),pack);
}
function renderField(standings){
 const {rows,winner,player,finishers,clock,exactPositions}=standings,toggle=$('analysis-toggle');
 panes.analysis.setAttribute('aria-label','Grand Prix field results');$('analysis-kicker').textContent=getCourse().name+' / '+activeRaceDifficulty.toUpperCase()+' FIELD RESULTS';
 visible(toggle,true);toggle.textContent='SECTOR TIMES';toggle.setAttribute('aria-label','Show sector timing');toggle.setAttribute('aria-pressed','true');
 $('analysis-col0').textContent='PILOT';$('analysis-col1').textContent='FINISH';$('analysis-col2').textContent='Δ WINNER';$('analysis-col3').textContent='STATUS';
 const cells=[['WINNER',RACERS[winner.craft].name],['WINNING TIME',formatTime(winner.time)],['YOUR PLACE',String(player.rank).padStart(2,'0')+' / 06'],['FINISHERS',String(finishers)+' / 06'],['YOUR GAP',player.gap<.005?'0.00 s':splitDelta(player.gap)+' s']];
 $('analysis-overview').replaceChildren(...cells.map(([k,v])=>analysisCell(k,v)));
 $('analysis-rows').replaceChildren(...rows.map(r=>{const row=document.createElement('div'),name=document.createElement('span'),time=document.createElement('b'),gap=document.createElement('b'),status=document.createElement('b');
  row.className='analysis-row standings-row'+(r.player?' own-standing':'');row.style.setProperty('--standing-color',RACERS[r.craft].hex);
  name.textContent=String(r.rank).padStart(2,'0')+' / '+RACERS[r.craft].name+(r.player?' · YOU':'');time.textContent=r.finished?formatTime(r.time):'—';gap.textContent=r.finished?(r.rank===1?'—':splitDelta(r.gap)+' s'):'—';status.textContent=r.finished?(r.rank===1?'WINNER':'FINISHED'):remainingLabel(r.remaining);if(r.finished)time.classList.add('fastest');if(r.player)name.classList.add('gain');row.append(name,time,gap,status);return row;}));
 $('analysis-legend-left').textContent='FINISHED BY YOUR FLAG';$('analysis-legend-right').textContent='UNFINISHED PILOTS REMAIN ON TRACK';
 $('analysis-footer').textContent=exactPositions?'OFFICIAL CROSSING TIMES · REMAINING DISTANCE SAMPLED AT YOUR FINISH':'OFFICIAL CROSSING TIMES · REMAINING DISTANCE FROM FINAL SIMULATION TICK';
}
function renderAnalysis(){
 const t=race?.result?.timing,c=getCourse();if(!t||t.laps.length!==2)return;
 const standings=fieldStandings();if(analysisMode==='field'&&standings){renderField(standings);return}
 panes.analysis.setAttribute('aria-label','Race sector timing analysis');$('analysis-col0').textContent='TRACK SECTOR';
 const [a,b]=t.laps,comparison=ghostReference?compareGhostSectors(t,ghostReference):null,showGhost=analysisMode==='ghost'&&!!comparison;
 const toggle=$('analysis-toggle');visible(toggle,!!comparison||!!standings);toggle.setAttribute('aria-pressed',String(showGhost));toggle.setAttribute('aria-label',standings?'Show Grand Prix field results':'Switch timing comparison');toggle.textContent=standings?'FIELD RESULTS':showGhost?'LAP 1 / 2':'VS '+(comparison?.kind||'PB');
 $('analysis-kicker').textContent=c.name+' / '+(showGhost?'GHOST SPLIT COMPARISON':'SECTOR TELEMETRY');
 if(showGhost){
  const label=(comparison.exact?'':'≈ ')+comparison.kind;
  $('analysis-col1').textContent='YOUR 2 LAPS';$('analysis-col2').textContent=label+' 2 LAPS';$('analysis-col3').textContent='Δ VS '+label;
  $('analysis-legend-left').textContent='FASTER SECTOR TOTAL';$('analysis-legend-right').textContent='SUM OF BOTH LAPS';
  $('analysis-footer').textContent=comparison.exact?'EXACT CHECKPOINT SPLITS · TOTAL DELTA INCLUDES LAUNCH':'≈ LEGACY GHOST ESTIMATES FROM SAMPLED POSITION · TOTAL DELTA INCLUDES LAUNCH';
  const cells=[['RUN TIME',formatTime(t.total)],['PREVIOUS '+label,formatTime(comparison.previousTime)],['Δ TOTAL',splitDelta(comparison.totalDelta)+' s'],['Δ LAUNCH',splitDelta(comparison.launchDelta)+' s'],['BEST GAIN',comparison.biggestGain<-.005?splitDelta(comparison.biggestGain)+' s':'—']];
  $('analysis-overview').replaceChildren(...cells.map(([k,v])=>analysisCell(k,v)));
 }else{
  $('analysis-col1').textContent='LAP 01';$('analysis-col2').textContent='LAP 02';$('analysis-col3').textContent='Δ LAP 02';
  $('analysis-legend-left').textContent='FASTEST OF TWO LAPS';$('analysis-legend-right').textContent='Δ = LAP 02 − LAP 01';
  $('analysis-footer').textContent='TIMING FROM ACTUAL SECTOR CROSSINGS · LAUNCH TIME EXCLUDED FROM LAP AND SECTOR TOTALS';
  const cells=[['LAP 01',formatTime(a.time)],['LAP 02',formatTime(b.time)],['LAP CHANGE',splitDelta(b.time-a.time)+' s'],['IDEAL LAP',formatTime(t.ideal)],['LAUNCH',t.launch.toFixed(2)+' s']];
  $('analysis-overview').replaceChildren(...cells.map(([k,v])=>analysisCell(k,v)));
 }
 $('analysis-rows').replaceChildren(...c.sectors.map((sec,i)=>{
  const row=document.createElement('div'),name=document.createElement('span'),v1=document.createElement('b'),v2=document.createElement('b'),delta=document.createElement('b');
  const current=showGhost?comparison.sectors[i].current:a.segments[i],other=showGhost?comparison.sectors[i].prior:b.segments[i],change=showGhost?current-other:other-current;
  row.className='analysis-row';name.textContent=String(i+1).padStart(2,'0')+' / '+sec.name;name.title=sec.name;
  v1.textContent=current.toFixed(2)+' s';v2.textContent=other.toFixed(2)+' s';delta.textContent=splitDelta(change)+' s';
  if(current<=other+.005)v1.classList.add('fastest');if(other<=current+.005)v2.classList.add('fastest');
  if(Math.abs(change)>=.005)delta.classList.add(change<0?'gain':'loss');row.append(name,v1,v2,delta);return row;
 }));
}
function openAnalysis(){
 const t=race?.result?.timing;if(mode!=='result'||!t||t.laps.length!==2)return;
 audio.cue('click');analysisMode=fieldStandings()?'field':ghostReference?'ghost':'laps';renderAnalysis();setMode('analysis');
}
$('analysis-btn').addEventListener('click',openAnalysis);$('analysis-back').addEventListener('click',()=>{audio.cue('click');setMode('result')});
$('analysis-toggle').addEventListener('click',()=>{if(mode!=='analysis')return;const standings=fieldStandings();if(!standings&&!ghostReference)return;audio.cue('click');analysisMode=standings?(analysisMode==='field'?'laps':'field'):(analysisMode==='ghost'?'laps':'ghost');renderAnalysis()});
const map={dots:[],normalise:null,xy:{},screen:[0,0]};
function setupMap(){
 const points=minimapPoints(180),minx=Math.min(...points.map(p=>p.x)),maxx=Math.max(...points.map(p=>p.x)),minz=Math.min(...points.map(p=>p.z)),maxz=Math.max(...points.map(p=>p.z));
 const scale=Math.min(98/(maxx-minx),91/(maxz-minz)),cx=(maxx+minx)/2,cz=(maxz+minz)/2;
 map.normalise=(p,out=[])=>{out[0]=57+(p.x-cx)*scale;out[1]=54+(p.z-cz)*scale;return out};
 const path=points.map((p,i)=>{const [x,y]=map.normalise(p);return (i?'L':'M')+x.toFixed(1)+' '+y.toFixed(1)}).join(' ')+' Z';
 $('map-track').setAttribute('d',path);$('map-track-shadow').setAttribute('d',path);
 const [sx,sy]=map.normalise(sample(0));$('map-start').setAttribute('cx',sx);$('map-start').setAttribute('cy',sy);
 for(const d of map.dots)d.remove();map.dots=[];
 for(let i=1;i<6;i++){const c=document.createElementNS('http://www.w3.org/2000/svg','circle');c.setAttribute('r','2.45');c.setAttribute('fill',crafts[i]?.info.hex||RACERS[i].hex);c.setAttribute('stroke','#263440');c.setAttribute('stroke-width','.75');$('map-rivals').appendChild(c);map.dots.push(c)}
}
function updateMap(){
 const p=race.player,[x,y]=map.normalise(samplePlanar(p.pos,map.xy),map.screen);
 const sx=x.toFixed(1),sy=y.toFixed(1);for(const id of ['map-player','map-player-ring']){setAttr($(id),'cx',sx);setAttr($(id),'cy',sy)}
 const ghost=ghostReplay&&race.mode==='trial'?ghostAt(ghostReplay,race.time):null,ghostDot=$('map-ghost');visible(ghostDot,!!ghost&&mode==='race');if(ghost){const [gx,gy]=map.normalise(samplePlanar(ghost.pos,map.xy),map.screen);setAttr(ghostDot,'cx',gx.toFixed(1));setAttr(ghostDot,'cy',gy.toFixed(1))}
 for(let i=0;i<5;i++){
  const dot=map.dots[i],r=race.rivals[i];setCSS(dot,'display',r?'':'none');if(!r)continue;
  let [rx,ry]=map.normalise(samplePlanar(r.pos,map.xy),map.screen);setAttr(dot,'cx',rx.toFixed(1));setAttr(dot,'cy',ry.toFixed(1))
 }
}
const trafficRadar=createTrafficRadar();
const trafficNodes=['left','right'].map(side=>({side,el:$('traffic-'+side),direction:$('traffic-'+side+'-side'),level:$('traffic-'+side+'-level')}));
function drawTraffic(active){
 if(!active){resetTrafficRadar(trafficRadar);for(const n of trafficNodes)visible(n.el,false);return;}
 updateTrafficRadar(trafficRadar,race,true);
 for(const n of trafficNodes){const level=trafficRadar[n.side],on=level>0;visible(n.el,on);if(!on)continue;const rear=trafficRadar[n.side+'Rear'],dir=rear?'REAR':n.side.toUpperCase(),severity=level===2?'CLOSE':'NEAR';setText(n.direction,dir);setText(n.level,severity);setData(n.el,'level',level===2?'close':'near');setAttr(n.el,'aria-label',(level===2?'Possible contact path':'Nearby rival')+' '+(rear?'behind':n.side));}
}
let lastHudText={};
function txt(id,value){if(lastHudText[id]===value)return;lastHudText[id]=value;$(id).textContent=value}
function pct(id,n){setCSS($(id),'width',Number(clamp(n,0,100).toFixed(1))+'%')}
function updateHUD(){
 if(!race)return;
 const p=race.player,s=Math.max(0,p.pos),sector=sectorAt(s);
 txt('rank-value',String(race.rank).padStart(2,'0'));txt('lap-value',String(Math.min(MAX_LAPS,race.lap)).padStart(2,'0')+' / '+String(MAX_LAPS).padStart(2,'0'));
 txt('race-time',formatTime(race.time));txt('best-lap',formatTime(race.bestLap));txt('sector-value',sector.name);
 txt('speed-value',String(Math.round(p.speed*3.6)).padStart(3,'0'));pct('speed-fill',p.speed/MAX_SPEED*100);
 txt('energy-value',Math.round(p.energy)+'%');txt('health-value',Math.round(p.health)+'%');
 pct('energy-fill',p.energy);pct('health-fill',p.health);pct('race-progress',s/(LENGTH*MAX_LAPS)*100);
 toggleClass(document.querySelector('.hull-panel'),'danger',p.health<35);
 txt('hull-note',p.health<35?'HULL CRITICAL':p.health<68?'HULL DAMAGED':'SYSTEM NOMINAL');
 txt('energy-note',p.boost?'SURGE ACTIVE':p.boostLocked||p.energy<3?'RELEASE • RECHARGE':shell.classList.contains('touch-ui')?'HOLD SURGE':padConnected?'A / RT • TO SURGE':'SPACE • TO SURGE');
 txt('drive-mode',p.boost?'SURGE DRIVE':p.brake?'AIRBRAKE':Math.abs(p.drift)>.3?'DRIFT':'CRUISE');setClassName($('drive-mode'),'drive-mode'+(p.boost?' surge':p.brake?' brake':''));
 toggleClass($('boost-btn'),'empty',p.boostLocked||p.energy<3);setAttr($('boost-btn'),'aria-valuenow',Math.round(p.energy));
 const next=nextPad(p.pos),onRace=mode==='race';
 drawTraffic(onRace&&!practice&&race.mode==='race'&&goFlash<=.2);
 const showPad=onRace&&next.distance<clamp(p.speed*.93,128,190)&&next.distance> -next.pad.len&&eventTimer<.65;
 visible($('pad-hint'),showPad);
 if(showPad){
  const side=next.pad.lane< -1?'LEFT':next.pad.lane>1?'RIGHT':'CENTRE';
  txt('pad-side',side);setInterfaceIcon($('pad-arrow'),side==='LEFT'?'double-left':side==='RIGHT'?'double-right':'centre');
  txt('pad-distance',next.distance<0?'NOW':Math.ceil(next.distance)+' M');
 }
 const adviceEl=$('turn-advice'),advice=onRace?turnAdvice(p,getCourse().id):null;
 visible(adviceEl,!!advice);toggleClass(adviceEl,'urgent',advice?.severity==='brake');
 if(advice)txt('turn-advice',adviceText(advice));
 const launchLights=$('start-lights');
 if(mode==='countdown'){
  const n=Math.min(3,Math.max(1,Math.ceil(race.countdown)));setText($('countdown'),n);visible($('countdown'),true);
  setData(launchLights,'count',4-n);visible(launchLights,true);
 }else if(onRace&&goFlash>0){
  setText($('countdown'),'GO');toggleClass($('countdown'),'go',true);visible($('countdown'),true);
  setData(launchLights,'count','go');visible(launchLights,true);
 }else{visible($('countdown'),false);visible(launchLights,false)}
 const cond=p.conditions||conditionsAt(p.pos);visible($('condition'),onRace&&!!cond.label);
 if(cond.label)txt('condition',cond.label+(Math.abs(cond.wind)>.5?(cond.wind>0?'  →':'  ←'):''));
 const ghostTime=ghostReplay&&race.mode==='trial'?ghostTimeAt(ghostReplay,p.pos):null,checkpoint=ghostReference&&onRace?checkpointSplit(race.timing,ghostReference,race.time):null,deltaEl=$('ghost-delta');
 if(checkpoint||ghostTime!==null){
  const delta=checkpoint?checkpoint.cumulative:race.time-ghostTime;
  const label=checkpoint?'L'+checkpoint.lap+' S'+String(checkpoint.sector).padStart(2,'0')+' '+(checkpoint.exact?'':'≈')+splitDelta(delta)+' s '+checkpoint.kind:(ghostReference?.kind==='PB'?'PB GHOST':'BEST GHOST')+'  '+splitDelta(delta)+' s';
  txt('ghost-delta',label);toggleClass(deltaEl,'ahead',delta<-.005);toggleClass(deltaEl,'behind',delta>.005);toggleClass(deltaEl,'checkpoint',!!checkpoint);
 }
 visible(deltaEl,onRace&&(!!checkpoint||ghostTime!==null));
 updateMap();if(practice&&onRace)updateCoach();
 setData(shell,'speed',p.speed.toFixed(2));setData(shell,'rank',race.rank);setData(shell,'lap',race.lap);setData(shell,'energy',p.energy.toFixed(1));setData(shell,'health',p.health.toFixed(1));
 setData(shell,'lane',p.lane.toFixed(2));setData(shell,'gates',race.gates);setData(shell,'time',race.time.toFixed(2));setData(shell,'position',p.pos.toFixed(1));
}
function callout(title,sub,impact=false,duration=1.7,priority=impact?4:1){
 if(!allowCallout(eventTimer,eventPriority,priority))return;eventPriority=priority;
 $('event-title').textContent=title;$('event-sub').textContent=sub;
 $('event-callout').classList.toggle('impact',impact);setInterfaceIcon($('event-callout').querySelector('.event-icon'),impact?'alert':'pad');
 visible($('event-callout'),true);eventTimer=duration;
}
const PARTICLE_MAX=mobile?58:110,particlePos=new Float32Array(PARTICLE_MAX*3),particleColor=new Float32Array(PARTICLE_MAX*3),
 particleVelocity=new Float32Array(PARTICLE_MAX*3),particleLife=new Float32Array(PARTICLE_MAX);
let particleMesh,particleCursor=0,ionTrail;
function setupParticles(){
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(particlePos,3));g.setAttribute('color',new THREE.BufferAttribute(particleColor,3));
 g.getAttribute('position').setUsage(THREE.DynamicDrawUsage);g.getAttribute('color').setUsage(THREE.DynamicDrawUsage);
 const material=new THREE.PointsMaterial({size:mobile ? .22 : .18,color:0xffffff,vertexColors:true,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,sizeAttenuation:true});
 particleMesh=new THREE.Points(g,material);particleMesh.frustumCulled=false;scene.add(particleMesh);clearParticles();
}
function clearParticles(){ionTrail?.reset();particleLife.fill(0);particlePos.fill(-9999);if(particleMesh)particleMesh.geometry.getAttribute('position').needsUpdate=true}
function spark(side=1,pad=false,force=10){
 if(!race)return;const p=race.player,g=sample(p.pos,{});const n=pad?10:Math.min(22,8+Math.floor(force*.5));
 for(let i=0;i<n;i++){
  const k=particleCursor++%PARTICLE_MAX,j=k*3;
  const origin=pos(p.pos,p.lane+side*(pad ? .5 : 1.5),pad ? .22 : .63,Math.random()*3);
  particlePos[j]=origin.x;particlePos[j+1]=origin.y;particlePos[j+2]=origin.z;
  const along=-(2+Math.random()*9),lat=(Math.random()-.5)*11,up=1.2+Math.random()*6;
  particleVelocity[j]=g.tx*along+g.rx*lat+g.ux*up;particleVelocity[j+1]=g.ty*along+g.ry*lat+g.uy*up;particleVelocity[j+2]=g.tz*along+g.rz*lat+g.uz*up;
  particleLife[k]=.17+Math.random()*.32;particleColor[j]=pad ? .35 : 1;particleColor[j+1]=pad ? 1:.53;particleColor[j+2]=pad ? 1:.1;
 }
}
function updateParticles(dt){
 if(!particleMesh)return;let active=false;
 for(let i=0;i<PARTICLE_MAX;i++){
  if(particleLife[i]<=0)continue;active=true;const j=i*3;particleLife[i]-=dt;
  if(particleLife[i]<=0){particlePos[j]=particlePos[j+1]=particlePos[j+2]=-9999;continue}
  particlePos[j]+=particleVelocity[j]*dt;particlePos[j+1]+=particleVelocity[j+1]*dt;particlePos[j+2]+=particleVelocity[j+2]*dt;
  particleVelocity[j+1]-=13*dt;
 }
 if(active){particleMesh.geometry.getAttribute('position').needsUpdate=true;particleMesh.geometry.getAttribute('color').needsUpdate=true}
}
function onRaceEvent(e){
 switch(e.type){
 case 'count3':case 'count2':case 'count1':audio.cue(e.type);break;
 case 'go':audio.cue('go');goFlash=.8;setMode('race');break;
 case 'pad':audio.cue('pad');callout('SURGE STRIP',padFeedback(e),false,1.35,2);boostFlash=Math.max(boostFlash,.45);spark(0,true,12);break;
 case 'scrape':audio.cue('scrape');if(!reducedMotion)impactRecoil(contactRecoil,e.side,e.force);shake=Math.max(shake,.33+e.force*.016);impactFlash=.6;callout('RAIL CONTACT',damageFeedback(e,'CORRECT YOUR LINE'),true,1.1);spark(e.side,false,e.force);break;
 case 'collision':audio.cue('collision');if(!reducedMotion)impactRecoil(contactRecoil,e.side,e.force);pulseHaptic(35);shake=Math.max(shake,.42+(e.force||0)*.007);impactFlash=.7;callout(e.recovered?'HULL RESTORED':'CONTACT',e.recovered?'EMERGENCY HULL 58% / THRUST RESET':damageFeedback(e,'CONTACT DETECTED'),true,1.25);spark(e.side||1,false,e.force||10);break;
 case 'checkpoint':audio.cue('checkpoint');callout(e.name,'SECTOR '+String(e.index+1).padStart(2,'0')+' / '+String(SECTORS.length).padStart(2,'0'),false,1.50);break;
 case 'lap':audio.cue('checkpoint');callout('FINAL LAP',formatTime(e.time)+' / KEEP YOUR LINE',false,1.9,3);break;
 case 'overtake':audio.cue('overtake');callout('OVERTAKE','POSITION '+String(e.rank).padStart(2,'0'),false,1.15,2);break;
 case 'finish':case 'win':if(!practice)audio.cue(e.type);finishRace();break;
 }
}
function applyCamera(p,dt,menu=false,result=false){
 const geo=sample(p.pos,cameraScratch.geo),speed=clamp(p.speed/MAX_SPEED,0,1);
 if(menu||result){
  const age=menu?menuAge:resultAge,phase=reducedMotion?0:age*.31;
  const offset=menu?-6.0+Math.sin(phase)*.75:-6.5+Math.sin(phase*.7)*1.0;
  const cameraPos=pos(p.pos,offset+p.lane,menu?3.5:3.8,menu?8.2:9.3,cameraScratch.position,cameraScratch.offset);
  const target=pos(p.pos,p.lane-2.8,menu?2.10:1.35,-.65,cameraScratch.target,cameraScratch.offset);
  camera.position.copy(cameraPos);camera.up.set(0,1,0);camera.lookAt(target);
  cameraFov=damp(cameraFov,54,5,dt);camera.fov=cameraFov;camera.updateProjectionMatrix();return;
 }
 const intro=mode==='countdown'?clamp((race?.countdown||0)/3,0,1):0;
 const goals=chaseGoals(speed,p.boost,intro,cameraMode,cameraScratch.goals);
 cameraDist=damp(cameraDist,goals.dist,5.6,dt);cameraLane=damp(cameraLane,p.lane*.78,10,dt);
 cameraHeight=damp(cameraHeight,goals.height,6,dt);
 const c=pos(p.pos-cameraDist,cameraLane,cameraHeight,0,cameraScratch.position,cameraScratch.offset);
 let amp=reducedMotion?0:shake;
 c.x+=geo.rx*Math.sin(time*52)*amp*.45;c.y+=Math.cos(time*43)*amp*.25;c.z+=geo.rz*Math.sin(time*52)*amp*.45;
 camera.position.copy(c);
 const look=pos(p.pos+goals.look,p.lane*.35,1.50,0,cameraScratch.target,cameraScratch.offset);
 camera.up.set(geo.ux*.44,geo.uy*.44+.56,geo.uz*.44).normalize();camera.lookAt(look);
 if(!reducedMotion)camera.rotateZ(-p.steer*.016-p.laneV*.0008);
 cameraFov=damp(cameraFov,comfortFov(goals.fov,reducedMotion,cameraMode),3.7,dt);if(Math.abs(camera.fov-cameraFov)>.015){camera.fov=cameraFov;camera.updateProjectionMatrix()}
}
const menuRacer={pos:LENGTH*.55,lane:.7,speed:14,laneV:0,steer:0,yaw:0,boost:false,brake:false,health:100};
const streaks=createStreaks(),streakTexture=createStreakTexture();
function drawScreenFX(dt){
 const w=fxCanvas.width,h=fxCanvas.height;if(screenFxDirty)fxCtx.clearRect(0,0,w,h);screenFxDirty=false;
 if(reducedMotion||!race||mode!=='race')return;
 const p=race.player,speed=clamp(p.speed/MAX_SPEED,0,1),boost=p.boost?1:0;
 if(speed<.65&&!boost)return;screenFxDirty=true;
 const power=boost ? .78 : Math.pow((speed-.64)/.36,2)*.19;
 drawSpeedStreaks(fxCtx,streakTexture,streaks,dt,boost,power,w,h,quality==='SMOOTH'?14:mobile?23:streaks.length,w/logicalW);
}
function scheduleFrame(){if(!failed&&ready&&!frameRequest)frameRequest=requestAnimationFrame(frame)}
function frame(now){
 frameRequest=0;if(failed||!ready)return;
 if(mode==='loading'){lastTime=now;scheduleFrame();return}
 controls?.pollGamepad();
 const awaiting=!!controls?.gamepadAwaitingNeutral();if(awaiting!==padAwaiting){padAwaiting=awaiting;visible($('controller-neutral'),awaiting&&(mode==='race'||mode==='countdown'))}
 const padNow=!!controls?.gamepadActive();if(padNow!==padConnected){padConnected=padNow;shell.dataset.gamepad=String(padConnected);if(!shell.classList.contains('touch-ui'))$('menu-controls').textContent=padConnected?'D-PAD / STICK SELECT  •  A CONFIRM  •  B BACK  •  START PAUSE':'A / D or ← / →  STEER  •  SPACE  SURGE  •  S / ↓  BRAKE';if(mode==='training-guide')refreshSchool()}
 // Opaque menus use static UI artwork. Do not animate or submit the hidden 3D
 // scene while browsing; the audio graph is independent and input remains live.
 if(['circuits','championship','fleet','briefing','difficulty','analysis','training-guide','training-result','pilot-setup'].includes(mode)){
  lastTime=now;scheduleFrame();return;
 }
 // A settled paused/mixer backdrop is a static frame. Render briefly for
 // camera/resize changes, then stop GPU submissions until another change.
 if((mode==='paused'||mode==='mixer')&&now>pausedRenderUntil){
  lastTime=now;scheduleFrame();return;
 }
 if(mode==='replay'&&film&&!film.playing&&!film.dirty){lastTime=now;scheduleFrame();return}
 const idleCap=mode==='paused'||mode==='mixer'?60:(mobile&&(mode==='menu'||mode==='result'||mode==='replay'))?31:0;
 if(idleCap&&lastTime&&now-lastTime<idleCap){scheduleFrame();return}
 try{
  const measuredDt=lastTime?Math.max(0,(now-lastTime)/1000):1/60,dt=clamp(measuredDt,0,.12);lastTime=now;time+=dt;
  if(mode==='replay'&&film){renderFilm(dt);scheduleFrame();return}
  if(mode==='menu'||(mode==='mixer'&&mixFrom==='menu')){
   if(ghostCraft)poseCraft(ghostCraft,menuRacer,time,false);
   menuAge+=dt;poseCraft(crafts[0],menuRacer,time,true);crafts[0].materials.body.emissive.setRGB(0,0,0);
   for(let i=1;i<crafts.length;i++)poseCraft(crafts[i],menuRacer,time,false);
   applyCamera(menuRacer,dt,true,false);
  }else if(race){
   if(mode==='race'||mode==='countdown'){
    accum+=dt;const input=controls.state();let steps=0;
    while(accum>=STEP_DT&&steps<16){
     const inPractice=!!practice&&race.phase==='race';if(grandPrixRecorder)beforeGrandPrixStep(grandPrixRecorder,race,STEP_DT);stepRace(race,input,STEP_DT);accum-=STEP_DT;steps++;
     if(ghostRecorder&&race.phase==='race')recordFrame(ghostRecorder,race.time,race.player);if(grandPrixRecorder)recordGrandPrix(grandPrixRecorder,race);
     if(inPractice&&advanceTraining(practice,race,input,STEP_DT)&&!practice.finished){audio.cue('checkpoint');updateCoach()}
     if(race.events.length)for(const e of drainEvents(race))onRaceEvent(e);
     if(practice?.finished&&mode==='race')finishTraining();
     if(race.finished||mode==='training-result'){accum=0;break;}
    }
    if(mode==='training-result'){scheduleFrame();return}
    const p=race.player;audioAccum+=dt;const audioChanged=p.boost!==lastBoost||p.brake!==lastBrake;
    if(p.brake&&!lastBrake)audio.cue('airbrake');lastBrake=p.brake;
    if(p.boost&&!lastBoost){audio.cue('boost');boostFlash=Math.max(boostFlash,.8);pulseHaptic(24)}
    lastBoost=p.boost;if(audioChanged||audioAccum>=.033){audioAccum=0;audio.update({...p,maxSpeed:MAX_SPEED,finalLap:!practice&&race.lap===MAX_LAPS,rivals:race.rivals.filter(r=>!r.finishTime).map(r=>({id:r.id,gap:((r.pos-p.pos+LENGTH*.5)%LENGTH+LENGTH)%LENGTH-LENGTH*.5,laneDelta:r.lane-p.lane,speed:r.speed}))})}
    goFlash=Math.max(0,goFlash-dt);
   }
   const p=race.player;
   if(ghostCraft){
    const g=mode==='race'&&ghostReplay?ghostAt(ghostReplay,race.time):null,opacity=ghostOpacity(p,g,LENGTH);
    poseCraft(ghostCraft,g||p,time,!!g&&opacity>.008);
    if(Math.abs(opacity-(ghostCraft.lastOpacity??-1))>.004){ghostCraft.lastOpacity=opacity;for(const m of ghostCraft.ghostMaterials)m.opacity=opacity}
    ghostCraft.shadow.visible=false;ghostCraft.under.visible=false;if(ghostCraft.spill)ghostCraft.spill.intensity=0;for(const j of ghostCraft.jets)j.plane.visible=false;for(const h of ghostCraft.halos)h.visible=false;
   }
   if(mode==='result'){
    resultAge+=dt;poseCraft(crafts[0],{...p,boost:false,brake:false,speed:20},time,true);
    for(let i=1;i<crafts.length;i++)poseCraft(crafts[i],p,time,false);
    applyCamera(p,dt,false,true);
   }else{
    poseCraft(crafts[0],p,time,true);
    const hit=reducedMotion?0:impactFlash;if(!reducedMotion&&mode!=='paused'&&!(mode==='mixer'&&mixFrom==='paused'))advanceRecoil(contactRecoil,dt);if(!reducedMotion){crafts[0].root.rotateZ(contactRecoil.roll);crafts[0].root.rotateY(contactRecoil.yaw);}crafts[0].materials.body.emissive.setRGB(hit*.48,hit*.12,hit*.025);crafts[0].materials.body.emissiveIntensity=hit*1.8;
    for(let i=1;i<crafts.length;i++){const rival=race.rivals[i-1];poseCraft(crafts[i],rival||p,time,!!rival)}
    applyCamera(p,dt,false,false);
   }
  }
  if(eventTimer>0){eventTimer-=dt;if(eventTimer<=0)visible($('event-callout'),false)}
  shake*=Math.exp(-dt*6);impactFlash*=Math.exp(-dt*4.4);boostFlash=damp(boostFlash,(mode==='race'&&race?.player.boost) ? .47 : 0,5,dt);if(shake<.0005)shake=0;if(impactFlash<.0005)impactFlash=0;if(boostFlash<.0005)boostFlash=0;
  setCSS($('impact-fx'),'opacity',alphaValue(feedbackOpacity(impactFlash,reducedMotion)));setCSS($('boost-fx'),'opacity',alphaValue(feedbackOpacity(boostFlash,reducedMotion,'boost')));
  if(mode!=='paused'){updateParticles(dt);ionTrail?.update(race?.player,dt,mode==='race'&&!reducedMotion)}
  drawScreenFX(dt);
  world?.update(camera,mode==='paused'||(mode==='mixer'&&mixFrom==='paused')?0:dt,(['race','countdown','paused'].includes(mode)||(mode==='mixer'&&mixFrom==='paused'))?race?.player:null);renderer.render(scene,camera);
  uiAccum+=dt;elapsed+=dt;
  if(uiAccum>.066&&(mode==='race'||mode==='countdown'||mode==='paused')){uiAccum=0;updateHUD()}
  if(elapsed>1){
   elapsed=0;let a=audio.status();shell.dataset.audio=a.running?'running':'locked';shell.dataset.music=a.music||'';shell.dataset.audioDecoded=String(a.decoded);shell.dataset.drawCalls=String(renderer.info.render.calls);shell.dataset.triangles=String(renderer.info.render.triangles);
  }
  adaptiveQuality(measuredDt);scheduleFrame();
 }catch(e){console.error('VANTA runtime',e);errorScreen('A graphics or game-state error interrupted the race. Reload to reconnect.')}
}
async function init(){
 let assets=null;
 resize();$('loading-status').textContent='Calibrating graphics';
 await new Promise(resolve=>requestAnimationFrame(()=>resolve()));
 try{
  renderer=new THREE.WebGLRenderer({canvas,antialias:!mobile,alpha:false,powerPreference:'high-performance',stencil:false,depth:true});
  renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.03;
  renderRatio=ratioMax=qualityMax();
  syncRenderSize();
  scene=new THREE.Scene();scene.updateMatrix();scene.matrixAutoUpdate=false;camera=new THREE.PerspectiveCamera(65,logicalW/logicalH,.13,2450);
  $('loading-status').textContent='Constructing '+getCourse().name+' circuit';$('loading-name').textContent=getCourse().name+' / WORLD TOUR';
  await new Promise(resolve=>requestAnimationFrame(()=>resolve()));
  assets=trackAssetLoad(2200);
  world=buildWorld(scene,{mobile,loadingManager:assets.manager,materialImageCache});
  $('loading-status').textContent='Assembling racecraft';
  for(let i=0;i<6;i++)crafts.push(createCraft(scene,i,{mobile}));
  ghostCraft=createCraft(scene,0,{mobile});
 ghostCraft.ghostMaterials=[];ghostCraft.root.traverse(obj=>{if(!obj.isMesh)return;const mod=m=>{const q=m.clone();q.transparent=true;q.opacity=.28;q.depthWrite=false;if(q.color)q.color.set('#55d8ff');if(q.emissive)q.emissive.set('#1c6178');ghostCraft.ghostMaterials.push(q);return q};obj.material=Array.isArray(obj.material)?obj.material.map(mod):mod(obj.material)});
 poseCraft(ghostCraft,menuRacer,time,false);if(ghostCraft.spill)ghostCraft.root.remove(ghostCraft.spill);ghostCraft.spill=null;
 setupParticles();ionTrail=createIonTrail(scene,{mobile});setupMap();setupControls();setupCircuitCards();setupFleetCards();
  await completeAssetLoad(assets);await warmPreview();if(failed)return;
  ready=true;setMode('menu');audio.setGarageReady?.(true);resize();shell.dataset.ready='true';shell.dataset.graphics='ready';scheduleFrame();
 }catch(e){assets?.cancel();console.error('VANTA initialisation',e);errorScreen('3D graphics could not start. VANTA requires WebGL 2.',true)}
}
void init();

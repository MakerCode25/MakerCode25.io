// VANTA HORIZON: GLASSLINE – original music & sound engine.
const COURSES=['glassline','nocturne','frostline','tideline','caldera','stratos','ironworks','dunefall','abyss','orbital'];
const tracksFor=id=>[id==='glassline'?'race':('race-'+id),id==='glassline'?'drive':('drive-'+id),'ambience-'+id];
const TRACKS=['menu',...COURSES.flatMap(tracksFor)];
const ambienceVolume={glassline:.13,nocturne:.22,frostline:.19,tideline:.29,caldera:.25,stratos:.21,ironworks:.25,dunefall:.24,abyss:.27,orbital:.20};
const EFFECTS=['count3','count2','count1','go','boost','pad','scrape','collision','checkpoint','overtake','airbrake','finish','win','click'];
const names=[...TRACKS,...EFFECTS];
const PERMANENT=new Set(EFFECTS);
const raceAudioMode=m=>m==='race'||m==='countdown'||m==='paused';
const url=name=>new URL('./assets/audio/'+name+'.mp3',import.meta.url);
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
// Fixed blend of sine/triangle/sine/saw/sine voices. No per-craft sample assets or
// oscillator recreation; pitch, mixture and filter targets glide between identities.
const ENGINE_PROFILES=[
  {name:'VANTA',base:38,range:79,ratios:[1,2.015,3.22,.984,5.30],weights:[.48,.28,.085,.065,.045],cut:1.00,surge:22,load:1.00},
  {name:'KAIROS',base:43,range:84,ratios:[1,2.51,4.12,1.012,6.18],weights:[.36,.25,.115,.23,.062],cut:1.12,surge:25,load:1.10},
  {name:'ORBIT',base:46,range:78,ratios:[1,2.01,4.62,1.97,7.20],weights:[.43,.16,.25,.045,.12],cut:1.15,surge:28,load:.92},
  {name:'AURORA',base:35,range:81,ratios:[1,1.50,3.00,.991,4.05],weights:[.49,.30,.13,.035,.085],cut:.88,surge:19,load:.87},
  {name:'ONYX',base:31,range:72,ratios:[1,1.98,3.82,.995,4.90],weights:[.40,.13,.070,.31,.035],cut:.86,surge:21,load:1.15},
  {name:'RIVAL',base:50,range:80,ratios:[1,2.99,5.12,1.013,7.88],weights:[.38,.20,.21,.073,.16],cut:1.20,surge:29,load:1.04}
];
const safeCraft=i=>Number.isInteger(i)&&i>=0&&i<ENGINE_PROFILES.length?i:0;
const ENGINE_WAVE_POWER=[.5,1/3,.5,1/3,.5];
const num=(v,otherwise=0)=>Number.isFinite(v)?v:otherwise;
const flag=v=>typeof v==='boolean'?Number(v):num(v);
// Butterworth-like power attenuation is an analytical calibration, not measured loudness.
// The fixed-RMS oscillator blend keeps craft selection from changing gain by design.
export function engineProfileState(index,p={}){
  const craft=safeCraft(index),pr=ENGINE_PROFILES[craft];
  const n=clamp(num(p.speedNormalized),0,1.35),boost=clamp(flag(p.boost),0,1),brake=clamp(flag(p.brake),0,1);
  const accel=clamp(num(p.longAccel)/100,-1.35,1.2),reserve=clamp(num(p.powerReserve,1),.65,1),drag=clamp(num(p.drag,1),.72,1.30);
  const steer=clamp(num(p.steer),-1,1),wind=clamp(num(p.wind)/6,-1,1),grip=clamp(num(p.grip,1),.65,1.35);
  const throttle=clamp(Number.isFinite(p.throttle)?p.throttle:.66+.28*accel-.35*brake+.22*boost+.16*(1-reserve),.08,1);
  const baseLoad=clamp(.25+.68*throttle+.15*(1-reserve)+.10*(drag-1),.18,1.15),load=clamp(baseLoad*pr.load,.18,1.15);
  const base=Math.max(23,pr.base+n*pr.range+boost*pr.surge+load*8-brake*(8+7*n));
  // Hull damage changes timbre only below 55%; no change at healthy or unknown health.
  // Smooth cubic ramps avoid a state cliff. Critical flutter is slow, bounded and
  // uses the existing audio clock and oscillator targets, not additional LFO nodes.
  const health=clamp(num(p.health,100),0,100),strainRamp=clamp((55-health)/35,0,1),criticalRamp=clamp((30-health)/25,0,1);
  const hullStrain=strainRamp*strainRamp*(3-2*strainRamp),hullCritical=criticalRamp*criticalRamp*(3-2*criticalRamp);
  const phase=num(p.time),flutter=hullCritical*.011*(Math.sin(phase*2*Math.PI*1.45)+.30*Math.sin(phase*2*Math.PI*2.17))/1.30;
  const frequencies=pr.ratios.map((r,i)=>base*r+(i===2?boost*42+load*12:i===4?boost*60:0));
  if(hullStrain>0){
    const detune=[-.012*hullStrain+flutter,-.008*hullStrain-flutter*.30,.015*hullStrain+flutter*.50,-.022*hullStrain+flutter*.60,-.012*hullStrain-flutter*.20];
    for(let i=0;i<frequencies.length;i++)frequencies[i]*=1+detune[i];
  }
  const cutoff=clamp((300+n*n*1170+boost*1050+load*250-brake*130)*pr.cut*(1-.055*hullStrain),220,3300);
  const weights=pr.weights.map((w,i)=>w*[1,.85+.30*load,.66+.47*load+.48*boost,.74+.55*load+.25*brake,.65+.50*load+.60*boost][i]);
  if(hullStrain>0){weights[3]*=1+.24*hullStrain;weights[2]*=1-.08*hullStrain;weights[4]*=1-.12*hullStrain;}
  // Account for the filter passband at the nominal fundamental of each oscillator.
  const norm=Math.sqrt(weights.reduce((sum,w,i)=>sum+w*w*ENGINE_WAVE_POWER[i]/(1+(frequencies[i]/cutoff)**4),0));
  const gains=weights.map(w=>w*.338/Math.max(.10,norm));
  const level=clamp(.046+n*.104+baseLoad*.047+boost*.063-brake*.018,0,.285)*(1-.018*hullStrain);
  const windLevel=clamp(.014+n*n*.076+boost*.047+Math.abs(wind)*.045+brake*.025+Math.abs(steer)*n*.012,0,.215);
  const pressureLevel=clamp(brake*(.025+n*.092)+boost*.008+(1-grip)*n*.018+hullStrain*(.004+.008*Math.min(1,n)),0,.135);
  const windFrequency=clamp(420+n*2020+boost*580+Math.abs(steer)*400+Math.abs(wind)*680+brake*210,260,4400);
  const pressureFrequency=clamp(590+n*1250+brake*350+Math.abs(wind)*180,450,2800);
  const windRate=clamp(.80+n*.79+boost*.34+Math.abs(wind)*.12-brake*.09,.65,2.3);
  const pan=clamp(wind*.36+steer*.16,-.45,.45);
  return {craft,name:pr.name,frequencies,gains,cutoff,load,throttle,level,windLevel,pressureLevel,windFrequency,pressureFrequency,windRate,pan,hullStrain,hullCritical,normalizedRMS:.338};
}
export function createAudio(){
  let ac=null,master=null,compressor=null,musicBus=null,fxBus=null,motorBus=null,windBus=null,driveGain=null;
  let driveTarget=0,finalLapActive=false;
  let pressureBus=null, craft=0, lastEngineInput={}, vehicleVoice=engineProfileState(0), windLevel=0, pressureLevel=0;
  let duckBus=null, rivalVoices=[], duckLevel=1, duckUntil=0;
  let muted=false, mode='menu', course='glassline', music=null, engine=null, wind=null, disposed=false, initializing=false;
  let musicKey='', requestedKey='', ambientGain=null, cached=new Map(), pending=new Map(), raw=new Map(), activeFX=new Set(), lastCue=new Map(), motorLevel=0, maxVelocity=202;
  let previousBoost=false, speedNorm=0, boostNorm=0, brakeNorm=0, steerNorm=0,prefetchTimer=null,garageReady=false;
  const errors=[];
  function noteError(message){errors.push(message);if(errors.length>20)errors.splice(0,errors.length-20)}
  let baseMix=.74, engineMix=.74, masterMix=.93, fxMix=.86;
  // Compressed byte cache is independent of the AudioContext. A failed or aborted
  // transfer is never retained as a successful null entry.
  function getRaw(name){
    if(raw.has(name))return raw.get(name);
    const controller=typeof AbortController==='function'?new AbortController():null;
    const entry={controller,promise:null,ready:false,cancelled:false,retryable:false,bytes:0};
    raw.set(name,entry);
    entry.promise=(async()=>{try{
      const response=await fetch(url(name),controller?{signal:controller.signal}:undefined);
      if(!response.ok){const e=Error(name+' '+response.status);e.httpStatus=response.status;throw e}
      const bytes=await response.arrayBuffer();
      if(entry.cancelled||disposed||raw.get(name)!==entry)return null;
      entry.ready=true;entry.bytes=bytes.byteLength;return bytes;
    }catch(e){
      if(raw.get(name)===entry)raw.delete(name);
      if(!entry.cancelled&&!disposed&&e?.name!=='AbortError'){
        entry.retryable=e.httpStatus===undefined||e.httpStatus===408||e.httpStatus===429||e.httpStatus>=500;
        noteError(String(e));
      }
      return null;
    }})();
    return entry;
  }
  const loadRaw=name=>getRaw(name).promise;
  // Existing menu/cue warm-up remains independent of gesture; the selected race
  // score is warmed only after explicit garage readiness or the normal unlock.
  for(const n of ['menu',...EFFECTS])void loadRaw(n);
  const gain=(v,output)=>{const g=ac.createGain();g.gain.value=v;g.connect(output);return g};
  const target=(param,v,s=.08)=>{if(ac&&param)param.setTargetAtTime(v,ac.currentTime,s)};
  const keepBuffer=name=>PERMANENT.has(name)||(name==='menu'&&!raceAudioMode(mode))||tracksFor(course).includes(name);
  function discardRaw(name,entry,abort=false){
    if(name==='menu'&&!abort)return;
    if(!entry||raw.get(name)!==entry)return;
    raw.delete(name);
    if(abort&&!entry.ready){
      entry.cancelled=true;
      try{entry.controller?.abort()}catch{}
      // A decode cannot be interrupted; a stale *fetch* can. Remove only this
      // fetch's pending record so a rapid reselect can immediately start afresh.
      if(pending.get(name)?.entry===entry)pending.delete(name);
    }
  }
  async function getBuffer(name){
    if(cached.has(name))return cached.get(name);
    if(pending.has(name))return pending.get(name).job;
    if(!ac||disposed)return null;
    const record={entry:null,job:null};
    record.job=(async()=>{try{
      let entry=getRaw(name);record.entry=entry;
      let bytes=await entry.promise;
      // At most one delayed retry on actual playback demand. Optional prefetch
      // failures do not auto-retry or compete with gameplay downloads.
      if(!bytes&&entry.retryable&&!disposed&&keepBuffer(name)&&pending.get(name)===record){
        await new Promise(resolve=>setTimeout(resolve,150));
        if(disposed||!keepBuffer(name)||pending.get(name)!==record)return null;
        entry=getRaw(name);record.entry=entry;bytes=await entry.promise;
      }
      if(!bytes||disposed||!keepBuffer(name)||pending.get(name)!==record){discardRaw(name,entry);return null}
      record.entry=null; // now decoding; stale completion is rejected below
      let b;try{b=await ac.decodeAudioData(bytes.slice(0))}finally{discardRaw(name,entry)}
      if(disposed||!keepBuffer(name)||pending.get(name)!==record)return null;
      cached.set(name,b);return b;
    }catch(e){if(!disposed&&keepBuffer(name)&&pending.get(name)===record)noteError(name+': '+String(e));return null}
    finally{if(pending.get(name)===record)pending.delete(name)}})();
    pending.set(name,record);return record.job;
  }
  function createEngine(){
    motorBus=gain(0,duckBus);
    const lp=ac.createBiquadFilter();lp.type='lowpass';lp.frequency.value=430;lp.Q.value=.65;lp.connect(motorBus);
    const voiceTypes=['sine','triangle','sine','sawtooth','sine'];
    const oscillators=voiceTypes.map((type,i)=>{const o=ac.createOscillator();o.type=type;o.frequency.value=vehicleVoice.frequencies[i];return o});
    const mixGains=oscillators.map((o,i)=>{const g=gain(vehicleVoice.gains[i],lp);o.connect(g);o.start();return g});
    const noiseBuffer=ac.createBuffer(1,Math.floor(ac.sampleRate*2.4),ac.sampleRate),arr=noiseBuffer.getChannelData(0);
    let noise=0;for(let i=0;i<arr.length;i++){noise=noise*.91+(Math.random()*2-1)*.09;arr[i]=Math.max(-.7,Math.min(.7,noise*2.3))}
    const cross=Math.floor(ac.sampleRate*.03);for(let i=0;i<cross;i++){const w=i/cross;arr[i]*=w;arr[arr.length-1-i]*=w}
    const src=ac.createBufferSource();src.buffer=noiseBuffer;src.loop=true;
    const ff=ac.createBiquadFilter();ff.type='bandpass';ff.frequency.value=720;ff.Q.value=.5;
    windBus=gain(0,duckBus);src.connect(ff);
    const pressure=ac.createBiquadFilter();pressure.type='bandpass';pressure.frequency.value=1030;pressure.Q.value=.85;
    pressureBus=gain(0,duckBus);src.connect(pressure);pressure.connect(pressureBus);
    const pan=typeof ac.createStereoPanner==='function'?ac.createStereoPanner():null;
    if(pan){ff.connect(pan);pan.connect(windBus)}else ff.connect(windBus);
    src.start();
    engine={oscillators,mixGains,lp};wind={src,ff,pressure,pan};
    
  }
  function createRivalVoices(){
    // Fixed two-voice bank: no oscillators allocated per opponent or frame.
    for(let i=0;i<2;i++){
      const output=gain(0,duckBus), filter=ac.createBiquadFilter();
      filter.type='lowpass';filter.frequency.value=550;filter.Q.value=.42;
      const pan=typeof ac.createStereoPanner==='function'?ac.createStereoPanner():null;
      if(pan){filter.connect(pan);pan.connect(output)}else filter.connect(output);
      const rotor=ac.createOscillator(),harmonic=ac.createOscillator(),whine=ac.createOscillator();
      rotor.type='triangle';harmonic.type='sawtooth';whine.type='sine';
      rotor.connect(gain(.49,filter));harmonic.connect(gain(.10,filter));whine.connect(gain(.075,filter));
      for(const osc of [rotor,harmonic,whine]){osc.frequency.value=80;osc.start()}
      rivalVoices.push({rotor,harmonic,whine,filter,pan,output,id:null,level:0,doppler:1,stereo:0,gap:0});
    }
  }
  function silenceRivals(){
    for(const v of rivalVoices){v.id=null;v.level=0;target(v.output.gain,0,.065)}
  }
  function updateRivals(items,playerSpeed){
    if(mode!=='race'||!Array.isArray(items)){silenceRivals();return}
    const nearest=items.filter(r=>Number.isFinite(r?.gap)&&Number.isFinite(r?.laneDelta)&&Number.isFinite(r?.speed)&&Math.abs(r.gap)<150)
      .map((r,i)=>({...r,id:r.id??'rival-'+i,distance:Math.hypot(r.gap,r.laneDelta*1.7)}))
      .sort((a,b)=>a.distance-b.distance).slice(0,2);
    // Preserve an existing voice assignment when positions cross; assign spare voices only after matches.
    const assigned=rivalVoices.map(v=>nearest.find(r=>r.id===v.id)||null);
    for(const r of nearest){if(assigned.includes(r))continue;const slot=assigned.indexOf(null);if(slot!==-1)assigned[slot]=r;}
    for(let i=0;i<rivalVoices.length;i++){
      const v=rivalVoices[i],r=assigned[i];
      if(!r){v.id=null;v.level=0;target(v.output.gain,0,.09);continue}
      const dist=r.distance,ratio=clamp(r.speed/Math.max(1,maxVelocity),0,1.35);
      const closing=(playerSpeed-r.speed)*r.gap/Math.max(4,Math.hypot(r.gap,r.laneDelta));
      // A soft, cinematic Doppler approximation avoids huge pitch swings at racing speeds.
      const doppler=clamp(1+closing/340,.80,1.22),base=(47+ratio*77)*doppler*(1+i*.017);
      const edge=clamp((150-dist)/35,0,1),falloff=1/(1+(dist/23)**2);
      const level=(.049+ratio*.047)*falloff*edge*engineMix,stereo=clamp(r.laneDelta/8,-1,1)*(.95-dist/250);
      v.id=r.id;v.level=level;v.doppler=doppler;v.stereo=stereo;v.gap=r.gap;
      target(v.rotor.frequency,base,.075);target(v.harmonic.frequency,base*1.98,.095);target(v.whine.frequency,base*4.37,.11);
      target(v.filter.frequency,290+ratio*480+falloff*930,.13);
      if(v.pan)target(v.pan.pan,stereo,.085);
      target(v.output.gain,level,.085);
    }
  }
  function duckFor(name){
    const spec={collision:[.69,.16,.27],boost:[.80,.12,.23],go:[.79,.18,.25],pad:[.88,.08,.17]}[name];
    if(!spec||mode!=='race'&&mode!=='countdown'||!duckBus)return;
    const now=ac.currentTime,p=duckBus.gain,level=now<duckUntil?Math.min(duckLevel,spec[0]):spec[0];
    duckLevel=level;duckUntil=Math.max(duckUntil,now+spec[1]);
    if(typeof p.cancelAndHoldAtTime==='function')p.cancelAndHoldAtTime(now);else if(typeof p.cancelScheduledValues==='function')p.cancelScheduledValues(now);
    p.setTargetAtTime(level,now,.018);p.setTargetAtTime(1,duckUntil,spec[2]);
  }
  function init(){
    if(ac||disposed||initializing)return !!ac;initializing=true;
    try{
      const C=globalThis.AudioContext||globalThis.webkitAudioContext;
      if(!C)return false;
      ac=new C();compressor=ac.createDynamicsCompressor();compressor.threshold.value=-12;compressor.knee.value=17;compressor.ratio.value=2.7;compressor.attack.value=.009;compressor.release.value=.19;compressor.connect(ac.destination);
      master=gain(muted?0:masterMix,compressor);duckBus=gain(1,master);musicBus=gain(baseMix,duckBus);fxBus=gain(fxMix,master);
      createEngine();createRivalVoices();
      return true;
    }catch(e){noteError('init: '+String(e));return false}finally{initializing=false}
  }
  let switching=0;
  function stopMusic(duration=.36){
    if(!music)return;
    const old=music;music=null;musicKey='';driveGain=null;driveTarget=0;ambientGain=null;target(old.group.gain,0,duration/4);
    for(const n of old.nodes){try{n.stop(ac.currentTime+duration+.1)}catch{}}
    setTimeout(()=>{try{old.group.disconnect()}catch{}},(duration+.3)*1000);
  }
  function desired(){return mode==='menu'?'menu':(['race','countdown','paused'].includes(mode)?tracksFor(course)[0]:'')}
  // Keep menu and cues decoded; evict other course tracks, limiting the PCM footprint on phones.
  function trimCache(){
    for(const k of cached.keys())if(!keepBuffer(k))cached.delete(k);
    for(const [k,entry] of raw)if(k!=='menu'&&!keepBuffer(k))discardRaw(k,entry,true);
  }
  async function ensureMusic(key){
    if(!ac||disposed||!key||musicKey===key||requestedKey===key)return;
    const ticket=++switching;requestedKey=key;
    const selected=course, [raceKey,driveKey,ambientKey]=tracksFor(selected);
    const [main,drive,ambient]=await Promise.all([getBuffer(key),key==='menu'?null:getBuffer(driveKey),key==='menu'?null:getBuffer(ambientKey)]);
    if(ticket!==switching||disposed||!ac)return;
    requestedKey='';
    if(key!==desired())return;
    if(!main){trimCache();return;}
    stopMusic(.38);
    const group=gain(0,musicBus),mainGain=gain(1,group),nodes=[];
    const startAt=ac.currentTime+.045;
    function loop(buffer,dst,duration=buffer.duration){
      const source=ac.createBufferSource();source.buffer=buffer;source.loop=true;source.loopStart=0;source.loopEnd=Math.min(duration,buffer.duration);source.connect(dst);source.start(startAt);nodes.push(source);return source;
    }
    loop(main,mainGain);
    if(drive){driveGain=gain(.13,group);driveTarget=.13;loop(drive,driveGain,main.duration);}
    if(ambient){ambientGain=gain((ambienceVolume[selected]||.2)*.6,group);loop(ambient,ambientGain);}
    music={group,nodes,key};musicKey=key;if(finalLapActive&&mode==='race')applyDriveIntensity(speedNorm,boostNorm,true);target(group.gain,mode==='paused'?0:mode==='countdown'?.74:1,.19);
    trimCache();
  }
  // Only the selected circuit's compressed bytes, after the garage appears or
  // the old post-gesture menu dwell. No AudioContext creation or decoding here.
  function cancelPrefetch(){if(prefetchTimer!==null){clearTimeout(prefetchTimer);prefetchTimer=null}}
  const saveData=()=>!!globalThis.navigator?.connection?.saveData;
  function schedulePrefetch(delay=350){
    cancelPrefetch();if(disposed||(!garageReady&&!ac)||mode!=='menu'||saveData())return;
    const selected=course;prefetchTimer=setTimeout(()=>{
      prefetchTimer=null;if(disposed||mode!=='menu'||course!==selected||(!garageReady&&!ac)||saveData())return;
      for(const name of tracksFor(selected))if(!cached.has(name))void loadRaw(name);
    },delay);
  }
  function setGarageReady(ready=true){
    garageReady=!!ready;
    if(!garageReady){
      cancelPrefetch();
      if(!ac)for(const name of tracksFor(course))discardRaw(name,raw.get(name),true);
    }else if(mode==='menu')schedulePrefetch(0);
  }
  function setCraft(index){
    craft=safeCraft(index);vehicleVoice=engineProfileState(craft,lastEngineInput);
    if(ac&&engine&&!disposed)applyEngineVoice(vehicleVoice,.17);
    return craft;
  }
  function applyEngineVoice(v,time=.085){
    for(let i=0;i<engine.oscillators.length;i++){
      target(engine.oscillators[i].frequency,v.frequencies[i],time);
      target(engine.mixGains[i].gain,v.gains[i],Math.max(time,.11));
    }
    target(engine.lp.frequency,v.cutoff,Math.max(time,.13));
    target(wind.ff.frequency,v.windFrequency,.12);
    target(wind.pressure.frequency,v.pressureFrequency,.11);
    target(wind.src.playbackRate,v.windRate,.15);
    if(wind.pan)target(wind.pan.pan,v.pan,.15);
  }
  function setCourse(id){
    if(!COURSES.includes(id)||id===course)return;
    clearFinalLap();course=id;++switching;requestedKey='';
    trimCache();
    if(ac&&['race','countdown','paused'].includes(mode))void ensureMusic(desired());else schedulePrefetch();
  }
  function setMode(m){mode=m;cancelPrefetch();if(mode!=='race')clearFinalLap();
    if(disposed)return;
    if(mode==='menu')schedulePrefetch();
    if(!ac)return;
    if(raceAudioMode(mode))trimCache();
    const key=desired();
    if(key){
      if(musicKey!==key)void ensureMusic(key);
      else {if(requestedKey&&requestedKey!==key){++switching;requestedKey='';}target(music.group.gain,mode==='paused'?0:mode==='countdown'?.74:1,.14);}
      if(mode==='paused'&&music)target(music.group.gain,0,.09);
    }else{++switching;requestedKey='';stopMusic(.45);}
    if(mode!=='race')silenceRivals();
    if(mode!=='race'&&mode!=='countdown'){motorLevel=0;windLevel=0;pressureLevel=0;target(motorBus.gain,0,.08);target(windBus.gain,0,.08);target(pressureBus.gain,0,.06)}
  }
  async function unlock(){
    if(disposed||!init())return false;
    try{if(ac.state!=='running')await ac.resume()}catch(e){noteError('resume: '+String(e))}
    for(const n of EFFECTS)void getBuffer(n);
    if(mode==='menu')void getBuffer('menu');
    setMode(mode);
    return ac.state==='running';
  }
  function setMuted(v){muted=!!v;if(ac){target(master.gain,muted?0:masterMix,.055);if(!muted&&ac.state!=='running')void ac.resume().catch(()=>{});}}
  function setVolumes(v={}){if('master'in v)masterMix=clamp(Number(v.master)||0,0,1);if('music'in v)baseMix=clamp(Number(v.music)||0,0,1);if('engine'in v)engineMix=clamp(Number(v.engine)||0,0,1);if('effects'in v)fxMix=clamp(Number(v.effects)||0,0,1);if(master)target(master.gain,muted?0:masterMix);if(musicBus)target(musicBus.gain,baseMix);if(fxBus)target(fxBus.gain,fxMix);}
  const rateLimit={scrape:.23,collision:.17,pad:.12,overtake:.55,click:.085,boost:.4,checkpoint:.5,airbrake:.30};
  const cueLevel={count3:.49,count2:.51,count1:.55,go:.79,boost:.68,pad:.62,scrape:.37,collision:.76,checkpoint:.58,overtake:.57,finish:.76,win:.84,click:.30,airbrake:.49};
  function fallback(name){
    if(!ac)return;const o=ac.createOscillator(),g=gain(.001,fxBus);let t=ac.currentTime;
    o.type=name==='collision'||name==='scrape'?'triangle':'sine';o.frequency.value=({count3:145,count2:196,count1:250,go:430,boost:100,pad:635,collision:105,checkpoint:512,overtake:480,finish:410,win:530,click:220})[name]||250;
    o.connect(g);g.gain.linearRampToValueAtTime(.04,t+.012);g.gain.exponentialRampToValueAtTime(.001,t+.22);o.start(t);o.stop(t+.24);
  }
  function cue(name){
    if(disposed||muted||!ac||!EFFECTS.includes(name))return;
    let now=ac.currentTime;if(now-(lastCue.get(name)??-100)<(rateLimit[name]||.03))return;lastCue.set(name,now);
    const b=cached.get(name);
    if(!b){void getBuffer(name);duckFor(name);fallback(name);return}
    const priority=['collision','go','win','finish','count1','count2','count3'].includes(name);
    if(activeFX.size>=7&&!priority)return;
    if(activeFX.size>=9){const first=activeFX.values().next().value;try{first.stop()}catch{}}
    const s=ac.createBufferSource(),g=gain(cueLevel[name]||.5,fxBus);s.buffer=b;s.connect(g);s.onended=()=>{activeFX.delete(s);try{s.disconnect();g.disconnect()}catch{}};activeFX.add(s);duckFor(name);s.start();
  }
  // The existing aligned drive stem carries the last-lap lift. No additional
  // source, cache or musical material. Preserve the exact normal target formula.
  function applyDriveIntensity(n,boost,isFinal){
    if(!driveGain||musicKey!==tracksFor(course)[0])return;
    const base=.09+n*.28+boost*.38;
    const lift=isFinal?(.10+.02*Math.min(1,n))*(1-.35*boost):0;
    driveTarget=isFinal?Math.min(.95,base+lift):base;
    target(driveGain.gain,driveTarget,isFinal?.32:.19);
  }
  function clearFinalLap(){
    if(!finalLapActive)return;
    finalLapActive=false;
    applyDriveIntensity(speedNorm,boostNorm,false);
  }
  function update(p={}){
    if(!ac||!engine||disposed)return;
    if(Number.isFinite(p.maxSpeed)&&p.maxSpeed>0)maxVelocity=p.maxSpeed;
    let speed=Number(p.speed)||0;
    // sim supplies m/s, with backward support for normalized values via speedNormalized.
    speedNorm=clamp(Number.isFinite(p.speedNormalized)?p.speedNormalized:(speed/Math.max(1,maxVelocity)),0,1.35);
    boostNorm=clamp(Number(p.boost)||0,0,1);brakeNorm=clamp(Number(p.brake)||0,0,1);steerNorm=clamp(Number(p.steer)||0,-1,1);
    const running=mode==='race'||mode==='countdown',n=speedNorm,localWind=clamp(Math.abs(Number(p.conditions?.wind)||0)/6,0,1),localDrag=clamp(Number(p.conditions?.drag)||1,.75,1.25);
    lastEngineInput={speedNormalized:n,boost:boostNorm,brake:brakeNorm,steer:steerNorm,
      longAccel:p.longAccel,powerReserve:p.powerReserve,throttle:p.throttle,health:p.health,time:ac.currentTime,wind:p.conditions?.wind,drag:p.conditions?.drag,grip:p.conditions?.grip};
    vehicleVoice=engineProfileState(craft,lastEngineInput);
    applyEngineVoice(vehicleVoice);
    motorLevel=running?(mode==='countdown'?.055:vehicleVoice.level)*engineMix:0;
    windLevel=running?vehicleVoice.windLevel*engineMix:0;
    pressureLevel=mode==='race'?vehicleVoice.pressureLevel*engineMix:0;
    target(motorBus.gain,motorLevel,.075);
    target(windBus.gain,windLevel,.10);
    target(pressureBus.gain,pressureLevel,.065);
    finalLapActive=mode==='race'&&p.finalLap===true;
    applyDriveIntensity(n,boostNorm,finalLapActive);
    if(ambientGain&&musicKey===tracksFor(course)[0])target(ambientGain.gain,(ambienceVolume[course]||.2)*clamp(.48+n*.48+boostNorm*.13+localWind*.31+(localDrag-1)*.28+(1-clamp(num(p.conditions?.grip,1),.65,1.35))*.19,.37,1.5),.26);
    updateRivals(p.rivals,Number.isFinite(p.speedNormalized)?speedNorm*maxVelocity:speed);
    previousBoost=boostNorm>.5;
  }
  function dispose(){if(disposed)return;disposed=true;finalLapActive=false;cancelPrefetch();++switching;stopMusic(.04);if(engine)for(const e of engine.oscillators)try{e.stop()}catch{};if(wind)try{wind.src.stop()}catch{};for(const v of rivalVoices)for(const o of [v.rotor,v.harmonic,v.whine])try{o.stop()}catch{};rivalVoices=[];for(const e of activeFX)try{e.stop()}catch{};activeFX.clear();try{if(ac&&ac.state!=='closed'){const closing=ac.close();closing?.catch?.(()=>{})}}catch{};cached.clear();for(const [name,entry] of raw)discardRaw(name,entry,true);raw.clear();pending.clear();}
  function status(){return {running:ac?.state==='running',mode,course,muted,music:musicKey,decoded:cached.size,garageReady,prefetchedTracks:TRACKS.filter(x=>x!=='menu'&&raw.get(x)?.ready&&!pending.has(x)),prefetchInFlight:TRACKS.filter(x=>x!=='menu'&&raw.has(x)&&!raw.get(x).ready&&!pending.has(x)),rawCourseBytes:TRACKS.filter(x=>x!=='menu').reduce((sum,x)=>sum+(raw.get(x)?.bytes||0),0),cachedPCMBytes:[...cached.values()].reduce((sum,b)=>sum+(b.length||Math.round((b.duration||0)*(b.sampleRate||ac?.sampleRate||0)))*(b.numberOfChannels||2)*4,0),decodedTracks:TRACKS.filter(x=>cached.has(x)),craft,engineProfile:vehicleVoice.name,engineVoice:{...vehicleVoice,frequencies:[...vehicleVoice.frequencies],gains:[...vehicleVoice.gains]},engineOscillators:engine?.oscillators.length||0,engineLevel:motorLevel,finalLapActive,driveTarget,windLevel,pressureLevel,speedNormalized:speedNorm,activeFX:activeFX.size,rivalVoices:rivalVoices.map(v=>({id:v.id,level:v.level,pan:v.stereo,doppler:v.doppler,gap:v.gap,stereoSupported:!!v.pan})),duckLevel:ac&&ac.currentTime<duckUntil?duckLevel:1,errors:errors.slice(-5)}}
  return {unlock,setMuted,setMode,setCourse,setGarageReady,setCraft,update,cue,dispose,setVolumes,status};
}

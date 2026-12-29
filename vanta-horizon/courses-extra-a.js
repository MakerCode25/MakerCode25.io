// Two independently laid-out circuits for VANTA HORIZON.
// [east, elevation, south] metres, Catmull-Rom interpolation.
export const EXTRA_COURSES=[
 {
  id:'tideline',name:'TIDELINE',theme:'tideline',location:'TROPICAL ARCHIPELAGO / GOLDEN LIGHT',difficulty:'SPEED CIRCUIT',
  description:'Race the open-water expressway through turquoise reefs, cross the suspension span and climb the lighthouse headland.',
  sky:'tideline.webp',color:'#ffd779',accent:'#4df3e5',halfWidth:9.25,laps:2,bankScale:31,bankLimit:.32,
  physics:{grip:1.04,brake:.98,boost:1.035,centrifugal:.97},
  roadColor:0xb5bec0,roadMetal:.12,roadRoughness:.71,roadMaterial:'sandstone-road',
  fogColor:0x94cedd,fogDensity:.00072,lightColor:0xffedca,ambientColor:0xc3eaff,
  previewFraction:.191,
  points:[[-602,24,180],[-590,24,-90],[-525,31,-340],[-330,24,-500],[-50,16,-545],[260,15,-540],[550,18,-505],[730,39,-390],[815,54,-205],[790,61,30],[650,56,175],[425,43,205],[300,27,340],[360,20,490],[505,23,570],[575,30,735],[430,42,890],[180,52,960],[-100,45,910],[-335,38,780],[-520,28,565],[-600,24,355]],
  pads:[[.042,-1,28],[.113,0,30],[.183,1,34],[.258,0,31],[.337,-1,28],[.42,1,27],[.491,0,25],[.577,-1,29],[.664,1,28],[.733,0,31],[.825,-1,32],[.911,1,29],[.967,0,26]],
  sectors:[[0,'MARINA DEPARTURE','MARINA'],[.153,'CORAL SPAN','SPAN'],[.329,'LIGHTHOUSE POINT','POINT'],[.477,'COVE SWITCHBACK','COVE'],[.657,'OCEAN VIADUCT','VIADUCT'],[.823,'PALM COAST','COAST']]
 },
 {
  id:'caldera',name:'CALDERA',theme:'caldera',location:'VOLCANIC BASIN / CRIMSON DUSK',difficulty:'VERTICAL TECHNICAL',
  description:'Climb the fractured rim, descend through a volcanic basin, then thread glowing lava channels beneath the thermal station.',
  sky:'caldera.webp',color:'#ffb077',accent:'#ffc952',halfWidth:8.25,laps:2,bankScale:24,bankLimit:.28,
  physics:{grip:.94,brake:.93,boost:1.01,centrifugal:1.11},
  roadColor:0x929aa4,roadMetal:.35,roadRoughness:.76,roadMaterial:'thermal-road',
  fogColor:0x76534d,fogDensity:.00115,lightColor:0xffc39b,ambientColor:0xa6a3bb,
  previewFraction:.483,
  points:[[-620,65,320],[-640,62,20],[-560,72,-280],[-365,90,-500],[-90,120,-640],[180,142,-600],[380,165,-420],[540,132,-180],[590,100,40],[470,74,160],[260,55,150],[155,44,315],[260,40,440],[465,35,460],[625,48,605],[480,70,820],[200,90,900],[-80,75,850],[-330,58,670],[-525,52,500]],
  pads:[[.052,0,27],[.131,1,29],[.209,-1,29],[.289,0,25],[.369,1,25],[.442,-1,26],[.531,0,24],[.605,1,23],[.681,-1,26],[.759,0,27],[.836,1,27],[.924,-1,28]],
  sectors:[[0,'ASHEN GATE','GATE'],[.155,'BASALT ASCENT','ASCENT'],[.311,'CRATER RIM','RIM'],[.465,'MOLTEN DESCENT','DESCENT'],[.607,'THERMAL STATION','THERMAL'],[.792,'OBSIDIAN BEND','BEND']]
 }
];

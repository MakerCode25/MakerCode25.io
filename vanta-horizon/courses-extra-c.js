// Hand-authored 3D routes; pads and sector positions are fractional lap.
export const EXTRA_COURSES = [
 {
  id:'dunefall',name:'DUNEFALL',theme:'dunefall',
  location:'SOLAR EXPANSE / HIGH SUN',difficulty:'HIGH SPEED',
  description:'Skim wind-carved sandstone arches and vast solar sails. Broad desert sweepers reward full-throttle lines.',
  sky:'dunefall.webp',color:'#ffd17b',accent:'#57eff2',
  roadMaterial:'sandstone-road',roadColor:0xb6a38c,roadMetal:.37,roadRoughness:.62,
  bodyColor:0x887254,darkColor:0x51473e,metalColor:0xcab392,supportColor:0x8a785d,
  fogColor:0xe7ad68,fogDensity:.00083,lightColor:0xffdfad,ambientColor:0xc9dff2,
  lightIntensity:3.2,ambientIntensity:2.15,groundLight:0x8c5d32,fillColor:0xb8d9f6,fillIntensity:1.02,
  menuFraction:.285,previewFraction:.285,halfWidth:9.6,laps:2,bankScale:31,bankLimit:.31,
  physics:{grip:.98,brake:1.02,boost:1.06,centrifugal:.98},
  points:[
   [-520,54,280],[-568,58,80],[-560,72,-160],[-500,76,-360],
   [-354,65,-520],[-100,53,-560],[135,38,-525],[380,39,-560],
   [620,53,-468],[745,72,-290],[720,90,-62],[565,106,80],
   [350,102,126],[210,82,245],[285,72,410],[545,68,490],
   [610,59,665],[492,52,833],[270,39,858],[70,34,746],
   [-120,39,610],[-350,52,580],[-468,58,450]
  ],
  pads:[
   [.033,0,31],[.114,-1,33],[.205,1,35],[.280,0,31],
   [.365,-1,28],[.441,1,32],[.529,0,35],[.623,-1,29],
   [.718,1,32],[.809,0,35],[.891,-1,31],[.961,1,32]
  ],
  sectors:[
   [0,'SOLAR LAUNCH','LAUNCH'],[.154,'HELIOSTAT FIELDS','SOLAR'],
   [.329,'DUNE CREST','CREST'],[.495,'MIRAGE BEND','MIRAGE'],
   [.668,'SUN GATE','GATE'],[.832,'SAND SEA STRAIGHT','STRAIGHT']
  ]
 },
 {
  id:'abyss',name:'ABYSS',theme:'abyss',
  location:'CRYSTAL GROTTO / SUBTERRANEAN',difficulty:'TIGHT & TECHNICAL',
  description:'Dive through a crystalline underworld, skim an underground mirror lake and brake for the narrow cavern turns.',
  sky:'abyss.webp',color:'#a9a5ff',accent:'#4dffcc',
  roadMaterial:'basalt',roadColor:0x61769a,roadMetal:.46,roadRoughness:.52,
  bodyColor:0x465470,darkColor:0x273348,metalColor:0x7da4b8,supportColor:0x3f4f67,
  fogColor:0x202840,fogDensity:.00135,lightColor:0x9eafff,ambientColor:0x647aab,
  lightIntensity:1.68,ambientIntensity:1.35,groundLight:0x25415a,fillColor:0x54cfcc,fillIntensity:.92,rimIntensity:1.35,
  menuFraction:.37,previewFraction:.37,halfWidth:8.1,laps:2,bankScale:28,bankLimit:.30,
  physics:{grip:.94,brake:1.11,boost:.96,centrifugal:1.03},
  points:[
   [-310,37,150],[-325,41,-30],[-260,48,-155],[-160,42,-205],
   [-50,34,-315],[110,26,-340],[250,22,-290],[264,23,-139],
   [172,28,-62],[104,42,23],[130,51,137],[245,62,152],
   [385,54,90],[480,47,160],[465,38,300],[340,24,410],
   [205,18,430],[96,20,488],[-28,29,535],[-170,38,476],
   [-280,45,340]
  ],
  pads:[
   [.052,-1,24],[.131,0,22],[.221,1,24],[.315,-1,24],
   [.413,0,27],[.511,1,22],[.612,0,25],[.709,-1,24],
   [.801,1,23],[.902,-1,24],[.970,0,25]
  ],
  sectors:[
   [0,'GROTTO ENTRY','ENTRY'],[.172,'OBSIDIAN ARCH','ARCH'],
   [.339,'LUMEN LAKE','LAKE'],[.510,'CRYSTAL CHICANE','CHICANE'],
   [.685,'STALACTITE PASS','PASS'],[.841,'MIRROR ASCENT','ASCENT']
  ]
 },
 {
  id:'orbital',name:'ORBITAL',theme:'orbital',
  location:'RING STATION / LOW ORBIT',difficulty:'HIGH BANK',
  description:'Race a suspended figure-eight ring above an alien world. Dive beneath the high crossing, then climb through magnetic transit arches.',
  sky:'orbital.webp',color:'#a7eaff',accent:'#ff7948',
  roadMaterial:'ceramic',roadColor:0xa4b5c8,roadMetal:.64,roadRoughness:.39,
  bodyColor:0x677d98,darkColor:0x233043,metalColor:0xb6c8d8,supportColor:0x4a627d,
  fogColor:0x101a31,fogDensity:.00040,lightColor:0xcadfff,ambientColor:0x5b82a8,
  lightIntensity:3.1,ambientIntensity:1.75,groundLight:0x263854,fillColor:0x91bfdb,fillIntensity:.85,rimIntensity:.95,
  menuFraction:.63,previewFraction:.63,allowGroundSupports:false,halfWidth:10.1,laps:2,bankScale:39,bankLimit:.43,
  physics:{grip:1.05,brake:.97,boost:1.05,centrifugal:1.08},
  points:[
   [-535.5, 199.1, -348.6],[-476.3, 211.7, -417.7],[-385.8, 225.5, -402.2],
   [-262.7, 239.6, -302.4],[-111.4, 252.7, -134.6],[57.4, 263.1, 69.9],
   [229.3, 269.2, 271.2],[389.7, 269.7, 427.6],[526.4, 263.7, 505.1],
   [632.0, 251.3, 485.4],[703.6, 233.3, 370.2],[741.6, 211.1, 182.1],
   [747.0, 186.8, -40.0],[720.0, 162.9, -250.0],[659.7, 141.4, -404.4],
   [565.3, 124.4, -472.1],[438.4, 112.8, -441.3],[284.8, 107.3, -320.9],
   [115.1, 107.3, -137.9],[-56.4, 112.0, 69.1],[-215.0, 120.0, 258.8],
   [-348.3, 129.8, 395.3],[-449.8, 140.2, 454.7],[-518.9, 150.3, 428.1],
   [-560.1, 159.9, 323.1],[-579.7, 168.9, 160.4],[-582.3, 178.1, -29.0],
   [-568.8, 188.0, -210.0]
  ],
  pads:[
   [.046,0,35],[.118,1,33],[.195,-1,35],[.278,0,36],
   [.352,1,32],[.429,-1,34],[.519,0,31],[.604,1,35],
   [.688,-1,32],[.777,0,35],[.861,1,34],[.946,-1,35]
  ],
  sectors:[
   [0,'DOCKING RING','DOCK'],[.137,'ZENITH CROSSING','ZENITH'],
   [.332,'AURORA TRANSIT','TRANSIT'],[.489,'GRAVITY DESCENT','DESCENT'],
   [.655,'NADIR UNDERPASS','NADIR'],[.843,'ORBITAL ASCENT','ASCENT']
  ]
 }
];

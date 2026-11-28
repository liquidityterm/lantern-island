// Небо и смена времени суток: солнце, облака, луна и звёзды, плавная смена света,
// теней, тумана и цвета воды. Ночью ярче горят фонари, окна и луч маяка,
// а стражники видят ближе. Один полный круг суток — около 17 минут игры.
import * as T from './vendor/three.module.min.js';
import {darkness} from './stealth.js';
import {clouds,cloudGLSL,linkClouds} from './clouds.js';

const {sin,cos,PI,max,min}=Math;
// Ключевые моменты суток (час → краски). Между ними цвета плавно смешиваются.
// Осенняя палитра: тёплые рассветы и закаты, никакой зелени.
const KEYS=[
 [0,   {zenith:0x070b1c,horizon:0x1a2038,fog:0x171c30,density:.0135,hemi:0x6474a8,ground:0x241c22,hemiI:.72,sun:0xff9a5a,fillC:0x5d72b6,fillI:.32,exp:1.4,water:.32,cloud:.5,night:1}],
 [4.6, {zenith:0x0a0f24,horizon:0x232842,fog:0x1d2238,density:.0135,hemi:0x6a78ac,ground:0x281e24,hemiI:.72,sun:0xff9a5a,fillC:0x5d72b6,fillI:.32,exp:1.4,water:.32,cloud:.5,night:1}],
 [5.6, {zenith:0x26305c,horizon:0x8a6577,fog:0x6a5468,density:.013,hemi:0x9a88aa,ground:0x3a2c2e,hemiI:.62,sun:0xff8a50,fillC:0x7a86c0,fillI:.3,exp:1.24,water:.5,cloud:.45,night:.75}],
 [6.6, {zenith:0x5674ae,horizon:0xf0a070,fog:0xd59a7c,density:.012,hemi:0xffc6a4,ground:0x5a3e30,hemiI:.8,sun:0xff9456,fillC:0x8fa2d6,fillI:.3,exp:1.14,water:.8,cloud:.43,night:.12}],
 [8.6, {zenith:0x6a9ad6,horizon:0xf0d0ac,fog:0xe2c6a4,density:.0095,hemi:0xffe0c2,ground:0x6b4a34,hemiI:.95,sun:0xffd09c,fillC:0x9fb2d8,fillI:.32,exp:1.08,water:1,cloud:.43,night:0}],
 [13,  {zenith:0x5a90d4,horizon:0xe8d6be,fog:0xdccab2,density:.0085,hemi:0xfff0dc,ground:0x6e5038,hemiI:1,sun:0xfff0da,fillC:0xa3b8dc,fillI:.32,exp:1.02,water:1,cloud:.41,night:0}],
 [17,  {zenith:0x7488c0,horizon:0xeab48a,fog:0xeab48a,density:.011,hemi:0xffd8b0,ground:0x6b4430,hemiI:.92,sun:0xffb575,fillC:0x9fb2d8,fillI:.3,exp:1.12,water:1,cloud:.43,night:0}],
 [19.3,{zenith:0x464c86,horizon:0xf08654,fog:0xc47c66,density:.012,hemi:0xe8a88e,ground:0x50342c,hemiI:.75,sun:0xff7038,fillC:0x8a90d0,fillI:.32,exp:1.16,water:.8,cloud:.43,night:.3}],
 [20.3,{zenith:0x1c2450,horizon:0x684868,fog:0x463a58,density:.013,hemi:0x8682be,ground:0x3a2a2e,hemiI:.6,sun:0xff7038,fillC:0x6d7cc4,fillI:.3,exp:1.24,water:.5,cloud:.45,night:.85}],
 [21.6,{zenith:0x090d20,horizon:0x1c2240,fog:0x191e34,density:.0135,hemi:0x6474a8,ground:0x241c22,hemiI:.72,sun:0xff9a5a,fillC:0x5d72b6,fillI:.32,exp:1.4,water:.32,cloud:.5,night:1}],
 [24,  null]
];
KEYS[KEYS.length-1][1]=KEYS[0][1];
for(const [,k] of KEYS)for(const name of ['zenith','horizon','fog','hemi','ground','sun','fillC'])if(typeof k[name]==='number')k[name]=new T.Color(k[name]);

// Скорость хода часов: день и вечер длиннее, ночь короче (секунды реального времени на отрезок).
const PACE=[[5,6,50],[6,9,150],[9,16,260],[16,20,250],[20,29,300]];
export const START_HOUR=7;

const SUNRISE=6,SUNSET=20,MOONRISE=19.6,MOONSET=6.6;
function arc(h,from,to,peak,dir){
 const span=((to-from)%24+24)%24,t=((h-from)%24+24)%24/span;
 const up=t<=1?sin(PI*t)*peak:-.35*sin(PI*min(1,(t-1)*span/(24-span)));
 // Восходит справа (восток), к полудню за спиной камеры, садится впереди слева — закат виден.
 const a=(100-225*T.MathUtils.clamp(t,0,1))*PI/180;
 return dir.set(sin(a)*cos(up),sin(up),cos(a)*cos(up)).normalize();
}

const skyVertex=`varying vec3 vDir;void main(){vDir=position;vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=p.xyww;}`;
const skyFragment=`
varying vec3 vDir;
uniform vec3 zenith,horizon,fogColor,sunDir,sunColor,moonDir,cloudLit,cloudDark;
uniform float time,night,sunVis,moonVis;
${cloudGLSL}
float sHash(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
void main(){
 vec3 d=normalize(vDir);float h=d.y;
 vec3 col=mix(horizon,zenith,pow(smoothstep(0.,.62,h),.75));
 col=mix(fogColor,col,smoothstep(-.01,.14,h));
 float s=max(dot(d,sunDir),0.),m=max(dot(d,moonDir),0.);
 // ореол и диск солнца
 col+=sunColor*(pow(s,6.)*.22*smoothstep(.0,.25,h)+pow(s,48.)*.45)*sunVis;
 float disc=smoothstep(.99955,.99975,s);
 // звёзды (прячутся за облаками)
 vec3 sp=d*150.,cell=floor(sp);float star=0.;
 float r=sHash(cell);
 if(r>.965){vec3 f=fract(sp)-.5-(vec3(sHash(cell+1.7),sHash(cell+3.1),sHash(cell+5.3))-.5)*.4;
  star=smoothstep(.2,.0,length(f))*(.55+.45*sin(time*(1.5+r*3.)+r*40.))*(r-.965)*30.;}
 star*=night*smoothstep(.02,.2,h);
 // луна с пятнами
 vec3 t1=normalize(cross(moonDir,vec3(0.,1.,0.))),t2=cross(t1,moonDir);
 vec2 mu=vec2(dot(d,t1),dot(d,t2))/.026;
 float moon=smoothstep(1.,.92,length(mu))*step(0.,dot(d,moonDir));
 float crater=.78+.22*cNoise(mu*2.3+4.)-.12*cNoise(mu*5.+9.);
 col+=vec3(.55,.62,.8)*pow(m,30.)*.16*moonVis+vec3(.4,.45,.6)*pow(m,300.)*.4*moonVis;
 // облака: плотность по плоскости неба, свет — по смещению к солнцу (объём и тень снизу)
 float cover=0.;
 if(h>0.){
  vec2 uv=d.xz/(h+.1)*1.4;
  float c=cloudField(uv+cloudShift);
  cover=smoothstep(cloudCover,cloudCover+.26,c);
  vec3 light=normalize(mix(moonDir,sunDir,sunVis/(sunVis+moonVis*.6+.001)));
  float c2=cloudField(uv+cloudShift+light.xz*.18);
  float lit=clamp(.9-(c2-c)*3.5-(c-cloudCover)*.7,0.,1.);
  vec3 cc=mix(cloudDark,cloudLit,lit);
  cc+=sunColor*pow(s,5.)*(1.-cover)*.9*sunVis;          // светлая кайма у солнца
  cover*=smoothstep(0.,.05,h)*.96;
  col=mix(col,cc,cover);
 }
 col+=(sunColor*3.+vec3(.6,.45,.3))*disc*sunVis*(1.-cover);
 col=mix(col,vec3(1.,.97,.88)*crater*1.6,moon*moonVis*(1.-cover*.85));
 col+=vec3(.9,.92,1.)*star*(1.-cover)*(1.-moon);
 gl_FragColor=vec4(col,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`;

export function createDayCycle(world){
 const {scene,renderer,lights:{hemi,sun,fill},water,tower}=world;
 const params=new URLSearchParams(location.search);
 const enabled=world.accelerated&&params.get('day')!=='off';
 const asked=parseFloat(params.get('time'));
 const speed=parseFloat(params.get('daylen'))>0?17/parseFloat(params.get('daylen')):1;

 // Исходный вид (как до смены суток) — для пролога, он управляет светом сам.
 const base={sunPos:sun.position.clone(),sunColor:sun.color.clone(),sunI:sun.intensity,hemi:hemi.color.clone(),ground:hemi.groundColor.clone(),hemiI:hemi.intensity,
  fill:fill.color.clone(),fillI:fill.intensity,exp:renderer.toneMappingExposure,fog:scene.fog.color.clone(),density:scene.fog.density,
  water:Object.fromEntries(['shallow','deep','reflectLow','reflectHigh','far','foam','shine'].map(k=>[k,water[k].value.clone()])),light:water.lightDir.value.clone()};

 const glows=new Set(),lamps=[];
 scene.traverse(o=>{
  if(o.isPointLight&&o.userData.lamp)lamps.push(o);
  for(const m of o.material?(Array.isArray(o.material)?o.material:[o.material]):[])if(m.userData?.glow)glows.add(m);
 });

 const u={zenith:{value:new T.Color()},horizon:{value:new T.Color()},fogColor:{value:new T.Color()},sunDir:{value:new T.Vector3()},
  sunColor:{value:new T.Color()},moonDir:{value:new T.Vector3()},cloudLit:{value:new T.Color()},cloudDark:{value:new T.Color()},
  time:{value:0},night:{value:0},sunVis:{value:1},moonVis:{value:0}};
 linkClouds(u);
 const sky=new T.Mesh(new T.SphereGeometry(200,32,16),new T.ShaderMaterial({uniforms:u,vertexShader:skyVertex,fragmentShader:skyFragment,
  side:T.BackSide,depthWrite:false,depthTest:false,fog:false}));
 sky.frustumCulled=false;sky.renderOrder=-1000;sky.visible=false;scene.add(sky);
 if(enabled)world.sky=sky;

 const k={},sunDir=new T.Vector3(),moonDir=new T.Vector3(),wind=new T.Vector2(.0021,.0013),tmp=new T.Color(),fogColor=new T.Color();
 let hour=Number.isFinite(asked)?((asked%24)+24)%24:START_HOUR,lastMode='';

 function sample(h){
  let i=0;while(KEYS[i+1][0]<=h)i++;
  const [h0,a]=KEYS[i],[h1,b]=KEYS[i+1],t=T.MathUtils.smoothstep((h-h0)/(h1-h0),0,1);
  for(const key in a)k[key]=a[key].isColor?(k[key]??new T.Color()).copy(a[key]).lerp(b[key],t):a[key]+(b[key]-a[key])*t;
 }
 function pace(h){
  const x=h<5?h+24:h;
  for(const [from,to,seconds] of PACE)if(x>=from&&x<to)return (to-from)/seconds;
  return 1/40;
 }

 function apply(time){
  sample(hour);
  arc(hour,SUNRISE,SUNSET,64*PI/180,sunDir);arc(hour,MOONRISE,MOONSET,42*PI/180,moonDir);
  const sunVis=T.MathUtils.smoothstep(sunDir.y,-.04,.1),moonVis=T.MathUtils.smoothstep(moonDir.y,-.02,.15)*(1-sunVis);
  // Свет и тени: днём от солнца, ночью — от луны. Солнце не опускаем ниже 10°, чтобы тени не тянулись через весь остров.
  const useSun=sunVis>=moonVis;
  const dir=(useSun?sunDir:moonDir).clone();
  if(dir.y<.17){const flat=Math.hypot(dir.x,dir.z)||1;dir.x*=.985/flat;dir.z*=.985/flat;dir.y=.17;dir.normalize();}
  sun.position.copy(dir).multiplyScalar(58);
  sun.color.copy(useSun?k.sun:tmp.set(0x9fb4e8));
  sun.intensity=useSun?3.4*sunVis*T.MathUtils.smoothstep(sunDir.y,-.02,.25)*.85+3.4*.15*sunVis:1.05*moonVis;
  hemi.color.copy(k.hemi);hemi.groundColor.copy(k.ground);hemi.intensity=k.hemiI;
  fill.color.copy(k.fillC);fill.intensity=k.fillI;
  renderer.toneMappingExposure=k.exp;
  fogColor.copy(k.fog).lerp(k.horizon,.75);
  scene.fog.color.copy(fogColor);scene.fog.density=k.density;
  if(scene.background?.isColor)scene.background.copy(fogColor);

  // Небо и облака
  u.zenith.value.copy(k.zenith);u.horizon.value.copy(k.horizon);u.fogColor.value.copy(fogColor);
  u.sunDir.value.copy(sunDir);u.moonDir.value.copy(moonDir);u.sunColor.value.copy(k.sun);
  u.sunVis.value=sunVis;u.moonVis.value=moonVis;u.night.value=k.night;u.time.value=time;
  u.cloudLit.value.copy(k.horizon).lerp(tmp.set(0xfff6ea),.7*(1-k.night)).multiplyScalar(1.25-1.05*k.night);
  u.cloudDark.value.copy(k.zenith).lerp(k.horizon,.35).lerp(tmp.set(0x6a6478),.35).multiplyScalar(.7-.35*k.night);
  clouds.cover.value=k.cloud;
  clouds.shift.value.copy(wind).multiplyScalar(time*12);
  // тени облаков на земле: точка облака над землёй вдоль луча солнца
  clouds.sunOffset.value.set(dir.x/dir.y,dir.z/dir.y).multiplyScalar(120);
  clouds.shadow.value=.42*sunVis;

  // Вода отражает небо и облака
  const w=k.water;
  water.shallow.value.copy(base.water.shallow).multiplyScalar(w);water.deep.value.copy(base.water.deep).multiplyScalar(w);
  water.reflectLow.value.set(k.horizon.r,k.horizon.g,k.horizon.b).multiplyScalar(.95);
  water.reflectHigh.value.set(k.zenith.r,k.zenith.g,k.zenith.b).lerp(water.reflectLow.value,.25);
  water.far.value.set(fogColor.r,fogColor.g,fogColor.b);
  water.foam.value.copy(base.water.foam).multiplyScalar(.3+.7*max(w,.3));
  const shine=useSun?k.sun:tmp.set(0xc8d4ff);
  water.shine.value.set(shine.r,shine.g,shine.b).multiplyScalar(useSun?sunVis:moonVis*.8);
  water.lightDir.value.copy(useSun?sunDir:moonDir);
  water.cloudReflect.value=1;water.cloudLit.value.copy(u.cloudLit.value);water.cloudDark.value.copy(u.cloudDark.value);

  // Ночью: фонари, окна и маяк ярче; стражники видят ближе
  const n=k.night;
  world.lampScale=.4+1.15*n;
  for(const l of lamps)l.intensity=l.userData.lamp*world.lampScale;
  for(const m of glows)m.emissiveIntensity=m.userData.glow*(.35+.95*n);
  if(tower.beamStrength)tower.beamStrength.value=.45+1.6*n;
  darkness.value=n;
 }

 function restoreBase(){
  sky.visible=false;world.lampScale=1;darkness.value=0;
  sun.position.copy(base.sunPos);sun.color.copy(base.sunColor);sun.intensity=base.sunI;
  hemi.color.copy(base.hemi);hemi.groundColor.copy(base.ground);hemi.intensity=base.hemiI;
  fill.color.copy(base.fill);fill.intensity=base.fillI;renderer.toneMappingExposure=base.exp;
  scene.fog.color.copy(base.fog);scene.fog.density=base.density;if(scene.background?.isColor)scene.background.copy(base.fog);
  for(const key in base.water)water[key].value.copy(base.water[key]);water.lightDir.value.copy(base.light);
  clouds.shadow.value=0;water.cloudReflect.value=0;
  for(const l of lamps)l.intensity=l.userData.lamp;
  for(const m of glows)m.emissiveIntensity=m.userData.glow;
  if(tower.beamStrength)tower.beamStrength.value=1;
 }

 return {
  enabled,
  get hour(){return hour;},
  set hour(h){if(Number.isFinite(h))hour=((h%24)+24)%24;},
  get night(){return k.night??0;},
  // mode: play — часы идут; cover — быстрая перемотка на заставке; still — часы стоят (диалог, пауза);
  // room — в доме (часы идут, небо не видно); intro — пролог сам управляет светом.
  update(dt,time,mode){
   if(!enabled)return;
   if(mode==='intro'){if(lastMode!=='intro')restoreBase();lastMode=mode;return;}
   if(mode==='play'||mode==='room')hour=(hour+dt*pace(hour)*speed)%24;
   else if(mode==='cover')hour=(hour+dt*24/80)%24;
   lastMode=mode;
   if(mode==='room'){sky.visible=false;return;}
   sky.visible=true;apply(time);
  },
  restoreBase,
  clock(){const h=Math.floor(hour),m=Math.floor((hour-h)*60);return String(h).padStart(2,'0')+':'+String(m).padStart(2,'0');}
 };
}

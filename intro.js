// Вступительный мультик (пролог) на движке игры: около минуты, шесть сцен.
// 1. Закат. Иво идёт по причалу к лодке, Рен провожает.
// 2. Лодка отчаливает и уходит в море, солнце садится.
// 3. Ночью шторм: дождь, молнии, лодку качает.
// 4. Маяк загорается сам, голос зовёт Иво. Лодка поворачивает на голос и пропадает в тумане.
// 5. Под утро пустая лодка с горящим фонарём возвращается. Рен бежит к ней, Мара следом.
// 6. Камера поднимается к маяку, голос зовёт уже Рена. Название игры.
import * as T from './vendor/three.module.min.js';
import {character,setAt,height,boat as makeBoat} from './world.js';

const {sin,cos,min,max,PI}=Math;
const clamp01=x=>min(1,max(0,x));
const ease=x=>{x=clamp01(x);return x*x*(3-2*x);};
const LENGTH=58.5;

// Настроение света по времени: небо/туман, плотность тумана, солнце, рассеянный свет, яркость.
const moods=[
 [0,  {sky:0xe8a46c,fog:.010,sun:0xffb36e,sunI:2.7,hemi:0xf0c9a0,hemiI:.85,exp:1.05,water:1}],
 [9,  {sky:0xd98760,fog:.010,sun:0xff9a5c,sunI:2.2,hemiI:.75,hemi:0xe8b48e,exp:1.02,water:.9}],
 [15, {sky:0x7a4f5a,fog:.012,sun:0xff6d48,sunI:.9,hemi:0xa07f88,hemiI:.55,exp:.98,water:.6}],
 [17, {sky:0x1c2530,fog:.020,sun:0x6f86a8,sunI:.35,hemi:0x6f8399,hemiI:.42,exp:.95,water:.3}],
 [24, {sky:0x1a222c,fog:.013,sun:0x6f86a8,sunI:.3,hemi:0x6f8399,hemiI:.4,exp:.95,water:.3}],
 [33, {sky:0x1a222c,fog:.016,sun:0x6f86a8,sunI:.3,hemi:0x6f8399,hemiI:.4,exp:.95,water:.3}],
 [36.6,{sky:0x26303a,fog:.075,sun:0x6f86a8,sunI:.3,hemi:0x6f8399,hemiI:.4,exp:.95,water:.3}],
 [37, {sky:0x1b2434,fog:.014,sun:0x93a9d2,sunI:.6,hemi:0x7d8eb3,hemiI:.5,exp:1.0,water:.38}],
 [48, {sky:0x2a2f45,fog:.012,sun:0xa5a9d6,sunI:.7,hemi:0x8a8fb6,hemiI:.55,exp:1.0,water:.38}],
 [LENGTH,{sky:0x3d3550,fog:.010,sun:0xd7a0a0,sunI:.9,hemi:0x9b8fae,hemiI:.6,exp:1.0,water:.38}]
];
const lightning=[17.6,20.4,22.9,25.4,32.2];
// Подписи внизу экрана: [с какой секунды, по какую, текст].
const subtitles=[
 [.6,5.2,'Вечер. Иво уходит в рейс к дальнему рифу.'],
 [10,15.6,'Солнце село. Маяк молчал.'],
 [16.6,23.6,'Ночью пришёл шторм.'],
 [25.8,30.2,'И маяк зажёгся сам.'],
 [31,36.6,'Иво повернул на голос… и пропал.'],
 [38,43.5,'Под утро лодка вернулась. Пустая.'],
 [48.6,52.5,'Теперь маяк зовёт тебя.']
];

export function createIntro({world,player,mara,bubbles,audio,ui}){
 const {scene,cam}=world;
 const lights={};
 scene.traverse(o=>{
  if(o.isHemisphereLight)lights.hemi=o;
  else if(o.isDirectionalLight&&o.castShadow)lights.sun=o;
  if(o.material?.uniforms?.shallow)lights.water=o.material.uniforms;
 });
 const waterKeys=['shallow','deep','reflectLow','reflectHigh','far','foam','shine'];
 let ivo=null,vessel=null,figure=null,lamp=null,rain=null,saved=null;
 let t=0,running=false,done=null,sub=-1,said=new Set(),strike=-1,lastFlash=-9;
 const voice={eye:new T.Vector3(7,height(7,-21.5)+10.4,-21.5)};
 const sailor={eye:new T.Vector3()};
 const look=new T.Vector3(),camPos=new T.Vector3(),tmp=new T.Vector3(),cA=new T.Color(),cB=new T.Color();
 const state={beam:false,dark:true};

 function build(){
  ivo=character(scene,[0x8a4f37,0xd9b679,0xc08a68,0x2c221d],1.05,'hero');
  vessel=makeBoat(scene,-5.6,30,PI);
  // Фигурка Иво в лодке: силуэт издалека.
  figure=new T.Group();
  const coat=new T.MeshStandardMaterial({color:0x8a4f37,roughness:.8});
  const skin=new T.MeshStandardMaterial({color:0xc08a68,roughness:.7});
  const hat=new T.MeshStandardMaterial({color:0x2c221d,roughness:.9});
  const body=new T.Mesh(new T.CylinderGeometry(.2,.3,1.05,9),coat);body.position.y=.52;
  const head=new T.Mesh(new T.SphereGeometry(.17,12,9),skin);head.position.y=1.2;
  const cap=new T.Mesh(new T.CylinderGeometry(.13,.2,.14,10),hat);cap.position.y=1.33;
  const scarf=new T.Mesh(new T.TorusGeometry(.17,.06,6,12),new T.MeshStandardMaterial({color:0xd9b679}));scarf.position.y=1.02;scarf.rotation.x=PI/2;
  for(const m of [body,head,cap,scarf]){m.castShadow=true;figure.add(m);}
  figure.position.set(0,.45,.55);vessel.add(figure);
  // Фонарь на корме: горит всю историю, даже в пустой лодке.
  lamp=new T.Group();
  const pole=new T.Mesh(new T.CylinderGeometry(.03,.03,1.1,6),hat);pole.position.y=.55;
  const glass=new T.Mesh(new T.BoxGeometry(.22,.3,.22),new T.MeshStandardMaterial({color:0xffd08a,emissive:0xffa24a,emissiveIntensity:2.4}));glass.position.y=1.2;
  const light=new T.PointLight(0xffa85a,12,9,2);light.position.y=1.2;
  lamp.add(pole,glass,light);lamp.position.set(.45,.45,1.75);vessel.add(lamp);
  // Дождь: косые штрихи вокруг камеры.
  const count=1600,pos=new Float32Array(count*6);
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.BufferAttribute(pos,3));
  rain=new T.LineSegments(geo,new T.LineBasicMaterial({color:0xb9c8d8,transparent:true,opacity:.42,fog:false}));
  rain.frustumCulled=false;rain.userData.drops=Array.from({length:count},()=>[Math.random()*40-20,Math.random()*18,Math.random()*40-20]);
  scene.add(rain);
 }
 function snapshot(){
  return {bg:scene.background.clone(),fog:scene.fog.color.clone(),density:scene.fog.density,exp:world.renderer.toneMappingExposure,
   sun:lights.sun&&[lights.sun.color.clone(),lights.sun.intensity],
   water:lights.water&&Object.fromEntries(waterKeys.map(key=>[key,lights.water[key].value.clone()])),hemi:lights.hemi&&[lights.hemi.color.clone(),lights.hemi.intensity]};
 }
 function restore(){
  if(!saved)return;
  scene.background.copy(saved.bg);scene.fog.color.copy(saved.fog);scene.fog.density=saved.density;world.renderer.toneMappingExposure=saved.exp;
  if(lights.sun){lights.sun.color.copy(saved.sun[0]);lights.sun.intensity=saved.sun[1];}
  if(lights.hemi){lights.hemi.color.copy(saved.hemi[0]);lights.hemi.intensity=saved.hemi[1];}
  if(lights.water)for(const key of waterKeys)lights.water[key].value.copy(saved.water[key]);
 }
 function mood(){
  let i=0;while(i<moods.length-2&&t>=moods[i+1][0])i++;
  const [t0,a]=moods[i],[t1,b]=moods[i+1],k=ease((t-t0)/max(.01,t1-t0));
  const mix=(x,y)=>cA.set(x).lerp(cB.set(y),k);
  scene.background.copy(mix(a.sky,b.sky));scene.fog.color.copy(scene.background);
  scene.fog.density=a.fog+(b.fog-a.fog)*k;
  world.renderer.toneMappingExposure=a.exp+(b.exp-a.exp)*k;
  if(lights.sun){lights.sun.color.copy(mix(a.sun,b.sun));lights.sun.intensity=a.sunI+(b.sunI-a.sunI)*k;}
  if(lights.hemi){lights.hemi.color.copy(mix(a.hemi,b.hemi));lights.hemi.intensity=a.hemiI+(b.hemiI-a.hemiI)*k;}
  if(lights.water){const w=a.water+(b.water-a.water)*k;for(const key of waterKeys)lights.water[key].value.copy(saved.water[key]).multiplyScalar(w);}
  // Молния: короткая белая вспышка неба и света.
  const since=t-lastFlash;
  if(since<.5){
   const f=since<.08||(since>.16&&since<.22)?1:0;
   if(f){scene.background.set(0xdde6f2);scene.fog.color.copy(scene.background);if(lights.hemi)lights.hemi.intensity=3.2;}
  }
 }
 // Где лодка и куда смотрит в момент t.
 function boatAt(time,out){
  const path=[
   [0,-5.6,30,PI],[5.6,-5.6,30,PI],[9.5,-4.6,34.5,PI-.15],[16,0.5,49,PI-.3],[24,3.5,55.5,PI-.25],
   [30.5,4.5,58,PI-.1],[33,3.2,57,PI+.9],[36.6,-6,50,PI+1.25],
   [36.7,-5.2,41,PI-.1],[43,-5.5,31.6,PI-.04],[LENGTH,-5.6,31,PI-.05]
  ];
  let i=0;while(i<path.length-2&&time>=path[i+1][0])i++;
  const [t0,x0,z0,r0]=path[i],[t1,x1,z1,r1]=path[i+1],k=ease((time-t0)/max(.01,t1-t0));
  out.set(x0+(x1-x0)*k,0,z0+(z1-z0)*k);
  return r0+(r1-r0)*k;
 }
 function walk(actor,fromX,fromZ,toX,toZ,start,end){
  const k=ease((t-start)/(end-start));
  const nx=fromX+(toX-fromX)*k,nz=fromZ+(toZ-fromZ)*k;
  const p=actor.root.position,travel=Math.hypot(nx-p.x,nz-p.z);
  if(travel>1e-4)actor.root.rotation.y=Math.atan2(nx-p.x,nz-p.z);
  setAt(actor,nx,nz);
  return travel;
 }
 function face(actor,x,z){const p=actor.root.position;actor.root.rotation.y=Math.atan2(x-p.x,z-p.z);}
 function say(key,at,actor,text,seconds,kind='',name=''){
  if(t>=at&&!said.has(key)){said.add(key);bubbles.say(actor,text,seconds,kind,name);}
 }
 function shoot(dt){
  boatAt(t,tmp);const bp=tmp;
  // Камера по сценам.
  if(t<5.6){
   const k=t/5.6;camPos.set(-10.2+k*.6,1.9+k*.2,34.5-k*.8);look.set(-7.8,1.3,26+k*2.6);
  }else if(t<9.5){
   const k=(t-5.6)/3.9;camPos.set(-9.1+k*.3,3.1,22.6-k*.6);look.set(bp.x,.8,bp.z);
  }else if(t<16){
   const k=(t-9.5)/6.5;camPos.set(-22+k*3,9.5,27+k*9);look.set(bp.x,.5,bp.z);
  }else if(t<24){
   const k=(t-16)/8;camPos.set(bp.x+8-k*2.5,2.8+k*.6,bp.z-8+k*2);look.set(bp.x,1.2,bp.z+1);
  }else if(t<30.5){
   const k=ease((t-24)/6.5);camPos.set(-1-k*1.5,2.4+k*1.2,-8.5+k*1.5);look.set(6,7+k*1.5,-21.5);
  }else if(t<37){
   const k=(t-30.5)/6.5;camPos.set(7.5,3.2+k*.6,66.5);look.set(2-k*4,1.5,52-k*2);
  }else if(t<48){
   const k=(t-37)/11;camPos.set(-9.2+k*.6,2.9-k*.6,45.5-k*7);look.set(-6.6,1,31-k*3);
  }else{
   const k=ease((t-48)/(LENGTH-48-1.5));
   camPos.set(-9.6+k*5,2.1+k*8,33.2+k*5);
   look.set(-7.2+k*14.2,1.5+k*7.5,27.5-k*49);
  }
  cam.position.copy(camPos);
  if(t>16&&t<24){cam.position.x+=sin(t*7.3)*.05;cam.position.y+=sin(t*5.1)*.06;}
  if(api.view){cam.position.set(...api.view.slice(0,3));look.set(...api.view.slice(3));}
  cam.lookAt(look);
 }
 function scenery(dt){
  // Лодка, качка (в шторм сильнее), Иво в лодке до исчезновения.
  const storm=t>16&&t<37?1:0;
  const heading=boatAt(t,tmp);
  const sink=t>35&&t<36.7?clamp01((t-35)/1.6)*.6:0;
  vessel.visible=!(t>36.6&&t<36.7);
  vessel.position.set(tmp.x,-.47-sink+sin(t*1.4)*(.05+storm*.18),tmp.z);
  vessel.rotation.set(sin(t*1.05)*(.025+storm*.09),heading,sin(t*1.3+1)*(.03+storm*.16));
  figure.visible=t>=5.6&&t<36.6;
  if(figure.visible){figure.rotation.y=t<9.5?PI:0;figure.children[1].getWorldPosition(sailor.eye);}
  // Рен, Иво и Мара.
  let renTravel=0,ivoTravel=0,maraTravel=0;
  if(t<37){
   setAt(player,-8,24.8);face(player,ivo.root.visible?ivo.root.position.x:tmp.x,ivo.root.visible?ivo.root.position.z:tmp.z);
   mara.root.visible=false;
  }else{
   mara.root.visible=true;
   renTravel=walk(player,-8.1,20.6,-7.5,29.6,40,43.6);
   if(t>43.6)face(player,tmp.x,tmp.z);
   maraTravel=walk(mara,-8.6,15.8,-8.3,26.4,41.2,48.5);
  }
  ivo.root.visible=t<5.6;
  if(ivo.root.visible)ivoTravel=walk(ivo,-7.9,23.6,-7.3,29.6,.9,5.2);
  else if(ivo.root.position.z<100)setAt(ivo,-200,200);
  player.pose(t,renTravel,dt,{look:t<5.6?ivo.eye:t>43.6?vessel.position:null});
  mara.pose(t,maraTravel,dt,{look:t>45?player.eye:null});
  ivo.pose(t,ivoTravel,dt,{look:t<1.2?player.eye:null});
  // Дождь в шторм.
  rain.visible=Boolean(storm)&&t>16.4;
  if(rain.visible){
   const a=rain.geometry.attributes.position,c=cam.position;
   rain.userData.drops.forEach((d,i)=>{
    d[1]-=dt*22;d[0]-=dt*5;if(d[1]<-2){d[1]+=20;d[0]=Math.random()*40-20;}
    const x=c.x+d[0],y=c.y-6+d[1],z=c.z+d[2];
    a.array.set([x,y,z,x+.22,y+.9,z],i*6);
   });
   a.needsUpdate=true;
  }
  // Маяк: тёмный до 25.4 секунды, потом горит.
  state.dark=t<25.4;state.beam=!state.dark;
 }
 function cues(){
  // Подписи.
  const now=subtitles.findIndex(([a,b])=>t>=a&&t<b);
  if(now!==sub){sub=now;ui.subtitle(now<0?'':subtitles[now][2]);}
  // Реплики облачками.
  say('ivo',1.4,ivo,'Вернусь к ужину, Рен!',3.2,'story');
  say('ren',3.4,player,'Не задерживайся!',2.2,'story');
  say('call',27.4,voice,'Иво… иди на мой голос.',3.6,'story radio','Голос маяка');
  say('empty',44,player,'Иво?!',2.4,'story shout');
  say('mara',46.3,mara,'Рен, стой!',2,'story');
  say('callRen',50.8,voice,'Рен… иди на мой голос.',4.2,'story radio','Голос маяка');
  // Звуки: волны, гром, зов маяка.
  for(const at of lightning)if(t>=at&&strike<at){strike=at;lastFlash=t;audio.fx('thunder');}
  if(t>=25.4&&!said.has('lit')){said.add('lit');audio.fx('call');}
  if(t>=50.6&&!said.has('lit2')){said.add('lit2');audio.fx('call');}
  audio.shore(t>16&&t<37?1:.55);
  ui.title(t>=52.6);
 }
 function update(dt){
  if(!running)return;
  t+=dt;
  if(t>=LENGTH){finish();return;}
  mood();scenery(dt);shoot(dt);cues();
 }
 let labels=[];
 function play(onDone){
  if(!ivo)build();
  labels=[];scene.traverse(o=>{if(o.isSprite&&o.visible){o.visible=false;labels.push(o);}});
  saved=snapshot();done=onDone;t=0;sub=-1;strike=-1;lastFlash=-9;said.clear();running=true;
  ivo.resetGait();player.resetGait();mara.resetGait();
  ivo.root.visible=true;vessel.visible=true;
  bubbles.clear();ui.show();
 }
 function finish(){
  if(!running)return;
  running=false;restore();for(const o of labels)o.visible=true;labels=[];bubbles.clear();ui.hide();
  ivo.root.visible=false;setAt(ivo,-200,200);ivo.pose(0,0,1/60,{});
  vessel.visible=false;rain.visible=false;mara.root.visible=true;
  const callback=done;done=null;callback?.();
 }
 const api={play,update,skip:finish,seek(x){t=x;},get time(){return t;},get active(){return running;},get beam(){return state.beam;},get dark(){return state.dark;},view:null};
 return api;
}

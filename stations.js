// Задания, которые раньше решались в окне с кнопками, теперь — действия в 3D-мире.
// Каждая «станция» — набор предметов, к которым подходишь и жмёшь E (или «Действие»):
//  ретранслятор — рычаг со стрелкой и кнопка передачи;
//  маяк — переговорная труба и рупор линзы (кто отвечает на новый вопрос?), потом сигнальные фонари для лодок;
//  архив — четыре каменных диска печати;
//  карта прилива — проход по плитам у причала, камни обходить;
//  переговорная труба — три кодовых колеса;
//  насосная — баки на 5 и 3 литра и вентили перелива;
//  сигнальная площадка — пять сигналов по порядку;
//  подъёмник — переложить четыре диска со стойки на стойку.
import * as T from './vendor/three.module.min.js';
import {height} from './world.js';
import {reef} from './puzzles.js';
import {opensArchive} from './archive-lock.js';

const {sin,cos,hypot,PI,round,abs}=Math;

// Надпись-табличка над предметом (canvas → спрайт). Видна только вблизи, чтобы не загромождать остров.
const labels=[];
function label(scene,text,{width=320,scale=1,color='#fff3d0',bg='rgba(24,20,14,.82)'}={}){
 const canvas=document.createElement('canvas');canvas.width=width;canvas.height=80;
 const ctx=canvas.getContext('2d');
 const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
 const sprite=new T.Sprite(new T.SpriteMaterial({map:texture,transparent:true,depthWrite:false}));
 sprite.scale.set(scale*width/80*.8,scale*.8,1);sprite.renderOrder=3;scene.add(sprite);
 let current='';
 sprite.set=(value,fg=color)=>{
  if(value+fg===current)return;current=value+fg;
  ctx.clearRect(0,0,width,80);
  ctx.fillStyle=bg;ctx.beginPath();ctx.roundRect(4,8,width-8,64,30);ctx.fill();
  ctx.fillStyle=fg;ctx.font='600 34px system-ui,"Segoe UI Emoji","Apple Color Emoji",sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.fillText(value,width/2,41);texture.needsUpdate=true;
 };
 sprite.set(text);labels.push(sprite);return sprite;
}
const std=(color,extra={})=>new T.MeshStandardMaterial({color,roughness:.6,...extra});
function mesh(scene,geometry,material,x,y,z){const m=new T.Mesh(geometry,material);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;scene.add(m);return m;}
const G={box:new T.BoxGeometry(1,1,1),cyl:new T.CylinderGeometry(1,1,1,18),ball:new T.SphereGeometry(1,16,12)};
const ground=(x,z)=>height(x,z);

export const STATION_STEP={seal:1,relay:2,tower:3,reef:6,lock:10,pump:13,signals:15,lift:16};

export function createStations(scene,sites,{fx,audio,say,solved,teleport,seen,ending}){
 const stations=[];
 const near=(item,p)=>hypot(item.x-p.x,item.z-p.z)<(item.r??.85);

 // ── 1. Архив: четыре диска печати ──────────────────────────────────────
 {
  const symbols=['Якорь','Луна','Ключ','Волна'],icons={Якорь:'⚓',Луна:'☾',Ключ:'⚷',Волна:'≈'};
  const st={key:'seal',step:STATION_STEP.seal,done:false,order:[0,0,0,0],items:[]};
  [-14.85,-13.6,-12.35,-11.1].forEach((x,i)=>{
   const z=2.75,y=ground(x,z);
   mesh(scene,G.cyl,std(0x7d776b,{roughness:.9}),x,y+.4,z).scale.set(.32,.8,.32);
   const disk=mesh(scene,G.cyl,std(0xb9b09a,{roughness:.8}),x,y+.86,z);disk.scale.set(.3,.12,.3);
   const tag=label(scene,'',{width:260,scale:.95});tag.position.set(x,y+1.45,z);
   st.items.push({x,z,r:.62,disk,tag,
    hint:()=>'Повернуть диск '+(i+1),
    act(){st.order[i]=(st.order[i]+1)%4;disk.rotation.y+=PI/2;audio.fx('turn');fx.burst(x,y+.95,z,0xffe3a0,8,1);check();}});
  });
  function paint(){st.items.forEach((item,i)=>item.tag.set(icons[symbols[st.order[i]]]+' '+symbols[st.order[i]],st.done?'#bff2a0':'#fff3d0'));}
  function check(){paint();if(opensArchive(st.order.map(i=>symbols[i]))){st.done=true;paint();solved('seal');}}
  st.restore=s=>{st.done=s>st.step;st.order=st.done?[1,2,3,0]:[0,0,0,0];paint();};
  st.ready=()=>seen.foundAll();
  stations.push(st);
 }

 // ── 2. Ретранслятор: рычаг направления и кнопка передачи ───────────────
 {
  const st={key:'relay',step:STATION_STEP.relay,done:false,toSea:false,items:[]};
  const lx=11.7,lz=1.1,ly=ground(lx,lz);
  mesh(scene,G.box,std(0x3a3d40,{metalness:.4}),lx,ly+.35,lz).scale.set(.5,.7,.4);
  const lever=new T.Group();lever.position.set(lx,ly+.72,lz);scene.add(lever);
  const stick=mesh(lever,G.cyl,std(0x2b2b2b),0,.4,0);stick.scale.set(.05,.8,.05);
  const knob=mesh(lever,G.ball,std(0xb3372c),0,.82,0);knob.scale.setScalar(.11);
  const sign=label(scene,'',{width:360});sign.position.set(lx,ly+1.85,lz);
  const bx=16.3,bz=1.1,by=ground(bx,bz);
  mesh(scene,G.box,std(0x3a3d40,{metalness:.4}),bx,by+.45,bz).scale.set(.55,.9,.55);
  const button=mesh(scene,G.cyl,std(0xd2402e,{emissive:0x5a1208}),bx,by+.95,bz);button.scale.set(.18,.1,.18);
  const btag=label(scene,'📡 Передать',{width:260,scale:.9});btag.position.set(bx,by+1.55,bz);
  let press=0;
  function paint(){
   lever.rotation.x=st.toSea?.6:-.6;
   sign.set(st.toSea?'Берег ➜ море':'Море ➜ берег',st.toSea?'#bff2a0':'#ffd0a0');
  }
  st.items.push(
   {x:lx,z:lz,r:.8,hint:()=>'Перевести рычаг',act(){st.toSea=!st.toSea;paint();audio.fx('turn');fx.burst(lx,ly+1.5,lz,0xffe3a0,8,1);}},
   {x:bx,z:bz,r:.8,hint:()=>'Нажать «Передать»',act(){
    press=.3;audio.fx('click');
    if(st.toSea){st.done=true;fx.burst(bx,by+1.1,bz,0x9dffe0,30,3);solved('relay');}
    else{say('lens','…Рен, нас трое… Рен, нас трое…');setTimeout(()=>say('hero','Это эхо с моря. Переведу стрелку на море.'),1800);}
   }});
  st.update=dt=>{press=Math.max(0,press-dt);button.position.y=by+.95-press*.15;};
  st.restore=s=>{st.done=s>st.step;st.toSea=st.done;paint();};
  stations.push(st);
 }

 // ── 3. Маяк: кто отвечает на новый вопрос — труба или линза? Потом фонари для лодок ──
 {
  const st={key:'tower',step:STATION_STEP.tower,done:false,asked:{tube:false,lens:false},items:[]};
  const tx=9.4,tz=-18.3,ty=ground(tx,tz);
  mesh(scene,G.cyl,std(0xc19a4b,{metalness:.5,roughness:.35}),tx,ty+.6,tz).scale.set(.09,1.2,.09);
  const horn=mesh(scene,new T.ConeGeometry(.28,.5,16,1,true),std(0xc19a4b,{metalness:.5,roughness:.35,side:T.DoubleSide}),tx,ty+1.3,tz);horn.rotation.x=PI;
  const ttag=label(scene,'🎺 Труба',{width:220,scale:.85});ttag.position.set(tx,ty+1.95,tz);
  const lx=4.6,lz=-18.3,ly=ground(lx,lz);
  mesh(scene,G.box,std(0x3b4650),lx,ly+.5,lz).scale.set(.45,1,.45);
  const lensGlow=mesh(scene,G.ball,new T.MeshStandardMaterial({color:0xfff2c0,emissive:0xffd070,emissiveIntensity:1.4}),lx,ly+1.15,lz);lensGlow.scale.setScalar(.2);
  const ltag=label(scene,'🔆 Рупор линзы',{width:300,scale:.85});ltag.position.set(lx,ly+1.75,lz);
  // сигнальные фонари для лодок: слева — к буруну, справа — к тёмной воде
  const lamps=[[5.2,-15.6,'⚪ К буруну',0xffffff,false],[8.8,-15.6,'🟢 К тёмной воде',0x5dff8a,true]].map(([x,z,text,color,right])=>{
   const y=ground(x,z);
   mesh(scene,G.cyl,std(0x2b2b2b),x,y+.7,z).scale.set(.05,1.4,.05);
   const bulb=mesh(scene,G.ball,new T.MeshStandardMaterial({color,emissive:color,emissiveIntensity:.3}),x,y+1.5,z);bulb.scale.setScalar(.16);
   const tag=label(scene,text,{width:330,scale:.85});tag.position.set(x,y+2.05,z);tag.userData.hidden=true;tag.visible=false;bulb.visible=false;
   return {x,z,y,bulb,tag,right};
  });
  st.guide=false;
  const ask=(who)=>{
   st.asked[who]=true;audio.fx('blip');
   if(who==='lens'){fx.burst(lx,ly+1.2,lz,0xfff2c0,10,1.2);say('lens','«Рен, нас трое. Иди на мой голос».',3,lensGlow);}
   else say('ivo',['Нас четверо! Вода у колен.','Да, это я, Рен! Нас четверо.','Я отвечаю тебе! Поторопись.'][Math.floor(Math.random()*3)],3,horn);
   if(st.asked.tube&&st.asked.lens&&!st.done){
    st.done=true;
    setTimeout(()=>say('hero','Линза твердит одно и то же, а труба отвечает. Иво — в трубе!'),1400);
    setTimeout(()=>solved('tower'),3600);
   }else if(!st.asked[who==='lens'?'tube':'lens'])setTimeout(()=>say('hero',who==='lens'?'А теперь спрошу трубу.':'А что скажет линза?'),1500);
  };
  st.items.push(
   {x:tx,z:tz,r:.9,hint:()=>st.guide?'':'Спросить в трубу: «Сколько вас?»',act(){if(!st.guide&&!st.done)ask('tube');else if(st.done&&!st.guide)say('ivo','Мы ждём, Рен!',2,horn);}},
   {x:lx,z:lz,r:.9,hint:()=>st.guide?'':'Спросить у линзы: «Сколько вас?»',act(){if(!st.done)ask('lens');}},
   ...lamps.map(l=>({x:l.x,z:l.z,r:.85,when:()=>st.guide,hint:()=>'Подать сигнал: '+(l.right?'к тёмной воде':'к буруну'),act(){
    l.bulb.material.emissiveIntensity=3;setTimeout(()=>l.bulb.material.emissiveIntensity=.3,900);audio.fx('click');
    fx.burst(l.x,l.y+1.5,l.z,l.right?0x5dff8a:0xffffff,16,2);
    if(l.right){st.guide=false;solved('guide');}
    else say('ivo','Там риф! Сдаю назад. Справа чисто!',3,horn);
   }})));
  st.update=(dt,time)=>{lensGlow.material.emissiveIntensity=1.2+sin(time*3)*.4;for(const l of lamps){l.bulb.visible=l.tag.visible=st.guide;l.tag.userData.hidden=!st.guide;}};
  st.startGuide=()=>{st.guide=true;};
  st.restore=s=>{st.done=s>st.step;st.asked={tube:st.done,lens:st.done};st.guide=false;};
  stations.push(st);
 }

 // ── 6. Карта прилива: пройти по плитам-«воде», обходя камни ────────────
 {
  const st={key:'reef',step:STATION_STEP.reef,done:false,items:[],floor:true};
  const ox=-.6,oz=18.2,size=.9;
  const at=(r,c)=>({x:ox+c*size,z:oz+r*size});
  const water=new T.MeshStandardMaterial({color:0x3f8fa0,emissive:0x0c3a44,emissiveIntensity:.6,roughness:.3});
  const rock=std(0x4a4640,{roughness:.95});
  reef.forEach((row,r)=>row.forEach((tile,c)=>{
   const {x,z}=at(r,c),y=ground(x,z);
   const m=mesh(scene,G.box,tile==='rock'?rock:water,x,y+(tile==='rock'?.18:.03),z);
   m.scale.set(size*.92,tile==='rock'?.36:.06,size*.92);
   if(tile==='start'){const t=label(scene,'⚓ Старт',{width:220,scale:.8});t.position.set(x,y+.8,z);}
   if(tile==='exit'){const t=label(scene,'⚑ Выход',{width:220,scale:.8});t.position.set(x,y+.8,z);}
  }));
  let onPath=false,lastCell='';
  st.walk=(p)=>{
   const c=round((p.x-ox)/size),r=round((p.z-oz)/size);
   const inside=r>=0&&r<reef.length&&c>=0&&c<reef[0].length&&abs(p.x-ox-c*size)<.47&&abs(p.z-oz-r*size)<.47;
   const tile=inside?reef[r][c]:'';
   const cell=inside?r+':'+c:'';
   if(cell===lastCell)return;lastCell=cell;
   if(!inside){onPath=false;return;}
   if(tile==='start'){onPath=true;audio.fx('blip');return;}
   if(tile==='rock'){
    fx.burst(p.x,ground(p.x,p.z)+.4,p.z,0xcfefff,18,2.4);audio.fx('wrong');fx.shake(.25);
    say('mara','Риф! Лодка разбилась бы. Снова от причала.');
    const s=at(0,0);teleport(s.x,s.z);onPath=true;lastCell='0:0';return;
   }
   if(tile==='exit'){
    if(onPath){st.done=true;solved('reef');}
    else say('mara','Начни от причала, где якорь.');
    return;
   }
   if(!onPath){say('mara','Начни от причала, где якорь.');}
   else fx.burst(p.x,ground(p.x,p.z)+.1,p.z,0x9fe8ff,4,.8);
  };
  st.restore=s=>{st.done=s>st.step;onPath=false;lastCell='';};
  stations.push(st);
 }

 // ── 10. Переговорная труба: три кодовых колеса ─────────────────────────
 {
  const st={key:'lock',step:STATION_STEP.lock,done:false,dials:[0,0,0],items:[]};
  const code=[4,3,2];
  [28.7,30,31.3].forEach((x,i)=>{
   const z=-17.3,y=ground(x,z);
   mesh(scene,G.cyl,std(0x3a3d40,{metalness:.4}),x,y+.45,z).scale.set(.12,.9,.12);
   const wheel=mesh(scene,G.cyl,std(0xc19a4b,{metalness:.5,roughness:.35}),x,y+1.05,z);wheel.scale.set(.32,.12,.32);wheel.rotation.x=PI/2;
   const tag=label(scene,'0',{width:110,scale:.9});tag.position.set(x,y+1.6,z);
   st.items.push({x,z,r:.6,wheel,tag,hint:()=>'Повернуть колесо '+(i+1),act(){
    st.dials[i]=(st.dials[i]+1)%10;wheel.rotation.y+=PI/5;audio.fx('turn');paint();
    if(st.dials.every((v,j)=>v===code[j])){st.done=true;paint();fx.burst(30,y+1.2,z,0xffe3a0,30,3);solved('lock');}
   }});
  });
  function paint(){st.items.forEach((item,i)=>item.tag.set(String(st.dials[i]),st.done?'#bff2a0':'#fff3d0'));}
  st.restore=s=>{st.done=s>st.step;st.dials=st.done?[...code]:[0,0,0];paint();};
  stations.push(st);
 }

 // ── 13. Насосная: баки 5 и 3 литра ─────────────────────────────────────
 {
  const st={key:'pump',step:STATION_STEP.pump,done:false,v:[0,0],items:[]};
  const caps=[5,3],z=-46.6,xs=[-21.4,-17.2];
  const glass=new T.MeshStandardMaterial({color:0xcfe6ea,transparent:true,opacity:.28,roughness:.1,depthWrite:false});
  const waterMat=new T.MeshStandardMaterial({color:0x3f8fa0,emissive:0x0c3a44,emissiveIntensity:.5,roughness:.2});
  const tanks=xs.map((x,i)=>{
   const y=ground(x,z),h=caps[i]*.28;
   const shell=mesh(scene,G.cyl,glass,x,y+h/2+.05,z);shell.scale.set(.42,h,.42);shell.castShadow=false;
   const water=mesh(scene,G.cyl,waterMat,x,y+.05,z);water.scale.set(.38,.001,.38);
   const tag=label(scene,'',{width:260,scale:.9});tag.position.set(x,y+h+.55,z);
   return {x,y,h,water,tag,level:0};
  });
  function paint(){tanks.forEach((t,i)=>t.tag.set((i?'Малый ':'Большой ')+st.v[i]+' / '+caps[i]+' л',st.done&&i===0?'#bff2a0':'#fff3d0'));}
  function check(){paint();if(st.v[0]===4){st.done=true;paint();fx.burst(tanks[0].x,tanks[0].y+1.6,z,0x9fe8ff,30,3);solved('pump');}}
  const pour=(a,b)=>{const n=Math.min(st.v[a],caps[b]-st.v[b]);st.v[a]-=n;st.v[b]+=n;return n;};
  tanks.forEach((t,i)=>st.items.push({x:t.x,z,r:.85,hint:()=>st.v[i]?'Слить бак':'Наполнить бак',act(){
   st.v[i]=st.v[i]?0:caps[i];audio.fx(st.v[i]?'click':'turn');fx.burst(t.x,t.y+.5,z,0x9fe8ff,12,1.6);check();
  }}));
  const vx=[-20,-18.6];
  vx.forEach((x,i)=>{
   const y=ground(x,z);
   mesh(scene,G.cyl,std(0xb5713e,{metalness:.4}),x,y+.5,z).scale.set(.07,1,.07);
   const wheel=mesh(scene,new T.TorusGeometry(.18,.035,8,20),std(0xb3372c),x,y+1.02,z);
   const tag=label(scene,i?'← в большой':'в малый →',{width:260,scale:.85});tag.position.set(x,y+1.5,z);
   st.items.push({x,z,r:.6,hint:()=>i?'Перелить из малого в большой':'Перелить из большого в малый',act(){
    wheel.rotation.z+=PI/2;const n=i?pour(1,0):pour(0,1);audio.fx(n?'turn':'blip');if(!n)say('hero','Переливать нечего.');check();
   }});
  });
  // по бокам — общая труба между баками
  const pipe=mesh(scene,G.cyl,std(0xb5713e,{metalness:.4}),-19.3,ground(-19.3,z)+.28,z);pipe.scale.set(.05,4.2,.05);pipe.rotation.z=PI/2;
  st.update=dt=>{tanks.forEach((t,i)=>{const target=st.v[i]/caps[i]*t.h;t.level+=(target-t.level)*Math.min(1,dt*4);t.water.scale.y=Math.max(.001,t.level);t.water.position.y=t.y+.05+t.level/2;});};
  st.restore=s=>{st.done=s>st.step;st.v=st.done?[4,3]:[0,0];paint();};
  stations.push(st);
 }

 // ── 15. Сигнальная площадка: пять сигналов по порядку ──────────────────
 {
  const names=['Фонарь','Колокол','Флаг','Ракета','Маяк'],icons=['🏮','🔔','🚩','🎆','🗼'];
  const colors=[0xffb347,0xd9c48a,0xd2402e,0x8fd4ff,0xfff2c0];
  const layout=[2,4,0,3,1];   // как стоят слева направо (не по порядку)
  const st={key:'signals',step:STATION_STEP.signals,done:false,seq:[],items:[]};
  const spots=[[17.4,-50.2],[18.7,-49.3],[20.1,-49],[21.5,-49.3],[22.8,-50.2]];
  const lit=[];
  layout.forEach((k,slot)=>{
   const [x,z]=spots[slot],y=ground(x,z);
   mesh(scene,G.cyl,std(0x6d6a64,{roughness:.9}),x,y+.4,z).scale.set(.3,.8,.3);
   const fire=mesh(scene,G.ball,new T.MeshStandardMaterial({color:colors[k],emissive:colors[k],emissiveIntensity:.15}),x,y+.98,z);fire.scale.setScalar(.2);
   const tag=label(scene,icons[k]+' '+names[k],{width:280,scale:.85});tag.position.set(x,y+1.55,z);
   lit[k]=fire;
   st.items.push({x,z,r:.62,hint:()=>'Подать сигнал: '+names[k],act(){
    if(st.seq.includes(k))return;
    st.seq.push(k);fire.material.emissiveIntensity=2.5;audio.fx(k===1?'bell2':'click');fx.burst(x,y+1.1,z,colors[k],14,2);
    if(st.seq.length<5)return;
    if(st.seq.every((v,j)=>v===j)){st.done=true;solved('signals');}
    else{setTimeout(()=>{audio.fx('wrong');say('hero','Не тот порядок. Ещё раз по журналу.');st.seq=[];lit.forEach(f=>f.material.emissiveIntensity=.15);},700);}
   }});
  });
  st.restore=s=>{st.done=s>st.step;st.seq=st.done?[0,1,2,3,4]:[];lit.forEach(f=>f.material.emissiveIntensity=st.done?2.5:.15);};
  stations.push(st);
 }

 // ── 16. Подъёмник: переложить четыре диска (нельзя класть большой на малый) ──
 {
  const posts=sites.liftPosts;
  const st={key:'lift',step:STATION_STEP.lift,done:false,stacks:[[4,3,2,1],[],[]],held:0,items:[]};
  const radius={1:.18,2:.26,3:.34,4:.42},colors={1:0xe0b94a,2:0xb57d20,3:0xc78f25,4:0xd9a52b};
  const disks={};
  for(const n of [1,2,3,4]){const m=mesh(scene,G.cyl,std(colors[n],{metalness:.5,roughness:.4}),0,0,0);m.scale.set(radius[n],.12,radius[n]);disks[n]=m;}
  let player=null;
  function place(){
   st.stacks.forEach((stack,i)=>stack.forEach((n,j)=>{const p=posts[i];disks[n].position.set(p.x,p.y+.07+j*.13,p.z);}));
  }
  const tags=posts.map((p,i)=>{const t=label(scene,['Левая','Средняя','Правая'][i],{width:220,scale:.75});t.position.set(p.x,p.y+1.6,p.z);return t;});
  posts.forEach((p,i)=>st.items.push({x:p.x,z:p.z,r:.5,hint:()=>st.held?'Положить диск':'Взять верхний диск',act(){
   const stack=st.stacks[i];
   if(!st.held){
    if(!stack.length){say('hero','Здесь пусто.');return;}
    st.held=stack.pop();audio.fx('click');
   }else{
    if(stack.length&&stack.at(-1)<st.held){audio.fx('wrong');say('hero','Большой диск на малый не ляжет.');return;}
    stack.push(st.held);st.held=0;audio.fx('turn');place();
    fx.burst(p.x,p.y+.3+stack.length*.13,p.z,0xffe3a0,8,1);
    if(st.stacks[2].length===4){st.done=true;solved('lift');}
   }
  }}));
  st.update=(dt,time,p)=>{player=p;if(st.held){disks[st.held].position.set(p.x,p.y+2.35+sin(time*4)*.05,p.z);}};
  st.restore=s=>{st.done=s>st.step;st.stacks=st.done?[[],[],[4,3,2,1]]:[[4,3,2,1],[],[]];st.held=0;place();};
  stations.push(st);
 }

 const active=(st,step)=>step===st.step&&!st.done&&(!st.ready||st.ready());
 function item(step,p){
  let best=null,bestD=Infinity;
  for(const st of stations){
   if(!active(st,step)&&!(st.key==='tower'&&st.guide))continue;
   for(const it of st.items){
    if(it.when&&!it.when())continue;
    if(!it.when&&st.key==='tower'&&st.guide)continue;
    const d=hypot(it.x-p.x,it.z-p.z);
    if(d<(it.r??.85)&&d<bestD){best=it;bestD=d;}
   }
  }
  return best;
 }
 return {
  update(dt,time,step,p,grounded){
   for(const l of labels)if(l.userData.hidden!==true)l.visible=hypot(l.position.x-p.x,l.position.z-p.z)<11;
   for(const st of stations){
    st.update?.(dt,time,p);
    if(st.walk&&active(st,step))st.walk(p,grounded);
   }
  },
  interact(step,p){const it=item(step,p);if(!it)return false;it.act();return true;},
  hint(step,p){const it=item(step,p);return it?it.hint()||null:null;},
  restore(step){for(const st of stations)st.restore(step);},
  startGuide(){stations.find(s=>s.key==='tower').startGuide();},
  get guiding(){return stations.find(s=>s.key==='tower').guide;}
 };
}

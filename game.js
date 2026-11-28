import {searchSites,appendSearchNotes} from './search.js';
import {evidenceNotebook} from './investigation.js';
import {archiveLock} from './archive-lock.js';
import {fieldbook} from './fieldbook.js';
import {challengePanel} from './challenges.js';
import {northernStops,northPuzzle} from './north.js';
import * as T from './vendor/three.module.min.js';
import {createWorld,character,setAt,height,coast} from './world.js';
import {story,tasks} from './story.js';
import {makeAudio} from './audio.js';
import {recorded} from './voices.js';
import {puzzlePanel} from './puzzles.js';

const $=id=>document.getElementById(id);
const coarse=matchMedia('(any-pointer:coarse)').matches || navigator.maxTouchPoints>0;
const keys=new Set();
const joy={x:0,y:0,pointer:null};
const V=(x,z)=>new T.Vector3(x,0,z);
const spots=[
 {at:V(-6.4,15),label:'Мара',hint:'Поговорить с Марой',scene:'mara'},
 {at:V(-13,1.1),label:'Старый архив',hint:'Осмотреть печать архива',scene:'archiveSeal'},
 {at:V(14,2),label:'Ретранслятор',hint:'Осмотреть ретранслятор',scene:'tune'},
 {at:V(7,-18.8),label:'Маяк',hint:'Подойти к двери',scene:'tower'},
 {at:V(-38,-9.5),label:'Каменные колокола',hint:'Осмотреть колокола',scene:'bells'},
 {at:V(38,-9.5),label:'Восточная станция',hint:'Осмотреть шахматный замок',scene:'mirrors'},
 {at:V(30,-18.5),label:'Переговорная труба',hint:'Осмотреть замок',scene:'lock'}
];
spots.push(...northernStops.map(([x,z,label,scene])=>({at:V(x,z),label,hint:'Осмотреть: '+label,scene})));
const searchSpots=searchSites.map(site=>({at:V(site.x,site.z),site}));
let found=new Set(),waypoint=null;
let world,player,mara,guard,state='cover',step=0,time=0,prev=0,quiet=false,dialogKey='',orbFlight=null,stun=0,guardTarget=0,lock=0,power=false;
let toastUntil=0,coverTime=0,lastDraw=-Infinity,nextFoot=0,nextGull=4;
const audio=makeAudio(recorded);
let cameraMode=0,yaw=.16,yawTarget=yaw,zoom=1,zoomTarget=1;
let tilt=0,tiltTarget=0;
const cameraViews=[['Приключение',14.6,18.5],['Близкий план',10.7,6.6],['С высоты',19.4,31]];
const drags=new Map();
let snapCamera=true;
const path=[V(13.8,5.8),V(17.4,3.3),V(16.2,-2.6),V(10.4,-.9)];
const follow=new T.Vector3(), target=new T.Vector3(), forward=new T.Vector3(), facing=V(0,-1), cameraPosition=new T.Vector3();
const usedButtons=[$('sneak'),$('orb'),$('use')];
const saveKey='lantern-island-chapter1-v1';
let ending='';
const towerScenes=['tower','towerEcho','towerProof','towerChoice'];

function sound(force){
 const on=force??!audio.enabled;
 audio.toggle(on);$('sound').setAttribute('aria-pressed',String(on));
 if(state==='dialog'&&dialogKey)audio.speak(dialogKey,story[dialogKey].text);
}
function cycleCamera(){
 cameraMode=(cameraMode+1)%cameraViews.length;
 tiltTarget=0;
 $('camera').setAttribute('aria-label','Сменить вид камеры. Сейчас: '+cameraViews[cameraMode][0]);
 tell('Камера · '+cameraViews[cameraMode][0]);
}
function checkpoint(){
 try{localStorage.setItem(saveKey,JSON.stringify({step,ending,found:[...found]}));}catch{}
}
function savedGame(){
 try{
  const data=JSON.parse(localStorage.getItem(saveKey));
  if(data&&Number.isInteger(data.step)&&data.step>=1&&data.step<=17)return data;
 }catch{}
 return null;
}
function setGoal(n){
 waypoint=null;
 step=n;$('casebook').hidden=n===0;$('chapter-label').textContent=n>=12?'ГЛАВА V · СЕВЕРНЫЙ БЕРЕГ':n>=8?'ГЛАВА IV · ТРИ СИГНАЛА':n>=6?'ГЛАВА III · ПРОХОД ЧЕРЕЗ РИФ':n===5?'ГЛАВА II · СИГНАЛЬНАЯ СТАНЦИЯ':'ГЛАВА I · ГОЛОС ПОД ВОДОЙ';$('objective').textContent=n<4?'Исчезновение Иво':'Остров последнего света';$('detail').textContent=n===0?'Кто зовёт с рифа?':n===17?'Переправа открыта.':'Сверяй свидетельства в журнале улик.';
}
function tell(text){
 $('toast').textContent=text;toastUntil=time+2.6;
}
function releaseStick(){
 joy.x=joy.y=0;joy.pointer=null;$('stick').firstElementChild.style.transform='';
}
function clearInput(){keys.clear();drags.clear();releaseStick();}
function resume(){
 audio.stopVoice();state='play';dialogKey='';$('overlay').hidden=true;$('dialog').hidden=true;$('cover').hidden=true;
 $('hud').hidden=false;$('touch').hidden=false;$('keyboard').hidden=false;clearInput();
}
function restart(saved=null){
 found=new Set(searchSites.filter(site=>Array.isArray(saved?.found)&&saved.found.includes(site.id)).map(site=>site.id));
 player.resetGait();guard.resetGait();
 setAt(player,-8.2,20.1);player.root.rotation.y=Math.PI;facing.set(0,0,-1);
 setAt(mara,-6.4,15);mara.root.rotation.y=.18;
 setAt(guard,path[0].x,path[0].z);guard.root.rotation.y=-1;
 quiet=false;orbFlight=null;guardTarget=0;stun=0;lock=0;ending=saved?.ending??'';power=ending==='light';
 world.orb.visible=false;$('sneak').setAttribute('aria-pressed','false');$('toast').textContent='';
 if(saved?.step===2)setAt(player,-11.6,1.7);
 if(saved?.step===3)setAt(player,12.9,3.7);
 if(saved?.step===4||saved?.step===5)setAt(player,7,-17);
 if(saved?.step===6)setAt(player,12.9,3.7);
 if(saved?.step===7||saved?.step===8)setAt(player,-8.2,18);
 if(saved?.step>=9&&saved.step<=11){const previous=spots[saved.step-5].at;setAt(player,previous.x,previous.z);}
 if(saved?.step>=12){const previous=spots[saved.step-6].at;setAt(player,previous.x,previous.z);}
 follow.copy(player.root.position);snapCamera=true;setGoal(saved?.step??0);checkpoint();resume();
 if(saved?.step===4&&['light','voice'].includes(ending))show(ending);
 if(saved?.step===7)show('voyage');
 if(saved?.step===11)show('reunion');
 if(saved?.step===17)show('northEnd');
}
function choose(action){
 if(action==='close')resume();
 else if(action==='returnFromBook')resume();
 else if(action==='restart'){restart();show('opening');}
 else if(action==='archiveQuest'){setGoal(1);checkpoint();resume();}
 else if(action==='relayQuest'){setGoal(2);checkpoint();resume();}
 else if(action==='towerQuest'){setGoal(3);checkpoint();resume();}
 else if(action==='light'||action==='voice'){ending=action;power=action==='light';setGoal(4);checkpoint();show(action);audio.fx('ending');}
 else if(action==='level2'){setGoal(5);checkpoint();resume();}
 else if(action==='level3'){setGoal(6);checkpoint();show('chart');audio.fx('ending');}
 else if(action==='finishLevels'){setGoal(7);checkpoint();show('voyage');audio.fx('ending');}
 else if(action==='expeditionStart'){setGoal(8);checkpoint();resume();}
 else if(action==='expeditionEast'){setGoal(9);checkpoint();resume();}
 else if(action==='expeditionNorth'){setGoal(10);checkpoint();resume();}
 else if(action==='expeditionEnd'){setGoal(11);checkpoint();show('reunion');audio.fx('ending');}
 else if(/^north1[2-7]$/.test(action)){
  setGoal(Number(action.slice(5)));checkpoint();
  if(step===17){show('northEnd');audio.fx('ending');}else resume();
 }
 else show(action);
}
function show(key){
 const card=story[key];state='dialog';dialogKey=key;clearInput();
 $('overlay').hidden=false;$('cover').hidden=true;$('dialog').hidden=false;
 $('touch').hidden=true;$('keyboard').hidden=true;
 $('speaker').textContent=card.speaker;$('dialog-title').textContent=card.title;$('line').textContent=card.text;
 const buttons=card.choices.map(([label,action])=>{
  const btn=document.createElement('button');btn.textContent=label;btn.onclick=()=>choose(action);return btn;
 });
 $('choices').replaceChildren(...buttons);
 const puzzle=$('puzzle');puzzle.replaceChildren();puzzle.hidden=!card.puzzle;
 const readingGate=['tune','guideBoats','boatRetry'].includes(key);
 puzzle.hidden=!card.puzzle&&!readingGate&&key!=='archiveSeal'&&key!=='casebook'&&!towerScenes.includes(key);
 if(key==='casebook'||towerScenes.includes(key)){
  evidenceNotebook(puzzle,step);
  if(key==='casebook'){
   addNavigation(puzzle);
   const list=puzzle.firstElementChild;
   if(step===1)appendSearchNotes(list,found);
   if(step>=2&&step<17){
    const lead=document.createElement('p');lead.textContent=tasks[step][1];list.prepend(lead);
   }
  }
 }else if(key==='archiveSeal'){
  if(found.size===searchSites.length)archiveLock(puzzle,()=>show('archive'),searchSites.map(site=>site.text));
  else{
   evidenceNotebook(puzzle,step);
   appendSearchNotes(puzzle.firstElementChild,found);
  }
 }else if(card.puzzle){
  const panel=['lamps','chess','riddles'].includes(card.puzzle)?challengePanel:
   ['jugs','signals','lift'].includes(card.puzzle)?northPuzzle:puzzlePanel;
  const book=fieldbook(card.puzzle,puzzle,()=>choose(card.complete));
  const controls=document.createElement('div');
  puzzle.append(controls);
  panel(card.puzzle,controls,()=>{
   controls.hidden=true;book.review();
  });
 }else if(readingGate){
  const radio=key==='tune';
  const book=fieldbook(radio?'tune':'guideBoats',puzzle,()=>choose(radio?'relay':'voice'));
  $('choices').replaceChildren();
  const back=document.createElement('button');back.textContent='Отойти';back.onclick=resume;
  $('choices').append(back);
  book.review();
 }
 $('replay').hidden=!audio.canSpeak(key);
 audio.speak(key,card.text);
 if(!coarse&&!readingGate)buttons[0]?.focus({preventScroll:true});
}
function addNavigation(container){
 const group=document.createElement('div');
 const options=step===1
  ? [...searchSpots.filter(item=>!found.has(item.site.id)).map(item=>({at:item.at,label:item.site.label})),spots[1]]
  : [spots[step===5?2:step===6||step===7||step===11?0:step>=12?step-5:step>=8?step-4:step===4?3:step]];
 for(const option of options.filter(Boolean)){
  const button=document.createElement('button');button.textContent='Показать путь · '+option.label;
  button.onclick=()=>{waypoint=option;resume();};group.append(button);
 }
 if(waypoint){
  const clear=document.createElement('button');clear.textContent='Убрать указатель';
  clear.onclick=()=>{waypoint=null;resume();};group.append(clear);
 }
 container.append(group);
}
function updateNavigation(){
 const hud=$('waypoint'),hint=$('nearby');
 hud.hidden=true;hint.hidden=true;
 if(state!=='play')return;
 const p=player.root.position;
 const clue=searchSpots.find(item=>distance(item.at,p)<2.25);
 const nearby=clue?.site.label??spots[nearest()]?.hint;
 if(nearby){hint.textContent=(coarse?'Действие · ':'E · ')+nearby;hint.hidden=false;}
 if(!waypoint)return;
 const meters=distance(waypoint.at,p);
 if(meters<1.7){waypoint=null;return;}
 const dx=waypoint.at.x-p.x,dz=waypoint.at.z-p.z;
 const bearing=Math.atan2(forward.x*dz-forward.z*dx,forward.x*dx+forward.z*dz);
 hud.firstElementChild.style.transform='rotate('+bearing+'rad)';
 hud.lastElementChild.textContent=waypoint.label+' · '+Math.round(meters)+' м';
 hud.hidden=false;
}
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
function nearest(){
 return spots.findIndex(s=>distance(s.at,player.root.position)<1.82);
}
function interact(){
 if(state!=='play')return;
 const hidden=searchSpots.find(item=>distance(item.at,player.root.position)<2.25);
 if(hidden){
  found.add(hidden.site.id);checkpoint();show(hidden.site.id);return;
 }
 const spot=nearest();
 if(spot===-1){tell('Здесь ничего не удалось найти.');return;}
 if(step>=5){
  if(step===11&&(spot===0||spot===6))show('northIntro');
  else if(step>=12&&step<=16&&spot===step-5)show(spots[spot].scene);
  else if(step===10&&spot===0)show('lockMara');
  else if(step===10&&spot===3)show('lockTower');
  else if(step>=8&&step<=10&&spot===step-4)show(spots[spot].scene);
  else if(step===7&&spot===0)show('expedition');
  else if(spot===2&&step===5)show('circuit');
  else if(spot===0&&step===6)show('reef');
  else tell(step===7?'Южный маяк ответил на сигнал.':'Здесь пока нет новых сведений.');
  return;
 }
 if(spot>=4){tell('К этой станции стоит вернуться позже.');return;}
 if(spot===0&&step===1){show('casebook');return;}
 if(spot===0&&step>0){tell(step===4?'Мара смотрит, как лодки входят в бухту.':'Мара ждёт новостей у причала.');return;}
 if(spot===1&&step!==1){tell(step===0?'Сначала поговори с Марой.':'Ключ от башни уже у тебя.');return;}
 if(spot===2&&step>2){tell('Ретранслятор работает.');return;}
 if(spot===3&&step===4){show('south');return;}
 show(spot===2&&step<2?'relayEarly':spot===3&&step<3?'towerEarly':spots[spot].scene);audio.fx('dialog');
}
function pass(x,z){
 return coast(x,z)<.949&&!world.blocks.some(b=>Math.hypot(x-b.x,z-b.z)<b.r+.19);
}
function move(actor,dx,dz){
 const {x,z}=actor.root.position;
 const nx=pass(x+dx,z)?x+dx:x;
 const nz=pass(nx,z+dz)?z+dz:z;
 setAt(actor,nx,nz);
 return Math.hypot(nx-x,nz-z);
}
function turn(actor,dx,dz,dt){
 const angle=Math.atan2(dx,dz);
 const change=Math.atan2(Math.sin(angle-actor.root.rotation.y),Math.cos(angle-actor.root.rotation.y));
 actor.root.rotation.y+=change*Math.min(1,dt*13);
}
function cast(){
 if(state!=='play'||orbFlight)return;
 const p=player.root.position;
 world.orb.position.set(p.x+facing.x*.58,p.y+1.03,p.z+facing.z*.58);
 world.orb.visible=true;orbFlight={v:facing.clone(),age:0,back:false};audio.fx('orb');
}
function flight(dt){
 if(!orbFlight)return;
 const o=world.orb.position,p=player.root.position;
 orbFlight.age+=dt;
 if(orbFlight.age>.64)orbFlight.back=true;
 if(orbFlight.back){
  target.set(p.x,p.y+1.04,p.z).sub(o);
  if(target.length()<.31||orbFlight.age>2.6){orbFlight=null;world.orb.visible=false;return;}
  target.normalize();o.addScaledVector(target,dt*15);
 }else{
  o.addScaledVector(orbFlight.v,dt*13);
  o.y=height(o.x,o.z)+1.05+Math.sin(orbFlight.age*5)*.37;
 }
 if(stun<=0&&distance(o,guard.root.position)<.92){
  stun=6;orbFlight.back=true;tell('Сторож оглушён.');audio.fx('stun');
 }
}
function patrol(dt,sneaking){
 if(stun>0){
  stun-=dt;guard.pose(time,0,dt,{stunned:true});
  return;
 }
 const g=guard.root.position,p=player.root.position;
 const see=distance(g,p)<(sneaking?1.42:5.3);
 const dest=see?p:path[guardTarget],dx=dest.x-g.x,dz=dest.z-g.z,d=Math.hypot(dx,dz);
 if(d<.3&&!see)guardTarget=(guardTarget+1)%path.length;
 let travel=0;
 if(d>.05){const speed=see?3.55:1.75;travel=move(guard,dx/d*dt*speed,dz/d*dt*speed);turn(guard,dx,dz,dt);}
 guard.pose(time,travel,dt,{alert:see,look:distance(g,p)<7?player.eye:null});
 if(see&&d<.85&&lock<=0){
  lock=1.2;
  const x=p.x<14?8.7:19,z=4.7;
  setAt(player,x,z);player.resetGait();follow.copy(player.root.position);
  tell('Сторож вытеснил тебя к тропе. Попробуй красться или брось шар.');audio.fx('stun');
 }
}
function update(dt){
 const x=Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft'))+joy.x;
 const y=Number(keys.has('KeyS')||keys.has('ArrowDown'))-Number(keys.has('KeyW')||keys.has('ArrowUp'))+joy.y;
 if(keys.has('KeyQ'))yawTarget-=dt*1.6;
 if(keys.has('KeyR'))yawTarget+=dt*1.6;
 const len=Math.hypot(x,y),sneaking=quiet||keys.has('ShiftLeft')||keys.has('ShiftRight');
 let travel=0;
 if(len>.095){
  const dx=(-forward.z*x-forward.x*y)/len,dz=(forward.x*x-forward.z*y)/len;
  const speed=(sneaking?2.13:4.7)*Math.min(1,len);
  travel=move(player,dx*speed*dt,dz*speed*dt);
  turn(player,dx,dz,dt);facing.set(dx,0,dz);
 }
 poseHeroes(dt,travel,sneaking);
 if(player.stepped&&time>=nextFoot){audio.fx('step');nextFoot=time+.12;}
 if(time>=nextGull){audio.fx('gull');nextGull=time+10+Math.random()*11;}
 audio.shore(T.MathUtils.smoothstep(coast(player.root.position.x,player.root.position.z),.52,.93));
 lock=Math.max(0,lock-dt);flight(dt);patrol(dt,sneaking);
 if(time>toastUntil)$('toast').textContent='';
}
function poseHeroes(dt,travel=0,sneaking=quiet){
 const nearMara=distance(player.root.position,mara.root.position);
 player.pose(time,travel,dt,{sneak:sneaking,look:nearMara<4.5?mara.eye:null});
 mara.pose(time,0,dt,{look:nearMara<7?player.eye:null,talk:state==='dialog'&&nearMara<4.5&&!!dialogKey&&dialogKey!=='pause'});
}
function camera(dt){
 const {cam}=world;
 if(state==='cover'){
  coverTime+=dt;
  const a=.48+Math.sin(coverTime*.16)*.12;
  cam.position.set(37*Math.sin(a)+8,22,32*Math.cos(a)+3);
  cam.lookAt(3,3,-7);
 }else{
  follow.lerp(player.root.position,1-Math.exp(-dt*6));
  const f=snapCamera?1:1-Math.exp(-dt*10),portrait=cam.aspect<1?1.19:1;
  yaw+=(yawTarget-yaw)*f;zoom+=(zoomTarget-zoom)*f;
  tilt+=(tiltTarget-tilt)*f;
  const [,baseDistance,baseHeight]=cameraViews[cameraMode];
  const angle=T.MathUtils.clamp(Math.atan2(baseHeight,baseDistance)+tilt,.28,1.34);
  const radius=Math.hypot(baseDistance,baseHeight)*zoom*portrait;
  const dist=Math.cos(angle)*radius,up=Math.sin(angle)*radius;
  const targetX=follow.x-Math.sin(yaw)*1.8,targetZ=follow.z-Math.cos(yaw)*1.8;
  cam.position.lerp(cameraPosition.set(follow.x+Math.sin(yaw)*dist,follow.y+up,follow.z+Math.cos(yaw)*dist),f);
  cam.lookAt(targetX,follow.y+1.1,targetZ);snapCamera=false;
 }
 cam.getWorldDirection(forward);forward.y=0;forward.normalize();
 world.clearView(state==='cover'?null:player.root.position,dt);
 updateNavigation();
}
function animate(t){
 const dt=Math.min(.1,(t-prev)/1000);prev=t;time+=dt;
 if(state==='play'){
  const slice=1/60;
  let remaining=dt;
  while(remaining>slice){update(slice);remaining-=slice;}
  if(remaining>0)update(remaining);
 }else{poseHeroes(dt);guard.pose(time,0,dt,{stunned:stun>0});}
 camera(dt);
 if(world.accelerated||t-lastDraw>76){world.draw(time,power);lastDraw=t;}
 requestAnimationFrame(animate);
}
function pointer(e){
 const rect=$('stick').getBoundingClientRect(),r=rect.width*.35;
 const x=(e.clientX-rect.left-rect.width*.5)/r,y=(e.clientY-rect.top-rect.height*.5)/r;
 const d=Math.max(1,Math.hypot(x,y));joy.x=x/d;joy.y=y/d;
 $('stick').firstElementChild.style.transform='translate('+joy.x*r+'px,'+joy.y*r+'px)';
}
const stick=$('stick');
stick.addEventListener('pointerdown',e=>{
 if(state!=='play'||joy.pointer!==null)return;
 e.preventDefault();joy.pointer=e.pointerId;stick.setPointerCapture(e.pointerId);pointer(e);
});
stick.addEventListener('pointermove',e=>{if(e.pointerId===joy.pointer)pointer(e);});
for(const event of ['pointerup','pointercancel','lostpointercapture'])stick.addEventListener(event,e=>{if(joy.pointer===e.pointerId)releaseStick();});
addEventListener('blur',clearInput);
addEventListener('keydown',e=>{
 if(e.code==='KeyC'&&state==='play'&&!e.repeat)cycleCamera();
 if(e.code==='Escape'&&!e.repeat){if(state==='play')show('pause');else if(dialogKey==='pause')resume();}
 if(state!=='play')return;
 if(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','ShiftLeft','ShiftRight','KeyE','Space','KeyC','KeyQ','KeyR'].includes(e.code))e.preventDefault();
 keys.add(e.code);
 if(!e.repeat&&e.code==='KeyE')interact();
 if(!e.repeat&&e.code==='Space')cast();
});
addEventListener('keyup',e=>keys.delete(e.code));
$('sneak').onclick=()=>{quiet=!quiet;$('sneak').setAttribute('aria-pressed',String(quiet));};
$('orb').onclick=cast;$('use').onclick=interact;$('sound').onclick=()=>sound();
$('camera').onclick=cycleCamera;
$('casebook').onclick=()=>{if(state==='play'&&step>=1)show('casebook');};
$('replay').onclick=()=>{if(!audio.enabled)sound(true);else audio.speak(dialogKey,story[dialogKey].text);};
const view=$('viewport');
view.addEventListener('pointerdown',e=>{
 if(state!=='play')return;
 view.setPointerCapture(e.pointerId);drags.set(e.pointerId,{x:e.clientX,y:e.clientY});
});
view.addEventListener('pointermove',e=>{
 const old=drags.get(e.pointerId);if(!old)return;
 const other=[...drags].find(([id])=>id!==e.pointerId)?.[1];
 if(other){
  const prev=Math.hypot(old.x-other.x,old.y-other.y),next=Math.hypot(e.clientX-other.x,e.clientY-other.y);
  if(prev>12&&next>12)zoomTarget=T.MathUtils.clamp(zoomTarget*prev/next,.66,1.47);
 }else{
  yawTarget-=(e.clientX-old.x)*.009;
  const [,distance,height]=cameraViews[cameraMode];
  const baseAngle=Math.atan2(height,distance);
  tiltTarget=T.MathUtils.clamp(tiltTarget+(e.clientY-old.y)*.007,.28-baseAngle,1.34-baseAngle);
 }
 old.x=e.clientX;old.y=e.clientY;
});
for(const event of ['pointerup','pointercancel','lostpointercapture'])view.addEventListener(event,e=>drags.delete(e.pointerId));
view.addEventListener('wheel',e=>{
 if(state!=='play')return;
 e.preventDefault();zoomTarget=T.MathUtils.clamp(zoomTarget+Math.sign(e.deltaY)*.095,.66,1.47);
},{passive:false});
$('menu').onclick=()=>{if(state==='play')show('pause');else if(dialogKey==='pause')resume();};
$('start').onclick=()=>{sound(true);const saved=savedGame();restart(saved);if(!saved)show('opening');};
try{
 world=createWorld($('viewport'),coarse);
 player=character(world.scene,[0x4b746b,0xe0ab5e,0xc59271,0x483730],1,'hero');
 mara=character(world.scene,[0x76556a,0xe5d3aa,0xbd8a6b,0xb5a98b],.95,'mara');
 guard=character(world.scene,[0x70504a,0xcea475,0x999381,0x383b36],1.08,'guard');
 setAt(player,-8.2,20.1);player.root.rotation.y=Math.PI;
 setAt(mara,-6.4,15);setAt(guard,13.8,5.8);
 if(coarse){document.body.classList.add('touchscreen');for(const button of usedButtons)button.tabIndex=-1;}
 world.resize();addEventListener('resize',world.resize);
 $('status').textContent=coarse?'Поворот и наклон пальцем · масштаб двумя пальцами':'Поворот мышью или Q / R · масштаб колесом';
 $('start').textContent=savedGame()?'Продолжить главу':'Начать главу';$('start').disabled=false;
 requestAnimationFrame(animate);
}catch(error){
 $('status').textContent='Трёхмерная сцена не загрузилась. Открой эту ссылку в Safari или Chrome с поддержкой WebGL 2.';
 $('start').textContent='Запуск недоступен';console.error(error);
}

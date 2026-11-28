import {searchSites,appendSearchNotes} from './search.js';
import {evidenceNotebook} from './investigation.js';
import {archiveLock} from './archive-lock.js';
import {fieldbook} from './fieldbook.js';
import {challengePanel} from './challenges.js';
import {northernStops,northPuzzle} from './north.js';
import * as T from './vendor/three.module.min.js';
import {createWorld,character,setAt,height,coast,pathDistance} from './world.js';
import {createFx} from './fx.js';
import {createBubbles} from './bubbles.js';
import {createPuzzles} from './worldPuzzles.js';
import {createStations} from './stations.js';
import {createGuardBrain} from './stealth.js';
import {patrols} from './patrols.js';
import {canClimb} from './relief.js';
import {dialogues} from './dialogues.js';
import {story,tasks} from './story.js';
import {makeAudio} from './audio.js';
import {recorded} from './voices.js';
import {puzzlePanel} from './puzzles.js';
import {createIntro} from './intro.js';
import {createInteriors,ITEMS} from './interiors.js';
import {createDayCycle,START_HOUR} from './daycycle.js';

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
 {at:V(38,-9.5),label:'Восточная станция',hint:'Осмотреть станцию',scene:'mirrors'},
 {at:V(30,-18.5),label:'Переговорная труба',hint:'Осмотреть замок',scene:'lock'}
];
spots.push(...northernStops.map(([x,z,label,scene])=>({at:V(x,z),label,hint:'Осмотреть: '+label,scene})));
const searchSpots=searchSites.map(site=>({at:V(site.x,site.z),site}));
let found=new Set(),waypoint=null;
let world,player,mara,guard,state='cover',step=0,time=0,prev=0,quiet=false,dialogKey='',orbFlight=null,stun=0,guardTarget=0,lock=0,power=false;
let toastUntil=0,coverTime=0,lastDraw=-Infinity,nextFoot=0,nextGull=4;
let day,intro,fx,bubbles,puzzles,stations,guards=[],interiors,outsideYaw=0,seen=new Set(),jumpY=0,jumpV=0,jumpQueued=0,navHidden=false,guardSaw=false,maraNear=false,nextCall=0,nextTwinkle=0;
// Реплика в окне разговора показывается по фразам: beats — части текста, typed — сколько букв уже видно.
let beats=[],beat=0,typed=0,talking=false,tailShown=false,puzzleShown=false,storyActor=null;
// Место, над которым говорят надписи, труба и линза: ближайшая точка задания рядом с героем.
const placeSpeaker={eye:new T.Vector3()};
const maraLines=['','Архив на западе. Ищи там журнал!','У ретранслятора сторож. Крадись!','Маяк на севере. Слушай голоса!','Лодки дома. Спасибо, Рен!','Сигнальная станция на востоке.','Подходи, карта прилива у меня!','Подходи, есть новости!','Колокола на западном мысе.','Шахматный замок на востоке.','Код? Спроси меня про лодки.','Север ждёт. Пойдём?'];
const audio=makeAudio(recorded);
let cameraMode=0,yaw=.16,yawTarget=yaw,zoom=1,zoomTarget=1;
let tilt=0,tiltTarget=0;
const cameraViews=[['Приключение',14.6,18.5],['Близкий план',10.7,6.6],['С высоты',19.4,31]];
const drags=new Map();
let snapCamera=true;
const follow=new T.Vector3(), target=new T.Vector3(), forward=new T.Vector3(), facing=V(0,-1), cameraPosition=new T.Vector3();
const usedButtons=[$('sneak'),$('jump'),$('orb'),$('use')];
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
 try{localStorage.setItem(saveKey,JSON.stringify({step,ending,found:[...found],items:[...(interiors?.got??[])],hour:day?Math.round(day.hour*100)/100:undefined}));}catch{}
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
 step=n;$('casebook').hidden=n===0;$('chapter-label').textContent=n>=12?'ГЛАВА V · СЕВЕРНЫЙ БЕРЕГ':n>=8?'ГЛАВА IV · ТРИ СИГНАЛА':n>=6?'ГЛАВА III · ПРОХОД ЧЕРЕЗ РИФ':n===5?'ГЛАВА II · СИГНАЛЬНАЯ СТАНЦИЯ':'ГЛАВА I · ГОЛОС ПОД ВОДОЙ';$('objective').textContent=tasks[n]?.[0]??'Остров последнего света';$('detail').textContent=tasks[n]?.[1]??'';navHidden=false;
}
function tell(text){
 $('toast').textContent=text;toastUntil=time+2.6;
}
function think(text){
 if(bubbles&&player)bubbles.say(player,text);else tell(text);
}
function flash(color=''){
 const el=$('flash');el.className='';void el.offsetWidth;el.className='on '+color;
}
function celebrate(){
 audio.fx('solve');flash();
 const p=player.root.position;fx.burst(p.x,p.y+1.2,p.z,0xffe08a,40,4);
}
// Головоломка в мире решена: праздник, потом следующий шаг сюжета.
function solvedInWorld(kind){
 celebrate();bubbles.say(player,'Получилось!',2);
 const next={tiles:'level3',bells:'expeditionEast',mirrors:'expeditionNorth',relay:'relay',tower:'towerChoice',guide:'voice',reef:'finishLevels',seal:'archive',lock:'expeditionEnd',pump:'north14',signals:'north16',lift:'north17'}[kind];
 setTimeout(()=>{if(state==='play')choose(next);else pendingSolve=next;},1100);
}
let pendingSolve='';
// Короткая реплика в мире: над героем, Марой, сторожем или над предметом (труба, рупор линзы).
const anchors=new Map();
function storySay(who,text,seconds,anchor){
 const p=player.root.position;
 if(who==='hero')return bubbles.say(player,text,seconds);
 if(who==='mara'&&distance(mara.root.position,p)<9)return bubbles.say(mara,text,seconds);
 let actor=anchors.get(anchor??who);
 if(!actor){actor={eye:new T.Vector3()};anchors.set(anchor??who,actor);}
 if(anchor)anchor.getWorldPosition(actor.eye);else actor.eye.set(p.x+facing.x*1.3,p.y+2.3,p.z+facing.z*1.3);
 bubbles.say(actor,text,seconds,'radio',who==='ivo'?'Иво · по трубе':who==='lens'?'Голос линзы':who==='mara'?'Мара':'');
}
function surface(x,z){
 if(z>21&&Math.abs(x+8)<1.5)return 'wood';
 if(coast(x,z)>.88)return 'sand';
 if(pathDistance(x,z)<1.15)return 'stone';
 return 'grass';
}
function releaseStick(){
 joy.x=joy.y=0;joy.pointer=null;$('stick').firstElementChild.style.transform='';
}
function clearInput(){keys.clear();drags.clear();releaseStick();}
function resume(){
 if(pendingSolve){const next=pendingSolve;pendingSolve='';state='play';choose(next);return;}
 audio.stopVoice();state='play';dialogKey='';talking=false;if(storyActor){bubbles.hide(storyActor);storyActor=null;}$('dialog').classList.remove('talk');$('overlay').hidden=true;$('dialog').hidden=true;$('cover').hidden=true;
 $('hud').hidden=false;$('touch').hidden=false;$('keyboard').hidden=false;clearInput();
}
function restart(saved=null){
 found=new Set(searchSites.filter(site=>Array.isArray(saved?.found)&&saved.found.includes(site.id)).map(site=>site.id));
 leaveRoom(true);interiors.restore(Array.isArray(saved?.items)?saved.items:[]);
 day.hour=typeof saved?.hour==='number'?saved.hour:START_HOUR;
 player.resetGait();
 setAt(player,-8.2,20.1);player.root.rotation.y=Math.PI;facing.set(0,0,-1);
 setAt(mara,-6.4,15);mara.root.rotation.y=.18;
 for(const g of guards){g.actor.resetGait();setAt(g.actor,g.path[0].x,g.path[0].z);g.actor.root.rotation.y=-1;g.stun=0;g.brain.reset();}
 quiet=false;orbFlight=null;guardTarget=0;stun=0;lock=0;jumpY=jumpV=jumpQueued=0;guardSaw=maraNear=false;bubbles?.clear();ending=saved?.ending??'';power=ending==='light';
 world.orb.visible=false;$('sneak').setAttribute('aria-pressed','false');$('toast').textContent='';
 if(saved?.step===2)setAt(player,-11.6,1.7);
 if(saved?.step===3)setAt(player,12.9,3.7);
 if(saved?.step===4||saved?.step===5)setAt(player,7,-17);
 if(saved?.step===6)setAt(player,12.9,3.7);
 if(saved?.step===7||saved?.step===8)setAt(player,-8.2,18);
 if(saved?.step>=9&&saved.step<=11){const previous=spots[saved.step-5].at;setAt(player,previous.x,previous.z);}
 if(saved?.step>=12){const previous=spots[saved.step-6].at;setAt(player,previous.x,previous.z);}
 follow.copy(player.root.position);snapCamera=true;setGoal(saved?.step??0);puzzles.restore(step);stations.restore(step);seen.clear();checkpoint();resume();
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
 else if(action==='guideStart'){stations.startGuide();resume();}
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
 const card=story[key];seen.add(key);state='dialog';dialogKey=key;clearInput();
 $('overlay').hidden=false;$('cover').hidden=true;$('dialog').hidden=false;
 $('touch').hidden=true;$('keyboard').hidden=true;
 $('speaker').textContent=card.speaker;$('dialog-title').textContent=card.title;
 // Разговоры идут короткими фразами в полосе внизу; головоломки и журнал остаются в большом окне.
 talking=!card.puzzle&&!['casebook','pause'].includes(key);
 $('dialog').classList.toggle('talk',talking);
 // В разговоре фразы идут облачками над говорящим; в окне остаются только кнопки ответов.
 beats=talking?(dialogues[key]??beatsOf(card.text).map(text=>['note',text])):[['',card.text]];
 beat=0;typed=talking?0:Infinity;tailShown=false;
 if(storyActor){bubbles.hide(storyActor);storyActor=null;}
 const buttons=card.choices.map(([label,action])=>{
  const btn=document.createElement('button');btn.textContent=label;btn.onclick=()=>choose(action);return btn;
 });
 $('choices').replaceChildren(...buttons);
 const puzzle=$('puzzle');puzzle.replaceChildren();puzzle.hidden=!card.puzzle;
 puzzle.hidden=!card.puzzle&&key!=='archiveSeal'&&key!=='casebook'&&!towerScenes.includes(key);
 puzzleShown=!puzzle.hidden;
 if(key==='casebook'||towerScenes.includes(key)){
  evidenceNotebook(puzzle,step);
  if(key==='casebook'){
   addNavigation(puzzle);
   const list=puzzle.firstElementChild;
   if(step===1)appendSearchNotes(list,found);
   if(step>=2&&step<17){
    const lead=document.createElement('p');lead.textContent=tasks[step][1];list.prepend(lead);
   }
   appendFinds(list);
  }
 }else if(key==='archiveSeal'){
  // Печать открывается дисками у двери (stations.js); здесь только записки, если найдены не все.
  if(found.size<searchSites.length){
   evidenceNotebook(puzzle,step);
   appendSearchNotes(puzzle.firstElementChild,found);
  }else{puzzle.hidden=true;puzzleShown=false;}
 }else if(card.puzzle){
  const panel=['lamps','chess','riddles'].includes(card.puzzle)?challengePanel:
   ['jugs','signals','lift'].includes(card.puzzle)?northPuzzle:puzzlePanel;
  // Записи из полевой книжки остаются свёрнутой подсказкой; после решения сразу идём дальше.
  fieldbook(card.puzzle,puzzle,()=>{});
  const controls=document.createElement('div');
  puzzle.prepend(controls);
  panel(card.puzzle,controls,()=>{celebrate();choose(card.complete);});
 }
 $('replay').hidden=!audio.canSpeak(key);
 audio.speak(key,card.text);
 renderBeat();
}
// Делит текст на фразы по 1–2 предложения, чтобы читать их по одной.
function beatsOf(text){
 const parts=text.match(/[^.!?…]+(?:[.!?…]+[»"]?|$)\s*/g)??[text];
 const out=[];let current='';
 for(const part of parts){
  if(current&&(current+part).length>115){
   // если фраза оборвалась внутри цитаты, закрываем кавычки и открываем их в следующей части
   const open=(current.match(/«/g)?.length??0)>(current.match(/»/g)?.length??0);
   out.push(current.trim()+(open?'»':''));current=open?'«':'';
  }
  current+=part;
 }
 if(current.trim())out.push(current.trim());
 return out.length?out:[text];
}
const speakerNames={ivo:'Иво · по трубе',lens:'Голос линзы',mara:'',hero:'',guard:''};
function speakerFor(who){
 const p=player.root.position;
 if(who==='hero')return {actor:player};
 const watcher=nearestGuard(p);
 if(who==='guard'&&watcher&&distance(watcher.actor.root.position,p)<9)return {actor:watcher.actor};
 if(who==='mara'&&distance(mara.root.position,p)<9)return {actor:mara};
 // говорящий далеко или это надпись: облачко над местом действия рядом с героем
 const near=[...searchSpots.map(item=>item.at),...spots.map(item=>item.at)].filter(at=>distance(at,p)<3.2)
  .sort((a,b)=>distance(a,p)-distance(b,p))[0];
 if(near)placeSpeaker.eye.set(near.x,height(near.x,near.z)+2.2,near.z);
 else placeSpeaker.eye.set(p.x+facing.x*1.4,p.y+2.4,p.z+facing.z*1.4);
 return {actor:placeSpeaker,name:who==='mara'?'Мара':speakerNames[who]??''};
}
function renderBeat(){
 const last=beat>=beats.length-1,[who,text='']=beats[beat]??[];
 const done=typed>=text.length,shown=done?text:text.slice(0,Math.floor(typed));
 $('line').textContent=talking?'':shown;
 if(talking){
  const {actor,name}=speakerFor(who);
  const kind='story '+(who==='note'?'note':who==='ivo'||who==='lens'?'radio':'');
  if(actor!==storyActor||typed===0){if(storyActor&&storyActor!==actor)bubbles.hide(storyActor);storyActor=actor;bubbles.say(actor,shown||'…',3600,kind,name);}
  else bubbles.text(actor,shown);
 }
 $('more').hidden=!talking||last||!done;
 $('beat-count').textContent=talking&&beats.length>1?(beat+1)+' / '+beats.length:'';
 const showTail=last&&done;
 $('choices').hidden=!showTail;$('puzzle').hidden=!(puzzleShown&&showTail);
 if(showTail&&!tailShown){
  tailShown=true;
  if(!coarse)$('choices').querySelector('button')?.focus({preventScroll:true});
 }
}
function advance(){
 if(state!=='dialog'||!talking)return false;
 const text=beats[beat]?.[1]??'';
 if(typed<text.length){typed=Infinity;renderBeat();return true;}
 if(beat<beats.length-1){beat++;typed=0;audio.fx('blip');renderBeat();return true;}
 return false;
}
function addNavigation(container){
 const group=document.createElement('div');
 const options=step===1
  ? [...searchSpots.filter(item=>!found.has(item.site.id)).map(item=>({at:item.at,label:item.site.label})),spots[1]]
  : [goalSpot()];
 for(const option of options.filter(Boolean)){
  const button=document.createElement('button');button.textContent='Показать путь · '+option.label;
  button.onclick=()=>{waypoint=option;resume();};group.append(button);
 }
 if(waypoint||!navHidden){
  const clear=document.createElement('button');clear.textContent='Убрать указатель';
  clear.onclick=()=>{waypoint=null;navHidden=true;resume();};group.append(clear);
 }
 container.append(group);
}
// Куда идти сейчас: ближайшая ненайденная улика в главе с архивом, иначе место задания.
function goalSpot(){
 const p=player.root.position;
 if(step===1){
  const left=searchSpots.filter(item=>!found.has(item.site.id));
  if(left.length){
   const next=left.reduce((a,b)=>distance(a.at,p)<distance(b.at,p)?a:b);
   return {at:next.at,label:next.site.label};
  }
  return spots[1];
 }
 return spots[step===0?0:step===5?2:step===6||step===7||step===11?0:step>=12?step-5:step>=8?step-4:step===4?3:step]??null;
}
function currentGoal(){return waypoint??(navHidden?null:goalSpot());}
function updateNavigation(){
 const hud=$('waypoint'),hint=$('nearby');
 hud.hidden=true;hint.hidden=true;
 if(state!=='play'){fx.guide(time,player.root.position,null);return;}
 const p=player.root.position;
 if(interiors.room){
  const inside=interiors.hint(p,step);
  if(inside){hint.textContent=(coarse?'Действие · ':'E · ')+inside;hint.hidden=false;}
  fx.guide(time,p,null);return;
 }
 const clue=searchSpots.find(item=>distance(item.at,p)<2.25);
 const spot=nearest(),busy=spot!==-1&&typeof spotAction(spot)==='function';
 const nearby=clue?.site.label??puzzles.hint(step,p)??stations.hint(step,p)??(step===5&&spot===2&&seen.has('circuit')?'Сбросить плиты':busy?spots[spot].hint:interiors.hint(p,step)??spots[spot]?.hint);
 if(nearby){hint.textContent=(coarse?'Действие · ':'E · ')+nearby;hint.hidden=false;}
 const goal=currentGoal();
 fx.guide(time,p,goal?.at??null);
 if(!goal)return;
 const meters=distance(goal.at,p);
 if(meters<1.7){if(waypoint)waypoint=null;return;}
 const dx=goal.at.x-p.x,dz=goal.at.z-p.z;
 const bearing=Math.atan2(forward.x*dz-forward.z*dx,forward.x*dx+forward.z*dz);
 hud.firstElementChild.style.transform='rotate('+bearing+'rad)';
 hud.lastElementChild.textContent=goal.label+' · '+Math.round(meters)+' м';
 hud.hidden=false;
}
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
function nearest(){
 return spots.findIndex(s=>distance(s.at,player.root.position)<1.82);
}
function interact(){
 if(state!=='play')return;
 if(interiors.room){
  const near=interiors.use(player.root.position);
  if(!near)think(['Тут ничего нет.','Хм, пусто.'][Math.floor(Math.random()*2)]);
  else if(near.kind==='exit')leaveRoom();
  else if(near.kind==='item')pickUp(near.item);
  else think(near.text);
  return;
 }
 const hidden=searchSpots.find(item=>distance(item.at,player.root.position)<2.25);
 if(hidden){
  const fresh=!found.has(hidden.site.id);
  found.add(hidden.site.id);checkpoint();
  if(fresh){audio.fx('find');flash();fx.burst(hidden.at.x,height(hidden.at.x,hidden.at.z)+.6,hidden.at.z,0xffe7a0,36,3.6);}
  show(hidden.site.id);return;
 }
 if(puzzles.interact(step,player.root.position))return;
 if(stations.interact(step,player.root.position))return;
 const spot=nearest();
 const action=spot===-1?null:spotAction(spot);
 if(typeof action==='function'){action();return;}
 // У места задания сейчас нет нового: если рядом дверь, заходим в здание.
 const door=interiors.doorNear(player.root.position);
 if(door){enterRoom(door);return;}
 if(action){think(action.idle);return;}
 think(['Тут пусто…','Ничего интересного.','Хм, не здесь.'][Math.floor(Math.random()*3)]);
}
// Что сделать у места задания на текущем шаге: функция (сцена) или {idle:'реплика'}, если нового нет.
function spotAction(spot){
 if(step>=5){
  if(step===11&&(spot===0||spot===6))return ()=>show('northIntro');
  if(step>=12&&step<=16&&spot===step-5)return ()=>show(spots[spot].scene);
  if(step===10&&spot===0)return ()=>show('lockMara');
  if(step===10&&spot===3)return ()=>show('lockTower');
  if(step>=8&&step<=10&&spot===step-4)return ()=>show(spots[spot].scene);
  if(step===7&&spot===0)return ()=>show('expedition');
  if(spot===2&&step===5)return ()=>{if(seen.has('circuit'))puzzles.resetTiles(player.root.position);else show('circuit');};
  if(spot===0&&step===6)return ()=>show('reef');
  return {idle:step===7?'Южный маяк ответил на сигнал.':'Здесь пока нет новых сведений.'};
 }
 if(spot>=4)return {idle:'К этой станции стоит вернуться позже.'};
 if(spot===0&&step===1)return ()=>show('casebook');
 if(spot===0&&step>0)return {idle:step===4?'Мара смотрит, как лодки входят в бухту.':'Мара ждёт новостей у причала.'};
 if(spot===1&&step!==1)return {idle:step===0?'Сначала поговори с Марой.':'Ключ от башни уже у тебя.'};
 if(spot===2&&step>2)return {idle:'Ретранслятор работает.'};
 if(spot===3&&step===4)return ()=>show('south');
 return ()=>{show(spot===2&&step<2?'relayEarly':spot===3&&step<3?'towerEarly':spots[spot].scene);audio.fx('dialog');};
}
// ── Дома и здания ────────────────────────────────────────────────────
const fadeEl=document.createElement('div');
fadeEl.style.cssText='position:fixed;inset:0;background:#0b0806;opacity:0;pointer-events:none;z-index:3';
document.body.append(fadeEl);
function fadeIn(){
 fadeEl.style.transition='none';fadeEl.style.opacity='1';void fadeEl.offsetWidth;
 fadeEl.style.transition='opacity .55s ease-out';fadeEl.style.opacity='0';
}
function placeHero(at){
 player.root.position.set(at.x,at.y??height(at.x,at.z),at.z);player.root.rotation.y=at.ry;
 facing.set(Math.sin(at.ry),0,Math.cos(at.ry));player.resetGait();
 jumpY=jumpV=jumpQueued=0;orbFlight=null;world.orb.visible=false;
 follow.copy(player.root.position);snapCamera=true;clearInput();
}
function enterRoom(door){
 if(!door.open(step)){think(door.locked);audio.fx('wrong');return;}
 outsideYaw=yawTarget;
 const at=interiors.enter(door);
 player.ground=()=>at.y;
 placeHero(at);yaw=yawTarget=0;tilt=tiltTarget=0;
 fadeIn();audio.fx('door');bubbles.say(player,door.label,2.2);
}
function leaveRoom(silent=false){
 if(!interiors.room)return;
 const at=interiors.exit();player.ground=null;
 if(silent||!at)return;
 placeHero(at);yaw=yawTarget=outsideYaw;
 fadeIn();audio.fx('door');
}
const perk=kind=>[...interiors.got].some(id=>ITEMS[id].perk===kind);
function pickUp(item){
 const info=ITEMS[item.id];
 interiors.take(item.id);checkpoint();
 const at=item.g.getWorldPosition(new T.Vector3());
 audio.fx('find');flash();fx.burst(at.x,at.y+.2,at.z,0xffe7a0,30,2.6);
 bubbles.say(player,info.name+'!',2.4);
 tell(info.text+' · Находки: '+interiors.got.size+' из '+Object.keys(ITEMS).length);toastUntil=time+4;
}
function appendFinds(list){
 const card=document.createElement('details'),title=document.createElement('summary'),copy=document.createElement('p');
 const all=Object.keys(ITEMS),have=all.filter(id=>interiors.got.has(id));
 title.textContent='Находки в домах · '+have.length+' из '+all.length;
 copy.textContent=have.length?have.map(id=>ITEMS[id].name+': '+ITEMS[id].text).join(' '):'Загляни в дома: двери открываются клавишей E.';
 card.append(title,copy);list.append(card);
}
function pass(x,z,actor=player){
 if(actor===player&&interiors.room)return interiors.pass(x,z);
 return coast(x,z)<.949&&!world.blocks.some(b=>Math.hypot(x-b.x,z-b.z)<b.r+.19);
}
// Шаг возможен, если там суша без препятствий и склон не слишком крут для подъёма (уступы-обрывы).
function step2(x,z,nx,nz,actor=player){
 return pass(nx,nz,actor)&&(actor===player&&interiors.room||canClimb(height,x,z,nx,nz));
}
function move(actor,dx,dz){
 const {x,z}=actor.root.position;
 const nx=step2(x,z,x+dx,z,actor)?x+dx:x;
 const nz=step2(nx,z,nx,z+dz,actor)?z+dz:z;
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
 if(interiors.room){think('Тут тесно для шара.');return;}
 const p=player.root.position;
 world.orb.position.set(p.x+facing.x*.58,p.y+1.03,p.z+facing.z*.58);
 const aim=puzzles.aim(p,facing);
 if(aim){facing.copy(aim);player.root.rotation.y=Math.atan2(aim.x,aim.z);world.orb.position.set(p.x+aim.x*.58,p.y+1.03,p.z+aim.z*.58);}
 world.orb.visible=true;orbFlight={v:facing.clone(),age:0,back:false};audio.fx('orb');
}
function flight(dt){
 if(!orbFlight)return;
 const o=world.orb.position,p=player.root.position;
 orbFlight.age+=dt;
 if(orbFlight.age>(perk('orb')?.95:.64)&&!orbFlight.back){
  // шар развернулся в воздухе и звякнул: сторож услышит и пойдёт проверить
  orbFlight.back=true;for(const g of guards)g.brain.noise(o.x,o.z,9);fx.burst(o.x,o.y,o.z,0x9dffe0,8,1.4);
 }
 if(orbFlight.back){
  target.set(p.x,p.y+1.04,p.z).sub(o);
  if(target.length()<.31||orbFlight.age>2.6){orbFlight=null;world.orb.visible=false;return;}
  target.normalize();o.addScaledVector(target,dt*15);
 }else{
  o.addScaledVector(orbFlight.v,dt*13);
  o.y=height(o.x,o.z)+1.05+Math.sin(orbFlight.age*5)*.37;
 }
 if(!orbFlight.back){
  const ring=puzzles.orb(step,o,time);
  if(ring.lift!==null)o.y+=(ring.lift-o.y)*ring.k;
  if(ring.hit)orbFlight.back=true;
 }
 fx.spark(o);
 for(const guard of guards){
  if(guard.stun>0||distance(o,guard.actor.root.position)>=.92)continue;
  guard.stun=6;orbFlight.back=true;audio.fx('stun');fx.shake(.55);
  const g=guard.actor.root.position;fx.burst(g.x,g.y+1.4,g.z,0x9dffe0,34,3.4);
  bubbles.say(guard.actor,'Ох… звёздочки…',2.4);break;
 }
}
function nearestGuard(p){
 let best=null,d=Infinity;
 for(const g of guards){const k=distance(g.actor.root.position,p);if(k<d){d=k;best=g;}}
 return best;
}
const alarm={chase:4,search:3,investigate:3,suspicious:2,patrol:1,stunned:0};
// Стражники: рядом с героем думают и ходят, далёкие «засыпают» (не тратят кадр).
function patrol(dt,sneaking,running){
 const p=player.root.position;
 // Внутри дома стражники героя не видят и не слышат: погоня сбрасывается, посты «спят».
 const inside=Boolean(interiors.room);
 const cover=!inside&&guards.some(g=>g.brain.bushAt(p));
 let worst=null;
 for(const guard of guards){
  const g=guard.actor.root.position,dist=inside?Infinity:distance(g,p);
  if(inside&&guard.brain.mode!=='patrol')guard.brain.reset();
  if(dist>30&&(inside||guard.brain.mode!=='chase')){guard.brain.sleep();guard.actor.root.visible=false;continue;}
  guard.actor.root.visible=true;
  // тень отбрасывают только стражники рядом с героем: так много постов не тормозит кадр
  const shade=dist<20;
  if(guard.shade!==shade){guard.shade=shade;guard.actor.root.traverse(o=>{if(o.isMesh)o.castShadow=shade;});}
  if(guard.stun>0){
   guard.stun-=dt;
   if(guard.stun>0&&Math.random()<dt*7){const a=time*4;fx.spark({x:g.x+Math.cos(a)*.35,y:g.y+2.05,z:g.z+Math.sin(a)*.35},0xfff0a0);}
  }
  const seen=guard.brain.update(dt,time,p,{sneaking,running,stunned:guard.stun>0,eye:player.eye,cover});
  seen.far=dist;seen.guard=guard;
  if(dist<16&&(!worst||(alarm[seen.mode]??1)+(seen.suspicion>.05?.5:0)>(alarm[worst.mode]??1)+(worst.suspicion>.05?.5:0)||seen.hidden&&!worst.hidden))worst=seen;
  if(seen.caught&&lock<=0){
   lock=1.2;
   const [x,z]=guard.def.exits.reduce((a,b)=>Math.hypot(a[0]-p.x,a[1]-p.z)<Math.hypot(b[0]-p.x,b[1]-p.z)?a:b);
   setAt(player,x,z);player.resetGait();follow.copy(player.root.position);
   tell('Стражник поймал тебя. Прячься в траве, крадись или брось шар, чтобы отвлечь.');audio.fx('stun');fx.shake(.4);
   bubbles.say(guard.actor,guard.def.caught,2.2,'shout');
  }
 }
 const status=$('stealth'),seen=worst;
 const label=!seen?'':seen.hidden?'🌾 В укрытии':seen.mode==='chase'?'❗ Погоня! Беги или спрячься':seen.mode==='search'||seen.mode==='investigate'?'❓ Стражник ищет':seen.suspicion>.05?'👁 Стражник что-то заметил':'';
 status.textContent=label;status.hidden=!label;
 status.dataset.mode=seen?(seen.hidden?'hidden':seen.mode):'';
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
  const speed=(sneaking?(perk('sneak')?2.9:2.13):(perk('run')?5.5:4.7))*Math.min(1,len);
  travel=move(player,dx*speed*dt,dz*speed*dt);
  turn(player,dx,dz,dt);facing.set(dx,0,dz);
 }
 const p=player.root.position;
 jumpQueued=Math.max(0,jumpQueued-dt);
 if(jumpQueued>0&&jumpY<=0){
  jumpQueued=0;jumpV=perk('jump')?7:5.6;audio.fx('jump');if(!interiors.room)fx.dust(p.x,p.z,surface(p.x,p.z),.8);
 }
 if(jumpY>0||jumpV>0){
  jumpV-=17*dt;jumpY+=jumpV*dt;
  if(jumpY<=0){
   jumpY=0;const ground=interiors.room?interiors.floorSound():surface(p.x,p.z);
   if(!interiors.room)fx.land(p.x,p.z,ground);audio.fx('land');fx.shake(.16);jumpV=0;
  }
 }
 const indoors=Boolean(interiors.room);
 p.y=(indoors?interiors.floor():height(p.x,p.z))+jumpY;
 if(!indoors){puzzles.update(dt,time,step,p,jumpY<=0);stations.update(dt,time,step,p,jumpY<=0);}
 poseHeroes(dt,travel,sneaking);
 if(player.stepped&&time>=nextFoot){
  const ground=indoors?interiors.floorSound():surface(p.x,p.z);audio.fx(ground);nextFoot=time+.12;
  if(indoors){}
  else if(!sneaking&&travel/dt>3.2)fx.dust(p.x,p.z,ground,1);
  else if(ground==='sand')fx.dust(p.x,p.z,ground,.5);
 }
 ambient(dt);
 if(time>=nextGull){audio.fx('gull');nextGull=time+10+Math.random()*11;}
 audio.shore(indoors?0:T.MathUtils.smoothstep(coast(player.root.position.x,player.root.position.z),.52,.93));
 lock=Math.max(0,lock-dt);flight(dt);patrol(dt,sneaking,!sneaking&&travel/dt>3.2&&jumpY<=0);
 if(time>toastUntil)$('toast').textContent='';
}
// Живой фон: Мара зовёт и подсказывает, над ненайденными уликами мерцают искры.
function ambient(dt){
 const p=player.root.position,d=distance(p,mara.root.position);
 if(step===0&&d>3.5&&d<18&&time>nextCall){bubbles.say(mara,'Рен! Сюда, скорее!',2.6,'shout');nextCall=time+7;}
 if(d<4.2&&!maraNear){maraNear=true;if(step>0&&maraLines[step])bubbles.say(mara,maraLines[step],3);}
 if(d>6.5)maraNear=false;
 if(time>nextTwinkle){
  nextTwinkle=time+.09;
  for(const item of searchSpots)if(!found.has(item.site.id)&&distance(item.at,p)<22)fx.twinkle(item.at.x,item.at.z);
 }
}
function poseHeroes(dt,travel=0,sneaking=quiet){
 const nearMara=distance(player.root.position,mara.root.position);
 player.pose(time,travel,dt,{sneak:sneaking,look:nearMara<4.5?mara.eye:null});
 mara.pose(time,0,dt,{look:nearMara<7?player.eye:null,talk:state==='dialog'&&nearMara<4.5&&!!dialogKey&&dialogKey!=='pause'});
}
function camera(dt){
 const {cam}=world;
 fx.unshake(cam);
 if(state==='intro'){world.clearView(null,dt);bubbles.update();return;}
 if(state==='cover'){
  coverTime+=dt;
  const a=.48+Math.sin(coverTime*.16)*.12;
  cam.position.set(37*Math.sin(a)+8,22,32*Math.cos(a)+3);
  cam.lookAt(3,13,-7);
 }else{
  follow.lerp(player.root.position,1-Math.exp(-dt*6));
  const f=snapCamera?1:1-Math.exp(-dt*10),portrait=cam.aspect<1?1.19:1;
  yaw+=(yawTarget-yaw)*f;zoom+=(zoomTarget-zoom)*f;
  tilt+=(tiltTarget-tilt)*f;
  // В доме камера ближе и круче смотрит сверху.
  const [,baseDistance,baseHeight]=interiors.room?['',6.4,8.6]:cameraViews[cameraMode];
  const angle=T.MathUtils.clamp(Math.atan2(baseHeight,baseDistance)+tilt,.1,1.34);
  const radius=Math.hypot(baseDistance,baseHeight)*zoom*portrait;
  const dist=Math.cos(angle)*radius,up=Math.sin(angle)*radius;
  const targetX=follow.x-Math.sin(yaw)*1.8,targetZ=follow.z-Math.cos(yaw)*1.8;
  cam.position.lerp(cameraPosition.set(follow.x+Math.sin(yaw)*dist,follow.y+up,follow.z+Math.cos(yaw)*dist),f);
  cam.lookAt(targetX,follow.y+1.1,targetZ);snapCamera=false;
  fx.applyShake(cam,dt);
 }
 cam.getWorldDirection(forward);forward.y=0;forward.normalize();
 world.clearView(state==='cover'||interiors.room?null:player.root.position,dt);
 interiors.update(dt,time,cam,player,step);
 updateNavigation();
 bubbles.update();
}
// Часы в углу: солнце днём, луна ночью.
let clockText='';
function updateClock(){
 if(!day?.enabled)return;
 const text=(day.night>.5?'☾ ':'☀ ')+day.clock();
 if(text!==clockText){clockText=text;const el=$('clock');el.textContent=text;el.hidden=false;}
}
function animate(t){
 const dt=Math.min(.1,(t-prev)/1000);prev=t;time+=dt;
 if(state==='play'){
  const slice=1/60;
  let remaining=dt;
  while(remaining>slice){update(slice);remaining-=slice;}
  if(remaining>0)update(remaining);
 }else if(state==='intro'){intro.update(dt,time);for(const g of guards)if(g.actor.root.visible)g.actor.pose(time,0,dt,{});}
 else{poseHeroes(dt);for(const g of guards)if(g.actor.root.visible)g.actor.pose(time,0,dt,{stunned:g.stun>0});}
 if(state==='dialog'&&talking&&typed<(beats[beat]?.[1]?.length??0)){typed+=dt*48;renderBeat();}
 fx.update(dt);
 camera(dt);
 day.update(dt,time,state==='intro'?'intro':state==='cover'?'cover':interiors.room?'room':state==='play'?'play':'still');
 updateClock(time);
 if(world.accelerated||t-lastDraw>76){world.draw(time,state==='intro'?intro.beam:power,state==='intro'&&intro.dark);lastDraw=t;}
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
 if(state==='dialog'&&talking&&!e.repeat&&['Space','Enter','KeyE'].includes(e.code)){
  const onButton=document.activeElement?.closest?.('#choices,#puzzle');
  if(!onButton&&advance()){e.preventDefault();return;}
 }
 if(state==='intro'){if(['Escape','Enter'].includes(e.code)&&!e.repeat){e.preventDefault();intro.skip();}return;}
 if(e.code==='KeyC'&&state==='play'&&!e.repeat)cycleCamera();
 if(e.code==='Escape'&&!e.repeat){if(state==='play')show('pause');else if(dialogKey==='pause')resume();}
 if(state!=='play')return;
 if(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','ShiftLeft','ShiftRight','KeyE','Space','KeyF','KeyC','KeyQ','KeyR'].includes(e.code))e.preventDefault();
 keys.add(e.code);
 if(!e.repeat&&e.code==='KeyE')interact();
 if(!e.repeat&&e.code==='Space')jumpQueued=.15;
 if(!e.repeat&&e.code==='KeyF')cast();
});
addEventListener('keyup',e=>keys.delete(e.code));
$('sneak').onclick=()=>{quiet=!quiet;$('sneak').setAttribute('aria-pressed',String(quiet));};
$('orb').onclick=cast;$('jump').onclick=()=>{if(state==='play')jumpQueued=.15;};
$('dialog').addEventListener('click',e=>{if(!e.target.closest('button,summary,details,a'))advance();});
$('viewport').addEventListener('click',()=>{if(state==='dialog'&&talking)advance();});$('use').onclick=interact;$('sound').onclick=()=>sound();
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
  tiltTarget=T.MathUtils.clamp(tiltTarget+(e.clientY-old.y)*.007,.1-baseAngle,1.34-baseAngle);
 }
 old.x=e.clientX;old.y=e.clientY;
});
for(const event of ['pointerup','pointercancel','lostpointercapture'])view.addEventListener(event,e=>drags.delete(e.pointerId));
view.addEventListener('wheel',e=>{
 if(state!=='play')return;
 e.preventDefault();zoomTarget=T.MathUtils.clamp(zoomTarget+Math.sign(e.deltaY)*.095,.66,1.47);
},{passive:false});
$('menu').onclick=()=>{if(state==='play')show('pause');else if(dialogKey==='pause')resume();};
function begin(){const saved=savedGame();restart(saved);if(!saved)show('opening');}
// Пролог: при новой игре показывается сам, с заставки его можно пересмотреть.
function prologue(){
 state='intro';clearInput();day.restoreBase();
 for(const id of ['overlay','hud','touch','keyboard','toast'])$(id).hidden=true;
 intro.play(()=>{$('toast').hidden=false;begin();});
}
$('start').onclick=()=>{sound(true);if(savedGame())begin();else prologue();};
$('prologue').onclick=()=>{sound(true);prologue();};
$('intro-skip').onclick=()=>intro?.skip();
try{
 world=createWorld($('viewport'),coarse);
 fx=createFx(world.scene);bubbles=createBubbles($('bubbles'),world.cam);
 puzzles=createPuzzles(world.scene,world.sites,{fx,audio,solved:solvedInWorld,say:(text,who)=>bubbles.say(who??player,text)});
 stations=createStations(world.scene,world.sites,{fx,audio,solved:solvedInWorld,say:storySay,
  teleport:(x,z)=>{setAt(player,x,z);player.resetGait();},seen:{foundAll:()=>found.size===searchSites.length}});
 player=character(world.scene,[0x4b746b,0xe0ab5e,0xc59271,0x483730],1,'hero');
 mara=character(world.scene,[0x76556a,0xe5d3aa,0xbd8a6b,0xb5a98b],.95,'mara');
 // Стражники на дорогах между заданиями: маршруты и укрытия в patrols.js.
 guards=patrols.map(def=>{
  const actor=character(world.scene,def.colors,1.08,'guard'),path=def.path.map(([x,z])=>V(x,z));
  setAt(actor,path[0].x,path[0].z);
  const brain=createGuardBrain(world.scene,{guard:actor,path,hideouts:def.hideouts,blocks:world.blocks,move,turn,fx,audio,say:(text,kind)=>bubbles.say(actor,text,2.2,kind)});
  return {def,actor,path,brain,stun:0};
 });
 guard=guards[0].actor;
 setAt(player,-8.2,20.1);player.root.rotation.y=Math.PI;
 setAt(mara,-6.4,15);
 interiors=createInteriors(world,{height,outsidePass:(x,z)=>pass(x,z,null)});
 // Небо, солнце, облака и смена суток: см. daycycle.js.
 day=createDayCycle(world);
 intro=createIntro({world,player,mara,bubbles,audio,ui:{
  show(){$('intro').hidden=false;$('intro').classList.remove('titled');this.subtitle('');},
  hide(){$('intro').hidden=true;},
  subtitle(text){const el=$('intro-sub');el.classList.toggle('on',!!text);if(text)el.textContent=text;},
  title(on){$('intro').classList.toggle('titled',on);}
 }});
 // Для автотестов: ?debug открывает доступ к телепорту и действиям.
 if(new URLSearchParams(location.search).has('debug'))window.__game={
  go(x,z){setAt(player,x,z);follow.copy(player.root.position);snapCamera=true;},
  face(x,z){facing.set(x,0,z).normalize();player.root.rotation.y=Math.atan2(x,z);},
  interact,cast,intro:()=>intro,enter:id=>enterRoom(interiors.doors.find(d=>d.id===id)),leave:()=>leaveRoom(),get room(){return interiors.room?.id??null;},get items(){return [...interiors.got];},get hero(){const p=player.root.position;return {x:p.x,y:p.y,z:p.z};},interiors:()=>interiors,get step(){return step;},get state(){return state;},get dialog(){return dialogKey;},close:resume,puzzles:()=>puzzles,stations:()=>stations,pass:(x,z)=>pass(x,z),choose,get guard(){const g=guard.root.position;return {x:g.x,z:g.z,ry:guard.root.rotation.y,mode:guards[0].brain.mode};},
  get guards(){return guards.map(({def,actor,brain})=>({id:def.id,x:actor.root.position.x,z:actor.root.position.z,mode:brain.mode}));},canStep:(x,z,nx,nz)=>step2(x,z,nx,nz),height,get world(){return world;},day:()=>day
 };
 if(coarse){document.body.classList.add('touchscreen');for(const button of usedButtons)button.tabIndex=-1;}
 world.resize();addEventListener('resize',world.resize);
 $('status').textContent=coarse?'Поворот и наклон пальцем · масштаб двумя пальцами':'Поворот мышью или Q / R · масштаб колесом';
 $('start').textContent=savedGame()?'Продолжить главу':'Начать главу';$('start').disabled=false;$('prologue').disabled=false;
 requestAnimationFrame(animate);
}catch(error){
 $('status').textContent='Трёхмерная сцена не загрузилась. Открой эту ссылку в Safari или Chrome с поддержкой WebGL 2.';
 $('start').textContent='Запуск недоступен';console.error(error);
}

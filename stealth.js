// Живой стелс со сторожем:
//  • сторож видит только конусом перед собой (конус нарисован на земле и «обрезается» укрытиями);
//  • подозрение копится, пока ты в конусе: «?» → «!» и погоня;
//  • бег слышно, сторож идёт проверить шум; брошенный шар тоже шумит там, где развернулся;
//  • в высокой траве и кустах можно спрятаться;
//  • потеряв тебя из виду, сторож ищет на последнем месте, потом возвращается к обходу.
import * as T from './vendor/three.module.min.js';
import {height} from './world.js';

const {sin,cos,atan2,hypot,PI,abs,min,max,random}=Math;
const wrap=a=>atan2(sin(a),cos(a));

const VIEW={range:6.8,sneakRange:3.4,half:.72};
// Ночью стражники видят ближе (до 35%); значение ставит смена суток (daycycle.js).
export const darkness={value:0};
const sight=sneaking=>(sneaking?VIEW.sneakRange:VIEW.range)*(1-.35*darkness.value);
// Укрытия у ретранслятора: кусты и высокая трава вне маршрута сторожа.
export const hideouts=[[11.4,7.2],[19.2,5.6],[19.4,-.4],[12.6,-3.6],[8.6,2.2],[17.6,-4.6]];

function segmentHitsCircle(ax,az,bx,bz,cx,cz,r){
 const dx=bx-ax,dz=bz-az,len2=dx*dx+dz*dz;
 const t=len2?max(0,min(1,((cx-ax)*dx+(cz-az)*dz)/len2)):0;
 return hypot(ax+dx*t-cx,az+dz*t-cz)<r;
}

// Холм между стражником и героем закрывает обзор: проверяем землю вдоль луча взгляда.
function hillBetween(ax,az,ay,bx,bz,by){
 const d=hypot(bx-ax,bz-az),n=Math.ceil(d/.7);
 for(let i=1;i<n;i++){
  const t=i/n,x=ax+(bx-ax)*t,z=az+(bz-az)*t;
  if(height(x,z)>ay+(by-ay)*t)return true;
 }
 return false;
}

export function createGuardBrain(scene,{guard,path,blocks:allBlocks,move,turn,say,audio,fx,hideouts:spots=hideouts}){
 // Для обзора хватает препятствий в округе поста: так дешевле, когда стражников много.
 const cx=path.reduce((a,p)=>a+p.x,0)/path.length,cz=path.reduce((a,p)=>a+p.z,0)/path.length;
 const blocks=allBlocks.filter(b=>hypot(b.x-cx,b.z-cz)<30);
 // ── Кусты-укрытия ────────────────────────────────────────────────────
 // Каждый куст — одна отрисовка (InstancedMesh из 26 травинок), чтобы кустов могло быть много.
 const blade=new T.ConeGeometry(.09,1,4),leaf=new T.MeshStandardMaterial({color:0xffffff,roughness:.95});
 const bushColors=[0x9c7a3e,0x8a6a34,0xa9844a],tint=new T.Color(),dummy=new T.Object3D();
 const bushes=spots.map(([x,z],i)=>{
  const g=new T.Group();g.position.set(x,height(x,z),z);scene.add(g);
  const blades=new T.InstancedMesh(blade,leaf,26);blades.castShadow=true;g.add(blades);
  for(let k=0;k<26;k++){
   const a=k*2.4+i,r=.15+((k*37)%10)/10*.75,h=1.1+((k*13)%7)/10;
   dummy.position.set(cos(a)*r,.5*h/1.1,sin(a)*r);dummy.rotation.set((random()-.5)*.4,a,(random()-.5)*.4);dummy.scale.set(1,h,1);dummy.updateMatrix();
   blades.setMatrixAt(k,dummy.matrix);blades.setColorAt(k,tint.setHex(bushColors[(i+k)%3]));
  }
  return {x,z,g,rustle:0};
 });
 function bushAt(p){return bushes.find(b=>hypot(b.x-p.x,b.z-p.z)<1.05);}

 // ── Конус обзора на земле ────────────────────────────────────────────
 const rays=24,rings=5;
 const positions=new Float32Array((1+rays*rings)*3),index=[];
 for(let i=0;i<rays-1;i++){
  for(let r=0;r<rings;r++){
   const a=r===0?0:1+(r-1)*rays+i,b=r===0?0:1+(r-1)*rays+i+1;
   const c=1+r*rays+i,d=1+r*rays+i+1;
   if(r===0)index.push(0,c,d);else index.push(a,c,d,a,d,b);
  }
 }
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.BufferAttribute(positions,3));geometry.setIndex(index);
 const coneMat=new T.MeshBasicMaterial({color:0xfff0a0,transparent:true,opacity:.22,depthWrite:false,side:T.DoubleSide});
 const cone=new T.Mesh(geometry,coneMat);cone.frustumCulled=false;cone.renderOrder=2;scene.add(cone);
 const calm=new T.Color(0xfff0a0),warn=new T.Color(0xffb347),angry=new T.Color(0xff4b3a);

 // Насколько далеко видит сторож в направлении a (стены и дома закрывают обзор).
 function reach(gx,gz,a,range){
  let best=range;
  const dx=sin(a),dz=cos(a);
  for(const b of blocks){
   const rx=b.x-gx,rz=b.z-gz,along=rx*dx+rz*dz;
   if(along<=0||along-b.r>best)continue;
   const off=abs(rx*dz-rz*dx);
   if(off<b.r)best=min(best,max(.3,along-Math.sqrt(b.r*b.r-off*off)));
  }
  // земля выше глаз стражника — дальше конус не идёт
  const gy=height(gx,gz)+1.6;
  for(let d=.8;d<best;d+=.7)if(height(gx+dx*d,gz+dz*d)>gy){best=max(.3,d-.4);break;}
  return best;
 }
 function drawCone(gx,gz,facing,range,color,opacity){
  positions[0]=gx;positions[1]=height(gx,gz)+.07;positions[2]=gz;
  for(let i=0;i<rays;i++){
   const a=facing-VIEW.half+2*VIEW.half*i/(rays-1),len=reach(gx,gz,a,range);
   for(let r=0;r<rings;r++){
    const d=len*(r+1)/rings,x=gx+sin(a)*d,z=gz+cos(a)*d,o=(1+r*rays+i)*3;
    positions[o]=x;positions[o+1]=height(x,z)+.07;positions[o+2]=z;
   }
  }
  geometry.attributes.position.needsUpdate=true;geometry.computeBoundingSphere();
  coneMat.color.copy(color);coneMat.opacity=opacity;
 }

 // ── Состояние сторожа ────────────────────────────────────────────────
 let stuck=0,mode='patrol',target=0,pause=0,suspicion=0,lostFor=0,searchFor=0,look=0,lookTarget=0,said='';
 const investigate=new T.Vector3(),lastSeen=new T.Vector3();
 let caughtCooldown=0;
 function shout(key,text,kind){if(said!==key){said=key;say(text,kind);}}

 function sees(g,p,sneaking,hidden,facing){
  const d=hypot(p.x-g.x,p.z-g.z);
  if(d<(sneaking?.9:1.5))return 1;                       // вплотную заметит в любом случае
  if(hidden)return 0;
  const range=sight(sneaking);
  if(d>range)return 0;
  const off=abs(wrap(atan2(p.x-g.x,p.z-g.z)-facing));
  if(off>VIEW.half)return 0;
  if(blocks.some(b=>segmentHitsCircle(g.x,g.z,p.x,p.z,b.x,b.z,b.r*.92)))return 0;
  if(hillBetween(g.x,g.z,g.y+1.6,p.x,p.z,p.y+(sneaking?.7:1.2)))return 0;
  return 1-d/range*.65;                                   // ближе — заметнее
 }

 const lookPoint=new T.Vector3();
 // Шум: бег рядом или удар шара о землю. Сторож идёт проверить.
 function noise(x,z,radius){
   if(mode==='chase'||mode==='stunned')return;
   const g=guard.root.position;
   if(hypot(x-g.x,z-g.z)>radius)return;
   investigate.set(x,0,z);mode='investigate';searchFor=2.6;
   shout('noise','Что это было?','');audio.fx('alert');
 }
 return {
  get mode(){return mode;},
  bushAt,noise,
  sleep(){cone.visible=false;},
  reset(){mode='patrol';target=0;suspicion=0;pause=0;said='';caughtCooldown=0;},
  update(dt,time,p,{sneaking,running,stunned,eye,cover=false}){
   const g=guard.root.position;
   for(const b of bushes){b.rustle=max(0,b.rustle-dt*2);b.g.rotation.z=sin(time*14)*.05*b.rustle;}
   const bush=bushAt(p);
   if(bush&&running)bush.rustle=1;
   const hidden=(Boolean(bush)||cover)&&!running;
   caughtCooldown=max(0,caughtCooldown-dt);
   if(stunned){
    mode='stunned';suspicion=0;cone.visible=false;
    guard.pose(time,0,dt,{stunned:true});return {hidden,caught:false};
   }
   if(mode==='stunned'){mode='patrol';said='';}
   cone.visible=true;
   const facing=guard.root.rotation.y+look;
   const seen=sees(g,p,sneaking,hidden,facing);
   // подозрение: растёт в конусе, в погоне держится, иначе спадает
   if(seen>0)suspicion=min(1,suspicion+dt*(mode==='chase'?3:.9+seen*1.6));
   else suspicion=max(0,suspicion-dt*(mode==='chase'?.18:.35));
   if(seen>0)lastSeen.copy(p);
   if(running&&!hidden&&mode!=='chase'&&hypot(p.x-g.x,p.z-g.z)<4.6&&seen===0)noise(p.x,p.z,99);

   if(suspicion>=1&&mode!=='chase'){mode='chase';lostFor=0;shout('chase','Эй! Стой!','shout');audio.fx('alert');fx.shake(.2);}
   else if(suspicion>.3&&mode==='patrol'){mode='suspicious';shout('sus','Хм? Кто там?','');}

   let dest=null,speed=1.75;
   if(mode==='chase'){
    if(seen>0){lostFor=0;dest=p;}else{lostFor+=dt;dest=lastSeen;}
    speed=3.85;
    if(lostFor>2.5){mode='search';searchFor=3.2;investigate.copy(lastSeen);shout('lost','Куда он делся?..','');}
   }else if(mode==='suspicious'){
    dest=null;turn(guard,lastSeen.x-g.x,lastSeen.z-g.z,dt*.5);
    if(suspicion<.12){mode='patrol';shout('calm','Показалось…','');}
   }else if(mode==='investigate'||mode==='search'){
    const d=hypot(investigate.x-g.x,investigate.z-g.z);
    if(d>.6){dest=investigate;speed=mode==='search'?2.6:2.1;}
    else{
     searchFor-=dt;lookTarget=sin(time*1.6)*1.1;
     if(searchFor<=0){mode='patrol';shout('back','Ладно, на пост.','');}
    }
   }else{
    // обход с остановками: на каждой точке сторож осматривается
    if(pause>0){pause-=dt;lookTarget=sin(time*1.3)*1.05;}
    else{
     lookTarget=0;dest=path[target];
     if(hypot(dest.x-g.x,dest.z-g.z)<.3){target=(target+1)%path.length;pause=1.8;dest=null;}
    }
    if(suspicion===0)said='';
   }
   look+=(lookTarget-look)*min(1,dt*3);
   if(dest)look+=(0-look)*min(1,dt*4);
   let travel=0;
   if(dest){
    const dx=dest.x-g.x,dz=dest.z-g.z,d=hypot(dx,dz);
    if(d>.05){travel=move(guard,dx/d*dt*speed,dz/d*dt*speed);turn(guard,dx,dz,dt);}
    // упёрся в скалу или дерево: на обходе идёт к следующей точке, при поиске — бросает поиск
    stuck=travel<dt*speed*.25?stuck+dt:0;
    if(stuck>1.4){
     stuck=0;
     if(mode==='patrol')target=(target+1)%path.length;
     else if(mode==='investigate'||mode==='search'){mode='patrol';shout('back','Ладно, на пост.','');}
    }
   }
   lookPoint.set(g.x+sin(facing)*4,g.y+1.6,g.z+cos(facing)*4);
   guard.pose(time,travel,dt,{alert:mode==='chase'||mode==='search',look:seen>0?eye:lookPoint});
   const color=mode==='chase'?angry:suspicion>.05||mode==='investigate'||mode==='search'?warn:calm;
   drawCone(g.x,g.z,facing,sight(sneaking),color,mode==='chase'?.34:.24+suspicion*.16);
   const caught=mode==='chase'&&hypot(p.x-g.x,p.z-g.z)<.85&&caughtCooldown<=0;
   if(caught){caughtCooldown=2;mode='patrol';suspicion=0;said='';pause=1.5;}
   return {hidden,caught,suspicion,mode};
  }
 };
}

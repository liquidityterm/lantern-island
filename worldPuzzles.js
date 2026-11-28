// Головоломки прямо в мире, без окон:
//  • плиты сигнальной станции — наступаешь, и плита переключает себя и соседей крестом;
//  • каменные колокола — бьёшь в них световым шаром в нужном порядке;
//  • зеркала восточной станции — поворачиваешь их, чтобы луч дошёл до кристалла.
import * as T from './vendor/three.module.min.js';
import {height} from './world.js';
import {lampStart,toggleLamp} from './challenges.js';

const {sin,cos,atan2,hypot,PI,abs,round}=Math;
const wrap=a=>atan2(sin(a),cos(a));

// Шаги сюжета, на которых головоломка активна.
export const PUZZLE_STEP={tiles:5,bells:8,mirrors:9};
export const bellNames=['Огонь','Рассвет','Море','Ветер','Дождь','Гром'];
const bellOrder=[2,4,3,5,0,1];

export function createPuzzles(scene,sites,{fx,audio,say,solved}){
 // ── Плиты ──────────────────────────────────────────────────────────────
 const tile={x:14,z:2.15,size:.9};
 const tileCenter=i=>({x:tile.x+(i%4-1.5)*tile.size,z:tile.z+Math.floor(i/4)*tile.size});
 const slabs=new T.InstancedMesh(new T.BoxGeometry(1,1,1),new T.MeshStandardMaterial({color:0x8d8a80,roughness:.9}),16);
 const lights=new T.InstancedMesh(new T.BoxGeometry(1,1,1),new T.MeshBasicMaterial({color:0xffffff}),16);
 const dummy=new T.Object3D(),color=new T.Color();
 for(const mesh of [slabs,lights]){mesh.receiveShadow=true;mesh.castShadow=false;scene.add(mesh);}
 for(let i=0;i<16;i++){
  const {x,z}=tileCenter(i),y=height(x,z);
  dummy.position.set(x,y+.02,z);dummy.scale.set(.84,.12,.84);dummy.updateMatrix();slabs.setMatrixAt(i,dummy.matrix);
  dummy.position.y=y+.085;dummy.scale.set(.56,.02,.56);dummy.updateMatrix();lights.setMatrixAt(i,dummy.matrix);
 }
 let mask=lampStart,lastCell=-1,tilesDone=false;
 function paintTiles(){
  for(let i=0;i<16;i++)lights.setColorAt(i,color.set(tilesDone||mask&(1<<i)?0xffd36e:0x253033));
  lights.instanceColor.needsUpdate=true;
 }
 paintTiles();
 function cellAt(p){
  const fx=(p.x-tile.x)/tile.size+1.5,fz=(p.z-tile.z)/tile.size;
  const c=round(fx),r=round(fz);
  if(c<0||c>3||r<0||r>3||abs(fx-c)>.44||abs(fz-r)>.44)return -1;
  return r*4+c;
 }

 // ── Колокола ───────────────────────────────────────────────────────────
 const bells=sites.bells;
 let rung=[],bellsDone=false;
 const bellSpeaker=bells.map(b=>({eye:b.world.clone().setY(b.world.y+.2)}));

 // ── Зеркала и луч ──────────────────────────────────────────────────────
 // Направление задаётся углом a: вектор (sin a, cos a) на плоскости x-z.
 const mirrors=sites.mirrors.map((m,i)=>({...m,state:[3,5,0][i]}));
 const receiver=new T.Vector3(38,0,-12);receiver.y=height(38,-12)+1.4;
 const source=new T.Vector3(45,0,-12);source.y=height(45,-12)+1.4;
 const beamHeight=p=>height(p.x,p.z)+1.4;
 const targets=[...mirrors.map(m=>m.world),receiver];
 let mirrorsDone=false;
 // Кристалл на постаменте в центре площади и прожектор-«восход» на востоке.
 const crystalMat=new T.MeshStandardMaterial({color:0x9fe8ff,emissive:0x2a6f86,emissiveIntensity:.6,roughness:.15,metalness:.1});
 const crystal=new T.Mesh(new T.OctahedronGeometry(.28,0),crystalMat);crystal.position.copy(receiver);crystal.castShadow=true;scene.add(crystal);
 const stand=new T.Mesh(new T.CylinderGeometry(.16,.24,1.15,10),new T.MeshStandardMaterial({color:0x8a857a,roughness:.9}));
 stand.position.set(receiver.x,receiver.y-.85,receiver.z);stand.castShadow=true;scene.add(stand);
 // Кожух открыт только на запад: луч должен прийти с западного зеркала.
 const hood=new T.Mesh(new T.CylinderGeometry(.42,.42,.7,14,1,true,PI*.25,PI*1.5),new T.MeshStandardMaterial({color:0xc9a24a,roughness:.4,metalness:.5,side:T.DoubleSide}));
 hood.position.copy(receiver);scene.add(hood);
 const lamp=new T.Group();lamp.position.set(source.x,height(source.x,source.z),source.z);scene.add(lamp);
 const post=new T.Mesh(new T.CylinderGeometry(.07,.09,1.4,8),new T.MeshStandardMaterial({color:0x3a3d40,roughness:.5,metalness:.4}));post.position.y=.7;lamp.add(post);
 const head=new T.Mesh(new T.BoxGeometry(.5,.4,.4),new T.MeshStandardMaterial({color:0xc9a24a,roughness:.4,metalness:.5}));head.position.y=1.4;lamp.add(head);
 const lens=new T.Mesh(new T.CircleGeometry(.15,16),new T.MeshBasicMaterial({color:0xfff2c0}));lens.position.set(-.26,1.4,0);lens.rotation.y=-PI/2;lamp.add(lens);
 const beamMat=new T.MeshBasicMaterial({color:0xfff0b8,transparent:true,opacity:.75,blending:T.AdditiveBlending,depthWrite:false});
 const beams=[];
 for(let i=0;i<6;i++){
  const m=new T.Mesh(new T.CylinderGeometry(.045,.045,1,8,1,true),beamMat);m.visible=false;m.castShadow=false;scene.add(m);beams.push(m);
 }
 const up=new T.Vector3(0,1,0),span=new T.Vector3();
 function outAngle(m){
  // 8 положений через 45°; если положение почти смотрит на зеркало или кристалл, луч идёт точно туда.
  const a=m.state*PI/4;
  for(const t of targets){
   if(t===m.world)continue;
   const toward=atan2(t.x-m.world.x,t.z-m.world.z);
   if(abs(wrap(toward-a))<.42)return toward;
  }
  return a;
 }
 function trace(){
  const path=[source.clone()];let p=source.clone(),a=-PI/2,hitReceiver=false,incoming=[];
  for(let bounce=0;bounce<6;bounce++){
   const dx=sin(a),dz=cos(a);let best=null,bestT=Infinity;
   for(const t of targets){
    const rx=t.x-p.x,rz=t.z-p.z,along=rx*dx+rz*dz;
    if(along<.3)continue;
    if(abs(rx*dz-rz*dx)<.45&&along<bestT){best=t;bestT=along;}
   }
   if(!best){path.push(new T.Vector3(p.x+dx*12,0,p.z+dz*12));break;}
   path.push(best.clone());
   if(best===receiver){hitReceiver=abs(wrap(a-PI/2))<.35;break;}
   const m=mirrors.find(item=>item.world===best);
   incoming[mirrors.indexOf(m)]=a;
   p=best.clone();a=outAngle(m);
  }
  return {path,hitReceiver,incoming};
 }
 function drawBeam(on){
  const {path,hitReceiver,incoming}=trace();
  beams.forEach((beam,i)=>{
   const a=path[i],b=path[i+1];
   beam.visible=on&&Boolean(b);
   if(!beam.visible)return;
   const ay=a.y||beamHeight(a),by=b.y||beamHeight(b);
   span.set(b.x-a.x,by-ay,b.z-a.z);
   beam.position.set((a.x+b.x)/2,(ay+by)/2,(a.z+b.z)/2);
   beam.quaternion.setFromUnitVectors(up,span.clone().normalize());
   beam.scale.set(1,span.length(),1);
  });
  // Стекло разворачивается между входящим и исходящим лучом.
  mirrors.forEach((m,i)=>{
   const out=outAngle(m),inA=incoming[i];
   const normal=inA===undefined?out:atan2(sin(out)-sin(inA),cos(out)-cos(inA));
   m.pivot.rotation.y=normal-m.turn;
  });
  return hitReceiver;
 }

 return {
  update(dt,time,step,p,grounded){
   // плиты: нажимаются, когда входишь на них ногами (прыжок над плитой её не трогает)
   if(step===PUZZLE_STEP.tiles&&!tilesDone){
    if(grounded){
     const cell=cellAt(p);
     if(cell!==lastCell){
      lastCell=cell;
      if(cell>=0){
       mask=toggleLamp(mask,cell);paintTiles();audio.fx('click');
       const c=tileCenter(cell);fx.burst(c.x,height(c.x,c.z)+.15,c.z,0xffd36e,10,1.6);
       if(mask===0xffff){tilesDone=true;paintTiles();solved('tiles');}
      }
     }
    }
   }
   const on=step>=PUZZLE_STEP.mirrors;
   if(on&&!mirrorsDone){
    if(drawBeam(true)&&step===PUZZLE_STEP.mirrors){mirrorsDone=true;solved('mirrors');}
   }else if(on)drawBeam(true);
   else beams.forEach(b=>b.visible=false);
   const glowing=mirrorsDone||step>PUZZLE_STEP.mirrors;
   crystal.rotation.y=time*(glowing?2:.4);crystal.position.y=receiver.y+sin(time*2)*.05;
   crystalMat.emissiveIntensity=glowing?2.6+sin(time*6)*.6:.6;
   if(glowing&&Math.random()<dt*6)fx.twinkle(receiver.x,receiver.z,0xbff3ff);
  },
  // E рядом с зеркалом поворачивает его, E у щита — сбрасывает плиты.
  interact(step,p){
   if(step===PUZZLE_STEP.mirrors&&!mirrorsDone){
    const m=mirrors.find(item=>hypot(item.world.x-p.x,item.world.z-p.z)<1.7);
    if(m){
     m.state=(m.state+1)%8;audio.fx('turn');
     fx.burst(m.world.x,m.world.y+.6,m.world.z,0xcfefff,8,1.2);
     return true;
    }
   }
   return false;
  },
  resetTiles(p){mask=lampStart;lastCell=cellAt(p);paintTiles();audio.fx('turn');say('Плиты сброшены.');},
  hint(step,p){
   if(step===PUZZLE_STEP.mirrors&&!mirrorsDone&&mirrors.some(item=>hypot(item.world.x-p.x,item.world.z-p.z)<1.7))return 'Повернуть зеркало';
   return null;
  },
  // Восстановить состояние по шагу сюжета (новая игра или загрузка сохранения).
  restore(step){
   mask=lampStart;lastCell=-1;tilesDone=step>PUZZLE_STEP.tiles;paintTiles();
   rung=[];bellsDone=step>PUZZLE_STEP.bells;
   mirrorsDone=step>PUZZLE_STEP.mirrors;
   [3,5,0].forEach((v,i)=>mirrors[i].state=mirrorsDone?[5,7,2][i]:v);
  },
  // Автонаведение шара на ближайший колокол в секторе перед героем.
  aim(p,facing){
   let best=null,bestAngle=.55;
   const look=atan2(facing.x,facing.z);
   for(const b of bells){
    const d=hypot(b.world.x-p.x,b.world.z-p.z);if(d>9||d<.3)continue;
    const off=abs(wrap(atan2(b.world.x-p.x,b.world.z-p.z)-look));
    if(off<bestAngle){bestAngle=off;best=b;}
   }
   return best?new T.Vector3(best.world.x-p.x,0,best.world.z-p.z).normalize():null;
  },
  // Шар у колоколов поднимается к ним; при касании колокол звенит.
  orb(step,o,time){
   let lift=null,k=0;
   for(let i=0;i<bells.length;i++){
    const b=bells[i],d=hypot(b.world.x-o.x,b.world.z-o.z);
    if(d<2.4&&1-d/2.4>k){lift=b.world.y;k=1-d/2.4;}
    if(d<.42){
     sites.ringBell(i,time);audio.fx('bell'+i);fx.burst(b.world.x,b.world.y,b.world.z,0x9dffe0,16,2.2);
     say(bellNames[i]+'!',bellSpeaker[i]);
     if(step===PUZZLE_STEP.bells&&!bellsDone){
      rung.push(i);
      const ok=rung.every((v,j)=>v===bellOrder[j]);
      if(!ok){rung=[];setTimeout(()=>{audio.fx('wrong');say('Не тот порядок… Начни сначала.');},500);}
      else if(rung.length===bellOrder.length){bellsDone=true;setTimeout(()=>solved('bells'),900);}
     }
     return {hit:true,lift,k};
    }
   }
   return {hit:false,lift,k};
  },
  get progress(){return {tiles:tilesDone,bells:rung.length,mirrors:mirrorsDone};}
 };
}

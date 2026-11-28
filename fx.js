// Отклик мира на действия игрока: частицы (пыль, искры), маяк-указатель цели,
// светящаяся тропа к цели и тряска камеры. Всё собрано в несколько InstancedMesh,
// чтобы не добавлять источников света и не перекомпилировать материалы.
import * as T from './vendor/three.module.min.js';
import {height} from './world.js';

const {random,sin,cos,PI,min,max,hypot}=Math;

function pool(scene,count,material,geometry){
 const mesh=new T.InstancedMesh(geometry,material,count);
 mesh.frustumCulled=false;mesh.castShadow=false;mesh.receiveShadow=false;
 mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
 const items=[],dummy=new T.Object3D(),tint=new T.Color();
 for(let i=0;i<count;i++){
  items.push({life:0,max:1,size:0,grow:0,p:new T.Vector3(),v:new T.Vector3(),gravity:0,drag:0});
  mesh.setColorAt(i,tint.set(0xffffff));
 }
 dummy.scale.setScalar(0);dummy.updateMatrix();
 for(let i=0;i<count;i++)mesh.setMatrixAt(i,dummy.matrix);
 scene.add(mesh);
 let cursor=0;
 return {
  emit(x,y,z,o={}){
   const item=items[cursor];
   item.p.set(x,y,z);item.v.set(o.vx??0,o.vy??0,o.vz??0);
   item.life=item.max=o.life??.8;item.size=o.size??.12;item.grow=o.grow??0;
   item.gravity=o.gravity??0;item.drag=o.drag??1.5;
   mesh.setColorAt(cursor,tint.set(o.color??0xffffff));mesh.instanceColor.needsUpdate=true;
   cursor=(cursor+1)%count;
  },
  update(dt){
   for(let i=0;i<count;i++){
    const item=items[i];
    if(item.life<=0){continue;}
    item.life-=dt;
    const t=1-max(0,item.life)/item.max;
    item.v.y-=item.gravity*dt;item.v.multiplyScalar(Math.exp(-item.drag*dt));
    item.p.addScaledVector(item.v,dt);
    // пыль сначала раздувается, искры просто гаснут
    const s=item.life<=0?0:item.size*(1+item.grow*t)*(1-t*t);
    dummy.position.copy(item.p);dummy.scale.setScalar(s);dummy.rotation.set(t*3,t*2,0);dummy.updateMatrix();
    mesh.setMatrixAt(i,dummy.matrix);
   }
   mesh.instanceMatrix.needsUpdate=true;
  }
 };
}

export function createFx(scene){
 const blob=new T.IcosahedronGeometry(1,1);
 const dust=pool(scene,120,new T.MeshBasicMaterial({transparent:true,opacity:.55,depthWrite:false}),blob);
 const glow=pool(scene,160,new T.MeshBasicMaterial({transparent:true,opacity:.9,depthWrite:false,blending:T.AdditiveBlending}),new T.IcosahedronGeometry(1,0));

 // Маяк над целью: столб света, вращающийся ромб и кольцо на земле.
 const beacon=new T.Group();beacon.visible=false;scene.add(beacon);
 const pillarMaterial=new T.MeshBasicMaterial({color:0xffd37a,transparent:true,opacity:.22,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide});
 const pillar=new T.Mesh(new T.CylinderGeometry(.16,.42,16,14,1,true),pillarMaterial);pillar.position.y=8;beacon.add(pillar);
 const gem=new T.Mesh(new T.OctahedronGeometry(.34,0),new T.MeshBasicMaterial({color:0xffe39b,transparent:true,opacity:.95,blending:T.AdditiveBlending,depthWrite:false}));
 beacon.add(gem);
 const ringMaterial=new T.MeshBasicMaterial({color:0xffd37a,transparent:true,opacity:.6,depthWrite:false,blending:T.AdditiveBlending});
 const ring=new T.Mesh(new T.TorusGeometry(1,.05,6,40),ringMaterial);ring.rotation.x=PI/2;beacon.add(ring);
 for(const o of [pillar,gem,ring]){o.castShadow=false;o.receiveShadow=false;}

 // Тропа: светящиеся «камешки», по которым бежит волна в сторону цели.
 const dots=22,spacing=1.15;
 const trail=new T.InstancedMesh(new T.SphereGeometry(1,10,6),new T.MeshBasicMaterial({color:0xffcf6e,transparent:true,opacity:.85,depthWrite:false,blending:T.AdditiveBlending}),dots);
 trail.frustumCulled=false;trail.castShadow=false;trail.visible=false;scene.add(trail);
 const dummy=new T.Object3D();

 let shake=0,flashUntil=0;
 const offset=new T.Vector3();

 return {
  // Облачко пыли из-под ног: на песке гуще и светлее, на досках почти нет.
  dust(x,z,surface='grass',strength=1){
   const color={sand:0xd8c49a,stone:0xb7b4a8,wood:0x9c8668,grass:0xa9b08a}[surface]??0xb0ad96;
   const n=Math.round((surface==='sand'?5:surface==='wood'?1:3)*strength);
   const y=height(x,z)+.08;
   for(let i=0;i<n;i++){
    const a=random()*PI*2,s=.4+random()*.9*strength;
    dust.emit(x+cos(a)*.12,y,z+sin(a)*.12,{vx:cos(a)*s,vy:.35+random()*.6,vz:sin(a)*s,life:.55+random()*.4,size:.07+random()*.07*strength,grow:2.2,drag:3.2,color});
   }
  },
  // Кольцо пыли при приземлении.
  land(x,z,surface,strength=1){
   const y=height(x,z)+.06;
   for(let i=0;i<14;i++){
    const a=i/14*PI*2,s=1.6+random()*.6;
    dust.emit(x,y,z,{vx:cos(a)*s,vy:.25+random()*.3,vz:sin(a)*s,life:.6,size:.09*strength,grow:2.5,drag:4,color:surface==='sand'?0xdcc79e:0xb9b6a4});
   }
  },
  // Сноп искр: находка, решённая головоломка, оглушение.
  burst(x,y,z,color=0xffd98a,count=26,speed=3.2){
   for(let i=0;i<count;i++){
    const a=random()*PI*2,u=random()*2-1,r=Math.sqrt(1-u*u),s=speed*(.5+random()*.7);
    glow.emit(x,y,z,{vx:cos(a)*r*s,vy:u*s+1.2,vz:sin(a)*r*s,life:.7+random()*.6,size:.05+random()*.05,gravity:2.4,drag:1.6,color});
   }
  },
  // Редкие искорки, поднимающиеся над спрятанной уликой.
  twinkle(x,z,color=0xffe7a6){
   const a=random()*PI*2,r=random()*.7;
   glow.emit(x+cos(a)*r,height(x,z)+.2+random()*.4,z+sin(a)*r,{vy:.7+random()*.5,life:1.1+random()*.6,size:.035+random()*.035,drag:.4,color});
  },
  // След светового шара.
  spark(position,color=0x9dffe0){
   glow.emit(position.x+(random()-.5)*.1,position.y+(random()-.5)*.1,position.z+(random()-.5)*.1,{life:.35,size:.07,drag:2,color});
  },
  shake(amount){shake=Math.max(shake,amount);},
  flash(seconds=.5){flashUntil=performance.now()+seconds*1000;},
  get flashing(){return performance.now()<flashUntil;},
  // Камера: снять тряску прошлого кадра перед расчётом нового положения…
  unshake(cam){cam.position.sub(offset);},
  // …и добавить новую после.
  applyShake(cam,dt){
   shake=max(0,shake-dt*2.6);
   const s=shake*shake;
   offset.set((random()-.5)*s,(random()-.5)*s*.7,(random()-.5)*s);
   cam.position.add(offset);
  },
  // Указатель цели и тропа к ней. target = {x,z} или null.
  guide(time,player,target){
   if(!target){beacon.visible=false;trail.visible=false;return;}
   const gx=target.x,gz=target.z,gy=height(gx,gz);
   const dx=gx-player.x,dz=gz-player.z,d=hypot(dx,dz);
   beacon.visible=true;beacon.position.set(gx,gy,gz);
   const near=T.MathUtils.smoothstep(d,2,9);
   pillarMaterial.opacity=.07+.2*near+.04*sin(time*3);
   gem.position.y=2.4+sin(time*2.4)*.22;gem.rotation.y=time*1.8;gem.scale.setScalar(1+.12*sin(time*5));
   ring.scale.setScalar(1.1+.25*sin(time*2.6));ringMaterial.opacity=.35+.25*(1-near)+.15*sin(time*2.6);
   trail.visible=d>2.6;
   if(!trail.visible)return;
   const ux=dx/d,uz=dz/d,wave=(time*3.2)%(spacing*dots);
   for(let i=0;i<dots;i++){
    const along=1.4+i*spacing;
    if(along>d-1.2){dummy.scale.setScalar(0);}
    else{
     const x=player.x+ux*along,z=player.z+uz*along;
     const fade=1-i/dots,pulse=Math.exp(-((along-wave)**2)*.8);
     dummy.position.set(x,height(x,z)+.09+pulse*.08,z);
     const s=(.13+.09*pulse)*(.35+.65*fade);dummy.scale.set(s,s*.35,s);
    }
    dummy.updateMatrix();trail.setMatrixAt(i,dummy.matrix);
   }
   trail.instanceMatrix.needsUpdate=true;
  },
  update(dt){dust.update(dt);glow.update(dt);}
 };
}

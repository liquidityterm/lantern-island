// Уникальное оформление мест с заданиями.
// Почти вся геометрия собирается в общие InstancedMesh (одна отрисовка на пару
// «форма + материал»), поэтому десятки деталей на локацию почти не стоят FPS.
// Анимированные детали (колокола, флаг, огни) — обычные меши, их немного.
import * as T from './vendor/three.module.min.js';

const {sin, cos, PI}=Math;
let seed=40213;
const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
const pick=list=>list[Math.floor(rnd()*list.length)];

function lathe(points,segments=18){
 return new T.LatheGeometry(points.map(([r,y])=>new T.Vector2(r,y)),segments);
}
const G={
 box:new T.BoxGeometry(1,1,1),
 cyl:new T.CylinderGeometry(1,1,1,14),
 post:new T.CylinderGeometry(1,1,1,7),
 oct:new T.CylinderGeometry(1,1,1,8),
 ball:new T.SphereGeometry(1,14,10),
 cone:new T.ConeGeometry(1,1,12),
 rock:new T.IcosahedronGeometry(1,1),
 blob:new T.IcosahedronGeometry(1,1),
 ring:new T.TorusGeometry(1,.07,6,30),
 coil:new T.TorusGeometry(1,.32,7,20),
 prism:new T.CylinderGeometry(1,1,1,3),
 barrel:lathe([[0,0],[.4,0],[.46,.18],[.5,.5],[.46,.82],[.4,1],[0,1]],14),
 bell:lathe([[0,1],[.16,1],[.24,.95],[.28,.8],[.31,.55],[.38,.28],[.5,.08],[.55,0],[.48,0],[.43,.07],[.3,.27],[.24,.55],[.2,.82],[0,.86]],20),
 pawn:lathe([[0,0],[.5,0],[.5,.1],[.4,.16],[.24,.3],[.17,.62],[.3,.68],[.3,.73],[.16,.76],[.24,.88],[.25,.98],[.2,1.09],[.1,1.15],[0,1.16]]),
 rook:lathe([[0,0],[.52,0],[.52,.12],[.4,.2],[.3,.4],[.27,.85],[.38,.92],[.38,1.08],[0,1.08]]),
 king:lathe([[0,0],[.55,0],[.55,.1],[.42,.18],[.3,.36],[.2,.9],[.36,.98],[.36,1.03],[.22,1.07],[.3,1.25],[.3,1.32],[0,1.34]]),
 bishop:lathe([[0,0],[.5,0],[.5,.1],[.38,.18],[.24,.36],[.16,.78],[.3,.84],[.3,.89],[.18,.92],[.22,1.05],[.2,1.2],[.12,1.32],[0,1.38]]),
 horn:lathe([[.11,0],[.12,.5],[.14,.9],[.2,1.2],[.32,1.42],[.54,1.6],[.78,1.7],[.82,1.72],[.8,1.75],[.74,1.73],[.5,1.63],[.28,1.46],[.16,1.24],[.09,.9],[.08,0]],22),
 dish:new T.SphereGeometry(1,16,6,0,2*PI,0,PI*.32),
 disc:new T.CylinderGeometry(1,1,1,24)
};
G.dish.rotateX(PI);

const matrix=new T.Matrix4(), dummy=new T.Object3D(), up=new T.Vector3(0,1,0), span=new T.Vector3(), probe=new T.Vector3();
function kit(scene,height){
 const sets=new Map();
 function put(geometry,material,m,color,shadow){
  const key=geometry.uuid+material.uuid;
  if(!sets.has(key))sets.set(key,{geometry,material,rows:[],colors:[],shadow:false});
  const set=sets.get(key);set.rows.push(m.clone());set.colors.push(color??0xffffff);set.shadow||=shadow;
 }
 function frame(base){
  const local=(x,y,z,sx,sy,sz,o)=>{
   dummy.position.set(x,y,z);dummy.rotation.set(o.rx||0,o.ry||0,o.rz||0,'YXZ');dummy.scale.set(sx,sy,sz);dummy.updateMatrix();
   return matrix.multiplyMatrices(base,dummy.matrix);
  };
  const f={
   base,
   add(geometry,material,x,y,z,sx=1,sy=sx,sz=sx,o={}){put(geometry,material,local(x,y,z,sx,sy,sz,o),o.c,o.shadow!==false);return f;},
   box(m,x,y,z,sx,sy,sz,o){return f.add(G.box,m,x,y,z,sx,sy,sz,o);},
   cyl(m,x,y,z,r,h,o){return f.add(G.cyl,m,x,y,z,r,h,r,o);},
   post(m,x,y,z,r,h,o){return f.add(G.post,m,x,y,z,r,h,r,o);},
   ball(m,x,y,z,sx,sy=sx,sz=sx,o){return f.add(G.ball,m,x,y,z,sx,sy,sz,o);},
   line(m,x1,y1,z1,x2,y2,z2,r,o={},g=G.post){
    span.set(x2-x1,y2-y1,z2-z1);const length=span.length();
    dummy.position.set((x1+x2)/2,(y1+y2)/2,(z1+z2)/2);dummy.quaternion.setFromUnitVectors(up,span.normalize());
    dummy.scale.set(r,length,r);dummy.updateMatrix();
    put(g,m,matrix.multiplyMatrices(base,dummy.matrix),o.c,o.shadow!==false);return f;
   },
   sub(x,y,z,ry=0,rx=0,rz=0){
    dummy.position.set(x,y,z);dummy.rotation.set(rx,ry,rz,'YXZ');dummy.scale.set(1,1,1);dummy.updateMatrix();
    return frame(new T.Matrix4().multiplyMatrices(base,dummy.matrix));
   },
   // Высота земли в точке (x,z) относительно начала рамки.
   g(x,z){probe.set(x,0,z).applyMatrix4(base);return height(probe.x,probe.z)-probe.y;},
   world(x,y,z){return new T.Vector3(x,y,z).applyMatrix4(base);}
  };
  return f;
 }
 return {
  at(x,z,turn=0){
   dummy.position.set(x,height(x,z),z);dummy.rotation.set(0,turn,0);dummy.scale.set(1,1,1);dummy.updateMatrix();
   return frame(dummy.matrix.clone());
  },
  flush(){
   const c=new T.Color();
   for(const {geometry,material,rows,colors,shadow} of sets.values()){
    const mesh=new T.InstancedMesh(geometry,material,rows.length);
    rows.forEach((m,i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,c.set(colors[i]));});
    mesh.castShadow=shadow;mesh.receiveShadow=true;mesh.computeBoundingSphere();scene.add(mesh);
   }
  }
 };
}

function surface(color,options={},map=null,bump=.02){
 const m=new T.MeshStandardMaterial({color,roughness:.86,...options});
 // Текстура идёт только в рельеф: цвет задаёт палитра локации, а не тёмная фотография.
 if(map){m.bumpMap=map;m.bumpScale=bump;}
 return m;
}
// Отдельный меш (для анимации); ставится в мировые координаты рамки.
function single(scene,f,geometry,material,x,y,z,sx=1,sy=sx,sz=sx){
 const pivot=new T.Group();
 f.base.decompose(pivot.position,pivot.quaternion,pivot.scale);
 const inner=new T.Group();inner.position.set(x,y,z);pivot.add(inner);
 const mesh=new T.Mesh(geometry,material);mesh.scale.set(sx,sy,sz);mesh.castShadow=mesh.receiveShadow=true;inner.add(mesh);
 scene.add(pivot);return {pivot:inner,mesh};
}

export function questSites(scene,{height,maps={},accelerated=true}){
 const k=kit(scene,height);
 const M={
  paint:surface(0xffffff),
  wood:surface(0xffffff,{roughness:.88},maps.wood,.05),
  stone:surface(0xffffff,{roughness:.93},maps.stone,.07),
  brick:surface(0xffffff,{roughness:.9},maps.clay,.06),
  metal:surface(0xffffff,{roughness:.36,metalness:.45}),
  cloth:surface(0xffffff,{roughness:.96,side:T.DoubleSide}),
  water:new T.MeshStandardMaterial({color:0x3b7d8c,roughness:.06,metalness:.15,transparent:true,opacity:.86}),
  mirror:new T.MeshStandardMaterial({color:0xa9c4cf,emissive:0x5f7f8e,emissiveIntensity:.55,roughness:.07,metalness:.35})
 };
 const glows=new Map();
 const glow=(color,intensity=2.2)=>{
  const key=color+':'+intensity;
  if(!glows.has(key))glows.set(key,new T.MeshStandardMaterial({color,emissive:color,emissiveIntensity:intensity,roughness:.3}));
  return glows.get(key);
 };
 const blocks=[], animated=[], bells=[], mirrors=[], liftPosts=[];
 const light=(f,color,intensity,distance,x,y,z)=>{
  const l=new T.PointLight(color,intensity,distance,2);l.position.copy(f.world(x,y,z));scene.add(l);return l;
 };
 // Колонна из каменных блоков, повторяющая уклон земли.
 // Камни, кусты и плиты дорожки вокруг места: северному берегу не хватало мелочей.
 const dress=(f,inner,outer,rocks,shrubs,palette)=>{
  for(let i=0;i<rocks+shrubs;i++){
   const a=rnd()*2*PI,r=inner+rnd()*(outer-inner),x=sin(a)*r,z=cos(a)*r;
   if(z>inner*.6&&Math.abs(x)<1.3)continue;
   if(i<rocks){const s=.12+rnd()*.32;f.add(G.rock,M.stone,x,f.g(x,z)+s*.25,z,s,s*.7,s*.9,{ry:rnd()*6,c:pick(palette)});}
   else{const s=.18+rnd()*.22;f.add(G.blob,M.paint,x,f.g(x,z)+s*.45,z,s,s*.75,s,{c:pick([0x4f6b3c,0x5d7845,0x46603a,0x6b7d47]),shadow:false});}
  }
  for(let i=0;i<5;i++){const z=inner*.7+i*.55,x=(rnd()-.5)*.3;f.box(M.stone,x,f.g(x,z)+.02,z,.5+rnd()*.15,.06,.38,{ry:rnd()-.5,c:pick(palette),shadow:false});}
 };

 // 1. ПРИЧАЛ МАРЫ — рыбацкий быт: сушилка с сетями, бочки, ловушки, буйки.
 {
  const rack=k.at(-4.2,19.4,.35);
  for(const x of [-1.5,1.5]){
   rack.line(M.wood,x-.3,rack.g(x-.3,0)-.2,0,x,2.1,0,.07,{c:0x6b4c35});
   rack.line(M.wood,x+.3,rack.g(x+.3,0)-.2,0,x,2.1,0,.07,{c:0x5e4330});
  }
  rack.line(M.wood,-1.75,2.05,0,1.75,2.05,0,.06,{c:0x7a5a3f});
  for(let i=0;i<=10;i++){const x=-1.4+i*.28;rack.line(M.paint,x,2.02,0,x+(rnd()-.5)*.12,.55+sin(i*1.3)*.12,.03,.012,{c:0x3d4f45,shadow:false});}
  for(let j=0;j<5;j++){const y=.7+j*.3;rack.line(M.paint,-1.4,y+.06*sin(j),.03,1.4,y,.03,.012,{c:0x46574b,shadow:false});}
  for(let i=0;i<7;i++)rack.ball(M.paint,-1.3+i*.43,2.04,.06,.08,.06,.08,{c:0xd27a2c});
  for(const [x,c] of [[-1.55,0xc63f33],[1.55,0xe9e4d8]]){rack.line(M.paint,x,2,.05,x,1.5,.05,.01,{c:0x9b8e74});rack.ball(M.paint,x,1.32,.05,.19,.23,.19,{c});rack.cyl(M.paint,x,1.32,.05,.195,.07,{c:c===0xc63f33?0xe9e4d8:0xc63f33});}
  blocks.push({x:-4.2,z:19.4,r:.55});
  const yard=k.at(-10.6,20.4,-.2);
  for(const [x,z,s,tip] of [[0,0,1,0],[.82,.15,.92,0],[.35,.8,.95,0],[-.75,.45,.85,PI/2]]){
   const y=yard.g(x,z);
   if(tip)yard.add(G.barrel,M.wood,x,y+.4,z,.8,.95*s,.8,{rz:tip,ry:.4,c:0x7c5a3c});
   else yard.add(G.barrel,M.wood,x,y,z,.8*s,1.05*s,.8*s,{c:pick([0x7c5a3c,0x6d4b33,0x8a6545])});
   if(!tip)for(const h of [.15,.85])yard.cyl(M.metal,x,y+h*1.05*s,z,.38*s,.05,{c:0x3b3a37});
  }
  blocks.push({x:-10.4,z:20.6,r:.95});
  const traps=k.at(-5.4,21.2,.9);
  for(const [x,y,z] of [[0,0,0],[.85,0,.1],[.4,.55,.05]]){
   const s=traps.sub(x,traps.g(x,z)+y,z,rnd()*.3);
   s.box(M.wood,0,.03,0,.78,.06,.5,{c:0x5f4632});
   for(let i=0;i<5;i++)s.box(M.wood,-.36+i*.18,.28,0,.05,.48,.5,{c:0x9a7a55});
   for(const z2 of [-.24,.24])s.box(M.wood,0,.5,z2,.78,.04,.04,{c:0x9a7a55});
   s.box(M.paint,0,.27,0,.7,.42,.42,{c:0x56625a,shadow:false});
  }
  blocks.push({x:-5,z:21.3,r:.6});
  // Канат на причале и сушёная рыба на верёвке.
  for(const [x,z] of [[-8.7,23.9],[-7.3,27.3],[-8.8,29.8]]){const c=k.at(x,z);c.add(G.coil,M.paint,0,.2-c.world(0,0,0).y,0,.26,.26,.26,{rx:PI/2,c:0xb59a6a});}
  const fish=k.at(-1.3,18.1,-.5);
  for(const x of [-1.1,1.1])fish.post(M.wood,x,.75,0,.05,1.5+fish.g(x,0),{c:0x6b4c35});
  fish.line(M.paint,-1.1,1.4,0,1.1,1.4,0,.01,{c:0xb59a6a,shadow:false});
  for(let i=0;i<7;i++)fish.ball(M.metal,-.84+i*.28,1.21,0,.045,.16,.03,{c:pick([0x9aa5a8,0x8a9497,0xb3b9b0])});
 }

 // 2. СТАРЫЙ АРХИВ — полузаглублённый склеп с круглой дверью и печатью.
 {
  const f=k.at(-13,-.6,0);
  const blue=[0x7b8794,0x6e7a87,0x8892a0,0x65707c];
  f.ball(M.paint,0,-.7,-3.7,3.3,2.6,3.4,{c:0x5b6e3f});
  for(let row=0;row<8;row++)for(let i=0;i<9;i++){
   const x=-2.05+i*.51+(row%2)*.25;if(x>2.1)continue;
   if(row<6&&Math.abs(x)<1.25)continue;
   f.box(M.stone,x,.18+row*.34,-.3,.49,.32,.55,{c:pick(blue)});
  }
  f.box(M.stone,0,-.1,-.3,4.6,.4,.8,{c:0x58616b});
  for(let i=0;i<13;i++){
   const a=PI*i/12,r=1.32;
   f.box(M.stone,-cos(a)*r,1.08+sin(a)*r,-.02,.32,.42,.5,{rz:a-PI/2,c:i===6?0xa79a7c:pick(blue)});
  }
  for(const side of [-1,1]){
   f.cyl(M.stone,side*1.85,1.25,.15,.2,2.5,{c:0x9aa3ad});
   f.box(M.stone,side*1.85,2.58,.15,.55,.18,.55,{c:0x8a94a0});f.box(M.stone,side*1.85,.06,.15,.52,.16,.52,{c:0x8a94a0});
   f.box(M.stone,side*2.6,.4,-1.2+side*.2,.5,.8+.3*side,2.1,{ry:.1*side,c:0x6e7a87});
  }
  f.box(M.stone,0,2.95,-.2,4.5,.3,.7,{c:0x6a7480});
  // Круглая дверь: железо, латунное кольцо и четыре символа печати.
  const door=f.sub(0,1.12,.05,0,PI/2);
  door.cyl(M.metal,0,0,0,1.02,.14,{c:0x2c3a3b});
  door.add(G.ring,M.metal,0,.08,0,.98,.98,1.4,{rx:PI/2,c:0xb88e46});
  door.add(G.ring,M.metal,0,.09,0,.42,.42,1.5,{rx:PI/2,c:0xb88e46});
  for(let i=0;i<12;i++){const a=i*PI/6;door.cyl(M.metal,sin(a)*.86,.09,cos(a)*.86,.04,.05,{c:0x8b6d38});}
  const seal=single(scene,door,G.cyl,new T.MeshStandardMaterial({color:0x2f7f73,emissive:0x3fd9bf,emissiveIntensity:.7,roughness:.35}),0,.1,0,.3,.04,.3);
  animated.push(t=>{seal.mesh.material.emissiveIntensity=.5+.35*(.5+.5*sin(t*1.6));});
  const brass=0xd0a254, sym=door.sub(0,.12,0);
  // Якорь (верх)
  sym.box(M.metal,0,0,-.67,.035,.03,.3,{c:brass});sym.box(M.metal,0,0,-.75,.14,.03,.03,{c:brass});
  sym.add(G.ring,M.metal,0,0,-.55,.1,.1,.4,{rx:PI/2,c:brass});
  // Луна (справа)
  sym.cyl(M.metal,.66,0,0,.13,.03,{c:brass});sym.cyl(M.metal,.71,.01,-.04,.11,.035,{c:0x2c3a3b});
  // Ключ (низ)
  sym.add(G.ring,M.metal,0,0,.55,.07,.07,.4,{rx:PI/2,c:brass});sym.box(M.metal,0,0,.72,.035,.03,.22,{c:brass});
  sym.box(M.metal,.05,0,.78,.07,.03,.03,{c:brass});sym.box(M.metal,.05,0,.72,.06,.03,.03,{c:brass});
  // Волна (слева)
  for(let i=0;i<4;i++)sym.box(M.metal,-.6-i*.06,0,(i%2?.04:-.04),.08,.03,.03,{ry:i%2?.8:-.8,c:brass});
  // Плющ по фасаду.
  for(let i=0;i<46;i++){
   const x=(rnd()-.5)*4.6,y=2.2+rnd()*.9+(Math.abs(x)>1.5?-rnd()*1.8:0);
   f.add(G.blob,M.paint,x,y,.05+rnd()*.12,.16+rnd()*.12,.12+rnd()*.08,.07,{c:pick([0x3e5a33,0x4d6b3a,0x587a42,0x35502e]),shadow:false});
  }
  // Ящики с документами и разлетевшиеся бумаги.
  for(const [x,z,y,s] of [[2.85,.75,0,.62],[3.45,.45,0,.55],[3.05,.6,.6,.5],[-2.9,1,0,.58]]){
   const c=f.sub(x,f.g(x,z)+y,z,rnd()-.5);
   c.box(M.wood,0,s/2,0,s,s,s*.8,{c:0x6a4c34});c.box(M.wood,0,s+.01,0,s*1.02,.03,s*.82,{c:0x8a6b4a});
   c.box(M.paint,0,s+.03,.05,s*.7,.03,s*.5,{c:0xe4d2a6});
  }
  for(let i=0;i<14;i++){const x=(rnd()-.4)*5.6,z=.4+rnd()*2.2;f.box(M.paint,x,f.g(x,z)+.02,z,.21,.012,.29,{ry:rnd()*PI,c:pick([0xe9d9b2,0xd8c597,0xf2e6c8]),shadow:false});}
  // Упавшая колонна.
  f.cyl(M.stone,-3.2,f.g(-3.2,2.1)+.2,2.1,.2,1.6,{rz:PI/2,ry:.6,c:0x9aa3ad});
  f.cyl(M.stone,-2.3,f.g(-2.3,2.8)+.2,2.8,.2,.7,{rz:PI/2,ry:.9,c:0x939ba5});
  blocks.push({x:-13,z:-3.9,r:2.6},{x:-15.6,z:-1.8,r:.8},{x:-10.4,z:-1.8,r:.8},{x:-9.9,z:-.05,r:.6});
 }

 // 3. РЕТРАНСЛЯТОР — радиомачта с мигающим огнём, будка радиста, провода.
 {
  // Сторож ходит петлёй вокруг панели с лампами, поэтому будка и мачта стоят за его маршрутом.
  const f=k.at(14,-2.9,0);
  const hut=f.sub(0,0,-1.75);
  hut.box(M.stone,0,.1,0,2.9,.36,2.5,{c:0x5c5a55});
  for(let i=0;i<13;i++)hut.box(M.wood,-1.3+i*.217,1.2,1.15,.2,2,.07,{c:pick([0x4f7a7a,0x557f7d,0x48706f])});
  for(let i=0;i<13;i++)hut.box(M.wood,-1.3+i*.217,1.2,-1.15,.2,2,.07,{c:pick([0x4f7a7a,0x48706f])});
  for(const x of [-1.37,1.37])for(let i=0;i<11;i++)hut.box(M.wood,x,1.2,-1.08+i*.216,.07,2,.2,{c:pick([0x4f7a7a,0x557f7d])});
  hut.box(M.paint,0,1.25,0,2.6,2.1,2.2,{c:0x2e3b3a,shadow:false});
  for(let i=0;i<9;i++)hut.box(M.metal,-1.4+i*.35,2.42-.0,0,.36,.08,2.75,{rx:.14,c:i%2?0x8c8f88:0x7a7d77});
  hut.box(M.wood,.75,1.03,1.21,.75,1.75,.08,{c:0x2f4848});hut.ball(M.metal,1.02,1.03,1.27,.04,.04,.03,{c:0xc8a050});
  hut.box(M.wood,-.6,1.5,1.22,.8,.62,.06,{c:0x2f4848});hut.box(glow(0xffcf86,1.6),-.6,1.5,1.25,.66,.48,.02,{shadow:false});
  hut.box(M.paint,-.6,1.16,1.3,.9,.06,.18,{c:0x34504f});
  // Антенна-тарелка на крыше и изоляторы.
  hut.add(G.dish,M.metal,-.7,3.1,-.3,.7,.7,.7,{rx:-.7,c:0xd8d6cf});
  hut.line(M.metal,-.7,2.5,-.2,-.7,3,-.5,.04,{c:0x55585a});hut.line(M.metal,-.7,3,-.5,-.7,3.45,-.85,.015,{c:0x55585a});
  for(const x of [-.9,-.3,.3])hut.cyl(M.paint,x,2.62,1.3,.05,.12,{c:0x9ec6c0});
  // Решётчатая мачта.
  const mast=f.sub(-2.8,0,-1.2), H=9.4, legs=[0,1,2].map(i=>[sin(i*2*PI/3),cos(i*2*PI/3)]);
  const at=(i,y)=>{const w=.85*(1-y/H*.72);return [legs[i][0]*w,y,legs[i][1]*w];};
  mast.box(M.stone,0,.05,0,1.8,.3,1.8,{c:0x6a6862});
  for(let s=0;s<8;s++){
   const y1=s*H/8,y2=(s+1)*H/8,c=s%2?0xe7e2d6:0xb24a33;
   for(let i=0;i<3;i++){
    const a=at(i,y1),b=at(i,y2),n1=at((i+1)%3,y1),n2=at((i+1)%3,y2);
    mast.line(M.metal,...a,...b,.05,{c});
    mast.line(M.metal,...a,...n2,.022,{c:0x8f8f89});mast.line(M.metal,...n1,...b,.022,{c:0x8f8f89});
    mast.line(M.metal,...b,...n2,.025,{c});
   }
  }
  mast.line(M.metal,0,H,0,0,H+1.3,0,.035,{c:0x8f8f89});
  for(const y of [H*.55,H*.82])mast.add(G.box,M.metal,0,y,0,1.1,.05,.05,{c:0x8f8f89});
  for(let i=0;i<3;i++){
   const [x,z]=legs[i],gx=x*3,gz=z*3;
   mast.line(M.paint,0,H*.7,0,gx,mast.g(gx,gz)+.1,gz,.008,{c:0x2e2e2e,shadow:false});
   mast.box(M.stone,gx,mast.g(gx,gz)+.08,gz,.3,.2,.3,{c:0x6a6862});
  }
  const beacon=single(scene,mast,G.ball,new T.MeshStandardMaterial({color:0xff4a33,emissive:0xff2a14,emissiveIntensity:3,roughness:.3}),0,H+1.35,0,.13);
  const red=light(mast,0xff4030,6,9,0,H+1.2,0);
  animated.push(t=>{const on=(t*1.1)%1<.5;beacon.mesh.material.emissiveIntensity=on?3.4:.25;red.intensity=on?6:0;});
  // Провода от панели с лампами к будке и к мачте.
  f.line(M.paint,0,1.55,3.5,0,2.35,-.6,.012,{c:0x2b2b2b,shadow:false});
  f.line(M.paint,-1.2,2.3,-.6,-2.8,4,-1.2,.01,{c:0x2b2b2b,shadow:false});
  // Ящики с аккумуляторами, катушка кабеля.
  for(const [x,z] of [[1.85,-2.2],[1.85,-1.6]]){
   const b=f.sub(x,f.g(x,z),z,.1);
   b.box(M.paint,0,.25,0,.5,.5,.5,{c:0x3b3f3a});for(const d of [-.12,.12])b.cyl(M.metal,d,.53,0,.04,.07,{c:0xb5713e});
  }
  f.add(G.disc,M.wood,1.9,f.g(1.9,-3.4)+.4,-3.4,.42,.08,.42,{rx:PI/2,c:0x8a6b4a});
  f.add(G.disc,M.wood,1.9,f.g(1.9,-3.4)+.4,-3.05,.42,.08,.42,{rx:PI/2,c:0x8a6b4a});
  f.add(G.coil,M.paint,1.9,f.g(1.9,-3.4)+.4,-3.22,.27,.27,.5,{c:0x2b2b2b});
  blocks.push({x:14,z:-4.65,r:1.55},{x:11.2,z:-4.1,r:.9},{x:15.85,z:-5.6,r:.7});
 }

 // 4. ДВОР СМОТРИТЕЛЯ У МАЯКА — сарай, бочки с маслом, каменная ограда.
 {
  const f=k.at(7,-21.5,0);
  for(let i=0;i<34;i++){
   const a=PI*(.8+i*.0175*2.25),r=5+rnd()*.15,x=sin(a)*r,z=cos(a)*r;
   f.add(G.rock,M.stone,x,f.g(x,z)+.25,z,.32+rnd()*.12,.26+rnd()*.12,.3,{ry:a,c:pick([0x8f8a80,0x7d796f,0x9b958a])});
   if(i%2)f.add(G.rock,M.stone,x,f.g(x,z)+.62,z,.26,.18,.24,{ry:a,c:pick([0x8f8a80,0xa39d91])});
  }
  const shed=f.sub(3.6,f.g(3.6,-2.8),-2.8,-.45);
  shed.box(M.stone,0,.08,0,2.4,.3,1.9,{c:0x6d6a63});
  for(let i=0;i<11;i++)shed.box(M.wood,-1.05+i*.21,.95,.9,.2,1.6,.06,{c:pick([0xe8e4da,0xdcd7cb])});
  for(const z of [-.9])for(let i=0;i<11;i++)shed.box(M.wood,-1.05+i*.21,.95,z,.2,1.6,.06,{c:0xdcd7cb});
  for(const x of [-1.12,1.12])shed.box(M.wood,x,.95,0,.06,1.6,1.8,{c:0xd5d0c3});
  shed.add(G.prism,M.paint,0,1.98,0,1.3,2.7,.47,{rx:-PI/2,ry:PI/2,c:0x3f5d6a});
  shed.box(M.wood,.4,.8,.94,.6,1.3,.05,{c:0x3f5d6a});
  for(const [x,z,c] of [[-1.6,1.1,0x7d3b2c],[-1.55,1.85,0x6b3426],[-2.25,1.45,0x7d3b2c]]){
   shed.add(G.barrel,M.metal,x,0,z,.72,1.05,.72,{c});shed.cyl(M.metal,x,.95,z,.3,.04,{c:0x2a2a2a});
  }
  for(let i=0;i<4;i++)for(let j=0;j<3-Math.floor(i/2);j++)shed.cyl(M.wood,1.6,.12+i*.2,-.6+j*.22+(i%2)*.11,.1,.9,{rx:PI/2,ry:PI/2,c:pick([0x8a6845,0x7a5a3a,0x9c7a50])});
  blocks.push({x:10.4,z:-23.9,r:1.4});
 }

 // 5. КАМЕННЫЕ КОЛОКОЛА — звонница на западном мысе, шесть колоколов на ветру.
 {
  const f=k.at(-38,-12.2,0);
  const lime=[0xc9c1a8,0xbab29a,0xd3cbb3,0xa9a18b];
  for(const x of [-2.6,0,2.6]){
   for(let i=0;i<6;i++)f.box(M.stone,x+(rnd()-.5)*.05,.25+i*.5,0,.62-i*.02,.5,.62-i*.02,{ry:(rnd()-.5)*.1,c:pick(lime)});
   f.box(M.stone,x,3.1,0,.8,.2,.8,{c:0x9f977f});
   f.box(M.stone,x,-.05,0,.9,.4,.9,{c:0x8d866f});
  }
  f.box(M.wood,0,3.32,0,5.95,.26,.3,{c:0x4c3a2b});
  f.add(G.prism,M.wood,0,3.6,0,.5,6.3,.3,{rx:-PI/2,ry:PI/2,c:0x3a5a52});
  const bronze=new T.MeshStandardMaterial({color:0x6f9a84,roughness:.45,metalness:.5});
  const inner=new T.MeshStandardMaterial({color:0x3c5148,roughness:.6,metalness:.3});
  [[-2,.58],[-1.25,.48],[-.5,.4],[.5,.62],[1.3,.5],[2,.44]].forEach(([x,s],i)=>{
   f.box(M.metal,x,3.17,0,.07,.12,.07,{c:0x2d2d2d});
   const b=single(scene,f,G.bell,bronze,x,3.15,0,s,s*1.25,s);b.mesh.position.y=-s*1.25;
   const clapper=new T.Mesh(G.ball,inner);clapper.position.y=-s*1.05;clapper.scale.setScalar(s*.13);b.pivot.add(clapper);
   // swing — раскачка после удара шаром, затухает за пару секунд
   const bell={swing:0,hit:0,world:f.world(x,3.15-s*.9,0)};bells.push(bell);
   animated.push(t=>{
    const kick=bell.swing*Math.exp(-(t-bell.hit)*1.6)*sin((t-bell.hit)*7.5);
    b.pivot.rotation.x=sin(t*1.3+i*1.7)*.08+sin(t*.43+i)*.05+kick;b.pivot.rotation.z=sin(t*.9+i*2.3)*.03;
   });
  });
  // Плита с надписью перед звонницей.
  f.box(M.stone,0,.35,1.9,1.5,.7,.5,{c:0x8d866f});
  f.box(M.stone,0,.85,1.8,1.35,.95,.18,{rx:-.25,c:0xc4bca3});
  for(let i=0;i<5;i++)f.box(M.paint,(rnd()-.5)*.3,1.15-i*.15,1.9+i*.035,.8-rnd()*.3,.035,.02,{rx:-.25,c:0x5c5546,shadow:false});
  // Круг стоячих камней и вереск.
  for(let i=0;i<9;i++){
   const a=i*2*PI/9+.3,r=5.2,x=sin(a)*r,z=cos(a)*r*.85;
   if(z>2.6&&Math.abs(x)<2)continue;
   const h=1+rnd()*1.1;f.box(M.stone,x,f.g(x,z)+h/2-.1,z,.5,h,.35,{ry:a,rz:(rnd()-.5)*.12,c:pick(lime)});
  }
  for(let i=0;i<70;i++){
   const a=rnd()*2*PI,r=2.2+rnd()*4.6,x=sin(a)*r,z=cos(a)*r;
   if(z>1&&Math.abs(x)<1.2)continue;
   f.add(G.blob,M.paint,x,f.g(x,z)+.08,z,.16+rnd()*.14,.12+rnd()*.08,.16+rnd()*.12,{c:pick([0x7d5a85,0x8c6a94,0x6a4f73,0x5f7350]),shadow:false});
  }
  // Фонарь на колонне.
  f.line(M.metal,2.6,2.6,.3,2.6,2.6,.62,.03,{c:0x2b2b2b});f.box(glow(0xffcb7a,2.2),2.6,2.3,.62,.22,.36,.22,{shadow:false});
  f.add(G.cone,M.metal,2.6,2.58,.62,.2,.2,.2,{c:0x2b2b2b});
  light(f,0xffc07a,12,9,2.6,2.3,.9);
  blocks.push({x:-40.6,z:-12.2,r:.6},{x:-38,z:-12.2,r:.6},{x:-35.4,z:-12.2,r:.6},{x:-38,z:-10.3,r:.6});
 }

 // 6. ВОСТОЧНАЯ СТАНЦИЯ — шахматная площадь, фигуры-статуи и три зеркала.
 {
  const f=k.at(38,-11,0);
  f.box(M.stone,0,-.25,-.5,6.6,.6,6.6,{c:0x8a857a});
  for(let i=0;i<6;i++)for(let j=0;j<6;j++)f.box(M.stone,-2.5+i,.08,-3+j,.98,.08,.98,{c:(i+j)%2?0x2a2a30:0xe9e6df});
  f.box(M.metal,0,.1,-3.5,6.7,.06,.12,{c:0xc9a24a});f.box(M.metal,0,.1,2.5,6.7,.06,.12,{c:0xc9a24a});
  f.box(M.metal,-3.05,.1,-.5,.12,.06,6.1,{c:0xc9a24a});f.box(M.metal,3.05,.1,-.5,.12,.06,6.1,{c:0xc9a24a});
  for(const [g,x,z,s,c] of [[G.king,-2.3,-3.2,2,0x26262c],[G.rook,2.3,-3.2,1.7,0xe9e6df],[G.bishop,-2.4,1.9,1.5,0xe9e6df],[G.pawn,2.5,1.95,1.2,0x26262c]]){
   f.box(M.stone,x,.35,z,.95*s*.6,.5,.95*s*.6,{c:0x8a857a});
   f.add(g,M.stone,x,.6,z,s*.6,s,s*.6,{c});
   if(g===G.king){f.box(M.metal,x,.6+s*1.4,z,.08,.42,.08,{c:0xc9a24a});f.box(M.metal,x,.6+s*1.45,z,.28,.08,.08,{c:0xc9a24a});}
   if(g===G.rook)for(let i=0;i<6;i++){const a=i*PI/3;f.box(M.stone,x+sin(a)*.2,.6+s*1.13,z+cos(a)*.2,.14,.16,.14,{ry:a,c});}
  }
  // Три зеркала: восходное (на восток), северное, закатное (на запад).
  for(const [x,z,turn] of [[3.6,-1,-PI/2],[0,-4.1,0],[-3.6,-1,PI/2]]){
   const m=f.sub(x,f.g(x,z),z,turn);
   m.box(M.stone,0,.2,0,.7,.4,.5,{c:0x8a857a});
   for(const s of [-1,1])m.box(M.metal,s*.62,1.35,0,.09,2.1,.12,{c:0xc9a24a});
   m.box(M.metal,0,2.4,0,1.33,.1,.14,{c:0xc9a24a});m.box(M.metal,0,.38,0,1.33,.08,.14,{c:0xc9a24a});
   // Стекло — отдельный меш: его поворачивает игрок в головоломке с лучом (worldPuzzles.js).
   const glass=single(scene,m,G.box,M.mirror,0,1.39,.02,1.12,1.95,.04);glass.mesh.castShadow=false;
   mirrors.push({pivot:glass.pivot,world:m.world(0,1.39,0),turn});
   m.ball(M.metal,0,2.55,0,.09,.09,.09,{c:0xc9a24a});
  }
  // Рычаг, зажатый замком, рядом со столом.
  f.box(M.metal,1.25,.4,.6,.35,.5,.35,{c:0x3a3d40});
  f.line(M.metal,1.25,.6,.6,1.25,1.5,.2,.04,{c:0x3a3d40});f.ball(M.paint,1.25,1.52,.19,.08,.08,.08,{c:0x9e2f2a});
  for(let i=0;i<5;i++)f.add(G.ring,M.metal,1.18+i*.02,.7+i*.15,.52-i*.06,.06,.06,.12,{ry:i%2?PI/2:0,c:0x55585a});
  f.box(glow(0xfff2cf,1.8),-.7,1.25,-4.15,.18,.3,.18,{shadow:false});
  f.post(M.metal,-.7,.6,-4.15,.04,1.1,{c:0x2b2b2b});
  light(f,0xfff0d0,12,10,-.7,1.6,-3.6);
  blocks.push({x:35.7,z:-14.2,r:.55},{x:40.3,z:-14.2,r:.55},{x:35.6,z:-9.1,r:.5},{x:40.5,z:-9.05,r:.45},{x:41.6,z:-12,r:.45},{x:38,z:-15.1,r:.5},{x:34.4,z:-12,r:.45});
 }

 // 7. ПЕРЕГОВОРНАЯ ТРУБА — латунный раструб на постаменте, труба уходит к маяку.
 {
  const f=k.at(30,-20.3,0);
  f.add(G.oct,M.stone,0,.35,-.2,1.05,1,1.05,{c:0x4a5058});
  f.add(G.oct,M.stone,0,.95,-.2,.85,.25,.85,{c:0x5a616a});
  const brass=0xc19a4b,verd=0x4f8a78;
  f.line(M.metal,0,1,-.2,0,1.9,-.2,.14,{c:brass},G.cyl);
  f.line(M.metal,0,1.9,-.2,0,2.15,.15,.14,{c:brass},G.cyl);
  f.add(G.horn,M.metal,0,2.15,.15,.75,.75,.75,{rx:PI/2-.15,c:brass});
  for(const y of [1.2,1.6])f.add(G.ring,M.metal,0,y,-.2,.17,.17,.7,{rx:PI/2,c:verd});
  for(let i=0;i<9;i++){const a=rnd()*2*PI;f.ball(M.paint,cos(a)*.15,1.1+rnd()*.8,-.2+sin(a)*.15,.05,.09,.05,{c:verd,shadow:false});}
  // Кодовый замок с тремя колёсами.
  const lock=f.sub(0,.75,.85);
  lock.box(M.metal,0,0,0,.9,.4,.15,{c:0x3a3d40});
  for(const x of [-.25,0,.25]){lock.cyl(M.metal,x,.05,.08,.09,.12,{rz:PI/2,c:brass});lock.box(M.paint,x,.05,.17,.03,.08,.01,{c:0x1a1a1a,shadow:false});}
  // Труба уходит под землю в сторону маяка.
  const pipe=[[0,.3,-1.3],[-1.2,.45,-1.6],[-2.8,.45,-1.8],[-4.2,.3,-1.9],[-5.2,-.2,-1.95]];
  f.line(M.metal,0,.6,-.4,...pipe[0],.1,{c:brass},G.cyl);
  for(let i=1;i<pipe.length;i++){
   const [x1,y1,z1]=pipe[i-1],[x2,y2,z2]=pipe[i];
   f.line(M.metal,x1,y1+f.g(x1,z1),z1,x2,y2+f.g(x2,z2),z2,.1,{c:i%2?brass:0x9f8443},G.cyl);
   if(i<pipe.length-1){f.post(M.wood,x2,f.g(x2,z2)+.2,z2,.06,.4+y2,{c:0x4c3a2b});f.add(G.ring,M.metal,x2,y2+f.g(x2,z2),z2,.13,.13,.6,{ry:PI/2,c:verd});}
  }
  f.ball(M.stone,-5.2,f.g(-5.2,-1.95)+.05,-1.95,.55,.3,.5,{c:0x6b6458});
  // Фонарь на столбе.
  f.post(M.wood,1.3,1,.2,.07,2+f.g(1.3,.2),{c:0x4c3a2b});f.line(M.metal,1.3,1.95,.2,1.05,1.95,.2,.025,{c:0x2b2b2b});
  f.box(glow(0xffc27a,2.2),1.05,1.72,.2,.2,.32,.2,{shadow:false});
  light(f,0xffbf73,12,9,1.05,1.75,.5);
  blocks.push({x:30,z:-20.5,r:1.05});
 }

 // СЕВЕРНЫЙ БЕРЕГ.
 // 8. Водомер: каменный бассейн, мерная рейка, навес с запиской, камыш.
 {
  const f=k.at(-10.6,-36.4,0);
  const ring=16;
  for(let i=0;i<ring;i++){const a=i*2*PI/ring,x=sin(a)*1.55,z=cos(a)*1.55;f.box(M.stone,x,f.g(x,z)+.18,z,.62,.4,.34,{ry:a,c:pick([0x7e8a8c,0x6f7b7d,0x8c9799])});}
  f.cyl(M.water,0,f.g(0,0)+.22,0,1.42,.06,{shadow:false});
  f.cyl(M.paint,0,f.g(0,0)-.1,0,1.42,.5,{c:0x2a3a3c,shadow:false});
  const rod=f.sub(.55,f.g(.55,-.3),-.3);
  for(let i=0;i<12;i++)rod.box(M.paint,0,.1+i*.22,0,.12,.22,.04,{c:i%2?0xe9e4d8:0xb3372c});
  for(let i=0;i<23;i++)rod.box(M.paint,-.04,.1+i*.11,.025,i%2?.05:.1,.012,.01,{c:0x1c1c1c,shadow:false});
  rod.ball(M.metal,0,2.75,0,.07,.07,.07,{c:0xc8a050});
  const shelter=f.sub(-1.2,f.g(-1.2,2.1),2.1,.35);
  for(const x of [-.6,.6])shelter.post(M.wood,x,.9,0,.06,1.8,{c:0x5a4130});
  shelter.box(M.wood,0,1.85,0,1.6,.08,.7,{rx:.18,c:0x3d5b66});
  shelter.box(M.wood,0,1.1,.03,1.1,.7,.06,{c:0x6b4c35});
  shelter.box(M.paint,-.15,1.12,.07,.32,.42,.01,{rz:.05,c:0xeadab0,shadow:false});
  shelter.box(M.paint,.25,1.15,.07,.28,.3,.01,{rz:-.08,c:0xd9c79a,shadow:false});
  for(let i=0;i<34;i++){
   const a=rnd()*2*PI,r=1.8+rnd()*.7,x=sin(a)*r,z=cos(a)*r;
   if(z>1.3&&x>-2.2&&x<0)continue;
   const h=.7+rnd()*.7;
   f.line(M.paint,x,f.g(x,z),z,x+(rnd()-.5)*.2,f.g(x,z)+h,z+(rnd()-.5)*.2,.012,{c:pick([0x6f8a4c,0x7f9655,0x5d7641]),shadow:false});
   if(i%3===0)f.add(G.ball,M.paint,x,f.g(x,z)+h-.1,z,.035,.11,.035,{c:0x5b3e2a,shadow:false});
  }
  dress(f,2.6,5.5,14,18,[0x7e8a8c,0x8c9799,0x6f7b7d]);
  blocks.push({x:-10.6,z:-36.4,r:1.6});
 }

 // 9. Насосная: кирпичный дом с трубой, баки на 5 и 3 литра, маховик.
 {
  const f=k.at(-21.6,-51.6,.5);
  f.box(M.stone,0,.05,0,3.4,.4,2.9,{c:0x5d5650});
  for(let row=0;row<8;row++)for(let i=0;i<11;i++){
   const x=-1.45+i*.29+(row%2)*.14;if(x>1.5)continue;
   if(row<6&&Math.abs(x-.5)<.42)continue;
   f.box(M.brick,x,.35+row*.24,1.3,.28,.22,.12,{c:pick([0x9a4a36,0x8a3f2f,0xa85a3e,0x7d3a2b])});
  }
  f.box(M.brick,0,1.3,0,3.1,2.3,2.5,{c:0x8a4232});
  f.box(M.wood,.5,.95,1.33,.75,1.45,.06,{c:0x3e5b4a});
  f.add(G.prism,M.brick,0,2.85,0,1.65,3.4,.8,{rx:-PI/2,ry:PI/2,c:0x5e4f48});
  f.box(M.brick,-.95,2.9,-.6,.5,2.2,.5,{c:0x7d3a2b});f.box(M.stone,-.95,4.02,-.6,.62,.12,.62,{c:0x4f4a46});
  f.box(glow(0xffc88a,1.4),-.85,1.5,1.32,.5,.45,.04,{shadow:false});
  f.box(M.wood,-.85,1.5,1.35,.6,.55,.04,{c:0x2b2b2b,shadow:false});
  // Баки: большой (5 л) и малый (3 л) с отметками.
  const tank=(x,z,r,h,c,label)=>{
   f.cyl(M.metal,x,f.g(x,z)+h/2+.15,z,r,h,{c});
   for(const y of [.25,h-.1])f.add(G.ring,M.metal,x,f.g(x,z)+.15+y,z,r*1.01,r*1.01,1,{rx:PI/2,c:0x2f3b34});
   f.box(M.paint,x,f.g(x,z)+h*.6,z+r,.24,.2,.02,{c:0xe9e4d8,shadow:false});
   for(let i=0;i<label;i++)f.box(M.paint,x-.08+i*.04,f.g(x,z)+h*.6,z+r+.015,.018,.12,.01,{c:0x1c1c1c,shadow:false});
   for(const s of [-1,1])f.post(M.metal,x+s*r*.7,f.g(x,z)+.08,z,.05,.16,{c:0x2b2b2b});
  };
  tank(-1.1,2,.55,1.2,0x3e5b4a,5);tank(.1,2.15,.38,.9,0x56745f,3);
  f.line(M.metal,-1.1,1.3+f.g(-1.1,2),1.6,-1.1,1.3+f.g(-1.1,2),1.36,.06,{c:0xb5713e},G.cyl);
  f.line(M.metal,-.55,.4+f.g(-.55,2.05),2.05,-.25,.4+f.g(-.25,2.1),2.1,.05,{c:0xb5713e},G.cyl);
  f.add(G.ring,M.paint,-.4,.6+f.g(-.4,2.07),2.25,.13,.13,1,{c:0xb3372c});
  // Маховик сбоку дома.
  const wheel=f.sub(1.75,1.1,0,PI/2);
  wheel.add(G.ring,M.metal,0,0,0,.75,.75,2.4,{c:0x2d2f2f});
  for(let i=0;i<6;i++){const a=i*PI/3;wheel.line(M.metal,0,0,0,sin(a)*.74,cos(a)*.74,0,.03,{c:0x3a3d40});}
  wheel.cyl(M.metal,0,0,-.2,.1,.5,{rx:PI/2,c:0xb5713e});
  dress(f,3,6,14,16,[0x8a7d70,0x7a6f64,0x96887a]);
  blocks.push({x:-21.6,z:-51.6,r:1.9},{x:-20.5,z:-49.8,r:.6},{x:-20.2,z:-50.4,r:.45});
 }

 // 10. Караульня: будка, пюпитр с журналом, костёр с брёвнами.
 {
  const f=k.at(2,-59.4,0);
  f.box(M.stone,0,.05,0,2.4,.4,2,{c:0x5d5650});
  for(let row=0;row<8;row++){
   f.box(M.wood,0,.3+row*.26,-.92,2.2,.24,.14,{c:pick([0x4a3426,0x553c2c,0x5f4432])});
   for(const s of [-1,1])f.box(M.wood,s*1.05,.3+row*.26,0,.14,.24,1.9,{c:pick([0x4a3426,0x553c2c])});
   if(row>4||row<1)f.box(M.wood,0,.3+row*.26,.92,2.2,.24,.14,{c:pick([0x4a3426,0x553c2c])});
  }
  for(const s of [-1,1])f.box(M.wood,s*.8,.95,.92,.6,1.1,.14,{c:0x553c2c});
  f.add(G.prism,M.wood,0,2.6,0,1.4,2.6,.6,{rx:-PI/2,ry:PI/2,c:0x3a2a20});
  f.box(M.cloth,0,1.8,.98,1.2,.35,.02,{c:0x8b2e2a,shadow:false});
  // Пюпитр с открытым журналом.
  const desk=f.sub(-1.25,f.g(-1.25,2.1),2.1,.5);
  desk.post(M.wood,0,.5,0,.06,1,{c:0x4a3426});desk.box(M.wood,0,1.05,0,.6,.06,.45,{rx:-.35,c:0x553c2c});
  desk.box(M.paint,-.13,1.1,.02,.25,.02,.34,{rx:-.35,rz:.05,c:0xeadab0,shadow:false});
  desk.box(M.paint,.13,1.1,.02,.25,.02,.34,{rx:-.35,rz:-.05,c:0xe4d0a4,shadow:false});
  desk.box(M.paint,0,1.06,.0,.56,.03,.38,{rx:-.35,c:0x5a2a22});
  // Костёр.
  const fire=f.sub(1.4,f.g(1.4,2.3),2.3);
  for(let i=0;i<8;i++){const a=i*PI/4;fire.ball(M.stone,sin(a)*.5,.08,cos(a)*.5,.16,.12,.14,{c:0x4f4a46});}
  for(let i=0;i<4;i++){const a=i*PI/2+.4;fire.line(M.wood,sin(a)*.38,.05,cos(a)*.38,0,.45,0,.06,{c:0x2e2118});}
  const flame=single(scene,fire,G.cone,new T.MeshStandardMaterial({color:0xff9a3a,emissive:0xff7a1c,emissiveIntensity:3,transparent:true,opacity:.9}),0,.32,0,.22,.55,.22);
  flame.mesh.castShadow=false;
  for(const [x,z,turn] of [[-1,.1,.3],[.1,1,1.6],[.9,-.6,-.6]]){fire.cyl(M.wood,x,.18,z,.17,1.2,{rz:PI/2,ry:turn,c:0x6b4c35});}
  const ember=light(fire,0xff8a3a,10,9,0,.7,0);
  animated.push(t=>{const k=.8+.2*sin(t*13)+.12*sin(t*7.3);flame.mesh.scale.set(.22,.55*k,.22);ember.intensity=9*k;});
  dress(f,2.8,5.5,12,16,[0x7d7a70,0x6d6a61,0x8b877c]);
  blocks.push({x:2,z:-59.4,r:1.5},{x:3.4,z:-57.1,r:.6});
 }

 // 11. Сигнальная площадка: помост, флагшток, колокол, ракеты, фонарь, жаровня.
 {
  const f=k.at(20,-55,0);
  const deck=.75+Math.max(0,-Math.min(f.g(-1.6,-1.6),f.g(1.6,1.6),f.g(-1.6,1.6),f.g(1.6,-1.6)));
  for(const x of [-1.5,1.5])for(const z of [-1.5,1.5])f.post(M.wood,x,(deck+f.g(x,z))/2-.1,z,.09,deck-f.g(x,z)+.2,{c:0x4c3a2b});
  for(let i=0;i<12;i++)f.box(M.wood,0,deck,-1.5+i*.273,3.3,.07,.25,{c:pick([0x8a6b4a,0x7a5d40,0x967552])});
  for(const s of [-1,1]){f.line(M.wood,s*1.6,deck+.8,-1.6,s*1.6,deck+.8,1.2,.035,{c:0x4c3a2b});f.post(M.wood,s*1.6,deck+.4,-1.6,.04,.8,{c:0x4c3a2b});}
  f.line(M.wood,-1.6,deck+.8,-1.6,1.6,deck+.8,-1.6,.035,{c:0x4c3a2b});
  for(let i=0;i<5;i++){const z=1.75+i*.32,y=deck-(i+1)*deck/6;f.box(M.wood,0,y,z,.9,.06,.3,{c:0x7a5d40});}
  for(const s of [-1,1])f.line(M.wood,s*.47,deck,1.6,s*.47,f.g(s*.47,3.4),3.4,.05,{c:0x4c3a2b});
  // Флагшток с флагом.
  f.post(M.wood,-1.1,deck+2.5,-1.1,.06,5,{c:0xe9e4d8});f.ball(M.metal,-1.1,deck+5,-1.1,.09,.09,.09,{c:0xc8a050});
  const flagGeom=new T.PlaneGeometry(1.2,.75,8,1);flagGeom.translate(.6,0,0);
  const flag=single(scene,f,flagGeom,new T.MeshStandardMaterial({color:0xc63f33,side:T.DoubleSide,roughness:.9}),-1.1,deck+4.55,-1.1);
  const fp=flagGeom.attributes.position, fx=Array.from({length:fp.count},(_,i)=>fp.getX(i));
  animated.push(t=>{for(let i=0;i<fp.count;i++)fp.setZ(i,sin(fx[i]*4-t*5)*.12*fx[i]);fp.needsUpdate=true;flag.pivot.rotation.y=.4+sin(t*.6)*.15;});
  // Колокол на раме.
  for(const x of [.7,1.4])f.post(M.wood,x,deck+.7,-1.15,.05,1.4,{c:0x4c3a2b});
  f.box(M.wood,1.05,deck+1.42,-1.15,.85,.08,.1,{c:0x4c3a2b});
  f.add(G.bell,M.metal,1.05,deck+.93,-1.15,.36,.45,.36,{c:0xc19a4b});
  // Стойка с ракетами.
  f.box(M.wood,-1.05,deck+.35,.95,.5,.6,.25,{c:0x5a4130});
  for(let i=0;i<3;i++){const x=-1.2+i*.15;f.line(M.paint,x,deck+.4,.95,x+.1,deck+1.25,.8,.05,{c:0xb3372c},G.cyl);f.add(G.cone,M.paint,x+.11,deck+1.36,.78,.06,.2,.06,{rx:-.15,rz:-.1,c:0xe9e4d8});}
  // Сигнальный фонарь и жаровня-маяк.
  f.box(M.metal,.9,deck+.35,.9,.4,.04,.4,{c:0x2b2b2b});f.box(glow(0xffd27a,2.4),.9,deck+.6,.9,.3,.45,.3,{shadow:false});
  f.add(G.cone,M.metal,.9,deck+.95,.9,.25,.25,.25,{c:0x2b2b2b});
  for(let i=0;i<3;i++){const a=i*2*PI/3;f.line(M.metal,-2.5+sin(a)*.5,f.g(-2.5,-.2),-.2+cos(a)*.5,-2.5,1.4+f.g(-2.5,-.2),-.2,.04,{c:0x2b2b2b});}
  f.add(G.cone,M.metal,-2.5,1.6+f.g(-2.5,-.2),-.2,.4,-.35,.4,{c:0x2b2b2b});
  for(let i=0;i<5;i++)f.ball(M.wood,-2.5+(rnd()-.5)*.35,1.75+f.g(-2.5,-.2),-.2+(rnd()-.5)*.35,.12,.06,.12,{c:0x3a2a20});
  light(f,0xffcf80,11,10,.9,deck+.9,1.3);
  dress(f,3.2,6,12,14,[0x7f8580,0x6f7670,0x8d938d]);
  blocks.push({x:20,z:-55,r:1.95},{x:17.5,z:-55.2,r:.45});
 }

 // 12. Подъёмник: А-образная рама, большой шкив, трос к воде, три стойки с дисками.
 {
  const f=k.at(28.8,-35.6,-.25);
  const tar=0x3a2c22, H=5.2;
  for(const z of [-1.2,1.2]){
   f.line(M.wood,-1.5,f.g(-1.5,z),z,0,H,z,.13,{c:tar});
   f.line(M.wood,1.5,f.g(1.5,z),z,0,H,z,.13,{c:tar});
   f.line(M.wood,-.9,1.8,z,.9,1.8,z,.08,{c:tar});
  }
  f.line(M.wood,0,H,-1.35,0,H,1.35,.1,{c:0x2a201a});
  f.box(M.stone,-1.5,.1,0,.6,.4,3,{c:0x5d5650});f.box(M.stone,1.5,.1,0,.6,.4,3,{c:0x5d5650});
  const wheel=single(scene,f,G.ring,new T.MeshStandardMaterial({color:0x4b5254,roughness:.4,metalness:.5}),0,H-.15,0,1.15,1.15,2.2);
  wheel.pivot.rotation.y=PI/2;
  for(let i=0;i<8;i++){const sp=new T.Mesh(G.post,wheel.mesh.material);const a=i*PI/4;sp.position.set(sin(a)*.55,cos(a)*.55,0);sp.rotation.z=-a;sp.scale.set(.035,1.1,.035);wheel.pivot.add(sp);}
  const hub=new T.Mesh(G.cyl,M.metal);hub.rotation.x=PI/2;hub.scale.set(.15,.4,.15);hub.material=new T.MeshStandardMaterial({color:0xd9a52b,roughness:.5});wheel.pivot.add(hub);
  animated.push((t,power)=>{wheel.pivot.rotation.z=t*(power?.9:.05);});
  // Трос уходит к воде, на нём висит груз.
  f.line(M.paint,1.15,H-.15,0,8.5,-.2,0,.02,{c:0x2b2b2b,shadow:false});
  f.line(M.paint,-1.15,H-.15,0,-1.15,2.3,0,.02,{c:0x2b2b2b,shadow:false});
  f.box(M.metal,-1.15,2.05,0,.45,.5,.45,{c:0x50575a});
  for(let i=0;i<4;i++)f.box(M.paint,-1.31+i*.11,2.05,.228,.06,.48,.005,{rz:.6,c:i%2?0xd9a52b:0x1c1c1c,shadow:false});
  // Три стойки с противовесами (4 диска на левой).
  const board=f.sub(-.6,f.g(-.6,2.7),2.7,0);
  board.box(M.wood,0,.12,0,3,.25,.9,{c:0x5a4130});
  for(const x of [-1.05,0,1.05])board.post(M.metal,x,.75,0,.05,1.1,{c:0x50575a});
  // Диски-противовесы двигает игрок (stations.js); здесь только точки стоек.
  liftPosts.push(...[-1.05,0,1.05].map(x=>board.world(x,.25,0)));
  for(let i=0;i<6;i++)board.box(M.paint,-1.35+i*.55,.255,.42,.25,.01,.06,{rz:0,c:i%2?0xd9a52b:0x1c1c1c,shadow:false});
  dress(f,3,5.5,12,14,[0x6d6a64,0x7d7a73,0x5d5a55]);
  blocks.push({x:28.8,z:-35.6,r:1.6});   // на низкую доску со стойками можно встать: так до дисков дотянуться
 }

 k.flush();
 return {blocks,bells,mirrors,liftPosts,update(time,power){for(const fn of animated)fn(time,power);},
  ringBell(i,time){bells[i].swing=.45;bells[i].hit=time;}};
}

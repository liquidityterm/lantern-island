// Наполнение острова: скалы на уступах, рощи, руины, круг камней, мельница на холме,
// посты стражников, указатели и мелочи у троп.
// Почти всё собирается в общие InstancedMesh (одна отрисовка на пару «форма + материал»),
// поэтому сотни объектов почти не стоят FPS. Высокие объекты (деревья, скалы, руины)
// «расступаются», когда закрывают героя от камеры (см. cutout).
import * as T from './vendor/three.module.min.js';
import {relief,steepness,landmarks,flatSpots} from './relief.js';
import {patrols,patrolDistance} from './patrols.js';

const {sin,cos,hypot,PI,floor,min,max,abs}=Math;
let seed=70417;
const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
const pick=list=>list[floor(rnd()*list.length)];

const G={
 rock:new T.IcosahedronGeometry(1,0),
 boulder:new T.IcosahedronGeometry(1,1),
 cone:new T.ConeGeometry(1,1,7),
 trunk:new T.CylinderGeometry(.55,1,1,6),
 blob:new T.IcosahedronGeometry(1,1),
 box:new T.BoxGeometry(1,1,1),
 cyl:new T.CylinderGeometry(1,1,1,10),
 prism:new T.CylinderGeometry(1,1,1,3),
 hay:new T.CylinderGeometry(.75,1,1,10)
};
const focus={value:new T.Vector3(0,-1e4,0)};
// Части объекта между камерой и героем пропадают (с мягким «решетом» по краю),
// чтобы деревья и скалы не закрывали героя. Тени при этом остаются.
function cutout(material){
 material.onBeforeCompile=shader=>{
  shader.uniforms.cutFocus=focus;
  shader.vertexShader='varying vec3 vCutWorld;\n'+shader.vertexShader.replace('#include <project_vertex>',
   `#include <project_vertex>
   vec4 cutW=vec4(transformed,1.);
   #ifdef USE_INSTANCING
   cutW=instanceMatrix*cutW;
   #endif
   vCutWorld=(modelMatrix*cutW).xyz;`);
  shader.fragmentShader='uniform vec3 cutFocus; varying vec3 vCutWorld;\n'+shader.fragmentShader.replace('void main() {',
   `void main() {
   {
    vec3 ray=cutFocus-cameraPosition;float L=length(ray);vec3 dir=ray/max(L,.001);
    vec3 rel=vCutWorld-cameraPosition;float t=dot(rel,dir);float off=length(rel-dir*t);
    if(t>0.&&t<L-.45){
     float k=smoothstep(1.25,2.1,off);
     float bayer=mod(floor(gl_FragCoord.x)+2.*floor(gl_FragCoord.y),4.)/4.;
     if(k<bayer+.12)discard;
    }
   }`);
 };
 material.customProgramCacheKey=()=>'cutout';
 return material;
}
const std=(color,roughness=.9,o={})=>new T.MeshStandardMaterial({color,roughness,...o});

export function scenery(scene,{height,coast,pathDistance,blocks,maps={}}){
 const M={
  rock:cutout(std(0xffffff,.95,{flatShading:true})),
  boulder:std(0xffffff,.93,{flatShading:true}),
  bark:cutout(std(0x5a3d2c,.95)),
  needles:cutout(std(0xffffff,.88,{flatShading:true})),
  leaves:cutout(std(0xffffff,.86,{flatShading:true})),
  ruin:cutout(std(0xffffff,.92)),
  wood:cutout(std(0x6b4a32,.85)),
  pale:cutout(std(0x9c7a58,.8)),
  cloth:cutout(std(0xffffff,.9,{side:T.DoubleSide})),
  iron:std(0x2d2a2a,.55),
  hay:std(0xc89a4e,.98),
  coals:new T.MeshStandardMaterial({color:0xff8a3a,emissive:0xff6a1a,emissiveIntensity:2.4,roughness:.5})
 };
 if(maps.stone)for(const m of [M.rock,M.boulder,M.ruin]){m.bumpMap=maps.stone;m.bumpScale=.05;}
 if(maps.wood)for(const m of [M.bark,M.wood,M.pale]){m.bumpMap=maps.wood;m.bumpScale=.03;}

 // ── общий набор «инстансов» ───────────────────────────────────────────
 const sets=new Map(),dummy=new T.Object3D();
 function put(g,m,x,y,z,sx,sy=sx,sz=sx,ry=0,rx=0,rz=0,color=0xffffff,shadow=true){
  const key=g.uuid+m.uuid;
  if(!sets.has(key))sets.set(key,{g,m,rows:[],shadow:false});
  dummy.position.set(x,y,z);dummy.rotation.set(rx,ry,rz,'YXZ');dummy.scale.set(sx,sy,sz);dummy.updateMatrix();
  const set=sets.get(key);set.rows.push([dummy.matrix.clone(),color]);set.shadow||=shadow;
 }
 const line=(m,x1,y1,z1,x2,y2,z2,r,color)=>{
  const dx=x2-x1,dy=y2-y1,dz=z2-z1,len=hypot(dx,dy,dz);
  const q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),new T.Vector3(dx,dy,dz).normalize());
  dummy.position.set((x1+x2)/2,(y1+y2)/2,(z1+z2)/2);dummy.quaternion.copy(q);dummy.scale.set(r,len,r);dummy.updateMatrix();
  const key=G.cyl.uuid+m.uuid;if(!sets.has(key))sets.set(key,{g:G.cyl,m,rows:[],shadow:true});
  sets.get(key).rows.push([dummy.matrix.clone(),color??0xffffff]);
 };
 const added=[];
 const block=(x,z,r)=>{const b={x,z,r};blocks.push(b);added.push(b);};

 // Свободно ли место: не на тропе, не на маршруте стражника, не у заданий и не в деревне.
 const special=patrols.flatMap(p=>[...p.hideouts,...p.exits]);
 function free(x,z,r,road=3){
  if(coast(x,z)>.84||pathDistance(x,z)<road+r||patrolDistance(x,z)<r+1.7)return false;
  if(x>-17&&x<10&&z>5)return false;
  if(special.some(([a,b])=>hypot(a-x,b-z)<r+1.5))return false;
  if(flatSpots.some(([a,b,R])=>hypot(a-x,b-z)<R+r))return false;
  return !blocks.some(b=>hypot(b.x-x,b.z-z)<b.r+r+.3);
 }
 function near(x,z,r,road=3){
  for(let k=0;k<140;k++){
   const a=k*2.4,d=k*.13,px=x+cos(a)*d,pz=z+sin(a)*d;
   if(free(px,pz,r,road)&&steepness(px,pz)<.6)return [px,pz];
  }
  return null;
 }
 const rockColors=[0x6e6470,0x7d7078,0x5d5560,0x8a7c76,0x746a6a];

 // ── Руины старой крепости ────────────────────────────────────────────
 const ruinColors=[0x9b8f86,0xa89a8c,0x8a8079,0xb3a596];
 function ruin(x0,z0,w,d,turn){
  const spot=near(x0,z0,max(w,d)*.55,3.4);if(!spot)return;
  const [x,z]=spot,c=cos(turn),s=sin(turn),y0=height(x,z);
  const local=(a,b)=>[x+a*c+b*s,z-a*s+b*c];
  const walls=[[-w/2,-d/2,w/2,-d/2],[w/2,-d/2,w/2,d/2],[w/2,d/2,-w/2,d/2],[-w/2,d/2,-w/2,-d/2]];
  walls.forEach(([ax,az,bx,bz],wi)=>{
   const len=hypot(bx-ax,bz-az),n=floor(len/.5);
   for(let i=0;i<n;i++){
    const t=(i+.5)/n;
    if(wi===2&&t>.35&&t<.65)continue;            // проём-вход
    const [px,pz]=local(ax+(bx-ax)*t,az+(bz-az)*t);
    const top=.45+abs(sin(i*.7+wi))*1.9+rnd()*.5;
    for(let k=0;k<top/.3;k++)put(G.box,M.ruin,px+(rnd()-.5)*.06,height(px,pz)+.15+k*.3,pz,.56,.28,.5,turn+(wi%2?PI/2:0)+(rnd()-.5)*.08,0,0,pick(ruinColors));
    if(i%2===0)block(px,pz,.5);
   }
  });
  // упавшие колонны и обломки внутри
  for(let i=0;i<3;i++){
   const [px,pz]=local((rnd()-.5)*w*.5,(rnd()-.5)*d*.5);
   put(G.cyl,M.ruin,px,height(px,pz)+.3,pz,.28,1.8+rnd(),.28,rnd()*6,PI/2,0,pick(ruinColors));
  }
  const [cx,cz]=local(-w/2-.9,-d/2-.9);
  put(G.cyl,M.ruin,cx,height(cx,cz)+1.3,cz,.36,2.6,.36,0,0,0,0xb9ab9a);block(cx,cz,.5);
  ruins.push([x,z]);return [x,z,y0];
 }
 const ruins=[];
 for(const [x,z,w,d,t] of [[-21,-16,6.5,4.5,.3],[19,-30,5.5,5,-.5],[-3,-39,7,4,.1],[-47,-5,5,4,.8],[48,-5,5.5,4,-.4],[-8,-25,5,4,.5],[12,-49,5,4,-.2],[36,-26,5,4,.9],[-28,-58,5,4,.3]]){
  if(ruins.length<6)ruin(x,z,w,d,t);
 }

 // ── Скалы на крутых уступах ──────────────────────────────────────────
 for(let gx=-82;gx<82;gx+=1.55)for(let gz=-92;gz<22;gz+=1.55){
  const x=gx+(rnd()-.5)*1.2,z=gz+(rnd()-.5)*1.2,s=steepness(x,z);
  if(s<.95||relief(x,z)<.6||coast(x,z)>.84||rnd()<.5)continue;
  if(pathDistance(x,z)<2.4||patrolDistance(x,z)<2)continue;
  const size=(.3+rnd()*.55)*(s>1.4?1.2:1);
  put(G.boulder,M.rock,x,height(x,z)-size*.2,z,size*(1+rnd()*.5),size*(.55+rnd()*.5),size*(1+rnd()*.3),rnd()*6,rnd()*.3,rnd()*.3,pick(rockColors));
  if(size>.62)block(x,z,size*.8);
 }
 // Скальные зубцы на вершинах больших холмов (кроме холма с мельницей).
 for(const [lx,lz,lh,lr] of landmarks.slice(2)){
  for(let i=0;i<5;i++){
   const a=i*1.3+rnd(),d=lr*.42+rnd()*1.2,x=lx+cos(a)*d,z=lz+sin(a)*d;
   if(!free(x,z,1.1,2.5))continue;
   const hgt=1.6+rnd()*2.4;
   put(G.rock,M.rock,x,height(x,z)+hgt*.35,z,.7+rnd()*.5,hgt,.7+rnd()*.5,rnd()*6,(rnd()-.5)*.25,(rnd()-.5)*.25,pick(rockColors));
   block(x,z,.85);
  }
 }

 // ── Рощи: осенние лиственницы, тёмные ели и рыжие клёны ───────────────
 const groveNoise=(x,z)=>sin(x*.11+1.3)*cos(z*.13-.7)+.55*sin((x-z)*.07+2.1);
 let trees=0;
 for(let gx=-82;gx<82;gx+=2.5)for(let gz=-92;gz<22;gz+=2.5){
  const x=gx+(rnd()-.5)*2,z=gz+(rnd()-.5)*2;
  const dense=groveNoise(x,z)>.2;
  if(!(dense?rnd()<.85:rnd()<.12)||steepness(x,z)>.8||!free(x,z,.55,2.8))continue;
  const y=height(x,z),s=.75+rnd()*.6,kind=rnd();
  put(G.trunk,M.bark,x,y+1.1*s,z,.17*s,2.2*s,.17*s,rnd()*6);
  if(kind<.42){
   const c=pick([0xd39a3c,0xc7802e,0xe0b04a,0xb86d2a]);
   for(let k=0;k<3;k++)put(G.cone,M.needles,x,y+(1.6+k*.85)*s,z,(1.25-k*.33)*s,1.4*s,(1.25-k*.33)*s,rnd()*6,0,0,c);
  }else if(kind<.62){
   const c=pick([0x3f3b44,0x4a4250,0x3a3640]);
   for(let k=0;k<4;k++)put(G.cone,M.needles,x,y+(1.2+k*.75)*s,z,(1.35-k*.3)*s,1.3*s,(1.35-k*.3)*s,rnd()*6,0,0,c);
  }else{
   const c=[0xb5452e,0xd0622f,0xe08a36,0xa8382f,0xc9a040];
   for(let k=0;k<4;k++){
    const a=rnd()*6.3,r=k?.55*s:0;
    put(G.blob,M.leaves,x+cos(a)*r,y+(2.3+rnd()*.8)*s,z+sin(a)*r,(.8+rnd()*.4)*s,(.75+rnd()*.35)*s,(.8+rnd()*.4)*s,rnd()*6,0,0,pick(c));
   }
  }
  block(x,z,.38*s);trees++;
 }

 // ── Круг камней на западном холме ────────────────────────────────────
 {
  const [lx,lz]=landmarks[1],y=height(lx,lz);
  for(let i=0;i<9;i++){
   const a=i/9*PI*2,x=lx+cos(a)*3.3,z=lz+sin(a)*3.3,h=1.5+rnd()*1.1;
   put(G.box,M.ruin,x,height(x,z)+h/2-.1,z,.7,h,.42,-a+PI/2,(rnd()-.5)*.12,(rnd()-.5)*.12,pick(ruinColors));
   block(x,z,.45);
  }
  put(G.box,M.ruin,lx,y+.45,lz,2,.25,1.1,.4,0,0,0xa49685);
  put(G.box,M.ruin,lx-.6,y+.17,lz,.4,.35,.4,0,0,0,0x8a8079);put(G.box,M.ruin,lx+.6,y+.17,lz,.4,.35,.4,0,0,0,0x8a8079);
  block(lx,lz,1);
 }

 // ── Мельница на большом северном холме ──────────────────────────────
 const [mx,mz]=landmarks[0],my=height(mx,mz);
 const mill=new T.Group();mill.position.set(mx,my,mz);mill.rotation.y=.6;scene.add(mill);
 const mesh=(g,m,x,y,z,sx,sy,sz)=>{const o=new T.Mesh(g,m);o.position.set(x,y,z);o.scale.set(sx,sy,sz);o.castShadow=o.receiveShadow=true;return o;};
 mill.add(mesh(new T.CylinderGeometry(1.25,1.8,5.2,10),cutout(std(0xc9b9a0,.9)),0,2.6,0,1,1,1));
 mill.add(mesh(new T.ConeGeometry(1.65,1.7,10),cutout(std(0x7f3b32,.85)),0,6,0,1,1,1));
 mill.add(mesh(G.box,M.wood,0,1,1.72,.9,1.7,.2));
 const hub=new T.Group();hub.position.set(0,4.9,1.6);mill.add(hub);
 for(let i=0;i<4;i++){
  const arm=new T.Group();arm.rotation.z=i*PI/2;hub.add(arm);
  arm.add(mesh(G.box,M.wood,0,2.2,0,.16,4.4,.12));
  arm.add(mesh(G.box,M.cloth,.42,2.5,.05,.7,3.4,.03));
  arm.children[1].material=new T.MeshStandardMaterial({color:0xe7d6b0,roughness:.9,side:T.DoubleSide});
 }
 block(mx,mz,2.1);

 // ── Посты стражников: палатка, жаровня, бочки, флажок ─────────────────
 const braziers=[];
 for(const p of patrols){
  if(!p.camp)continue;
  const [x,z]=p.camp,y=height(x,z),turn=Math.atan2(p.path[0][0]-x,p.path[0][1]-z);
  const c=cos(turn),s=sin(turn),at=(a,b)=>[x+a*c+b*s,z-a*s+b*c];
  put(G.prism,M.cloth,x,y+.75,z,1.1,2.4,1.1,turn,PI/2,0,0xb49466);
  put(G.box,M.wood,x,y+.05,z,2,.1,2.6,turn,0,0,0x5c4230);
  block(x,z,1.3);
  const [bx,bz]=at(1.9,1);
  put(G.cyl,M.iron,bx,height(bx,bz)+.5,bz,.35,.25,.35);put(G.cyl,M.iron,bx,height(bx,bz)+.2,bz,.07,.5,.07);
  const coal=mesh(new T.SphereGeometry(.3,8,5),M.coals.clone(),bx,height(bx,bz)+.66,bz,1,.45,1);coal.castShadow=false;scene.add(coal);
  braziers.push(coal);block(bx,bz,.4);
  for(const [a,b] of [[-1.7,1.2],[-2.1,.4]]){const [ox,oz]=at(a,b);put(G.cyl,M.wood,ox,height(ox,oz)+.45,oz,.33,.9,.33,0,0,0,0x7a5a3a);}
  const [fx,fz]=at(-1.3,-1.4),fy=height(fx,fz);
  line(M.pale,fx,fy,fz,fx,fy+3.2,fz,.05);
  put(G.box,M.cloth,fx+.4*c,fy+2.85,fz-.4*s,.8,.5,.02,turn,0,0,p.colors[2]);
 }
 // Сторожевые вышки у трактов.
 for(const id of ['west','east','pump']){
  const p=patrols.find(q=>q.id===id),[cx,cz]=p.camp;
  const spot=near(cx+2.6,cz+2.6,1.3,3);if(!spot)continue;
  const [x,z]=spot,y=height(x,z);
  for(const [a,b] of [[-.8,-.8],[.8,-.8],[.8,.8],[-.8,.8]])line(M.wood,x+a,y,z+b,x+a*.7,y+4.2,z+b*.7,.09);
  put(G.box,M.pale,x,y+4.2,z,1.9,.16,1.9);
  for(const [a,b,w,d] of [[0,-.9,1.9,.08],[0,.9,1.9,.08],[-.9,0,.08,1.9],[.9,0,.08,1.9]])put(G.box,M.wood,x+a,y+4.6,z+b,w,.7,d);
  put(G.cone,M.wood,x,y+5.6,z,1.5,1,1.5,PI/4,0,0,0x6a3b2c);
  block(x,z,1.25);
 }

 // ── Мелочи у троп: стога, пни, брёвна, бочки, ящики ──────────────────
 for(let i=0;i<900;i++){
  const x=(rnd()-.5)*150,z=-90+rnd()*112,d=pathDistance(x,z);
  if(d<2.9||d>5.5||!free(x,z,.6,2.6)||steepness(x,z)>.5)continue;
  const y=height(x,z),kind=rnd();
  if(kind<.25){put(G.hay,M.hay,x,y+.55,z,.85,1.1,.85,rnd()*6);put(G.cone,M.hay,x,y+1.45,z,.66,.7,.66);block(x,z,.8);}
  else if(kind<.5){put(G.cyl,M.bark,x,y+.2,z,.32,.42,.32,rnd()*6);block(x,z,.35);}
  else if(kind<.7){const a=rnd()*6;put(G.cyl,M.bark,x,y+.22,z,.22,2.2,.22,a,PI/2,0);block(x,z,.6);}
  else if(kind<.85){put(G.cyl,M.wood,x,y+.45,z,.33,.9,.33,0,0,0,pick([0x7a5a3a,0x6a4a30]));put(G.cyl,M.wood,x+.6,y+.45,z+.2,.33,.9,.33,0,0,0,0x7a5a3a);block(x+.3,z+.1,.7);}
  else{const s=.6+rnd()*.3;put(G.box,M.wood,x,y+s/2,z,s,s,s,rnd()*6,0,0,0x8a6a44);block(x,z,s*.6);}
 }
 // Указатели на развилках.
 const signs=[[3.4,3.6,[['Архив',-13,0],['Маяк',7,-20],['Деревня',-6,14],['Станция',14,1]]],
  [7.6,-4.4,[['Маяк',7,-20],['Восток',39,-11],['Деревня',-6,14]]],
  [-15.4,-3.2,[['Колокола',-39,-11],['Архив',-13,0]]],
  [9.4,-22.6,[['Север',-12,-34],['Труба',30,-19]]]];
 for(const [x,z,boards] of signs){
  const y=height(x,z);line(M.wood,x,y,z,x,y+2.3,z,.07);
  boards.forEach(([label,tx,tz],i)=>{
   const canvas=document.createElement('canvas');canvas.width=256;canvas.height=64;
   const ctx=canvas.getContext('2d');ctx.fillStyle='#8a6a44';ctx.fillRect(0,0,256,64);
   ctx.fillStyle='#2a1c12';ctx.font='bold 38px Georgia,serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(label,128,34);
   const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;
   const board=new T.Mesh(new T.BoxGeometry(1.3,.32,.05),[M.pale,M.pale,M.pale,M.pale,new T.MeshStandardMaterial({map:tex,roughness:.85}),new T.MeshStandardMaterial({map:tex,roughness:.85})]);
   const a=Math.atan2(tx-x,tz-z);
   board.position.set(x+sin(a)*.55,y+2-i*.38,z+cos(a)*.55);board.rotation.y=a+PI/2;board.castShadow=true;scene.add(board);
  });
  block(x,z,.3);
 }

 // ── Сборка инстансов ────────────────────────────────────────────────
 const color=new T.Color();
 for(const {g,m,rows,shadow} of sets.values()){
  const im=new T.InstancedMesh(g,m,rows.length);
  rows.forEach(([matrix,c],i)=>{im.setMatrixAt(i,matrix);im.setColorAt(i,color.setHex(c));});
  im.castShadow=shadow;im.receiveShadow=true;im.computeBoundingSphere();scene.add(im);
 }
 return {
  blocks:added,trees,ruins,
  focus(p){if(p)focus.value.set(p.x,p.y+1.1,p.z);else focus.value.set(0,-1e4,0);},
  update(time){
   hub.rotation.z=time*.6;
   braziers.forEach((b,i)=>{b.material.emissiveIntensity=2+sin(time*9+i*2)*.5+sin(time*23+i)*.3;});
  }
 };
}

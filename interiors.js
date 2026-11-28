// Дома и здания, в которые можно зайти.
// Каждая комната — отдельная «декорация» глубоко под островом (y = ROOM_Y): рельеф сверху
// её полностью закрывает, а изнутри камера смотрит только вниз. Дверь снаружи переносит
// героя в комнату, дверь в комнате — обратно. Видна только та комната, где герой.
// Стены, которые оказываются между камерой и героем, плавно растворяются (как в кукольном доме).
import * as T from './vendor/three.module.min.js';

const {sin,cos,PI,hypot}=Math;
export const ROOM_Y=-60;
const ROOM_Z=-80, WALL_H=2.9;

let seed=4021;
const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
const pick=list=>list[Math.floor(rnd()*list.length)];

// ── Находки ──────────────────────────────────────────────────────────
// perk — что даёт предмет: run (бег быстрее), sneak (крадёшься быстрее), jump (прыжок выше), orb (шар летит дальше).
export const ITEMS={
 thread:{name:'Красная нитка Иво',text:'Четыре узла: так Иво считал лодки.'},
 letter:{name:'Письмо Иво',text:'«Рен, если маяк позовёт моим голосом, сначала найди журнал».'},
 boots:{name:'Лёгкие сапоги',text:'Теперь ты бегаешь быстрее.',perk:'run'},
 soles:{name:'Войлочные подошвы',text:'Теперь ты крадёшься быстрее.',perk:'sneak'},
 radiogram:{name:'Последняя радиограмма',text:'«Туман. Идём на огонь маяка. Иво».'},
 photo:{name:'Старое фото',text:'Смотрительница с девочкой. На обороте: «Мара, 7 лет».'},
 lens:{name:'Осколок линзы',text:'Теперь шар летит дальше.',perk:'orb'},
 springs:{name:'Пружинные подмётки',text:'Теперь ты прыгаешь выше.',perk:'jump'}
};

// ── Детали ───────────────────────────────────────────────────────────
const G={
 box:new T.BoxGeometry(1,1,1),cyl:new T.CylinderGeometry(1,1,1,18),ball:new T.SphereGeometry(1,18,12),
 cone:new T.ConeGeometry(1,1,14),ring:new T.TorusGeometry(1,.09,8,28),ico:new T.IcosahedronGeometry(1,0),
 plane:new T.PlaneGeometry(1,1),half:new T.SphereGeometry(1,20,10,0,PI*2,0,PI/2)
};
const cache=new Map();
function mat(color,{rough=.8,metal=0,glow=0}={}){
 const key=color+'/'+rough+'/'+metal+'/'+glow;
 if(!cache.has(key))cache.set(key,new T.MeshStandardMaterial({color,roughness:rough,metalness:metal,emissive:glow?color:0,emissiveIntensity:glow||1}));
 return cache.get(key);
}
function mesh(p,g,m,x,y,z,sx,sy=sx,sz=sx,o={}){
 const it=new T.Mesh(g,m);it.position.set(x,y,z);it.scale.set(sx,sy,sz);
 it.rotation.set(o.rx||0,o.ry||0,o.rz||0);p.add(it);return it;
}
const look=o=>({rough:o.rough,metal:o.metal,glow:o.glow});
const box=(p,c,x,y,z,sx,sy,sz,o={})=>mesh(p,G.box,mat(c,look(o)),x,y,z,sx,sy,sz,o);
const cyl=(p,c,x,y,z,r,h,o={})=>mesh(p,G.cyl,mat(c,look(o)),x,y,z,r,h,r,o);
const ball=(p,c,x,y,z,sx,sy=sx,sz=sx,o={})=>mesh(p,G.ball,mat(c,look(o)),x,y,z,sx,sy,sz,o);
const cone=(p,c,x,y,z,r,h,o={})=>mesh(p,G.cone,mat(c,look(o)),x,y,z,r,h,r,o);
const ring=(p,c,x,y,z,r,thick=1,o={})=>mesh(p,G.ring,mat(c,look(o)),x,y,z,r,r,r*thick,o);
const up=new T.Vector3(0,1,0),span=new T.Vector3();
function line(p,c,x1,y1,z1,x2,y2,z2,r,o={}){
 span.set(x2-x1,y2-y1,z2-z1);const length=span.length();
 const it=mesh(p,G.cyl,mat(c,look(o)),(x1+x2)/2,(y1+y2)/2,(z1+z2)/2,r,length,r);
 it.quaternion.setFromUnitVectors(up,span.normalize());return it;
}
function group(p,x,z,ry=0,y=0){const g=new T.Group();g.position.set(x,y,z);g.rotation.y=ry;p.add(g);return g;}
// Мягкая тень-пятно под мебелью: в комнатах нет теней от солнца.
let softMap=null;
function soft(){
 if(softMap)return softMap;
 const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d');
 const r=g.createRadialGradient(32,32,4,32,32,32);r.addColorStop(0,'rgba(0,0,0,.62)');r.addColorStop(1,'rgba(0,0,0,0)');
 g.fillStyle=r;g.fillRect(0,0,64,64);softMap=new T.CanvasTexture(c);return softMap;
}
let blobMat=null;
function blob(p,x,z,rx,rz=rx,strength=1){
 blobMat??=new T.MeshBasicMaterial({map:soft(),transparent:true,depthWrite:false,toneMapped:false});
 const m=mesh(p,G.plane,blobMat,x,.018,z,rx*2.3,rz*2.3,1,{rx:-PI/2});m.renderOrder=1;m.material=blobMat;
 if(strength!==1){m.material=blobMat.clone();m.material.opacity=strength;}
 return m;
}

// ── Мебель ───────────────────────────────────────────────────────────
// У всех предметов «перед» смотрит на +z, спинка/задняя стенка — на −z.
function table(p,x,z,w,d,ry=0,c=0x6b4632){
 const g=group(p,x,z,ry);blob(g,0,0,w*.62,d*.62);
 box(g,c,0,.76,0,w,.07,d);box(g,0x4a2f20,0,.7,0,w-.12,.06,d-.12);
 for(const i of [-1,1])for(const j of [-1,1])box(g,0x4a2f20,i*(w/2-.09),.36,j*(d/2-.09),.08,.72,.08);
 return g;
}
function chair(p,x,z,ry=0,c=0x7a5236){
 const g=group(p,x,z,ry);blob(g,0,0,.36);
 box(g,c,0,.46,0,.46,.06,.46);
 for(const i of [-1,1])for(const j of [-1,1])box(g,0x4a2f20,i*.19,.22,j*.19,.05,.44,.05);
 for(const i of [-1,1])box(g,c,i*.19,.78,-.2,.05,.62,.05);
 for(const y of [.68,.88,1.04])box(g,c,0,y,-.2,.42,.07,.04);
 return g;
}
function armchair(p,x,z,ry=0,c=0x9b3d2e){
 const g=group(p,x,z,ry);blob(g,0,0,.55);
 box(g,c,0,.38,0,.82,.3,.78);box(g,0xc4573f,0,.56,.04,.66,.1,.64);
 box(g,c,0,.86,-.33,.82,.72,.16);
 for(const i of [-1,1])box(g,c,i*.38,.62,0,.14,.3,.78);
 for(const i of [-1,1])for(const j of [-1,1])cyl(g,0x3a2418,i*.33,.1,j*.3,.04,.2);
 return g;
}
function bed(p,x,z,ry=0,quilt=[0xb0483a,0xe2b56b,0x7a4a6a]){
 const g=group(p,x,z,ry);blob(g,0,0,.7,1.2);
 box(g,0x5a3a26,0,.24,0,1.15,.3,2.1);
 box(g,0xeadfc8,0,.46,0,1.05,.16,2);
 box(g,0xf3ece0,0,.6,-.72,.78,.14,.38,{rough:.95});
 box(g,0x5a3a26,0,.68,-1.04,1.17,1,.08);ball(g,0x8a6a48,-.56,1.2,-1.04,.07);ball(g,0x8a6a48,.56,1.2,-1.04,.07);
 box(g,quilt[0],0,.56,.28,1.12,.07,1.42,{rough:.95});
 for(let i=0;i<3;i++)for(let j=0;j<4;j++)if((i+j)%2)box(g,quilt[1+(i+j)%(quilt.length-1)],(i-1)*.34,.6,-.2+j*.33,.3,.012,.3,{rough:.95});
 box(g,0x5a3a26,0,.42,1.04,1.17,.5,.07);
 return g;
}
const bookColors=[0x8c2f25,0x2f4f6e,0xc9963f,0x6e3b5a,0x3c3c46,0xa65a2a,0xd8c8a0,0x4a2a20];
function books(p,x,y,z,w,ry=0){
 const g=group(p,x,z,ry,y);let at=-w/2+.03;
 while(at<w/2-.1){
  const t=.05+rnd()*.07,h=.2+rnd()*.13;
  if(rnd()<.12){at+=.08;continue;}
  box(g,pick(bookColors),at+t/2,h/2,0,t,h,.22,{rz:rnd()<.1?.25:0,rough:.9});at+=t+.008;
 }
 return g;
}
function shelf(p,x,z,ry=0,w=1.4,h=2,c=0x6a4630,fill='books'){
 const g=group(p,x,z,ry);blob(g,0,0,w*.55,.35);
 for(const i of [-1,1])box(g,c,i*w/2,h/2,0,.06,h,.42);
 box(g,0x3f2a1d,0,h/2,-.19,w,h,.03);
 const rows=4;
 for(let i=0;i<=rows;i++)box(g,c,0,.06+i*(h-.08)/rows,0,w,.05,.42);
 for(let i=0;i<rows;i++){
  const y=.09+i*(h-.08)/rows;
  if(fill==='books'||(fill==='mixed'&&i%2))books(g,0,y,0,w-.08);
  else for(let k=0;k<Math.floor(w/.28);k++){
   const jx=-w/2+.2+k*.28,c2=pick([0xc58a3a,0xa8442d,0xe0c27a,0x8a6a9a,0xd9d2bf]);
   cyl(g,0xd9e2e4,jx,y+.13,0,.09,.24,{rough:.2});cyl(g,c2,jx,y+.09,0,.08,.16);cyl(g,0x6a4630,jx,y+.27,0,.095,.04);
  }
 }
 return g;
}
function fireplace(p,x,z,ry=0){
 const g=group(p,x,z,ry);
 const stones=[0x7d7468,0x8f857a,0x6d6459,0x9a8e80];
 for(let row=0;row<8;row++)for(let i=0;i<5;i++){
  const bx=-.8+i*.4+(row%2)*.2;if(bx>.85)continue;
  if(row<3&&Math.abs(bx)<.5)continue;
  box(g,pick(stones),bx,.16+row*.3,0,.38,.28,.62);
 }
 box(g,0x16100c,0,.48,.02,.9,.9,.5);
 box(g,0x6d6459,0,.05,.5,2.1,.1,.6);
 box(g,0x5a3a26,0,1.08,.36,2,.12,.3);
 box(g,0x7d7468,0,2.7,-.05,1.2,.6,.5);
 for(const i of [-1,1])cyl(g,0x5c3a22,i*.12,.18,.12,.07,.6,{rz:PI/2,ry:i*.4});
 const flame=cone(g,0xff8a2a,0,.42,.12,.22,.5,{glow:3});
 const core=cone(g,0xffd36a,0,.36,.15,.12,.32,{glow:4});
 for(const cx of [-.7,.7]){cyl(g,0xf1e6d0,cx,1.24,.36,.04,.2);ball(g,0xffd27a,cx,1.38,.36,.03,.05,.03,{glow:3});}
 box(g,0xc9a050,0,1.3,.36,.3,.24,.1,{metal:.6,rough:.35});
 return {g,flames:[flame,core]};
}
function rug(p,x,z,w,d,c1,c2,ry=0){
 const g=group(p,x,z,ry);
 box(g,c2,0,.012,0,w,.02,d,{rough:1});box(g,c1,0,.02,0,w-.22,.02,d-.22,{rough:1});
 for(let i=-1;i<=1;i++)box(g,c2,i*w*.27,.033,0,.24,.01,.24,{ry:PI/4,rough:1});
 return g;
}
function roundRug(p,x,z,r,c1,c2){cyl(p,c2,x,.012,z,r,.02,{rough:1});cyl(p,c1,x,.02,z,r-.12,.02,{rough:1});cyl(p,c2,x,.028,z,r*.35,.01,{rough:1});}
function barrel(p,x,z,s=1,c=0x7a4e30){
 const g=group(p,x,z);blob(g,0,0,.4*s);
 cyl(g,c,0,.45*s,0,.33*s,.9*s);cyl(g,0x5a3a22,0,.905*s,0,.3*s,.02);
 for(const y of [.18,.72])ring(g,0x2b2724,0,y*s,0,.335*s,1,{rx:PI/2,metal:.5});
 return g;
}
function crate(p,x,z,s=.6,ry=0,y=0){
 const g=group(p,x,z,ry,y);if(!y)blob(g,0,0,s*.65);
 box(g,0x8a6440,0,s/2,0,s,s,s);
 for(const i of [-1,1])box(g,0x6a4a30,0,s/2,i*(s/2+.005),s*1.02,s*.16,.02);
 box(g,0x6a4a30,0,s+.006,0,s*1.02,.02,s*.16);
 return g;
}
function chest(p,x,z,ry=0){
 const g=group(p,x,z,ry);blob(g,0,0,.6,.4);
 box(g,0x6a3f26,0,.27,0,.95,.5,.55);
 mesh(g,G.cyl,mat(0x7a4a2c),0,.52,0,.275,.95,.275,{rz:PI/2});
 for(const i of [-.3,.3])box(g,0x2b2724,i,.4,0,.06,.78,.58,{metal:.6});
 box(g,0xc9a050,0,.5,.29,.1,.12,.03,{metal:.7,rough:.3});
 return g;
}
function stove(p,x,z,ry=0){
 const g=group(p,x,z,ry);blob(g,0,0,.5);
 box(g,0x2d2a28,0,.5,0,.7,.82,.6,{metal:.4,rough:.5});box(g,0x3a3532,0,.93,0,.78,.05,.68,{metal:.4});
 box(g,0xff7a2a,0,.42,.305,.36,.05,.01,{glow:2.5});
 cyl(g,0x2d2a28,.18,1.9,-.15,.07,1.9,{metal:.4});
 cyl(g,0x6a6a6a,-.15,1.02,.05,.14,.16,{metal:.6,rough:.3});cone(g,0x6a6a6a,-.15,1.15,.05,.1,.1,{metal:.6});
 return g;
}
function lamp(p,x,y,z){
 cyl(p,0x3a2a1e,x,y,z,.06,.04);cyl(p,0xd9c9a8,x,y+.18,z,.03,.34);
 cone(p,0xf3d8a0,x,y+.42,z,.17,.2,{glow:.9});ball(p,0xffe0a0,x,y+.34,z,.06,.06,.06,{glow:3});
}
function candle(p,x,y,z){cyl(p,0xf1e6d0,x,y+.09,z,.035,.18);ball(p,0xffd27a,x,y+.22,z,.025,.045,.025,{glow:3.5});}
function hanging(p,x,z,y=2.35,c=0xb5582e){
 line(p,0x2b2724,x,y+.2,z,x,WALL_H+.3,z,.012);
 cone(p,c,x,y+.12,z,.26,.22,{metal:.5,rough:.4});ball(p,0xffe6b0,x,y,z,.09,.09,.09,{glow:3});
}
function teapot(p,x,y,z){
 ball(p,0xc0462f,x,y+.1,z,.11,.09,.11);cyl(p,0xc0462f,x,y+.2,z,.04,.04);
 line(p,0xc0462f,x+.09,y+.1,z,x+.17,y+.17,z,.018);
 for(const i of [-1,1])cyl(p,0xe9e0cc,x+i*.25,y+.04,z+.1,.04,.07);
}

// ── Стены ────────────────────────────────────────────────────────────
// Стена — группа, у которой x идёт вдоль стены, y вверх, а +z смотрит внутрь комнаты.
function window_(w,x,y,width=.95,height=1.15,sky=0xffc98a){
 box(w,0x5a3a26,x,y,.03,width+.16,height+.16,.08);
 box(w,sky,x,y,.06,width,height,.02,{glow:1.25});
 box(w,0x5a3a26,x,y,.08,.05,height,.04);box(w,0x5a3a26,x,y+height*.12,.08,width,.05,.04);
 box(w,0x6a4a32,x,y-height/2-.06,.12,width+.3,.07,.22);
 for(const i of [-1,1])box(w,0xa8442d,x+i*(width/2+.2),y+.04,.07,.2,height+.25,.03,{rough:1});
}
function picture(w,x,y,width,height,colors=[0xe0a25a,0x3c5d80,0x2a3d55]){
 box(w,0x8a6a2a,x,y,.03,width+.1,height+.1,.04,{metal:.4,rough:.4});
 box(w,colors[0],x,y+height*.2,.055,width,height*.6,.01,{rough:1});
 box(w,colors[1],x,y-height*.25,.056,width,height*.3,.01,{rough:1});
 box(w,colors[2],x+width*.15,y-height*.1,.06,width*.25,height*.15,.01,{rough:1});
}
function doorway(w){
 box(w,0x4a2f20,0,1.1,.04,1.3,2.3,.06);
 box(w,0x7a5236,0,1.05,.08,1.05,2.08,.06);
 for(const i of [-1,1])box(w,0x5a3a26,i*.25,1.05,.12,.4,1.8,.02);
 ball(w,0xc9a050,.38,1.02,.14,.05,.05,.05,{metal:.7,rough:.3});
}
// Дощатый или каменный пол и четыре стены вокруг прямоугольной комнаты.
function floor(room,w,d,style){
 const p=room.group;
 box(p,0x1a120d,0,-.12,0,w+.6,.2,d+.6);
 if(style.planks){
  const n=Math.round(w/.36),pw=w/n;
  for(let i=0;i<n;i++){
   const shift=rnd()*d;
   for(const [a,b] of [[-d/2,-d/2+shift],[-d/2+shift,d/2]])if(b-a>.05)
    box(p,pick(style.planks),-w/2+pw*(i+.5),-.01,(a+b)/2,pw-.02,.02,b-a-.02,{rough:.85});
  }
 }else{
  const t=style.tile??.8,nx=Math.round(w/t),nz=Math.round(d/t);
  for(let i=0;i<nx;i++)for(let j=0;j<nz;j++)
   box(p,pick(style.tiles),-w/2+(i+.5)*w/nx,-.01,-d/2+(j+.5)*d/nz,w/nx-.04,.02,d/nz-.04,{rough:.9});
 }
}
function walls(room,w,d,style,decor={}){
 const sides=[['back',0,-d/2,0,w],['left',-w/2,0,PI/2,d],['right',w/2,0,-PI/2,d],['front',0,d/2,PI,w]];
 for(const [name,x,z,ry,length] of sides){
  const g=group(room.group,x,z,ry);
  box(g,style.wall,0,WALL_H/2,-.1,length+.2,WALL_H,.2,{rough:.95});
  box(g,style.low??0x5a3a26,0,.45,.012,length,.9,.03,{rough:.9});
  box(g,style.trim??0x4a2f20,0,.92,.03,length,.06,.05);
  box(g,style.trim??0x4a2f20,0,WALL_H-.05,.03,length,.1,.06);
  if(style.posts)for(let i=1;i<length/1.6;i++)box(g,style.trim??0x4a2f20,-length/2+i*length/Math.ceil(length/1.6),WALL_H/2,.03,.12,WALL_H,.06);
  if(style.bricks)for(let row=0;row<9;row++)box(g,style.bricks,0,1.05+row*.2,.006,length,.012,.01,{rough:1});
  decor[name]?.(g,length);
  room.addWall(g,new T.Vector3(sin(ry),0,cos(ry)),new T.Vector3(x,0,z));
  // Низкий «плинтус», который никогда не растворяется: контур комнаты виден всегда.
  const stub=group(room.group,x,z,ry);box(stub,style.trim??0x4a2f20,0,.14,-.1,length+.2,.28,.22);
 }
}
// Круглая комната (маяк): стена из сегментов, каждый растворяется сам.
function roundWalls(room,R,style,decor){
 const n=14,seg=2*R*Math.tan(PI/n)+.05;
 for(let i=0;i<n;i++){
  const a=i*2*PI/n,x=sin(a)*R,z=cos(a)*R;
  const g=group(room.group,x,z,a+PI);
  box(g,style.wall,0,WALL_H/2,-.12,seg,WALL_H,.24,{rough:.95});
  for(const y of [.9,1.9])box(g,style.band,0,y,.005,seg,.22,.02,{rough:.95});
  decor?.(g,i);
  room.addWall(g,new T.Vector3(-sin(a),0,-cos(a)),new T.Vector3(x,0,z));
  const stub=group(room.group,x,z,a+PI);box(stub,style.band,0,.14,-.12,seg,.28,.26);
 }
}

// ── Комнаты ──────────────────────────────────────────────────────────
// Каждая функция наполняет комнату и возвращает анимацию (если есть).
const plaster={wall:0xd8c4a4,low:0x7a5236,trim:0x4a2f20,posts:true};
const builders={
 // Дом Мары: камин, кресло, стол с чаем, кровать с лоскутным одеялом.
 mara(r){
  const w=7.4,d=6;r.size(w,d);
  floor(r,w,d,{planks:[0x8a5a3a,0x95633f,0x7d5234,0x9c6b45]});
  walls(r,w,d,plaster,{
   back(g){window_(g,-2.4,1.65);window_(g,2.4,1.65);},
   left(g){window_(g,.4,1.65);for(let i=0;i<6;i++)line(g,0x9a8a6a,-1.6+i*.3,2.4,.05,-1.45+i*.3,1.2,.05,.008);for(let j=0;j<5;j++)line(g,0x9a8a6a,-1.65,2.3-j*.25,.05,-.1,2.3-j*.25,.05,.008);},
   right(g){picture(g,1.2,1.8,.8,.6);},
   front(g){doorway(g);window_(g,-2.2,1.65);}
  });
  const fire=fireplace(r.group,0,-d/2+.32);
  rug(r.group,.3,-.6,3,2.1,0xa8452f,0xe0b060);
  armchair(r.group,1,-.9,PI+.35);
  table(r.group,-2.3,.7,1.4,.95,0);chair(r.group,-2.3,1.55,PI);chair(r.group,-2.3,-.15,0);chair(r.group,-3.15,.7,PI/2);
  teapot(r.group,-2.05,.8,.75);
  for(const [x,c] of [[-2.7,0xd9572e],[-2.6,0xe8a03a],[-2.78,0xc93a2a]])ball(r.group,c,x,.86,.55,.06);
  bed(r.group,2.95,-1.75,0);
  shelf(r.group,3.45,1.2,-PI/2,1.3,1.8,0x6a4630,'jars');
  barrel(r.group,-3.2,2.4,.9);crate(r.group,3.1,2.5,.55,.3);
  hanging(r.group,-2.3,.7);
  r.light(0,2.4,-.6,0xffb070,1);
  r.block(0,-d/2+.4,1.05);r.block(-2.3,.7,.95);r.block(1,-.9,.55);r.block(2.95,-2.3,.65);r.block(2.95,-1.2,.65);
  r.block(3.45,1.2,.6);r.block(-3.2,2.4,.4);r.block(3.1,2.5,.45);
  r.item('thread',-2.45,.7,.82);
  r.prop(0,-d/2+.9,1.2,'Погреться у камина','Тепло… Огонь потрескивает.');
  r.prop(2.95,-1.2,1.2,'Посидеть на кровати','Мягко. Но спать сейчас некогда.');
  const tall=fire.flames.map(f=>f.scale.y);
  return t=>{const k=1+.18*sin(t*13)+.1*sin(t*7.7);fire.flames.forEach((f,i)=>{f.scale.y=tall[i]*k;});r.flicker(1+.12*sin(t*11)+.06*sin(t*5.3));};
 },
 // Дом Иво и Рена: две кровати, стол с письмом, кораблики, карта рифа.
 home(r){
  const w=6.6,d=5.6;r.size(w,d);
  floor(r,w,d,{planks:[0xa47a55,0x9a7050,0xb08660,0x93694a]});
  const style={wall:0x8a9bb0,low:0x5a6a80,trim:0x3d3a44};
  walls(r,w,d,style,{
   back(g){window_(g,1.7,1.7);picture(g,-1.2,1.85,1.3,.85,[0xe8d9b0,0x6a8aa8,0xb0483a]);},
   left(g){for(const [x,c] of [[-1.3,0xc9963f],[1.2,0xc9963f]])line(g,c,x-.5,.6,.06,x+.4,2.4,.06,.04);},
   right(g){window_(g,-.6,1.7);line(g,0x8a6a48,.9,.4,.08,1.3,2.5,.08,.035);box(g,0x8a6a48,1.33,2.55,.08,.18,.4,.03);},
   front(g){doorway(g);}
  });
  bed(r.group,-2.55,-1.55,PI/2,[0x2f4f6e,0xe2b56b,0xd8c8a0]);
  bed(r.group,-2.55,1.15,PI/2,[0xa8442d,0xe8d9b0,0xc9963f]);
  roundRug(r.group,.4,.2,1.2,0xc9963f,0x7a3a2a);
  table(r.group,1.8,-2.2,1.5,.8,0,0x7a5236);chair(r.group,1.8,-1.5,PI);
  lamp(r.group,2.3,.8,-2.35);books(r.group,1.25,.8,-2.4,.4);
  shelf(r.group,-.4,-2.6,0,1.2,1.5,0x6a4630,'mixed');
  // Кораблики на полке.
  for(const [x,c] of [[-.75,0xb0483a],[-.35,0xe8d9b0],[.05,0x2f4f6e]]){
   ball(r.group,c,x,1.18,-2.55,.15,.06,.06);line(r.group,0x6a4630,x,1.2,-2.55,x,1.45,-2.55,.008);box(r.group,0xf3ece0,x+.04,1.35,-2.55,.1,.16,.01);
  }
  chest(r.group,2.75,.9,-PI/2);
  hanging(r.group,.4,.2);
  r.light(.4,2.3,.2,0xffc590,.95);
  r.block(-2.55,-1.55,.95);r.block(-2.55,1.15,.95);r.block(1.8,-2.2,.85);r.block(-.4,-2.6,.6);r.block(2.75,.9,.55);
  r.item('letter',1.7,-2.2,.82);
  r.prop(-.4,-2.0,1.1,'Посмотреть кораблики','Иво сам вырезал эти кораблики.');
  r.prop(-1.2,-2.2,1.2,'Посмотреть карту','Карта рифа. Крестик у внешних камней.');
 },
 // Мастерская лодочника: перевёрнутая лодка на козлах, верстак, бочки, канаты.
 workshop(r){
  const w=8.4,d=6.4;r.size(w,d);
  floor(r,w,d,{planks:[0x6e4c34,0x7a563a,0x66452f,0x82603f]});
  const style={wall:0x8d6a4c,low:0x5c4030,trim:0x3a2618,posts:true};
  walls(r,w,d,style,{
   back(g){window_(g,2.6,1.75,1.3,1);
    // инструменты на стене: силуэты пилы, молотка, ключей
    box(g,0x6a4630,-2,1.75,.03,2.2,1.1,.04);
    box(g,0xb8bcc0,-2.6,1.8,.07,.6,.18,.01,{metal:.7,rough:.3});box(g,0x5a3a26,-2.25,1.8,.07,.14,.2,.03);
    box(g,0x5a3a26,-1.8,1.7,.07,.05,.5,.03);box(g,0x3a3a3a,-1.8,1.98,.07,.2,.08,.04,{metal:.6});
    for(let i=0;i<3;i++)box(g,0x8a8e92,-1.35+i*.12,1.75,.07,.04,.3+i*.06,.02,{metal:.7,rough:.3});
   },
   left(g){window_(g,0,1.75);for(const x of [-2,2])ring(g,0xc9a872,x,1.5,.1,.3,3,{rx:0});},
   right(g){picture(g,-1,1.8,1.1,.7,[0xe8c08a,0x3c6d90,0x6a4630]);for(let i=0;i<3;i++)line(g,0xa07a50,1.2+i*.3,.1,.15,1.5+i*.3,2.3,.06,.03);},
   front(g){doorway(g);window_(g,2.4,1.75);}
  });
  // Перевёрнутая лодка.
  for(const z of [-1.3,.8]){const s=group(r.group,0,z);for(const i of [-1,1]){line(s,0x6a4630,i*.6,0,0,i*.25,.7,0,.04);}box(s,0x7a5236,0,.72,0,1.4,.07,.14);}
  const hull=mesh(r.group,G.half,mat(0x8a4a32),0,.78,-.25,.85,.55,2.3,{rx:PI});
  hull.rotation.x=PI;
  box(r.group,0xe8d9b0,0,.62,-.25,1.72,.06,4.4,{rough:.9});
  box(r.group,0x4a2f20,0,1.34,-.25,.08,.06,4.3);
  blob(r.group,0,-.25,1,2.4);
  table(r.group,-2.2,-2.75,2.2,.7,0,0x8a6440);
  box(r.group,0x3a3a3a,-3,.9,-2.6,.18,.16,.22,{metal:.6});box(r.group,0xb8bcc0,-1.6,.82,-2.6,.5,.03,.1,{metal:.7,rough:.3});
  for(let i=0;i<6;i++)box(r.group,0xd8b88a,-2.3+rnd()*.6,.8,-2.8+rnd()*.3,.2,.01,.06,{ry:rnd()*3});
  barrel(r.group,3.5,2.5);barrel(r.group,3.55,1.7,.9,0x6a4a30);barrel(r.group,2.8,2.6,.85);
  crate(r.group,3.4,-2.6,.7,.2);crate(r.group,3.4,-2.6,.5,-.2,.7);crate(r.group,2.65,-2.75,.55,.5);
  for(let i=0;i<3;i++)ring(r.group,0xc9a872,-3.3,.05+i*.07,1.9,.28-i*.03,2,{rx:PI/2});
  for(let i=0;i<2;i++)cyl(r.group,0x5a6a8a,-3.5+i*.35,.15,2.6,.12,.3,{metal:.3});
  hanging(r.group,0,-.2,2.45);hanging(r.group,-2.2,-2.5,2.45);
  r.light(0,2.4,-.4,0xffc080,1.05);
  r.block(0,-1.5,.95);r.block(0,-.25,.95);r.block(0,1,.95);r.block(-2.2,-2.75,1.05);r.block(-1.2,-2.75,.5);
  r.block(3.5,2.2,.75);r.block(2.8,2.6,.4);r.block(3.3,-2.6,.6);r.block(2.65,-2.75,.4);r.block(-3.3,1.9,.4);
  r.item('boots',3.4,-2.6,1.22);
  r.prop(1.1,-.3,1.2,'Осмотреть лодку','Лодка почти готова. Нет только мачты.');
 },
 // Дом механика: верстак с разобранной головой сторожа, чертёж, печка, шестерёнки.
 mechanic(r){
  const w=7,d=6;r.size(w,d);
  floor(r,w,d,{planks:[0x7a5a42,0x86634a,0x6d5039,0x8f6c50]});
  const style={wall:0xa8705a,low:0x5a3a2e,trim:0x3a2a22,bricks:0x8a5646};
  walls(r,w,d,style,{
   back(g){
    // чертёж сторожа
    box(g,0x2f5a8a,-.2,1.8,.03,1.6,1,.02,{rough:1});
    for(let i=0;i<5;i++)box(g,0xe8eef4,-.6+i*.2,1.8,.045,.02,.6,.005);ball(g,0xe8eef4,.35,1.95,.045,.2,.2,.01);
    window_(g,2.2,1.75);
   },
   left(g){for(const [x,y,s] of [[-1.5,1.9,.35],[-.8,2.2,.22],[-1,1.5,.18],[1.2,2,.3]])ring(g,0x6a6a6a,x,y,.06,s,2.5,{metal:.6,rough:.4});},
   right(g){window_(g,0,1.75);},
   front(g){doorway(g);}
  });
  table(r.group,-.2,-2.5,2.4,.8,0,0x6a4a30);chair(r.group,-.2,-1.8,PI);
  // Голова сторожа на верстаке.
  const head=group(r.group,-.5,-2.5,.4,.8);
  ball(head,0x70504a,0,.25,0,.28,.25,.28,{metal:.3,rough:.5});cyl(head,0x383b36,0,.05,0,.18,.1,{metal:.4});
  const eye=ball(head,0xffb347,0,.28,.24,.08,.08,.04,{glow:2.5});
  ring(head,0xcea475,0,.28,.24,.1,2,{metal:.6});
  for(const s of [-1,1])line(head,0x2b2724,s*.2,.4,0,s*.35,.7,0,.015);
  for(let i=0;i<5;i++)ring(r.group,0x8a8a8a,.3+i*.15,.8,-2.4+rnd()*.2,.06+rnd()*.04,2,{rx:PI/2,metal:.6});
  lamp(r.group,.8,.8,-2.6);
  stove(r.group,-2.9,-2.4,PI/4);
  bed(r.group,2.8,1,PI,[0x6a4a6a,0xc9963f,0xe8d9b0]);
  shelf(r.group,-3.25,.6,PI/2,1.4,1.8,0x5a3a26,'jars');
  crate(r.group,2.8,-2.3,.6,.4);crate(r.group,2.9,-1.6,.5,-.2);
  table(r.group,-2.6,2.1,.8,.8,0,0x6a4a30);
  hanging(r.group,0,.2);
  r.light(0,2.3,-.5,0xffb878,1);
  r.block(-.2,-2.5,1.15);r.block(-2.9,-2.4,.6);r.block(2.8,1.5,.65);r.block(2.8,.5,.65);r.block(-3.25,.6,.55);
  r.block(2.8,-2.3,.5);r.block(2.9,-1.6,.45);r.block(-2.6,2.1,.55);
  r.item('soles',-2.6,2.1,.82);
  r.prop(-.5,-1.9,1.1,'Осмотреть голову сторожа','Сторож видит только перед собой. Тихие шаги он не слышит.');
  r.prop(-.2,-2,1.6,'Посмотреть чертёж','Чертёж сторожа: узкий конус обзора.');
  return t=>{eye.material.emissiveIntensity=1.5+sin(t*3)*1.2;};
 },
 // Будка радиста: большой радиоприёмник со светящейся шкалой, карта с булавками, койка.
 radio(r){
  const w=5.2,d=4.6;r.size(w,d);
  floor(r,w,d,{planks:[0x6b5a4a,0x75614f,0x5f5042,0x7c6a56]});
  const style={wall:0x55788a,low:0x3a4f5c,trim:0x26343d,posts:true};
  walls(r,w,d,style,{
   back(g){window_(g,1.5,1.75,.8,.8);
    box(g,0xe2d2a8,-1.1,1.85,.03,1.2,.8,.02,{rough:1});
    for(const [x,y,c] of [[-1.4,2,0xc0392b],[-.8,1.7,0xc0392b],[-1.2,1.65,0x2f4f6e]])ball(g,c,x,y,.05,.03);
   },
   left(g){window_(g,0,1.75,.7,.8);},
   right(g){for(let i=0;i<4;i++)box(g,0xe8e0c8,-.8+i*.3,1.6+(i%2)*.15,.03,.22,.3,.01,{rz:(i-1.5)*.1,rough:1});},
   front(g){doorway(g);}
  });
  table(r.group,.2,-1.85,1.9,.75,0,0x5a3a26);chair(r.group,.2,-1.15,PI);
  // Радиоприёмник.
  const set=group(r.group,.2,-2.0,0,.79);
  box(set,0x3a2a1e,0,.3,0,1.1,.6,.4,{rough:.6});
  const dial=box(set,0xffb04a,-.15,.38,.205,.6,.16,.01,{glow:2});
  for(let i=0;i<3;i++)cyl(set,0x1a1a1a,-.35+i*.35,.12,.21,.05,.04,{rx:PI/2});
  for(let i=0;i<5;i++)box(set,0x5a3a26,.32,.2+i*.07,.205,.25,.015,.01);
  line(set,0x8a8a8a,.4,.6,0,.7,1.3,-.1,.012);
  ring(r.group,0x2b2724,-.55,.84,-1.75,.12,2.5,{rx:PI/2});
  stove(r.group,-2,-1.7,PI/3);
  // Койка.
  const cot=group(r.group,1.85,.7,PI);box(cot,0x5a5a4a,0,.35,0,.8,.1,1.9);box(cot,0x8a7a5a,0,.42,.3,.75,.06,1.2,{rough:1});box(cot,0xe8e0c8,0,.45,-.7,.5,.08,.3);
  for(const i of [-1,1])for(const j of [-1,1])box(cot,0x3a3a3a,i*.36,.17,j*.88,.04,.34,.04);
  {const c=group(r.group,-2.15,.6,PI/2);box(c,0x6a6e70,0,.6,0,.7,1.2,.5,{metal:.5,rough:.4});for(let i=0;i<3;i++){box(c,0x5a5e60,0,.25+i*.37,.26,.62,.3,.02,{metal:.5});box(c,0xc9c0a0,0,.32+i*.37,.27,.16,.04,.02,{metal:.7});}blob(c,0,0,.5,.4);}
  hanging(r.group,.2,-.6,2.3);
  r.light(.2,2.1,-.8,0xffbb80,.85);
  r.block(.2,-1.85,1);r.block(-2,-1.7,.5);r.block(1.85,1.2,.5);r.block(1.85,.2,.5);r.block(-2.15,.6,.45);
  r.item('radiogram',.85,-1.75,.82);
  r.prop(.2,-1.2,1,'Включить радио','Шипение… и далёкий стук морзянки.');
  return t=>{dial.material.emissiveIntensity=1.6+.5*sin(t*2.2)+.25*sin(t*17);};
 },
 // Архив: каменный пол, высокие стеллажи, кафедра с книгой, свечи, сундук.
 archive(r){
  const w=9,d=7;r.size(w,d);
  floor(r,w,d,{tiles:[0x6c6a70,0x77747a,0x625f66,0x7e7a80],tile:.9});
  const style={wall:0x7b8794,low:0x56606c,trim:0x3c434c};
  walls(r,w,d,style,{
   back(g){picture(g,0,1.9,1.1,1.3,[0x8a6a4a,0x3a3a46,0xe0c8a0]);for(const x of [-1.2,1.2]){box(g,0x3a2a1e,x,1.6,.06,.12,.12,.15);candle(g,x,1.66,.08);}},
   left(g){},right(g){},front(g){doorway(g);}
  });
  for(const x of [-3.1,-1.6,1.6,3.1])shelf(r.group,x,-d/2+.25,0,1.35,2.5,0x4a3324);
  for(const z of [-.3])for(const x of [-2.6,2.6]){shelf(r.group,x,z,0,2,2.2,0x4a3324);shelf(r.group,x,z-.44,PI,2,2.2,0x4a3324);}
  shelf(r.group,-w/2+.25,1.5,PI/2,1.6,2.4,0x4a3324);shelf(r.group,w/2-.25,1.5,-PI/2,1.6,2.4,0x4a3324);
  // Кафедра с раскрытой книгой.
  const lect=group(r.group,0,.6,PI);box(lect,0x5a3a26,0,.5,0,.18,1,.18);box(lect,0x5a3a26,0,.04,0,.6,.08,.5);
  box(lect,0x6a4630,0,1.05,0,.7,.06,.5,{rx:-.3});box(lect,0xeadab0,-.15,1.1,0,.28,.02,.4,{rx:-.3,rz:.05});box(lect,0xe4d0a4,.15,1.1,0,.28,.02,.4,{rx:-.3,rz:-.05});
  blob(r.group,0,.6,.5);
  for(const [x,z] of [[-.6,1.1],[.6,1.1]]){cyl(r.group,0x3a3a3a,x,.6,z,.04,1.2,{metal:.5});candle(r.group,x,1.2,z);}
  chest(r.group,-3.6,2.6,PI/2);
  table(r.group,3.3,2.3,1.2,.8,PI/2,0x5a3a26);
  for(let i=0;i<16;i++){const x=(rnd()-.5)*6,z=(rnd()-.2)*4;box(r.group,pick([0xe9d9b2,0xd8c597,0xf2e6c8]),x,.03,z,.21,.01,.29,{ry:rnd()*PI,rough:1});}
  for(let i=0;i<4;i++)crate(r.group,-3.7+i*.08,-.3+i*.6,.45,rnd(),0);
  r.light(0,2.6,0,0xffc48a,.95);
  r.block(0,-d/2+.3,4);r.block(-2.6,-.5,.9);r.block(-1.8,-.5,.6);r.block(-3.4,-.5,.6);r.block(2.6,-.5,.9);r.block(1.8,-.5,.6);r.block(3.4,-.5,.6);
  r.block(0,.6,.45);r.block(-w/2+.25,1.5,.85);r.block(w/2-.25,1.5,.85);r.block(-3.6,2.6,.5);r.block(3.3,2.3,.7);
  r.block(-3.7,.3,.5);r.block(-3.6,1.3,.4);
  r.item('photo',3.3,2.3,.82);
  r.prop(0,1.2,1.1,'Прочитать книгу','«Маяк помнит каждый голос».');
  r.prop(0,-2.6,1.5,'Посмотреть портрет','Первая смотрительница маяка.');
 },
 // Маяк изнутри: круглая комната, винтовая лестница, стол смотрителя, бочки с маслом.
 lighthouse(r){
  const R=3.6;r.size(R*2,R*2,R);
  cyl(r.group,0x1a120d,0,-.12,0,R+.4,.2);
  for(let ring_=0;ring_<4;ring_++){
   const n=6+ring_*6,r0=ring_*.9;
   for(let i=0;i<n;i++){
    const a=(i+.5)*2*PI/n,rr=r0+.45;
    box(r.group,pick([0x8a8378,0x968e82,0x7d766c,0xa0978a]),sin(a)*rr,-.01,cos(a)*rr,.85,.02,2*PI*rr/n-.05,{ry:a,rough:.95});
   }
  }
  roundWalls(r,R,{wall:0xe3dac4,band:0x9b4a3e},(g,i)=>{
   if(i===0)doorway(g);
   if(i===4||i===10)window_(g,0,1.8,.5,.9,0xffd09a);
   if(i===7){box(g,0xe2d2a8,0,1.8,.02,.8,.6,.02,{rough:1});for(let k=0;k<4;k++)box(g,0x3a3a46,-.25+k*.17,1.8,.035,.1,.3,.005);}
  });
  // Винтовая лестница вокруг столба.
  cyl(r.group,0x7d766c,0,1.6,-.4,.28,3.4);
  for(let i=0;i<12;i++){
   const a=i*.5,y=.15+i*.22;
   const st=group(r.group,0,-.4,a,y);
   box(st,0x6a4630,.75,0,0,1.05,.08,.42);line(st,0x2b2724,1.25,0,0,1.25,.85,0,.02);
  }
  blob(r.group,0,-.4,1.3);
  table(r.group,-2.1,1.2,1.3,.75,PI/2+.6,0x5a3a26);chair(r.group,-1.45,1.75,-2.4);
  books(r.group,-2.2,.8,1.05,.4,PI/2+.6);candle(r.group,-1.9,.8,1.6);
  for(const [x,z] of [[2.4,1.4],[2.75,.6],[2.1,2.1]])barrel(r.group,x,z,.9,0x7d3b2c);
  // Ящик с запасными стёклами линзы.
  const lensBox=crate(r.group,2.2,-1.8,.7,.6);
  for(let i=0;i<3;i++)ball(lensBox,0xffe0a0,-.15+i*.15,.72,0,.1,.04,.1,{glow:.6});
  // Вешалка с плащом.
  line(r.group,0x5a3a26,-2.5,0,-1.6,-2.5,1.9,-1.6,.04);box(r.group,0xc9963f,-2.42,1.25,-1.6,.12,.9,.45,{rough:1});
  hanging(r.group,0,1.4,2.4);
  r.light(0,2.4,.8,0xffc890,1);
  r.block(0,-.4,1.35);r.block(-2.1,1.2,.8);r.block(2.4,1.4,.45);r.block(2.75,.6,.45);r.block(2.1,2.1,.4);r.block(2.2,-1.8,.55);r.block(-2.5,-1.6,.35);
  r.item('lens',-2.15,1.25,.82);
  r.prop(.9,-.7,1.2,'Подняться по лестнице','Наверху линза. Туда сейчас не нужно.');
 },
 // Насосная: машина с поршнями и маховиком, трубы, манометры, верстак.
 pump(r){
  const w=7.4,d=5.6;r.size(w,d);
  floor(r,w,d,{tiles:[0x6f6660,0x7a7069,0x655d57],tile:.7});
  const style={wall:0x8a4232,low:0x5e2f25,trim:0x3a2420,bricks:0x6a3024};
  walls(r,w,d,style,{
   back(g){line(g,0xb5713e,-3.6,2.2,.15,3.6,2.2,.15,.07,{metal:.5,rough:.4});line(g,0xb5713e,-3.6,2.45,.15,3.6,2.45,.15,.05,{metal:.5,rough:.4});},
   left(g){window_(g,0,1.8,.8,.7);},
   right(g){for(const x of [-1,0,1]){cyl(g,0xe8e0c8,x*.6,1.7,.04,.14,.04,{rx:PI/2});cyl(g,0x2b2724,x*.6,1.7,.02,.17,.04,{rx:PI/2,metal:.5});}},
   front(g){doorway(g);}
  });
  // Машина.
  const m=group(r.group,-.6,-1.6);
  box(m,0x3e4a52,0,.2,0,2.8,.4,1.4,{metal:.4,rough:.5});
  cyl(m,0x5a6a72,-.8,1,0,.45,1.3,{metal:.5,rough:.4});
  for(const y of [.5,1.5])ring(m,0xb5713e,-.8,y,0,.47,1,{rx:PI/2,metal:.6,rough:.3});
  const pistons=[];
  for(const x of [.3,.8]){cyl(m,0x6a7a82,x,.8,0,.2,.8,{metal:.6,rough:.3});pistons.push(cyl(m,0xc9c9c0,x,1.3,0,.07,.8,{metal:.8,rough:.2}));}
  const wheel=group(m,1.5,.95,0,0);wheel.position.z=.75;
  ring(wheel,0x2d2f2f,0,0,0,.7,2.5,{metal:.5});for(let i=0;i<6;i++){const a=i*PI/3;line(wheel,0x3a3d40,0,0,0,sin(a)*.68,cos(a)*.68,0,.03,{metal:.5});}
  cyl(m,0xb5713e,1.5,.95,.4,.08,.8,{rx:PI/2,metal:.6});
  const gauge=cyl(m,0xffe0a0,-.8,1.75,.2,.16,.05,{rx:PI/2,glow:1.2});ring(m,0xb5713e,-.8,1.75,.22,.17,1.5,{metal:.6});
  const needle=box(m,0x8a1a1a,-.8,1.75,.25,.02,.13,.01);
  line(m,0xb5713e,-.8,1.65,0,-.8,2.2,0,.08,{metal:.5,rough:.4});
  blob(r.group,-.6,-1.6,1.7,.9);
  // Баки и трубы.
  for(const [x,z,s] of [[3,-1.9,.5],[3,-.6,.38]]){cyl(r.group,0x5a4a6a,x,s*1.3,z,s,s*2.6,{metal:.3,rough:.5});ring(r.group,0x2f2b34,x,.2,z,s*1.02,1,{rx:PI/2});blob(r.group,x,z,s*1.2);}
  line(r.group,0xb5713e,.9,.9,-1.6,2.6,.9,-1.6,.06,{metal:.5,rough:.4});
  // Колесо вентиля и верстак.
  ring(r.group,0xb3372c,1.5,1.2,-.4,.22,1,{metal:.3});
  table(r.group,-2.6,1.6,1.4,.8,PI/2,0x6a4a30);
  for(let i=0;i<4;i++)box(r.group,0x8a8e92,-2.7+rnd()*.3,.82,1.3+i*.2,.25,.03,.05,{ry:rnd(),metal:.7,rough:.3});
  barrel(r.group,3.1,2.2,.8,0x4a4a52);crate(r.group,2.4,2.3,.55,.3);
  hanging(r.group,0,.6);
  r.light(0,2.3,0,0xffb878,1);
  r.block(-.6,-1.6,1.55);r.block(.6,-1.6,.8);r.block(-1.8,-1.6,.8);r.block(3,-1.9,.6);r.block(3,-.6,.5);
  r.block(-2.6,1.6,.7);r.block(3.1,2.2,.4);r.block(2.4,2.3,.4);
  r.item('springs',-2.6,1.75,.82);
  r.prop(-.6,-.6,1.2,'Осмотреть машину','Машина гудит. Ей нужна вода в баках.');
  return t=>{
   pistons[0].position.y=1.3+sin(t*4)*.18;pistons[1].position.y=1.3+sin(t*4+PI)*.18;
   wheel.rotation.z=-t*2.4;needle.rotation.z=sin(t*1.3)*.6;
  };
 }
};

// ── Модели находок ───────────────────────────────────────────────────
function itemModel(p,id){
 const g=new T.Group();p.add(g);
 if(id==='thread'){ring(g,0xd0302a,0,.03,0,.12,3,{rx:PI/2});for(let i=0;i<4;i++)ball(g,0xb0201a,sin(i*1.57)*.12,.04,cos(i*1.57)*.12,.03);}
 if(id==='letter'){box(g,0xf3ece0,0,.02,0,.3,.02,.2,{rough:1});box(g,0xe8dcc0,0,.035,-.04,.3,.01,.12,{rx:-.4});ball(g,0xb0201a,0,.04,.02,.035,.015,.035);}
 if(id==='boots')for(const i of [-1,1]){box(g,0x8a4a2a,i*.1,.12,0,.12,.24,.14);box(g,0x8a4a2a,i*.1,.04,.07,.12,.08,.2);}
 if(id==='soles')for(const i of [-1,1])mesh(g,G.ball,mat(0x6a5a7a,{rough:1}),i*.1,.02,0,.07,.02,.16);
 if(id==='radiogram'){box(g,0xe8e0c8,0,.01,0,.24,.01,.3,{rough:1,ry:.2});for(let i=0;i<5;i++)box(g,0x3a3a46,0,.02,-.1+i*.05,.16,.005,.01,{ry:.2});}
 if(id==='photo'){box(g,0x8a6a2a,0,.12,0,.22,.26,.03,{rx:-.3,metal:.4});box(g,0xd8c8a8,0,.12,.02,.16,.2,.01,{rx:-.3});}
 if(id==='lens')mesh(g,G.ico,mat(0xffd27a,{glow:1.6,rough:.1}),0,.12,0,.12,.16,.1);
 if(id==='springs')for(const i of [-1,1])for(let k=0;k<4;k++)ring(g,0xb8bcc0,i*.1,.03+k*.045,0,.06,2,{rx:PI/2,metal:.8,rough:.2});
 // Золотистое кольцо-ореол, чтобы находку было видно с высоты камеры.
 const halo=mesh(g,G.ring,mat(0xffd27a,{glow:2}),0,.01,0,.26,.26,.4,{rx:PI/2});
 return {g,halo};
}

// ── Двери на острове ─────────────────────────────────────────────────
// angle — куда смотрит дверь наружу (0 = на +z). Дома у причала берутся из world.houses.
function outsideDoors(world){
 const [mara,home,workshop,mechanic]=world.houses.map(h=>{
  const a=h.rotation.y,depth=h.userData.depth/2+.07;
  return {x:h.position.x+sin(a)*depth,z:h.position.z+cos(a)*depth,angle:a};
 });
 const at=(cx,cz,a,lx,lz)=>({x:cx+lx*cos(a)+lz*sin(a),z:cz-lx*sin(a)+lz*cos(a),angle:a});
 return [
  {id:'mara',label:'Дом Мары',...mara},
  {id:'home',label:'Дом Иво и Рена',...home},
  {id:'workshop',label:'Мастерская лодочника',...workshop},
  {id:'mechanic',label:'Дом механика',...mechanic},
  {id:'radio',label:'Будка радиста',...at(14,-4.65,0,.75,1.21)},
  {id:'archive',label:'Старый архив',...at(-13,-.6,0,0,.05),open:step=>step>=2,locked:'Дверь заперта печатью. Сначала открой печать.'},
  {id:'lighthouse',label:'Маяк',...at(7,-21.5,0,0,1.96),open:step=>step>=5,locked:'Маяк пока закрыт. Сначала разберись с голосами.'},
  {id:'pump',label:'Насосная',...at(-21.6,-51.6,.5,.5,1.33)}
 ];
}

export function createInteriors(world,{height,outsidePass}){
 const {scene}=world;
 const rooms=new Map();
 const ids=['mara','home','workshop','mechanic','radio','archive','lighthouse','pump'];
 const sharedLight=new T.PointLight(0xffb070,0,18,1.4);sharedLight.position.set(0,ROOM_Y-20,0);scene.add(sharedLight);
 ids.forEach((id,i)=>{
  const origin=new T.Vector3(-77+i*22,ROOM_Y,ROOM_Z);
  const group=new T.Group();group.position.copy(origin);group.visible=false;scene.add(group);
  const room={id,origin,group,walls:[],blocks:[],items:[],props:[],w:6,d:6,round:0,lightAt:new T.Vector3(),lightColor:0xffb070,lightPower:1,glowK:1,
   size(w,d,round=0){room.w=w;room.d=d;room.round=round;},
   addWall(g,normal,center){room.walls.push({g,normal,center,fade:1,materials:[]});},
   block(x,z,r){room.blocks.push({x,z,r});},
   light(x,y,z,color,power){room.lightAt.set(x,y,z);room.lightColor=color;room.lightPower=power;},
   flicker(v){room.glowK=v;},
   item(itemId,x,z,y){const model=itemModel(group,itemId);model.g.position.set(x,y,z);room.items.push({id:itemId,x,z,y,...model});},
   prop(x,z,r,hint,text){room.props.push({x,z,r,hint,text});}
  };
  room.animate=builders[id](room);
  // Коврик у выхода: тёплая полоска света показывает, где дверь.
  const exitZ=room.round?room.round:room.d/2;
  box(group,0x8a3a2a,0,.03,exitZ-.45,1.2,.02,.7,{rough:1});
  room.exitMark=box(group,0xffc070,0,.045,exitZ-.1,1,.012,.08,{glow:1.6});
  room.exit={x:0,z:exitZ-.35};
  room.spawn={x:0,z:exitZ-1.55};
  // У каждой стены свои копии материалов, чтобы растворять стены по отдельности.
  for(const wall of room.walls){
   const copies=new Map();
   wall.g.traverse(m=>{
    if(!m.isMesh)return;
    if(!copies.has(m.material)){const c=m.material.clone();c.transparent=true;copies.set(m.material,c);wall.materials.push(c);}
    m.material=copies.get(m.material);
   });
  }
  rooms.set(id,room);
 });
 // Пятно-тень под героем внутри.
 const heroShadow=blob(scene,0,0,.45);heroShadow.visible=false;

 const doors=outsideDoors(world).map(door=>({open:()=>true,...door,room:rooms.get(door.id)}));
 // Полоска тёплого света под дверью снаружи: «сюда можно войти».
 for(const door of doors){
  const strip=box(scene,0xffc070,door.x+sin(door.angle)*.12,height(door.x,door.z)+.06,door.z+cos(door.angle)*.12,.9,.05,.1,{glow:2.2,ry:door.angle});
  strip.rotation.y=door.angle;door.strip=strip;
 }

 let current=null,outside=null,saved=null;
 const got=new Set();
 const local=(p,room)=>({x:p.x-room.origin.x,z:p.z-room.origin.z});
 const camLocal=new T.Vector3(),toCam=new T.Vector3();

 function doorNear(p){
  let best=null,bestD=1.75;
  for(const door of doors){const d=hypot(door.x-p.x,door.z-p.z);if(d<bestD){best=door;bestD=d;}}
  return best;
 }
 // Ближайшая свободная точка перед дверью (перед некоторыми дверями стоят ящики или будка).
 function outsideSpot(door){
  for(let k=.9;k<3;k+=.15)for(const turn of [0,.4,-.4,.8,-.8,1.2,-1.2,1.6,-1.6]){
   const a=door.angle+turn,x=door.x+sin(a)*k,z=door.z+cos(a)*k;
   if(outsidePass(x,z))return {x,z};
  }
  return {x:door.x+sin(door.angle)*3,z:door.z+cos(door.angle)*3};
 }
 function nearInside(p){
  const room=current,q=local(p,room);
  const item=room.items.find(it=>!got.has(it.id)&&hypot(it.x-q.x,it.z-q.z)<1.55);
  if(item)return {kind:'item',item,hint:'Взять: '+ITEMS[item.id].name};
  if(hypot(room.exit.x-q.x,room.exit.z-q.z)<1)return {kind:'exit',hint:'Выйти наружу'};
  const prop=room.props.filter(pr=>hypot(pr.x-q.x,pr.z-q.z)<pr.r).sort((a,b)=>hypot(a.x-q.x,a.z-q.z)-hypot(b.x-q.x,b.z-q.z))[0];
  if(prop)return {kind:'prop',text:prop.text,hint:prop.hint};
  return null;
 }
 function setIndoorLight(room){
  const {hemi,sun,fill}=world.lights;
  saved={hemi:hemi.intensity,hemiSky:hemi.color.clone(),hemiGround:hemi.groundColor.clone(),sun:sun.intensity,fill:fill.intensity,
   background:scene.background?.clone?.()??null,fog:scene.fog?.color.clone()};
  hemi.intensity=1.15;hemi.color.set(0xffe6c8);hemi.groundColor.set(0x6a4a36);sun.intensity=.0;fill.intensity=.12;
  if(scene.background?.isColor)scene.background.set(0x120d0a);
  scene.fog?.color.set(0x120d0a);
  sharedLight.color.set(room.lightColor);sharedLight.position.copy(room.lightAt).add(room.origin);
 }
 function restoreLight(){
  if(!saved)return;
  const {hemi,sun,fill}=world.lights;
  hemi.intensity=saved.hemi;hemi.color.copy(saved.hemiSky);hemi.groundColor.copy(saved.hemiGround);sun.intensity=saved.sun;fill.intensity=saved.fill;
  if(saved.background&&scene.background?.isColor)scene.background.copy(saved.background);
  if(saved.fog)scene.fog.color.copy(saved.fog);
  sharedLight.intensity=0;saved=null;
 }
 return {
  doors,ITEMS,got,
  get room(){return current;},
  floor:()=>ROOM_Y,
  floorSound(){return current?.id==='archive'||current?.id==='lighthouse'||current?.id==='pump'?'stone':'wood';},
  doorNear,outsideSpot,
  // Подсказка «E · …» рядом с дверью снаружи или с предметом внутри.
  hint(p,step){
   if(current)return nearInside(p)?.hint??null;
   const door=doorNear(p);
   if(!door||!door.open(step))return null;
   return 'Войти: '+door.label;
  },
  use(p){return current?nearInside(p):null;},
  enter(door){
   const room=door.room;
   outside={door};
   current=room;room.group.visible=true;setIndoorLight(room);
   for(const wall of room.walls){wall.fade=1;wall.g.visible=true;for(const m of wall.materials)m.opacity=1;}
   heroShadow.visible=true;
   return {x:room.origin.x+room.spawn.x,y:ROOM_Y,z:room.origin.z+room.spawn.z,ry:PI};
  },
  exit(){
   const room=current,door=outside?.door;
   if(room){room.group.visible=false;}
   current=null;outside=null;heroShadow.visible=false;restoreLight();
   if(!door)return null;
   return {...outsideSpot(door),ry:door.angle};
  },
  pass(x,z){
   const room=current;if(!room)return true;
   const q=local({x,z},room),m=.38;
   if(room.round){if(hypot(q.x,q.z)>room.round-m)return false;}
   else if(Math.abs(q.x)>room.w/2-m||Math.abs(q.z)>room.d/2-m)return false;
   return !room.blocks.some(b=>hypot(q.x-b.x,q.z-b.z)<b.r+.17);
  },
  take(id){got.add(id);const room=current;const it=room?.items.find(i=>i.id===id);if(it)it.g.visible=false;},
  restore(list=[]){
   got.clear();for(const id of list)if(ITEMS[id])got.add(id);
   for(const room of rooms.values())for(const it of room.items)it.g.visible=!got.has(it.id);
  },
  reset(){if(current){current.group.visible=false;current=null;outside=null;heroShadow.visible=false;restoreLight();}},
  update(dt,time,cam,player,step){
   for(const door of doors)door.strip.visible=door.open(step)&&!current;
   if(!current)return;
   const room=current;
   room.animate?.(time);
   sharedLight.intensity=18*room.lightPower*room.glowK;
   for(const it of room.items){
    if(!it.g.visible)continue;
    it.g.position.y=it.y+.06+sin(time*2.4+it.x)*.04;it.g.rotation.y=time*.9;
    it.halo.scale.setScalar(.26*(1+.12*sin(time*4)));
   }
   room.exitMark.material.emissiveIntensity=1.2+.6*sin(time*3);
   // Стена растворяется, если камера оказалась по ту сторону от неё.
   camLocal.copy(cam.position).sub(room.origin);
   for(const wall of room.walls){
    toCam.copy(camLocal).sub(wall.center);toCam.y=0;
    const behind=toCam.dot(wall.normal)<.25;
    const target=behind?0:1;
    wall.fade+=(target-wall.fade)*Math.min(1,dt*8);
    wall.g.visible=wall.fade>.03;
    for(const m of wall.materials)m.opacity=wall.fade;
   }
   const p=player.root.position;
   heroShadow.position.set(p.x,ROOM_Y+.02,p.z);
   const lift=Math.max(0,p.y-ROOM_Y);heroShadow.scale.set(1.05/(1+lift*.6),1.05/(1+lift*.6),1);
  }
 };
}

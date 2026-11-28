// Персонажи: детализированные модели из примитивов и процедурная анимация.
// Скелет собран из групп (таз, позвоночник, шея, голова, плечи, локти, кисти, бёдра, колени, стопы).
// Ноги ставятся на рельеф через двухзвенную IK, стопы «прилипают» к земле в фазе опоры.
// Походка плавно смешивается между покоем, шагом, бегом, крадущимся шагом и оглушением.
import * as T from './vendor/three.module.min.js';
import {height,groundShadow} from './world.js';

const {sin,cos,PI,hypot,atan2,max,min,exp,abs,random}=Math;
const {clamp,smoothstep:smooth,lerp}=T.MathUtils;
const damp=(a,b,rate,dt)=>a+(b-a)*(1-exp(-rate*dt));
const wrap=a=>atan2(sin(a),cos(a));

// ---------- общая геометрия ----------
const cache=new Map();
const cached=(key,make)=>{if(!cache.has(key))cache.set(key,make());return cache.get(key);};
const SPH=()=>cached('s',()=>new T.SphereGeometry(1,16,11));
const SPH_HI=()=>cached('sh',()=>new T.SphereGeometry(1,26,18));
const HEMI=()=>cached('hemi',()=>new T.SphereGeometry(1,16,8,0,2*PI,0,PI/2));
const CYL=()=>cached('c',()=>new T.CylinderGeometry(1,1,1,14));
const BOX=()=>cached('b',()=>new T.BoxGeometry(1,1,1));
const CONE=()=>cached('cone',()=>new T.ConeGeometry(1,1,12));
const RING=()=>cached('ring',()=>new T.TorusGeometry(1,.3,8,20));

// Сегмент конечности с мышечным профилем: от сустава (y=0) вниз на длину len, со скруглёнными концами.
function limbGeo(len,r0,r1,bulge=0,at=.35,radial=12){
 return cached(`l${len}|${r0}|${r1}|${bulge}|${at}|${radial}`,()=>{
  const pts=[];
  for(let i=0;i<=4;i++){const a=PI/2*i/4;pts.push(new T.Vector2(r0*sin(a),r0*cos(a)));}
  for(let i=1;i<10;i++){const t=i/10;pts.push(new T.Vector2(lerp(r0,r1,t)+bulge*exp(-(((t-at)/.27)**2)),-t*len));}
  for(let i=0;i<=4;i++){const a=PI/2*i/4;pts.push(new T.Vector2(r1*cos(a),-len-r1*sin(a)));}
  return new T.LatheGeometry(pts.reverse(),radial);
 });
}
// Корпус: профиль от таза до основания шеи.
function torsoGeo(){
 return cached('torso',()=>{
  const p=[[0,.475],[.065,.47],[.12,.445],[.16,.41],[.176,.35],[.172,.27],[.158,.17],[.146,.08],[.148,0],[.152,-.08],[.14,-.13],[0,-.15]];
  return new T.LatheGeometry(p.reverse().map(([r,y])=>new T.Vector2(r,y)),20);
 });
}
// Полоса подола/юбки: дуга цилиндра, верх в начале координат, низ расширяется наружу.
function panelGeo(r,flare,len,arc){
 return cached(`p${r}|${flare}|${len}|${arc}`,()=>new T.CylinderGeometry(r,r+flare,len,4,2,true,-arc/2,arc).translate(0,-len/2,-r));
}

// ---------- параметры героев ----------
const KINDS={
 hero:{width:1,hipW:.092,stepW:.105,sway:.022,roll:.045,yaw:.1,coatLen:.4,coatGap:.42,coatPanels:9,flare:.05,
  iris:0x4b6b55,trousers:0x343a3b,boots:0x2b231e,idleArms:[0,.18,0],armOut:.07,armSwing:1},
 mara:{width:.9,hipW:.08,stepW:.07,sway:.03,roll:.075,yaw:.08,coatLen:.7,coatGap:0,coatPanels:12,flare:.12,
  iris:0x5c4a30,trousers:0x2f2a2d,boots:0x3b2b22,idleArms:[-.2,.7,-.05],armOut:.05,armSwing:.8},
 guard:{width:1.14,hipW:.1,stepW:.13,sway:.034,roll:.035,yaw:.07,coatLen:.6,coatGap:.22,coatPanels:11,flare:.08,
  iris:0x3d4753,trousers:0x2a2b2e,boots:0x221e1b,idleArms:[.04,.26,.02],armOut:.11,armSwing:.85,glove:true}
};

function materials(p,K){
 const s=(color,roughness=.86,extra={})=>new T.MeshStandardMaterial({color,roughness,...extra});
 const lip=new T.Color(p[2]).lerp(new T.Color(0x9a4a45),.45).multiplyScalar(.86);
 return {
  coat:s(p[0],.88),coatSide:s(p[0],.9,{side:T.DoubleSide}),accent:s(p[1],.8),accentSide:s(p[1],.82,{side:T.DoubleSide}),
  skin:s(p[2],.6),hair:s(p[3],.72),lip:s(lip,.5),mouth:s(0x3a1d1b,.7),
  trousers:s(K.trousers,.92),boots:s(K.boots,.52),sole:s(0x17130f,.9),leather:s(0x4f3a2a,.6),
  brass:s(0xc49a4e,.36,{metalness:.6}),iron:s(0x2a2f2c,.5,{metalness:.4}),white:s(0xebe5d6,.32),
  iris:s(K.iris,.28),pupil:s(0x0b0b0c,.2),shirt:s(0xdacfb6,.85),glove:s(0x2a2521,.6),
  glass:new T.MeshStandardMaterial({color:0xffc66e,emissive:0xffb047,emissiveIntensity:2.4,roughness:.3})
 };
}

function part(parent,geo,mat,x=0,y=0,z=0,sx=1,sy=sx,sz=sx,live=false){
 const m=new T.Mesh(geo,mat);m.position.set(x,y,z);m.scale.set(sx,sy,sz);
 m.castShadow=true;m.receiveShadow=true;m.userData.live=live;parent.add(m);return m;
}
function group(parent,x=0,y=0,z=0){const g=new T.Group();g.position.set(x,y,z);parent.add(g);return g;}
// Отрезок-цилиндр между двумя точками (ремни, дужки).
function strap(parent,mat,a,b,r){
 const d=b.clone().sub(a),m=part(parent,CYL(),mat,(a.x+b.x)/2,(a.y+b.y)/2,(a.z+b.z)/2,r,d.length(),r);
 m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d.normalize());return m;
}

// Сливает неподвижные детали одной кости с одним материалом в один меш: меньше вызовов отрисовки.
function bake(root){
 const parents=new Set();
 root.traverse(o=>{if(o.isMesh&&!o.userData.live)parents.add(o.parent);});
 for(const p of parents){
  const byMat=new Map();
  for(const c of p.children)if(c.isMesh&&!c.userData.live){
   if(!byMat.has(c.material))byMat.set(c.material,[]);
   byMat.get(c.material).push(c);
  }
  for(const [mat,list] of byMat){
   if(list.length<2)continue;
   const parts=list.map(m=>{
    m.updateMatrix();
    const src=m.geometry.index?m.geometry.toNonIndexed():m.geometry;
    const g=new T.BufferGeometry();
    g.setAttribute('position',src.attributes.position.clone());
    g.setAttribute('normal',src.attributes.normal.clone());
    return g.applyMatrix4(m.matrix);
   });
   const total=parts.reduce((n,g)=>n+g.attributes.position.count,0);
   const pos=new Float32Array(total*3),nor=new Float32Array(total*3);
   let at=0;
   for(const g of parts){pos.set(g.attributes.position.array,at*3);nor.set(g.attributes.normal.array,at*3);at+=g.attributes.position.count;g.dispose();}
   const merged=new T.BufferGeometry();
   merged.setAttribute('position',new T.BufferAttribute(pos,3));merged.setAttribute('normal',new T.BufferAttribute(nor,3));
   merged.computeBoundingSphere();
   const mesh=new T.Mesh(merged,mat);mesh.castShadow=mesh.receiveShadow=true;
   for(const m of list)p.remove(m);
   p.add(mesh);
  }
 }
}

// ---------- голова и лицо ----------
function buildHead(head,M,kind){
 const face={eyes:[],lids:[],brows:[]};
 part(head,SPH_HI(),M.skin,0,.11,.008,.102,.128,.114);            // череп
 part(head,SPH(),M.skin,0,.045,.035,.083,.068,.084);              // челюсть
 part(head,SPH(),M.skin,0,.028,.074,.036,.028,.034);              // подбородок
 part(head,SPH(),M.skin,0,.104,.112,.016,.03,.022);               // спинка носа
 part(head,SPH(),M.skin,0,.083,.121,.02,.017,.018);               // кончик носа
 for(const side of [-1,1]){
  part(head,SPH(),M.skin,side*.05,.082,.094,.024,.017,.016);       // скулы
  part(head,SPH(),M.skin,side*.099,.11,-.004,.011,.026,.018);     // уши
  part(head,SPH(),M.skin,side*.105,.11,-.01,.006,.017,.013);
  const eye=group(head,side*.039,.124,.103);
  part(eye,SPH(),M.white,0,0,0,.019,.019,.014);
  part(eye,SPH(),M.iris,0,0,.011,.0105,.0105,.005);
  part(eye,SPH(),M.pupil,0,0,.0145,.0052,.0052,.002);
  face.eyes.push(eye);
  const lid=group(head,side*.039,.124,.103);
  part(lid,HEMI(),M.skin,0,0,0,.0215,.0215,.0175,true);
  face.lids.push(lid);
  const brow=group(head,side*.042,.152,.114);
  part(brow,BOX(),M.hair,0,0,0,.036,.0075,.012);
  brow.rotation.z=-side*.08;face.brows.push(brow);
 }
 face.mouth=group(head,0,.058,.114);
 face.mouthInside=part(face.mouth,SPH(),M.mouth,0,0,-.003,.021,.004,.01,true);
 part(face.mouth,SPH(),M.lip,0,.0055,0,.024,.006,.011);
 part(face.mouth,SPH(),M.lip,0,-.0065,0,.022,.007,.011);
 face.jaw=face.mouth;

 if(kind==='hero'){
  part(head,SPH(),M.hair,0,.157,-.012,.108,.088,.118);
  part(head,SPH(),M.hair,0,.115,-.052,.104,.105,.088);
  for(const [x,z,r] of [[-.06,.075,.4],[-.02,.09,.15],[.03,.088,-.2],[.068,.07,-.45],[0,.06,0]])
   part(head,SPH(),M.hair,x,.19,z,.034,.024,.042).rotation.set(-.5,r,r*.4);
  for(const side of [-1,1])part(head,SPH(),M.hair,side*.094,.115,.03,.014,.035,.02);
 }else if(kind==='mara'){
  part(head,SPH(),M.hair,0,.155,-.01,.109,.092,.12);
  part(head,SPH(),M.hair,0,.11,-.055,.106,.112,.086);
  for(const side of [-1,1])part(head,SPH(),M.hair,side*.088,.135,.055,.03,.05,.045).rotation.z=side*.25;
  part(head,SPH(),M.hair,0,.145,-.118,.048,.044,.04);              // пучок
  part(head,RING(),M.accent,0,.145,-.1,.034,.034,.03);             // лента
 }else{
  part(head,SPH(),M.hair,0,.1,-.058,.104,.09,.075);
  for(const side of [-1,1]){
   part(head,SPH(),M.hair,side*.088,.085,.035,.012,.04,.022);         // бакенбарды
   part(head,SPH(),M.hair,side*.022,.07,.122,.024,.008,.01).rotation.z=-side*.25; // усы
  }
  part(head,SPH(),M.hair,0,.03,.066,.072,.05,.05);                  // борода
  part(head,CYL(),M.coat,0,.205,-.006,.112,.075,.118);              // фуражка
  part(head,CYL(),M.coat,0,.248,-.01,.124,.022,.13);
  part(head,CYL(),M.accent,0,.18,-.004,.114,.022,.12);              // околыш
  part(head,BOX(),M.brass,0,.2,.118,.02,.022,.006);                  // кокарда
  part(head,SPH(),M.iron,0,.172,.112,.09,.01,.06).rotation.x=-.18;   // козырёк
 }
 return face;
}

export function character(scene,palette,scale=1,kind='hero'){
 const K=KINDS[kind]||KINDS.hero,w=K.width;
 const M=materials(palette,K);
 const root=new T.Group();scene.add(root);root.scale.setScalar(scale);
 const pelvis=group(root,0,.9,0),legsRoot=group(root,0,.9,0),spine=group(pelvis,0,.08,0);
 const hangs=[];
 const hang=(pivot,o={})=>{const h={pivot,k:70,d:8,gain:1,drag:0,limit:1.25,minX:-9,maxX:9,ax:0,az:0,vx:0,vz:0,...o};hangs.push(h);return h;};

 // таз и корпус
 part(pelvis,SPH(),M.trousers,0,.01,0,.162*w,.13,.118);
 part(pelvis,CYL(),M.leather,0,.105,0,.152*w,.045,.118);           // ремень
 part(pelvis,BOX(),M.brass,0,.105,.118,.045,.036,.012);             // пряжка
 const torso=part(spine,torsoGeo(),M.coat,0,0,0,1.12*w,1,.74,true);
 const torsoScale=torso.scale.clone();
 // подол пальто/юбка: полосы, которые отклоняются ногами и инерцией
 const panels=[];
 {
  const n=K.coatPanels,wedge=2*PI/n,r=.158;
  for(let i=0;i<n;i++){
   const th=-PI+(i+.5)*wedge;
   if(abs(th)<K.coatGap)continue;
   const pivot=group(pelvis,sin(th)*.168*w,.12,cos(th)*.128);pivot.rotation.y=th;
   const flap=group(pivot);
   part(flap,panelGeo(r,K.flare,K.coatLen,wedge*1.12),M.coatSide);
   if(kind==='mara')part(flap,panelGeo(r+K.flare,.012,.04,wedge*1.12),M.accentSide,0,-K.coatLen+.02,-K.flare);
   panels.push({flap,th,x:0});
  }
 }
 if(kind==='hero'){
  for(const side of [-1,1])part(spine,BOX(),M.coat,side*.045,.37,.122,.04,.13,.012).rotation.set(-.2,0,side*.35); // лацканы
  part(spine,BOX(),M.shirt,0,.36,.112,.06,.1,.01);
  for(const y of [.12,.2,.28])part(spine,SPH(),M.brass,.03,y,.128,.013,.013,.008);
  part(spine,RING(),M.accent,0,.445,0,.07,.07,.062).rotation.x=PI/2;  // шарф
  const sh=new T.Vector3(.13,.455,0);
  for(const z of [1,-1]){
   const mid=new T.Vector3(.02,.26,.142*z),low=new T.Vector3(-.155,-.03,.135*z);
   strap(spine,M.leather,sh,mid,.011);strap(spine,M.leather,mid,low,.011);
  }
 }else if(kind==='mara'){
  part(spine,new T.CylinderGeometry(.11,.235,.2,20,1,true),M.accentSide,0,.37,0,1,1,.78);  // шаль
  part(spine,SPH(),M.accent,.02,.31,.13,.035,.03,.02);
  strap(spine,M.brass,new T.Vector3(-.05,.44,.09),new T.Vector3(0,.33,.128),.003);
  strap(spine,M.brass,new T.Vector3(.05,.44,.09),new T.Vector3(0,.33,.128),.003);
  part(spine,SPH(),M.brass,0,.32,.131,.014,.018,.008);               // кулон
 }else{
  for(const side of [-1,1]){
   part(spine,BOX(),M.accent,side*.2*w,.452,0,.09,.014,.1).rotation.z=-side*.2; // погоны
   for(const y of [.1,.19,.28])part(spine,SPH(),M.brass,side*.055,y,.127,.012,.012,.008);
  }
  part(spine,CYL(),M.coat,0,.45,0,.088,.07,.075);                    // стоячий воротник
  strap(spine,M.leather,new T.Vector3(-.19,.42,.05),new T.Vector3(.12,-.04,.13),.009);
 }

 // шея и голова
 const neck=group(spine,0,.445,0);
 part(neck,limbGeo(.11,.047,.05),M.skin,0,.11,0,w,1,w);
 const head=group(neck,0,.1,.005);
 const face=buildHead(head,M,kind);

 // руки
 const arms=[];
 for(const side of [-1,1]){
  const arm=group(spine,side*.205*w,.385,0);arm.rotation.order='ZXY';
  part(arm,SPH(),M.coat,0,-.005,0,.07*w,.068,.07);
  part(arm,limbGeo(.29,.062,.048,.01),M.coat);
  const elbow=group(arm,0,-.29,0);
  part(elbow,limbGeo(.25,.05,.04,.008,.3),M.coat);
  part(elbow,CYL(),kind==='guard'?M.accent:M.coat,0,-.215,0,.047,.04,.047);
  const hand=group(elbow,0,-.25,0);
  const skin=K.glove?M.glove:M.skin;
  part(hand,SPH(),skin,0,-.045,0,.024,.05,.042);
  const fingers=group(hand,0,-.08,0);
  part(fingers,SPH(),skin,0,-.03,.003,.021,.04,.039);
  const thumb=group(hand,-side*.008,-.035,.03);thumb.rotation.set(-.6,0,side*.25);
  part(thumb,limbGeo(.045,.012,.01,0,.5,8),skin);
  arms.push({arm,elbow,hand,fingers,side});
 }

 // ноги
 const limbs=[];
 for(const side of [-1,1]){
  const leg=group(legsRoot,side*K.hipW,0,0);leg.rotation.order='ZXY';
  part(leg,limbGeo(.42,.085,.058,.012,.3),M.trousers);
  const knee=group(leg,0,-.42,0);
  part(knee,limbGeo(.4,.06,.044,.012,.28),M.trousers);
  part(knee,limbGeo(.22,.059,.05,.004,.4),M.boots,0,-.19,0);
  part(knee,CYL(),M.leather,0,-.19,0,.063,.024,.063);
  const foot=group(knee,0,-.405,0);
  part(foot,SPH(),M.boots,0,-.045,.03,.053,.058,.1);
  part(foot,SPH(),M.boots,0,-.062,.11,.049,.04,.066);
  part(foot,BOX(),M.sole,0,-.098,.05,.1,.018,.25);
  limbs.push({leg,knee,foot,side,anchor:new T.Vector3(),pos:new T.Vector3(),grounded:false,init:false,support:true,
   shadow:groundShadow(scene,.2*scale,.25*scale,.34)});
 }

 // свисающие предметы с инерцией
 if(kind==='hero'){
  let p=group(spine,.05,.43,.075);
  for(let i=0;i<2;i++){
   hang(p,{k:45,d:5,drag:.5,maxX:-.12,limit:1.4});
   part(p,BOX(),M.accent,0,-.07,0,.05,.14,.014);
   p=group(p,0,-.135,0);
  }
  const bag=group(pelvis,-.205*w,.1,0);hang(bag,{k:40,d:5,limit:.8});
  part(bag,BOX(),M.leather,-.02,-.12,0,.07,.16,.21);
  part(bag,BOX(),M.boots,-.058,-.07,0,.01,.08,.215);
  part(bag,BOX(),M.brass,-.061,-.1,0,.006,.03,.03);
 }else if(kind==='mara'){
  let p=group(head,0,.115,-.12);
  for(let i=0;i<4;i++){
   hang(p,{k:55,d:6,minX:i===0?.35:-.3,limit:1.2});
   part(p,SPH(),M.hair,0,-.04,0,.026-i*.002,.045,.024);
   p=group(p,0,-.075,0);
  }
  part(p,SPH(),M.accent,0,-.01,0,.02,.02,.02);
 }else{
  const lantern=group(arms[0].hand,0,-.1,.02);hang(lantern,{k:38,d:3.5,limit:1});
  part(lantern,RING(),M.iron,0,-.015,0,.025,.025,.025).rotation.y=PI/2;
  part(lantern,CONE(),M.iron,0,-.06,0,.05,.05,.05);
  part(lantern,CYL(),M.glass,0,-.13,0,.036,.1,.036,true);
  for(const [x,z] of [[.04,0],[-.04,0],[0,.04],[0,-.04]])part(lantern,CYL(),M.iron,x,-.13,z,.005,.1,.005);
  part(lantern,CYL(),M.iron,0,-.188,0,.046,.02,.046);
  part(lantern,CYL(),M.iron,0,-.083,0,.044,.012,.044);
 }

 bake(root);

 // ---------- состояние анимации ----------
 const bodyShadow=groundShadow(scene,.6*scale,.45*scale,.34);
 const seed=random()*100;
 let phase=0,stride=1,stance=.6,speed=0,moving=0,run=0,sneakW=0,stunW=0,talkW=0,alertW=0,lookW=0,fatigue=0;
 let yawRate=0,lastYaw=null,accLean=0,blink=0,nextBlink=1+random()*3,glance=0,nextGlance=2,glanceYaw=0,glancePitch=0;
 let lookYaw=0,lookPitch=0,eyeYaw=0,fresh=true;
 const lastPos=new T.Vector3(),vel=new T.Vector3(),acc=new T.Vector3(),prevVel=new T.Vector3(),localAcc=new T.Vector3();
 const v=new T.Vector3(),q=new T.Quaternion(),g=new T.Vector3(),planted=new T.Vector3(),contact=new T.Vector3();
 // ground: своя высота пола (внутри домов), иначе рельеф острова.
 const actor={root,eye:new T.Vector3(),stepped:false,kind,ground:null};
 const groundAt=(x,z)=>actor.ground?actor.ground(x,z):height(x,z);

 actor.resetGait=()=>{
  phase=0;fresh=true;
  for(const l of limbs){l.grounded=false;l.init=false;}
  for(const h of hangs){h.ax=h.az=h.vx=h.vz=0;}
 };

 actor.pose=(time,travel=0,dt=1/60,o={})=>{
  dt=clamp(dt,.001,.05);
  actor.stepped=false;
  // скорость, ускорение, поворот
  if(fresh){lastPos.copy(root.position);vel.set(0,0,0);prevVel.set(0,0,0);acc.set(0,0,0);lastYaw=root.rotation.y;fresh=false;}
  v.copy(root.position).sub(lastPos).divideScalar(dt);lastPos.copy(root.position);
  if(v.length()>14)v.set(0,0,0);
  vel.lerp(v,1-exp(-dt*14));
  acc.lerp(v.copy(vel).sub(prevVel).divideScalar(dt),1-exp(-dt*8));prevVel.copy(vel);
  if(acc.length()>40)acc.setLength(40);
  const dyaw=wrap(root.rotation.y-lastYaw);lastYaw=root.rotation.y;
  yawRate=damp(yawRate,dyaw/dt,9,dt);
  const ry=root.rotation.y;
  localAcc.set(acc.x*cos(ry)-acc.z*sin(ry),0,acc.x*sin(ry)+acc.z*cos(ry));

  const raw=travel/dt/scale;
  speed=damp(speed,raw,10,dt);
  moving=damp(moving,smooth(speed,.08,.7),12,dt);
  sneakW=damp(sneakW,o.sneak?1:0,6,dt);
  run=damp(run,smooth(speed,2.5,3.8)*(1-sneakW),6,dt);
  stunW=damp(stunW,o.stunned?1:0,o.stunned?7:2.5,dt);
  talkW=damp(talkW,o.talk?1:0,4,dt);
  alertW=damp(alertW,o.alert?1:0,5,dt);
  fatigue=clamp(fatigue+(run*.22-fatigue*.07)*dt,0,1);
  accLean=damp(accLean,clamp(localAcc.z*.03,-.18,.22),6,dt);
  const bank=clamp(-yawRate*speed*.028,-.22,.22);

  // параметры шага: длина цикла, доля опоры
  const walkStride=clamp(.55+speed*.42,.9,2.7);
  stride=damp(stride,lerp(walkStride,1.45,sneakW),8,dt);
  stance=lerp(lerp(.6,.38,run),.66,sneakW);
  phase=(phase+travel/scale/max(.6,stride))%1;
  const P=2*PI;

  // таз: высота, покачивание, перенос веса
  const weight=cos(P*(phase-stance*.5));
  const bobWalk=-cos(2*P*phase)*.02*(1-run)*(1-sneakW*.6);
  const bobRun=-cos(2*P*(phase-stance*.5))*.035*run;
  const breath=sin(time*P*lerp(.26,.85,fatigue)+seed);
  const idleShift=sin(time*.37+seed)*(1-moving);
  const crouch=.025*moving*(1-run)+.03*run+.18*sneakW+.17*stunW;
  const pelvisY=.9-crouch+(bobWalk+bobRun)*moving+breath*.003;
  pelvis.position.set(-weight*K.sway*moving*(1-run*.6)+idleShift*.022+sin(time*1.7)*.03*stunW,pelvisY,0);
  pelvis.rotation.set(
   .03+.08*run+.16*sneakW+.08*stunW,
   cos(P*phase)*K.yaw*moving*(1+run*.4),
   -weight*K.roll*moving*(1-run*.5)-idleShift*.035+bank+sin(time*2.1)*.1*stunW
  );
  legsRoot.position.set(0,pelvisY,0);
  // позвоночник: наклон, скручивание, дыхание
  spine.rotation.set(
   .03*moving+.13*run+.22*sneakW+accLean+.32*stunW+.05*alertW,
   -pelvis.rotation.y*1.7,
   weight*K.roll*.7*moving*(1-run*.5)+idleShift*.02+cos(time*2.1)*.08*stunW
  );
  torso.scale.set(torsoScale.x*(1+breath*.01),torsoScale.y*(1+breath*.006),torsoScale.z*(1+breath*.022));

  // взгляд: цель, предвосхищение поворота, «осматривание» в покое
  root.updateMatrixWorld();
  let tYaw=clamp(yawRate*.2,-.5,.5)*moving,tPitch=0,want=0;
  if(o.look){
   v.copy(o.look);root.worldToLocal(v);
   const yawTo=atan2(v.x,v.z);
   if(abs(yawTo)<2.1){want=1;tYaw=clamp(yawTo,-1.15,1.15);tPitch=clamp(-atan2(v.y-1.6,hypot(v.x,v.z)),-.5,.5);}
  }
  if(!want&&moving<.3){
   glance-=dt;
   if(glance<=0){glance=2.5+random()*4;glanceYaw=(random()-.5)*1.1;glancePitch=(random()-.4)*.25;}
   if(glance<1.6)tYaw+=glanceYaw*(1-moving);
   tPitch+=glancePitch*(1-moving);
  }
  lookW=damp(lookW,want,4,dt);
  lookYaw=damp(lookYaw,tYaw*(1-stunW),5,dt);lookPitch=damp(lookPitch,tPitch*(1-stunW),5,dt);
  neck.rotation.set(-spine.rotation.x*.35,lookYaw*.35,0);
  head.rotation.set(
   -(pelvis.rotation.x+spine.rotation.x)*.55+lookPitch+.5*stunW+sin(time*3.1)*.05*talkW-.08*run,
   lookYaw*.6-spine.rotation.y*.5-pelvis.rotation.y,
   -(pelvis.rotation.z+spine.rotation.z)*.5+sin(time*1.3)*.12*stunW+sin(time*.9+seed)*.04*talkW
  );
  // лицо: моргание, глаза, брови, рот
  nextBlink-=dt;
  if(nextBlink<=0){blink=.16;nextBlink=1.8+random()*3.5;}
  blink=max(0,blink-dt);
  const closed=max(blink>0?sin(PI*blink/.16):0,stunW*.6,sneakW*.18+alertW*-.15,0);
  for(const lid of face.lids)lid.rotation.x=lerp(-.5+alertW*-.15,1.45,closed);
  eyeYaw=damp(eyeYaw,clamp((tYaw-lookYaw)*.8,-.35,.35),18,dt);
  for(const eye of face.eyes)eye.rotation.set(-lookPitch*.3,eyeYaw,0);
  face.brows.forEach((b,i)=>{const side=i?1:-1;b.rotation.z=side*(-.08+.32*alertW-.15*stunW);b.position.y=.152-.006*alertW+.006*stunW;});
  const talk=talkW*(.25+.75*abs(sin(time*11)*sin(time*4.3+.6)));
  face.mouthInside.scale.y=.004+.022*clamp(talk+run*.3+fatigue*.25*abs(breath)+stunW*.4,0,1);

  // ноги: двухзвенная IK к рельефу, перекат стопы, «прилипание» в фазе опоры
  const upper=.42,lower=.405;
  bodyShadow.place(root.position.x+.15,root.position.z-.08,actor.ground?0:1);
  const walking=speed>.09;
  // в прыжке ноги поднимаются вместе с телом и слегка поджимаются
  const air=max(0,root.position.y-groundAt(root.position.x,root.position.z));
  const tuck=smooth(air,.02,.35);
  for(const l of limbs){
   const {leg,knee,foot,side}=l;
   const c=(phase+(side===1?.5:0))%1;
   const support=c<stance;
   const sw=clamp((c-stance)/(1-stance),0,1),eased=sw*sw*(3-2*sw);
   const reach=stride*stance*.5*moving;
   const ahead=support?reach*(1-2*c/stance):reach*(2*eased-1);
   const lift=support?0:sin(sw*PI)*lerp(lerp(.08,.21,run),.15,sneakW)*moving;
   const rollT=support?smooth(c/stance,.55,1)*moving:0;
   planted.set(side*(K.stepW+sneakW*.05+stunW*.07),0,ahead);
   root.localToWorld(planted);
   if(support&&walking&&tuck<.05){
    if(!l.grounded){l.anchor.copy(planted);if(l.init)actor.stepped=true;}
    else if(hypot(planted.x-l.anchor.x,planted.z-l.anchor.z)>.6*scale)l.anchor.copy(planted);
    l.grounded=true;planted.copy(l.anchor);
   }else l.grounded=false;
   planted.y=groundAt(planted.x,planted.z)+(.105+lift+rollT*.055)*scale+air+tuck*(side===1?.16:.24)*scale;
   if(!l.init){l.pos.copy(planted);l.init=true;}
   else if(l.grounded)l.pos.copy(planted);
   else l.pos.lerp(planted,1-exp(-dt*(walking?34:12)));
   l.support=support;
   v.copy(l.pos);root.worldToLocal(v);
   const vertical=max(.25,pelvisY-v.y),forward=v.z;
   const lateral=v.x-leg.position.x;
   const down=hypot(vertical,lateral);
   leg.rotation.z=atan2(lateral,vertical);
   const length=clamp(hypot(down,forward),.36,upper+lower-.006);
   const bend=PI-Math.acos(clamp((upper*upper+lower*lower-length*length)/(2*upper*lower),-1,1));
   const hipOff=Math.acos(clamp((upper*upper+length*length-lower*lower)/(2*upper*length),-1,1));
   leg.rotation.x=-atan2(forward,down)-hipOff;
   leg.rotation.y=side*.05;
   knee.rotation.x=bend;
   const strike=support?(1-smooth(c/stance,0,.2)):smooth(sw,.7,1);
   const swingPitch=support?0:(.5*(1-smooth(sw,0,.4))-.25*smooth(sw,.35,.85));
   foot.rotation.x=-(leg.rotation.x+bend)+(rollT*.6-strike*.26*(1-run*.5)+swingPitch)*moving;
   foot.getWorldPosition(contact);
   l.shadow.place(contact.x,contact.z,actor.ground?0:1-lift*3.4);
  }

  // руки: противофаза ногам, сгиб в локте по типу походки, жесты
  const [ix,ie,iz]=K.idleArms;
  for(const a of arms){
   const {arm,elbow,hand,fingers,side}=a;
   const c=(phase+(side===1?.5:0))%1;
   const counter=cos(P*c);
   let amp=lerp(lerp(.32,.7,run),.12,sneakW)*moving*K.armSwing;
   const lanternHand=kind==='guard'&&side===-1;
   if(lanternHand)amp*=.35;
   let x=(counter>0?counter*.75:counter*1.1)*amp-.12*run-.55*sneakW+ix*(1-moving)+breath*.012;
   let z=side*(K.armOut+.06*run+.22*sneakW+.1*stunW)+iz*side*(1-moving);
   const walkE=.22+max(0,-counter)*.45;
   let e=lerp(lerp(lerp(ie,walkE,moving),1.45-counter*.15,run),1.15,sneakW);
   if(lanternHand){e+=.35;x-=.08;}
   if(stunW>.01){x=lerp(x,.15+sin(time*2+side)*.12,stunW);e=lerp(e,.1,stunW);}
   if(kind==='mara'&&side===1&&talkW>.01){x-=talkW*(.35+.25*sin(time*1.7));e+=talkW*(.6+.35*sin(time*2.3+1));z+=talkW*.12;}
   if(kind==='guard'&&side===1)x-=alertW*.35,e+=alertW*.5;
   arm.rotation.set(x,0,z);
   elbow.rotation.set(-e,0,0);
   hand.rotation.set(-.1-.15*run,side*-.2,side*.06);
   fingers.rotation.z=-side*lerp(lerp(.35,1.2,run),.6,sneakW)*(lanternHand?0:1)-(lanternHand?side*1.4:0);
  }

  // подол: ноги раздвигают полосы, встречный поток отбрасывает назад
  const fwd=[limbs[0].leg.rotation.x,limbs[1].leg.rotation.x];
  for(const p of panels){
   const dx=sin(p.th),dz=cos(p.th);
   let push=0;
   for(let i=0;i<2;i++){
    const side=i?1:-1,weightSide=.35+.65*max(0,dx*side);
    push=max(push,max(0,-fwd[i]*dz)*weightSide,max(0,fwd[i]*-dz)*weightSide*.8);
   }
   const drag=max(0,-dz)*(speed*.06+run*.08)+sin(time*1.3+p.th*2)*.015;
   p.x=damp(p.x,clamp(push*.85+drag,0,1.1),14,dt);
   p.flap.rotation.x=-p.x;
  }

  // свисающие предметы: маятники с эффективной гравитацией (g − a)
  root.updateMatrixWorld(true);
  for(const h of hangs){
   h.pivot.parent.getWorldQuaternion(q).invert();
   g.set(0,-9.8,0).addScaledVector(acc,-h.gain).addScaledVector(vel,-h.drag).applyQuaternion(q).normalize();
   const tx=clamp(atan2(-g.z,-g.y),max(-h.limit,h.minX),min(h.limit,h.maxX));
   const tz=clamp(atan2(g.x,-g.y),-h.limit,h.limit);
   h.vx+=((tx-h.ax)*h.k-h.vx*h.d)*dt;h.ax+=h.vx*dt;
   h.vz+=((tz-h.az)*h.k-h.vz*h.d)*dt;h.az+=h.vz*dt;
   h.pivot.rotation.set(h.ax,0,h.az);
   h.pivot.updateMatrixWorld(true);
  }
  head.getWorldPosition(actor.eye);actor.eye.y+=.12*scale;
 };
 return actor;
}

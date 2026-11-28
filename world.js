import {searchSites} from './search.js';
import {northernStops} from './north.js';
import * as T from './vendor/three.module.min.js';
import {softwareRenderer} from './software.js';

const {sin, cos, hypot, PI}=Math;
export const height=(x,z)=>.46+sin(x*.19)*.42+cos(z*.17)*.37+sin((x+z)*.26)*.18
  +1.2*Math.exp(-((x-7)**2+(z+19)**2)/100)-.48*Math.exp(-((x+9)**2+(z-18)**2)/65);
export const coast=(x,z)=>Math.min(hypot(x/29,z/33),hypot((x-4)/32,(z+43)/25),hypot((x+29)/22,(z+9)/17),hypot((x-29)/22,(z+10)/17),hypot((x+56)/26,(z-1)/17),hypot((x-56)/26,(z-1)/17),hypot((x+19)/26,(z+67)/19))+.037*sin(z*.47+x*.32)+.023*cos(x*.63-z*.4);
let seed=89017;
function rnd(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
const std=(color,roughness=.86)=>new T.MeshStandardMaterial({color,roughness});
const glow=(color,intensity=2)=>new T.MeshStandardMaterial({color,emissive:color,emissiveIntensity:intensity,roughness:.32});
const white=std(0xc7bba1), wall=std(0x94887b), mortar=std(0x514a43), wood=std(0x473025), paleWood=std(0x85644a), roof=std(0x813f38);
const blueRoof=std(0x325b59), iron=std(0x272e29), glass=glow(0xffbc5a,2.1), brass=std(0xb88e46,.47);
const moss=std(0x475c3f), stone=std(0x626b61), paper=std(0xebd7ad), pale=glow(0xffd496,2.7);
const box=new T.BoxGeometry(1,1,1), sphere=new T.SphereGeometry(1,16,11), rock=new T.IcosahedronGeometry(1,1), cone=new T.ConeGeometry(1,1,10);
const cylinder=new T.CylinderGeometry(1,1,1,12);
const dummy=new T.Object3D();
function obj(parent,g,m,x,y,z,sx=1,sy=sx,sz=sx){
 const o=new T.Mesh(g,m);o.position.set(x,y,z);o.scale.set(sx,sy,sz);o.castShadow=true;o.receiveShadow=true;parent.add(o);return o;
}
const b=(p,m,x,y,z,a,c,d)=>obj(p,box,m,x,y,z,a,c,d);
function group(parent,x,y,z){const o=new T.Group();o.position.set(x,y,z);parent.add(o);return o;}
const line=(p,m,x1,y1,z1,x2,y2,z2,r)=>{
 const a=new T.Vector3(x1,y1,z1), q=new T.Vector3(x2,y2,z2).sub(a);
 const o=obj(p,cylinder,m,x1+q.x/2,y1+q.y/2,z1+q.z/2,r,q.length(),r);
 o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),q.normalize());return o;
};
function batch(parent,geometry,material,rows,shadow=false){
 const meshes=new T.InstancedMesh(geometry,material,rows.length);
 for(let i=0;i<rows.length;i++){
  const [x,y,z,sx,sy,sz,turn=0,tilt=0,color]=rows[i];
  dummy.position.set(x,y,z);dummy.scale.set(sx,sy,sz);dummy.rotation.set(tilt,turn,0);dummy.updateMatrix();
  meshes.setMatrixAt(i,dummy.matrix);
  if(color)meshes.setColorAt(i,new T.Color(color));
 }
 meshes.castShadow=shadow;meshes.receiveShadow=true;parent.add(meshes);return meshes;
}
const route=[[-8,18],[-6,12],[-4,6],[1,2],[5,-5],[6,-13],[7,-20]];
function segmentDistance(x,z,a,q){
 const dx=q[0]-a[0],dz=q[1]-a[1];
 const t=T.MathUtils.clamp(((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz),0,1);
 return hypot(x-a[0]-dx*t,z-a[1]-dz*t);
}
const northRoute=[[7,-20],...northernStops.map(([x,z])=>[x,z])];
function pathDistance(x,z){
 let d=Infinity;
 for(let i=1;i<route.length;i++)d=Math.min(d,segmentDistance(x,z,route[i-1],route[i]));
 for(let i=1;i<northRoute.length;i++)d=Math.min(d,segmentDistance(x,z,northRoute[i-1],northRoute[i]));
 return Math.min(d,segmentDistance(x,z,[1,2],[-13,0]),segmentDistance(x,z,[5,-5],[14,1]),segmentDistance(x,z,[-13,0],[-39,-11]),segmentDistance(x,z,[14,1],[39,-11]),segmentDistance(x,z,[7,-20],[30,-19]));
}
function loadSurface(name,repeatX=1,repeatY=repeatX){
 const map=new T.TextureLoader().load(new URL('./textures/'+name+'.jpg',import.meta.url).href);
 map.colorSpace=T.SRGBColorSpace;map.wrapS=map.wrapT=T.RepeatWrapping;
 map.repeat.set(repeatX,repeatY);map.anisotropy=4;
 return map;
}
const masonry=std(0xe8dfce),tilesMaterial=std(0xeac3ac);
function useSurface(material,map,bumpScale){
 material.map=map;material.bumpMap=map;material.bumpScale=bumpScale;material.needsUpdate=true;
}
function detailMaterials(){
 const grain=loadSurface('wood',.83,.28), granite=loadSurface('stone',.46,.38), clay=loadSurface('clay',.23);
 for(const material of [wood,paleWood])useSurface(material,grain,.024);
 for(const material of [stone,masonry])useSurface(material,granite,.034);
 for(const material of [roof,tilesMaterial])useSurface(material,clay,.022);
}
function terrain(scene,accelerated){
 const g=new T.PlaneGeometry(174,139,208,166);g.rotateX(-PI/2);g.translate(0,0,-24);
 const pos=g.attributes.position,rgb=[],weights=[];
 const c=new T.Color(),grass=new T.Color(0x637b42),trail=new T.Color(0xb29464),sand=new T.Color(0xc5b087),sub=new T.Color(0x645747);
 for(let i=0;i<pos.count;i++){
  const x=pos.getX(i),z=pos.getZ(i),d=coast(x,z),shore=T.MathUtils.smoothstep(d,.85,1.03);
  const track=1-T.MathUtils.smoothstep(pathDistance(x,z),.65,1.95);
  pos.setY(i,height(x,z)-3.75*T.MathUtils.smoothstep(d,.92,1.065));
  c.copy(grass).lerp(trail,track).lerp(sand,shore).lerp(sub,T.MathUtils.smoothstep(d,1,1.07));
  c.multiplyScalar(.9+rnd()*.13+.065*sin(x*.92)*cos(z*.61));rgb.push(c.r,c.g,c.b);
  weights.push(Math.max(shore,track*.95));
 }
 g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));g.computeVertexNormals();
 const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.96});
 if(accelerated){
  const meadow=loadSurface('grass',37,27),beach=loadSurface('shore');
  g.setAttribute('shoreWeight',new T.Float32BufferAttribute(weights,1));
  useSurface(material,meadow,.04);
  material.onBeforeCompile=shader=>{
   shader.uniforms.shoreMap={value:beach};
   shader.vertexShader='attribute float shoreWeight; varying float vShore; varying vec2 vSurface;\n'+shader.vertexShader;
   shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\nvShore=shoreWeight; vSurface=uv*vec2(37.0,27.0);');
   shader.fragmentShader='uniform sampler2D shoreMap; varying float vShore; varying vec2 vSurface;\n'+shader.fragmentShader;
   shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',    `vec3 meadowColor=texture2D(map,vSurface).rgb;
     vec3 shoreColor=texture2D(shoreMap,vSurface*0.74).rgb;
     vec3 surfaceColor=mix(meadowColor,shoreColor,vShore);
     diffuseColor.rgb*=mix(vec3(0.38),clamp(surfaceColor*2.65,0.0,1.5),0.72)*1.22;`);
  };
 }
 const ground=new T.Mesh(g,material);ground.receiveShadow=true;scene.add(ground);
}
function water(scene){
 const u={time:{value:0},lightDir:{value:new T.Vector3(-37,28,20).normalize()}};
 const surface=`
 float coastAt(vec2 q){
  float core=min(min(length(q/vec2(29.,33.)),length((q-vec2(4.,-43.))/vec2(32.,25.))),
   min(length((q+vec2(29.,9.))/vec2(22.,17.)),length((q-vec2(29.,-10.))/vec2(22.,17.))));
  return min(core,min(length((q-vec2(-56.,1.))/vec2(26.,17.)),min(length((q-vec2(56.,1.))/vec2(26.,17.)),length((q-vec2(-19.,-67.))/vec2(26.,19.)))))
   +.037*sin(q.y*.47+q.x*.32)+.023*cos(q.x*.63-q.y*.4);
 }
 float seabed(vec2 q,float coast){
  vec2 r=q-vec2(7.,-19.),s=q-vec2(-9.,18.);
  return .46+sin(q.x*.19)*.42+cos(q.y*.17)*.37+sin((q.x+q.y)*.26)*.18
   +1.2*exp(-dot(r,r)/100.)-.48*exp(-dot(s,s)/65.)-3.75*smoothstep(.92,1.065,coast);
 }
 float swell(vec2 q,float d,float t){
  float coastMix=1.-smoothstep(1.03,1.18,d);
  float a=d*165.+t*2.3+.7*sin(q.x*.16+q.y*.19);
  float crest=pow(.5+.5*cos(a),3.)-.32;
  float ocean=.105*sin(dot(q,vec2(.51,.66))+t*1.51)+.062*sin(dot(q,vec2(-.88,.27))-t*1.87);
  return mix(ocean,crest*.28,coastMix)*smoothstep(.925,.98,d);
 }
 `;
 const m=new T.ShaderMaterial({uniforms:u,transparent:true,depthWrite:false,vertexShader:`
 varying vec3 p; uniform float time;
 `+surface+`
 void main(){
  p=(modelMatrix*vec4(position,1.)).xyz;
  p.y+=swell(p.xz,coastAt(p.xz),time);
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
 }
 `,fragmentShader:`
 varying vec3 p; uniform float time;uniform vec3 lightDir;
 `+surface+`
 float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
 float noise(vec2 p){
  vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
 }
 void main(){
 vec2 q=p.xz;
 vec3 v=normalize(cameraPosition-p);
 float d=coastAt(q),depth=max(0.,p.y-seabed(q,d));
 // Inland hollows sit below sea level; without this the sea and its foam rings show through the meadow.
 float sea=smoothstep(.86,.93,d);
 if(sea<=0.)discard;
 float ripple=1.-smoothstep(22.,66.,length(cameraPosition-p));
 float h=swell(q,d,time);
 vec2 dx=vec2(.17,0.),dz=vec2(0.,.17);
 float slopeX=(swell(q+dx,coastAt(q+dx),time)-h)/.17;
 float slopeZ=(swell(q+dz,coastAt(q+dz),time)-h)/.17;
 float fineX=sin(dot(q,vec2(5.4,2.6))+time*3.7),fineZ=sin(dot(q,vec2(-1.9,7.5))-time*4.2);
 vec3 n=normalize(vec3(-slopeX+.031*fineX*ripple,1.,-slopeZ+.026*fineZ*ripple));
 float fres=.025+.975*pow(1.-max(dot(n,v),0.),5.);
 // A short light path leaves the actual terrain visible through the surface.
 float pathLength=depth/max(.52,v.y);
 float absorb=1.-exp(-pathLength*.22);
 float openSea=smoothstep(1.9,3.65,depth);
 absorb=mix(absorb,1.,openSea);
 vec3 rgb=mix(vec3(.055,.24,.205),vec3(.008,.069,.127),absorb);
 vec3 reflection=reflect(-v,n);
 rgb=mix(rgb,mix(vec3(.51,.60,.64),vec3(.14,.32,.48),smoothstep(.02,.8,reflection.y)),fres);
 float phase=d*165.+time*2.3+.7*sin(q.x*.16+q.y*.19);
 float broken=noise(q*1.8+vec2(time*.12,-time*.16));
 float crest=pow(.5+.5*cos(phase),9.);
 float trail=pow(.5+.5*cos(phase-1.25),4.);
 float surf=smoothstep(.018,.15,depth)*(1.-smoothstep(.47,1.32,depth));
 float foam=surf*clamp(crest*smoothstep(.23,.64,broken)+.54*trail*smoothstep(.52,.79,broken),0.,1.);
 float shine=pow(max(dot(n,normalize(v+lightDir)),0.),110.);
 rgb=mix(rgb,vec3(.81,.87,.83),foam*.94)+shine*vec3(1.,.77,.46);
 float outside=step(87.,abs(q.x))+step(69.5,abs(q.y+24.));
 float opacity=clamp(outside+absorb+fres*mix(.17,.67,openSea)+foam*.89+shine*.3,0.,1.)*sea;
 float farWater=smoothstep(68.,150.,length(cameraPosition-p));
 gl_FragColor=vec4(mix(rgb,vec3(.24,.38,.44),farWater),mix(opacity,1.,farWater*openSea));
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`});
 const mesh=new T.Mesh(new T.PlaneGeometry(350,350,210,210),m);mesh.rotation.x=-PI/2;mesh.position.y=-.48;scene.add(mesh);
 return u.time;
}
function windowFrame(parent,x,y,z){
 b(parent,wood,x,y,z,.85,1.11,.16);
 b(parent,glass,x,y,z+.09,.61,.86,.04);
 b(parent,wood,x,y,z+.13,.07,.9,.06);
 b(parent,wood,x,y,z+.13,.65,.06,.06);
 b(parent,stone,x,y-.58,z+.1,.96,.15,.28);
}
function lantern(parent,x,y,z,castLight=true){
 b(parent,iron,x,y-.27,z,.35,.07,.35);b(parent,glass,x,y,z,.26,.49,.26).userData.lantern=true;
 for(const i of [-1,1])for(const j of [-1,1])b(parent,iron,x+i*.15,y,z+j*.15,.035,.54,.035);
 obj(parent,cone,iron,x,y+.32,z,.29,.22,.29);
 if(!castLight)return;
 const light=new T.PointLight(0xffb05d,14,8,2);light.position.set(x,y+.03,z);parent.add(light);
}
function cottage(scene,x,z,turn,w=4.2,d=3.6){
 const p=group(scene,x,height(x,z)-.05,z);p.rotation.y=turn;
 b(p,mortar,0,.17,0,w+.22,.55,d+.22);
 b(p,white,0,1.56,0,w,2.75,d);
 const blocks=[];
 for(let row=0;row<7;row++){
  for(let j=0;j<8;j++){
   const px=-w/2+.3+j*(w-.5)/8+(row%2)*.11;
   blocks.push([px,.45+row*.35,d/2+.01,.46,.303,.12,0,0,[0xa39885,0xb9ac94,0xc3b29a,0x908776][Math.floor(rnd()*4)]]);
  }
  for(let j=0;j<6;j++)for(const side of [-1,1])blocks.push([side*w/2,.45+row*.35,-d/2+.32+j*(d-.42)/6,.45,.3,.11,PI/2,0,[0x9b907c,0xaea38b,0xb4a58b][Math.floor(rnd()*3)]]);
 }
 batch(p,box,masonry,blocks,true);
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute([-w/2,2.92,d/2,w/2,2.92,d/2,0,4.15,d/2,w/2,2.92,-d/2,-w/2,2.92,-d/2,0,4.15,-d/2],3));g.computeVertexNormals();
 const gables=new T.Mesh(g,wall);p.add(gables);gables.castShadow=true;
 const slant=Math.atan2(1.28,w/2);
 const tiles=[];
 for(const side of [-1,1]){
  b(p,wood,side*w*.25,3.53,0,w*.62,.22,d+.63).rotation.z=-side*slant;
  for(let i=0;i<6;i++)for(let j=0;j<12;j++){
   const t=(i+.5)/6;
   tiles.push([side*t*(w*.5+.21),4.21-t*1.32,-d*.5-.18+j*(d+.38)/11,.47,.11,.32,0,-side*slant,[0x86483a,0xa25846,0x6e3d37,0x995042][Math.floor(rnd()*4)]]);
  }
 }
 const tileMesh=batch(p,box,tilesMaterial,tiles,true);
 for(let i=0;i<tiles.length;i++){
  const [a,y,c,k,l,m,turn,tilt]=tiles[i];dummy.position.set(a,y,c);dummy.scale.set(k,l,m);dummy.rotation.set(0,turn,tilt);dummy.updateMatrix();tileMesh.setMatrixAt(i,dummy.matrix);
 }
 tileMesh.instanceMatrix.needsUpdate=true;
 b(p,roof,0,4.23,0,.24,.19,d+.7);
 b(p,mortar,w*.29,3.83,-d*.23,.52,1.68,.57);
 b(p,stone,w*.29,4.69,-d*.23,.64,.17,.68);
 b(p,wood,0,1.06,d*.5+.07,1.04,2.05,.22);
 for(let i=-2;i<=2;i++)b(p,paleWood,i*.16,1.08,d*.5+.20,.14,1.87,.04);
 obj(p,sphere,brass,.28,1,d*.5+.25,.055);
 windowFrame(p,-w*.29,1.58,d*.5+.11);windowFrame(p,w*.29,1.58,d*.5+.11);
 b(p,stone,0,.14,d*.5+.37,1.55,.34,.75);
 lantern(p,.76,2.24,d*.5+.43);
 return p;
}
function fence(scene,x1,z1,x2,z2){
 const n=Math.ceil(hypot(x2-x1,z2-z1)/1.15);
 for(let i=0;i<=n;i++){
  const x=T.MathUtils.lerp(x1,x2,i/n),z=T.MathUtils.lerp(z1,z2,i/n),y=height(x,z);
  b(scene,paleWood,x,y+.47,z,.12,.95,.13).rotation.z=(rnd()-.5)*.12;
 }
 for(const lift of [.33,.7])line(scene,wood,x1,height(x1,z1)+lift,z1,x2,height(x2,z2)+lift,z2,.045);
}
function crate(p,x,y,z,s){
 b(p,wood,x,y+s/2,z,s,s,s);
 for(const i of [-1,0,1])b(p,paleWood,x+i*s*.28,y+s*.5,z+s*.51,s*.24,s*.88,.038);
 for(const i of [-1,1])b(p,paleWood,x,y+s*(.5+i*.35),z+s*.54,s*1.03,s*.12,.045);
}
function boat(scene,x,z,rot){
 const p=group(scene,x,-.47,z);p.rotation.y=rot;
 const shape=new T.Shape();shape.moveTo(0,-2.8);shape.bezierCurveTo(1.2,-1.8,1.5,1.6,.55,2.33);
 shape.lineTo(-.55,2.33);shape.bezierCurveTo(-1.5,1.6,-1.2,-1.8,0,-2.8);
 const g=new T.ExtrudeGeometry(shape,{depth:.23,bevelEnabled:true,bevelThickness:.19,bevelSize:.13,bevelSegments:2});
 const deck=obj(p,g,wood,0,.25,0);deck.rotation.x=PI/2;
 for(let i=-2;i<=2;i++)b(p,paleWood,0,.44,i*.7,1.56,.10,.21);
 for(const dir of [-1,1])for(let i=-3;i<3;i++){
  const width=k=>dir*(1.02-.105*Math.abs(k)**1.65);
  line(p,white,width(i),.56,i*.7,width(i+1),.56,(i+1)*.7,.08);
 }
 const mast=b(p,paleWood,0,2.1,-.58,.10,3.4,.10);mast.rotation.z=.05;
 line(p,wood,0,3.7,-.57,0,1.9,1.12,.04);
 const sail=new T.BufferGeometry();sail.setAttribute('position',new T.Float32BufferAttribute([0,3.6,-.55,0,.95,-.55,.23,1.21,1.02],3));sail.computeVertexNormals();
 const cloth=paper.clone();cloth.side=T.DoubleSide;p.add(new T.Mesh(sail,cloth));
 return p;
}
function lighthouse(scene){
 const p=group(scene,7,height(7,-21.5),-21.5);
 obj(p,new T.CylinderGeometry(2.12,2.28,.48,14),stone,0,.07,0);
 const geom=new T.CylinderGeometry(1.07,1.86,8.2,14,17,true);
 const bands=new T.Mesh(geom,white);bands.position.y=4.25;bands.castShadow=bands.receiveShadow=true;p.add(bands);
 const blocks=[];
 for(let r=0;r<19;r++){
  const y=.41+r*.42,rad=1.89-y*.093;
  for(let j=0;j<16;j++){
   const a=(j+r*.5)*PI/8;
   blocks.push([sin(a)*rad,y,cos(a)*rad,rad*.405,.375,.17,a,0,
    (r>=5&&r<=7)||(r>=13&&r<=15)?[0x8b4743,0xa6594d,0x9b5348][Math.floor(rnd()*3)]:[0xc3b9a1,0xdbd2b4,0xb3a991][Math.floor(rnd()*3)]]);
  }
 }
 batch(p,box,std(0xffffff),blocks,true);
 b(p,mortar,0,1.18,1.77,1.24,2.34,.31);
 b(p,blueRoof,0,1.08,1.96,.95,2.04,.18);
 for(const x of [-.33,0,.33])b(p,wood,x,1.07,2.066,.052,1.85,.025);
 obj(p,sphere,brass,.32,1.1,2.12,.073);
 for(let i=0;i<3;i++)b(p,stone,0,.10+i*.11,2.55-i*.24,1.52,.23,.58);
 lantern(p,.9,2.48,1.86);
 obj(p,new T.CylinderGeometry(1.72,1.32,.41,14),mortar,0,8.26,0);
 obj(p,new T.CylinderGeometry(1.57,1.61,.12,14),iron,0,8.53,0);
 const lens=obj(p,sphere,pale.clone(),0,9.39,0,.63,.79,.63);lens.userData.lantern=true;
 for(let i=0;i<10;i++){
  const a=i*PI/5;b(p,iron,1.07*sin(a),9.3,1.07*cos(a),.075,1.59,.075);
  b(p,iron,1.55*sin(a),8.82,1.55*cos(a),.045,.61,.045);
 }
 obj(p,new T.TorusGeometry(1.55,.034,6,32),iron,0,9.12,0).rotation.x=PI/2;
 obj(p,cone,blueRoof,0,10.77,0,1.68,1.52,1.68);
 obj(p,sphere,brass,0,11.58,0,.18);
 const beamPivot=group(p,0,9.39,0);
 const beamMaterial=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,vertexShader:`
 varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
 `,fragmentShader:`
 varying vec2 v;void main(){float a=pow(v.y,2.)*.22;gl_FragColor=vec4(1.,.73,.36,a);}
 `});
 const beam=obj(beamPivot,new T.ConeGeometry(4.4,43,28,1,true),beamMaterial,21.45,0,0);beam.rotation.z=PI/2;beam.castShadow=false;beam.receiveShadow=false;beam.userData.lightBeam=true;
 const glowLight=new T.PointLight(0xffc17a,24,19,1.85);glowLight.position.y=9.35;p.add(glowLight);
 return {lens,beamPivot,glowLight};
}
function ruinedStation(scene,x,z,kind){
 const p=group(scene,x,height(x,z),z);
 b(p,stone,0,.05,0,4.6,.24,3.4);
 for(const side of [-1,1]){
  for(let j=0;j<5;j++)for(let i=0;i<4;i++){
   if(rnd()<.25&&i>1)continue;
   const a=b(p,[wall,stone,moss][Math.floor(rnd()*3)],side*1.89,.35+i*.4,-1.45+j*.65,.38,.365,.59);
   a.rotation.y=(rnd()-.5)*.19;
  }
 }
 for(let i=0;i<7;i++)b(p,i%3?wall:moss,-1.9+i*.58,.33+rnd()*.19,-1.48,.54,.52,.38);
 const plate=b(p,iron,0,.63,-.55,1.13,1.15,.8);plate.rotation.x=-.11;
 b(p,brass,0,1.16,-.44,1.17,.16,.72);
 obj(p,sphere,kind==='relay'?pale:glass,0,1.29,-.44,.32,.15,.23);
 for(let i=0;i<3;i++)b(p,wood,-.32+i*.32,1.275,-.17,.15,.045,.15);
 return p;
}
function cliff(scene,x,z,rx,rz,top){
 const n=11,positions=[],colors=[],rings=[],c=new T.Color();
 const palette=[0x554a57,0x6d5c61,0x827067,0x4b4656,0x9a8071];
 const rad=Array.from({length:n},()=>.8+rnd()*.35);
 for(const [y,scale] of [[-.63,1.13],[top*.32,1.03],[top-.19,.91],[top,1]]){
  const ring=[];
  for(let i=0;i<n;i++){
   const a=i/n*2*PI,r=rad[i]*scale;
   ring.push([x+sin(a)*rx*r,y+cos(a*2)*.16,z+cos(a)*rz*r]);
  }
  rings.push(ring);
 }
 function tri(a,b,d,shade){
  positions.push(...a,...b,...d);c.setHex(shade);
  for(let i=0;i<3;i++)colors.push(c.r,c.g,c.b);
 }
 for(let j=0;j<3;j++)for(let i=0;i<n;i++){
  const next=(i+1)%n,shade=j===2?(i%2?0x9fa454:0x7b8d49):palette[(i+j)%palette.length];
  tri(rings[j][next],rings[j][i],rings[j+1][i],shade);
  tri(rings[j][next],rings[j+1][i],rings[j+1][next],shade);
 }
 for(let i=0;i<n;i++)tri([x,top+.07,z],rings[3][i],rings[3][(i+1)%n],i%3?0x85964f:0x9ba354);
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.computeVertexNormals();
 const uv=[];
 for(let i=0;i<positions.length;i+=3)uv.push((positions[i]+positions[i+2]*.63)*.7,positions[i+1]*1.2+positions[i+2]*.15);
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 const cliffMaterial=new T.MeshStandardMaterial({vertexColors:true,roughness:.96,side:T.DoubleSide});
 if(stone.map)useSurface(cliffMaterial,stone.map,.075);
 const mesh=new T.Mesh(g,cliffMaterial);
 mesh.castShadow=mesh.receiveShadow=true;scene.add(mesh);
 return mesh;
}
function dockDetail(scene){
 const cliffs=[];
 for(const [x,z,rx,rz,h] of [[-16.6,23.9,3.8,3.9,2.4],[-19.6,21.2,3.2,4.2,3.3],[-15.3,28.1,2.4,2.8,1.1],[-20.1,26.8,2.5,2.7,1.5],[-.1,31,3.7,2.4,1.55],[3.9,29.6,4,2.9,2.4],[9.7,29,2.5,2.8,1.32]]){
  cliffs.push(cliff(scene,x,z,rx,rz,h));
  for(let j=0;j<4;j++){
   const a=rnd()*6.28,s=.36+rnd()*.45;
   obj(scene,rock,stone,x+cos(a)*(rx+s*.25),-.12+s*.43,z+sin(a)*(rz+s*.32),s,s*.94,s*.88);
  }
 }
 for(const [x,z] of [[-10.6,17.7],[-3,16.3],[-13.4,21.1]]){
  const g=group(scene,x,height(x,z),z);g.rotation.y=.38;
  for(const side of [-1,1]){
   b(g,iron,side*.68,.28,0,.12,.56,.43);
   b(g,iron,side*.68,.64,-.24,.09,1.1,.095);
  }
  for(const i of [-1,0,1]){
   b(g,paleWood,0,.56,i*.127,1.67,.074,.12);
   b(g,paleWood,0,.74+i*.13,-.29,1.67,.11,.068);
  }
 }
 for(const x of [-9.2,-6.8])for(let j=0;j<5;j++){
  const z=21.5+j*1.95;
  b(scene,wood,x,.43,z,.15,.91,.15);
  if(j<4){
   const q=z+1.95;
   line(scene,paper,x,.71,z,x,.47,(z+q)/2,.027);
   line(scene,paper,x,.47,(z+q)/2,x,.71,q,.027);
  }
 }
 const yellow=std(0xcc8c28), hull=std(0x654735);
 const craft=group(scene,-4.4,-.29,26.8);craft.rotation.y=-.26;
 for(const side of [-1,1]){
  obj(craft,sphere,yellow,side*1.1,.07,0,.39,.31,2.02);
  b(craft,hull,side*1.1,.32,0,.39,.075,2.48);
 }
 for(const z of [-.9,.9])b(craft,brass,0,.32,z,2.43,.09,.15);
 b(craft,wood,0,.4,0,1.5,.08,1.4);
 line(craft,iron,0,.41,-.18,0,3.39,-.18,.048);
 line(craft,wood,0,1.03,-.18,0,1.03,1.48,.04);
 const sail=new T.BufferGeometry();
 sail.setAttribute('position',new T.Float32BufferAttribute([0,3.36,-.18,.18,1.03,1.48,0,1.03,-.18],3));sail.computeVertexNormals();
 const cloth=std(0x536b85);cloth.side=T.DoubleSide;
 obj(craft,sail,cloth,0,0,0);
 line(craft,paper,0,3.36,-.18,1.1,.43,1.28,.016);
 line(craft,paper,0,3.36,-.18,-1.1,.43,1.28,.016);
 return cliffs;
}

function grassClump(){
 const positions=[],colors=[];
 for(let i=0;i<7;i++){
  const angle=i*2.39996,spread=i===0?0:.17+i*.064;
  const x=cos(angle)*spread,z=sin(angle)*spread;
  const w=.19+(i%3)*.032,h=.57+(i%4)*.13;
  const baseA=[x-sin(angle)*w,0,z+cos(angle)*w],baseB=[x+sin(angle)*w,0,z-cos(angle)*w];
  const bend=[x+cos(angle)*.46,h*.62,z+sin(angle)*.46],tip=[x+cos(angle)*.96,h,z+sin(angle)*.96];
  positions.push(...baseA,...baseB,...bend,...baseA,...bend,...tip);
  for(const shade of [.52,.58,.88,.52,.88,1.22])colors.push(shade,shade,shade);
 }
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));geometry.computeVertexNormals();
 return geometry;
}
function vegetation(scene,blocks,occluders){
 const grass=[],rocks=[],flowers=[],trees=[];
 const protectedSpots=[[-10,12],[-4,11],[-8,18],[-6,13],[-13,0],[14,1],[7,-21],[8,-18],[0,6],[9,3],[2,15],[15,-8]];
 const leafMaterial=std(0xffffff);
 for(let i=0;i<190;i++){
  const x=(rnd()-.5)*55,z=(rnd()-.5)*61;
  const inVillage=z>7&&x>-15&&x<8;
  if(inVillage||coast(x,z)>.87||pathDistance(x,z)<4.1
   ||protectedSpots.some(([a,b])=>hypot(a-x,b-z)<4.4)
   ||trees.some(t=>hypot(t.x-x,t.z-z)<4.1)
   ||blocks.some(t=>hypot(t.x-x,t.z-z)<2.6))continue;
  const y=height(x,z),scale=.7+rnd()*.48;
  const tree=group(scene,x,y,z), leaves=[];
  obj(tree,cylinder,wood,0,1.11*scale,0,.15*scale,2.28*scale,.15*scale);
  for(let j=0;j<4;j++){
   const a=rnd()*PI*2,r=j===0?0:rnd()*.72*scale;
   leaves.push([cos(a)*r,(2.05+rnd()*1.24)*scale,sin(a)*r,
    (.71+rnd()*.52)*scale,(.72+rnd()*.51)*scale,(.73+rnd()*.51)*scale,a,.2,
    [0x344f39,0x416446,0x526d46,0x627751,0x3b5a46][Math.floor(rnd()*5)]]);
  }
  batch(tree,rock,leafMaterial,leaves,true);
  const base={x,z,r:.39};
  trees.push(base);blocks.push(base);
  occluders.push({object:tree,bounds:new T.Box3(
   new T.Vector3(x-1.6*scale,y,z-1.6*scale),
   new T.Vector3(x+1.6*scale,y+4.4*scale,z+1.6*scale))});
 }
 for(let i=0;i<2550;i++){
  const x=(rnd()-.5)*99,z=(rnd()-.5)*64,d=coast(x,z);
  if(d>.94||pathDistance(x,z)<2.05||protectedSpots.some(([a,b])=>hypot(a-x,b-z)<1.5))continue;
  const s=.15+rnd()*.38, y=height(x,z);
  grass.push([x,y-.03,z,s*.62,s,s*.62,rnd()*6,(rnd()-.5)*.14,[0x7a8853,0x536944,0x819061,0x4b6b50,0x99935e][Math.floor(rnd()*5)]]);
  if(i%17===0)flowers.push([x,y+s*.87,z,.078,.083,.078,0,0,i%2?0xe7cb81:0xc0a4ac]);
 }
 for(let i=0;i<270;i++){
  const x=(rnd()-.5)*61,z=(rnd()-.5)*69,d=coast(x,z),y=height(x,z)-3.75*T.MathUtils.smoothstep(d,.92,1.065);
  if(d>1.025||y<-.56||protectedSpots.some(([a,b])=>hypot(a-x,b-z)<2.2))continue;
  const s=d>.9?.24+rnd()*.72:.055+rnd()*.24;
  rocks.push([x,y+s*.12,z,s,s*.65,s*.88,rnd()*6,.2,[0x8e8877,0x7d8073,0x5f7167,0x96938b][Math.floor(rnd()*4)]]);
 }
 const blades=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.91});
 batch(scene,grassClump(),blades,grass);batch(scene,rock,std(0xffffff),flowers);
 batch(scene,rock,std(0xffffff),rocks,true);
}
const shadowMaterial=new T.MeshBasicMaterial({
 color:0x141911,vertexColors:true,transparent:true,depthWrite:false,
 side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,toneMapped:false
});
function groundShadow(scene,xRadius,zRadius,opacity,angle=0){
 const geometry=new T.RingGeometry(0,1,20,4).rotateX(-PI/2).rotateY(angle);
 const positions=geometry.attributes.position;
 const colors=[],offsets=[];
 for(let i=0;i<positions.count;i++){
  const x=positions.getX(i),z=positions.getZ(i);
  offsets.push([x*xRadius,z*zRadius]);
  colors.push(1,1,1,opacity*(1-T.MathUtils.smoothstep(hypot(x,z),.25,1)));
 }
 geometry.setAttribute('color',new T.Float32BufferAttribute(colors,4));
 const mesh=new T.Mesh(geometry,shadowMaterial);
 mesh.userData.groundShadow=true;mesh.frustumCulled=false;scene.add(mesh);
 return {mesh,place(x,z,strength=1){
  mesh.visible=strength>.025;
  for(let i=0;i<positions.count;i++){
   const [dx,dz]=offsets[i],px=x+dx,pz=z+dz,d=coast(px,pz);
   const y=height(px,pz)-3.75*T.MathUtils.smoothstep(d,.92,1.065);
   positions.setXYZ(i,px,y+.036,pz);
   geometry.attributes.color.setW(i,colors[i*4+3]*strength);
  }
  positions.needsUpdate=geometry.attributes.color.needsUpdate=true;
 }};
}
export function character(scene,palette,scale=1){
 const root=group(scene,0,0,0);root.scale.setScalar(scale);
 const coat=std(palette[0]),accent=std(palette[1]),skin=std(palette[2]),boots=std(0x292b29), hair=std(palette[3]);
 const hip=group(root,0,.91,0),legs=group(root,0,.91,0),limbs=[];
 const upper=.414,lower=.408;
 let phase=0,stride=0,effort=0;
 const planted=new T.Vector3(),local=new T.Vector3(),contact=new T.Vector3();
 const bodyShadow=groundShadow(scene,.62*scale,.47*scale,.35);
 const fabric=std(palette[0]),leather=std(0x4d392a),eyeWhite=std(0xd8d6c3),lip=std(0x8f534a);
 obj(hip,sphere,coat,0,.28,0,.275,.407,.172);
 obj(hip,new T.CylinderGeometry(.205,.278,.33,14),coat,0,-.025,0);
 obj(hip,cylinder,skin,0,.641,.025,.083,.166,.082);
 obj(hip,sphere,accent,0,.57,.018,.202,.085,.176);
 const head=group(hip,0,.84,.04);
 obj(head,sphere,skin,0,0,0,.152,.203,.149);
 obj(head,sphere,skin,0,-.092,.057,.121,.103,.102);
 obj(head,sphere,hair,0,.103,-.023,.158,.118,.151);
 obj(head,sphere,hair,0,.013,-.079,.155,.155,.088);
 for(const side of [-1,1]){
  obj(head,sphere,skin,side*.143,-.013,-.005,.036,.058,.029);
  obj(head,sphere,eyeWhite,side*.058,.012,.135,.032,.014,.012);
  obj(head,sphere,boots,side*.058,.012,.146,.012,.013,.007);
  obj(head,sphere,hair,side*.057,.044,.136,.035,.008,.008).rotation.z=side*.11;
 }
 obj(head,sphere,skin,0,-.029,.146,.026,.052,.039);
 obj(head,sphere,lip,0,-.089,.143,.036,.008,.009);
 b(hip,leather,0,.058,0,.482,.072,.345);b(hip,brass,0,.058,.18,.101,.077,.029);
 for(const y of [.185,.29,.39])obj(hip,sphere,brass,.025,y,.165,.023,.023,.012);
 b(hip,leather,.269,.014,.033,.153,.245,.207).rotation.z=.13;
 line(hip,leather,-.18,.53,.154,.212,.1,.181,.016);
 for(const side of [-1,1]){
  const leg=group(legs,side*.115,0,0);
  leg.rotation.order='ZXY';
  obj(leg,sphere,boots,0,-.19,0,.095,.25,.098);
  const knee=group(leg,0,-upper,0);
  obj(knee,sphere,boots,0,-.157,0,.079,.213,.081);
  const foot=group(knee,0,-lower,0);
  obj(foot,sphere,leather,0,.045,.01,.081,.127,.087);
  obj(foot,sphere,leather,0,-.036,.066,.09,.067,.156);
  const arm=group(hip,side*.247,.457,0);
  obj(arm,sphere,fabric,side*.028,-.129,0,.087,.19,.091);
  const elbow=group(arm,side*.04,-.257,0);
  obj(elbow,sphere,fabric,0,-.121,.013,.069,.153,.071);
  obj(elbow,sphere,skin,0,-.263,.036,.057,.082,.048);
  arm.rotation.z=side*.105;
  limbs.push({leg,knee,foot,arm,elbow,side,anchor:new T.Vector3(),grounded:false,shadow:groundShadow(scene,.23*scale,.27*scale,.36)});
 }
 return {root,resetGait(){
  phase=0;stride=effort=0;
  for(const limb of limbs)limb.grounded=false;
 },pose(time,travel=0,dt=1/60){
  const speed=travel/Math.max(dt,.001)/scale;
  const blend=1-Math.exp(-dt*11);
  effort+=(T.MathUtils.smoothstep(speed,.12,2.9)-effort)*blend;
  stride+=(T.MathUtils.clamp(speed*.38,.83,1.84)-stride)*blend;
  phase=(phase+travel/Math.max(.78,stride)/scale)%1;
  const sway=sin(phase*2*PI),bob=cos(phase*4*PI);
  const pelvis=.902-.047*effort+.018*bob*effort;
  hip.position.set(sway*.026*effort,pelvis,0);
  hip.rotation.set(.021+.079*effort,-sway*.115*effort,sway*.041*effort);
  legs.position.copy(hip.position);
  head.rotation.set(-hip.rotation.x*.63,-hip.rotation.y*.7,-hip.rotation.z*.6);
  root.updateMatrixWorld();
  bodyShadow.place(root.position.x+.15,root.position.z-.08);
  for(const limb of limbs){
   const {leg,knee,foot,arm,elbow,side,anchor}=limb;
   const cycle=(phase+(side===1?.5:0))%1;
   const stance=.58,support=cycle<stance;
   const swing=T.MathUtils.clamp((cycle-stance)/(1-stance),0,1);
   const eased=swing*swing*(3-2*swing);
   const reach=stride*stance*.5*effort;
   const ahead=support?reach*(1-2*cycle/stance):reach*(2*eased-1);
   const lift=support?0:sin(swing*PI)*(.075+.14*effort)*effort;
   local.set(side*.115,0,ahead);
   planted.copy(local);root.localToWorld(planted);
   const walking=speed>.09;
   if(support&&walking){
    if(!limb.grounded||Math.hypot(planted.x-anchor.x,planted.z-anchor.z)>.54*scale)anchor.copy(planted);
    limb.grounded=true;planted.copy(anchor);
   }else limb.grounded=false;
   planted.y=height(planted.x,planted.z)+(.105+lift)*scale;
   root.worldToLocal(planted);
   const vertical=Math.max(.25,pelvis-planted.y),forward=planted.z;
   const lateral=planted.x-hip.position.x-leg.position.x;
   const down=hypot(vertical,lateral);
   leg.rotation.z=Math.atan2(lateral,vertical);
   const length=T.MathUtils.clamp(hypot(down,forward),.38,upper+lower-.006);
   const bend=PI-Math.acos((upper*upper+lower*lower-length*length)/(2*upper*lower));
   const hipOffset=Math.acos((upper*upper+length*length-lower*lower)/(2*upper*length));
   leg.rotation.x=-Math.atan2(forward,down)-hipOffset;
   knee.rotation.x=bend;
   foot.rotation.x=-(leg.rotation.x+bend)+(support?0:sin(swing*2*PI)*.21*effort);
   foot.getWorldPosition(contact);
   limb.shadow.place(contact.x,contact.z,1-lift*3.6);
   const counter=cos(cycle*2*PI);
   arm.rotation.x=counter*.35*effort+sin(time*2.2)*.018;
   elbow.rotation.x=-.21-Math.max(0,-counter)*.44*effort;
  }
 }};
}
export function setAt(actor,x,z){actor.root.position.set(x,height(x,z),z);}
export function createWorld(canvasParent,touch){
 const canvas=document.createElement('canvas');
 const context=canvas.getContext('webgl2',{antialias:true,powerPreference:'high-performance'});
 const renderer=context?new T.WebGLRenderer({canvas,context}):softwareRenderer(canvas);
 renderer.setPixelRatio(Math.min(devicePixelRatio,touch?1.25:1.65));renderer.shadowMap.enabled=true;
 renderer.shadowMap.type=T.PCFShadowMap;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.06;
 renderer.domElement.setAttribute('aria-label','Трёхмерный остров');canvasParent.append(renderer.domElement);
 const scene=new T.Scene();scene.background=new T.Color(0xaebbb0);scene.fog=new T.FogExp2(0xaebbb0,.012);
 const cam=new T.PerspectiveCamera(43,1,.2,270);
 scene.add(new T.HemisphereLight(0xd6e6e9,0x66523c,.97));
 const sun=new T.DirectionalLight(0xffdbad,3.05);sun.position.set(-37,28,20);sun.castShadow=true;
 sun.shadow.mapSize.set(touch?1024:2048,touch?1024:2048);
 Object.assign(sun.shadow.camera,{left:-54,right:54,top:41,bottom:-41,near:1,far:115});
 sun.shadow.radius=2;sun.shadow.normalBias=.028;sun.shadow.bias=-.00035;scene.add(sun);
 const fill=new T.DirectionalLight(0xa3c8df,.34);fill.position.set(21,15,36);scene.add(fill);
 if(context)detailMaterials();
 const waterTime=water(scene);terrain(scene,Boolean(context));
 const blocks=[{x:-10,z:12,r:2.55},{x:-4,z:11,r:2.25},{x:2,z:15,r:2.35},{x:15,z:-8,r:2.45},{x:7,z:-21.5,r:2.17},{x:-13,z:-.75,r:1.1},{x:14,z:.43,r:1.08}];
 const houses=[
  cottage(scene,-10,12,.37,4.7,3.6),
  cottage(scene,-4,11,-.19,3.8,3),
  cottage(scene,2,15,-.62,4.2,3.1),
  cottage(scene,15,-8,-.45,4.8,3.4)
 ];
 const occluders=houses.map(object=>({object,bounds:new T.Box3().setFromObject(object)}));
 fence(scene,-12,14,-12.9,8);fence(scene,-2,15,-.5,18);fence(scene,4,-17,4,-20);
 for(const [x,z] of [[-8,16],[-4,7],[2,1],[6,-10],[-10,1],[12,3]]){
  const p=group(scene,x,height(x,z),z);
  b(p,wood,0,1.23,0,.13,2.51,.15);line(p,iron,0,2.44,0,.46,2.44,.12,.037);lantern(p,.43,2.21,.12);
 }
 for(const [x,z] of [[-8,13.8],[-8.8,14.1],[-3,13],[-5,14],[-10,18],[-9.5,18.7],[11,2]]){
  crate(scene,x,height(x,z)-.02,z,.47+rnd()*.37);
 }
 for(let i=0;i<21;i++){
  const z=21.5+i*.49;
  b(scene,paleWood,-8,.06,z,2.55,.15,.46);
  if(i%4===0)for(const x of [-9.23,-6.77]){b(scene,wood,x,-.27,z,.21,1.57,.21);b(scene,white,x,.54,z,.23,.14,.23);}
 }
 for(const object of [...dockDetail(scene),boat(scene,-12,29,-.28),boat(scene,4.7,34,.78)]){
  occluders.push({object,bounds:new T.Box3().setFromObject(object)});
 }
 const lampPanel=group(scene,14,height(14,1)-.02,1);
 b(lampPanel,iron,0,.91,-.22,1.55,1.48,.24);
 for(let row=0;row<4;row++)for(let col=0;col<4;col++){
  obj(lampPanel,sphere,(row+col)%3===0?glass:brass,(col-1.5)*.31,1.37-row*.31,-.06,.09,.09,.05);
 }
 const chessTable=group(scene,38,height(38,-10),-10);
 b(chessTable,wood,0,.62,0,1.55,.21,1.55);
 for(let row=0;row<8;row++)for(let col=0;col<8;col++){
  b(chessTable,(row+col)%2?iron:white,(col-3.5)*.17,.735,(row-3.5)*.17,.17,.025,.17);
 }
 ruinedStation(scene,-13,0,'archive');ruinedStation(scene,14,1,'relay');
 for(const [x,z,kind] of [[-38,-11,'archive'],[38,-11,'relay'],[30,-20,'relay']]){
  ruinedStation(scene,x,z,kind);
  blocks.push({x,z:z-.6,r:1.03});
  for(const side of [-1,1]){
   const px=x+side*3.3,y=height(px,z);
   obj(scene,rock,stone,px,y+.36,z,.86,.92,.68);
   const post=group(scene,px,y,z+1.6);b(post,wood,0,.62,0,.14,1.26,.14);lantern(post,0,1.51,0);
  }
 }
 for(const [x,z] of northernStops){
  ruinedStation(scene,x,z-1.6,'relay');
  blocks.push({x,z:z-2.2,r:1.03});
  for(const side of [-1,1]){
   const post=group(scene,x+side*2.6,height(x+side*2.6,z),z);
   b(post,wood,0,.85,0,.17,1.7,.17);lantern(post,0,1.88,0,false);
  }
 }
 const [wreck,quarry,post]=searchSites;
 const wreckage=boat(scene,wreck.x,wreck.z-1.5,1.1);
 wreckage.position.y=height(wreck.x,wreck.z)-.19;wreckage.rotation.z=.28;
 for(const [dx,z,tilt] of [[-2,-2,.15],[2,-2,-.1],[0,-3,1.35]]){
  const pillar=obj(scene,rock,stone,quarry.x+dx,height(quarry.x+dx,quarry.z+z)+1.35,quarry.z+z,.65,2.15,.74);
  pillar.rotation.z=tilt;
 }
 const watch=group(scene,post.x,height(post.x,post.z-2),post.z-2);
 for(const x of [-.82,.82])for(const z of [-.65,.65])b(watch,wood,x,2.35,z,.15,4.7,.15);
 b(watch,paleWood,0,3.8,0,1.9,.19,1.6);b(watch,wood,0,4.71,0,1.95,.15,.24);
 for(let i=0;i<10;i++)b(watch,paleWood,0,.35+i*.34,.72,.75,.08,.12);
 const tower=lighthouse(scene);vegetation(scene,blocks,occluders);
 const air=[];
 for(let i=0;i<68;i++)air.push([(rnd()-.5)*50,1+rnd()*5,(rnd()-.5)*53,.019+rnd()*.025]);
 const moteMaterial=new T.MeshBasicMaterial({color:0xf5cf8f,transparent:true,opacity:.63});
 const motes=batch(scene,new T.IcosahedronGeometry(1,0),moteMaterial,air.map(([x,y,z,s])=>[x,y,z,s,s,s]));
 const orb=obj(scene,sphere,glow(0x8affdc,3.8),0,0,0,.19);orb.visible=false;orb.castShadow=false;
 const ring=obj(orb,new T.TorusGeometry(1.7,.12,7,23),glow(0xa8ffe1,2),0,0,0);ring.rotation.x=PI*.33;
 const orbLight=new T.PointLight(0x8bffdb,9,8,2);orb.add(orbLight);
 if(!context){
  for(const {bounds} of occluders){
   const center=bounds.getCenter(new T.Vector3()),size=bounds.getSize(new T.Vector3());
   const shadow=groundShadow(scene,size.x*.68,size.z*.64,.42,.34);
   shadow.place(center.x+size.y*.43,center.z-size.y*.23);

  }
 }
 const ray=new T.Ray(), toward=new T.Vector3(), hit=new T.Vector3(), side=new T.Vector3();
 // Each occluder gets its own copies of its materials, so one house can fade without fading the rest.
 // The copies stay transparent (still writing depth) so a fade never forces a shader recompile.
 for(const occluder of occluders){
  occluder.fade=1;occluder.materials=[];
  if(!context)continue;
  const copies=new Map();
  occluder.object.traverse(mesh=>{
   if(!mesh.isMesh)return;
   if(!copies.has(mesh.material)){
    const copy=mesh.material.clone();copy.transparent=true;
    copies.set(mesh.material,copy);occluder.materials.push(copy);
   }
   mesh.material=copies.get(mesh.material);
  });
 }
 // Points on the hero the camera should always see: head, chest, feet and both shoulders.
 const probes=[[0,1.7],[0,1.05],[0,.25],[-.7,1.05],[.7,1.05]];
 function blocking(bounds,player){
  if(bounds.containsPoint(cam.position))return true;
  side.set(cam.position.z-player.z,0,player.x-cam.position.x).normalize();
  for(const [across,up] of probes){
   toward.copy(player).addScaledVector(side,across);toward.y+=up;
   const distance=ray.origin.copy(cam.position).distanceTo(toward);
   ray.direction.copy(toward).sub(ray.origin).normalize();
   const hitPoint=ray.intersectBox(bounds,hit);
   if(hitPoint&&hitPoint.distanceTo(ray.origin)<distance-.35)return true;
  }
  return false;
 }
 function clearView(player,dt=1/60){
  for(const occluder of occluders){
   const target=player&&blocking(occluder.bounds,player)?.2:1;
   occluder.fade=player?occluder.fade+(target-occluder.fade)*Math.min(1,dt*9):1;
   if(!context){occluder.object.visible=occluder.fade>.6;continue;}
   occluder.object.visible=occluder.fade>.02;
   for(const material of occluder.materials)material.opacity=occluder.fade;
  }
 }
 return {scene,cam,renderer,blocks,orb,occluders,clearView,accelerated:Boolean(context),resize(){
  const w=canvasParent.clientWidth,h=canvasParent.clientHeight;
  cam.aspect=w/Math.max(1,h);cam.updateProjectionMatrix();renderer.setSize(w,h,false);
 },draw(time,power){
  waterTime.value=time;tower.beamPivot.rotation.y=time*(power?.55:.19);
  tower.beamPivot.visible=power||sin(time*.75)>.55;
  tower.glowLight.intensity=power?42:8+Math.max(0,sin(time*2.1))*11;
  tower.lens.material.emissiveIntensity=power?3.7:.8+Math.max(0,sin(time*2.1))*.9;
  ring.rotation.y=time*2;motes.position.set(sin(time*.24)*1.3,sin(time*.38)*.32,cos(time*.21)*.6);
  renderer.render(scene,cam);
 }};
}

// Рельеф острова: холмы-террасы, уступы и обрывы поверх старой «пологой» высоты.
//  • Тропы, деревня и все места с заданиями остаются ровными: к ним рельеф плавно сходит на нет.
//  • Холмы ступенчатые: широкие площадки и крутые уступы. Крутой уступ — обрыв, на него не залезть
//    (см. canClimb); подниматься можно там, где склон пологий, обычно от тропы.
//  • Высота считается один раз в сетку 0,5 м, дальше — быстрая интерполяция.
import {pathDistance,coast} from './world.js';
import {patrols,patrolDistance} from './patrols.js';

const {hypot,floor,min,max,sin,cos,exp}=Math;
const smooth=(a,b,x)=>{const t=min(1,max(0,(x-a)/(b-a)));return t*t*(3-2*t);};

// Места, вокруг которых земля должна оставаться ровной: [x, z, радиус].
export const flatSpots=[
 [-13,0,7],[14,-1,9],[7,-21,8],[15,-8,5],[-38,-11,8],[38,-11,9],[45,-12,4],[30,-19.5,6],
 [-11,-35.5,7],[-20,-49.5,8],[2,-58,7],[20,-52,8],[28,-35,7],
 [-62,3,6],[61,4,6],[-23,-69,5]
];
// Невидимые коридоры к дальним уликам: тропинок там нет, но пройти можно.
const corridors=[[[-39,-11],[-62,4]],[[39,-11],[61,5]],[[-19,-49],[-23,-68]]];
// Большие холмы-ориентиры: [x, z, высота, радиус].
export const landmarks=[[9,-41,6.2,8.5],[-27,-24,4.6,7],[24,-25,4.2,6.5],[-44,0,3.4,5],[44,-1,3.6,5],[-3,-46,3.2,5.5],[-7,-15,4.2,6],[-16,-19,3.4,5],[22,-13.5,3.4,4.5],[-1,-30,3,4.5]];

function segment(x,z,[ax,az],[bx,bz]){
 const dx=bx-ax,dz=bz-az,t=min(1,max(0,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz)));
 return hypot(x-ax-dx*t,z-az-dz*t);
}
function hash(i,j){const s=sin(i*127.1+j*311.7)*43758.5453;return s-floor(s);}
function noise(x,z){
 const i=floor(x),j=floor(z),fx=x-i,fz=z-j,u=fx*fx*(3-2*fx),v=fz*fz*(3-2*fz);
 const a=hash(i,j),b=hash(i+1,j),c=hash(i,j+1),d=hash(i+1,j+1);
 return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v;
}
const fbm=(x,z)=>noise(x/17,z/17)*.6+noise(x/8+31,z/8-17)*.28+noise(x/4-9,z/4+5)*.12;
const STEP=1.35;
function terrace(h){
 const t=h/STEP,f=floor(t);
 return STEP*(f+smooth(.58,.9,t-f));
}
// Насколько здесь можно «поднимать» землю (0 — ровно, 1 — полный рельеф).
export function freedom(x,z){
 let m=smooth(2,5.5,pathDistance(x,z));
 for(const [a,b] of corridors)m=min(m,smooth(1.6,5,segment(x,z,a,b)));
 for(const [sx,sz,r] of flatSpots)m=min(m,smooth(r,r+6,hypot(x-sx,z-sz)));
 // маршруты стражников и их укрытия тоже ровные, чтобы никто не застревал
 if(m>0){
  m=min(m,smooth(1.6,4.5,patrolDistance(x,z)));
  for(const p of patrols)for(const [hx,hz] of [...p.hideouts,...p.exits,...(p.camp?[p.camp]:[])])m=min(m,smooth(1.4,3.5,hypot(x-hx,z-hz)));
 }
 // деревня у причала
 const village=max(smooth(5,9,x-8),smooth(5,9,-16-x),smooth(5,9,6-z));
 m=min(m,max(village,0));
 return m*(1-smooth(.74,.86,coast(x,z)));
}
function raw(x,z){
 let h=6.4*smooth(.36,.84,fbm(x,z));
 for(const [lx,lz,lh,lr] of landmarks)h=max(h,lh*exp(-((x-lx)**2+(z-lz)**2)/(lr*lr)));
 return h;
}

const X0=-88,Z0=-95,CELL=.5,NX=353,NZ=285;
let grid=null;
function build(){
 grid=new Float32Array(NX*NZ);
 for(let j=0;j<NZ;j++)for(let i=0;i<NX;i++){
  const x=X0+i*CELL,z=Z0+j*CELL,m=freedom(x,z);
  grid[j*NX+i]=m>0?terrace(raw(x,z))*m:0;
 }
}
export function relief(x,z){
 if(!grid)build();
 const gx=(x-X0)/CELL,gz=(z-Z0)/CELL;
 if(gx<0||gz<0||gx>=NX-1||gz>=NZ-1)return 0;
 const i=floor(gx),j=floor(gz),u=gx-i,v=gz-j,k=j*NX+i;
 const a=grid[k],b=grid[k+1],c=grid[k+NX],d=grid[k+NX+1];
 return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v;
}
// Крутизна склона (подъём на метр пути) — для окраски скал и размещения камней.
export function steepness(x,z){
 const e=.35;
 return hypot(relief(x+e,z)-relief(x-e,z),relief(x,z+e)-relief(x,z-e))/(2*e);
}
// Можно ли шагнуть из (x0,z0) в (x1,z1): вниз — всегда, вверх — только по нестрашному склону.
export const MAX_SLOPE=1.05;
export function canClimb(height,x0,z0,x1,z1){
 const rise=height(x1,z1)-height(x0,z0);
 return rise<=hypot(x1-x0,z1-z0)*MAX_SLOPE+.002;
}

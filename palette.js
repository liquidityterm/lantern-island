import * as T from './vendor/three.module.min.js';

// Цветовые гаммы острова. Тема выбирается параметром адреса ?theme=… (для сравнения),
// иначе берётся DEFAULT_THEME. Каждая тема задаёт небо, свет, воду и то, во что
// перекрашивается вся «зелень» (трава, листья, мох, кусты из locations.js).
export const DEFAULT_THEME='classic';

// hue — новый оттенок в градусах, spread — насколько сохранять разброс исходных оттенков,
// sat/light — множители насыщенности и яркости.
const themes={
 classic:null,
 sunset:{
  name:'Тёплая осень на закате',
  sky:0xeab48a,fogDensity:.011,exposure:1.12,
  hemi:[0xffd8b0,0x6b4430,.92],sun:[0xffb575,3.4,[-38,24,18]],fill:[0x9fb2d8,.3],
  ground:{hue:46,spread:.5,sat:.78,light:1.3},
  leaves:{hue:6,spread:1.05,sat:1.45,light:1.15},
  water:{shallow:[.10,.31,.34],deep:[.02,.085,.15],reflectLow:[.88,.66,.50],reflectHigh:[.36,.42,.58],
   far:[.50,.40,.36],foam:[.96,.88,.80],shine:[1,.68,.38]}
 },
 north:{
  name:'Холодное северное море',
  sky:0xb9cbda,fogDensity:.011,exposure:1.08,
  hemi:[0xe6eff6,0x4c5462,1.02],sun:[0xfff2e2,2.8,[-37,28,20]],fill:[0xa6c6ee,.42],
  ground:{hue:40,spread:.6,sat:.62,light:1.4},
  leaves:{hue:200,spread:.8,sat:.5,light:.78},
  water:{shallow:[.10,.29,.40],deep:[.01,.055,.14],reflectLow:[.72,.80,.86],reflectHigh:[.26,.40,.58],
   far:[.56,.65,.73],foam:[.93,.96,.98],shine:[1,.95,.86]}
 },
 dusk:{
  name:'Сумерки и огни маяка',
  sky:0x4d466c,fogDensity:.016,exposure:1.22,
  hemi:[0x988fd0,0x4a3438,1.05],sun:[0xff9668,1.75,[-42,12,10]],fill:[0x7a90e6,.6],
  ground:{hue:24,spread:.6,sat:.62,light:1.0},
  leaves:{hue:265,spread:1.2,sat:.42,light:.8},
  water:{shallow:[.08,.15,.28],deep:[.015,.03,.09],reflectLow:[.30,.25,.42],reflectHigh:[.12,.13,.30],
   far:[.12,.11,.20],foam:[.72,.70,.84],shine:[1,.62,.38]}
 }
};

function pick(){
 let name=DEFAULT_THEME;
 try{const asked=new URLSearchParams(location.search).get('theme');if(asked&&asked in themes)name=asked;}catch{}
 return themes[name];
}
export const theme=pick();

// Исходная вода, чтобы шейдер выглядел как раньше, если тема не выбрана.
export const waterColors=theme?.water??{shallow:[.055,.24,.205],deep:[.008,.069,.127],
 reflectLow:[.51,.60,.64],reflectHigh:[.14,.32,.48],far:[.24,.38,.44],foam:[.81,.87,.83],shine:[1,.77,.46]};

const hsl={h:0,s:0,l:0};
const GREEN_FROM=62/360,GREEN_TO=152/360,GREEN_MID=100/360;
// Перекрашивает только зелёные оттенки; камень, дерево, черепица и магический шар не меняются.
function recolor(color,rule){
 color.getHSL(hsl);
 if(hsl.h<GREEN_FROM||hsl.h>GREEN_TO||hsl.s<.1)return;
 const h=((rule.hue/360+(hsl.h-GREEN_MID)*rule.spread)%1+1)%1;
 color.setHSL(h,Math.min(1,hsl.s*rule.sat),Math.min(.95,hsl.l*rule.light));
}
function recolorAttribute(attribute,rule){
 const c=new T.Color();
 for(let i=0;i<attribute.count;i++){
  c.setRGB(attribute.getX(i),attribute.getY(i),attribute.getZ(i),T.LinearSRGBColorSpace);
  recolor(c,rule);
  attribute.setXYZ(i,c.r,c.g,c.b);
 }
 attribute.needsUpdate=true;
}

export function applyPalette(scene,renderer,{hemi,sun,fill,waterLight}){
 if(!theme)return;
 scene.background=new T.Color(theme.sky);
 scene.fog=new T.FogExp2(theme.sky,theme.fogDensity);
 renderer.toneMappingExposure=theme.exposure;
 hemi.color.set(theme.hemi[0]);hemi.groundColor.set(theme.hemi[1]);hemi.intensity=theme.hemi[2];
 sun.color.set(theme.sun[0]);sun.intensity=theme.sun[1];sun.position.set(...theme.sun[2]);
 waterLight?.copy(sun.position).normalize();
 fill.color.set(theme.fill[0]);fill.intensity=theme.fill[1];
 const done=new Set();
 scene.traverse(o=>{
  if(!o.isMesh)return;
  const rule=o.material?.userData?.leaves?theme.leaves:theme.ground;
  if(o.isInstancedMesh&&o.instanceColor&&!done.has(o.instanceColor)){
   done.add(o.instanceColor);recolorAttribute(o.instanceColor,rule);
  }
  const vertexColors=o.geometry?.attributes?.color;
  if(vertexColors&&vertexColors.itemSize===3&&!done.has(vertexColors)){
   done.add(vertexColors);recolorAttribute(vertexColors,rule);
  }
  for(const m of Array.isArray(o.material)?o.material:[o.material]){
   if(!m||done.has(m)||!m.color)continue;
   done.add(m);recolor(m.color,rule);
   if(m.emissive&&m.emissive.getHex())recolor(m.emissive,rule);
  }
 });
}

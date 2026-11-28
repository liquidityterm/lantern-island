// Киношная постобработка для пролога: свечение ярких огней (bloom), цветокоррекция
// «тёплые света, холодные тени», лёгкая хроматическая аберрация, виньетка и зерно плёнки.
// Сцена рисуется в HDR-текстуру, потом один полноэкранный проход собирает кадр.
import * as T from './vendor/three.module.min.js';

const quadVertex=`varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`;

export function createCinema(renderer){
 const size=new T.Vector2();
 const target=(scale,samples=0)=>new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,samples,depthBuffer:scale===1});
 const main=target(1,4),half=[target(.5),target(.5)],quarter=[target(.25),target(.25)];
 const camera=new T.OrthographicCamera(-1,1,1,-1,0,1);
 const quad=new T.Mesh(new T.PlaneGeometry(2,2));
 const scene=new T.Scene();scene.add(quad);quad.frustumCulled=false;

 const bright=new T.ShaderMaterial({uniforms:{src:{value:null},threshold:{value:1}},vertexShader:quadVertex,fragmentShader:`
  uniform sampler2D src;uniform float threshold;varying vec2 vUv;
  void main(){vec3 c=texture2D(src,vUv).rgb;float l=max(c.r,max(c.g,c.b));
   gl_FragColor=vec4(c*smoothstep(threshold,threshold*2.2,l),1.);}`});
 const blur=new T.ShaderMaterial({uniforms:{src:{value:null},dir:{value:new T.Vector2()}},vertexShader:quadVertex,fragmentShader:`
  uniform sampler2D src;uniform vec2 dir;varying vec2 vUv;
  void main(){
   vec3 c=texture2D(src,vUv).rgb*.227;
   c+=(texture2D(src,vUv+dir*1.38).rgb+texture2D(src,vUv-dir*1.38).rgb)*.316;
   c+=(texture2D(src,vUv+dir*3.23).rgb+texture2D(src,vUv-dir*3.23).rgb)*.07;
   gl_FragColor=vec4(c,1.);}`});
 const final=new T.ShaderMaterial({uniforms:{
  scene:{value:null},glowNear:{value:null},glowFar:{value:null},exposure:{value:1},time:{value:0},
  strength:{value:.9},grain:{value:.05},vignette:{value:.55},warmth:{value:1},fade:{value:1},aspect:{value:1}
 },vertexShader:quadVertex,fragmentShader:`
  uniform sampler2D scene,glowNear,glowFar;uniform float exposure,time,strength,grain,vignette,warmth,fade,aspect;varying vec2 vUv;
  vec3 fit(vec3 v){vec3 a=v*(v+.0245786)-.000090537;vec3 b=v*(.983729*v+.4329510)+.238081;return a/b;}
  vec3 aces(vec3 c){
   const mat3 I=mat3(vec3(.59719,.07600,.02840),vec3(.35458,.90834,.13383),vec3(.04823,.01566,.83777));
   const mat3 O=mat3(vec3(1.60475,-.10208,-.00327),vec3(-.53108,1.10813,-.07276),vec3(-.07367,-.00605,1.07602));
   return clamp(O*fit(I*(c*exposure/.6)),0.,1.);
  }
  vec3 srgb(vec3 c){return mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));}
  float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
  void main(){
   vec2 off=(vUv-.5);float r=dot(off*vec2(aspect,1.),off*vec2(aspect,1.));
   // хроматическая аберрация к краям кадра
   vec2 ca=off*.0025*r*3.;
   vec3 c=vec3(texture2D(scene,vUv+ca).r,texture2D(scene,vUv).g,texture2D(scene,vUv-ca).b);
   c+=(texture2D(glowNear,vUv).rgb*.65+texture2D(glowFar,vUv).rgb*.9)*strength;
   c=aces(c);
   // цветокор: холодные тени, тёплые света, чуть больше контраста
   float l=dot(c,vec3(.2126,.7152,.0722));
   c=mix(vec3(l),c,1.08);
   c+=mix(vec3(-.012,.004,.03),vec3(.03,.012,-.025)*warmth,smoothstep(.05,.7,l));
   c=clamp(c,0.,1.);c=c*c*(3.-2.*c)*.22+c*.78;
   c*=1.-vignette*smoothstep(.12,.75,r);
   c=srgb(c);
   c+=(hash(vUv*vec2(1733.,977.)+fract(time*7.3))-.5)*grain;
   gl_FragColor=vec4(c*fade,1.);
  }`});
 for(const m of [bright,blur,final]){m.depthTest=m.depthWrite=false;}

 function pass(material,out){quad.material=material;renderer.setRenderTarget(out);renderer.render(scene,camera);}
 function blurPair([a,b],w,h,spread){
  blur.uniforms.src.value=a.texture;blur.uniforms.dir.value.set(spread/w,0);pass(blur,b);
  blur.uniforms.src.value=b.texture;blur.uniforms.dir.value.set(0,spread/h);pass(blur,a);
 }
 const api={settings:final.uniforms,resize(){
  renderer.getDrawingBufferSize(size);
  const w=max1(size.x),h=max1(size.y);
  main.setSize(w,h);for(const t of half)t.setSize(max1(w/2),max1(h/2));for(const t of quarter)t.setSize(max1(w/4),max1(h/4));
  final.uniforms.aspect.value=w/h;
 },render(world,cam,time){
  renderer.getDrawingBufferSize(size);
  if(main.width!==max1(size.x)||main.height!==max1(size.y))api.resize();
  renderer.setRenderTarget(main);renderer.render(world,cam);
  bright.uniforms.src.value=main.texture;pass(bright,half[0]);
  blurPair(half,half[0].width,half[0].height,1);
  bright.uniforms.src.value=half[0].texture;bright.uniforms.threshold.value=.6;pass(bright,quarter[0]);bright.uniforms.threshold.value=1;
  blurPair(quarter,quarter[0].width,quarter[0].height,1.6);blurPair(quarter,quarter[0].width,quarter[0].height,3.2);
  final.uniforms.scene.value=main.texture;final.uniforms.glowNear.value=half[0].texture;final.uniforms.glowFar.value=quarter[0].texture;
  final.uniforms.exposure.value=renderer.toneMappingExposure;final.uniforms.time.value=time;
  pass(final,null);
 }};
 return api;
}
const max1=x=>Math.max(1,Math.floor(x));

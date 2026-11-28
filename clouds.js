// Облака, общие для неба, воды и земли: один и тот же узор шума, сдвигаемый ветром.
import * as T from './vendor/three.module.min.js';

const touch=typeof matchMedia==='function'&&matchMedia('(pointer: coarse)').matches;

// Общие для неба, воды и земли параметры облаков: сдвиг ветром и густота.
export const clouds={shift:{value:new T.Vector2()},cover:{value:.5},sunOffset:{value:new T.Vector2()},shadow:{value:0}};
export const cloudGLSL=`
#define CLOUD_OCTAVES ${touch?4:5}
uniform vec2 cloudShift,cloudSunOffset;uniform float cloudCover,cloudShadow;
float cHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float cNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(cHash(i),cHash(i+vec2(1.,0.)),f.x),mix(cHash(i+vec2(0.,1.)),cHash(i+1.),f.x),f.y);}
float cloudField(vec2 p){float f=0.,a=.5;
 for(int i=0;i<CLOUD_OCTAVES;i++){f+=a*cNoise(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return f;}
// мягкая версия на 3 октавы — для теней на земле и воде (дешевле)
float cloudSoft(vec2 p){float f=.5*cNoise(p+cloudShift);p=p*2.03+vec2(1.7,9.2);f+=.25*cNoise(p+cloudShift*2.03);p=p*2.03+vec2(1.7,9.2);f+=.125*cNoise(p+cloudShift*4.12);
 return smoothstep(cloudCover-.05,cloudCover+.3,f+.06);}
float cloudDensity(vec2 p){return smoothstep(cloudCover,cloudCover+.26,cloudField(p+cloudShift));}
`;
// Связать uniform'ы облаков с шейдером (вода, земля).
export function linkClouds(uniforms){
 uniforms.cloudShift=clouds.shift;uniforms.cloudCover=clouds.cover;
 uniforms.cloudSunOffset=clouds.sunOffset;uniforms.cloudShadow=clouds.shadow;
}


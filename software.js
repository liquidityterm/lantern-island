import * as T from './vendor/three.module.min.js';

const sun=new T.Vector3(-.64,.71,-.27).normalize();
export function softwareRenderer(canvas){
 const seabedTint=new T.Color(0x285e5d);
 const ctx=canvas.getContext('2d',{alpha:false});
 if(!ctx)throw Error('Canvas unavailable');
 let width=1,height=1,ratio=1;
 const v=new T.Vector3(),normal=new T.Vector3(),matrix=new T.Matrix4(),instance=new T.Matrix4(),clip=new T.Matrix4();
 const color=new T.Color(),tint=new T.Color(),textureCache=new WeakMap();
 const origin=new T.Vector3(),east=new T.Vector3(1,0,0),up=new T.Vector3(0,1,0);
 const instanceClip=new T.Matrix4(),point=new T.Vector3();
 function geometry(g){
  if(textureCache.has(g))return textureCache.get(g);
  const list=[],p=g.attributes.position,index=g.index;
  for(let i=0;i<(index?.count??p.count);i+=3){
   const get=j=>new T.Vector3().fromBufferAttribute(p,index?index.getX(i+j):i+j);
   const a=get(0),b=get(1),c=get(2);
   list.push({a,b,c,n:b.clone().sub(a).cross(c.clone().sub(a)).normalize()});
  }
  textureCache.set(g,list);return list;
 }
 function project(point,m){
  v.copy(point).applyMatrix4(m);
  return [(.5+.5*v.x)*width,(.5-.5*v.y)*height,v.z];
 }
 function visible(p){return p[2]>0&&p[2]<1;}
 function fill(tri){
  const {a,b,c,style,ellipse}=tri;
  if(ellipse){
   ctx.beginPath();ctx.ellipse(ellipse[0],ellipse[1],tri.rx,tri.ry,0,0,Math.PI*2);
   ctx.fillStyle=style;ctx.fill();return;
  }
  ctx.fillStyle=style;ctx.strokeStyle=style;ctx.lineWidth=.42;ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);ctx.lineTo(c[0],c[1]);ctx.closePath();ctx.fill();ctx.stroke();
 }
 function addMesh(tris,mesh,m,material,faces,instanceIndex=-1){
  matrix.multiplyMatrices(clip,m);
  color.copy(material.color??new T.Color(0xb4aa8d));
  if(instanceIndex>=0&&mesh.instanceColor){mesh.getColorAt(instanceIndex,tint);color.multiply(tint);}
  const vc=mesh.geometry.attributes.color;
  const light=material.emissiveIntensity&&material.emissive?.getHex()>0?1.5:1;
  for(let i=0;i<faces.length;i++){
   const f=faces[i],a=project(f.a,matrix),b=project(f.b,matrix),c=project(f.c,matrix);
   if(!visible(a)||!visible(b)||!visible(c)||Math.max(a[0],b[0],c[0])<0||Math.min(a[0],b[0],c[0])>width||Math.max(a[1],b[1],c[1])<0||Math.min(a[1],b[1],c[1])>height)continue;
   const area=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
   if(area>=-.08&&material.side!==T.DoubleSide)continue;
   normal.copy(f.n).transformDirection(m);
   const factor=(.65+Math.max(0,normal.dot(sun))*.7)*light;
   if(vc){const j=mesh.geometry.index?.getX(i*3)??i*3;tint.fromBufferAttribute(vc,j);}
   else tint.copy(color);
   tint.multiplyScalar(factor);
   let style=tint.getStyle(),d=(a[2]+b[2]+c[2])/3;
   if(mesh.userData.groundShadow){
    const index=mesh.geometry.index;
    const alpha=(vc.getW(index.getX(i*3))+vc.getW(index.getX(i*3+1))+vc.getW(index.getX(i*3+2)))/3;
    if(alpha<.015)continue;
    style='rgba(18,23,16,'+alpha+')';d-=.00024;
   }
   tris.push({a,b,c,style,d});
  }
 }
 return {
  domElement:canvas,shadowMap:{},setPixelRatio(v){ratio=Math.min(1,v);},
  setSize(w,h){width=w;height=h;canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);},
  render(scene,cam){
   scene.updateMatrixWorld();cam.updateMatrixWorld();clip.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);
   ctx.setTransform(ratio,0,0,ratio,0,0);
   const sea=ctx.createLinearGradient(0,0,0,height);sea.addColorStop(0,'#647e82');sea.addColorStop(.42,'#34575e');sea.addColorStop(1,'#193b46');ctx.fillStyle=sea;ctx.fillRect(0,0,width,height);
   ctx.fillStyle='#c1d6c225';
   const time=performance.now()*.02;
   for(let i=0;i<400;i++)ctx.fillRect((i*83.43+time)%(width+30)-15,(i*51.13)%height,4+i%19,.65);
   const tris=[],lights=[],beams=[];
   scene.traverseVisible(o=>{
    if(!o.isMesh)return;
    if(o.userData.lightBeam){
     const start=project(origin,instanceClip.multiplyMatrices(clip,o.parent.matrixWorld));
     const end=project(point.set(42,0,0),instanceClip);
     if(visible(start)&&visible(end))beams.push([start,end]);
    }
    if(o.material.isShaderMaterial)return;
    if(o.userData.lantern){
     const p=project(origin,instanceClip.multiplyMatrices(clip,o.matrixWorld));
     if(visible(p))lights.push([p,Math.max(7,Math.min(26,(1-p[2])*3500))]);
    }
    if(o.isInstancedMesh){
     if(o.count>1100)return;
     const g=o.geometry;
     for(let i=0;i<o.count;i++){
      o.getMatrixAt(i,instance);instance.premultiply(o.matrixWorld);
      if(g.type==='IcosahedronGeometry'||g.type==='CylinderGeometry'){
       instanceClip.multiplyMatrices(clip,instance);
       const p=project(origin,instanceClip);
       if(!visible(p)||p[0]<-80||p[0]>width+80||p[1]<-80||p[1]>height+80)continue;
       const r=project(east,instanceClip),top=project(up,instanceClip),size=Math.max(.7,Math.abs(r[0]-p[0]));
       if(o.instanceColor)o.getColorAt(i,tint);else tint.copy(o.material.color);
       if(g.type==='CylinderGeometry'){
        const a=[p[0]-size,p[1]+(p[1]-top[1])],b=[top[0]-size,top[1]],c=[top[0]+size,top[1]],d=[p[0]+size,a[1]];
        const style=tint.getStyle();tris.push({a,b,c,d:p[2],style},{a,b:c,c:d,d:p[2],style});
       }else tris.push({ellipse:p,rx:size,ry:Math.max(.7,p[1]-top[1]),style:tint.getStyle(),d:p[2]});
      }else addMesh(tris,o,instance,o.material,geometry(g),i);
     }
    }else if(o.geometry.type==='PlaneGeometry'&&o.geometry.attributes.color){
     const pos=o.geometry.attributes.position,colors=o.geometry.attributes.color,n=o.geometry.parameters.widthSegments+1;
     for(let j=0;j+3<=o.geometry.parameters.heightSegments;j+=3)for(let i=0;i+3<n;i+=3){
      const k=j*n+i,ids=[k,k+3,k+3*n,k+3*n+3];
      const groundY=ids.reduce((sum,index)=>sum+pos.getY(index),0)/4;
      if(groundY<-2.5)continue;
      const [a,b,c,d]=ids.map(q=>project(point.fromBufferAttribute(pos,q),clip));
      if(![a,b,c,d].every(visible))continue;
      tint.fromBufferAttribute(colors,k).multiplyScalar(1.14);
      const waterDepth=Math.max(0,-.48-groundY);
      if(waterDepth>0)tint.lerp(seabedTint,Math.min(.92,.15+waterDepth*.38));
      const style=tint.getStyle();
      const depth=(a[2]+b[2]+c[2]+d[2])/4+.00018;
      tris.push({a,b,c,d:depth,style},{a:b,b:d,c,d:depth,style});
     }
    }else addMesh(tris,o,o.matrixWorld,o.material,geometry(o.geometry));
   });
   tris.sort((a,b)=>b.d-a.d).forEach(fill);
   for(const [a,b] of beams){
    const fade=ctx.createLinearGradient(a[0],a[1],b[0],b[1]);fade.addColorStop(0,'#ffcf7758');fade.addColorStop(1,'#ffcf7700');
    ctx.fillStyle=fade;ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0]-9,b[1]-23);ctx.lineTo(b[0]+9,b[1]+23);ctx.closePath();ctx.fill();
   }
   for(const [p,r] of lights){
    const halo=ctx.createRadialGradient(p[0],p[1],0,p[0],p[1],r);
    halo.addColorStop(0,'#ffca785c');halo.addColorStop(1,'#ffb95400');ctx.fillStyle=halo;ctx.fillRect(p[0]-r,p[1]-r,2*r,2*r);
   }
  }
 };
}

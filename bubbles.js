// Короткие реплики облачком над головой персонажа. Облачко следует за героем на экране,
// живёт пару секунд и не мешает управлению.
import * as T from './vendor/three.module.min.js';

export function createBubbles(layer,cam){
 const active=new Map();
 const point=new T.Vector3();
 function say(actor,text,seconds,kind='',name=''){
  let bubble=active.get(actor);
  if(!bubble){
   const el=document.createElement('div');el.className='bubble';layer.append(el);
   bubble={el,until:0};active.set(actor,bubble);
  }
  bubble.el.className='bubble '+kind;bubble.el.textContent=text;
  if(name)bubble.el.dataset.name=name;else delete bubble.el.dataset.name;
  bubble.until=performance.now()+(seconds??Math.min(4.2,1.6+text.length*.05))*1000;
  bubble.el.classList.remove('pop');void bubble.el.offsetWidth;bubble.el.classList.add('pop');
 }
 function update(){
  const now=performance.now(),w=layer.clientWidth,h=layer.clientHeight;
  for(const [actor,bubble] of active){
   if(now>bubble.until){bubble.el.remove();active.delete(actor);continue;}
   point.copy(actor.eye);point.y+=.55;point.project(cam);
   const visible=point.z<1&&Math.abs(point.x)<1.1&&Math.abs(point.y)<1.1;
   bubble.el.style.display=visible?'':'none';
   if(!visible)continue;
   const x=(point.x*.5+.5)*w,y=(-point.y*.5+.5)*h;
   bubble.el.style.transform='translate('+x.toFixed(1)+'px,'+y.toFixed(1)+'px) translate(-50%,-100%)';
   bubble.el.classList.toggle('fading',bubble.until-now<350);
  }
 }
 function clear(){for(const bubble of active.values())bubble.el.remove();active.clear();}
 function text(actor,value){const bubble=active.get(actor);if(bubble)bubble.el.textContent=value;}
 function hide(actor){const bubble=active.get(actor);if(bubble){bubble.el.remove();active.delete(actor);}}
 return {say,update,clear,text,hide};
}

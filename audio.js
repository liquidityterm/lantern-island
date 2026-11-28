const voiced={
 mara:{actor:'mara'},mara2:{actor:'mara'},
 relay:{actor:'ivo',line:'Рен? Нас четверо. Мы на рифе, вода поднимается. Когда луч светит на север, вижу проход между камнями. Если услышишь мой голос со стороны моря, это линза. Слушай трубку.'},
 guideBoats:{actor:'ivo',line:'У меня слева бурун, справа тёмная полоса воды. За ней вижу фонари причала. Куда держать?'},
 boatRetry:{actor:'ivo',line:'Там риф! Сдаю назад. Справа от меня всё ещё чистая вода.'},
 light:{actor:'mara',line:'Я услышала маму в последний раз. Спасибо, что вернул его.'},
 voice:{actor:'mara',line:'Второй маяк горит. Ищите меня на юге.'}
};
const chordLoop=[[50,57,60,64],[46,53,57,60],[53,60,64,67],[48,55,58,62]];
const melody=[[74,69,null,72,76,null,72,69],[72,null,69,65,67,null,69,null],[72,76,79,null,77,76,72,null],[70,67,null,74,72,null,67,null]];
const hz=n=>440*2**((n-69)/12);
export function makeAudio(recorded={}){
 let ctx,master,music,sea,noise,interval,next=0,index=0,enabled=false,clip=null,voiceToken=0,voices=[],activeKey='';
 const speech=window.speechSynthesis;
 function refresh(){voices=speech?.getVoices()??[];}
 speech?.addEventListener('voiceschanged',refresh);refresh();
 function oscillator(f,t,d,g,destination,type='sine',end=f){
  const o=ctx.createOscillator(),v=ctx.createGain();o.type=type;o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(end,t+d);
  v.gain.setValueAtTime(.0001,t);v.gain.linearRampToValueAtTime(g,t+Math.min(.07,d*.22));v.gain.exponentialRampToValueAtTime(.0001,t+d);
  o.connect(v).connect(destination);o.start(t);o.stop(t+d+.02);
 }
 function noiseSource(t,d,g,f,type='lowpass'){
  const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain();
  source.buffer=noise;filter.type=type;filter.frequency.value=f;
  gain.gain.setValueAtTime(.001,t);gain.gain.linearRampToValueAtTime(g,t+.025);gain.gain.exponentialRampToValueAtTime(.001,t+d);
  source.connect(filter).connect(gain).connect(master);source.start(t,Math.random(),d);
 }
 function score(){
  if(ctx.state!=='running'||!enabled)return;
  if(next<ctx.currentTime-.4)next=ctx.currentTime+.02;
  while(next<ctx.currentTime+.16){
   const bar=Math.floor(index/8)%4,n=index%8,chord=chordLoop[bar];
   if(n===0)chord.forEach((key,i)=>oscillator(hz(key),next+i*.11,3.7,.027,music,'sine'));
   const m=melody[bar][n];
   if(m){oscillator(hz(m),next,1.35,.055,music,'triangle');oscillator(hz(m+12),next+.013,.49,.013,music);}
   if(n%2===0)oscillator(hz(chord[n/2]+12),next+.08,.85,.035,music);
   next+=.51;index++;
  }
 }
 function setup(){
  const Audio=window.AudioContext||window.webkitAudioContext;
  if(!Audio)return;
  ctx=new Audio();master=ctx.createGain();music=ctx.createGain();sea=ctx.createGain();
  master.gain.value=.7;music.gain.value=.47;sea.gain.value=.11;
  music.connect(master);sea.connect(master);master.connect(ctx.destination);
  noise=ctx.createBuffer(1,ctx.sampleRate*5,ctx.sampleRate);
  const samples=noise.getChannelData(0);
  for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;
  const surf=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),amp=ctx.createGain(),swell=ctx.createOscillator(),depth=ctx.createGain();
  surf.buffer=noise;surf.loop=true;filter.type='lowpass';filter.frequency.value=460;filter.Q.value=.45;
  amp.gain.value=.54;swell.frequency.value=.19;depth.gain.value=.35;swell.connect(depth).connect(amp.gain);
  surf.connect(filter).connect(amp).connect(sea);surf.start();swell.start();
 }
 function stopVoice(){
  voiceToken++;speech?.cancel();
  if(clip){clip.pause();clip=null;}
  if(ctx)music.gain.setTargetAtTime(.47,ctx.currentTime,.15);
 }
 function speak(key,text){
  stopVoice();activeKey=key;
  if(!enabled||!voiced[key])return;
  const {actor,line}=voiced[key],token=voiceToken;
  if(ctx)music.gain.setTargetAtTime(.20,ctx.currentTime,.18);
  const done=()=>{if(token===voiceToken&&ctx)music.gain.setTargetAtTime(.47,ctx.currentTime,.18);};
  const synth=()=>{
   if(token!==voiceToken||!speech){done();return;}
   const list=voices.filter(v=>/^ru(?:-|_|$)/i.test(v.lang));
   const chosen=actor==='mara'?list.find(v=>/milena|katya|irina|lana|female/i.test(v.name))??list[0]:list.find(v=>/yuri|pavel|dmitry|male/i.test(v.name))??list[1]??list[0];
   if(voices.length&&!list.length){done();return;}
   const utterance=new SpeechSynthesisUtterance(line??text.replace(/[«»]/g,''));
   if(chosen)utterance.voice=chosen;
   utterance.lang='ru-RU';utterance.rate=actor==='mara'?.88:.96;utterance.pitch=actor==='mara'?1.04:.79;
   utterance.onend=utterance.onerror=done;speech.speak(utterance);
  };
  if(recorded[key]){
   clip=new Audio(recorded[key]);clip.onended=done;clip.onerror=synth;clip.play().catch(synth);
  }else synth();
 }
 function toggle(on){
  enabled=on;
  if(on){
   if(!ctx)setup();
   if(ctx){ctx.resume().catch(()=>{});master.gain.setTargetAtTime(.7,ctx.currentTime,.09);if(!interval)interval=setInterval(score,80);}
  }else{
   stopVoice();if(ctx)master.gain.setTargetAtTime(.0001,ctx.currentTime,.08);
  }
 }
 return {toggle,speak,stopVoice,canSpeak:key=>Boolean(voiced[key]),get activeKey(){return activeKey;},get enabled(){return enabled;},
  shore(proximity){if(ctx&&enabled)sea.gain.setTargetAtTime(.035+.34*proximity,ctx.currentTime,.7);},
  fx(kind){
   if(!ctx||!enabled||ctx.state!=='running')return;
   const t=ctx.currentTime;
   if(kind==='step'||kind==='grass'){noiseSource(t,.16,.14,740+Math.random()*320,'bandpass');oscillator(97,t,.14,.051,master,'sine',55);}
   // шаги звучат по-разному: песок шуршит, камень щёлкает, доски глухо стучат
   if(kind==='sand')noiseSource(t,.22,.13,2300+Math.random()*700,'bandpass');
   if(kind==='stone'){noiseSource(t,.07,.12,3200+Math.random()*900,'highpass');oscillator(240+Math.random()*60,t,.06,.05,master,'triangle',140);}
   if(kind==='wood'){oscillator(150+Math.random()*25,t,.13,.13,master,'triangle',92);noiseSource(t,.06,.07,900,'bandpass');}
   if(kind==='jump'){noiseSource(t,.14,.08,1200,'bandpass');oscillator(210,t,.16,.06,master,'sine',330);}
   if(kind==='land'){noiseSource(t,.22,.2,520,'lowpass');oscillator(80,t,.2,.1,master,'sine',45);}
   if(kind==='find')[76,81,84,88].forEach((n,i)=>{oscillator(hz(n),t+i*.07,.7,.07,master,'sine');oscillator(hz(n+12),t+i*.07,.3,.02,master,'triangle');});
   if(kind==='solve')[67,71,74,79,83].forEach((n,i)=>oscillator(hz(n),t+i*.09,1.1,.09,master,'triangle'));
   if(kind==='click'){oscillator(330,t,.09,.09,master,'square',220);noiseSource(t,.05,.08,2400,'bandpass');oscillator(hz(79),t+.02,.35,.05,master,'sine');}
   if(kind==='turn'){noiseSource(t,.18,.1,1500,'bandpass');oscillator(180,t,.16,.06,master,'triangle',260);}
   if(kind==='wrong'){oscillator(hz(50),t,.6,.1,master,'sawtooth',hz(47));oscillator(hz(51),t,.6,.06,master,'sawtooth',hz(48));}
   if(/^bell\d$/.test(kind)){
    // колокол: основной тон и негармоничные обертоны, долгое затухание
    const n=[60,62,65,67,69,72][Number(kind[4])],f=hz(n);
    oscillator(f,t,3.2,.16,master,'sine');oscillator(f*2.01,t,1.8,.06,master,'sine');oscillator(f*2.76,t,1.1,.04,master,'sine');oscillator(f*.5,t,2.4,.05,master,'sine');
   }
   // пролог: раскат грома и зов маяка (низкий хор с биениями)
   if(kind==='thunder'){noiseSource(t,2.8,.5,180,'lowpass');noiseSource(t+.05,.5,.25,900,'lowpass');oscillator(46,t,2.4,.12,master,'sine',30);}
   if(kind==='call')[45,52,57,60].forEach((n,i)=>{oscillator(hz(n),t+i*.18,3.6,.05,master,'sine');oscillator(hz(n)*1.012,t+i*.18,3.6,.04,master,'sine');});
   // дверь: скрип петель и глухой стук
   if(kind==='door'){oscillator(190,t,.32,.035,master,'sawtooth',120);oscillator(260,t+.08,.22,.02,master,'triangle',170);noiseSource(t+.3,.16,.16,380,'lowpass');oscillator(70,t+.3,.18,.09,master,'sine',45);}
   if(kind==='blip')oscillator(660,t,.07,.03,master,'sine',720);
   if(kind==='alert'){oscillator(520,t,.12,.09,master,'square',780);oscillator(780,t+.13,.18,.07,master,'square',620);}
   if(kind==='orb'){oscillator(380,t,.38,.14,master,'sine',1240);noiseSource(t,.26,.095,1800,'bandpass');}
   if(kind==='stun'){oscillator(171,t,.36,.12,master,'triangle',72);noiseSource(t,.23,.095,1300,'bandpass');}
   if(kind==='dialog')oscillator(392,t,.19,.072,master,'sine',524);
   if(kind==='ending')[62,65,69,74].forEach((n,i)=>oscillator(hz(n),t+i*.14,1.5,.14,master));
   if(kind==='gull'){
    oscillator(590,t,.23,.035,master,'sine',865);oscillator(740,t+.18,.40,.029,master,'sine',410);
   }
  }};
}

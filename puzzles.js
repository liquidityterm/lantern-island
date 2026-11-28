export const reef=[
 ['start','water','rock','water','rock','water'],
 ['rock','water','rock','water','water','water'],
 ['water','water','water','water','rock','water'],
 ['water','rock','rock','water','water','water'],
 ['water','water','water','rock','rock','exit']
];
export function toggleCircuit(mask,index){
 return mask^([3,7,14,12][index]);
}
export function reefMove(position,next){
 return Math.abs(position[0]-next[0])+Math.abs(position[1]-next[1])===1
  && ['water','exit','start'].includes(reef[next[0]]?.[next[1]]);
}
export function puzzlePanel(kind,container,complete){
 const status=document.createElement('p');status.setAttribute('role','status');
 const board=document.createElement('div');board.className='puzzle-board '+kind;
 const reset=document.createElement('button');reset.textContent='Сбросить головоломку';
 container.append(status,board,reset);
 let mask=0,position=[0,0],sequence=[],dials=[0,0,0];
 const bellLabels=['Огонь','Рассвет','Море','Ветер','Дождь','Гром'];
 const bellOrder=[2,4,3,5,0,1];
 const mirrorGoal=[1,0,3];
 function button(label,action){
  const btn=document.createElement('button');btn.textContent=label;btn.onclick=action;board.append(btn);return btn;
 }
 function draw(focusIndex){
  board.replaceChildren();
  if(kind==='circuit'){
   status.textContent='Горят '+[0,1,2,3].filter(i=>mask&(1<<i)).length+' из 4 ламп.';
   for(let i=0;i<4;i++){
    const on=Boolean(mask&(1<<i));
    const btn=button((on?'● ':'○ ')+(i+1),()=>{
     mask=toggleCircuit(mask,i);
     if(mask===15)complete();else draw();
    });
    btn.setAttribute('aria-label','Переключатель '+(i+1)+(on?', лампа горит':', лампа погашена'));
    btn.setAttribute('aria-pressed',String(on));
   }
  }else if(kind==='bells'){
   status.textContent=sequence.length?'Сигнал: '+sequence.map(i=>bellLabels[i]).join(' → '):'Выбери первый колокол.';
   bellLabels.forEach((label,i)=>button(label,()=>{
    sequence.push(i);
    if(sequence.length===bellOrder.length){
     if(sequence.every((value,j)=>value===bellOrder[j])){complete();return;}
     sequence=[];draw();status.textContent='Сигнал не совпал. Попробуй ещё раз.';return;
    }
    draw();
   }));
  }else if(kind==='mirrors'){
   const directions=['↑ Север','→ Восток','↓ Юг','← Запад'];
   status.textContent='Слева направо · совпало '+dials.filter((value,i)=>value===mirrorGoal[i]).length+' из 3';
   dials.forEach((value,i)=>{
    const correct=value===mirrorGoal[i];
    const btn=button('Зеркало '+(i+1)+' · '+directions[value]+(correct?' ✓':''),()=>{
     dials[i]=(value+1)%4;
     if(dials.every((direction,j)=>direction===mirrorGoal[j]))complete();else draw(i);
    });
    btn.dataset.correct=String(correct);
    if(i===focusIndex)btn.focus({preventScroll:true});
   });
  }else if(kind==='lock'){
   const code=[4,3,2];
   status.textContent='Выставь цифры стрелками и нажми «Открыть замок».';
   dials.forEach((value,i)=>{
    const wheel=document.createElement('div');wheel.className='lock-wheel';
    const correct=value===code[i];
    function control(label,delta){
     const btn=document.createElement('button');
     btn.textContent=label;
     btn.setAttribute('aria-label',(delta>0?'Увеличить':'Уменьшить')+' цифру '+(i+1));
     btn.onclick=()=>{dials[i]=(value+delta+10)%10;draw(i*2+(delta<0?1:0));};
     return btn;
    }
    const digit=document.createElement('output');
    digit.textContent=value;
    digit.dataset.correct=String(correct);
    digit.setAttribute('aria-label','Цифра '+(i+1)+': '+value+(correct?', верно':''));
    wheel.append(control('▲',1),digit,control('▼',-1));board.append(wheel);
    if(focusIndex===i*2||focusIndex===i*2+1)wheel.children[focusIndex%2?2:0].focus({preventScroll:true});
   });
   button('Открыть замок',()=>{
    if(dials.every((value,i)=>value===code[i]))complete();
    else status.textContent='Замок закрыт. Верные цифры уже подсвечены зелёным.';
   }).className='unlock';
  }else{
   status.textContent='Лодка · ряд '+(position[0]+1)+', колонка '+(position[1]+1);
   reef.forEach((row,y)=>row.forEach((tile,x)=>{
    const here=y===position[0]&&x===position[1];
    const btn=button(here?'⛵':{start:'⚓',rock:'◆',water:'·',exit:'⚑'}[tile],()=>{
     position=[y,x];if(tile==='exit')complete();else draw();
    });
    btn.disabled=!reefMove(position,[y,x]);
    btn.setAttribute('aria-label',(here?'Лодка':{start:'Причал',rock:'Риф',water:'Вода',exit:'Выход'}[tile])+', '+(y+1)+' / '+(x+1));
   }));
  }
 }
 reset.onclick=()=>{mask=0;position=[0,0];sequence=[];dials=[0,0,0];draw();};
 draw();
}

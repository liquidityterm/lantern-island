import {Chess} from './vendor/chess.js';

export const lampStart=36426;
export function toggleLamp(mask,index){
 const row=Math.floor(index/4),column=index%4;
 for(const [y,x] of [[row,column],[row-1,column],[row+1,column],[row,column-1],[row,column+1]]){
  if(y>=0&&y<4&&x>=0&&x<4)mask^=1<<(y*4+x);
 }
 return mask;
}

export const matePosition='7r/8/8/8/8/1Q3Kp1/7k/8 w - - 0 1';
export function mateAfterEveryReply(game){
 const replies=game.moves();
 return replies.length>0&&replies.every(reply=>{
  game.move(reply);
  const mate=game.moves().some(move=>move.endsWith('#'));
  game.undo();
  return mate;
 });
}

const questions=[
 ['Лодка перевозит один и тот же камень. Если бросить его за борт и он утонет, как изменится уровень воды в закрытом бассейне?',['Поднимется','Понизится','Останется прежним'],1,'В лодке камень вытесняет воду своим весом. На дне он вытесняет воду только своим объёмом.'],
 ['У двух фитилей время горения по часу, но горят они неравномерно. Как отмерить 45 минут?',['Поджечь первый с двух концов, второй с одного. Когда первый сгорит, поджечь второй конец второго.','Поджечь оба с одного конца и погасить один, когда останется четверть длины.','Поджечь оба с двух концов и подождать, пока один погаснет.'],0,'Первый сгорит за 30 минут. У второго останется 30 минут горения с одного конца. С двух концов остаток сгорит за 15.'],
 ['Три ящика помечены «Медь», «Олово» и «Смесь». Все ярлыки ошибочны. Из какого ящика достаточно достать одну деталь, чтобы восстановить все ярлыки?',['Медь','Олово','Смесь'],2,'Ящик «Смесь» содержит только один металл. После пробы два оставшихся ярлыка определяются исключением.']
];
const glyphs={wk:'♔',wq:'♕',bk:'♚',br:'♜',bp:'♟'};
const names={k:'король',q:'ферзь',r:'ладья',p:'пешка'};

export function challengePanel(kind,container,complete){
 const status=document.createElement('p');status.setAttribute('role','status');
 const board=document.createElement('div');board.className='challenge-board '+kind;
 const hint=document.createElement('details'),summary=document.createElement('summary'),tip=document.createElement('p');
 summary.textContent='Подсказка';hint.append(summary,tip);
 const reset=document.createElement('button');reset.textContent='Начать головоломку заново';
 container.append(status,board,hint,reset);
 const game=new Chess(matePosition);
 let selected,mask,moves,question,answered,round;
 function button(label,action){
  const el=document.createElement('button');el.type='button';el.textContent=label;el.onclick=action;board.append(el);return el;
 }
 function draw(message=''){
  board.replaceChildren();
  if(kind==='lamps'){
   tip.textContent='Два нажатия на одну кнопку отменяют друг друга. Порядок выбранных кнопок не важен: попробуй записать, какие лампы меняет каждая.';
   status.textContent=message||'Осталось ходов: '+(7-moves)+' · Горят '+mask.toString(2).replaceAll('0','').length+' из 16';
   for(let i=0;i<16;i++){
    const on=Boolean(mask&(1<<i));
    const el=button(on?'●':'○',()=>{
     mask=toggleLamp(mask,i);moves++;
     if(mask===65535){complete();return;}
     draw(moves===7?'Лимит исчерпан. Сбрось поле и попробуй другой набор кнопок.':'');
    });
    el.setAttribute('aria-label','Лампа '+(i+1)+(on?', горит':', погашена'));
    el.setAttribute('aria-pressed',String(on));el.disabled=moves>=7;
   }
  }else if(kind==='chess'){
   tip.textContent='У чёрных есть ладья и проходная пешка. Проверь, какие ответы останутся, если первым ходом дать шах с дальней дистанции.';
   status.textContent=message||(round?'Ход чёрных уже сделан. Поставь мат.':'Белые ходят. Найди ход, после которого мат неизбежен.');
   game.board().forEach((row,y)=>row.forEach((piece,x)=>{
    const square='abcdefgh'[x]+(8-y);
    const cell=button(piece?glyphs[piece.color+piece.type]:'',()=>{
     if(piece?.color==='w'){selected=selected===square?null:square;draw();return;}
     if(!selected)return;
     try{game.move({from:selected,to:square});}catch{draw('Этот ход невозможен.');return;}
     selected=null;
     if(round){
      if(game.isCheckmate()){complete();return;}
      game.undo();draw('Этим ходом мат не получается. Попробуй ещё.');return;
     }
     if(!mateAfterEveryReply(game)){game.undo();draw('У чёрных есть защита, после которой мат за один ход невозможен.');return;}
     const replies=game.moves();
     const reply=game.move(replies.find(move=>move==='Kh3')??replies[0]);
     round=1;draw('Чёрные: '+reply.san+'. Найди матующий ход.');
    });
    cell.className=(x+y)%2?'dark-square':'light-square';
    cell.dataset.piece=piece?.color??'';
    cell.setAttribute('aria-label',square+(piece?' · '+names[piece.type]+(piece.color==='w'?', белые':', чёрные'):''));
    cell.setAttribute('aria-pressed',String(selected===square));
    if(x===0||y===7){
     const coord=document.createElement('small');coord.textContent=(x===0?8-y:'')+(y===7?'abcdefgh'[x]:'');cell.append(coord);
    }
   }));
  }else{
   const [prompt,answers,correct,reason]=questions[question];
   hint.hidden=true;
   status.textContent=message||('Вопрос '+(question+1)+' из '+questions.length+' · '+prompt);
   if(answered){button(question===questions.length-1?'Закончить испытание':'Следующий вопрос',()=>{
    if(question===questions.length-1){complete();return;}
    question++;answered=false;draw();
   });return;}
   answers.forEach((answer,i)=>button(answer,()=>{
    if(i!==correct){draw(prompt+' Подумай ещё.');return;}
    answered=true;draw('Верно. '+reason);
   }));
  }
 }
 reset.onclick=()=>{mask=lampStart;moves=0;selected=null;round=0;question=0;answered=false;game.load(matePosition);draw();};
 reset.onclick();
}

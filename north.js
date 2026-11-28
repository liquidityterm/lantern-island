export const northernStops=[
 [-12,-34,'Старый водомер','waterNote'],
 [-19,-49,'Насосная','pump'],
 [2,-57,'Караульный журнал','signalNote'],
 [20,-52,'Сигнальная площадка','signalOrder'],
 [27,-34,'Подъёмник','lift']
];

export const northCards={
 northIntro:{speaker:'ГЛАВА V · СЕВЕРНЫЙ БЕРЕГ',title:'Дорога к смотрительнице',text:'Мать Мары ждёт у переправы. Старый подъёмник обесточен, а сигнал с берега потерялся в тумане. Найди водомер на тропе за маяком.',choices:[['Идти на север','north12']]},
 waterNote:{speaker:'СТАРЫЙ ВОДОМЕР',title:'Запись механика',text:'«Для запуска насосной нужно ровно четыре литра в большом баке. В сарае осталось два бака: на пять и три литра. Меток на них нет».',choices:[['Запомнить запись','north13']]},
 pump:{speaker:'НАСОСНАЯ',title:'Отмерь четыре литра',text:'Можно заполнить или опустошить бак и переливать воду до тех пор, пока исходный бак не опустеет или принимающий не заполнится. Нужно получить ровно 4 л в баке на 5 л.',puzzle:'jugs',complete:'north14',choices:[['Отойти','close']]},
 signalNote:{speaker:'КАРАУЛЬНЫЙ ЖУРНАЛ',title:'Сигнал в тумане',text:'«Маяк включаем последним. Колокол звучит сразу после фонаря. Флаг поднимаем после колокола, но раньше ракеты». На соседней странице пометка: каждый сигнал подают один раз.',choices:[['Идти на площадку','north15']]},
 signalOrder:{speaker:'СИГНАЛЬНАЯ ПЛОЩАДКА',title:'Передай сигнал переправе',text:'Собери последовательность из пяти сигналов по записям караула. Проверка начнётся только после пятого сигнала.',puzzle:'signals',complete:'north16',choices:[['Перечитать журнал','signalNoteReview'],['Отойти','close']]},
 signalNoteReview:{speaker:'КОПИЯ КАРАУЛЬНОГО ЖУРНАЛА',title:'Сигнал в тумане',text:'Маяк включают последним. Колокол звучит сразу после фонаря. Флаг поднимают после колокола, но раньше ракеты.',choices:[['Вернуться к сигналам','signalOrder']]},
 lift:{speaker:'ПОДЪЁМНИК',title:'Переложи противовесы',text:'Перенеси все четыре диска с левой стойки на правую. За ход можно взять только верхний диск. Большой диск нельзя класть на меньший.',puzzle:'lift',complete:'north17',choices:[['Отойти','close']]},
 northEnd:{speaker:'ФИНАЛ · СЕВЕРНЫЙ БЕРЕГ',title:'На другом берегу',text:'Подъёмник натягивает трос, и из тумана появляется паром. Мара узнаёт мать ещё до того, как та ступает на причал. Впервые за много лет им не нужно разговаривать через трубу.',choices:[['Остаться на острове','close'],['Начать заново','restart']]}
};

export function pour(volumes,from,to){
 const amount=Math.min(volumes[from],[5,3][to]-volumes[to]);
 volumes[from]-=amount;volumes[to]+=amount;
}
export function moveDisk(stacks,from,to){
 if(from===to||!stacks[from].length||stacks[from].at(-1)>(stacks[to].at(-1)??Infinity))return false;
 stacks[to].push(stacks[from].pop());return true;
}
export function northPuzzle(kind,container,complete){
 const status=document.createElement('p');status.setAttribute('role','status');
 const board=document.createElement('div');board.className='north-board';
 const reset=document.createElement('button');reset.textContent='Начать головоломку заново';
 container.append(status,board,reset);
 let volumes,stacks,selected,sequence,moves;
 const signals=['Фонарь','Колокол','Флаг','Ракета','Маяк'];
 function button(label,click){
  const el=document.createElement('button');el.textContent=label;el.onclick=click;board.append(el);return el;
 }
 function draw(message=''){
  board.replaceChildren();
  if(kind==='jugs'){
   status.textContent='Большой бак: '+volumes[0]+' / 5 л · Малый бак: '+volumes[1]+' / 3 л · Ходов: '+moves;
   const actions=[
    ['Наполнить большой',()=>volumes[0]=5],['Наполнить малый',()=>volumes[1]=3],
    ['Слить большой',()=>volumes[0]=0],['Слить малый',()=>volumes[1]=0],
    ['Большой → малый',()=>pour(volumes,0,1)],['Малый → большой',()=>pour(volumes,1,0)]
   ];
   for(const [label,apply] of actions)button(label,()=>{
    const before=volumes.join();apply();if(before!==volumes.join())moves++;
    if(volumes[0]===4)complete();else draw();
   });
  }else if(kind==='signals'){
   status.textContent=message||('Передано: '+(sequence.map(i=>signals[i]).join(' → ')||'0 из 5'));
   signals.forEach((name,i)=>{
    button(name,()=>{
     sequence.push(i);
     if(sequence.length<5){draw();return;}
     if(sequence.every((value,j)=>value===j)){complete();return;}
     sequence=[];draw('Порядок неверный. Проверь записи караула и попробуй снова.');
    }).disabled=sequence.includes(i);
   });
  }else{
   status.textContent=message||('Ходов: '+moves+' · '+(selected===null?'Выбери стойку с диском.':'Выбери, куда положить диск.'));
   stacks.forEach((stack,i)=>{
    const label=['Левая','Средняя','Правая'][i];
    const el=button(label+' · '+(stack.join(' › ')||'пусто'),()=>{
     if(selected===null){if(stack.length)selected=i;draw();return;}
     const from=selected;selected=null;
     if(from===i){draw();return;}
     if(!moveDisk(stacks,from,i)){draw('Большой диск нельзя класть на меньший.');return;}
     moves++;if(stacks[2].length===4)complete();else draw();
    });
    el.setAttribute('aria-pressed',String(selected===i));
   });
  }
 }
 reset.onclick=()=>{volumes=[0,0];stacks=[[4,3,2,1],[],[]];selected=null;sequence=[];moves=0;draw();};
 reset.onclick();
}

export const evidence=[
 {step:1,title:'Свидетельство Мары',text:'Иво исчез с вечерним рейсом. Маяк произнёс его имя. Мара слышала то же самое в ночь исчезновения матери.'},
 {step:2,title:'Журнал смены · 18:42',text:'Линза воспроизводит записанные голоса, но не отвечает на новые вопросы. В журнале записано: «Рен, нас трое. Иди на мой голос». Позднее Иво оставил на полях запись о внешнем рифе.'},
 {step:2,title:'Памятка радиста',text:'Чтобы обратиться к экипажу, передай сообщение с берега на море. Затем переключись на приём и дождись ответа.'},
 {step:3,title:'Ответ Иво по трубе',text:'На вопрос Рена Иво ответил, что на рифе четверо. Вода поднимается. Когда луч смотрит на север, Иво видит проход между камнями.'}
];
export function evidenceNotebook(container,step){
 const list=document.createElement('div');list.className='fieldbook';
 for(const entry of evidence.filter(item=>item.step<=step)){
  const card=document.createElement('details'),title=document.createElement('summary'),copy=document.createElement('p');
  title.textContent=entry.title;copy.textContent=entry.text;card.append(title,copy);list.append(card);
 }
 container.append(list);
}

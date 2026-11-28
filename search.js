export const searchSites=[
 {id:'wreck',x:-62,z:4,label:'Разбитая лодка',lead:'На западе за каменными колоколами берег снова изгибается к югу. Там лежит лодка с переломанной мачтой.',text:'На днище вырезано: «Луна раньше Ключа». В трюме четыре мокрых плаща, хотя в старой записи маяка слышно «нас трое».'},
 {id:'quarry',x:61,z:5,label:'Заброшенная каменоломня',lead:'За восточной станцией ищи три каменных столба у обрыва. Один лежит поперёк двух других.',text:'На обратной стороне плиты: «Волна стоит сразу после Ключа». Под надписью выцарапано: «Отключите линзу, пока она не позвала следующего».'},
 {id:'post',x:-23,z:-68,label:'Старый наблюдательный пост',lead:'За северной насосной ищи одинокую вышку у воды. Её верхнюю перекладину видно с открытого берега.',text:'Записка сменщика: «Якорь не первый и не соседствует с Луной». Дата совпадает с ночью, когда пропала мать Мары.'}
];
export function appendSearchNotes(list,found){
 const add=(label,text)=>{
  const card=document.createElement('details'),title=document.createElement('summary'),copy=document.createElement('p');
  title.textContent=label;copy.textContent=text;card.append(title,copy);list.append(card);
 };
 for(const site of searchSites)add(found.has(site.id)?site.label:'Ориентир · '+site.label,found.has(site.id)?site.text:site.lead);
}

const symbols=['Якорь','Луна','Ключ','Волна'];
export function opensArchive(order){
 const [anchor,moon,key,wave]=symbols.map(symbol=>order.indexOf(symbol));
 return new Set(order).size===4&&order.length===4&&[anchor,moon,key,wave].every(index=>index>=0)
  &&wave===key+1&&moon<key&&anchor!==0&&moon!==anchor-1&&anchor!==moon-1;
}
export function archiveLock(container,unlock,notes){
 const status=document.createElement('p');status.setAttribute('role','status');
 const book=document.createElement('details'),title=document.createElement('summary'),note=document.createElement('p');
 title.textContent='Сверить найденные записи';
 note.textContent=notes.join(' ');
 book.append(title,note);
 const board=document.createElement('div');board.className='north-board';
 const check=document.createElement('button');check.textContent='Проверить печать';
 const undo=document.createElement('button');undo.textContent='Убрать последний символ';
 container.append(book,status,board,undo,check);
 const order=[];
 function draw(message=''){
  status.textContent=(message?message+' ':'')+'Печать: '+(order.join(' · ')||'четыре пустых места');
  board.replaceChildren();
  for(const symbol of symbols){
   const button=document.createElement('button');button.textContent=symbol;
   button.disabled=order.includes(symbol);
   button.onclick=()=>{order.push(symbol);draw();};
   board.append(button);
  }
  undo.disabled=order.length===0;check.disabled=order.length!==4;
 }
 undo.onclick=()=>{order.pop();draw();};
 check.onclick=()=>{if(opensArchive(order))unlock();else draw('Печать не открылась. Сверь порядок с запиской.');};
 draw();
}

'use strict';
const el = id=>document.getElementById(id);
const format = new Intl.DateTimeFormat('es-MX',{hour:'2-digit',minute:'2-digit',second:'2-digit',timeZone:'America/Mexico_City'});
let rows=[], visible=[], busy=false, version=0;
async function api(path,body) {
  const options = {cache:'no-store',signal:AbortSignal.timeout(100000)};
  if(body) Object.assign(options,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const response = await fetch('/api/'+path,options);
  const data = await response.json();
  if(!response.ok) throw Object.assign(new Error(data.error),{status:response.status});
  return data;
}
function login(message='') {
  version++;
  busy=false;
  rows=[];visible=[];
  el('panel').hidden=true;
  duplicateBox.hidden=true;
  el('access').hidden=false;
  el('list').replaceChildren();
  el('error').textContent=message;
  el('login').reset();
  el('password').type='password';
  el('show').textContent='Mostrar';
  el('search').value='';
  el('filter').value='all';
  el('export').disabled=true;
  el('empty').hidden=true;
  for(const id of ['people','all','no','notes','extra','yes','results','warning','stamp']) el(id).textContent='';
}
function panel() {
  version++;
  el('access').hidden=true;
  el('password').value='';
  el('panel').hidden=false;
  sync();
}
el('show').onclick=()=>{
  const show=el('password').type==='password';
  el('password').type=show?'text':'password';
  el('show').textContent=show?'Ocultar':'Mostrar';
};
el('login').onsubmit=async event=>{
  event.preventDefault();
  el('error').textContent='';
  el('enter').disabled=true;
  try {
    await api('login',{password:el('password').value});
    panel();
  } catch(e) {
    el('error').textContent=e.status?e.message:'Sin conexión. Intenta de nuevo.';
  } finally {el('enter').disabled=false;}
};
el('exit').onclick=async()=>{
  login('Cerrando sesión…');
  el('enter').disabled=true;
  try {await api('logout',{});el('error').textContent='';}
  catch {el('error').textContent='No pudimos cerrar la sesión. Recupera la conexión y vuelve a cerrar sesión.';}
  finally {el('enter').disabled=false;}
};
function total(row){return row.attending?1+row.companions:0;}
function stats(){
  const yes=rows.filter(r=>r.attending);
  const people=yes.reduce((n,r)=>n+total(r),0);
  el('people').textContent=people;
  const n=people-yes.length;
  el('extra').textContent=n===1?'Incluye 1 acompañante':'Incluye '+n+' acompañantes';
  el('all').textContent=rows.length;
  el('yes').textContent=yes.length+(yes.length===1?' afirmativa':' afirmativas');
  el('no').textContent=rows.length-yes.length;
  el('notes').textContent=rows.filter(r=>r.message).length;
}
const clean=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
function node(tag,text,style='') {
  const item=document.createElement(tag);
  item.textContent=text;
  item.className=style;
  return item;
}
// Coincidencias de nombre completo, conservando la diferencia entre n y ñ.
function nameKey(name){
  return name.trim().toLowerCase().normalize('NFD').replace(/n\u0303/g,'ñ')
    .replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ');
}
function repeatedNames(items){
  const counts=new Map();
  for(const item of items){
    const key=nameKey(item.name);
    if(key) counts.set(key,(counts.get(key)||0)+1);
  }
  return new Map([...counts].filter(([,n])=>n>1));
}
const duplicateBox=node('aside','');
duplicateBox.hidden=true;
duplicateBox.style.cssText='background:#fff1d9;border:1px solid #deb879;border-radius:1rem;padding:1rem 1.25rem;margin-bottom:1.2rem;color:#642616';
const duplicateTitle=node('strong','');
duplicateTitle.setAttribute('role','status');
const review=node('button','Revisar nombres');
review.type='button';
review.style.marginTop='.7rem';
duplicateBox.append(duplicateTitle,node('p','Los totales incluyen todas las respuestas. Compara las fechas, los acompañantes y los mensajes antes de corregir la hoja.'),review);
document.querySelector('.stats').after(duplicateBox);
el('filter').add(new Option('Nombres repetidos','duplicates'));
review.onclick=()=>{
  el('filter').value=el('filter').value==='duplicates'?'all':'duplicates';
  el('search').value='';
  render();
  el('filter').focus();
};
function render(){
  const repeats=repeatedNames(rows);
  const reviewing=el('filter').value==='duplicates';
  duplicateBox.hidden=!repeats.size;
  const n=[...repeats.values()].reduce((a,b)=>a+b,0);
  duplicateTitle.textContent=(repeats.size===1?'1 nombre repetido':repeats.size+' nombres repetidos')+' · '+n+' respuestas para revisar';
  review.textContent=reviewing?'Ver todas las respuestas':'Revisar nombres';

  const q=clean(el('search').value.trim()), filter=el('filter').value;
  visible=rows.filter(r=>clean(r.name+' '+r.message).includes(q) &&
    (filter==='all'||(reviewing?repeats.has(nameKey(r.name)):filter==='message'?r.message:(filter==='yes')===r.attending)));
  if(reviewing) visible.sort((a,b)=>nameKey(a.name).localeCompare(nameKey(b.name),'es'));
  const fragment=document.createDocumentFragment();
  for(const r of visible) {
    const article=node('article','','row');
    const name=node('h3',r.name);
    name.append(node('small',r.date));
    const times=repeats.get(nameKey(r.name));
    if(times){
      const flag=node('small','Nombre repetido · '+times+' respuestas','badge');
      flag.style.cssText='display:inline-block;border-radius:.5rem;font-weight:600';
      name.append(flag);
    }
    const badge=node('span',r.attending?'Sí asistirá':'No asistirá',r.attending?'badge yes':'badge');
    const count=node('div',total(r)+(total(r)===1?' persona':' personas'));
    if(r.companions) count.append(node('small',r.companions+(r.companions===1?' acompañante':' acompañantes')));
    const message=node('p',r.message);
    if(!r.message) message.append(node('small','Sin mensaje'));
    article.append(name,badge,count,message);
    fragment.append(article);
  }
  el('list').replaceChildren(fragment);
  el('empty').hidden=visible.length>0;
  el('empty').textContent=rows.length?'No hay coincidencias. Prueba con otro filtro.':'Todavía no hay respuestas. Aquí aparecerá la primera confirmación.';
  el('results').textContent='Mostrando '+visible.length+' de '+rows.length+' respuestas';
  el('export').disabled=!visible.length;
}
async function sync(){
  if(busy || el('panel').hidden) return;
  const current=version;
  busy=true;
  el('refresh').disabled=true;
  el('refresh').textContent='Consultando…';
  if(!el('stamp').textContent) el('stamp').textContent='Conectando con Google Sheets…';
  try{
    const data=await api('responses');
    if(current!==version) return;
    rows=data.items;
    stats();render();
    el('stamp').textContent='Última actualización · '+format.format(new Date());
    el('warning').textContent='';
  }catch(e){
    if(current!==version) return;
    if(e.status===401) return login(e.message);
    if(el('stamp').textContent.startsWith('Conectando')) el('stamp').textContent='Sin sincronizar';
    el('warning').textContent=e.status?e.message:'No se pudo actualizar. Revisa tu conexión.';
  }finally{
    if(current===version){
      busy=false;
      el('refresh').disabled=false;
      el('refresh').textContent='Actualizar';
    }
  }
}
el('refresh').onclick=sync;
el('search').oninput=render;
el('filter').onchange=render;
function cell(value) {
  let text=String(value);
  if(/^\s*[=+@\-＝＋＠－]/u.test(text)) text="'"+text;
  return '"'+text.replaceAll('"','""')+'"';
}
el('export').onclick=()=>{
  const table=[['Fecha (Tlaxcala)','Nombre','Asiste','Acompañantes','Total asistentes','Mensaje'],
    ...visible.map(r=>[r.date,r.name,r.attending?'Sí':'No',r.companions,total(r),r.message])];
  const csv='\uFEFF'+table.map(row=>row.map(cell).join(',')).join('\r\n');
  const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
  const a=document.createElement('a');
  a.href=url;
  a.download='Kelly-XV-confirmaciones.csv';
  a.click();
  setTimeout(()=>URL.revokeObjectURL(url),2000);
};
setInterval(()=>{if(!document.hidden)sync();},60000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync();});
window.addEventListener('pageshow',async()=>{
  const current=version;
  try{
    const session=await api('session');
    if(current!==version) return;
    if(session.loggedIn) panel(); else if(!el('panel').hidden) login();
  }catch{if(!el('panel').hidden) login('Revisa tu conexión.');}
});
window.addEventListener('pagehide',()=>login());

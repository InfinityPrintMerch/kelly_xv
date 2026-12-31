'use strict';

const one = selector => document.querySelector(selector);
const all = selector => document.querySelectorAll(selector);
const music = one('#music');
const musicToggle = one('#musicToggle');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const welcome = one('#welcome');
const invitation = one('#invitation');
const eventDate = Date.parse('2027-02-20T16:00:00-06:00');
const endDate = Date.parse('2027-02-21T00:00:00-06:00');
const places = {
  iglesia: {name:'Parroquia de San Francisco Atexcatzinco', coords:'19.46823945,-98.14623503'},
  auditorio: {name:'Auditorio de San Francisco Atexcatzinco', coords:'19.469535,-98.147842'}
};
const appNames = {google:'Google Maps', apple:'Apple Maps', waze:'Waze'};
const dialog = one('#options');
const preferenceKey = 'kelly-xv-app-mapas';
let preferredApp = '';
let currentTarget = 'iglesia';
let audioTouched = false;
let frameId, messageTimer;
let opened = false;

function flash(text) {
  clearTimeout(messageTimer);
  one('#message').textContent = text;
  messageTimer = setTimeout(() => { one('#message').textContent = ''; },4200);
}
function showPlaying(isPlaying) {
  const label = isPlaying ? 'Pausar música' : 'Reproducir música';
  musicToggle.setAttribute('aria-label',label);
  musicToggle.setAttribute('aria-pressed',String(isPlaying));
  musicToggle.title = label;
  musicToggle.querySelector('use').setAttribute('href',isPlaying ? '#pausa' : '#nota');
}
async function startMusic() {
  cancelAnimationFrame(frameId);
  try {
    music.volume = 0;
    await music.play();
    const start = performance.now();
    function fade(now) {
      if (music.paused) return;
      const step = Math.min(Math.max((now-start)/2350,0),1);
      music.volume = 0.20 * step * step * (3-2*step);
      if(step < 1) frameId = requestAnimationFrame(fade);
    }
    frameId = requestAnimationFrame(fade);
  } catch (error) {
    if (error.name !== 'AbortError') {
      showPlaying(false);
      flash('Toca la nota musical para volver a intentar.');
    }
  }
}
music.addEventListener('play',() => showPlaying(true));
music.addEventListener('pause',() => showPlaying(false));
musicToggle.addEventListener('click',() => {
  audioTouched = true;
  if (music.paused) startMusic();
  else { cancelAnimationFrame(frameId); music.pause(); }
});

function remaining(now) {
  const minutes = Math.floor((eventDate - now) / 60000);
  if(now >= eventDate) return {message: now < endDate ? '¡Llegó el gran día!' : 'Gracias por acompañarme'};
  if(minutes === 0) return {message:'¡Falta menos de un minuto!'};
  return {days:Math.floor(minutes / 1440), hours:Math.floor(minutes / 60) % 24, minutes:minutes % 60};
}
function updateCounter() {
  const time = remaining(Date.now());
  one('#numbers').hidden = Boolean(time.message);
  one('#countTitle').textContent = time.message || (time.days + time.hours + time.minutes === 1 ? 'Falta' : 'Faltan');
  if(!time.message) {
    one('#days').textContent = String(time.days).padStart(2,'0');
    one('#hours').textContent = String(time.hours).padStart(2,'0');
    one('#minutes').textContent = String(time.minutes).padStart(2,'0');
    one('#minuteUnit').textContent = time.minutes === 1 ? 'Minuto' : 'Minutos';
    one('#dayUnit').textContent = time.days === 1 ? 'Día' : 'Días';
    one('#hourUnit').textContent = time.hours === 1 ? 'Hora' : 'Horas';
  }
}

function addSparkles() {
  const spots = [[5,28],[10,17],[18,9],[6,62],[16,71],[23,24],[27,85],[31,20],[37,82],[43,11],[48,88],[56,8],[61,79],[68,23],[73,11],[72,64],[81,72],[83,54],[88,16],[91,79],[94,36],[97,59],[67,93],[13,87],[78,85]];
  all('.sparkles').forEach(group => {
    spots.forEach(([x,y],i) => {
      const star = document.createElement('i');
      star.style.cssText = '--x:'+x+'%;--y:'+y+'%;--size:'+(i*7%12+6)+'px;--delay:-'+(i%11)*.43+'s;--speed:'+(3.4+i%5*.42)+'s';
      group.append(star);
    });
  });
}

function revealDetails() {
  if(!('IntersectionObserver' in window) || reducedMotion.matches) return;
  const observer = new IntersectionObserver(entries => entries.forEach(entry => {
    if(entry.isIntersecting) {
      entry.target.classList.add('visible');
      observer.unobserve(entry.target);
    }
  }),{rootMargin:'0px 0px 24px 0px'});
  document.body.classList.add('js');
  all('.reveal').forEach(section => observer.observe(section));
}
function openInvitation() {
  if(opened) return;
  opened = true;
  if(!audioTouched) startMusic();
  document.body.append(musicToggle);
  invitation.inert = false;
  invitation.removeAttribute('inert');
  welcome.inert = true;
  document.body.classList.remove('closed');
  window.scrollTo({top:0,behavior:'instant'});
  one('#title').focus({preventScroll:true});
  revealDetails();
  keepRoutesClear();
  updateCounter();
  displayMap('iglesia');
  document.body.classList.add('entering');
  setTimeout(() => {
    welcome.remove();
    document.body.classList.remove('entering');
    const anchor = location.hash.slice(1);
    if(['familia','celebracion','ubicaciones','vestimenta','confirmar'].includes(anchor)) {
      document.getElementById(anchor).scrollIntoView();
    }
  }, reducedMotion.matches ? 0 : 980);
}
one('#open').addEventListener('click', openInvitation);
if('scrollRestoration' in history) history.scrollRestoration = 'manual';
addSparkles();
updateCounter();
let lastTick = '';
setInterval(() => {
  const now = Date.now();
  const tick = now >= endDate ? 'ended' : now >= eventDate ? 'today' : Math.floor((eventDate-now)/60000);
  if(lastTick !== tick) { lastTick = tick; updateCounter(); }
},1000);
document.addEventListener('visibilitychange',updateCounter);

// The embedded map only requests the public venue, never the visitor's location.
function displayMap(place) {
  const {name,coords} = places[place];
  const frame = one('#map');
  if(frame.dataset.location === place) return;
  all('[data-place]').forEach(btn => btn.setAttribute('aria-pressed',String(btn.dataset.place === place)));
  frame.title = 'Mapa de Google · '+name;
  frame.dataset.location = place;
  frame.src = 'https://www.google.com/maps?q='+encodeURIComponent(coords)+'&hl=es&z=17&output=embed';
  one('#externalMap').href = 'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(coords);
  one('#externalMap').setAttribute('aria-label','Ampliar en Google Maps · '+name);
}
all('[data-place]').forEach(btn => btn.addEventListener('click', () => displayMap(btn.dataset.place)));

function routeLinks(target) {
  const between = target === 'ruta';
  const destination = encodeURIComponent(places[between ? 'auditorio':target].coords);
  const origin = encodeURIComponent(places.iglesia.coords);
  return {
    google:'https://www.google.com/maps/dir/?api=1&destination='+destination+(between ? '&origin='+origin : ''),
    apple:'https://maps.apple.com/directions?destination='+destination+(between ? '&source='+origin : ''),
    waze:'https://www.waze.com/ul?ll='+destination+'&navigate=yes'
  };
}
function setPreference(app) {
  preferredApp = Object.hasOwn(appNames,app) ? app : '';
  try {
    if(preferredApp) localStorage.setItem(preferenceKey,preferredApp);
    else localStorage.removeItem(preferenceKey);
  } catch { /* Retain the choice in memory if private browsing blocks storage. */ }
  one('#changeMaps').hidden = !preferredApp;
}
try {
  const saved = localStorage.getItem(preferenceKey);
  if(saved) setPreference(saved);
} catch { /* The map chooser works without local storage. */ }

function showChoices({title,info,icon,links,maps=false}) {
  one('#optionTitle').textContent = title;
  one('#optionInfo').textContent = info;
  one('.option-icon use').setAttribute('href','#'+icon);
  one('#rememberLabel').hidden = !maps;
  one('#remember').checked = Boolean(preferredApp);
  const list = one('.choices');
  list.replaceChildren();
  links.forEach(({label,href,detail,download,app}) => {
    const choice = document.createElement('a');
    choice.href = href;
    choice.textContent = label;
    if(download) choice.download = download;
    else {
      choice.target = '_blank';
      choice.rel = 'noopener noreferrer';
    }
    if(detail) {
      const extra = document.createElement('small');
      extra.textContent = detail;
      choice.append(extra);
    }
    choice.addEventListener('click',() => {
      if(maps) setPreference(one('#remember').checked ? app : '');
      dialog.close();
    });
    list.append(choice);
  });
  dialog.showModal();
}
function navigate(target, forceChoice=false) {
  currentTarget=target;
  const between = target === 'ruta';
  const routes = routeLinks(target);
  displayMap(between ? 'auditorio':target);
  // A Waze deep link always starts at the phone. Show that distinction when the origin matters.
  if(preferredApp && !forceChoice && !(between && preferredApp === 'waze')) {
    const direct = document.createElement('a');
    direct.href = routes[preferredApp];
    direct.target = '_blank';
    direct.rel = 'noopener noreferrer';
    direct.click();
    return;
  }
  const appleDevice = /iPad|iPhone|Macintosh/.test(navigator.userAgent);
  const order = appleDevice ? ['apple','google','waze'] : ['google','waze','apple'];
  showChoices({
    title:between ? 'De la iglesia a la fiesta':'Cómo llegar',
    info:between ? 'De la parroquia al auditorio de San Francisco Atexcatzinco.' : 'Desde tu ubicación hasta '+ (target==='iglesia'?'la parroquia':'el auditorio')+' de San Francisco Atexcatzinco.',
    icon:between?'trazo':'pin',
    maps:true,
    links:order.map(app => ({
      app, label:appNames[app], href:routes[app],
      detail:between ? (app==='waze' ? 'Desde tu ubicación actual' : 'Desde la iglesia') : ''
    }))
  });
}
all('.directions').forEach(button => button.addEventListener('click', () => navigate(button.dataset.target)));
one('#changeMaps').addEventListener('click', () => navigate(currentTarget,true));
one('#closeOptions').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', event => {
  const rect = dialog.getBoundingClientRect();
  if(event.target===dialog && (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom)) dialog.close();
});

one('#calendar').addEventListener('click',() => {
  const query = new URLSearchParams({
    action:'TEMPLATE', text:'Mis XV Años · Kelly Estefanía',
    dates:'20270220T220000Z/20270220T230000Z', ctz:'America/Mexico_City',
    location:places.iglesia.name+', Tlaxcala, México',
    details:'Misa a las 4:00 p. m. Recepción en el '+places.auditorio.name+' al terminar la misa. Vestimenta formal. Rojo Reservado.\nIglesia: '+routeLinks('iglesia').google+'\nAuditorio: '+routeLinks('auditorio').google
  });
  showChoices({
    title:'Guardar la fecha',info:'Sábado 20 de febrero de 2027 · 4:00 p. m. (hora de Tlaxcala)',icon:'fecha',
    links:[
      {label:'Google Calendar',href:'https://calendar.google.com/calendar/render?'+query},
      {label:'Apple Calendar u Outlook',href:'assets/Kelly-Estefania-XV.ics',download:'Kelly-Estefania-XV.ics',detail:'Descargar archivo de calendario (.ics)'}
    ]
  });
});

// On narrow screens dock the player in the header while the map or its links are in view.
function keepRoutesClear() {
  if(!('IntersectionObserver' in window)) return;
  const watch = new IntersectionObserver(([entry]) => {
    document.body.classList.toggle('map-in-view',entry.isIntersecting);
  });
  watch.observe(one('#celebracion'));
}

// La clave de cada envío se mantiene en los reintentos, incluso si Google
// guardó la fila pero la conexión se cortó antes de recibir la respuesta.
const reply = one('#reply');
const count = one('#guests');
const submit = one('#reply button');
const statusLine = one('#sendStatus');
let attempt, sending = false;
function updateParty() {
  const going = reply.elements.attend.value === 'yes';
  one('#party').hidden = count.disabled = !going;
  const n = count.valueAsNumber;
  one('#summary').textContent = !going || !count.validity.valid ? '' :
    n === 0 ? 'Solo tú · 1 persona' : 'Contándote a ti, son ' + (n + 1) + ' personas';
}
reply.addEventListener('input', () => {
  one('#guest').setCustomValidity('');
  if (!sending) statusLine.textContent = '';
  updateParty();
});
window.addEventListener('pageshow',updateParty);
updateParty();
reply.addEventListener('submit',async event => {
  event.preventDefault();
  if(sending) return;
  const name = one('#guest').value.trim();
  if(!name) {
    one('#guest').setCustomValidity('Escribe tu nombre.');
    one('#guest').reportValidity();
    return;
  }
  const attending = reply.elements.attend.value === 'yes';
  const companions = attending ? count.valueAsNumber : 0;
  const payload = {name, attending, companions, message:one('#wish').value.trim()};
  const fingerprint = JSON.stringify(payload);
  if(!attempt || attempt.fingerprint !== fingerprint) {
    const id = Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
    attempt = {fingerprint,id};
  }
  sending = true;
  const fields = [...reply.querySelectorAll('button, input, textarea')];
  fields.forEach(el=>el.disabled = true);
  one('#reply button span').textContent = 'Enviando…';
  statusLine.textContent = 'Guardando tu respuesta, espera un momento.';
  const controller = new AbortController();
  const timer = setTimeout(()=>controller.abort(), 110000);
  try {
    const res = await fetch('/api/rsvp',{method:'POST', headers:{'Content-Type':'application/json'},
      body:JSON.stringify({...payload,id:attempt.id}),signal:controller.signal});
    const result = await res.json();
    if(!res.ok || !result.ok) {
      statusLine.textContent = result.error || 'Inténtalo de nuevo en unos momentos.';
      return;
    }
    reply.hidden = true;
    one('#thanks p').textContent = attending ?
      (companions ? 'Confirmamos tu asistencia para ' + (companions+1) + ' personas en total.' : 'Confirmamos tu asistencia para una persona.') :
      'Recibí tu respuesta. Gracias por avisarme que no podrás asistir.';
    one('#thanks').hidden = false;
    one('#thanks').focus({preventScroll:true});
    one('#thanks').scrollIntoView({block:'center'});
    attempt = null;
    reply.reset();
    statusLine.textContent = '';
  } catch {
    statusLine.textContent = 'No recibimos confirmación. Revisa tu conexión y vuelve a enviar sin cambiar tus datos.';
  } finally {
    clearTimeout(timer);
    fields.forEach(el=>el.disabled = false);
    sending = false;
    updateParty();
    one('#reply button span').textContent = 'Enviar respuesta';
  }
});
one('#another').addEventListener('click',()=>{
  one('#thanks').hidden = true;
  reply.hidden = false;
  one('#guest').focus();
});

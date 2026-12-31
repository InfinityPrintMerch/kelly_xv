import {createServer} from 'node:http';
import {randomBytes, timingSafeEqual, createHash} from 'node:crypto';
import {readFileSync, readdirSync} from 'node:fs';
import {extname} from 'node:path';
import {fileURLToPath} from 'node:url';

const site = fileURLToPath(new URL('./public/',import.meta.url));
const files = new Map();
const types = {'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8',
  '.js':'text/javascript; charset=utf-8','.woff2':'font/woff2','.txt':'text/plain; charset=utf-8',
  '.svg':'image/svg+xml','.webp':'image/webp','.mp3':'audio/mpeg','.ics':'text/calendar; charset=utf-8'};
for(const f of readdirSync(site,{recursive:true,withFileTypes:true})) {
  if(!f.isFile() || !types[extname(f.name)]) continue;
  const path = f.parentPath + '/' + f.name;
  const url = '/'+path.slice(site.length).replace(/^\//,'');
  files.set(url,{data:readFileSync(path),type:types[extname(f.name)]});
}
files.set('/',files.get('/index.html'));
files.set('/admin',files.get('/admin.html'));
files.set('/admin/',files.get('/admin.html'));
function serve(path,req,res) {
  const file=files.get(path);
  if(!file) return fail(res,404,'Página no encontrada.');
  let {data,type}=file;
  res.setHeader('Content-Type',type);
  if(path.startsWith('/assets/')) res.setHeader('Cache-Control','public, max-age=3600');
  if(type==='audio/mpeg') {
    res.setHeader('Accept-Ranges','bytes');
    const m=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range);
    if(m) {
      const start=Number(m[1]), end=m[2]?Math.min(Number(m[2]),data.length-1):data.length-1;
      if(start>end) {res.writeHead(416,{'Content-Range':'bytes */'+data.length});return res.end();}
      res.statusCode=206;
      res.setHeader('Content-Range','bytes '+start+'-'+end+'/'+data.length);
      data=data.subarray(start,end+1);
    }
  }
  res.setHeader('Content-Length',data.length);
  res.end(req.method==='HEAD'?undefined:data);
}
function json(res,status,data) {
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});
  res.end(JSON.stringify(data));
}
function fail(res,status,error){return json(res,status,{ok:false,error});}
const success = res=>json(res,200,{ok:true});
const digest = s=>createHash('sha256').update(s).digest();
const password=(process.env.ADMIN_PASSWORD || '').trim();
const endpoint=(process.env.SHEETS_URL || '').trim();
const token=(process.env.SHEETS_TOKEN || '').trim();
if(password.length<12 || password.length>512) throw new Error('Agrega ADMIN_PASSWORD en Render con entre 12 y 512 caracteres.');
if(!/^https:\/\/script\.google\.com\/macros\/s\/[a-zA-Z0-9_-]+\/exec$/.test(endpoint))
  throw new Error('SHEETS_URL debe ser la URL de la aplicación web de Google que termina en /exec.');
if(!/^[0-9a-f]{64}$/i.test(token)) throw new Error('Copia los 64 caracteres de SHEETS_TOKEN.');
const sessions=new Map(), limits=new Map();
const life=8*3600;
const cookie=(value,seconds)=>'__Host-kelly='+value+'; HttpOnly; SameSite=Strict; Path=/; Secure; Max-Age='+seconds;
setInterval(()=>{
  for(const [key,expires] of sessions) if(expires<=Date.now()) sessions.delete(key);
  for(const [key,bucket] of limits) if(bucket.until<=Date.now()) limits.delete(key);
},60000).unref();
function exceeds(key,cap,seconds) {
  if(!limits.has(key) || Date.now()>=limits.get(key).until)
    limits.set(key,{until:Date.now()+1000*seconds,count:0});
  return ++limits.get(key).count>cap;
}
async function readBody(req) {
  let size=0;
  const chunks=[];
  for await(const buf of req) {
    size+=buf.length;
    if(size>8192) throw new Error();
    chunks.push(buf);
  }
  const body=JSON.parse(Buffer.concat(chunks).toString());
  if(!body || typeof body!=='object' || Array.isArray(body)) throw new Error();
  return body;
}
function validate(p) {
  if(typeof p.id!=='string' || !/^[a-f0-9]{32}$/.test(p.id) ||
    typeof p.name!=='string' || !p.name.trim() || p.name.length>100 ||
    typeof p.attending!=='boolean' || !Number.isInteger(p.companions) ||
    p.companions<0 || p.companions>99 || typeof p.message!=='string' || p.message.length>600 ||
    /[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(p.name+p.message)) return null;
  return {id:p.id,name:p.name.trim().replace(/\s+/g,' '),attending:p.attending,
    companions:p.attending?p.companions:0,message:p.message.trim()};
}
const errors={
  token:'SHEETS_TOKEN no coincide con el de Apps Script.',
  sheet:'Revisa la pestaña Confirmaciones, sus encabezados y los permisos de Apps Script.',
  config:'Revisa SHEETS_URL y el acceso «Cualquier persona» en la implementación de Google.',
  timeout:'Google tardó en responder. Vuelve a actualizar.'
};
async function sheets(res,action,data) {
  let code='config';
  try {
    const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({token,action,data}),redirect:'follow',signal:AbortSignal.timeout(35000)});
    if(!response.ok) throw new Error();
    const answer=await response.json();
    if(answer.ok!==true) {
      if(Object.hasOwn(errors,answer.code)) code=answer.code;
      throw new Error();
    }
    if(action==='add') return success(res);
    if(!Array.isArray(answer.items)) throw new Error();
    return json(res,200,{ok:true,items:answer.items});
  } catch(err) {
    if(err.name==='TimeoutError') code='timeout';
    console.warn('Conexión con Google Sheets:',code);
    return fail(res,503,action==='list'?errors[code]:'No pudimos verificar el registro. Vuelve a enviar en un momento sin cambiar tus datos.');
  }
}
async function handle(req,res) {
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('X-Frame-Options','DENY');
  res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');
  res.setHeader('X-Robots-Tag','noindex, nofollow');
  res.setHeader('Content-Security-Policy',"default-src 'self'; base-uri 'none'; frame-ancestors 'none'; object-src 'none'; frame-src https://www.google.com https://maps.google.com; style-src 'self' 'unsafe-inline'; form-action 'self'");
  const path=req.url.split('?')[0];
  const ip=(process.env.RENDER && req.headers['x-forwarded-for']?.split(',').at(-1).trim()) || req.socket.remoteAddress;
  const sid=/(?:^|; *)__Host-kelly=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie||'')?.[1];
  const valid=sessions.get(sid)>Date.now();
  if(req.method==='GET'||req.method==='HEAD') {
    if(path==='/healthz') return success(res);
    if(path==='/api/session') return json(res,200,{loggedIn:valid});
    if(path==='/api/responses') {
      if(!valid) return fail(res,401,'Vuelve a iniciar sesión.');
      if(exceeds('list'+sid,20,60)) return fail(res,429,'Espera un minuto antes de actualizar.');
      return sheets(res,'list');
    }
    return serve(path,req,res);
  }
  if(req.method!=='POST'||!['/api/login','/api/logout','/api/rsvp'].includes(path))
    return fail(res,404,'Ruta desconocida.');
  if(req.headers['content-type']?.split(';')[0]!=='application/json' ||
     (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site']!=='same-origin') ||
     (req.headers.origin && !['https://'+req.headers.host,'http://'+req.headers.host].includes(req.headers.origin)))
    return fail(res,403,'Abre la página original para enviar tu respuesta.');
  let p;
  try {p=await readBody(req);} catch {return fail(res,400,'Solicitud inválida.');}
  if(path==='/api/logout') {
    sessions.delete(sid); res.setHeader('Set-Cookie',cookie('',0)); return success(res);
  }
  if(path==='/api/login') {
    if(exceeds('auth'+ip,8,600)||exceeds('auth-global',75,600))
      return fail(res,429,'Demasiados intentos. Vuelve a intentar en 10 minutos.');
    if(typeof p.password!=='string'||!timingSafeEqual(digest(p.password),digest(password)))
      return fail(res,401,'Contraseña incorrecta.');
    limits.delete('auth'+ip);
    const key=randomBytes(32).toString('hex');
    sessions.delete(sid);
    sessions.set(key,Date.now()+life*1000);
    res.setHeader('Set-Cookie',cookie(key,life));
    return success(res);
  }
  const data=validate(p);
  if(!data) return fail(res,400,'Revisa el nombre, los acompañantes y el mensaje.');
  if(exceeds('rsvp'+ip,20,300)||exceeds('rsvp-global',90,60))
    return fail(res,429,'Hay muchos envíos. Inténtalo de nuevo en unos minutos.');
  return sheets(res,'add',data);
}
const port=Number(process.env.PORT || 10000);
createServer((req,res)=>handle(req,res).catch(()=>{
  if(!res.headersSent) fail(res,500,'Ocurrió un error temporal. Inténtalo de nuevo.');
  else res.end();
})).listen(port,'0.0.0.0',()=>console.log('Invitación lista en puerto '+port));

import {test} from 'node:test';
import {fork} from 'node:child_process';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
test('Invitación, sesiones, envíos y lectura con una hoja simulada', {timeout:12000},async t=>{
  const port=20000+Math.floor(Math.random()*20000);
  const child=fork('server.js',[],{execArgv:['--import','./tests/sheets-fake.mjs'],silent:true,env:{...process.env,PORT:String(port)}});
  t.after(()=>child.kill());
  const ready=once(child.stdout,'data');
  const [{password}]=await once(child,'message');
  await ready;
  const call=(path,body,cookie='')=>fetch('http://localhost:'+port+path,{
    method:body?'POST':'GET',body:body?JSON.stringify(body):undefined,
    headers:{'content-type':'application/json',cookie}});
  for(const path of ['/','/admin','/admin/','/assets/audio.mp3','/assets/fonts/great-vibes.woff2','/invitacion.css','/invitacion.js','/admin.js','/admin.css'])
    assert.equal((await call(path)).status,200,path);
  for(const path of ['/server.js','/google/Confirmaciones.gs','/.env','/package.json','/tests/sheets-fake.mjs'])
    assert.equal((await call(path)).status,404);
  const list='/api/responses', login='/api/login', add='/api/rsvp';
  assert.equal((await call(list)).status,401);
  assert.equal((await call(login,{password:'error'})).status,401);
  const auth=await call(login,{password});
  assert.equal(auth.status,200);
  const cookie=auth.headers.get('set-cookie').split(';')[0];
  const read=async()=>(await (await call(list,null,cookie)).json()).items;
  assert.deepEqual(await read(),[]);
  const id=()=>randomBytes(16).toString('hex');
  const payload={id:id(),name:' Ana Pérez ',attending:true,companions:2,message:'=2+3'};
  for(const invalid of [{name:'  '},{attending:'true'},{companions:-1},{companions:2.5},{message:'z'.repeat(601)},{id:'bad'}])
    assert.equal((await call(add,{...payload,...invalid})).status,400);
  for(let i=0;i<2;i++) assert.deepEqual(await (await call(add,payload)).json(),{ok:true});
  assert.equal((await call(add,{...payload,id:id(),attending:false,name:'Jorge',message:'¡Felicidades!'})).status,200);
  const rows=await read();
  assert.equal(rows.length,2);
  assert.equal(rows[0].companions,0);
  assert.equal(rows[1].companions,2);
  assert.equal(rows[1].name,'Ana Pérez');
  assert.equal(rows[1].message,'=2+3');
  assert.equal((await call('/api/logout',{},cookie)).status,200);
  assert.equal((await call(list,null,cookie)).status,401);
});

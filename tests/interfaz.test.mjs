import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const src=readFileSync('public/invitacion.js','utf8');
const admin=readFileSync('public/admin.js','utf8');
test('Cuenta regresiva en el último día, hora, minuto y fecha',()=>{
  const ctx=vm.createContext({eventDate:Date.parse('2027-02-20T16:00:00-06:00'),endDate:Date.parse('2027-02-21T00:00:00-06:00')});
  vm.runInContext(src.slice(src.indexOf('function remaining('),src.indexOf('function updateCounter(')),ctx);
  const time=m=>JSON.parse(JSON.stringify(ctx.remaining(ctx.eventDate-m*60000)));
  assert.deepEqual(time(1563),{days:1,hours:2,minutes:3});
  assert.deepEqual(time(59),{days:0,hours:0,minutes:59});
  assert.deepEqual(time(1),{days:0,hours:0,minutes:1});
  assert.match(time(.2).message,/menos de un minuto/);
  assert.match(time(0).message,/gran día/);
  assert.match(time(-480).message,/Gracias/);
});
test('Resumen del panel, exportación y mensajes',()=>{
  const els={};
  const ctx=vm.createContext({el:id=>(els[id]??={}),rows:[
    {attending:true,companions:3,message:'Felicidades'},
    {attending:true,companions:0,message:''},
    {attending:false,companions:0,message:'Un abrazo'}
  ]});
  vm.runInContext(admin.slice(admin.indexOf('function total('),admin.indexOf('const clean='))+
    admin.slice(admin.indexOf('function cell('),admin.indexOf("el('export').onclick"))+'stats()',ctx);
  assert.equal(els.people.textContent,5);
  assert.equal(els.no.textContent,1);
  assert.equal(els.notes.textContent,2);
  assert.equal(els.all.textContent,3);
  assert.equal(ctx.cell('Hola "Kelly"'),'"Hola ""Kelly"""');
  assert.equal(ctx.cell('=1+2'), '"\'=1+2"');
});
test('El formulario conserva el ID de reintento y solo agradece si se guardó',async()=>{
  const payloads=[],fields={};
  const one=id=>fields[id]??={value:'',addEventListener(name,cb){this[name]=cb;},focus(){},scrollIntoView(){},reset(){},querySelectorAll(){return [];}};
  one('#reply').elements={attend:{value:'yes'}};
  one('#guest').value='  María López  ';
  one('#guests').validity={valid:true};
  one('#guests').valueAsNumber=2;
  one('#wish').value='¡Un abrazo!';
  one('#thanks').hidden=true;
  const ctx=vm.createContext({one,crypto,AbortController,setTimeout,clearTimeout,window:{addEventListener(){}},
    fetch:async(path,options)=>{
      assert.equal(path,'/api/rsvp');
      payloads.push(JSON.parse(options.body));
      if(payloads.length===1) throw new Error('Sin conexión');
      return {ok:true,json:async()=>({ok:true})};
    }});
  vm.runInContext(src.slice(src.indexOf('const reply =')),ctx);
  const submit=()=>one('#reply').submit({preventDefault(){}});
  await submit();
  assert.equal(one('#thanks').hidden,true);
  await submit();
  assert.equal(one('#thanks').hidden,false);
  assert.deepEqual(payloads[0],payloads[1]);
  assert.equal(payloads[1].name,'María López');
  assert.match(one('#thanks p').textContent,/3 personas/);
  one('#another').click();
  one('#reply').elements.attend.value='no';
  ctx.updateParty();
  assert.equal(one('#party').hidden,true);
  await submit();
  assert.notEqual(payloads[1].id,payloads[2].id);
  assert.equal(payloads[2].companions,0);
});

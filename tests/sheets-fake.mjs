// Solo para pruebas locales de integración. Ejecuta el código .gs sin acceso a Google.
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {randomUUID} from 'node:crypto';
const rows=[],props={};
const sheet={
  getRange(r,c,n=1,w=1){
    const read=()=>rows.slice(r-1,r-1+n).map(row=>row.slice(c-1,c-1+w));
    return {
      getValues:read,
      getDisplayValues:()=>read().map(row=>row.map(v=>String(v).replace(/^'/,''))),
      setValues(values){rows[r-1]=values[0];return this;},
      setFontWeight(){},setFontColor(){return this;},setBackground(){return this;},
      setNumberFormats(){},setWrap(){},
      createTextFinder(id){return {matchEntireCell(){return this;},findNext(){return read().some(row=>row[0]===id);}}}
    };
  },
  getLastRow:()=>rows.length,getMaxRows:()=>1000,
  setFrozenRows(){},setRowHeight(){},setColumnWidth(){},hideColumns(){}
};
const book={getSheetByName:()=>sheet,getId:()=>'test',setActiveSheet(){}};
const sandbox=vm.createContext({
  Utilities:{getUuid:randomUUID, formatDate:()=> '2027-01-04 15:30:10'},
  SpreadsheetApp:{getActiveSpreadsheet:()=>book,openById:()=>book,flush(){},getUi:()=>({alert(){}})},
  ContentService:{createTextOutput:text=>({setMimeType:()=>text}),MimeType:{JSON:1}},
  LockService:{getScriptLock:()=>({waitLock(){},hasLock:()=>true,releaseLock(){}})},
  PropertiesService:{getScriptProperties:()=>({getProperty:k=>props[k],setProperties:p=>Object.assign(props,p),getProperties:()=>props})}
});
vm.runInContext(readFileSync(new URL('../google/Confirmaciones.gs',import.meta.url),'utf8'),sandbox);
sandbox.prepararHoja();
sandbox.prepararHoja();
process.env.SHEETS_TOKEN=props.SHEETS_TOKEN;
process.env.SHEETS_URL='https://script.google.com/macros/s/local/exec';
process.env.ADMIN_PASSWORD=randomUUID();
process.send?.({password:process.env.ADMIN_PASSWORD});
if(!process.send) console.log('Acceso temporal a la simulación:',process.env.ADMIN_PASSWORD);
globalThis.fetch=async(url,options)=>{
  if(url!==process.env.SHEETS_URL) throw new Error('Solo simulación');
  return new Response(sandbox.doPost({postData:{contents:options.body}}));
};

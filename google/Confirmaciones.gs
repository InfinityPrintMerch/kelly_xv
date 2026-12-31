// Pega todo en Extensiones > Apps Script de una hoja privada nueva.
// Ejecuta prepararHoja una vez. No escribas claves en este archivo.
const TAB = 'Confirmaciones';
const HEADER = ['Fecha (Tlaxcala)', 'Nombre', 'Asiste', 'Acompañantes', 'Total asistentes', 'Mensaje para Kelly', 'ID de envío'];

function prepararHoja() {
  const book = SpreadsheetApp.getActiveSpreadsheet();
  if (!book) throw new Error('Abre Apps Script desde Extensiones de la hoja.');
  const sheet = book.getSheetByName(TAB) || book.insertSheet(TAB);
  if (!sheet.getLastRow()) {
    sheet.getRange(1,1,1,7).setValues([HEADER]).setBackground('#7a0c1d').setFontColor('#fff7ee').setFontWeight('bold');
    sheet.setFrozenRows(1);
    sheet.setRowHeight(1,34);
    [175,230,90,145,150,380,260].forEach((width,i)=>sheet.setColumnWidth(i+1,width));
    sheet.getRange('F:F').setWrap(true);
    sheet.hideColumns(7);
  }
  comprobar_(sheet);
  const props = PropertiesService.getScriptProperties();
  const key = props.getProperty('SHEETS_TOKEN') || (Utilities.getUuid()+Utilities.getUuid()).replace(/-/g,'');
  props.setProperties({SHEET_ID:book.getId(), SHEETS_TOKEN:key});
  book.setActiveSheet(sheet);
  SpreadsheetApp.flush();
  SpreadsheetApp.getUi().alert('Hoja lista. Copia este valor en SHEETS_TOKEN de Render y guárdalo en privado.\n\n'+key+'\n\nTambién lo puedes consultar en Configuración del proyecto > Propiedades del script.');
}
function comprobar_(sheet) {
  if(!sheet || sheet.getRange(1,1,1,7).getValues()[0].join('|')!==HEADER.join('|'))
    throw new Error('Revisa el nombre de la pestaña y sus encabezados.');
}
function json_(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}
function doGet() {
  return json_({app:'XV Kelly',metodo:'POST'});
}
function texto_(s) {
  // Impide que Sheets interprete como fórmulas los textos del formulario.
  return /^[=+@'\-]/.test(s) ? "'"+s : s;
}
function doPost(e) {
  let lock;
  try {
    const req = JSON.parse(e.postData.contents);
    const props = PropertiesService.getScriptProperties().getProperties();
    if (!props.SHEETS_TOKEN || req.token !== props.SHEETS_TOKEN) return json_({ok:false,code:'token'});
    const sheet = SpreadsheetApp.openById(props.SHEET_ID).getSheetByName(TAB);
    comprobar_(sheet);
    if (req.action === 'list') {
      const n = sheet.getLastRow()-1;
      const rows = n ? sheet.getRange(2,1,n,6).getDisplayValues() : [];
      const items = rows.filter(row=>row[1] && ['Sí','No'].includes(row[2])).map(row=>({
        date:row[0], name:row[1], attending:row[2]==='Sí',
        companions:row[2]==='Sí' ? Number(row[3]) || 0 : 0, message:row[5]
      }));
      return json_({ok:true,items:items.reverse()});
    }
    const p = req.data;
    if (req.action !== 'add' || !p || !/^[a-f0-9]{32}$/.test(p.id) ||
        typeof p.name!=='string' || !p.name.trim() || p.name.length>100 ||
        typeof p.message!=='string' || p.message.length>600 || typeof p.attending!=='boolean' ||
        !Number.isInteger(p.companions) || p.companions<0 || p.companions>99)
      return json_({ok:false,code:'data'});
    lock = LockService.getScriptLock();
    lock.waitLock(15000);
    const last = sheet.getLastRow();
    if (last>1 && sheet.getRange(2,7,last-1,1).createTextFinder(p.id).matchEntireCell(true).findNext())
      return json_({ok:true});
    const time = Utilities.formatDate(new Date(),'America/Mexico_City','yyyy-MM-dd HH:mm:ss');
    const companions = p.attending ? p.companions : 0;
    if (last>=sheet.getMaxRows()) sheet.insertRowsAfter(last,100);
    const range = sheet.getRange(last+1,1,1,7);
    range.setNumberFormats([['@','@','@','0','0','@','@']]);
    range.setValues([[time,texto_(p.name),p.attending?'Sí':'No',companions,
      p.attending?1+companions:0,texto_(p.message),p.id]]);
    SpreadsheetApp.flush();
    return json_({ok:true});
  } catch (error) {
    return json_({ok:false,code:'sheet'});
  } finally {
    if (lock && lock.hasLock()) lock.releaseLock();
  }
}

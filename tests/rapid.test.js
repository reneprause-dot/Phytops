/* Dateiformate des Rapid-Start-Dienstes: CSV und Excel (.xlsx) schreiben und lesen. Optional: openpyxl liest die Datei gegen. */
const fs = require('fs'), path = require('path'), assert = require('assert'), cp = require('child_process');
const store = {}; const ls = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v }, removeItem: k => { delete store[k] } };
const RDJ = f => fs.readFileSync(path.join(__dirname, '../app/js/' + f), 'utf8'); const core = RDJ('skr03.js') + '\n' + RDJ('core.js') + '\n' + RDJ('fibu.js') + '\n' + RDJ('md.js') + '\n' + fs.readFileSync(path.join(__dirname, '../app/js/rapid.js'), 'utf8').replace("'use strict';", '');
const body = `(async()=>{ let ok=0; const t=async(n,f)=>{try{await f();ok++;console.log('✔',n)}catch(e){console.log('✘',n,'→',e.message);process.exitCode=1}};
loadState({demo:true}); CUR='u_ek';
await t('XLSX schreiben und lesen (Umlaute, Sonderzeichen, Zahlen, leere Zellen)',async()=>{
  const head=['Artikel-Nr.','Bezeichnung','Menge','Notiz'],rows=[['A-1','Blüte „Äpfel“ & <Co>',1234.5,''],['A-2','Zeile mit "Anführung"',0.001,'x\\ty']];
  const x=rsBuildXLSX('Test',head,rows);assert.equal(x[0],0x50);const f=await rsReadFile('t.xlsx',x);assert.deepEqual(f.head,head);assert.equal(f.rows[0][1],'Blüte „Äpfel“ & <Co>');assert.equal(f.rows[0][2],1234.5);assert.equal(f.rows[1][3],'x\\ty');assert.equal(f.rows[1][2],0.001)});
await t('XLSX-Vorlage → Import (Spaltenzuordnung per Kopfzeile)',async()=>{
  const tp=rsTemplate('items'),x=rsBuildXLSX('Artikel',tp.head,[['','Excel-Blüte','Rohware','g','','','','','19','','7,5']]);const f=await rsReadFile('v.xlsx',x),m=rsMap(RS.items,f);const r=rsRun('items',m.rows,{commit:true});assert.equal(r.created,1);assert.equal(S.items.find(i=>i.name==='Excel-Blüte').price,7.5)});
await t('CSV-Datei (Semikolon, BOM, Anführungszeichen) → Import',async()=>{
  const csv=rsCsvText(['Lagerort','Bezeichnung','Typ','Lieferfähig','Mit Lagerplätzen','Aktiv'],[['CSV1','Lager "Nord"; Halle 2','Lager','Ja','Nein','Ja']]);const f=await rsReadFile('l.csv',csv),m=rsMap(RS.locations,f);CUR='u_lg';assert.equal(rsRun('locations',m.rows,{commit:true}).created,1);assert.equal(S.locations.find(l=>l.no==='CSV1').name,'Lager "Nord"; Halle 2')});
await t('Export → XLSX → Import-Roundtrip (Bestandsformat)',async()=>{
  CUR='u_fb';const e=rsExport('vendors'),x=rsBuildXLSX('Lieferanten',e.head,e.rows),f=await rsReadFile('e.xlsx',x),m=rsMap(RS.vendors,f);assert.equal(m.rows.length,e.rows.length);assert.equal(rsRun('vendors',m.rows,{}).errors,0)});
await t('Von Excel/openpyxl erzeugte XLSX (deflate, Shared Strings, Datum) lesen',async()=>{
  if(!fs.existsSync('/tmp/rs_py.xlsx'))return;const f=await rsReadFile('rs_py.xlsx',new Uint8Array(fs.readFileSync('/tmp/rs_py.xlsx')));assert.equal(f.head[1],'Bezeichnung');assert.equal(f.rows[0][1],'Excel-Echt Blüte');assert.equal(f.rows[0][4],12.5);assert.equal(rsDate(f.rows[0][5]),'2031-05-17');
  CUR='u_ek';const m=rsMap(RS.items,{head:f.head.slice(0,5),rows:f.rows.map(r=>r.slice(0,5))});assert.equal(rsRun('items',m.rows,{commit:true}).created,2)});
await t('Defekte/fremde Datei wird abgewiesen',async()=>{await assert.rejects(()=>rsReadFile('x.xlsx',new Uint8Array([80,75,3,4,1,2,3])),/Excel/);await assert.rejects(()=>rsReadFile('x.csv',''),/keine Daten/)});
await t('Stammdatentabellen: Import (neu/ändern), Export, Fehler bei unbekannter Referenz',async()=>{
  CUR='u_admin';
  const r1=rsRun('md_uoms',[{code:'Fl',name:'Flasche',unece:'XBO',dec:'0'},{code:'Kar',name:'Karton',unece:'XCT'}],{commit:true});assert.equal(r1.created,2);assert.equal(uneceOf('kar'),'XCT');
  const r2=rsRun('md_uoms',[{code:'Fl',name:'Flasche 0,5 l'}],{commit:true});assert.equal(r2.updated,1);assert.equal(mdGet('uoms','Fl').name,'Flasche 0,5 l');
  const r3=rsRun('md_uoms',[{code:'Zz',name:'x',unece:'bad!'}],{commit:true});assert.equal(r3.errors,1);assert(!mdGet('uoms','Zz'));
  const ex=rsExport('md_uoms');assert(ex.head.includes('UN/ECE-Code'));assert(ex.rows.some(r=>r[0]==='Fl'));
  CUR='u_ek';const r4=rsRun('items',[{name:'Import-Blüte',type:'Rohware',uom:'g',cat:'GIBTSNICHT'}],{commit:true});assert.equal(r4.errors,1);assert(/existiert nicht/.test(r4.results[0].msg));
  CUR='u_admin';rsRun('md_itemCats',[{code:'BL',name:'Blüten'}],{commit:true});CUR='u_ek';
  const r5=rsRun('items',[{name:'Import-Blüte',type:'Rohware',uom:'g',cat:'bl',gtin:'4006381333931',vatGroup:'UST7',hsCode:'',origin:'pt'}],{commit:true});assert.equal(r5.created,1);const it=S.items.find(i=>i.name==='Import-Blüte');assert.equal(it.cat,'BL');assert.equal(it.vat,7);assert.equal(it.origin,'PT');
  const r6=rsRun('items',[{no:it.no,vat:19}],{commit:true});assert.equal(r6.updated,1);assert.equal(S.items.find(i=>i.id===it.id).vat,19);
  CUR='u_admin';
});
await t('Gespeicherte XLSX mit openpyxl lesbar (falls vorhanden)',async()=>{
  const x=rsBuildXLSX('Bestand',['Artikel','Menge'],[['A-1001',12.5],['Ä',3]]);fs.writeFileSync('/tmp/rs_test.xlsx',x);
  const r=cp.spawnSync('python3',['-c',"import sys\\ntry:\\n import openpyxl\\nexcept ImportError:\\n print('SKIP');sys.exit(0)\\nws=openpyxl.load_workbook('/tmp/rs_test.xlsx').active\\nprint(ws.title,ws['A2'].value,ws['B2'].value,ws['A3'].value,ws['A1'].font.b)"],{encoding:'utf-8'});console.log('   ',r.stdout.trim());assert.ok(/SKIP|Bestand A-1001 12.5 Ä True/.test(r.stdout),r.stdout+r.stderr)});
console.log(ok+' Tests bestanden');})();`;
new Function('localStorage', 'sessionStorage', 'TextEncoder', 'assert', 'fs', 'cp', core + '\n' + body)(ls, ls, TextEncoder, assert, fs, cp);

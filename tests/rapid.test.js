/* Dateiformate des Rapid-Start-Dienstes: CSV und Excel (.xlsx) schreiben und lesen. Optional: openpyxl liest die Datei gegen. */
const fs = require('fs'), path = require('path'), assert = require('assert'), cp = require('child_process');
const store = {}; const ls = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v }, removeItem: k => { delete store[k] } };
const RDJ = f => fs.readFileSync(path.join(__dirname, '../app/js/' + f), 'utf8'); const core = RDJ('skr03.js') + '\n' + RDJ('core.js') + '\n' + RDJ('fibu.js') + '\n' + '\n' + fs.readFileSync(path.join(__dirname, '../app/js/rapid.js'), 'utf8').replace("'use strict';", '');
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
await t('Gespeicherte XLSX mit openpyxl lesbar (falls vorhanden)',async()=>{
  const x=rsBuildXLSX('Bestand',['Artikel','Menge'],[['A-1001',12.5],['Ä',3]]);fs.writeFileSync('/tmp/rs_test.xlsx',x);
  const r=cp.spawnSync('python3',['-c',"import sys\\ntry:\\n import openpyxl\\nexcept ImportError:\\n print('SKIP');sys.exit(0)\\nws=openpyxl.load_workbook('/tmp/rs_test.xlsx').active\\nprint(ws.title,ws['A2'].value,ws['B2'].value,ws['A3'].value,ws['A1'].font.b)"],{encoding:'utf-8'});console.log('   ',r.stdout.trim());assert.ok(/SKIP|Bestand A-1001 12.5 Ä True/.test(r.stdout),r.stdout+r.stderr)});
console.log(ok+' Tests bestanden');})();`;
new Function('localStorage', 'sessionStorage', 'TextEncoder', 'assert', 'fs', 'cp', core + '\n' + body)(ls, ls, TextEncoder, assert, fs, cp);

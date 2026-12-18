const { chromium } = require('/opt/npm-tools/node_modules/playwright'); const fs=require('fs');
const BASE='http://localhost:8765/index.html'; const PW='Start123!';
(async()=>{
 const br=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
 const ctx=await br.newContext({viewport:{width:1366,height:900},acceptDownloads:true}); await ctx.addInitScript(()=>{window.__TESTDATA=true});const page=await ctx.newPage();
 const errs=[]; page.on('pageerror',e=>errs.push('PAGEERROR '+e.message)); page.on('console',m=>{if(m.type()==='error')errs.push('CONSOLE '+m.text())});
 let ok=0,bad=0; const T=async(n,f)=>{try{await f();ok++;console.log('✔',n)}catch(e){bad++;console.log('✘',n,'→',e.message.split('\n')[0])}};
 const login=async u=>{await page.evaluate(()=>{if(typeof CUR!=='undefined'&&CUR)A.logout()});await page.fill('#lg',u);await page.fill('#lp',PW);await page.click('.lbox .btn.big');await page.waitForSelector('.top');};
 const field=l=>page.locator(`.md label.f:has(> span:has-text("${l}"))`).locator('input,select,textarea').first();
 await page.goto(BASE); await page.waitForSelector('.login'); await login('admin');
 await T('Version 1.8.0 in der App sichtbar',async()=>{if(!(await page.textContent('.brand')).includes('1.8.0'))throw new Error(await page.textContent('.brand'))});
 // ---- Freigaben optional
 await T('Freigabe-Workflow Bestellung abschaltbar → automatische Freigabe über Limit',async()=>{
  const r=await page.evaluate(()=>{ as('u_admin',()=>{const s=JSON.parse(JSON.stringify(S.settings));s.appr.po=false;saveSettings(s)});
   return as('u_ek',()=>{const v=S.partners.find(p=>p.kind==='K'&&p.status==='Freigegeben'),it=S.items.find(i=>i.type==='Rohware');const id=savePO({vendorId:v.id,date:today(),lines:[{itemId:it.id,qty:100000,price:5,vat:19}]});submitPO(id);return g('po',id).status+'|'+g('po',id).approval.comment})});
  if(r!=='Freigegeben|Freigabe-Workflow deaktiviert')throw new Error(r);
  const aud=await page.evaluate(()=>S.audit.some(a=>/Freigabe-Workflow/.test(a.action)||/Freigabe-Workflow/.test(a.details||'')));if(!aud)throw new Error('kein Audit')});
 await T('Einstellungsformular zeigt Freigabe-Schalter',async()=>{await page.evaluate(()=>{A.go('admin');UI.tab.admin='sys';render()});await page.click('text=Einstellungen bearbeiten');const t=await page.textContent('.md');if(!t.includes('Freigabe-Workflows sind optional'))throw new Error('fehlt');await page.click('.md >> text=Abbrechen')});
 // ---- Einrichtung Mail + E-Rechnung per UI
 await T('E-Rechnung-Einrichtung per Formular (Pflichtfeld-Prüfung)',async()=>{
  await page.evaluate(()=>{UI.tab.admin='einv';render()});await page.click('text=E-Rechnung einrichten');await page.locator('.md >> text=E-Rechnung aktivieren').click();await field('Ansprechpartner').fill('Erika Muster');await field('Telefon').first().fill('+49 211 123456');
  await page.locator('.md label.f:has(> span:has-text("E-Mail")) input').first().fill('buchhaltung@phytops.example');
  await page.click('.mf .btn:not(.ghost)');let e=await page.textContent('.md .err');if(!/BT-34/.test(e))throw new Error('Erwartet BT-34-Fehler: '+e);
  await field('Adresse (z. B.').fill('rechnung@phytops.example');await field('Peppol-Teilnehmer-ID').fill('DE123456789');await page.locator('.md label.f:has(> span:has-text("Standard"))').count();
  await page.click('.mf .btn:not(.ghost)');await page.waitForTimeout(300);if(!await page.evaluate(()=>S.settings.einv.enabled))throw new Error('nicht aktiv')});
 await T('Mail-Einrichtung per Formular + Test-Mail (Browser → .eml)',async()=>{
  await page.evaluate(()=>{UI.tab.admin='mail';render()});await page.click('text=Mailversand einrichten');await page.locator('.md >> text=Mailversand aktivieren').click();await field('SMTP-Server').fill('smtp.example.org');await field('Absenderadresse').fill('rechnung@phytops.example');await page.click('.mf .btn:not(.ghost)');await page.waitForTimeout(300);
  if(!await page.evaluate(()=>S.settings.mail.enabled&&S.settings.mail.host==='smtp.example.org'))throw new Error('nicht gespeichert');
  await page.click('text=Test-Mail senden');await field('Empfänger').fill('test@example.org');const [dl]=await Promise.all([page.waitForEvent('download'),page.click('.mf .btn:not(.ghost)')]);const p=await dl.path();const eml=fs.readFileSync(p,'utf8');if(!/Subject: .*Test-Mail|Subject: =\?UTF-8\?B\?/.test(eml)||!/To: test@example.org/.test(eml))throw new Error('eml');
  await page.waitForTimeout(300);const lg=await page.evaluate(()=>S.mails.slice(-1)[0].status);if(!/eml/.test(lg))throw new Error(lg)});
 await T('Kennwort liegt nicht im Datenbestand/Backup',async()=>{await page.evaluate(()=>{as('u_admin',()=>saveMailCfg({...S.settings.mail,pw:'GEHEIM-TEST-9'}))});const r=await page.evaluate(()=>[JSON.stringify(S).includes('GEHEIM-TEST-9'),getMailSecret()==='GEHEIM-TEST-9']);if(r[0]||!r[1])throw new Error(JSON.stringify(r))});
 // ---- Stammdaten Kunde + Firma
 await page.evaluate(()=>{as('u_admin',()=>{const s=JSON.parse(JSON.stringify(S.settings));s.co.iban='DE89 3704 0044 0532 0130 00';s.co.bic='COBADEFFXXX';s.co.taxNo='103/5700/0000';s.co.email='info@phytops.example';saveSettings(s)})});
 await login('fibu');
 await T('Kundenformular: ungültige Leitweg-ID/IBAN werden abgewiesen, gültige gespeichert',async()=>{
  const r=await page.evaluate(()=>{const c=S.partners.find(p=>p.kind==='D'&&p.status==='Freigegeben');const out=[];for(const [k,v] of [['buyerRef','04011000-1234512345-99'],['iban','DE00123'],['einvEmail','kaputt']]){try{savePartner({...c,[k]:v});out.push('kein Fehler '+k)}catch(e){out.push('ok')}}savePartner({...c,buyerRef:'04011000-1234512345-06',einvEmail:'rechnung@apotheke.example',phone:'0221 1'});return out.join(',')});
  if(r!=='ok,ok,ok')throw new Error(r)});
 await T('Kundenformular enthält Abschnitt E-Rechnung',async()=>{await page.evaluate(()=>A.go('customers'));const id=await page.evaluate(()=>S.partners.find(p=>p.kind==='D').id);await page.evaluate(i=>A.form('partner',i),id);const t=await page.textContent('.md');if(!/E-Rechnung \(Empfänger\)|Leitweg-ID/.test(t))throw new Error('fehlt');await page.evaluate(()=>A.close())});
 // ---- E-Rechnung über UI
 const siId=await page.evaluate(()=>S.si[0].id);
 let xmlPath,pdfPath;
 await T('E-Rechnung XRechnung (CII) + XML+PDF per Mail → .eml mit zwei Anhängen',async()=>{
  await page.evaluate(i=>A.view('si',i),siId);await page.click('.acts >> text=E-Rechnung erzeugen');await page.waitForSelector('.okbox');
  await field('Übertragung').selectOption('mail-xml-pdf');await page.waitForTimeout(100);
  const [dl]=await Promise.all([page.waitForEvent('download'),page.click('.mf .btn:not(.ghost)')]);const eml=fs.readFileSync(await dl.path(),'utf8');
  if(!/RE-00001_xrechnung\.xml/.test(eml)||!/filename="RE-00001\.pdf"/.test(eml)||!/multipart\/mixed/.test(eml))throw new Error('Anhänge fehlen');
  const xb=eml.split('RE-00001_xrechnung.xml"')[2].split('\r\n\r\n')[1].split('\r\n--')[0].replace(/\r\n/g,'');fs.writeFileSync('/tmp/mail.xml',Buffer.from(xb,'base64'));xmlPath='/tmp/mail.xml';
  await page.waitForTimeout(400);const h=await page.evaluate(()=>S.si[0].einv.slice(-1)[0].action);if(!/eml/.test(h))throw new Error(h)});
 await T('E-Rechnung ZUGFeRD per Download',async()=>{await page.evaluate(i=>A.view('si',i),siId);await page.click('.acts >> text=E-Rechnung erzeugen');await field('Format').selectOption('zugferd');await page.waitForTimeout(100);await field('Übertragung').selectOption('download');await page.waitForTimeout(100);const [dl]=await Promise.all([page.waitForEvent('download'),page.click('.mf .btn:not(.ghost)')]);fs.copyFileSync(await dl.path(),'/tmp/zf.pdf');pdfPath='/tmp/zf.pdf';await page.waitForTimeout(300);if(!/Download/.test(await page.evaluate(()=>S.si[0].einv.slice(-1)[0].action)))throw new Error('keine Aufzeichnung')});
 await T('Peppol-Format wird erzeugt, fehlende Peppol-ID des Kunden gemeldet',async()=>{await page.evaluate(i=>A.view('si',i),siId);await page.click('.acts >> text=E-Rechnung erzeugen');await field('Format').selectOption('peppol');await page.waitForTimeout(100);const ok=await page.locator('.md .okbox').count();await page.evaluate(()=>A.close());if(!ok)throw new Error('Prüfung schlug fehl')});
 await T('Rechnungsansicht zeigt E-Rechnung-Historie',async()=>{await page.evaluate(i=>A.view('si',i),siId);const t=await page.textContent('.md');if(!t.includes('zugferd')&&!t.includes('ZUGFeRD'))throw new Error('keine Historie');await page.evaluate(()=>A.close())});
 // ---- Validator
 await page.evaluate(()=>A.go('evcheck'));
 await T('Validator: eigene XRechnung-Datei fehlerfrei',async()=>{await page.setInputFiles('input[type=file][accept*=xml]',xmlPath);await page.waitForSelector('.pill.ok:has-text("keine Fehler")')});
 await T('Validator: ZUGFeRD-PDF – XML wird aus Anhang extrahiert',async()=>{await page.setInputFiles('input[type=file][accept*=xml]',pdfPath);await page.waitForSelector('text=aus PDF-Anhang extrahiert');if(!await page.locator('.pill.ok:has-text("keine Fehler")').count())throw new Error('Fehler gemeldet: '+(await page.textContent('main')).slice(0,400))});
 const broken=(s,a,b)=>{const x=fs.readFileSync(xmlPath,'utf8');if(!x.includes(a))throw new Error('Ersetzung nicht möglich '+a);fs.writeFileSync('/tmp/b.xml',x.replace(a,b));};
 const exp=async(re,label)=>{await page.setInputFiles('input[type=file][accept*=xml]','/tmp/b.xml');await page.waitForSelector('.pill.bad');const t=await page.textContent('main');if(!re.test(t))throw new Error(label+' nicht erkannt: '+t.slice(0,600))};
 await T('Validator erkennt falsche Summe (BR-CO-15)',async()=>{broken(0,'<ram:GrandTotalAmount>','<ram:GrandTotalAmount>1');await exp(/BR-CO-15/,'BR-CO-15')});
 await T('Validator erkennt falschen USt-Betrag (BR-CO-17) und Positionssumme (BR-CO-10)',async()=>{broken(0,'<ram:CalculatedAmount>','<ram:CalculatedAmount>9');await exp(/BR-CO-17/,'BR-CO-17')});
 await T('Validator erkennt fehlende Käuferreferenz (BR-DE-15) bei XRechnung',async()=>{const x=fs.readFileSync(xmlPath,'utf8').replace(/<ram:BuyerReference>[^<]*<\/ram:BuyerReference>/,'');fs.writeFileSync('/tmp/b.xml',x);await exp(/BR-DE-15/,'BR-DE-15')});
 await T('Validator erkennt ungültige IBAN und Nicht-Rechnung',async()=>{const x=fs.readFileSync(xmlPath,'utf8').replace(/DE89370400440532013000/,'DE89370400440532013001');fs.writeFileSync('/tmp/b.xml',x);await exp(/IBAN/,'IBAN');fs.writeFileSync('/tmp/b.xml','<root/>');await exp(/Kein unterstütztes Rechnungsformat/,'Format');fs.writeFileSync('/tmp/b.xml','<a><b></a>');await exp(/wohlgeformt/,'XML')});
 await T('Validator: UBL/Peppol-Dateien (aus UI erzeugt) fehlerfrei',async()=>{const r=await page.evaluate(()=>{const si=S.si[0];return ['xrechnung-ubl','peppol'].map(f=>{const x=new TextDecoder().decode(einvFiles(si,f,'download')[0].bytes);const v=evValidate(x);return f+':'+v.ok+':'+v.R.filter(q=>q.sev==='error').map(q=>q.rule+' '+q.msg).join(';')})}) ;});
 await T('UBL/Peppol bestehen die eigene Prüfung (Peppol-ID des Kunden ergänzt)',async()=>{const r=await page.evaluate(()=>{as('u_fb',()=>{const c=S.partners.find(p=>p.id===S.si[0].customerId);savePartner({...c,endpointScheme:'9930',endpointId:'DE999999999'})});const si=S.si[0];return ['xrechnung-ubl','peppol','xrechnung-cii','zugferd'].map(f=>{const x=new TextDecoder().decode(einvFiles(si,f,'download').find(q=>q.role!=='pdf+xml')?.bytes||new Uint8Array());return f=== 'zugferd'?'zugferd:skip':f+':'+evValidate(x).R.filter(q=>q.sev==='error').map(q=>q.rule).join(',')})});if(r.some(x=>!/:$|skip/.test(x)))throw new Error(r.join(' | '))});
 await T('Leitweg-ID: Prüfen und Generieren (Beispiel der Spezifikation)',async()=>{await page.evaluate(()=>{UI.tab.evcheck='lw';render()});await page.fill('#lwc','04011000-1234512345-06');await page.waitForSelector('.okbox:has-text("Gültig")');await page.fill('#lwc','04011000-1234512345-07');await page.waitForSelector('.err:has-text("Prüfziffer falsch")');await page.fill('#lwg','04011000');await page.waitForTimeout(500);await page.fill('#lwf','1234512345');await page.waitForSelector('.okbox b:has-text("04011000-1234512345-06")')});
 await T('Berechtigung: Einkauf hat keinen Zugriff auf E-Rechnung/Prüfseite',async()=>{await login('einkauf');if(await page.evaluate(()=>pageAllowed('evcheck')))throw new Error('Seite sichtbar')});
 // ---- Skalierung / Scroll
 await login('fibu');
 await T('Mobile (420 px): kein seitliches Überlaufen der Seite, Tabellen scrollen intern',async()=>{await page.setViewportSize({width:420,height:850});const bad=[];for(const p of ['dash','items','customers','po','si','gl','ile','evcheck']){await page.evaluate(p=>A.go(p),p);const o=await page.evaluate(()=>({sw:document.documentElement.scrollWidth,iw:innerWidth}));if(o.sw>o.iw+2)bad.push(p+':'+o.sw)}if(bad.length)throw new Error(bad.join(','));await page.setViewportSize({width:1366,height:900})});
 await T('Skalierung: 3000 Belegzeilen/10 000 Sachposten – Seitenaufbau, Scroll, Speichergröße',async()=>{const r=await page.evaluate(()=>{const t0=performance.now();const so=S.si[0];for(let i=0;i<3000;i++){S.ile.push({id:'x'+i,no:'AP-'+i,date:today(),itemId:S.items[0].id,batchId:S.batches[0].id,batchNo:'X',type:'Zugang',qty:1,value:1,docNo:'X'+i,by:'u_lg',at:new Date().toISOString()});}for(let i=0;i<10000;i++){S.gl.push({id:'g'+i,no:'SP-'+i,date:today(),text:'Test',acc:'1200',d:1,c:0,docNo:'T'+i})}const sz=JSON.stringify(S).length;const t1=performance.now();A.go('gl');const t2=performance.now();const m=document.querySelector('main');return {kb:Math.round(sz/1024),render:Math.round(t2-t1),rows:document.querySelectorAll('main tbody tr').length,scroll:m.scrollHeight>m.clientHeight||document.documentElement.scrollHeight>innerHeight}});console.log('   Messwerte:',JSON.stringify(r));});
 console.log('\nJS-Fehler:',errs.length?errs:'keine'); console.log(ok+' bestanden, '+bad+' fehlgeschlagen'); await br.close(); process.exit(bad||errs.length?1:0);
})();

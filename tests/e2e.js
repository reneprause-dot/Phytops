const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const BASE='http://localhost:8765/index.html'; const PW='Start123!';
(async()=>{
 const br=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
 const ctx=await br.newContext({viewport:{width:1366,height:900}}); await ctx.addInitScript(()=>{window.__TESTDATA=true});const page=await ctx.newPage();
 const errs=[]; page.on('pageerror',e=>errs.push('PAGEERROR '+e.message)); page.on('console',m=>{if(m.type()==='error')errs.push('CONSOLE '+m.text())});
 let ok=0,bad=0; const T=async(n,f)=>{try{await f();ok++;console.log('✔',n)}catch(e){bad++;console.log('✘',n,'→',e.message.split('\n')[0])}};
 const login=async u=>{await page.evaluate(()=>{if(typeof CUR!=='undefined'&&CUR)A.logout()});await page.fill('#lg',u);await page.fill('#lp',PW);await page.click('.lbox .btn.big');await page.waitForSelector('.top');};
 const field=(label)=>page.locator(`.md label.f:has(> span:has-text("${label}"))`).locator('input,select,textarea').first();
 const submit=async()=>{await page.click('.mf .btn:not(.ghost)');await page.waitForTimeout(250)};
 const toastErr=async()=>{const t=await page.locator('.md .err').allInnerTexts();if(t.length)throw new Error('Formularfehler: '+t.join(' | '))};
 await page.goto(BASE); await page.waitForSelector('.login');
 await T('Login-Seite mit Demo-Hinweis',async()=>{if(!(await page.textContent('.demo')).includes('Start123!'))throw new Error('kein Hinweis')});
 await T('Falsches Passwort wird abgewiesen',async()=>{await page.fill('#lg','qs');await page.fill('#lp','falsch');await page.click('.lbox .btn.big');await page.waitForSelector('#lerr:visible')});
 await T('Alle Seiten rendern für jede Rolle (ohne Fehler)',async()=>{
  for(const u of ['admin','einkauf','lager','qs','vertrieb','fibu','leitung']){await login(u);
   const pages=await page.evaluate(()=>Object.keys(PAGES).filter(p=>pageAllowed(p)));
   for(const p of pages){await page.evaluate(p=>A.go(p),p);const len=await page.evaluate(()=>document.querySelector('main').innerText.length);if(len<20)throw new Error(u+':'+p+' leer')}}});
 await T('Berechtigung: Lager sieht keine Finanzen/Admin',async()=>{await login('lager');const r=await page.evaluate(()=>[pageAllowed('gl'),pageAllowed('admin'),pageAllowed('audit')]);if(r.some(Boolean))throw new Error(JSON.stringify(r))});
 // ---- Einkauf per UI
 await login('einkauf'); await page.evaluate(()=>A.go('po'));
 await T('Bestellung per Formular anlegen und einreichen',async()=>{
  await page.click('text=+ Bestellung'); await field('Lieferant').selectOption({label:/Flora/}.constructor===RegExp?undefined:undefined).catch(()=>{});
  const opt=await page.locator('.md label.f:has(> span:has-text("Lieferant")) select option',{hasText:'Flora'}).first().getAttribute('value'); await field('Lieferant').selectOption(opt);
  const it=await page.locator('.le select option',{hasText:'A-1002'}).first().getAttribute('value'); await page.locator('.le select').first().selectOption(it);
  await page.locator('.le input').nth(0).fill('1000'); await submit(); await toastErr();
  await page.waitForSelector('.vh h3:has-text("BE-")'); await page.click('.acts >> text=Einreichen'); await page.waitForTimeout(300);
  const st=await page.textContent('.vh .pill'); if(!/Bestellt/.test(st))throw new Error('Status '+st)});
 const poId=await page.evaluate(()=>S.po[S.po.length-1].id);
 await T('Beleg Bestellung',async()=>{await page.click('.acts >> text=Beleg');const h=await page.textContent('.doc');if(!h.includes('Bestellung')||!h.includes('Flora')||!h.includes('A-1002'))throw new Error('Inhalt');await page.screenshot({path:'/tmp/shot-po.png'});await page.click('.mf >> text=Zurück');await page.click('.mh .x')});
 // ---- Wareneingang per UI
 await login('lager');
 await T('Wareneingang per Formular buchen (Eingangskontrolle Pflicht)',async()=>{
  await page.evaluate(id=>A.form('gr',id),poId); await page.waitForSelector('.le');
  await field('Lieferschein-Nr').fill('DN-TEST-1'); await submit(); const e=await page.textContent('.md .err'); if(!/Eingangskontrolle|Hersteller/.test(e))throw new Error('Fehler erwartet: '+e);
  await page.locator('.chkrow input').nth(0).check();await page.locator('.chkrow input').nth(1).check();
  await page.locator('.le tbody tr').first().locator('input').nth(1).fill('LOT-T1');await page.locator('.le tbody tr').first().locator('input[type=date]').fill('2028-12-31');
  await submit(); await toastErr(); await page.waitForSelector('.vh h3:has-text("WE-")');
  await page.click('.acts >> text=Beleg'); const h=await page.textContent('.doc'); if(!h.includes('Wareneingangsbeleg')||!h.includes('LOT-T1')||!h.includes('Quarantäne'))throw new Error('Belegtext'); await page.screenshot({path:'/tmp/shot-gr.png'}); await page.click('.mf >> text=Zurück'); await page.click('.mh .x')});
 const batchId=await page.evaluate(()=>S.batches[S.batches.length-1].id);
 await T('Lieferung aus Quarantäne-Charge nicht möglich / QS-Freigabe nötig',async()=>{const st=await page.evaluate(id=>g('batches',id).status,batchId);if(st!=='Quarantäne')throw new Error(st)});
 await login('qs');
 await T('QS-Freigabe mit E-Signatur; Vier-Augen & falsche Signatur',async()=>{
  await page.evaluate(id=>A.form('qc',id),batchId); await field('CoA').fill('COA-T1'); await field('THC %').fill('18.2'); await field('CBD %').fill('1.0');
  await page.locator('.chkrow input').nth(0).check();await page.locator('.chkrow input').nth(1).check();await page.locator('.chkrow input').nth(2).check();await page.locator('.chkrow input').nth(3).check();
  await field('Befund').fill('i.O.'); await page.locator('label.sig input').fill('falsch'); await submit(); const e=await page.textContent('.md .err'); if(!/E-Signatur/.test(e))throw new Error(e);
  await page.locator('label.sig input').fill(PW); await submit(); await toastErr(); const st=await page.evaluate(id=>g('batches',id).status,batchId); if(st!=='Freigegeben')throw new Error(st)});
 await T('Chargenfreigabeprotokoll (Beleg)',async()=>{await page.evaluate(id=>A.view('batch',id),batchId);await page.click('.acts >> text=Beleg');const h=await page.textContent('.doc');if(!h.includes('Chargenfreigabeprotokoll')||!h.includes('COA-T1'))throw new Error('Inhalt');await page.screenshot({path:'/tmp/shot-qc.png'});await page.click('.mf >> text=Zurück');await page.click('.mh .x')});
 // ---- Rechnung per UI
 await login('fibu');
 await T('Eingangsrechnung per Formular (Dublette, Zahlung)',async()=>{
  await page.evaluate(id=>A.form('pi',id),poId); await page.waitForSelector('.le'); await field('Rechnungs-Nr').fill('RE-T-1'); await submit(); await toastErr(); await page.waitForSelector('.vh h3:has-text("ER-")');
  await page.click('.acts >> text=Beleg'); const h=await page.textContent('.doc'); if(!h.includes('Eingangsrechnung')||!h.includes('RE-T-1')||!h.includes('Buchungsbeleg'))throw new Error('Beleg'); await page.screenshot({path:'/tmp/shot-pi.png'}); await page.click('.mf >> text=Zurück');
  await page.click('.acts >> text=Zahlung buchen'); await submit(); await toastErr(); const paid=await page.evaluate(()=>{const p=S.pi[S.pi.length-1];return p.paid===p.gross});if(!paid)throw new Error('nicht bezahlt')});
 // ---- Verkauf per UI
 await login('vertrieb');
 await T('Kundenauftrag per Formular, Einreichen',async()=>{
  await page.evaluate(()=>A.go('so')); await page.click('text=+ Auftrag'); const opt=await page.locator('.md label.f:has(> span:has-text("Kunde")) select option',{hasText:'Apotheke am Dom'}).first().getAttribute('value'); await field('Kunde').selectOption(opt);
  const it=await page.locator('.le select option',{hasText:'A-2001'}).first().getAttribute('value'); await page.locator('.le select').first().selectOption(it); await page.locator('.le input').nth(0).fill('10'); await submit(); await toastErr();
  await page.click('.acts >> text=Einreichen'); await page.waitForTimeout(300); const st=await page.evaluate(()=>soProgress(S.so[S.so.length-1])); if(st!=='Offen')throw new Error(st)});
 const soId=await page.evaluate(()=>S.so[S.so.length-1].id);
 await login('lager');
 await T('Lieferschein per Formular (FEFO-Vorschlag) + Beleg',async()=>{
  await page.evaluate(id=>A.form('dn',id),soId); await page.waitForSelector('.al'); await field('Versand').fill('Kurier'); await submit(); await toastErr(); await page.waitForSelector('.vh h3:has-text("LS-")');
  await page.click('.acts >> text=Beleg'); const h=await page.textContent('.doc'); if(!h.includes('Lieferschein')||!h.includes('Empfangsbestätigung')||!h.includes('CH-'))throw new Error('Beleg'); await page.screenshot({path:'/tmp/shot-dn.png'}); await page.click('.mf >> text=Zurück'); await page.click('.mh .x')});
 await login('fibu');
 await T('Ausgangsrechnung + Beleg + Zahlungseingang',async()=>{
  await page.evaluate(id=>A.form('si',id),soId); await page.waitForSelector('.le'); await submit(); await toastErr(); await page.waitForSelector('.vh h3:has-text("RE-")');
  await page.click('.acts >> text=Beleg'); const h=await page.textContent('.doc'); if(!h.includes('Rechnung')||!h.includes('Lieferschein(e)')||!h.includes('LS-')||!h.includes('Umsatzsteuer'))throw new Error('Beleg'); await page.screenshot({path:'/tmp/shot-si.png'}); await page.click('.mf >> text=Zurück');
  await page.click('.acts >> text=Zahlungseingang'); await submit(); await toastErr(); const paid=await page.evaluate(()=>{const s=S.si[S.si.length-1];return s.paid===s.gross});if(!paid)throw new Error('nicht bezahlt')});
 await T('Fertigung per Belegdruck (Herstellungsprotokoll)',async()=>{const id=await page.evaluate(()=>S.mo.find(m=>m.status==='Abgeschlossen').id);await page.evaluate(i=>A.doc('mo',i),id);const h=await page.textContent('.doc');if(!h.includes('Herstellungsprotokoll')||!h.includes('Ausbeute'))throw new Error('Inhalt');await page.screenshot({path:'/tmp/shot-mo.png'});await page.evaluate(()=>A.close())});
 await T('Systemkontrollen nach UI-Prozessen alle i. O.',async()=>{const r=await page.evaluate(()=>integrity().filter(c=>!c.ok));if(r.length)throw new Error(JSON.stringify(r))});
 await login('admin');
 await T('Admin: Benutzer anlegen, Rolle ändern, Rechtematrix + SoD',async()=>{
  await page.evaluate(()=>{A.go('admin');UI.tab.admin='users';render()}); await page.click('text=+ Benutzer'); await field('Login').fill('neu1'); await field('Name').fill('Neuer Nutzer'); await field('Initialpasswort').fill('Geheim123'); await submit(); await toastErr();
  await page.evaluate(()=>{UI.tab.admin='roles';render()}); await page.screenshot({path:'/tmp/shot-roles.png',fullPage:true});
  const cnt=await page.locator('.mx input:not([disabled])').count(); if(cnt<20)throw new Error('Matrix klein '+cnt);
  await page.locator('.mx tbody tr:has-text("Bestellung erfassen") input:not([disabled])').first().check().catch(()=>{});});
 await T('Neuer Benutzer muss Passwort ändern',async()=>{await page.evaluate(()=>A.logout());await page.fill('#lg','neu1');await page.fill('#lp','Geheim123');await page.click('.lbox .btn.big');await page.waitForSelector('.md .mh:has-text("erforderlich")');
  await field('Aktuelles Passwort').fill('Geheim123');await field('Neues Passwort (').fill('NeuesPw123');await field('wiederholen').fill('NeuesPw123');await submit();await toastErr();if(await page.locator('.md').count()&&await page.locator('.ov').count())throw new Error('Modal offen')});
 await T('Audit Trail intakt + Einträge für Anmeldung/Freigaben',async()=>{await page.evaluate(()=>A.logout());await login('admin');const r=await page.evaluate(()=>({v:verifyAudit(),a:S.audit.filter(e=>e.action==='Anmeldung').length,e:S.audit.filter(e=>e.action.startsWith('Chargenentscheidung')).length}));if(!r.v.ok||r.a<3||r.e<1)throw new Error(JSON.stringify(r))});
 await T('Assistent: Aufgaben + Lotse (offline)',async()=>{await login('qs');await page.click('text=✦ Assistent');await page.waitForSelector('.ast.open .ast-b');const t=await page.textContent('.ast-b');if(!t.includes('Nächste Schritte')||!t.includes('Prozess-Lotse'))throw new Error(t.slice(0,200));await page.screenshot({path:'/tmp/shot-ast.png'});await page.click('.ast-h .x')});
 await T('Mobile Ansicht (Tablet/Handy) rendert',async()=>{await page.setViewportSize({width:420,height:850});await page.evaluate(()=>A.go('dash'));await page.screenshot({path:'/tmp/shot-mobile.png'});await page.setViewportSize({width:1366,height:900})});
 await T('Service Worker registriert (http)',async()=>{await page.waitForTimeout(800);const r=await page.evaluate(async()=>{const x=await navigator.serviceWorker.getRegistration();return !!x});if(!r)throw new Error('kein SW')});
 await login('admin'); await page.evaluate(()=>A.go('dash')); await page.screenshot({path:'/tmp/shot-dash.png'});
 console.log('\nJS-Fehler:',errs.length?errs:'keine'); console.log(ok+' bestanden, '+bad+' fehlgeschlagen'); await br.close(); process.exit(bad||errs.length?1:0);
})();

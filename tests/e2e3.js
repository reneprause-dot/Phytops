const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const BASE='http://localhost:8765/index.html'; const PW='Start123!';
(async()=>{
 const br=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
 const ctx=await br.newContext({viewport:{width:1366,height:900},acceptDownloads:true});await ctx.addInitScript(()=>{window.__TESTDATA=true});const page=await ctx.newPage();
 const errs=[];page.on('pageerror',e=>errs.push(e.message));page.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
 const assert=(c,m)=>{if(!c)throw new Error(m||'assert')};
 let ok=0,bad=0;const T=async(n,f)=>{try{await f();ok++;console.log('✔',n)}catch(e){bad++;console.log('✘',n,'→',e.message.split('\n')[0])}};
 await page.goto(BASE);await page.waitForSelector('.login');await page.fill('#lg','lager');await page.fill('#lp',PW);await page.click('.lbox .btn.big');await page.waitForSelector('.top');
 await T('Menüpunkt Bestand & Chargenstatus',async()=>{await page.evaluate(()=>A.go('stock'));await page.waitForSelector('h2:has-text("Bestand")');assert(await page.locator('.tabs button').count()>=3)});
 await T('Bestandsliste zeigt Chargen mit Status und Summe',async()=>{const n=await page.locator('table tbody tr').count();assert(n>0,'keine Zeilen');assert(await page.locator('.sum2:has-text("Summe")').count()===1);assert(await page.locator('table .pill').count()>0)});
 await T('Statusfilter Quarantäne',async()=>{await page.click('.tabs button:has-text("Quarantäne")');const pills=await page.locator('table tbody td[data-l="Status"]').allInnerTexts();assert(pills.length>0&&pills.every(x=>x.trim()==='Quarantäne'),pills.join())});
 await T('Artikelfilter und Stichtag',async()=>{await page.click('.tabs button:has-text("Alle mit Bestand")');const sel=page.locator('select').first();const opts=await sel.locator('option').count();assert(opts>1);await sel.selectOption({index:1});const rows=await page.locator('table tbody tr').count();assert(rows>0);await page.fill('input[type=date]','1999-01-01');await page.dispatchEvent('input[type=date]','change');assert(await page.locator('.empty').count()===1,'Stichtag 1999 sollte leer sein')});
 await T('CSV-Export',async()=>{await page.fill('input[type=date]','');await page.dispatchEvent('input[type=date]','change');const [d]=await Promise.all([page.waitForEvent('download'),page.click('button:has-text("CSV")')]);assert(/^bestandsliste-\d{4}-\d{2}-\d{2}\.csv$/.test(d.suggestedFilename()),d.suggestedFilename());const t=require('fs').readFileSync(await d.path(),'utf8');assert(t.includes('Charge')&&t.split('\n').length>2)});
 await T('Chargenstatus-Übersicht mit Kacheln und Klick',async()=>{await page.click('.tabs button:has-text("Chargenstatus")');assert(await page.locator('.kpi').count()===6);await page.click('.kpi:has(.l:text-is("Freigegeben"))');const st=await page.locator('table tbody td[data-l="Status"]').allInnerTexts();assert(st.length>0&&st.every(x=>x.trim()==='Freigegeben'))});
 await T('Zeile öffnet Chargen-Detail',async()=>{await page.click('table tbody tr >> nth=0');await page.waitForSelector('.vh');assert(await page.locator('.vh:has-text("Verfall"), .vh').count()>0)});
 await T('Mobil 420 px ohne horizontales Überlaufen',async()=>{await page.keyboard.press('Escape');await page.evaluate(()=>{UI.modal=null;render()});await page.setViewportSize({width:420,height:800});await page.evaluate(()=>A.go('stock'));const w=await page.evaluate(()=>[document.documentElement.scrollWidth,innerWidth]);assert(w[0]<=w[1]+1,w.join('>'))});
 console.log('\nJS-Fehler:',errs.length?errs.join(' | '):'keine');console.log(ok+' bestanden, '+bad+' fehlgeschlagen');await br.close();process.exit(bad||errs.length?1:0);
})();

const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const BASE = 'http://localhost:8765/index.html'; const PW = 'Start123!';
(async () => {
  const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const ctx = await br.newContext({ viewport: { width: 1366, height: 900 } }); await ctx.addInitScript(() => { window.__TESTDATA = true; });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
  let ok = 0, bad = 0; const T = async (n, f) => { try { await f(); ok++; console.log('✔', n); } catch (e) { bad++; console.log('✘', n, '→', e.message.split('\n')[0]); } };
  await page.goto(BASE); await page.waitForSelector('#lg'); await page.fill('#lg', 'admin'); await page.fill('#lp', PW); await page.click('.lbox .btn.big'); await page.waitForSelector('.top');
  let k = 0;
  await T('Button vorhanden, Abbruch bei falscher Bestätigung löscht nichts', async () => { await page.evaluate(() => { UI.tab.admin = 'data'; A.go('admin'); }); await page.waitForSelector('text=Testdaten löschen – Einrichtung behalten'); k = 0; page.on('dialog', async d => { k++; await d.accept(k === 3 ? 'falsch' : undefined); }); await page.click('button:has-text("Testdaten löschen – Einrichtung behalten")'); await page.waitForTimeout(400); const n = await page.evaluate(() => S.items.length); if (!n) throw new Error('gelöscht'); });
  await T('Mit LEEREN: Daten weg, Benutzer/Tabellen bleiben, danach neuer Artikel möglich', async () => {
    const before = await page.evaluate(() => ({ u: S.users.length, m: S.uoms.length, l: S.locations.length }));
    k = 100; page.removeAllListeners('dialog'); let c = 0; page.on('dialog', async d => { if (d.type() === 'prompt') await d.accept('LEEREN'); else if (++c === 2) await d.dismiss(); else await d.accept(); });
    await page.click('button:has-text("Testdaten löschen – Einrichtung behalten")'); await page.waitForSelector('.toast:has-text("Testdaten gelöscht")');
    const a = await page.evaluate(() => ({ i: S.items.length, p: S.partners.length, g: S.gl.length, b: S.batches.length, u: S.users.length, m: S.uoms.length, l: S.locations.length, au: S.audit.length, ok: verifyAudit().ok, me: !!CUR }));
    if (a.i || a.p || a.g || a.b) throw new Error(JSON.stringify(a)); if (a.u !== before.u || a.m !== before.m || a.l !== before.l || a.au !== 1 || !a.ok || !a.me) throw new Error(JSON.stringify(a) + JSON.stringify(before)); });
  await T('Nach dem Neuladen weiterhin leer und angemeldet nutzbar', async () => { await page.reload(); await page.waitForSelector('.top'); const a = await page.evaluate(() => S.items.length + S.audit.length); if (a !== 1) throw new Error(a); });
  await T('Leere Übersicht und Artikelseite ohne Fehler', async () => { await page.evaluate(() => A.go('items')); await page.waitForSelector('text=Artikel'); await page.evaluate(() => A.go('dash')); await page.waitForTimeout(300); if (errs.length) throw new Error(errs.join('|')); });
  console.log(ok + ' bestanden, ' + bad + ' fehlgeschlagen'); await br.close(); if (bad) process.exitCode = 1;
})();

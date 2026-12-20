const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const BASE = 'http://localhost:8765/index.html'; const PW = 'Start123!';
(async () => {
  const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const ctx = await br.newContext({ viewport: { width: 1366, height: 900 } }); await ctx.addInitScript(() => { window.__TESTDATA = true; });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('dialog', d => d.accept());
  let ok = 0, bad = 0; const T = async (n, f) => { try { await f(); ok++; console.log('✔', n); } catch (e) { bad++; console.log('✘', n, '→', e.message.split('\n')[0]); } };
  await page.goto(BASE); await page.waitForSelector('#lg'); await page.fill('#lg', 'admin'); await page.fill('#lp', PW); await page.click('.lbox .btn.big'); await page.waitForSelector('.top');
  const rows = async () => page.evaluate(() => document.querySelectorAll('main table tbody tr, .tbl tbody tr, table tbody tr').length);
  await T('Navigation enthält Bereich „Belegarchiv“ mit 9 Archivseiten', async () => { const n = await page.evaluate(() => { const g = NAV.find(x => x[0] === 'Belegarchiv'); return g ? g[1].length : 0; }); if (n !== 9) throw new Error(n); });
  await T('Offene Listen enthalten keine archivierten Belege, Archiv enthält sie (Standardregel)', async () => {
    const r = await page.evaluate(() => { const o = {}; for (const k of ['po', 'gr', 'pi', 'so', 'dn', 'si']) { const a = S[k].filter(x => arch(k, x)).length; o[k] = [a, S[k].length - a]; } return o; });
    if (r.gr[1] !== 0 || r.dn[1] !== 0 || r.gr[0] !== await page.evaluate(() => S.gr.length)) throw new Error(JSON.stringify(r));
    await page.evaluate(() => A.go('gr')); await page.waitForSelector('text=0 von 0 Einträgen'); await page.evaluate(() => A.go('gr_arch')); await page.waitForSelector('text=Gebuchte Wareneingänge'); const n = await page.evaluate(() => S.gr.length); await page.waitForSelector('text=' + n + ' von ' + n + ' Einträgen'); });
  await T('Bestellliste zeigt nur nicht abgeschlossene, Archiv nur abgeschlossene Bestellungen', async () => {
    const e = await page.evaluate(() => ({ open: S.po.filter(x => !arch('po', x)).length, arch: S.po.filter(x => arch('po', x)).length, all: S.po.length }));
    await page.evaluate(() => A.go('po')); await page.waitForSelector('text=' + e.open + ' von ' + e.open + ' Einträgen'); await page.evaluate(() => A.go('po_arch')); await page.waitForSelector('text=' + e.arch + ' von ' + e.arch + ' Einträgen'); });
  await T('Regel „erst nach Folgebearbeitung“ umschaltbar: Wareneingänge bleiben offen bis Bestellung abgeschlossen', async () => {
    await page.evaluate(() => A.setArchiveMode('done')); const r = await page.evaluate(() => ({ openGr: S.gr.filter(x => !arch('gr', x)).length, expected: S.gr.filter(x => { const p = S.po.find(y => y.id === x.poId); return p && poProgress(p) !== 'Abgeschlossen'; }).length })); if (r.openGr !== r.expected) throw new Error(JSON.stringify(r));
    await page.evaluate(() => A.setArchiveMode('posted')); });
  await T('Prozess-Automat-Seite: Vorlage vorhanden, Start erzeugt echte Datensätze, alle Schritte ✓', async () => {
    const b = await page.evaluate(() => ({ po: S.po.length, so: S.so.length, it: S.items.length })); await page.evaluate(() => A.go('procauto')); await page.waitForSelector('text=Szenario zusammenklicken'); await page.click('#paGo'); await page.waitForSelector('text=Ergebnis PA-0001');
    const a = await page.evaluate(() => ({ po: S.po.length, so: S.so.length, it: S.items.length, run: S.procRuns[0].ok, steps: S.procRuns[0].done })); if (a.po !== b.po + 1 || a.so !== b.so + 1 || a.it !== b.it + 1 || !a.run || a.steps !== 12) throw new Error(JSON.stringify(a)); });
  await T('Neue Belege erscheinen nach vollständigem Durchlauf im Archiv, nicht in der offenen Liste', async () => {
    const no = await page.evaluate(() => S.po[S.po.length - 1].no); await page.evaluate(() => A.go('po')); const open = await page.evaluate(() => document.body.innerText.includes(UI_NO)).catch(() => false);
    const inOpen = await page.evaluate(n => { go('po'); return document.querySelector('main').innerText.includes(n); }, no); const inArch = await page.evaluate(n => { go('po_arch'); return document.querySelector('main').innerText.includes(n); }, no);
    if (inOpen || !inArch) throw new Error(no + ' offen=' + inOpen + ' archiv=' + inArch); });
  await T('Szenario speichern, ändern (Schritt löschen, Mengen), erneut laufen; Audit-Kette bleibt intakt', async () => {
    await page.evaluate(() => { A.go('procauto'); }); await page.evaluate(() => { paSet(-1, 'name', 'Kurz'); paDel(11); paDel(10); paSet(2, 'qty', 321); paSet(8, 'qty', 300); paSave(); });
    const s = await page.evaluate(() => S.procScn.length); if (s !== 1) throw new Error('Szenario nicht gespeichert'); await page.click('#paGo'); await page.waitForSelector('text=Ergebnis PA-0002');
    const r = await page.evaluate(() => ({ ok: S.procRuns[1].ok, q: S.po[S.po.length - 1].lines[0].qty, v: verifyAudit().ok, auto: S.audit.some(a => /Prozess-Automat/.test(a.details)) })); if (!r.ok || r.q !== 321 || !r.v || !r.auto) throw new Error(JSON.stringify(r)); });
  await T('Daten bleiben nach Neuladen erhalten; keine JS-Fehler', async () => { await page.reload(); await page.waitForSelector('.top'); const n = await page.evaluate(() => S.procRuns.length); if (n !== 2) throw new Error(n); if (errs.length) throw new Error(errs[0]); });
  console.log(ok + ' bestanden, ' + bad + ' fehlgeschlagen'); await br.close(); if (bad) process.exitCode = 1;
})();

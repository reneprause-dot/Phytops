const { chromium } = require('/opt/npm-tools/node_modules/playwright'); const fs = require('fs'), os = require('os'), path = require('path');
const BASE = 'http://localhost:8765/index.html'; const PW = 'Start123!'; const SHOT = process.env.SHOT || '';
(async () => {
  const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const ctx = await br.newContext({ viewport: { width: 1366, height: 900 }, acceptDownloads: true }); await ctx.addInitScript(() => { window.__TESTDATA = true; });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push('PAGEERROR ' + e.message)); page.on('console', m => { if (m.type() === 'error' && !/accounts\.google|Failed to load resource/.test(m.text())) errs.push('CONSOLE ' + m.text()); });
  let ok = 0, bad = 0; const T = async (n, f) => { try { await f(); ok++; console.log('✔', n); } catch (e) { bad++; console.log('✘', n, '→', e.message.split('\n')[0]); } };
  const login = async u => { await page.evaluate(() => { if (typeof CUR !== 'undefined' && CUR) A.logout(); }); await page.fill('#lg', u); await page.fill('#lp', PW); await page.click('.lbox .btn.big'); await page.waitForSelector('.top'); };
  const field = l => page.locator(`.md label.f:has(> span:has-text("${l}"))`).locator('input,select,textarea').first();
  const submit = async () => { await page.click('.mf .btn:not(.ghost)'); await page.waitForTimeout(350); };
  const noErr = async () => { const t = await page.locator('.md .err').allInnerTexts(); if (t.length) throw new Error('Formularfehler: ' + t.join(' | ')); };
  const go = async p => { await page.evaluate(p => A.go(p), p); await page.waitForTimeout(150); };
  const shot = async n => { if (SHOT) await page.screenshot({ path: path.join(SHOT, n + '.png') }); };
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ph-'));
  await page.goto(BASE); await page.waitForSelector('.login');
  await login('fibu');
  await T('Navigation enthält alle neuen Bereiche', async () => { const t = await page.locator('nav.side').innerText(); for (const k of ['Bankabgleich', 'Mahnwesen', 'USt-Voranmeldung', 'Anlagenbuchhaltung', 'Kostenstellen', 'Kontenplan', 'Dokumente']) if (!t.includes(k)) throw new Error('fehlt: ' + k); });
  await T('Kontenplan & Buchungsmatrix: Seite, SKR03, Matrix-Formular speichern', async () => {
    await go('coa'); const t = await page.locator('main').innerText(); if (!t.includes('SKR03') || !t.includes('Wareneingang')) throw new Error('Inhalt fehlt'); await shot('coa-matrix');
    await page.click('text=Matrix bearbeiten'); await page.waitForSelector('.md'); await shot('coa-form'); await submit(); await noErr(); const t2 = await page.locator('#toast').innerText(); if (/Fehler|Konto/.test(t2) && !/gespeichert/.test(t2)) throw new Error(t2);
  });
  await T('Eigenes Konto anlegen und im Kontenplan finden', async () => { await go('coa'); await page.click('.tabs >> text=Kontenplan SKR03'); await page.click('text=+ Eigenes Konto'); await field('Kontonummer').fill('4991'); await field('Bezeichnung').fill('Testaufwand'); await submit(); await noErr(); await page.waitForTimeout(150); if (!(await page.locator('main').innerText()).includes('Testaufwand')) throw new Error('Konto nicht sichtbar'); });
  await T('Kostenstelle anlegen', async () => { await go('cc'); await page.click('text=+ Kostenstelle'); await field('Nummer').fill('LAB'); await field('Bezeichnung').fill('Labor'); await submit(); await noErr(); if (!(await page.locator('main').innerText()).includes('Labor')) throw new Error('nicht sichtbar'); await shot('kostenstellen'); });
  await T('USt-Voranmeldung zeigt Kennzahlen und verbucht', async () => {
    await go('ustva'); await page.selectOption('main select >> nth=0', 'J'); await page.waitForTimeout(150); const yr = new Date().getFullYear(); await page.selectOption('main select >> nth=1', String(yr)); await page.waitForTimeout(150);
    const t = await page.locator('main').innerText(); if (!t.includes('81') || !t.includes('66') || !t.includes('83')) throw new Error('Kennzahlen fehlen'); await shot('ustva');
    await page.click('text=Zahllast verbuchen'); await page.waitForTimeout(300); const t2 = await page.locator('main').innerText(); if (!t2.includes('Verbucht')) throw new Error('nicht verbucht: ' + (await page.locator('#toast').innerText())); });
  await T('Anlage anlegen und abschreiben', async () => {
    await go('assets'); await page.click('text=+ Anlage'); await field('Bezeichnung').fill('Laborwaage'); await field('Anschaffungskosten').fill('1200'); await field('Anlagekonto').selectOption('0480'); await submit(); await noErr();
    if (!(await page.locator('main').innerText()).includes('Laborwaage')) throw new Error('Anlage fehlt'); await page.click('text=Abschreibung buchen'); await field('Monat').fill(new Date().toISOString().slice(0, 7)); await submit(); await noErr(); await shot('anlagen'); });
  await T('Mahnwesen: Vorschlag und Mahnung mit Beleg', async () => {
    await go('dun'); await page.evaluate(() => { UI.dunDate = addDays(today(), 400); render(); }); await page.waitForTimeout(150); const n = await page.locator('main table tbody tr').count(); if (!n) throw new Error('kein Vorschlag'); await shot('mahnwesen');
    await page.click('main >> text=Mahnung erstellen >> nth=0'); await page.waitForTimeout(500); if (!(await page.locator('.md').innerText()).includes('Gesamtbetrag')) throw new Error('Mahnbeleg fehlt'); await shot('mahnung-beleg'); await page.evaluate(() => A.close()); });
  await T('Bankabgleich: CSV-Import, Vorschlag, Zuordnung', async () => {
    const si = await page.evaluate(() => { const d = S.si.find(x => x.status === 'Gebucht' && r2(x.gross - x.paid) > 0.01); return { no: d.no, open: r2(d.gross - d.paid) }; });
    const f = path.join(tmp, 'auszug.csv'); fs.writeFileSync(f, 'Buchungstag;Betrag;Name;Verwendungszweck\n' + new Date().toISOString().slice(0, 10).split('-').reverse().join('.') + ';' + String(si.open).replace('.', ',') + ';Kunde;Zahlung ' + si.no + '\n01.02.2026;-12,50;Bank;Kontoführung\n');
    await go('bank'); await page.click('text=Kontoauszug importieren'); await page.setInputFiles('.md input[type=file]', f); await page.waitForTimeout(300); await submit(); await noErr();
    const t = await page.locator('main').innerText(); if (!t.includes('Vorschlag')) throw new Error('kein Vorschlag sichtbar'); await shot('bank');
    await page.click('text=Automatisch zuordnen'); await page.waitForTimeout(400); const t2 = await page.locator('main').innerText(); if (!/Offene Zeilen\s*1/.test(t2.replace(/\n/g, ' '))) throw new Error('Zeile nicht zugeordnet: ' + t2.slice(0, 300)); });
  await login('lager');
  await T('Inventur: Start, Zählung, Abschluss', async () => {
    await go('invc'); await page.click('text=+ Inventur starten'); await field('Bezeichnung').fill('Stichtag'); await submit(); await noErr(); await page.click('main tbody tr >> nth=0'); await page.waitForSelector('.md'); await page.click('.md >> text=Zählung erfassen'); await page.waitForTimeout(200);
    await page.evaluate(() => { F.lines.forEach((l, i) => { const x = g('invc', F.id).lines[i]; l.cnt = i === 0 ? r3(x.sys - 1) : x.sys; }); F.done = true; drawModal(); }); await shot('inventur-zaehlung'); await submit(); await noErr(); });
  await login('qs');
  await T('Inventur: Differenzen buchen mit E-Signatur', async () => {
    await go('invc'); await page.click('main tbody tr >> nth=0'); await page.waitForSelector('.md'); await shot('inventur-diff'); await page.click('.md >> text=Differenzen buchen'); await page.waitForTimeout(200); if (await page.locator('.md input[type=password]').count()) await page.fill('.md input[type=password]', PW); await submit(); await noErr();
    const st = await page.evaluate(() => S.invc[0].status); if (st !== 'Gebucht') throw new Error('Status ' + st); });
  await login('einkauf');
  await T('DMS: Dokument hochladen, öffnen (Download), Prüfsumme', async () => {
    const f = path.join(tmp, 'coa.pdf'); fs.writeFileSync(f, '%PDF-1.4 e2e'); await go('dms'); await page.click('text=+ Dokument'); await page.setInputFiles('.md input[type=file]', f); await page.waitForTimeout(300); await field('Gültig bis').fill(new Date(Date.now() + 20 * 864e5).toISOString().slice(0, 10)); await submit(); await noErr();
    const t = await page.locator('main').innerText(); if (!t.includes('coa.pdf') || !t.includes('laufen ab')) throw new Error('Eintrag/Warnung fehlt'); await shot('dms');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('main >> text=öffnen >> nth=0')]); if (fs.readFileSync(await dl.path(), 'utf8') !== '%PDF-1.4 e2e') throw new Error('Inhalt weicht ab'); });
  await T('Artikelbild: hochladen, Miniatur in Liste', async () => {
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==', 'base64'); const f = path.join(tmp, 'A-1001.png'); fs.writeFileSync(f, png);
    await go('items'); await page.click('main tbody tr >> nth=0'); await page.waitForSelector('.md'); await page.click('.md >> text=Bild hochladen'); await page.setInputFiles('.md input[type=file]', f); await page.waitForTimeout(300); await submit(); await noErr(); await page.waitForTimeout(500);
    const n = await page.evaluate(() => [...document.querySelectorAll('main img.th')].filter(i => i.complete && i.naturalWidth > 0).length); if (!n) throw new Error('keine sichtbare Miniatur'); await shot('artikel-bild'); });
  await T('Artikelbilder-Stapelimport ordnet nach Artikelnummer zu', async () => {
    const nos = await page.evaluate(() => S.items.slice(1, 3).map(i => i.no)); const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==', 'base64'); const fs_ = nos.map(n => { const p = path.join(tmp, n + '.png'); fs.writeFileSync(p, png); return p; }); fs_.push((() => { const p = path.join(tmp, 'unbekannt.png'); fs.writeFileSync(p, png); return p; })());
    await go('dms'); await page.click('text=Artikelbilder importieren'); await page.setInputFiles('.md input[type=file]', fs_); await page.waitForTimeout(500); const t = await page.locator('.md').innerText(); if (!/2\s*zugeordnet/.test(t) || !/1\s*ohne Artikel/.test(t)) throw new Error('Plan falsch: ' + t.slice(0, 200)); await shot('bildimport'); await submit(); await noErr();
    const c = await page.evaluate(() => S.items.filter(i => i.img).length); if (c < 3) throw new Error('Bilder gesetzt: ' + c); });
  await login('admin');
  await T('Schnittstellen: DATEV-Export lädt Datei im EXTF-Format', async () => {
    await go('iface'); await page.fill('input[oninput*="berater"]', '29098'); await page.fill('input[oninput*="mandant"]', '55003'); await shot('schnittstellen');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('text=Buchungsstapel erzeugen')]); const buf = fs.readFileSync(await dl.path()); const txt = buf.toString('latin1'); if (!txt.startsWith('"EXTF";700;21;"Buchungsstapel";12;')) throw new Error('Kopfzeile: ' + txt.slice(0, 60)); if (!txt.includes(';29098;55003;')) throw new Error('Berater/Mandant fehlt'); });
  await T('Webhook anlegen, Ereignis im Ausgang', async () => {
    await go('iface'); await page.click('.tabs >> text=Webhooks'); await page.click('text=+ Webhook'); await field('Bezeichnung').fill('Test'); await field('Adresse').fill('https://example.org/h'); await page.check('.md >> text=Zahlung gebucht >> input'); await submit(); await noErr(); if (!(await page.locator('main').innerText()).includes('example.org')) throw new Error('Webhook fehlt'); });
  await T('Alle neuen Seiten rendern ohne JS-Fehler (admin/fibu/leitung)', async () => { for (const u of ['admin', 'fibu', 'leitung']) { await login(u); for (const p of ['coa', 'cc', 'ustva', 'bank', 'dun', 'assets', 'invc', 'dms', 'iface', 'dash', 'appr', 'gl', 'rep']) { await go(p); } } });
  await T('Matrix-Änderung wirkt auf die nächste Buchung', async () => { await login('fibu'); const r = await page.evaluate(() => { saveAccount({ no: '4992', name: 'Testkonto Matrix', type: 'X' }); const d = S.pi.find(x => x.status === 'Gebucht'); saveMatrix({ roles: { scrap: '4992' } }); const x = mx('scrap'); saveMatrix({ roles: { scrap: '4900' } }); return x; }); if (r !== '4992') throw new Error('Matrix nicht wirksam: ' + r); });
  console.log('\nJS-Fehler:', errs.length ? errs.slice(0, 6) : 'keine'); console.log(ok + ' bestanden, ' + bad + ' fehlgeschlagen'); await br.close(); process.exit(bad || errs.length ? 1 : 0);
})();

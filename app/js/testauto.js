'use strict';
/* Phytops ERP – Testautomation (ab Version 1.8.0)
   Führt Prüfszenarien in einer abgetrennten Testumgebung aus: Es wird ein frischer Testdatenbestand erzeugt,
   der echte Datenbestand wird weder gelesen noch verändert noch gespeichert (SANDBOX in core.js).
   Jedes Szenario startet mit eigenem Testdatenbestand und ist unabhängig. */

/* ---------- kleine Prüfhilfen ---------- */
const TA_eq = (a, b, m) => { if (!(a === b || (typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) < 1e-9))) throw new Error((m ? m + ': ' : '') + 'erwartet ' + JSON.stringify(b) + ', erhalten ' + JSON.stringify(a)); };
const TA_ok = (c, m) => { if (!c) throw new Error(m || 'Bedingung nicht erfüllt'); };
const TA_throws = (f, re, m) => { try { f(); } catch (e) { if (re && !re.test(e.message)) throw new Error((m ? m + ': ' : '') + 'falsche Meldung: „' + e.message + '“'); return; } throw new Error((m ? m + ': ' : '') + 'Fehler erwartet, aber keiner aufgetreten'); };
const TA_integ = () => { const bad = integrity().filter(x => !x.ok); TA_ok(!bad.length, 'Integrität verletzt: ' + bad.map(x => x.n + ' ' + x.v).join('; ')); };
function taFresh() {
  S = blank(true); CUR = null; TX_BULK = false;
  audit('System initialisiert', 'System', 'Init', 'Testumgebung', null, { id: 'u_admin', login: 'admin', name: 'System', roleId: 'admin' });
  seedDemo(); CUR = null; migrate();
}
const taSale = (qty, price) => {
  CUR = 'u_vt'; const it = S.items.find(i => i.type === 'Fertigerzeugnis' && availBatches(i.id).reduce((a, b) => a + availQty(b), 0) >= qty), cust = S.partners.find(p => p.kind === 'D' && p.status === 'Freigegeben');
  const id = saveSO({ customerId: cust.id, lines: [{ itemId: it.id, qty, price, vat: 19 }] }); submitSO(id); const so = g('so', id);
  CUR = 'u_lg'; const dn = postDN({ soId: id, lines: [{ soLineId: so.lines[0].id, allocs: allocFEFO(it.id, qty).alloc }] });
  CUR = 'u_fb'; const si = postSI({ soId: id, lines: [{ soLineId: so.lines[0].id, qty }] }); return { so: id, dn, si, it };
};
const taPO = (qty, price) => { CUR = 'u_ek'; const v = S.partners.find(p => p.kind === 'K' && p.status === 'Freigegeben'), it = S.items.find(i => i.type === 'Rohware' && !i.blocked); const id = savePO({ vendorId: v.id, lines: [{ itemId: it.id, qty, price: price || 20, vat: 19 }] }); submitPO(id); return { po: g('po', id), v, it }; };
const taGR = (po, qty, lot) => { CUR = 'u_lg'; return postGR({ poId: po.id, deliveryNote: 'LS' + po.no, sealOk: true, tempOk: true, lines: [{ poLineId: po.lines[0].id, qty, vendorLot: lot || 'L' + po.no, expiry: addDays(today(), 300), thc: 1, cbd: 1 }] }); };
const TA_QC = { c1: true, c2: true, c3: true, c4: true };

/* ---------- Szenarien ---------- */
const TA_TESTS = [
  /* Grundlagen */
  { id: 'G01', grp: 'Grundlagen', name: 'Prüfsumme SHA-256 (bekannte Werte)', req: 'Datenintegrität', run() { TA_eq(sha256('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'); TA_eq(sha256(''), 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'); } },
  { id: 'G02', grp: 'Grundlagen', name: 'Integritätsprüfung nach Start der Testumgebung', req: 'Datenintegrität', run() { TA_integ(); } },
  { id: 'G03', grp: 'Grundlagen', name: 'Audit-Kette intakt, Manipulation wird erkannt', req: 'Audit Trail (ALCOA+)', run() { TA_ok(verifyAudit().ok); const e = S.audit[3], o = e.details; e.details = 'manipuliert'; TA_eq(verifyAudit().ok, false, 'Manipulation'); e.details = o; TA_ok(verifyAudit().ok, 'wieder intakt'); } },
  { id: 'G04', grp: 'Grundlagen', name: 'Anmeldung: falsches Kennwort, Sperre nach 5 Fehlversuchen, Entsperren', req: 'Zugriffsschutz', run() {
    TA_throws(() => login('qs', 'falsch'), /fehlgeschlagen/); login('qs', DEMO_PW); TA_eq(me().login, 'qs'); logout();
    for (let i = 0; i < 5; i++) { try { login('lager', 'x'); } catch (e) { } } TA_throws(() => login('lager', DEMO_PW), /gesperrt/);
    login('admin', DEMO_PW); unlockUser(S.users.find(u => u.login === 'lager').id); logout(); login('lager', DEMO_PW); logout(); } },
  { id: 'G05', grp: 'Grundlagen', name: 'Benutzer: Kennwortrichtlinie, letzter Administrator, Kennwortwechsel', req: 'Zugriffsschutz', run() {
    CUR = 'u_admin'; TA_throws(() => saveUser({ login: 'neu', name: 'Neu', roleId: 'qs', password: 'kurz' }), /Passwort/); saveUser({ login: 'neu', name: 'Neu', roleId: 'qs', password: 'Geheim123' });
    TA_throws(() => saveUser({ id: 'u_admin', name: 'A', roleId: 'qs', active: true }), /mindestens ein aktiver/); logout(); login('neu', 'Geheim123'); TA_ok(me().mustChange); changePw('Geheim123', 'Geheim456'); TA_ok(!me().mustChange); logout(); } },
  { id: 'G06', grp: 'Grundlagen', name: 'Sicherung: Export und Wiederherstellung ergeben denselben Bestand', req: 'Datensicherung', run() { CUR = 'u_admin'; const j = exportJSON(), n = S.gl.length, m = S.batches.length; importJSON(j); TA_eq(S.gl.length, n); TA_eq(S.batches.length, m); TA_ok(verifyAudit().ok); TA_integ(); } },
  /* Berechtigungen */
  { id: 'B01', grp: 'Berechtigungen', name: 'Lager darf keine Bestellung anlegen; Administrator darf nicht geschäftlich buchen', req: 'Rollen / Funktionstrennung', run() { CUR = 'u_lg'; TA_throws(() => savePO({}), /Keine Berechtigung/); CUR = 'u_admin'; TA_throws(() => postManual({ text: 'x', lines: [] }), /Keine Berechtigung/); } },
  { id: 'B02', grp: 'Berechtigungen', name: 'Rechtematrix: Konflikte werden erkannt, Rollenänderung wirkt', req: 'Rollen / Funktionstrennung', run() { CUR = 'u_admin'; TA_eq(sodConflicts(['po.edit', 'po.approve']).length, 1); const id = saveRole({ name: 'Test', perms: ['view.einkauf', 'po.edit'] }); saveRole({ id, name: 'Test', perms: ['view.einkauf'] }); TA_ok(!g('roles', id).perms.includes('po.edit')); } },
  { id: 'B03', grp: 'Berechtigungen', name: 'Vier-Augen-Prinzip bei Bestellfreigabe, E-Signatur Pflicht', req: 'Freigabe / E-Signatur (21 CFR 11)', run() {
    CUR = 'u_ek'; const v = S.partners.find(p => p.kind === 'K' && p.status === 'Freigegeben'), it = S.items.find(i => i.no === 'A-1001'); const id = savePO({ vendorId: v.id, lines: [{ itemId: it.id, qty: 20000, price: 3 }] }); submitPO(id); TA_eq(g('po', id).status, 'Zur Freigabe');
    as('u_gl', () => TA_throws(() => decidePO(id, 'ok', 'ok', 'falsch'), /E-Signatur/)); S.settings.fourEyes = true; as('u_ek', () => TA_throws(() => decidePO(id, 'ok', 'selbst', DEMO_PW), /./, 'Ersteller darf nicht selbst freigeben'));
    as('u_gl', () => decidePO(id, 'ok', 'geprüft', DEMO_PW)); TA_eq(g('po', id).status, 'Freigegeben'); } },
  /* Einkauf und Wareneingang */
  { id: 'E01', grp: 'Einkauf', name: 'Wareneingang: Überlieferung und Eingangskontrolle werden geprüft', req: 'Wareneingang / GDP', run() {
    const x = taPO(100); const l = x.po.lines[0]; CUR = 'u_lg';
    TA_throws(() => postGR({ poId: x.po.id, deliveryNote: 'X', sealOk: true, tempOk: true, lines: [{ poLineId: l.id, qty: 200, vendorLot: 'a', expiry: addDays(today(), 300) }] }), /Überlieferung/);
    TA_throws(() => postGR({ poId: x.po.id, deliveryNote: 'X', sealOk: false, tempOk: true, lines: [{ poLineId: l.id, qty: 1, vendorLot: 'a', expiry: addDays(today(), 300) }] }), /Eingangskontrolle/);
    const gr = taGR(x.po, 100, 'T-1'); const b = g('batches', g('gr', gr).lines[0].batchId); TA_eq(b.status, 'Quarantäne'); TA_eq(posOf(b)[0].loc, 'loc_ql', 'Wareneingang ins Quarantänelager'); TA_integ(); } },
  { id: 'E02', grp: 'Einkauf', name: 'Eingangsrechnung: Dublette und 3-Wege-Abgleich', req: 'Rechnungsprüfung', run() {
    const x = taPO(10), gr = taGR(x.po, 10), l = x.po.lines[0]; CUR = 'u_fb';
    const inv = { vendorId: x.v.id, vendorInvNo: 'DUP-1', lines: [{ poId: x.po.id, poLineId: l.id, qty: 1, price: l.price }] }; savePI(inv); TA_throws(() => savePI(inv), /Dublette/);
    TA_throws(() => savePI({ vendorId: x.v.id, vendorInvNo: 'X-OVER', lines: [{ poId: x.po.id, poLineId: l.id, qty: 50, price: l.price }] }), /./, 'mehr berechnet als geliefert'); } },
  { id: 'E03', grp: 'Einkauf', name: 'Preisabweichung führt zur Freigabe, danach Buchung', req: 'Rechnungsprüfung / Freigabe', run() {
    const x = taPO(10), gr = taGR(x.po, 10), l = x.po.lines[0]; CUR = 'u_fb'; const n = S.gl.length;
    const id = savePI({ vendorId: x.v.id, vendorInvNo: 'DEV-1', lines: [{ poId: x.po.id, poLineId: l.id, qty: 10, price: l.price * 1.5 }] }); TA_eq(g('pi', id).status, 'Zur Freigabe'); TA_eq(S.gl.length, n, 'noch keine Buchung');
    as('u_gl', () => decidePI(id, 'ok', 'Preiserhöhung akzeptiert', DEMO_PW)); TA_eq(g('pi', id).status, 'Gebucht'); TA_ok(S.gl.length > n); TA_integ(); } },
  { id: 'E04', grp: 'Einkauf', name: 'Wareneingang stornieren, Bestellung wieder offen', req: 'Korrekturprozesse', run() {
    const x = taPO(10), gr = taGR(x.po, 10); CUR = 'u_lg'; cancelMovement('gr', gr, 'Falsch geliefert'); TA_eq(g('gr', gr).status, 'Storniert'); TA_eq(g('po', x.po.id).lines[0].recv, 0); TA_eq(batchState(g('batches', g('gr', gr).lines[0].batchId)), 'Storniert'); TA_integ(); } },
  { id: 'E05', grp: 'Einkauf', name: 'Rücklieferung erst nach Lieferantengutschrift', req: 'Korrekturprozesse', run() {
    const x = taPO(10), gr = taGR(x.po, 10), l = x.po.lines[0]; CUR = 'u_fb'; const pi = savePI({ vendorId: x.v.id, vendorInvNo: 'R-' + x.po.no, date: today(), lines: [{ poId: x.po.id, poLineId: l.id, qty: 10, price: 20.2 }] });
    CUR = 'u_lg'; TA_throws(() => postReturn({ kind: 'RL', docId: gr, reason: 'Mangel', lines: [{ idx: 0, qty: 4 }] }), /gutschrift/i);
    CUR = 'u_fb'; const cn = createCN({ kind: 'K', docId: pi, lines: [{ poLineId: l.id, qty: 4 }], reason: 'Mangel' }); TA_ok(Math.abs(g('cn', cn).gross - 4 * 20.2 * 1.19) < 0.02); TA_integ();
    CUR = 'u_lg'; postReturn({ kind: 'RL', docId: gr, reason: 'Mangel', lines: [{ idx: 0, qty: 4 }] }); TA_eq(g('batches', g('gr', gr).lines[0].batchId).qty, 6); TA_integ(); } },
  /* Qualität */
  { id: 'Q01', grp: 'Qualität', name: 'QS-Freigabe: Prüfpunkte, CoA und E-Signatur sind Pflicht', req: 'Chargenfreigabe (GMP/GDP)', run() {
    const x = taPO(10), gr = taGR(x.po, 10), b = g('batches', g('gr', gr).lines[0].batchId); CUR = 'u_qs';
    TA_throws(() => qcDecide(b.id, { decision: 'Freigegeben', coa: '', thc: 1, cbd: 1, checks: TA_QC, comment: 'x', sig: DEMO_PW, pw: DEMO_PW }), /./, 'CoA fehlt');
    TA_throws(() => qcDecide(b.id, { decision: 'Freigegeben', coa: 'C-1', thc: 1, cbd: 1, checks: { c1: true }, comment: 'x', sig: DEMO_PW, pw: DEMO_PW }), /./, 'Prüfpunkte fehlen');
    TA_throws(() => qcDecide(b.id, { decision: 'Freigegeben', coa: 'C-1', thc: 1, cbd: 1, checks: TA_QC, comment: 'x', sig: 'falsch', pw: 'falsch' }), /E-Signatur/); TA_eq(g('batches', b.id).status, 'Quarantäne'); } },
  { id: 'Q02', grp: 'Qualität', name: 'QS-Freigabe lagert automatisch ins Hauptlager um (Wert- und Mengenneutral)', req: 'Lagerorte / Chargenstatus', run() {
    const x = taPO(10), gr = taGR(x.po, 10), b = g('batches', g('gr', gr).lines[0].batchId); const ile0 = S.ile.length; CUR = 'u_qs';
    qcDecide(b.id, { decision: 'Freigegeben', coa: 'C-1', thc: 20, cbd: 1, checks: TA_QC, comment: 'ok', sig: DEMO_PW, pw: DEMO_PW }); TA_eq(posOf(g('batches', b.id))[0].loc, 'loc_hl'); TA_eq(S.ile.length - ile0, 2);
    TA_eq(S.ile.slice(-2).reduce((a, e) => a + e.qty, 0), 0); TA_eq(S.ile.slice(-2).reduce((a, e) => a + e.value, 0), 0); TA_integ(); } },
  { id: 'Q03', grp: 'Qualität', name: 'Teilfreigabe einer Charge', req: 'Chargenfreigabe (GMP/GDP)', run() {
    const x = taPO(10), gr = taGR(x.po, 10, 'TL1'), b = g('batches', g('gr', gr).lines[0].batchId); CUR = 'u_qs';
    qcDecide(b.id, { decision: 'Freigegeben', qty: 4, coa: 'C-T', thc: 1, cbd: 1, checks: TA_QC, comment: 'Teilmenge i.O.', pw: DEMO_PW }); const parts = S.batches.filter(y => y.parent === b.id);
    TA_eq(parts.length, 1); TA_eq(parts[0].qty, 4); TA_eq(parts[0].status, 'Freigegeben'); TA_eq(g('batches', b.id).qty, 6); TA_eq(g('batches', b.id).status, 'Quarantäne'); TA_integ(); } },
  { id: 'Q04', grp: 'Qualität', name: 'Vernichtung gesperrter Ware nur mit Zeugen und E-Signatur', req: 'Vernichtung (BtM/GMP)', run() {
    const x = taPO(10), gr = taGR(x.po, 10, 'V1'), b = g('batches', g('gr', gr).lines[0].batchId); CUR = 'u_qs'; qcDecide(b.id, { decision: 'Gesperrt', comment: 'OOS THC', sig: DEMO_PW, pw: DEMO_PW });
    TA_throws(() => destroyBatch(b.id, 10, 'OOS', '', DEMO_PW), /Zeuge/); destroyBatch(b.id, 10, 'OOS', 'Zeuge Müller', DEMO_PW); TA_eq(g('batches', b.id).qty, 0); TA_ok(S.audit.some(a => /vernichtet/i.test(a.action))); TA_integ(); } },
  { id: 'Q05', grp: 'Qualität', name: 'Bestandsliste: Summe = Lagerwert, FEFO-Reihenfolge, Statuslogik', req: 'Bestand / Chargenstatus', run() {
    const all = stockList({}), sm = stockSums(all); TA_eq(sm.value, stockValue()); TA_ok(all.length > 0); all.forEach(r => TA_ok(BATCH_STATES.includes(r.state), r.state));
    const byItem = {}; all.forEach(r => { (byItem[r.it.id] = byItem[r.it.id] || []).push(r); }); Object.values(byItem).forEach(a => { for (let i = 1; i < a.length; i++) TA_ok((a[i - 1].b.expiry || '9999') <= (a[i].b.expiry || '9999'), 'FEFO'); });
    const ex = S.batches.find(b => b.qty > 0 && b.expiry); ex.expiry = '2000-01-01'; TA_eq(batchState(ex), 'Abgelaufen'); TA_eq(stockList({ asOf: '1999-01-01' }).length, 0, 'Stichtag vor allen Bewegungen'); } },
  /* Verkauf */
  { id: 'V01', grp: 'Verkauf', name: 'Kundenauftrag → Kreditlimit-Freigabe → Lieferung → Rechnung → Zahlung', req: 'Order-to-Cash', run() {
    const so = S.so.find(s => s.status === 'Zur Freigabe'); TA_ok(so, 'Testauftrag vorhanden'); as('u_gl', () => decideSO(so.id, 'ok', 'Kunde zahlt zuverlässig', DEMO_PW));
    const l = so.lines[0], q = r3(l.qty), al = allocFEFO(l.itemId, q); TA_eq(al.short, 0); as('u_lg', () => { const id = postDN({ soId: so.id, lines: [{ soLineId: l.id, allocs: al.alloc }] }); TA_eq(g('dn', id).lines.length, al.alloc.length); });
    CUR = 'u_fb'; TA_throws(() => postSI({ soId: so.id, lines: [{ soLineId: l.id, qty: l.del + 1 }] }), /brechenbar/i); const id = postSI({ soId: so.id, lines: [{ soLineId: l.id, qty: l.del }] }), si = g('si', id);
    payDoc('D', id, si.gross / 2, today(), 'Teil'); TA_throws(() => payDoc('D', id, si.gross, today()), /übersteigt/); payDoc('D', id, r2(si.gross - g('si', id).paid), today(), 'Rest'); TA_eq(g('si', id).paid, si.gross); TA_integ(); } },
  { id: 'V02', grp: 'Verkauf', name: 'Lieferung nur aus QS-freigegebener Charge', req: 'Chargenfreigabe / Lieferung', run() { CUR = 'u_lg'; const so = S.so.find(s => s.status === 'Zur Freigabe'); TA_ok(so); TA_throws(() => postDN({ soId: so.id, lines: [] }), /nicht freigegeben/); } },
  { id: 'V03', grp: 'Verkauf', name: 'Reservierung: Chargenvorgabe, Verfügbarkeit, zweiter Auftrag wird abgewiesen', req: 'Verfügbarkeit / ATP', run() {
    const it = S.items.find(i => i.type === 'Fertigerzeugnis' && availBatches(i.id).reduce((a, b) => a + availQty(b), 0) >= 10); TA_ok(it); const bs = availBatches(it.id), b = bs[bs.length - 1], cust = S.partners.find(p => p.kind === 'D' && p.status === 'Freigegeben'); CUR = 'u_vt';
    TA_throws(() => saveSO({ customerId: cust.id, lines: [{ itemId: it.id, qty: availQty(b) + 1, price: 5, vat: 19, batchId: b.id }] }), /frei/); const q = Math.min(3, availQty(b)), res0 = soReservedBatch(b.id);
    const id = saveSO({ customerId: cust.id, lines: [{ itemId: it.id, qty: q, price: 5, vat: 19, batchId: b.id }] }); submitSO(id); TA_eq(g('so', id).status, 'Freigegeben'); TA_eq(soReservedBatch(b.id), res0 + q);
    TA_throws(() => saveSO({ customerId: cust.id, lines: [{ itemId: it.id, qty: availQty(b) - q + 1, price: 5, vat: 19, batchId: b.id }] }), /frei/, 'Doppelbelegung');
    const al = soAlloc(g('so', id).lines[0], q); TA_eq(al[0].batchId, b.id); CUR = 'u_lg'; const dn = postDN({ soId: id, lines: [{ soLineId: g('so', id).lines[0].id, allocs: al }] }); TA_eq(g('dn', dn).lines[0].batchId, b.id); } },
  { id: 'V04', grp: 'Verkauf', name: 'Skonto bei Zahlung, Zahlungsstorno nur durch Berechtigte', req: 'Debitoren', run() {
    const x = taSale(2, 100), si = g('si', x.si); CUR = 'u_fb'; TA_throws(() => payDoc('D', si.id, si.gross, today(), 'r', 10), /übersteigt/); const pid = payDoc('D', si.id, r2(si.gross - 10), today(), 'Skonto', 10); TA_eq(r2(si.gross - g('si', si.id).paid), 0); TA_integ();
    TA_throws(() => reversePay(pid, 'x'), /Berechtigung|Recht/i); CUR = 'u_gl'; reversePay(pid, 'Fehlbuchung'); TA_eq(r2(g('si', si.id).paid), 0); TA_throws(() => reversePay(pid, 'nochmal'), /bereits/); TA_integ(); } },
  { id: 'V05', grp: 'Verkauf', name: 'Gutschrift (teilweise), Erstattung und Rechnungsstorno', req: 'Korrekturprozesse', run() {
    const x = taSale(4, 50), si = g('si', x.si); CUR = 'u_fb'; TA_throws(() => createCN({ kind: 'D', docId: si.id, lines: [{ soLineId: si.lines[0].soLineId, qty: 5 }], reason: 'x' }), /übersteigt/);
    const c1 = createCN({ kind: 'D', docId: si.id, lines: [{ soLineId: si.lines[0].soLineId, qty: 1 }], reason: 'Preisnachlass' }); TA_eq(g('cn', c1).gross, r2(50 * 1.19)); TA_eq(g('so', x.so).lines[0].inv, 3); TA_integ();
    payDoc('D', si.id, r2(si.gross - g('si', si.id).paid), today(), 'voll'); const c2 = cancelDoc('D', si.id, 'Storno komplett'); TA_eq(g('cn', c2).lines[0].qty, 3); TA_ok(g('cn', c2).refundOpen > 0); refundCN(c2, today(), 'Rückzahlung'); TA_eq(g('cn', c2).refundOpen, 0); TA_eq(g('so', x.so).lines[0].inv, 0); TA_integ(); } },
  { id: 'V06', grp: 'Verkauf', name: 'Retoure erst nach Gutschrift, Rückware als neue Quarantäne-Charge', req: 'Retouren', run() {
    const x = taSale(3, 40), si = g('si', x.si), dn = g('dn', x.dn); CUR = 'u_lg'; TA_throws(() => postReturn({ kind: 'RT', docId: dn.id, reason: 'Beschädigt', lines: [{ idx: 0, qty: 1 }] }), /Gutschrift/);
    CUR = 'u_fb'; createCN({ kind: 'D', docId: si.id, full: true, reason: 'Rückgabe' }); CUR = 'u_lg'; const rid = postReturn({ kind: 'RT', docId: dn.id, reason: 'Beschädigt', lines: [{ idx: 0, qty: 2, locId: defLoc('recv').loc }] }); const nb = g('batches', g('ret', rid).lines[0].batchId);
    TA_eq(nb.status, 'Quarantäne'); TA_eq(nb.qty, 2); TA_throws(() => postReturn({ kind: 'RT', docId: dn.id, reason: 'x', lines: [{ idx: 0, qty: 2 }] }), /übersteigt/); TA_integ(); } },
  /* Finanzen */
  { id: 'F01', grp: 'Finanzen', name: 'Rollback: fehlerhafte Buchung hinterlässt keine Teilbuchung', req: 'Buchungslogik', run() { CUR = 'u_fb'; const n = S.gl.length, a = S.audit.length; try { postManual({ text: 'x', lines: [{ acc: '4900', d: 5 }, { acc: '1200', c: 4 }] }); } catch (e) { } TA_eq(S.gl.length, n); TA_eq(S.audit.length, a); } },
  { id: 'F02', grp: 'Finanzen', name: 'Manuelle Buchung: Sammelkonten gesperrt, Soll = Haben Pflicht', req: 'Buchungslogik', run() { CUR = 'u_fb'; TA_throws(() => postManual({ text: 'x', lines: [{ acc: '1400', d: 5 }, { acc: '8400', c: 5 }] }), /Abstimmkonto|Sammelkonto/); TA_throws(() => postManual({ text: 'x', lines: [{ acc: '4900', d: 5 }, { acc: '1200', c: 4 }] }), /./); } },
  { id: 'F03', grp: 'Finanzen', name: 'Datumsprüfungen und Periodensperre', req: 'Buchungslogik', run() {
    CUR = 'u_fb'; TA_throws(() => chkDate(addDays(today(), 1), null, 'Test'), /Zukunft/); TA_throws(() => chkDate('2020-01-01', '2020-02-01', 'Test'), /liegt vor/);
    S.settings.lockedUntil = today(); TA_throws(() => glPost(today(), 'x', [{ acc: '1200', d: 1, c: 0 }, { acc: '1400', d: 0, c: 1 }], 't'), /gesperrt/); } },
  { id: 'F04', grp: 'Finanzen', name: 'Bilanz ausgeglichen (Aktiva = Passiva + Erlöse − Aufwand)', req: 'Buchungslogik', run() { const b = balances(); let A_ = 0, P_ = 0, E = 0, X = 0; ACCOUNTS.forEach(a => { const v = accBal(a[0], b); if (a[2] === 'A') A_ += v; if (a[2] === 'P') P_ += v; if (a[2] === 'E') E += v; if (a[2] === 'X') X += v; }); TA_ok(Math.abs(A_ - (P_ + E - X)) < 0.005, 'Differenz ' + (A_ - (P_ + E - X))); } },
  { id: 'F05', grp: 'Finanzen', name: 'Kontenrahmen SKR03 und Buchungsmatrix: Kontoart wird geprüft', req: 'Kontenrahmen', run() {
    TA_eq(S.settings.coa, 'SKR03'); ['1200', '1400', '1600', '1576', '1776', '8400', '3400', '3970', '1780'].forEach(a => TA_ok(accOf(a), 'Konto ' + a)); CUR = 'u_fb';
    TA_throws(() => saveMatrix({ roles: { bank: '8400' } }), /Kontoart/); TA_throws(() => saveMatrix({ roles: { bank: '9999' } }), /existiert nicht/); TA_throws(() => saveAccount({ no: '8400', name: 'x', type: 'E' }), /SKR03-Standard/); } },
  { id: 'F06', grp: 'Finanzen', name: 'Umsatzsteuer-Voranmeldung: Zahllast = USt − Vorsteuer, keine Doppelverbuchung', req: 'Umsatzsteuer', run() {
    CUR = 'u_fb'; taSale(3, 20); const from = '2000-01-01', to = '2999-12-31', c = ustvaCalc(from, to); TA_eq(c.zahllast, r2(c.ust - c.vst)); TA_ok(c.ust > 0, 'Umsatzsteuer vorhanden');
    ustvaPost(from, to); taxCodes().forEach(t => { if (t.out) TA_eq(accBal(t.out), 0, t.out); if (t.inp) TA_eq(accBal(t.inp), 0, t.inp); }); TA_throws(() => ustvaPost(from, to), /bereits verbucht/); TA_eq(ustvaCalc(from, to).zahllast, c.zahllast); TA_integ(); } },
  { id: 'F07', grp: 'Finanzen', name: 'Bankabgleich: CSV-Import, Dublettenschutz, automatische Zuordnung', req: 'Bank / Debitoren', run() {
    CUR = 'u_fb'; const si = S.si.find(d => d.status === 'Gebucht' && r2(d.gross - d.paid) > 0.01); TA_ok(si); const open = r2(si.gross - si.paid), dt = today().split('-').reverse().join('.');
    const csv = 'Buchungstag;Betrag;Name;Verwendungszweck\n' + dt + ';' + String(open).replace('.', ',') + ';Kunde;Zahlung ' + si.no + '\n'; TA_eq(bankImport('t.csv', csv).n, 1); const again = bankImport('t.csv', csv); TA_eq(again.n, 0); TA_eq(again.dup, 1);
    const before = accBal(mx('bank')); TA_ok(bankAuto().n >= 1); TA_eq(r2(accBal(mx('bank')) - before), open); TA_eq(g('si', si.id).paid, si.gross); TA_integ(); } },
  { id: 'F08', grp: 'Finanzen', name: 'Inventur: Differenzbuchung mit Vier-Augen-Prinzip und E-Signatur', req: 'Inventur', run() {
    CUR = 'u_lg'; const id = startCount({ name: 'Test', blind: true }), c = g('invc', id); const la = c.lines[0], vals = c.lines.map(l => ({ id: l.id, cnt: l.sys })); vals[0].cnt = r3(la.sys - 1); saveCount(id, vals, true); TA_eq(g('invc', id).status, 'Gezählt');
    TA_throws(() => postCount(id, DEMO_PW), /Keine Berechtigung/); S.settings.fourEyes = true; g('invc', id).countedBy = 'u_qs'; as('u_qs', () => TA_throws(() => postCount(id, DEMO_PW), /Vier-Augen/)); g('invc', id).countedBy = 'u_lg';
    const glN = S.gl.length; as('u_qs', () => postCount(id, DEMO_PW)); TA_eq(g('invc', id).status, 'Gebucht'); TA_ok(S.gl.length > glN); TA_ok(S.ile.some(e => e.type === 'Inventurdifferenz')); TA_integ(); } },
  { id: 'F09', grp: 'Finanzen', name: 'Anlagen: lineare Abschreibung monatsgenau, keine Doppelbuchung, GWG, Abgang', req: 'Anlagenbuchhaltung', run() {
    CUR = 'u_fb'; const d0 = today().slice(0, 7) + '-01', id = saveAsset({ name: 'Laborwaage', cost: 1200, cls: '0480', acqDate: d0, life: 5, vat: 19 }); TA_eq(accBal('0480'), 1200); const per = today().slice(0, 7);
    TA_eq(afaRun(per), 20); TA_throws(() => afaRun(per), /bereits gebucht/); TA_throws(() => afaRun('2999-01'), /zukünftigen/); const gid = saveAsset({ name: 'Tacker', cost: 150, cls: '0480', acqDate: d0, method: 'gwg' }); TA_eq(g('assets', gid).status, 'abgeschrieben');
    disposeAsset(id, today(), 'Defekt'); TA_eq(accBal(mx('assetloss')), 1180); TA_integ(); } },
  { id: 'F10', grp: 'Finanzen', name: 'Mahnwesen: Stufen, Zinsen, Mahnsperre', req: 'Mahnwesen', run() {
    CUR = 'u_admin'; saveDunCfg({ levels: [{ name: 'Erinnerung', days: 7, fee: 0 }, { name: '1. Mahnung', days: 21, fee: 5 }, { name: '2. Mahnung', days: 35, fee: 10 }], interest: 9 }); CUR = 'u_fb'; const far = addDays(today(), 400), P = dunProposal(far); TA_ok(P.length > 0); const x = P[0]; TA_ok(x.interest > 0);
    const id = createDun({ customerId: x.customerId, level: x.level, docIds: x.docs.map(d => d.docId), date: far }), m = g('dun', id); TA_eq(m.total, r2(m.open + m.fee + m.interest));
    const doc = S.si.find(d => d.status === 'Gebucht' && r2(d.gross - d.paid) > 0); TA_throws(() => holdDun(doc.id, true, ''), /Grund/); holdDun(doc.id, true, 'Reklamation'); TA_ok(!dunProposal(far).some(p => p.docs.some(d => d.docId === doc.id))); } },
  { id: 'F11', grp: 'Schnittstellen', name: 'DATEV-Export: Kopfzeile, Betragsformat, Buchungspaare ausgeglichen', req: 'Schnittstellen', run() {
    CUR = 'u_fb'; const e = datevExport({ from: '2000-01-01', to: '2999-12-31', berater: '29098', mandant: '55003' }), L = e.text.split('\r\n'); TA_ok(L[0].startsWith('"EXTF";700;21;"Buchungsstapel";12;')); TA_eq(L.length - 3, e.n); TA_ok(e.n > 0);
    L.slice(2, -1).map(x => x.split(';')).forEach(r => TA_ok(/^\d+,\d{2}$/.test(r[0]), r[0])); const pairs = glPairs(S.gl); TA_eq(r2(pairs.reduce((a, p) => a + p.v, 0)), r2(S.gl.reduce((a, x) => a + x.d, 0))); } },
  { id: 'F12', grp: 'Schnittstellen', name: 'Webhooks: nur https, Ereignis landet im Ausgang', req: 'Schnittstellen', run() {
    CUR = 'u_admin'; TA_throws(() => saveHook({ name: 'x', url: 'http://a.de', events: ['si.posted'] }), /https/); saveHook({ name: 'Test', url: 'https://example.org/hook', events: ['pay.posted'], secret: 's' }); const n = S.outbox.length;
    CUR = 'u_fb'; const d = S.pi.find(x => x.status === 'Gebucht' && r2(x.gross - x.paid) > 0.01); TA_ok(d); payDoc('K', d.id, 0.01, today(), 'Hook'); TA_eq(S.outbox.length, n + 1); TA_eq(S.outbox[S.outbox.length - 1].event, 'pay.posted'); } },
  /* Stammdaten und Import */
  { id: 'S01', grp: 'Stammdaten', name: 'Rapid Start: Vorschau ändert nichts, Übernahme atomar, Rechte', req: 'Stapelimport', run() {
    CUR = 'u_vt'; TA_throws(() => rsRun('items', [{ name: 'x' }], {}), /Keine Berechtigung/); CUR = 'u_ek'; const n0 = S.items.length, rows = [{ no: '', name: 'Import-Blüte A', type: 'Rohware', uom: 'g', price: '5,5' }, { no: '', name: 'Import-Blüte B', type: 'Unsinn' }];
    const pre = rsRun('items', rows, {}); TA_eq(S.items.length, n0, 'Vorschau'); TA_eq(pre.errors, 1); TA_eq(pre.created, 1); const refused = rsRun('items', rows, { commit: true }); TA_eq(refused.committed, false); TA_eq(S.items.length, n0, 'atomar');
    TA_eq(rsRun('items', rows, { commit: true, skipErrors: true }).committed, true); TA_eq(S.items.length, n0 + 1); TA_ok(S.audit.some(e => e.action === 'Stapelimport')); TA_ok(verifyAudit().ok); TA_integ(); } },
  { id: 'S02', grp: 'Stammdaten', name: 'Anfangsbestand-Import: Eröffnungsbuchung, E-Signatur, Doppelimport erkannt', req: 'Stapelimport / Migration', run() {
    CUR = 'u_lg'; saveLoc({ no: 'kl1', name: 'Kühllager 1', type: 'Lager', avail: false }); const rows = [{ itemNo: 'A-1001', vendorLot: 'ALT-001', qty: '1000', value: '2.800,00', expiry: '2031-12-31', status: 'Quarantäne', locNo: 'KL1', origin: 'pt' }];
    CUR = 'u_fb'; const gl0 = S.gl.length, b0 = S.batches.length; TA_throws(() => rsRun('opening', rows, { commit: true, date: today(), pw: 'falsch' }), /E-Signatur/); TA_eq(S.gl.length, gl0);
    const d = rsRun('opening', rows, { commit: true, date: today(), pw: DEMO_PW, fileName: 'x.csv' }); TA_eq(d.committed, true); TA_eq(S.batches.length, b0 + 1); TA_eq(accBal('9000'), 2800); TA_eq(rsRun('opening', rows, { date: today() }).errors, 1, 'Doppelimport'); TA_integ(); } },
  { id: 'S03', grp: 'Stammdaten', name: 'Leerstart ohne Beispieldaten; Wareneingang erst nach Anlage eines Lagerorts', req: 'Inbetriebnahme', run() {
    S = blank(false); CUR = 'u_admin'; TA_eq(S.locations.length, 0); TA_eq(S.items.length + S.partners.length + S.batches.length, 0); TA_eq(S.users.length, 1); TA_throws(() => chkLoc('', '', 'Wareneingang'), /noch keine Lagerorte angelegt/); } },
  { id: 'S04', grp: 'Stammdaten', name: 'Umlagerung: Lagerplätze, Rechte, nur freigegebene Ware in lieferfähige Orte', req: 'Lagerorte', run() {
    CUR = 'u_lg'; TA_eq(saveBinSeries({ locId: 'loc_hl', prefix: 'T-', from: 1, to: 3, width: 2 }), 3); const bf = S.batches.find(b => b.status === 'Freigegeben' && b.qty > 10), a1 = S.bins.find(x => x.no === 'T-01').id, tot = bf.qty, val = bf.value;
    CUR = 'u_vt'; TA_throws(() => postTransfer({ lines: [{ batchId: bf.id, qty: 1, fromLoc: 'loc_hl', toLoc: 'loc_hl', toBin: a1 }] }), /Keine Berechtigung/); CUR = 'u_lg';
    postTransfer({ reason: 'Test', lines: [{ batchId: bf.id, qty: 5, fromLoc: 'loc_hl', fromBin: '', toLoc: 'loc_hl', toBin: a1 }] }); const b2 = g('batches', bf.id); TA_eq(b2.qty, tot, 'Menge unverändert'); TA_eq(b2.value, val, 'Wert unverändert'); TA_eq(posOf(b2).length, 2); TA_integ(); } },
  { id: 'M01', grp: 'Stammdatentabellen', name: 'Einheiten-Tabelle: anlegen, UN/ECE-Code, verwendeter Code nicht änderbar/löschbar', req: 'Artikelkarte / Tabellen', run() {
    CUR = 'u_admin'; const id = saveMD('uoms', { code: 'TFl', name: 'Testflasche', unece: 'XBO', dec: 0 }); TA_eq(uneceOf('tfl'), 'XBO'); TA_throws(() => saveMD('uoms', { code: 'tfl', name: 'doppelt', unece: 'XBO' }), /existiert bereits/);
    const g_ = mdGet('uoms', 'g'); TA_ok(mdRefs('uoms', 'g') > 0, 'Einheit g wird verwendet'); TA_throws(() => deleteMD('uoms', g_.id), /verwendet/); TA_throws(() => saveMD('uoms', { id: g_.id, code: 'gx', name: g_.name, unece: g_.unece }), /verwendet/);
    deleteMD('uoms', id); TA_ok(!mdGet('uoms', 'TFl')); TA_ok(verifyAudit().ok); TA_integ(); } },
  { id: 'M02', grp: 'Stammdatentabellen', name: 'Artikelkarte: Referenzen, GTIN-/PZN-Prüfziffer, alternative Einheiten, Spezifikation', req: 'Artikelkarte', run() {
    CUR = 'u_ek'; saveMD('itemCats', { code: 'TK', name: 'Testkategorie' }); const b = { type: 'Rohware', name: 'Tabellenartikel', uom: 'g', vat: 19 };
    TA_throws(() => saveItem(Object.assign({}, b, { cat: 'NIX' })), /existiert nicht/); TA_throws(() => saveItem(Object.assign({}, b, { gtin: '4006381333932' })), /GTIN/); TA_throws(() => saveItem(Object.assign({}, b, { pzn: '02567019' })), /PZN/);
    TA_throws(() => saveItem(Object.assign({}, b, { units: [{ uom: 'kg', qty: 0 }] })), /größer 0/);
    const id = saveItem(Object.assign({}, b, { cat: 'tk', gtin: '4006381333931', pzn: '02567018', units: [{ uom: 'kg', qty: 1000 }], thcMin: 18, thcMax: 24 })); const it = g('items', id); TA_eq(it.cat, 'TK'); TA_eq(uomConv(it, 2, 'kg', 'g'), 2000); TA_eq(specCheck(it, 25, 0).length, 1); TA_ok(verifyAudit().ok); TA_integ(); } },
  { id: 'M03', grp: 'Stammdatentabellen', name: 'QS-Freigabe: Messwert außerhalb der Artikelspezifikation wird abgelehnt', req: 'Chargenfreigabe', run() {
    const x = taPO(10), gr = taGR(x.po, 10, 'M03-1'); CUR = 'u_ek'; const it = x.it; saveItem(Object.assign({}, it, { id: it.id, thcMin: 18, thcMax: 22, cbdMin: '', cbdMax: '' })); const b = g('batches', g('gr', gr).lines[0].batchId);
    TA_ok(b, 'Quarantäne-Charge vorhanden'); CUR = 'u_qs'; const base = { decision: 'Freigegeben', coa: 'CoA-T1', comment: 'Test', checks: { c1: 1, c2: 1, c3: 1, c4: 1, c5: 1 }, pw: DEMO_PW };
    TA_throws(() => qcDecide(b.id, Object.assign({}, base, { thc: 30, cbd: 0.5 })), /Spezifikation/); TA_eq(g('batches', b.id).status, 'Quarantäne'); qcDecide(b.id, Object.assign({}, base, { thc: 20, cbd: 0.5 })); TA_eq(g('batches', b.id).status, 'Freigegeben'); TA_ok(verifyAudit().ok); TA_integ(); } },
  { id: 'M04', grp: 'Stammdatentabellen', name: 'Partnerkarte: Land/Zahlungsbedingung aus Tabellen, IBAN-Prüfung, Bankverbindungen, E-Rechnungs-Code', req: 'Partnerkarte', run() {
    CUR = 'u_ek'; const b = { kind: 'D', name: 'Tabellenkunde', country: 'DE' };
    TA_throws(() => savePartner(Object.assign({}, b, { country: 'XX' })), /existiert nicht/); TA_throws(() => savePartner(Object.assign({}, b, { banks: [{ iban: 'DE00 0000 0000 0000 0000 00' }] })), /IBAN/);
    CUR = 'u_admin'; saveMD('payTerms', { code: 'T30', name: '30 Tage', days: 30 }); CUR = 'u_ek'; const id = savePartner(Object.assign({}, b, { payTerm: 't30', payMeans: 'LASTSCHRIFT', banks: [{ iban: 'DE89 3704 0044 0532 0130 00', def: true }] })); const p = g('partners', id);
    TA_eq(p.terms, 30); TA_eq(p.iban, 'DE89370400440532013000'); TA_eq(payMeansOf('LASTSCHRIFT').unece, '59'); TA_ok(isEUCountry('FR') && !isEUCountry('CH')); TA_ok(verifyAudit().ok); TA_integ(); } },
];
const TA_GROUPS = [...new Set(TA_TESTS.map(t => t.grp))];

/* ---------- Ausführung ---------- */
async function taRun(ids, onProg) {
  if (typeof SANDBOX !== 'undefined' && SANDBOX) throw new Error('Es läuft bereits ein Testlauf.');
  const list = TA_TESTS.filter(t => !ids || ids.includes(t.id)), realS = S, realCUR = CUR, realBulk = TX_BULK, res = [], t0 = Date.now(), tm = typeof performance !== 'undefined' ? () => performance.now() : () => Date.now();
  SANDBOX = true;
  try {
    for (const t of list) {
      const s0 = tm(); let st = 'ok', msg = '';
      try { taFresh(); await t.run(); } catch (e) { st = 'fail'; msg = String(e && e.message || e); }
      res.push({ id: t.id, grp: t.grp, name: t.name, req: t.req, st, msg, ms: Math.round(tm() - s0) }); if (onProg) onProg(res.length, list.length, res[res.length - 1]);
    }
  } finally { SANDBOX = false; S = realS; CUR = realCUR; TX_BULK = realBulk; }
  return { start: new Date(t0).toISOString(), ms: Date.now() - t0, version: APP_VERSION, results: res, pass: res.filter(r => r.st === 'ok').length, fail: res.filter(r => r.st !== 'ok').length };
}
/* Systemprüfung am echten Datenbestand (nur lesend) */
function taSystemCheck() {
  const out = [], add = (name, ok, v) => out.push({ name, ok, v: v || '' });
  const a = verifyAudit(); add('Audit-Kette (Hashkette über alle Einträge)', a.ok, a.ok ? a.n + ' Einträge' : 'Bruch bei Eintrag ' + a.seq);
  integrity().forEach(c => add('Integrität: ' + c.n, c.ok, c.v));
  const b = balances(); let A_ = 0, P_ = 0, E = 0, X = 0; ACCOUNTS.forEach(k => { const v = accBal(k[0], b); if (k[2] === 'A') A_ += v; if (k[2] === 'P') P_ += v; if (k[2] === 'E') E += v; if (k[2] === 'X') X += v; });
  add('Bilanz ausgeglichen (Aktiva = Passiva + Erlöse − Aufwand)', Math.abs(A_ - (P_ + E - X)) < 0.005, 'Differenz ' + r2(A_ - (P_ + E - X)));
  add('Soll = Haben im Hauptbuch', Math.abs(S.gl.reduce((s, x) => s + x.d - x.c, 0)) < 0.005, S.gl.length + ' Buchungszeilen');
  add('Kontenrahmen SKR03 hinterlegt', S.settings.coa === 'SKR03', S.settings.coa || '');
  add('Bestandswert = Summe der Bestandskonten', r2(stockValue()) === r2(invAccs().reduce((s, k) => s + accBal(k), 0)), 'Lager ' + r2(stockValue()));
  return out;
}
function taReportHtml(run, who) {
  const e = esc, rows = run.results.map(r => `<tr><td>${e(r.id)}</td><td>${e(r.grp)}</td><td>${e(r.name)}</td><td>${e(r.req)}</td><td style="color:${r.st === 'ok' ? '#0a7a3a' : '#b00020'};font-weight:700">${r.st === 'ok' ? 'bestanden' : 'FEHLER'}</td><td>${e(r.msg)}</td></tr>`).join('');
  const hash = sha256(JSON.stringify(run.results.map(r => [r.id, r.st, r.msg])));
  return `<!doctype html><html lang="de"><meta charset="utf-8"><title>Prüfbericht Testautomation</title><style>body{font:13px Arial,sans-serif;margin:24px;color:#111}h1{font-size:20px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #bbb;padding:4px 6px;text-align:left;vertical-align:top}th{background:#eee}.k{margin:12px 0}</style>
<h1>Phytops ERP – Prüfbericht Testautomation</h1><div class="k">Programmversion: <b>${e(run.version)}</b> · Start: ${e(run.start)} · Dauer: ${run.ms} ms · Ausgeführt von: ${e(who)}<br>Ergebnis: <b>${run.pass} bestanden, ${run.fail} fehlgeschlagen</b> von ${run.results.length} · Gesamtergebnis: <b>${run.fail ? 'NICHT BESTANDEN' : 'BESTANDEN'}</b><br>Prüfsumme der Ergebnisse (SHA-256): <code>${hash}</code></div>
<table><thead><tr><th>Nr.</th><th>Bereich</th><th>Prüfschritt</th><th>Anforderung</th><th>Ergebnis</th><th>Meldung</th></tr></thead><tbody>${rows}</tbody></table>
<p>Die Tests laufen in einer abgetrennten Testumgebung mit eigenen Testdaten; der echte Datenbestand wird nicht verändert. Dieser Bericht ersetzt keine formale Validierung (IQ/OQ/PQ), er dient als Nachweis der automatisierten Prüfung.</p>
<p>Datum: ______________ Prüfer: ______________ Unterschrift: ______________</p></html>`;
}

/* ---------- Oberfläche ---------- */
if (typeof document !== 'undefined' && typeof NAV !== 'undefined') {
  (function () { NAV.find(x => x[0] === 'Kontrolle')[1].push(['testauto', 'Testautomation', '✔']); PAGEPERM.testauto = 'admin.settings'; })();
  const T = UI.ta = UI.ta || { sel: null, run: null, busy: false, prog: '', sys: null, filter: '' };
  PAGES.testauto = () => {
    if (!T.sel) T.sel = TA_TESTS.reduce((o, t) => (o[t.id] = true, o), {});
    const hist = (S.testRuns || []).slice().reverse();
    let h = `<div class="ph"><h2>Testautomation</h2><div class="pa">${btn(T.busy ? 'Läuft …' : '▶ Ausgewählte Tests ausführen', 'A.taRun()', '', 'admin.settings')}${T.run ? btn('Prüfbericht (Druck/PDF)', 'A.taReport()', 'ghost') : ''}${T.run ? btn('Ergebnis (CSV)', 'A.taCsv()', 'ghost') : ''}</div></div>
    <div class="muted small" style="margin-bottom:10px">Jeder Test erzeugt eigene Testdaten in einer abgetrennten Testumgebung. <b>Ihr echter Datenbestand wird nicht gelesen, verändert oder gespeichert.</b> Der Lauf dauert wenige Sekunden. Das Ergebnis wird protokolliert (Audit Trail).</div>`;
    h += `<div id="taProg" class="card" ${T.busy || T.prog ? '' : 'style="display:none"'}>${esc(T.prog)}</div>`;
    if (T.run) { const r = T.run; h += `<div class="card"><h3>Letzter Lauf: ${r.fail ? '<span class="neg">NICHT BESTANDEN</span>' : '<span style="color:#38d27a">BESTANDEN</span>'}</h3>${kv([['Ergebnis', r.pass + ' bestanden / ' + r.fail + ' fehlgeschlagen'], ['Dauer', (r.ms / 1000).toFixed(1) + ' s'], ['Version', r.version], ['Start', r.start.replace('T', ' ').slice(0, 19)]])}</div>`; }
    h += `<div class="card"><h3>Prüfumfang</h3><div class="pa"><button class="btn ghost" onclick="A.taAll(true)">Alle</button><button class="btn ghost" onclick="A.taAll(false)">Keine</button>${TA_GROUPS.map(g_ => `<button class="btn ghost" onclick="A.taGrp('${esc(g_)}')">${esc(g_)}</button>`).join('')}</div>`;
    const rmap = {}; if (T.run) T.run.results.forEach(r => rmap[r.id] = r);
    h += tb([['', t => `<input type="checkbox" ${T.sel[t.id] ? 'checked' : ''} onchange="A.taSel('${t.id}',this.checked)">`], ['Nr.', t => t.id], ['Bereich', t => esc(t.grp)], ['Prüfschritt', t => esc(t.name)], ['Anforderung', t => esc(t.req)],
      ['Ergebnis', t => { const r = rmap[t.id]; return r ? (r.st === 'ok' ? '<span class="pill ok">bestanden</span>' : `<span class="pill bad">Fehler</span><div class="small neg">${esc(r.msg)}</div>`) : muted('–'); }], ['ms', t => rmap[t.id] ? rmap[t.id].ms : '', 'r']], TA_TESTS);
    h += `</div>`;
    h += `<div class="card"><h3>Systemprüfung am echten Datenbestand (nur lesend)</h3><div class="pa">${btn('Jetzt prüfen', 'A.taSys()', 'ghost', 'admin.settings')}</div>`;
    if (T.sys) h += tb([['Prüfung', c => esc(c.name)], ['Ergebnis', c => c.ok ? '<span class="pill ok">ok</span>' : '<span class="pill bad">Fehler</span>'], ['Detail', c => esc(c.v)]], T.sys);
    h += `</div>`;
    if (hist.length) h += `<div class="card"><h3>Protokoll früherer Läufe</h3>${tb([['Zeitpunkt', x => x.at.replace('T', ' ').slice(0, 19)], ['Version', x => esc(x.version)], ['Benutzer', x => esc(x.user)], ['Bestanden', x => x.pass, 'r'], ['Fehler', x => x.fail, 'r'], ['Prüfsumme', x => '<code>' + x.hash.slice(0, 12) + '…</code>']], hist.slice(0, 20))}</div>`;
    return h;
  };
  Object.assign(A, {
    taSel(id, v) { T.sel[id] = v; }, taAll(v) { TA_TESTS.forEach(t => T.sel[t.id] = v); render(); }, taGrp(g_) { TA_TESTS.forEach(t => { if (t.grp === g_) T.sel[t.id] = !T.sel[t.id]; }); render(); },
    taSys() { try { need('admin.settings'); T.sys = taSystemCheck(); render(); } catch (e) { toast(e.message, 'err'); } },
    taRun() {
      try { need('admin.settings'); } catch (e) { return toast(e.message, 'err'); } if (T.busy) return;
      const ids = TA_TESTS.filter(t => T.sel[t.id]).map(t => t.id); if (!ids.length) return toast('Bitte mindestens einen Test auswählen.', 'err');
      T.busy = true; T.prog = 'Testlauf startet …'; render();
      setTimeout(async () => {
        let run, err = '';
        try { run = await taRun(ids); } catch (e) { err = e.message; }
        T.busy = false; T.prog = '';
        if (run) {
          T.run = run; const user = me().login;
          try { tx(() => { S.testRuns = S.testRuns || []; const hash = sha256(JSON.stringify(run.results.map(r => [r.id, r.st, r.msg]))); S.testRuns.push({ at: run.start, version: run.version, user, pass: run.pass, fail: run.fail, n: run.results.length, hash }); if (S.testRuns.length > 100) S.testRuns.shift(); audit('Testlauf', 'Testautomation', run.version, run.pass + ' bestanden, ' + run.fail + ' fehlgeschlagen (' + run.results.length + ' Tests)'); }); } catch (e) { err = e.message; }
        }
        render(); if (err) toast(err, 'err'); else if (run) toast(run.fail ? run.fail + ' Test(s) fehlgeschlagen' : 'Alle ' + run.pass + ' Tests bestanden', run.fail ? 'err' : undefined);
      }, 60);
    },
    taReport() { if (!T.run) return; const w = window.open('', '_blank'); if (!w) return toast('Pop-up wurde blockiert. Bitte erlauben.', 'err'); w.document.write(taReportHtml(T.run, me().name + ' (' + me().login + ')')); w.document.close(); setTimeout(() => w.print(), 300); },
    taCsv() { if (!T.run) return; dlFile('Testautomation_' + T.run.start.slice(0, 10) + '.csv', csvOf(['Nr', 'Bereich', 'Prüfschritt', 'Anforderung', 'Ergebnis', 'Meldung', 'ms'], T.run.results.map(r => [r.id, r.grp, r.name, r.req, r.st === 'ok' ? 'bestanden' : 'FEHLER', r.msg, r.ms])), 'text/csv'); },
  });
}

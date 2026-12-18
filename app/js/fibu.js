/* Phytops ERP – erweiterte Buchhaltung und Lager (ab Version 1.7.0)
   Buchungsmatrix/Kontenplan, Kostenstellen, USt-Voranmeldung, Inventur, Anlagenbuchhaltung, Mahnwesen, Bankabgleich, DATEV-/CSV-/JSON-Export */

/* ---------- Kontenplan und Buchungsmatrix ---------- */
const accUsed = no => S.gl.some(x => x.acc === no);
const accType = no => (accOf(no) || [])[2];
function saveAccount(f) {
  return tx(() => {
    need('acc.edit'); const no = String(f.no || '').trim(), name = String(f.name || '').trim(), type = f.type;
    if (!/^\d{4}$/.test(no)) throw new Error('Kontonummer: vierstellig (SKR03).'); if (!name) throw new Error('Kontobezeichnung fehlt.'); if (!['A', 'P', 'E', 'X'].includes(type)) throw new Error('Kontoart ungültig.');
    const ex = S.settings.accExtra.find(a => a.no === no);
    if (!ex && SKR03.some(a => a[0] === no)) throw new Error('Konto ' + no + ' gehört zum SKR03-Standard und kann nicht überschrieben werden.');
    if (ex) { if (accUsed(no) && ex.type !== type) throw new Error('Die Kontoart kann nicht geändert werden, solange auf ' + no + ' gebucht wurde.'); const old = ex.name; ex.name = name; ex.type = type; audit('Konto geändert', 'Konto', no, old + ' → ' + name); }
    else { S.settings.accExtra.push({ no, name, type }); audit('Konto angelegt', 'Konto', no, name + ' (' + type + ')'); }
    rebuildAcc(); return no;
  });
}
function deleteAccount(no) {
  return tx(() => {
    need('acc.edit'); const i = S.settings.accExtra.findIndex(a => a.no === no); if (i < 0) throw new Error('Nur eigene Konten können gelöscht werden.'); if (accUsed(no)) throw new Error('Auf Konto ' + no + ' wurde gebucht – Löschen nicht möglich.');
    if (matrixAccs().includes(no)) throw new Error('Konto ' + no + ' ist in der Buchungsmatrix hinterlegt.'); S.settings.accExtra.splice(i, 1); rebuildAcc(); audit('Konto gelöscht', 'Konto', no, '');
  });
}
function matrixAccs() {
  const a = MX_ROLES.map(r => mx(r[0])); TYPES.forEach(t => { a.push(mxItem(t).inv, mxItem(t).cogs); }); taxCodes().forEach(c => a.push(c.rev, c.out, c.inp, c.skG, c.skR)); return a.filter(Boolean);
}
const MX_TAX_COLS = [['rev', 'Erlöskonto', 'E'], ['out', 'Umsatzsteuerkonto', 'P'], ['inp', 'Vorsteuerkonto', 'A'], ['skG', 'Gewährte Skonti', 'E'], ['skR', 'Erhaltene Skonti', 'X']];
function saveMatrix(f) {
  return tx(() => {
    need('acc.edit'); const ch = [], roles = {}, items = {}, tax = [];
    const chk = (no, types, what, req) => { no = String(no || '').trim(); if (!no) { if (req) throw new Error(what + ': Konto fehlt.'); return ''; } const t = accType(no); if (!t) throw new Error(what + ': Konto ' + no + ' existiert nicht.'); if (!types.includes(t)) throw new Error(what + ': Konto ' + no + ' hat die Kontoart ' + t + ' (erwartet ' + types.join('/') + ').'); return no; };
    MX_ROLES.forEach(([k, label, ty]) => { const no = chk((f.roles || {})[k] || mx(k), ty === 'A' ? ['A'] : ty === 'P' ? ['P'] : ty === 'E' ? ['E', 'X'] : ['X', 'E'], label, true); roles[k] = no; if (no !== mx(k)) ch.push({ f: label, old: mx(k), new: no }); });
    TYPES.forEach(t => { const x = (f.items || {})[t] || mxItem(t); const inv = chk(x.inv, ['A'], 'Bestandskonto ' + t, true), cogs = chk(x.cogs, ['X', 'E'], 'Wareneinsatzkonto ' + t, true); items[t] = { inv, cogs }; const o = mxItem(t); if (o.inv !== inv) ch.push({ f: 'Bestand ' + t, old: o.inv, new: inv }); if (o.cogs !== cogs) ch.push({ f: 'Wareneinsatz ' + t, old: o.cogs, new: cogs }); });
    (f.tax || taxCodes()).forEach(c => { const rate = +c.rate; if (!(rate >= 0 && rate <= 100)) throw new Error('Steuersatz ungültig.'); if (tax.some(x => x.rate === rate)) throw new Error('Steuersatz ' + rate + ' % ist doppelt.'); const z = { rate }; MX_TAX_COLS.forEach(([k, l, ty]) => { z[k] = chk(c[k], ty === 'P' ? ['P'] : ty === 'A' ? ['A'] : ['E', 'X'], l + ' (' + rate + ' %)', rate > 0 || k === 'rev' || k === 'skG' || k === 'skR'); }); tax.push(z); });
    if (!tax.some(x => x.rate === +S.settings.vatStd)) throw new Error('Der Standardsteuersatz ' + S.settings.vatStd + ' % muss in den Steuerschlüsseln enthalten sein.');
    /* Sammelkonten dürfen nicht mehr umgestellt werden, sobald darauf gebucht wurde */
    const locked = [['ar', 'Debitorenkonto'], ['ap', 'Kreditorenkonto'], ['grir', 'Wareneingang nicht fakturiert']]; locked.forEach(([k, l]) => { if (roles[k] !== mx(k) && accUsed(mx(k))) throw new Error(l + ' kann nicht umgestellt werden – auf ' + mx(k) + ' wurde bereits gebucht.'); });
    TYPES.forEach(t => { if (items[t].inv !== mxItem(t).inv && accUsed(mxItem(t).inv)) throw new Error('Bestandskonto ' + t + ' kann nicht umgestellt werden – auf ' + mxItem(t).inv + ' wurde bereits gebucht.'); });
    taxCodes().forEach(o => { const n = tax.find(x => x.rate === +o.rate); if (n) MX_TAX_COLS.forEach(([k, l]) => { if (n[k] !== o[k]) ch.push({ f: l + ' ' + o.rate + ' %', old: o[k], new: n[k] }); }); else if (accUsed(o.rev) || accUsed(o.out)) throw new Error('Steuerschlüssel ' + o.rate + ' % kann nicht entfernt werden – es wurde damit gebucht.'); });
    S.settings.matrix = roles; S.settings.matrixItem = items; S.settings.taxCodes = tax;
    audit('Buchungsmatrix geändert', 'System', 'Buchungsmatrix', ch.length ? ch.map(c => c.f + ': ' + c.old + ' → ' + c.new).join('; ') : 'keine Änderung', ch); return ch.length;
  });
}
/* Buchungsmatrix als Tabelle: Vorgang → Soll / Haben (mit den aktuell hinterlegten Konten) */
function matrixTable() {
  const T = (r, t) => taxCode(S.settings.vatStd)[t], it = t => mxItem(t), ac = k => mx(k), L = (a) => a;
  return [
    ['Wareneingang', 'Bestand (je Artikelart)', ac('grir'), 'Wareneingang nicht fakturiert; Ware kommt in Quarantäne'],
    ['Eingangsrechnung', ac('grir') + ' · ' + ac('ppv') + ' (Differenz) · ' + ac('freight') + ' (Fracht) · Vorsteuer je Steuersatz (' + taxCodes().filter(c => c.inp).map(c => c.inp).join('/') + ')', ac('ap'), '3-Wege-Abgleich Bestellung / Wareneingang / Rechnung'],
    ['Zahlung an Lieferanten', ac('ap'), ac('bank') + ' · Skonto: ' + taxCodes().map(c => c.skR).join('/') + ' + Vorsteuer', 'Skonto wird je Steuersatz netto und als Vorsteuerkorrektur gebucht'],
    ['Lieferung', 'Wareneinsatz (' + [...new Set(TYPES.map(t => it(t).cogs))].join('/') + ')', 'Bestand (' + invAccs().join('/') + ')', 'Chargenwert nach FEFO bzw. Chargenvorgabe'],
    ['Ausgangsrechnung', ac('ar'), 'Erlöse je Steuersatz (' + taxCodes().map(c => c.rev).join('/') + ') · USt (' + taxCodes().filter(c => c.out).map(c => c.out).join('/') + ')', ''],
    ['Zahlungseingang', ac('bank') + ' · Skonto: ' + taxCodes().map(c => c.skG).join('/') + ' + USt', ac('ar'), ''],
    ['Fertigung', 'Bestand Fertigerzeugnis (' + it('Fertigerzeugnis').inv + ')', 'Bestand Komponenten · ' + ac('own') + ' (Fertigungsumlage)', ''],
    ['Vernichtung', ac('scrap'), 'Bestand', 'Vernichtungsprotokoll mit Zeuge'],
    ['Gutschrift Kunde', 'Erlöse · USt', ac('ar'), 'Gegenbuchung der Ausgangsrechnung'],
    ['Gutschrift Lieferant', ac('ap'), ac('grir') + ' · Vorsteuer', ''],
    ['Retoure / Rücklieferung', 'Bestand ↔ Wareneinsatz / Wareneingang nicht fakturiert', '', 'Retoure kommt als neue Charge in Quarantäne'],
    ['Inventurdifferenz', 'Mehrmenge: Bestand · Fehlmenge: ' + ac('invdiff'), 'Mehrmenge: ' + ac('invdiff') + ' · Fehlmenge: Bestand', ''],
    ['Abschreibung (AfA)', ac('afa') + ' / ' + ac('gwg'), 'Anlagekonto (direkte Abschreibung)', ''],
    ['USt-Voranmeldung (Verrechnung)', 'Umsatzsteuer ' + taxCodes().filter(c => c.out).map(c => c.out).join('/'), 'Vorsteuer ' + taxCodes().filter(c => c.inp).map(c => c.inp).join('/') + ' · ' + ac('vatpay') + ' (Zahllast)', '']
  ];
}

/* ---------- Kostenstellen ---------- */
function saveCC(f) {
  return tx(() => {
    need('acc.edit'); const no = String(f.no || '').trim().toUpperCase().replace(/\s+/g, '-'), name = String(f.name || '').trim(); if (!no) throw new Error('Kostenstellen-Nr. fehlt.'); if (!name) throw new Error('Bezeichnung fehlt.');
    const ex = S.costCenters.find(c => c.id === f.id); if (S.costCenters.some(c => c.no === no && c.id !== f.id)) throw new Error('Kostenstelle ' + no + ' existiert bereits.');
    if (ex) { if (ex.no !== no && S.gl.some(x => x.cc === ex.no)) throw new Error('Die Nummer kann nicht geändert werden – es wurde bereits darauf gebucht.'); const old = ex.no + ' ' + ex.name; ex.no = no; ex.name = name; ex.active = f.active !== false; audit('Kostenstelle geändert', 'Kostenstelle', no, old + ' → ' + name); return ex.id; }
    const c = { id: uid('kst'), no, name, active: true }; S.costCenters.push(c); audit('Kostenstelle angelegt', 'Kostenstelle', no, name); return c.id;
  });
}
function ccReport(from, to) {
  const m = {}; S.gl.filter(x => x.cc && (!from || x.date >= from) && (!to || x.date <= to)).forEach(x => { const t = accType(x.acc); if (t !== 'E' && t !== 'X') return; const r = m[x.cc] || (m[x.cc] = { cc: x.cc, erl: 0, auf: 0, accs: {} }); const v = t === 'E' ? x.c - x.d : x.d - x.c; if (t === 'E') r.erl = r2(r.erl + v); else r.auf = r2(r.auf + v); r.accs[x.acc] = r2((r.accs[x.acc] || 0) + v); });
  return Object.values(m).map(r => Object.assign(r, { saldo: r2(r.erl - r.auf), name: (S.costCenters.find(c => c.no === r.cc) || {}).name || '' })).sort((a, b) => a.cc.localeCompare(b.cc));
}

/* ---------- Umsatzsteuer-Voranmeldung ---------- */
const lastDay = (y, m) => y + '-' + pad2(m) + '-' + pad2(new Date(y, m, 0).getDate());
function ustvaPeriod(kind, y, n) { y = +y; n = +n; if (kind === 'M') return { from: y + '-' + pad2(n) + '-01', to: lastDay(y, n), label: pad2(n) + '/' + y }; if (kind === 'Q') return { from: y + '-' + pad2(n * 3 - 2) + '-01', to: lastDay(y, n * 3), label: 'Q' + n + '/' + y }; return { from: y + '-01-01', to: y + '-12-31', label: String(y) }; }
function ustvaCalc(from, to) {
  const rows = S.gl.filter(x => x.date >= from && x.date <= to && !String(x.src || '').startsWith('UVA-')), sum = (acc, side) => r2(rows.filter(x => x.acc === acc).reduce((a, x) => a + (side === 'c' ? x.c - x.d : x.d - x.c), 0));
  const codes = taxCodes().slice().sort((a, b) => b.rate - a.rate), out = []; let ust = 0, vst = 0, other = 0, otherTax = 0, free = 0;
  codes.forEach(c => {
    const skG = r2(rows.filter(x => x.acc === c.skG).reduce((a, x) => a + x.d - x.c, 0)), net = r2(sum(c.rev, 'c') - skG), tax = c.out ? sum(c.out, 'c') : 0, vt = c.inp ? sum(c.inp, 'd') : 0;
    ust = r2(ust + tax); vst = r2(vst + vt);
    if (+c.rate === 19) out.push({ kz: '81', label: 'Lieferungen und sonstige Leistungen zu 19 % (Bemessungsgrundlage)', base: net, tax }); else if (+c.rate === 7) out.push({ kz: '86', label: 'Lieferungen und sonstige Leistungen zu 7 % (Bemessungsgrundlage)', base: net, tax });
    else if (+c.rate === 0) free = r2(free + net); else { other = r2(other + net); otherTax = r2(otherTax + tax); }
  });
  if (other || otherTax) out.push({ kz: '35/36', label: 'Umsätze zu anderen Steuersätzen', base: other, tax: otherTax });
  out.push({ kz: '66', label: 'Vorsteuerbeträge aus Rechnungen von anderen Unternehmern', base: null, tax: vst });
  const zahl = r2(ust - vst); out.push({ kz: '83', label: 'Verbleibende Umsatzsteuer-Vorauszahlung (Zahllast) bzw. Überschuss', base: null, tax: zahl });
  return { from, to, rows: out, ust, vst, zahllast: zahl, free, posted: S.ustva.find(u => u.from === from && u.to === to && !u.reversed) || null, hint: free ? 'Umsätze ohne Umsatzsteuer (0 %): ' + eurN(free) + ' – bitte mit dem Steuerberater der passenden Kennzahl zuordnen.' : '' };
}
const eurN = x => (+x).toFixed(2).replace('.', ',') + ' EUR';
function ustvaPost(from, to) {
  return tx(() => {
    need('ust.post'); const c = ustvaCalc(from, to); if (c.posted) throw new Error('Für diesen Zeitraum wurde die Voranmeldung bereits verbucht (' + c.posted.no + ').');
    const rows = S.gl.filter(x => x.date >= from && x.date <= to && !String(x.src || '').startsWith('UVA-')), gls = []; let ust = 0, vst = 0;
    taxCodes().forEach(t => { if (t.out) { const v = r2(rows.filter(x => x.acc === t.out).reduce((a, x) => a + x.c - x.d, 0)); if (v) { gls.push({ acc: t.out, d: v > 0 ? v : 0, c: v < 0 ? -v : 0 }); ust = r2(ust + v); } } if (t.inp) { const v = r2(rows.filter(x => x.acc === t.inp).reduce((a, x) => a + x.d - x.c, 0)); if (v) { gls.push({ acc: t.inp, d: v < 0 ? -v : 0, c: v > 0 ? v : 0 }); vst = r2(vst + v); } } });
    const z = r2(ust - vst); if (z > 0) gls.push({ acc: mx('vatpay'), d: 0, c: z }); else if (z < 0) gls.push({ acc: mx('vatpay'), d: -z, c: 0 });
    if (!gls.length) throw new Error('Im Zeitraum gibt es keine Umsatz- oder Vorsteuerbuchungen.');
    const no = nextNo('UV-', 'uva', 4), glNo = glPost(to, 'Umsatzsteuer-Voranmeldung ' + from + ' bis ' + to, gls, 'UVA-' + from + '_' + to);
    S.ustva.push({ id: uid('uv'), no, from, to, ust, vst, zahllast: z, glNo, by: CUR, at: new Date().toISOString() }); audit('USt-Voranmeldung verbucht', 'USt-Voranmeldung', no, from + ' bis ' + to + ' · Zahllast ' + z.toFixed(2) + ' EUR'); return no;
  });
}
function ustvaCsv(c) { return [['Kennzahl', 'Bezeichnung', 'Bemessungsgrundlage', 'Steuer'], ...c.rows.map(r => [r.kz, r.label, r.base == null ? '' : r.base.toFixed(2).replace('.', ','), r.tax == null ? '' : r.tax.toFixed(2).replace('.', ',')])]; }

/* ---------- Inventur ---------- */
function startCount(f) {
  return tx(() => {
    need('inv.count'); const date = f.date || today(); if (f.locId && !locOf(f.locId)) throw new Error('Lagerort unbekannt.'); const lines = [];
    S.batches.filter(b => b.qty > 0).forEach(b => posOf(b).forEach(p => { if (p.qty > 0 && (!f.locId || p.loc === f.locId)) lines.push({ id: uid('il'), batchId: b.id, batchNo: b.no, itemId: b.itemId, loc: p.loc, bin: p.bin || '', sys: r3(p.qty), cnt: null, note: '' }); }));
    if (!lines.length) throw new Error('Im gewählten Bereich gibt es keinen Bestand zu zählen.');
    lines.sort((a, b) => locName(a.loc, a.bin).localeCompare(locName(b.loc, b.bin)) || a.batchNo.localeCompare(b.batchNo));
    if (S.invc.some(c => c.status === 'Zählung' && (c.locId || '') === (f.locId || ''))) throw new Error('Für diesen Bereich läuft bereits eine Inventur.');
    const c = { id: uid('iv'), no: nextNo('IV-', 'invc', 5), date, name: String(f.name || '').trim() || 'Inventur ' + date, locId: f.locId || '', blind: f.blind !== false, status: 'Zählung', lines, createdBy: CUR, createdAt: new Date().toISOString() };
    S.invc.push(c); audit('Inventur gestartet', 'Inventur', c.no, c.name + ' · ' + lines.length + ' Zählpositionen' + (c.locId ? ' · Lagerort ' + locName(c.locId) : ' · gesamtes Lager')); return c.id;
  });
}
function saveCount(id, vals, done) {
  return tx(() => {
    need('inv.count'); const c = g('invc', id); if (c.status !== 'Zählung') throw new Error('Die Zählung ist abgeschlossen.');
    (vals || []).forEach(v => { const l = c.lines.find(x => x.id === v.id); if (!l) return; if (v.cnt === '' || v.cnt == null) { l.cnt = null; } else { const q = r3(+String(v.cnt).replace(',', '.')); if (!(q >= 0)) throw new Error('Zählmenge ungültig (' + l.batchNo + ').'); l.cnt = q; } l.note = String(v.note || '').trim(); });
    c.countedBy = CUR; if (done) { const open = c.lines.filter(l => l.cnt === null).length; if (open) throw new Error(open + ' Position(en) sind noch nicht gezählt (0 erfassen, falls nichts vorhanden).'); c.status = 'Gezählt'; c.countedAt = new Date().toISOString(); audit('Inventur gezählt', 'Inventur', c.no, c.lines.length + ' Positionen erfasst'); }
    return c.id;
  });
}
const countDiff = c => c.lines.map(l => ({ l, diff: r3((l.cnt ?? l.sys) - l.sys) }));
function countValue(c) { return countDiff(c).reduce((a, { l, diff }) => { if (!diff) return a; const b = S.batches.find(x => x.id === l.batchId), u = b && b.qty > 0 ? b.value / b.qty : (S.items.find(i => i.id === l.itemId) || {}).stdCost || 0; return r2(a + diff * u); }, 0); }
function postCount(id, sig) {
  return tx(() => {
    need('inv.post'); signCheck(sig); const c = g('invc', id); if (c.status !== 'Gezählt') throw new Error('Die Inventur ist nicht zur Buchung bereit (Status ' + c.status + ').'); fourEyes(c.countedBy, 'Die Buchung der Inventurdifferenzen');
    const no = nextNo('ID-', 'invd', 5), date = c.date, gl = {}; let n = 0;
    countDiff(c).forEach(({ l, diff }) => {
      if (!diff) return; const b = g('batches', l.batchId), it = g('items', b.itemId), cur = r3((posOf(b).find(p => p.loc === l.loc && (p.bin || '') === l.bin) || { qty: 0 }).qty);
      if (cur !== l.sys) throw new Error('Charge ' + b.no + ' wurde seit Zählbeginn bewegt (Soll ' + l.sys + ', jetzt ' + cur + ') – Inventur verwerfen und neu starten.');
      let val; if (diff < 0) { val = issueILE('Inventurdifferenz', b, -diff, no, date, { loc: l.loc, bin: l.bin }); sumBy(gl, invAcc(it), -val); }
      else { const u = b.qty > 0 ? b.value / b.qty : (it.stdCost || 0); val = r2(diff * u); posAdd(b, l.loc, l.bin, diff); b.qty = r3(b.qty + diff); b.value = r2(b.value + val); if (b.status === 'Vernichtet') b.status = 'Gesperrt'; pushILE('Inventurdifferenz', b, diff, val, no, date, l.loc, l.bin); sumBy(gl, invAcc(it), val); }
      l.diff = diff; l.val = diff < 0 ? -val : val; n++;
    });
    const lines = []; let tot = 0; Object.keys(gl).forEach(a => { const v = gl[a]; tot = r2(tot + v); lines.push({ acc: a, d: v > 0 ? v : 0, c: v < 0 ? -v : 0 }); });
    if (tot > 0) lines.push({ acc: mx('invdiff'), d: 0, c: tot }); else if (tot < 0) lines.push({ acc: mx('invdiff'), d: -tot, c: 0 }); else if (lines.length) { /* Ausgleich zwischen Konten: nichts zu buchen */ }
    c.glNo = lines.length ? glPost(date, 'Inventurdifferenzen ' + c.no, lines, no) : null; c.status = 'Gebucht'; c.post = { no, by: CUR, name: me().name, at: new Date().toISOString(), diffs: n, value: tot };
    audit('Inventur gebucht', 'Inventur', c.no, n + ' Differenz(en) · Wert ' + tot.toFixed(2) + ' EUR'); return c.id;
  });
}
function discardCount(id, reason) {
  return tx(() => { need('inv.count'); const c = g('invc', id); if (!['Zählung', 'Gezählt'].includes(c.status)) throw new Error('Nur laufende Inventuren können verworfen werden.'); if (!reason || !reason.trim()) throw new Error('Bitte einen Grund angeben.'); c.status = 'Verworfen'; c.discard = { by: CUR, reason: reason.trim(), at: new Date().toISOString() }; audit('Inventur verworfen', 'Inventur', c.no, reason.trim()); });
}

/* ---------- Anlagenbuchhaltung ---------- */
const GWG_LIMIT = 800; /* Sofortabschreibung geringwertiger Wirtschaftsgüter (§ 6 Abs. 2 EStG, netto) */
const monthsBetween = (a, b) => (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + (+b.slice(5, 7) - +a.slice(5, 7));
const assetBook = a => r2(a.cost - a.accDepr);
function saveAsset(f) {
  return tx(() => {
    need('asset.edit'); const name = String(f.name || '').trim(); if (!name) throw new Error('Bezeichnung fehlt.'); const cost = r2(+f.cost); if (!(cost > 0)) throw new Error('Anschaffungskosten (netto) fehlen.');
    const acq = f.acqDate || today(); if (acq > today()) throw new Error('Das Anschaffungsdatum darf nicht in der Zukunft liegen.'); const cls = String(f.cls || ''); if (accType(cls) !== 'A' || !/^0/.test(cls)) throw new Error('Anlagekonto: bitte ein Konto der Klasse 0 wählen.');
    const method = f.method === 'gwg' ? 'gwg' : 'linear'; if (method === 'gwg' && cost > GWG_LIMIT) throw new Error('Sofortabschreibung (GWG) ist nur bis ' + GWG_LIMIT + ' EUR netto zulässig.'); const life = +f.life; if (method === 'linear' && !(life >= 1 && life <= 50)) throw new Error('Nutzungsdauer (Jahre) fehlt.');
    const counter = String(f.counter || mx('bank')); if (controlAccs().includes(counter) || !['A', 'P'].includes(accType(counter))) throw new Error('Gegenkonto der Anschaffung: Bank/Kasse oder ein Verbindlichkeitskonto (kein Sammelkonto).');
    const rate = +(f.vat ?? S.settings.vatStd), vat = r2(cost * rate / 100), cc = chkCC(f.cc), no = nextNo('AV-', 'asset', 5);
    const gls = [{ acc: cls, d: cost, c: 0 }]; if (vat > 0) gls.push({ acc: taxCode(rate).inp, d: vat, c: 0 }); gls.push({ acc: counter, d: 0, c: r2(cost + vat) });
    const a = { id: uid('av'), no, name, cls, acqDate: acq, cost, vatRate: rate, life: method === 'gwg' ? 1 : life, method, cc, vendor: String(f.vendor || '').trim(), invNo: String(f.invNo || '').trim(), note: String(f.note || '').trim(), accDepr: 0, afaUpTo: '', status: 'aktiv', createdBy: CUR };
    a.glNo = glPost(acq, 'Anlagenzugang ' + no + ' ' + name, gls, no, cc); S.assets.push(a);
    if (method === 'gwg') { a.glAfa = glPost(acq, 'Sofortabschreibung ' + no + ' ' + name, [{ acc: mx('gwg'), d: cost, c: 0 }, { acc: cls, d: 0, c: cost }], no, cc); a.accDepr = cost; a.afaUpTo = acq.slice(0, 7); a.status = 'abgeschrieben'; }
    audit('Anlage angelegt', 'Anlage', no, name + ' · ' + cost.toFixed(2) + ' EUR netto · ' + (method === 'gwg' ? 'GWG-Sofortabschreibung' : 'linear ' + life + ' Jahre')); return a.id;
  });
}
function afaRun(period) {
  return tx(() => {
    need('asset.edit'); if (!/^\d{4}-\d{2}$/.test(period)) throw new Error('Zeitraum im Format JJJJ-MM angeben.'); const end = lastDay(+period.slice(0, 4), +period.slice(5, 7)); if (end > lastDay(new Date().getFullYear(), new Date().getMonth() + 1)) throw new Error('Die Abschreibung kann nicht für einen zukünftigen Monat gebucht werden.');
    if (S.afaRuns.some(r => r.period === period && !r.reversed)) throw new Error('Für ' + period + ' wurde die Abschreibung bereits gebucht.');
    const by = {}; let tot = 0, n = 0;
    S.assets.filter(a => a.status === 'aktiv' && a.method === 'linear').forEach(a => {
      const from = a.afaUpTo ? addMonthKey(a.afaUpTo, 1) : a.acqDate.slice(0, 7); if (period < from) return; const months = monthsBetween(from, period) + 1, mon = a.cost / (a.life * 12), rest = assetBook(a);
      let amt = r2(Math.min(rest, mon * months)); if (months > 0 && Math.abs(rest - amt) < 0.01) amt = rest; if (amt <= 0) return;
      const k = a.cls + '|' + (a.cc || ''); by[k] = (by[k] || 0) + amt; a.accDepr = r2(a.accDepr + amt); a.afaUpTo = period; if (assetBook(a) <= 0.004) a.status = 'abgeschrieben'; tot = r2(tot + amt); n++;
    });
    if (!n) throw new Error('Keine Anlage ist für ' + period + ' abzuschreiben.');
    const gls = []; Object.keys(by).forEach(k => { const [cls, cc] = k.split('|'); gls.push({ acc: mx('afa'), d: r2(by[k]), c: 0, cc }, { acc: cls, d: 0, c: r2(by[k]) }); });
    const glNo = glPost(end, 'Abschreibung (AfA) ' + period, gls, 'AFA-' + period); S.afaRuns.push({ id: uid('af'), period, glNo, total: tot, n, by: CUR, at: new Date().toISOString() }); audit('Abschreibung gebucht', 'Anlagen', period, n + ' Anlage(n) · ' + tot.toFixed(2) + ' EUR'); return tot;
  });
}
const addMonthKey = (k, n) => { const d = new Date(+k.slice(0, 4), +k.slice(5, 7) - 1 + n, 1); return d.getFullYear() + '-' + pad2(d.getMonth() + 1); };
function disposeAsset(id, date, reason) {
  return tx(() => {
    need('asset.edit'); const a = g('assets', id); if (a.status === 'abgegangen') throw new Error('Die Anlage ist bereits ausgeschieden.'); if (!reason || !reason.trim()) throw new Error('Bitte einen Grund angeben.'); const d = date || today(), rest = assetBook(a);
    if (rest > 0.004) a.glAb = glPost(d, 'Anlagenabgang ' + a.no + ' ' + a.name + ': ' + reason.trim(), [{ acc: mx('assetloss'), d: rest, c: 0 }, { acc: a.cls, d: 0, c: rest }], a.no, a.cc);
    a.status = 'abgegangen'; a.dispose = { date: d, reason: reason.trim(), rest, by: CUR }; audit('Anlage ausgeschieden', 'Anlage', a.no, a.name + ' · Restbuchwert ' + rest.toFixed(2) + ' EUR · ' + reason.trim());
  });
}

/* ---------- Mahnwesen ---------- */
function dunProposal(date) {
  const cfg = S.settings.dunCfg, lv = cfg.levels, by = {}; date = date || today();
  S.si.filter(d => d.status === 'Gebucht' && r2(d.gross - d.paid) > 0.004 && !d.dunHold).forEach(d => {
    const over = daysBetween(d.due, date); if (over < lv[0].days) return; let L = -1; lv.forEach((x, i) => { if (over >= x.days) L = i; }); if (L < (d.dunLevel || 0)) return; if (d.dunLevel && d.dunDate && daysBetween(d.dunDate, date) < 3) return;
    const c = by[d.customerId] || (by[d.customerId] = { customerId: d.customerId, level: 0, docs: [], open: 0 }); c.level = Math.max(c.level, L); c.docs.push({ docId: d.id, no: d.no, due: d.due, over, open: r2(d.gross - d.paid) }); c.open = r2(c.open + r2(d.gross - d.paid));
  });
  return Object.values(by).map(c => { const days = Math.max(...c.docs.map(x => x.over)); c.fee = lv[c.level].fee || 0; c.interest = cfg.interest > 0 ? r2(c.docs.reduce((a, x) => a + x.open * cfg.interest / 100 * x.over / 365, 0)) : 0; c.levelName = lv[c.level].name; c.maxOver = days; return c; }).sort((a, b) => b.level - a.level || b.open - a.open);
}
function createDun(f) {
  return tx(() => {
    need('dun.post'); const cfg = S.settings.dunCfg, lv = cfg.levels[+f.level]; if (!lv) throw new Error('Mahnstufe unbekannt.'); const c = g('partners', f.customerId), date = f.date || today(), docs = [];
    (f.docIds || []).forEach(id => { const d = g('si', id); if (d.customerId !== c.id) throw new Error('Rechnung ' + d.no + ' gehört nicht zum Kunden.'); const open = r2(d.gross - d.paid); if (d.status !== 'Gebucht' || open <= 0.004) throw new Error('Rechnung ' + d.no + ' ist nicht offen.'); if (daysBetween(d.due, date) < 1) throw new Error('Rechnung ' + d.no + ' ist noch nicht fällig.'); docs.push({ docId: d.id, no: d.no, date: d.date, due: d.due, open, over: daysBetween(d.due, date) }); });
    if (!docs.length) throw new Error('Keine Rechnungen gewählt.'); const open = r2(docs.reduce((a, x) => a + x.open, 0)), interest = cfg.interest > 0 ? r2(docs.reduce((a, x) => a + x.open * cfg.interest / 100 * x.over / 365, 0)) : 0, fee = r2(lv.fee || 0);
    const m = { id: uid('ma'), no: nextNo('MA-', 'dun', 5), customerId: c.id, level: +f.level, levelName: lv.name, date, deadline: addDays(date, +f.graceDays || 7), docs, open, fee, interest, total: r2(open + fee + interest), by: CUR, status: 'Erstellt' };
    S.dun.push(m); docs.forEach(x => { const d = g('si', x.docId); d.dunLevel = Math.max(d.dunLevel || 0, +f.level + 1); d.dunDate = date; }); audit('Mahnung erstellt', 'Mahnung', m.no, c.name + ' · ' + lv.name + ' · offen ' + open.toFixed(2) + ' EUR'); return m.id;
  });
}
function holdDun(docId, on, reason) { return tx(() => { need('dun.post'); const d = g('si', docId); if (on && (!reason || !reason.trim())) throw new Error('Bitte einen Grund für die Mahnsperre angeben.'); d.dunHold = on ? reason.trim() : ''; audit(on ? 'Mahnsperre gesetzt' : 'Mahnsperre aufgehoben', 'Ausgangsrechnung', d.no, reason || ''); }); }
function saveDunCfg(f) {
  return tx(() => {
    need('acc.edit'); const lv = (f.levels || []).map(x => ({ name: String(x.name || '').trim(), days: +x.days, fee: r2(+x.fee || 0) })); if (!lv.length || lv.length > 5) throw new Error('1 bis 5 Mahnstufen anlegen.');
    lv.forEach((x, i) => { if (!x.name) throw new Error('Bezeichnung der Stufe ' + (i + 1) + ' fehlt.'); if (!(x.days >= 1)) throw new Error('Tage nach Fälligkeit (Stufe ' + (i + 1) + ') angeben.'); if (i && x.days <= lv[i - 1].days) throw new Error('Die Tage müssen von Stufe zu Stufe steigen.'); if (x.fee < 0) throw new Error('Gebühr darf nicht negativ sein.'); });
    S.settings.dunCfg = { levels: lv, interest: Math.max(0, +f.interest || 0) }; audit('Mahnwesen eingerichtet', 'System', 'Mahnwesen', lv.map(x => x.name + ' ab ' + x.days + ' Tagen').join(' · ') + ' · Verzugszins ' + S.settings.dunCfg.interest + ' % p. a.');
  });
}

/* ---------- Bankabgleich ---------- */
function parseBankCSV(text) {
  const grid = rsParseCSV(text); if (grid.length < 2) throw new Error('Die CSV-Datei enthält keine Zeilen.'); const head = grid[0].map(h => String(h).trim().toLowerCase()), ix = (...ks) => head.findIndex(h => ks.some(k => h.includes(k)));
  const iD = ix('buchungstag', 'buchungsdatum', 'bu-tag', 'datum', 'valuta'), iA = ix('betrag', 'umsatz', 'amount'), iN = ix('name', 'beguenstigter', 'begünstigter', 'auftraggeber', 'zahlungspflichtiger', 'empfänger', 'empfaenger'), iI = ix('iban', 'kontonummer'), iR = ix('verwendungszweck', 'zweck', 'buchungstext', 'text');
  if (iD < 0 || iA < 0) throw new Error('Spalten „Buchungstag/Datum“ und „Betrag“ werden benötigt.');
  return grid.slice(1).filter(r => r.some(c => String(c).trim())).map((r, i) => { const d = rsDate(r[iD]), a = rsNum(r[iA]); if (!d || isNaN(new Date(d + 'T12:00:00')) || new Date(d + 'T12:00:00').toISOString().slice(0, 10) !== d) throw new Error('Zeile ' + (i + 2) + ': Datum ungültig.'); if (a === null || isNaN(a)) throw new Error('Zeile ' + (i + 2) + ': Betrag ungültig.'); return { date: d, amount: r2(a), name: iN >= 0 ? String(r[iN]).trim() : '', iban: iI >= 0 ? String(r[iI]).replace(/\s/g, '') : '', ref: iR >= 0 ? String(r[iR]).trim() : '' }; });
}
const xmlTx = (s, t) => { const m = s.match(new RegExp('<' + t + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + t + '>', 'i')); return m ? m[1] : ''; };
const xmlUn = s => String(s).replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&').trim();
function parseCAMT(xml) {
  const out = []; (String(xml).match(/<Ntry>[\s\S]*?<\/Ntry>/gi) || []).forEach(e => {
    const amt = +xmlUn(xmlTx(e, 'Amt')), dir = xmlUn(xmlTx(e, 'CdtDbtInd')), dt = xmlUn(xmlTx(xmlTx(e, 'BookgDt'), 'Dt') || xmlTx(xmlTx(e, 'BookgDt'), 'DtTm')).slice(0, 10) || xmlUn(xmlTx(xmlTx(e, 'ValDt'), 'Dt')).slice(0, 10);
    const rel = dir === 'CRDT' ? xmlTx(e, 'Dbtr') : xmlTx(e, 'Cdtr'), name = xmlUn(xmlTx(rel, 'Nm')), iban = xmlUn(xmlTx(xmlTx(e, dir === 'CRDT' ? 'DbtrAcct' : 'CdtrAcct'), 'IBAN')), ref = (e.match(/<Ustrd>[\s\S]*?<\/Ustrd>/gi) || []).map(xmlUn).join(' ') || xmlUn(xmlTx(e, 'AddtlNtryInf'));
    if (!(amt > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(dt)) return; out.push({ date: dt, amount: r2(dir === 'DBIT' ? -amt : amt), name, iban, ref });
  });
  if (!out.length) throw new Error('Keine Buchungen (Ntry) in der CAMT-Datei gefunden.'); return out;
}
function parseMT940(txt) {
  const out = []; const blocks = String(txt).replace(/\r/g, '').split(/\n(?=:61:)/).slice(1);
  blocks.forEach(b => { const m = b.match(/^:61:(\d{2})(\d{2})(\d{2})(?:\d{4})?(C|D|RC|RD)([\d,]+)/); if (!m) return; const y = +m[1] < 70 ? '20' + m[1] : '19' + m[1], neg = m[4] === 'D' || m[4] === 'RC'; const n86 = (b.match(/:86:([\s\S]*?)(?=\n:6|\n-|$)/) || [, ''])[1].replace(/\n/g, ''); const sf = k => { const x = n86.match(new RegExp('\\?' + k + '([^?]*)')); return x ? x[1] : ''; };
    const ref = [20, 21, 22, 23, 24, 25, 26, 27, 28, 29].map(sf).join('').trim(); out.push({ date: y + '-' + m[2] + '-' + m[3], amount: r2((neg ? -1 : 1) * +m[5].replace(',', '.')), name: (sf(32) + sf(33)).trim(), iban: sf(31).trim(), ref: ref || n86 }); });
  if (!out.length) throw new Error('Keine Buchungen (:61:) in der MT940-Datei gefunden.'); return out;
}
function bankImport(name, text) {
  return tx(() => {
    need('bank.post'); const t = String(text); const rows = /<Ntry>/i.test(t) ? parseCAMT(t) : /^:20:|\n:61:/.test(t) ? parseMT940(t) : parseBankCSV(t); let n = 0, dup = 0; const batch = nextNo('KA-', 'bankimp', 4);
    rows.forEach(r => { const h = sha256([r.date, r.amount, r.iban, r.name, r.ref].join('|')); if (S.bank.some(x => x.hash === h && S.bank.filter(y => y.hash === h).length > rows.filter(z => sha256([z.date, z.amount, z.iban, z.name, z.ref].join('|')) === h).length - 1 && false)) { dup++; return; }
      /* gleiche Zeilen innerhalb einer Datei sind erlaubt; Dubletten gegenüber früheren Importen werden erkannt */ const prior = S.bank.filter(x => x.hash === h && x.batch !== batch).length, inFile = rows.filter(z => sha256([z.date, z.amount, z.iban, z.name, z.ref].join('|')) === h).indexOf(r); if (inFile < prior) { dup++; return; }
      S.bank.push({ id: uid('bk'), batch, hash: h, date: r.date, amount: r.amount, name: r.name, iban: r.iban, ref: r.ref, status: 'offen', file: name }); n++; });
    audit('Kontoauszug importiert', 'Bank', batch, name + ' · ' + n + ' neue Zeile(n)' + (dup ? ' · ' + dup + ' Dublette(n) übersprungen' : '')); return { n, dup, batch };
  });
}
function bankSuggest(line) {
  const text = (line.ref + ' ' + line.name).toLowerCase(), amt = Math.abs(line.amount), K = line.amount < 0, docs = (K ? S.pi : S.si).filter(d => d.status === 'Gebucht' && r2(d.gross - d.paid) > 0.004), out = [];
  docs.forEach(d => { const open = r2(d.gross - d.paid), p = S.partners.find(x => x.id === (d.vendorId || d.customerId)) || {}; let sc = 0; const noHit = [d.no, d.vendorInvNo, d.soNo].filter(Boolean).some(k => text.includes(String(k).toLowerCase()));
    if (noHit) sc += 60; if (Math.abs(open - amt) < 0.005) sc += 35; else { const sk = r2(open - amt); if (sk > 0 && sk / open <= 0.05 && noHit) sc += 10; } if (p.name && text.includes(p.name.toLowerCase().split(/\s+/)[0])) sc += 8; if (p.iban && line.iban && p.iban.replace(/\s/g, '') === line.iban) sc += 20;
    if (sc >= 35) out.push({ kind: K ? 'K' : 'D', doc: d, open, score: sc, exact: Math.abs(open - amt) < 0.005, skonto: Math.abs(open - amt) < 0.005 ? 0 : r2(open - amt) }); });
  return out.sort((a, b) => b.score - a.score).slice(0, 5);
}
function bankMatch(lineId, docId, skonto) {
  return tx(() => {
    need('bank.post'); const l = g('bank', lineId); if (l.status !== 'offen') throw new Error('Die Zeile ist bereits bearbeitet.'); const K = l.amount < 0; need(K ? 'pay.out' : 'pay.in'); const payId = payDoc(K ? 'K' : 'D', docId, Math.abs(l.amount), l.date, 'Bank ' + (l.ref || '').slice(0, 60), skonto || 0);
    l.status = 'abgestimmt'; l.payId = payId; l.docNo = g('pay', payId).docNo; audit('Bankzeile abgestimmt', 'Bank', l.id, l.docNo + ' · ' + l.amount.toFixed(2) + ' EUR'); return payId;
  });
}
function bankBook(lineId, f) {
  return tx(() => {
    need('bank.post'); need('gl.manual'); const l = g('bank', lineId); if (l.status !== 'offen') throw new Error('Die Zeile ist bereits bearbeitet.'); const acc = String(f.acc || '').trim(); if (!accOf(acc)) throw new Error('Gegenkonto wählen.'); if (controlAccs().includes(acc)) throw new Error('Auf Sammelkonten wird nicht direkt gebucht – bitte per Zuordnung zum Beleg abstimmen.'); if (acc === mx('bank')) throw new Error('Gegenkonto darf nicht das Bankkonto sein.');
    const a = Math.abs(l.amount), cc = chkCC(f.cc), gl = l.amount > 0 ? [{ acc: mx('bank'), d: a, c: 0 }, { acc, d: 0, c: a, cc }] : [{ acc, d: a, c: 0, cc }, { acc: mx('bank'), d: 0, c: a }];
    l.glNo = glPost(l.date, (f.text || '').trim() || 'Bank: ' + (l.name || '') + ' ' + (l.ref || '').slice(0, 60), gl, 'BANK'); l.status = 'gebucht'; l.acc = acc; audit('Bankzeile gebucht', 'Bank', l.id, acc + ' · ' + l.amount.toFixed(2) + ' EUR'); return l.glNo;
  });
}
function bankIgnore(lineId, reason) { return tx(() => { need('bank.post'); const l = g('bank', lineId); if (l.status !== 'offen') throw new Error('Die Zeile ist bereits bearbeitet.'); if (!reason || !reason.trim()) throw new Error('Bitte einen Grund angeben.'); l.status = 'ignoriert'; l.reason = reason.trim(); audit('Bankzeile ignoriert', 'Bank', l.id, reason.trim()); }); }
function bankAuto() {
  let n = 0, skip = 0; S.bank.filter(l => l.status === 'offen').forEach(l => { const s = bankSuggest(l); if (s.length && s[0].exact && s[0].score >= 95 && (s.length === 1 || s[1].score < s[0].score - 20)) { try { bankMatch(l.id, s[0].doc.id, 0); n++; } catch (e) { skip++; } } }); return { n, skip };
}
function bankRecon() {
  const bal = accBal(mx('bank')), lines = S.bank, sum = st => r2(lines.filter(l => l.status === st).reduce((a, l) => a + l.amount, 0)); const open = lines.filter(l => l.status === 'offen');
  return { gl: bal, imported: r2(lines.reduce((a, l) => a + l.amount, 0)), matched: sum('abgestimmt'), booked: sum('gebucht'), ignored: sum('ignoriert'), open: r2(open.reduce((a, l) => a + l.amount, 0)), nOpen: open.length };
}

/* ---------- Exporte: DATEV-Buchungsstapel, CSV, JSON ---------- */
const DATEV_AUTO = new Set(['3300', '3400', '3731', '3736', '3750', '3760', '8300', '8400', '8731', '8736']);
/* Buchungen in Konto/Gegenkonto-Paare zerlegen (Soll- und Habenzeilen werden betragsweise gegeneinander aufgelöst) */
function glPairs(rows) {
  const by = {}; rows.forEach(x => { (by[x.no] = by[x.no] || []).push(x); }); const out = [];
  Object.keys(by).forEach(no => { const L = by[no], D = L.filter(x => x.d > 0).map(x => ({ acc: x.acc, v: x.d, x })), C = L.filter(x => x.c > 0).map(x => ({ acc: x.acc, v: x.c, x })); let i = 0, j = 0;
    while (i < D.length && j < C.length) { const v = r2(Math.min(D[i].v, C[j].v)); if (v > 0) out.push({ no, date: D[i].x.date, text: D[i].x.text, src: D[i].x.src, soll: D[i].acc, haben: C[j].acc, v, cc: D[i].x.cc || C[j].x.cc || '' }); D[i].v = r2(D[i].v - v); C[j].v = r2(C[j].v - v); if (D[i].v <= 0.004) i++; if (C[j].v <= 0.004) j++; } });
  return out;
}
function datevExport(f) {
  need('data.export'); const from = f.from, to = f.to; if (!from || !to || from > to) throw new Error('Zeitraum angeben.'); const beraterNr = String(f.berater || '').replace(/\D/g, ''), mandant = String(f.mandant || '').replace(/\D/g, '');
  const rows = S.gl.filter(x => x.date >= from && x.date <= to), pairs = glPairs(rows), ts = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14) + '000', wj = (f.wjStart || from.slice(0, 4) + '-01-01').replace(/-/g, '');
  const q = s => '"' + String(s ?? '').replace(/"/g, '""') + '"', num = v => v.toFixed(2).replace('.', ',');
  const head = ['"EXTF"', 700, 21, q('Buchungsstapel'), 12, ts, '', q('RE'), q(''), q(''), beraterNr || '', mandant || '', wj, 4, from.replace(/-/g, ''), to.replace(/-/g, ''), q('Phytops ' + from + ' bis ' + to), q(''), 1, 0, 0, q('EUR'), '', q(''), '', '', q('03'), '', '', q(''), q('')].join(';');
  const cols = ['Umsatz (ohne Soll/Haben-Kz)', 'Soll/Haben-Kennzeichen', 'WKZ Umsatz', 'Kurs', 'Basis-Umsatz', 'WKZ Basis-Umsatz', 'Konto', 'Gegenkonto (ohne BU-Schlüssel)', 'BU-Schlüssel', 'Belegdatum', 'Belegfeld 1', 'Belegfeld 2', 'Skonto', 'Buchungstext'].join(';');
  const lines = pairs.map(p => { const bu = (DATEV_AUTO.has(p.soll) || DATEV_AUTO.has(p.haben)) ? '40' : ''; const d = p.date; return [num(p.v), q('S'), q('EUR'), '', '', '', p.soll, p.haben, bu, d.slice(8, 10) + d.slice(5, 7), q(p.no), q(p.src || ''), '', q(p.text.slice(0, 60))].join(';'); });
  return { text: head + '\r\n' + cols + '\r\n' + lines.join('\r\n') + '\r\n', n: lines.length, from, to, auto: pairs.some(p => DATEV_AUTO.has(p.soll) || DATEV_AUTO.has(p.haben)) };
}
const EXPORT_SETS = {
  items: ['Artikel', () => S.items], partners: ['Lieferanten & Kunden', () => S.partners], batches: ['Chargen', () => S.batches], ile: ['Artikelposten', () => S.ile], po: ['Bestellungen', () => S.po], gr: ['Wareneingänge', () => S.gr], pi: ['Eingangsrechnungen', () => S.pi],
  so: ['Kundenaufträge', () => S.so], dn: ['Lieferscheine', () => S.dn], si: ['Ausgangsrechnungen', () => S.si], cn: ['Gutschriften', () => S.cn], gl: ['Sachposten', () => S.gl], pay: ['Zahlungen', () => S.pay], assets: ['Anlagen', () => S.assets], invc: ['Inventuren', () => S.invc], dun: ['Mahnungen', () => S.dun]
};
function exportJson(keys) { need('data.export'); const o = { system: 'Phytops ERP', version: APP_VERSION, exportedAt: new Date().toISOString(), coa: 'SKR03' }; (keys || Object.keys(EXPORT_SETS)).forEach(k => { if (EXPORT_SETS[k]) o[k] = JSON.parse(JSON.stringify(EXPORT_SETS[k][1]())); }); audit('Datenexport (JSON)', 'System', 'Schnittstelle', Object.keys(o).filter(k => EXPORT_SETS[k]).join(', ')); return o; }
function exportKontenplan() { need('data.export'); const bal = balances(); return [['Konto', 'Bezeichnung', 'Art', 'Soll', 'Haben', 'Saldo'], ...ACCOUNTS.map(a => [a[0], a[1], a[2], bal[a[0]].d.toFixed(2).replace('.', ','), bal[a[0]].c.toFixed(2).replace('.', ','), accBal(a[0], bal).toFixed(2).replace('.', ',')])]; }

/* ---------- Webhooks (Ereignis-Ausgang) ---------- */
const HOOK_EVENTS = [['si.posted', 'Ausgangsrechnung gebucht'], ['dn.posted', 'Lieferung gebucht'], ['gr.posted', 'Wareneingang gebucht'], ['pi.posted', 'Eingangsrechnung gebucht'], ['batch.decided', 'Charge freigegeben/gesperrt'], ['pay.posted', 'Zahlung gebucht'], ['cn.posted', 'Gutschrift gebucht'], ['invc.posted', 'Inventur gebucht']];
function saveHook(f) {
  return tx(() => {
    need('admin.settings'); const url = String(f.url || '').trim(), name = String(f.name || '').trim(); if (!name) throw new Error('Bezeichnung fehlt.'); if (!/^https:\/\/[^\s/]+/i.test(url)) throw new Error('Adresse muss mit https:// beginnen.'); const ev = (f.events || []).filter(e => HOOK_EVENTS.some(x => x[0] === e)); if (!ev.length) throw new Error('Mindestens ein Ereignis wählen.');
    const o = { name, url, secret: String(f.secret || '').trim(), events: ev, active: f.active !== false }; if (f.id) { Object.assign(g('hooks', f.id), o); audit('Webhook geändert', 'Webhook', name, url); return f.id; } const h = Object.assign({ id: uid('wh') }, o); S.hooks.push(h); audit('Webhook angelegt', 'Webhook', name, url + ' · ' + ev.join(', ')); return h.id;
  });
}
function emit(ev, data) {
  try { const hs = (S.hooks || []).filter(h => h.active && h.events.includes(ev)); if (!hs.length) return; hs.forEach(h => S.outbox.push({ id: uid('ob'), ts: new Date().toISOString(), hookId: h.id, event: ev, payload: data, status: 'offen', tries: 0 })); if (S.outbox.length > 500) S.outbox = S.outbox.slice(-500); } catch (e) { /* Ereignis-Ausgang darf Buchungen nie blockieren */ }
}
async function sendOutbox() {
  const out = (S.outbox || []).filter(o => o.status === 'offen' || o.status === 'Fehler'); const nat = typeof window !== 'undefined' && window.nativeHook; if (!nat) return { sent: 0, failed: 0, note: 'Der automatische Versand ist nur in der Windows-App möglich. Im Browser lassen sich die Ereignisse als Datei exportieren.' };
  let sent = 0, failed = 0; for (const o of out) { const h = S.hooks.find(x => x.id === o.hookId); if (!h) { o.status = 'verworfen'; continue; } try { const r = await nat.send(h.url, JSON.stringify({ id: o.id, ts: o.ts, event: o.event, data: o.payload }), h.secret); if (r && r.ok) { o.status = 'gesendet'; sent++; } else { o.status = 'Fehler'; o.err = (r && r.error) || 'Fehler'; o.tries++; failed++; } } catch (e) { o.status = 'Fehler'; o.err = String(e.message || e); o.tries++; failed++; } } save(); return { sent, failed };
}
/* Ereignisse entstehen aus den Audit-Einträgen: so sind sie atomar mit der Buchung (Rollback nimmt sie mit) und lassen sich nicht umgehen. */
const HOOK_MAP = [[/^Ausgangsrechnung erstellt$/, 'si.posted'], [/^Lieferschein gebucht$/, 'dn.posted'], [/^Wareneingang gebucht$/, 'gr.posted'], [/^Eingangsrechnung gebucht$/, 'pi.posted'], [/^(Zahlung gebucht|Zahlungseingang gebucht)$/, 'pay.posted'], [/^(Gutschrift gebucht|Rechnung storniert \(Gutschrift\))$/, 'cn.posted'], [/^Inventur gebucht$/, 'invc.posted'], [/^Chargenentscheidung: /, 'batch.decided']];
function onAudit(e) { const m = HOOK_MAP.find(x => x[0].test(e.action)); if (m) emit(m[1], { action: e.action, type: e.objType, no: e.objId, details: e.details, user: e.user, ts: e.ts }); }

/* ---------- DMS: Dokumentenablage und Artikelbilder ----------
   Metadaten liegen im Datenbestand (Audit-Trail, Berechtigungen, Versionen), die Dateien selbst in einem
   inhaltsadressierten Blob-Speicher (IndexedDB bzw. Arbeitsspeicher in Tests). So wächst der Datenbestand nicht an. */
const DMS_TYPES = ['CoA / Analysenzertifikat', 'BtM-/Betriebserlaubnis', 'GMP-/GDP-Zertifikat', 'Vertrag', 'Rechnung / Lieferschein', 'Spezifikation', 'Artikelbild', 'Sonstiges'];
const DMS_REFS = [['general', 'Allgemein'], ['item', 'Artikel'], ['partner', 'Lieferant/Kunde'], ['batch', 'Charge']];
const DMS_EXT = { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', txt: 'text/plain', csv: 'text/csv', xml: 'application/xml', json: 'application/json', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', msg: 'application/vnd.ms-outlook', eml: 'message/rfc822' };
const DMS_MAX = 15 * 1024 * 1024, IMG_MAX = 8 * 1024 * 1024;
const BLOBS = (() => {
  const mem = new Map(); let dbp = null;
  const idb = () => dbp || (dbp = new Promise((res, rej) => { if (typeof indexedDB === 'undefined') return res(null); const r = indexedDB.open('phytops-blobs', 1); r.onupgradeneeded = () => r.result.createObjectStore('b'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }));
  const run = async (mode, fn) => { const db = await idb(); if (!db) return fn(null); return new Promise((res, rej) => { const t = db.transaction('b', mode), s = t.objectStore('b'); let out; const q = fn(s); if (q && 'onsuccess' in q) q.onsuccess = () => { out = q.result; }; t.oncomplete = () => res(out); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); }); };
  return {
    async put(k, u8) { const db = await idb(); if (!db) { mem.set(k, u8); return; } await run('readwrite', s => s.put(u8, k)); },
    async get(k) { const db = await idb(); if (!db) return mem.get(k) || null; return (await run('readonly', s => s.get(k))) || null; },
    async del(k) { const db = await idb(); if (!db) { mem.delete(k); return; } await run('readwrite', s => s.delete(k)); },
    async has(k) { return !!(await this.get(k)); }
  };
})();
async function sha256Bytes(u8) {
  if (typeof crypto !== 'undefined' && crypto.subtle) { const h = await crypto.subtle.digest('SHA-256', u8); return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join(''); }
  return require('crypto').createHash('sha256').update(Buffer.from(u8)).digest('hex');
}
const extOf = n => (String(n).match(/\.([A-Za-z0-9]+)$/) || [, ''])[1].toLowerCase();
const dmsRef = (t, id) => t === 'item' ? S.items.find(x => x.id === id) : t === 'partner' ? S.partners.find(x => x.id === id) : t === 'batch' ? S.batches.find(x => x.id === id) : null;
const dmsRefLabel = d => d.refType === 'general' || !d.refType ? 'Allgemein' : ({ item: 'Artikel ', partner: 'Partner ', batch: 'Charge ' }[d.refType] || '') + (d.refNo || '?');
const dmsLive = () => (S.dms || []).filter(d => !d.deleted);
const dmsCurrent = () => dmsLive().filter(d => !d.replacedBy);
function dmsCheck(f) {
  if (!f.file || !f.file.name) throw new Error('Keine Datei gewählt.'); const name = String(f.file.name).replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').slice(0, 120), ext = extOf(name);
  if (!DMS_EXT[ext]) throw new Error('Dateityp .' + (ext || '?') + ' ist nicht zugelassen (erlaubt: ' + Object.keys(DMS_EXT).join(', ') + ').');
  const n = f.file.data.length; if (!n) throw new Error('Die Datei ist leer.'); const max = f.type === 'Artikelbild' ? IMG_MAX : DMS_MAX; if (n > max) throw new Error('Datei zu groß (' + (n / 1048576).toFixed(1) + ' MB, erlaubt bis ' + (max / 1048576) + ' MB).');
  if (f.type === 'Artikelbild' && !/^image\//.test(DMS_EXT[ext])) throw new Error('Artikelbilder müssen PNG, JPG, WEBP oder GIF sein.');
  return { name, ext, mime: DMS_EXT[ext] };
}
async function dmsAdd(f) {
  need('dms.edit'); const type = DMS_TYPES.includes(f.type) ? f.type : 'Sonstiges', title = String(f.title || '').trim(); if (!title) throw new Error('Bezeichnung des Dokuments fehlt.');
  const refType = f.refType || 'general', ref = refType === 'general' ? null : dmsRef(refType, f.refId); if (refType !== 'general' && !ref) throw new Error('Zuordnung nicht gefunden.');
  if (f.validUntil && !/^\d{4}-\d{2}-\d{2}$/.test(f.validUntil)) throw new Error('Gültig-bis-Datum ungültig.');
  const c = dmsCheck({ file: f.file, type }), data = f.file.data, sha = await sha256Bytes(data); await BLOBS.put(sha, data);
  try {
    return tx(() => {
      let ver = 1, old = null; if (f.replaces) { old = g('dms', f.replaces); if (old.deleted || old.replacedBy) throw new Error('Das zu ersetzende Dokument ist nicht mehr aktuell.'); ver = (old.version || 1) + 1; }
      const d = { id: uid('dm'), no: nextNo('DK-', 'dms', 5), title, type, refType, refId: refType === 'general' ? '' : f.refId, refNo: ref ? (ref.no || ref.name || '') : '', fileName: c.name, mime: c.mime, size: data.length, sha, validUntil: f.validUntil || '', version: ver, replaces: old ? old.id : '', note: String(f.note || '').trim(), by: CUR, byName: (me() || {}).name || '', at: new Date().toISOString() };
      S.dms.push(d); if (old) old.replacedBy = d.id;
      audit('Dokument abgelegt', 'Dokument', d.no, title + ' · ' + type + ' · ' + c.name + ' · SHA-256 ' + sha.slice(0, 12) + (old ? ' · Version ' + ver + ' ersetzt ' + old.no : '')); return d.id;
    });
  } catch (e) { await dmsGc(sha); throw e; }
}
async function dmsGc(sha) { if (!sha) return; if (!(S.dms || []).some(d => d.sha === sha && !d.deleted)) await BLOBS.del(sha); }
async function dmsRead(id, audited) {
  const d = g('dms', id); if (d.deleted) throw new Error('Das Dokument wurde gelöscht.'); const u8 = await BLOBS.get(d.sha); if (!u8) throw new Error('Die Datei ist im lokalen Speicher nicht mehr vorhanden (z. B. Browserdaten gelöscht). Bitte erneut hochladen.');
  const h = await sha256Bytes(u8); if (h !== d.sha) throw new Error('Integritätsprüfung fehlgeschlagen: Der Inhalt entspricht nicht mehr dem abgelegten Dokument.');
  if (audited) tx(() => audit('Dokument geöffnet', 'Dokument', d.no, d.fileName)); return { d, data: u8 };
}
async function dmsDelete(id, reason) {
  need('dms.delete'); if (!reason || !reason.trim()) throw new Error('Bitte einen Löschgrund angeben.'); let sha = '';
  tx(() => { const d = g('dms', id); if (d.deleted) throw new Error('Bereits gelöscht.'); sha = d.sha; d.deleted = { by: CUR, reason: reason.trim(), at: new Date().toISOString() }; if (d.replacedBy) { /* Vorgänger bleibt bestehen */ } const prev = S.dms.find(x => x.replacedBy === d.id); if (prev) prev.replacedBy = ''; S.items.forEach(i => { if (i.img === d.id) i.img = ''; }); audit('Dokument gelöscht', 'Dokument', d.no, d.title + ' · ' + reason.trim()); });
  await dmsGc(sha); await BLOBS.del('th:' + id);
}
const dmsExpiry = (days = 60, from = today()) => dmsCurrent().filter(d => d.validUntil && d.validUntil <= addDays(from, days)).map(d => ({ d, left: daysBetween(from, d.validUntil) })).sort((a, b) => a.left - b.left);
const dmsFor = (refType, refId) => dmsCurrent().filter(d => d.refType === refType && d.refId === refId);
/* ZIP aller aktuellen Dokumente inkl. Index (Archivierung / Prüfer) */
async function dmsZip() {
  need('dms.edit'); const files = [], rows = [['Nr', 'Bezeichnung', 'Art', 'Zuordnung', 'Datei', 'Version', 'Gültig bis', 'SHA-256', 'Abgelegt von', 'Abgelegt am']], enc = new TextEncoder();
  for (const d of dmsCurrent()) { const u8 = await BLOBS.get(d.sha); if (!u8) { rows.push([d.no, d.title, d.type, dmsRefLabel(d), d.fileName, d.version, d.validUntil, d.sha, d.byName, d.at.slice(0, 10), 'DATEI FEHLT']); continue; } files.push({ name: d.no + '_' + d.fileName, data: u8 }); rows.push([d.no, d.title, d.type, dmsRefLabel(d), d.fileName, d.version, d.validUntil, d.sha, d.byName, d.at.slice(0, 10)]); }
  files.unshift({ name: 'index.csv', data: enc.encode(rsCsvText(rows[0], rows.slice(1))) }); audit('Dokumente exportiert', 'Dokument', 'Archiv', files.length - 1 + ' Datei(en)'); save(); return rsZip(files);
}
/* ---- Artikelbilder ---- */
async function setItemImage(itemId, file, thumb) {
  need('dms.edit'); const it = g('items', itemId), old = dmsCurrent().find(d => d.refType === 'item' && d.refId === itemId && d.type === 'Artikelbild');
  const id = await dmsAdd({ title: 'Bild ' + it.no, type: 'Artikelbild', refType: 'item', refId: itemId, file, replaces: old ? old.id : '' });
  if (thumb) await BLOBS.put('th:' + id, thumb); tx(() => { g('items', itemId).img = id; }); return id;
}
async function removeItemImage(itemId) { need('dms.delete'); const old = dmsCurrent().find(d => d.refType === 'item' && d.refId === itemId && d.type === 'Artikelbild'); if (old) await dmsDelete(old.id, 'Bild entfernt'); tx(() => { g('items', itemId).img = ''; }); }
/* Dateinamen den Artikelnummern zuordnen: „A-1001.jpg“, „A-1001_2.png“, „A-1001 Vorderseite.jpg“ */
function matchImageNames(names) {
  const items = S.items.map(i => ({ i, k: String(i.no).toLowerCase() })).sort((a, b) => b.k.length - a.k.length), out = { ok: [], none: [], bad: [], dup: [] }, seen = {};
  names.forEach(n => {
    const ext = extOf(n); if (!/^(png|jpe?g|webp|gif)$/.test(ext)) { out.bad.push({ name: n, why: 'kein Bildformat' }); return; } const base = n.slice(0, -(ext.length + 1)).toLowerCase().trim();
    const hit = items.filter(x => base === x.k || (base.startsWith(x.k) && /^[\s_\-.(]/.test(base.slice(x.k.length)))); if (!hit.length) { out.none.push({ name: n }); return; }
    const it = hit[0].i; if (seen[it.id]) { out.dup.push({ name: n, item: it, first: seen[it.id] }); return; } seen[it.id] = n; out.ok.push({ name: n, item: it });
  });
  return out;
}

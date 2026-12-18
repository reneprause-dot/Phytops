'use strict';
/* Phytops ERP – Oberflächen ab Version 1.7.0:
   Kontenplan & Buchungsmatrix, Kostenstellen, USt-Voranmeldung, Inventur, Bankabgleich, Mahnwesen, Anlagen, Schnittstellen, Dokumente/Bilder */

/* ---------- Navigation, Rechte, Statusfarben ---------- */
(function () {
  const grp = n => NAV.find(x => x[0] === n)[1];
  grp('Stammdaten').push(['dms', 'Dokumente (DMS)', '▣']);
  grp('Lager & Qualität').splice(2, 0, ['invc', 'Inventur', '☑']);
  grp('Finanzen').splice(4, 0, ['bank', 'Bankabgleich', '⇄'], ['dun', 'Mahnwesen', '✉'], ['ustva', 'USt-Voranmeldung', '%'], ['assets', 'Anlagenbuchhaltung', '▤'], ['cc', 'Kostenstellen', '◎'], ['coa', 'Kontenplan & Buchungsmatrix', '⌗']);
  grp('Kontrolle').splice(3, 0, ['iface', 'Schnittstellen', '⇢']);
  Object.assign(PAGEPERM, { dms: 'view.stamm', invc: 'view.lager', bank: 'view.finanzen', dun: 'view.finanzen', ustva: 'view.finanzen', assets: 'view.finanzen', cc: 'view.finanzen', coa: 'view.finanzen', iface: 'data.export' });
  Object.assign(PC, { 'Zählung': 'warn', 'Gezählt': 'info', 'Verworfen': 'bad', aktiv: 'ok', abgeschrieben: 'mute', abgegangen: 'bad', offen: 'warn', abgestimmt: 'ok', gebucht: 'ok', ignoriert: 'mute', Erstellt: 'info', gesendet: 'ok', Fehler: 'bad', verworfen: 'mute' });
})();
DOCS.dun = 'Zahlungserinnerung / Mahnung';
const accOpts = (types, blank) => [...(blank ? [['', '– bitte wählen –']] : []), ...ACCOUNTS.filter(a => types.includes(a[2])).map(a => [a[0], a[0] + ' ' + a[1]])];
const accTxt = no => no ? no + ' ' + ((accOf(no) || [])[1] || '?') : '';
const KIND_TXT = { A: 'Aktiv', P: 'Passiv', E: 'Erlös', X: 'Aufwand' };
const ccOpts = () => [['', '– keine –'], ...S.costCenters.filter(c => c.active !== false).map(c => [c.no, c.no + ' ' + c.name])];
const toCp1252 = s => { const o = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); o[i] = c < 256 ? c : c === 0x20AC ? 0x80 : 63; } return o; };
const prevMonth = () => { const d = new Date(); d.setMonth(d.getMonth() - 1); return d.toISOString().slice(0, 7); };

/* Formulare dürfen asynchron speichern (Dateiablage) */
submitForm = function () {
  const M = UI.modal, f = FORMS[M.kind];
  const done = r => { UI.err = ''; UI.modal = null; toast(typeof f.ok === 'function' ? f.ok(r) : (f.ok || 'Gespeichert')); render(); if (f.after) f.after(r); };
  const fail = e => { UI.err = e.message; drawModal(); const b = document.querySelector('.mb'); if (b) b.scrollTop = 0; };
  try { const r = f.submit(); if (r && typeof r.then === 'function') r.then(done, fail); else done(r); } catch (e) { fail(e); }
};

/* ===================== Kontenplan & Buchungsmatrix ===================== */
PAGES.coa = () => {
  const t = curTab('coa', 'matrix'), bal = balances();
  let h = `<div class="ph"><h2>Kontenplan &amp; Buchungsmatrix</h2><div class="pa">${t === 'matrix' ? btn('Matrix bearbeiten', "A.form('matrix')", '', 'acc.edit') : t === 'konten' ? `<input class="srch" placeholder="Konto suchen …" value="${esc(UI.q)}" onchange="UI.q=this.value;render()">` + btn('+ Eigenes Konto', "A.form('account')", '', 'acc.edit') : ''}</div></div>` + tabs('coa', [['matrix', 'Buchungsmatrix'], ['konten', 'Kontenplan SKR03 (' + ACCOUNTS.length + ')'], ['steuer', 'Steuerschlüssel']]);
  if (t === 'matrix') {
    h += `<div class="card small">Kontenrahmen <b>SKR03</b> (Auszug). Die Buchungsmatrix legt fest, welche Sachkonten die automatischen Buchungen verwenden. Änderungen werden im Audit Trail protokolliert. Sammelkonten (Debitoren, Kreditoren, Wareneingang nicht fakturiert, Bestandskonten) lassen sich nach der ersten Buchung nicht mehr umstellen. <b>Bitte die Zuordnung mit Ihrem Steuerberater abstimmen.</b></div>`;
    h += '<h4>Geschäftsvorfälle</h4>' + tb([['Vorgang', r => '<b>' + esc(r[0]) + '</b>'], ['Soll', r => esc(r[1])], ['Haben', r => esc(r[2])], ['Hinweis', r => muted(r[3])]], matrixTable());
    h += '<h4>Zuordnung der Konten</h4><div class="two"><div>' + tb([['Aufgabe', r => esc(r[1])], ['Konto', r => '<b>' + esc(accTxt(mx(r[0]))) + '</b>']], MX_ROLES) + '</div><div>' + tb([['Artikelart', r => esc(r)], ['Bestandskonto', r => esc(accTxt(mxItem(r).inv))], ['Wareneinsatz', r => esc(accTxt(mxItem(r).cogs))]], TYPES) + '</div></div>';
  } else if (t === 'konten') {
    const q = (UI.q || '').toLowerCase(), custom = no => S.settings.accExtra.some(a => a.no === no);
    h += tb([['Konto', r => '<b>' + r[0] + '</b>'], ['Bezeichnung', r => esc(r[1])], ['Art', r => KIND_TXT[r[2]]], ['Herkunft', r => custom(r[0]) ? '<span class="pill info">eigen</span>' : muted('SKR03')], ['Saldo', r => nf(accBal(r[0], bal)), 'r'], ['', r => custom(r[0]) && can('acc.edit') && !accUsed(r[0]) ? `<a class="lnk" onclick="event.stopPropagation();if(confirm('Konto ${r[0]} löschen?'))A.run(()=>deleteAccount('${r[0]}'),'Konto gelöscht')">löschen</a>` : '']],
      ACCOUNTS.filter(a => !q || (a[0] + a[1]).toLowerCase().includes(q)), r => custom(r[0]) ? `A.form('account','${r[0]}')` : '');
  } else {
    h += `<div class="card small">Steuerschlüssel: je Steuersatz die Konten für Erlöse, Umsatzsteuer, Vorsteuer und Skonti. Bearbeitung über „Matrix bearbeiten“.</div>` + tb([['Satz', r => '<b>' + r.rate + ' %</b>'], ['Erlöse', r => esc(accTxt(r.rev))], ['Umsatzsteuer', r => esc(accTxt(r.out)) || muted('–')], ['Vorsteuer', r => esc(accTxt(r.inp)) || muted('–')], ['Gewährte Skonti', r => esc(accTxt(r.skG))], ['Erhaltene Skonti', r => esc(accTxt(r.skR))]], taxCodes());
  }
  return h;
};
FORMS.matrix = {
  title: () => 'Buchungsmatrix bearbeiten', ok: 'Buchungsmatrix gespeichert', label: 'Speichern',
  init: () => ({ roles: Object.fromEntries(MX_ROLES.map(r => [r[0], mx(r[0])])), items: Object.fromEntries(TYPES.map(t => [t, Object.assign({}, mxItem(t))])), tax: taxCodes().map(c => Object.assign({}, c)) }),
  body: () => {
    const rt = ty => ty === 'A' ? ['A'] : ty === 'P' ? ['P'] : ['E', 'X'], gl = p => (F.tax.length ? '' : '');
    return '<h4>Konten für automatische Buchungen</h4>' + MX_ROLES.map(r => FL(esc(r[1]), SEL('roles.' + r[0], accOpts(rt(r[2])), 'redraw()'))).join('') +
      '<h4>Bestands- und Wareneinsatzkonten je Artikelart</h4>' + TYPES.map(t => row(FL(t + ' – Bestandskonto', SEL('items.' + t + '.inv', accOpts(['A']))), FL(t + ' – Wareneinsatz', SEL('items.' + t + '.cogs', accOpts(['X', 'E']))))).join('') +
      '<h4>Steuerschlüssel</h4>' + F.tax.map((c, i) => `<fieldset><legend>Steuersatz ${esc(String(c.rate))} %</legend>` + (c.rate === '' || c.fresh ? row(FL('Satz in %', I('tax.' + i + '.rate', 'number'))) : '') + row(FL('Erlöskonto', SEL('tax.' + i + '.rev', accOpts(['E', 'X'], true))), FL('Umsatzsteuer', SEL('tax.' + i + '.out', accOpts(['P'], true))), FL('Vorsteuer', SEL('tax.' + i + '.inp', accOpts(['A'], true)))) + row(FL('Gewährte Skonti', SEL('tax.' + i + '.skG', accOpts(['E', 'X'], true))), FL('Erhaltene Skonti', SEL('tax.' + i + '.skR', accOpts(['E', 'X'], true)))) + '</fieldset>').join('') +
      `<div><button class="btn ghost" onclick="F.tax.push({rate:'',rev:'',out:'',inp:'',skG:'',skR:'',fresh:true});redraw()">+ Steuersatz ergänzen</button></div><div class="muted small">Konten ohne Eintrag (z. B. Umsatzsteuer bei 0 %) bleiben leer. Eigene Konten legen Sie im Kontenplan an.</div>`;
  },
  submit: () => saveMatrix(F)
};
FORMS.account = {
  title: () => F.edit ? 'Konto ' + F.no : 'Eigenes Konto anlegen', ok: 'Konto gespeichert', label: 'Speichern',
  init: no => { const a = no && S.settings.accExtra.find(x => x.no === no); return a ? { no: a.no, name: a.name, type: a.type, edit: true } : { no: '', name: '', type: 'X', edit: false }; },
  body: () => row(FL('Kontonummer (4-stellig)', I('no', 'text', F.edit ? 'disabled' : 'maxlength="4" inputmode="numeric"')), FL('Bezeichnung', I('name')), FL('Kontoart', SEL('type', [['A', 'Aktiv (Vermögen)'], ['P', 'Passiv (Verbindlichkeit / Kapital)'], ['E', 'Erlös / Ertrag'], ['X', 'Aufwand']]))) + '<div class="muted small">Eigene Konten ergänzen den SKR03. Nummern des Standardkontenrahmens können nicht überschrieben werden.</div>',
  submit: () => saveAccount(F)
};

/* ===================== Kostenstellen ===================== */
PAGES.cc = () => {
  const c = UI.cc || (UI.cc = { from: today().slice(0, 4) + '-01-01', to: today() }), rp = ccReport(c.from, c.to), by = Object.fromEntries(rp.map(r => [r.cc, r]));
  return `<div class="ph"><h2>Kostenstellen</h2><div class="pa">${btn('+ Kostenstelle', "A.form('cc')", '', 'acc.edit')}</div></div>
  <div class="card"><div class="fr"><label class="f"><span>von</span><input type="date" value="${c.from}" onchange="UI.cc.from=this.value;render()"></label><label class="f"><span>bis</span><input type="date" value="${c.to}" onchange="UI.cc.to=this.value;render()"></label></div>
  <div class="muted small">Kostenstellen lassen sich je Bestellung, Kundenauftrag, Anlage, Bankbuchung und manueller Buchung zuordnen und wirken auf Erlös- und Aufwandskonten.</div></div>` +
    tb([['Nr.', r => '<b>' + esc(r.no) + '</b>'], ['Bezeichnung', r => esc(r.name)], ['Erlöse', r => nf((by[r.no] || {}).erl || 0), 'r'], ['Aufwand', r => nf((by[r.no] || {}).auf || 0), 'r'], ['Ergebnis', r => '<b>' + nf((by[r.no] || {}).saldo || 0) + '</b>', 'r'], ['Status', r => r.active === false ? '<span class="pill mute">gesperrt</span>' : '']], S.costCenters.slice().sort((a, b) => a.no.localeCompare(b.no)), r => can('acc.edit') ? `A.form('cc','${r.id}')` : '');
};
FORMS.cc = {
  title: () => F.id ? 'Kostenstelle bearbeiten' : 'Neue Kostenstelle', ok: 'Kostenstelle gespeichert', label: 'Speichern',
  init: id => id ? Object.assign({}, g('costCenters', id)) : { no: '', name: '', active: true },
  body: () => row(FL('Nummer / Kürzel', I('no')), FL('Bezeichnung', I('name'))) + (F.id ? CHK('active', 'aktiv') : ''),
  submit: () => saveCC(F)
};

/* ===================== USt-Voranmeldung ===================== */
PAGES.ustva = () => {
  const now = new Date(), u = UI.us || (UI.us = { k: 'M', y: now.getFullYear(), n: now.getMonth() + 1 > 1 ? now.getMonth() : 12 });
  if (u.k === 'M' && u.n > 12) u.n = 12; if (u.k === 'Q' && u.n > 4) u.n = 4; const p = ustvaPeriod(u.k, u.y, u.n), c = ustvaCalc(p.from, p.to), yrs = []; for (let y = now.getFullYear() - 4; y <= now.getFullYear() + 1; y++) yrs.push(y);
  const nOpts = u.k === 'M' ? Array.from({ length: 12 }, (_, i) => [i + 1, ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'][i]]) : u.k === 'Q' ? [1, 2, 3, 4].map(q => [q, q + '. Quartal']) : [[1, 'Gesamtjahr']];
  const s = (k, v) => `UI.us.${k}=${typeof v === 'string' ? "'" + v + "'" : v};`;
  return `<div class="ph"><h2>Umsatzsteuer-Voranmeldung</h2><div class="pa">${btn('CSV', 'A.ustvaCsv()', 'ghost')}${btn('Drucken', 'window.print()', 'ghost')}${btn(c.posted ? 'Bereits verbucht' : 'Zahllast verbuchen', c.posted ? '' : `A.run(()=>ustvaPost('${p.from}','${p.to}'),'Voranmeldung verbucht')`, c.posted ? 'ghost' : '', 'ust.post')}</div></div>
  <div class="card"><div class="fr"><label class="f"><span>Zeitraum</span><select onchange="UI.us.k=this.value;UI.us.n=1;render()">${[['M', 'Monat'], ['Q', 'Quartal'], ['J', 'Jahr']].map(o => `<option value="${o[0]}" ${u.k === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select></label>
  <label class="f"><span>Jahr</span><select onchange="UI.us.y=+this.value;render()">${yrs.map(y => `<option ${u.y === y ? 'selected' : ''}>${y}</option>`).join('')}</select></label>
  <label class="f"><span>${u.k === 'M' ? 'Monat' : u.k === 'Q' ? 'Quartal' : ''}</span><select onchange="UI.us.n=+this.value;render()">${nOpts.map(o => `<option value="${o[0]}" ${+u.n === +o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select></label></div>
  <div class="muted small">Auswertung der Sachposten ${dt(p.from)} bis ${dt(p.to)} (Buchungsdatum). Skonti und Gutschriften sind berücksichtigt; die eigene Verrechnungsbuchung verändert die Werte nicht.</div></div>
  ${c.posted ? `<div class="card ok"><b>Verbucht</b> als ${esc(c.posted.no)} (Buchung ${esc(c.posted.glNo)}) am ${dtt(c.posted.at)}. Umsatz- und Vorsteuerkonten sind ausgeglichen, die Zahllast steht auf ${esc(accTxt(mx('vatpay')))}.</div>` : ''}
  ${tb([['Kz.', r => '<b>' + r.kz + '</b>'], ['Bezeichnung', r => esc(r.label)], ['Bemessungsgrundlage', r => r.base == null ? '' : nf(r.base), 'r'], ['Steuer', r => r.tax == null ? '' : '<b>' + nf(r.tax) + '</b>', 'r']], c.rows)}
  ${c.hint ? `<div class="card small">${esc(c.hint)}</div>` : ''}
  <div class="card small"><b>Hinweis:</b> Phytops erstellt die Werte für die Voranmeldung, übermittelt sie aber <b>nicht</b> an das Finanzamt. Die Übermittlung erfolgt über ELSTER bzw. Ihren Steuerberater. Steuerfreie Umsätze, innergemeinschaftliche Erwerbe und Umsätze nach § 13b UStG werden in dieser Auswertung nicht gesondert ausgewiesen.</div>`;
};
A.ustvaCsv = () => { const u = UI.us, p = ustvaPeriod(u.k, u.y, u.n); dlFile('ustva_' + p.label.replace('/', '-') + '.csv', csvOf(ustvaCsv(ustvaCalc(p.from, p.to))[0], ustvaCsv(ustvaCalc(p.from, p.to)).slice(1)), 'text/csv'); };

/* ===================== Inventur ===================== */
const itOf = id => S.items.find(i => i.id === id) || { no: '?', name: '?', uom: '' };
PAGES.invc = () => listPage('Inventur', btn('+ Inventur starten', "A.form('invstart')", '', 'inv.count'),
  [['Nr.', r => '<b>' + esc(r.no) + '</b>'], ['Bezeichnung', r => esc(r.name)], ['Stichtag', r => dt(r.date)], ['Bereich', r => r.locId ? esc(locName(r.locId)) : 'gesamtes Lager'], ['Positionen', r => r.lines.length, 'r'], ['Differenzen', r => r.status === 'Zählung' ? '' : countDiff(r).filter(x => x.diff).length, 'r'], ['Status', r => pill(r.status)]],
  S.invc.slice().reverse(), r => vc('invc', r.id), r => r.no + r.name);
VIEW.invc = id => {
  const c = g('invc', id), D = countDiff(c), cnt = c.status === 'Zählung', showSys = !(c.blind && cnt);
  const rows = tb([['Lagerort', r => esc(locName(r.l.loc, r.l.bin))], ['Charge', r => lnk('batch', r.l.batchId, r.l.batchNo)], ['Artikel', r => esc(itOf(r.l.itemId).no + ' ' + itOf(r.l.itemId).name)], ...(showSys ? [['Soll', r => nq(r.l.sys), 'r']] : []), ['Gezählt', r => r.l.cnt == null ? muted('offen') : nq(r.l.cnt), 'r'], ...(cnt ? [] : [['Differenz', r => r.diff ? `<b class="${r.diff < 0 ? 'neg' : ''}">${r.diff > 0 ? '+' : ''}${nq(r.diff)}</b>` : '', 'r']])], D);
  const val = c.status === 'Gezählt' ? countValue(c) : c.post ? c.post.value : null;
  return { title: c.no + ' · ' + c.name, status: c.status, audit: [c.no, c.post && c.post.no].filter(Boolean), gl: c.post ? [c.post.no] : [], head: kv([['Stichtag', dt(c.date)], ['Bereich', c.locId ? esc(locName(c.locId)) : 'gesamtes Lager'], ['Zählart', c.blind ? 'Blindzählung (Sollmenge verdeckt)' : 'offen'], ['Gestartet von', esc(c.createdBy ? (S.users.find(u => u.id === c.createdBy) || {}).name || '' : '')], ['Gezählt von', c.countedBy ? esc((S.users.find(u => u.id === c.countedBy) || {}).name || '') : ''], ['Bestandswert der Differenzen', val == null ? '' : eur(val)], ['Gebucht von', c.post ? esc(c.post.name) + ' · ' + dtt(c.post.at) : ''], ['Verworfen', c.discard ? esc(c.discard.reason) : '']]),
    body: rows, actions: (cnt ? act('Zählung erfassen', `A.form('count','${id}')`, '', 'inv.count') + act('Verwerfen', `A.form('countdiscard','${id}')`, 'ghost', 'inv.count') : '') + (c.status === 'Gezählt' ? act('Differenzen buchen', `A.form('countpost','${id}')`, '', 'inv.post') + act('Verwerfen', `A.form('countdiscard','${id}')`, 'ghost', 'inv.count') : '') + act('Zählliste drucken', `A.countCsv('${id}')`, 'ghost') };
};
A.countCsv = id => { const c = g('invc', id); dlFile(c.no + '_zaehlliste.csv', csvOf(['Lagerort', 'Charge', 'Artikel', 'Soll', 'Gezählt', 'Bemerkung'], c.lines.map(l => [locName(l.loc, l.bin), l.batchNo, itOf(l.itemId).no + ' ' + itOf(l.itemId).name, c.blind && c.status === 'Zählung' ? '' : nf(l.sys, 3), l.cnt == null ? '' : nf(l.cnt, 3), l.note])), 'text/csv'); };
FORMS.invstart = {
  title: () => 'Inventur starten', ok: 'Inventur gestartet – Sollmengen sind eingefroren', label: 'Starten',
  init: () => ({ name: '', date: today(), locId: '', blind: true }),
  body: () => row(FL('Bezeichnung', I('name', 'text', 'placeholder="z. B. Jahresinventur"')), FL('Stichtag', I('date', 'date'))) + FL('Bereich', SEL('locId', [['', 'gesamtes Lager'], ...S.locations.map(l => [l.id, l.no + ' ' + l.name])])) + CHK('blind', 'Blindzählung (Sollmengen sind beim Zählen nicht sichtbar)') + '<div class="muted small">Die aktuellen Bestände werden als Sollmengen je Charge und Lagerplatz festgehalten. Bewegungen während der Zählung blockieren die Buchung – dann bitte neu starten.</div>',
  submit: () => startCount(F)
};
FORMS.count = {
  title: () => 'Zählung erfassen · ' + g('invc', F.id).no, ok: 'Zählung gespeichert', label: 'Speichern',
  init: id => { const c = g('invc', id); return { id, done: false, blind: c.blind, lines: c.lines.map(l => ({ id: l.id, cnt: l.cnt ?? '', note: l.note || '' })) }; },
  body: () => { const c = g('invc', F.id); return `<div class="tw"><table><thead><tr><th>Lagerort</th><th>Charge</th><th>Artikel</th>${c.blind ? '' : '<th class="r">Soll</th>'}<th class="r">Gezählt</th><th>Bemerkung</th></tr></thead><tbody>${c.lines.map((l, i) => `<tr><td>${esc(locName(l.loc, l.bin))}</td><td><b>${esc(l.batchNo)}</b></td><td>${esc(itOf(l.itemId).no)} ${esc(itOf(l.itemId).uom)}</td>${c.blind ? '' : `<td class="r">${nq(l.sys)}</td>`}<td class="r">${I('lines.' + i + '.cnt', 'number', 'style="width:90px"')}</td><td>${I('lines.' + i + '.note', 'text', 'style="width:140px"')}</td></tr>`).join('')}</tbody></table></div>` + CHK('done', 'Zählung abschließen (jede Position muss erfasst sein, auch „0“)'); },
  submit: () => saveCount(F.id, F.lines, F.done)
};
FORMS.countpost = {
  title: () => 'Inventurdifferenzen buchen', ok: 'Inventur gebucht', label: 'Buchen',
  init: id => ({ id }),
  body: () => { const c = g('invc', F.id), D = countDiff(c).filter(x => x.diff); return `<div class="card small"><b>${D.length}</b> Differenz(en) · Wert <b>${eur(countValue(c))}</b>. Fehlmengen werden zum Chargenwert aus dem Bestand genommen, Mehrmengen zum Durchschnittswert der Charge zugebucht. Gegenkonto: ${esc(accTxt(mx('invdiff')))}.</div>` + tb([['Charge', r => esc(r.l.batchNo)], ['Lagerort', r => esc(locName(r.l.loc, r.l.bin))], ['Differenz', r => (r.diff > 0 ? '+' : '') + nq(r.diff), 'r']], D) + sign(); },
  submit: () => postCount(F.id, F.pw)
};
FORMS.countdiscard = {
  title: () => 'Inventur verwerfen', ok: 'Inventur verworfen', label: 'Verwerfen', init: id => ({ id, reason: '' }),
  body: () => FL('Grund (Pflicht)', TA('reason')) + '<div class="muted small">Es wird nichts gebucht. Die Zähldaten bleiben zur Nachvollziehbarkeit erhalten.</div>',
  submit: () => discardCount(F.id, F.reason)
};

/* ===================== Bankabgleich ===================== */
const readText = f => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsText(f, 'utf-8'); });
const readBytes = async f => new Uint8Array(await f.arrayBuffer());
PAGES.bank = () => {
  const t = curTab('bank', 'offen'), rc = bankRecon(), L = S.bank.slice().sort((a, b) => b.date.localeCompare(a.date)), open = L.filter(l => l.status === 'offen'), rows = t === 'offen' ? open : L;
  return `<div class="ph"><h2>Bankabgleich</h2><div class="pa">${btn('Kontoauszug importieren', "A.form('bankimp')", '', 'bank.post')}${btn('Automatisch zuordnen', "A.bankAuto()", 'ghost', 'bank.post')}</div></div>
  <div class="kpis">${kpi('Saldo Sachkonto ' + mx('bank'), eur(rc.gl), 'laut Finanzbuchhaltung')}${kpi('Importierte Umsätze', eur(rc.imported), S.bank.length + ' Zeilen')}${kpi('Offene Zeilen', rc.nOpen, eur(rc.open) + ' noch nicht verbucht', rc.nOpen ? 'warn' : '')}</div>
  ${tabs('bank', [['offen', 'Offen (' + open.length + ')'], ['alle', 'Alle (' + L.length + ')']])}` +
    tb([['Datum', r => dt(r.date)], ['Betrag', r => `<b class="${r.amount < 0 ? 'neg' : ''}">${nf(r.amount)}</b>`, 'r'], ['Name / Verwendungszweck', r => esc(r.name) + (r.ref ? '<div class="muted small">' + esc(r.ref.slice(0, 110)) + '</div>' : '')], ['Zuordnung', r => r.status === 'offen' ? (() => { const s = bankSuggest(r)[0]; return s ? `<span class="pill ${s.exact ? 'ok' : 'warn'}">Vorschlag ${esc(s.doc.no)}</span>` : ''; })() : esc(r.docNo || r.acc || r.reason || '')], ['Status', r => pill(r.status)]],
      rows, r => r.status === 'offen' && can('bank.post') ? `A.form('bankline','${r.id}')` : '');
};
A.bankAuto = () => { try { const r = bankAuto(); toast(r.n + ' Zeile(n) automatisch zugeordnet' + (r.skip ? ', ' + r.skip + ' übersprungen' : '')); } catch (e) { toast(e.message, 'err'); } render(); };
FORMS.bankimp = {
  title: () => 'Kontoauszug importieren', ok: r => r.n + ' Zeile(n) importiert' + (r.dup ? ', ' + r.dup + ' Dublette(n) übersprungen' : ''), label: 'Importieren',
  init: () => ({ name: '', text: '' }),
  body: () => FL('Datei (CSV, CAMT.053 / XML oder MT940)', '<input type="file" accept=".csv,.txt,.xml,.sta,.mt940,.940" onchange="pickText(this)">') + (F.name ? `<div class="muted small">Gewählt: <b>${esc(F.name)}</b> (${nf(F.text.length / 1024, 1)} KB)</div>` : '') + '<div class="muted small">CSV: Kopfzeile mit „Buchungstag“ (oder „Datum“), „Betrag“, optional „Name“, „IBAN“ und „Verwendungszweck“. Bereits importierte Zeilen werden erkannt und übersprungen. Die Datei wird nur lokal gelesen.</div>',
  submit: () => { if (!F.text) throw new Error('Bitte eine Datei wählen.'); return bankImport(F.name, F.text); }
};
async function pickText(el) { const f = el.files[0]; if (!f) return; try { F.name = f.name; F.text = await readText(f); } catch (e) { F.name = ''; F.text = ''; toast('Datei nicht lesbar', 'err'); } redraw(); }
FORMS.bankline = {
  title: () => 'Bankzeile bearbeiten', ok: 'Bankzeile bearbeitet', label: () => ({ match: 'Zuordnen und buchen', book: 'Auf Konto buchen', ignore: 'Ignorieren' })[F.mode],
  init: id => { const l = g('bank', id), s = bankSuggest(l); return { id, mode: s.length ? 'match' : 'book', docId: s.length ? s[0].doc.id : '', skonto: '', acc: '', text: '', cc: '', reason: '' }; },
  body: () => {
    const l = g('bank', F.id), K = l.amount < 0, sg = bankSuggest(l), docs = (K ? S.pi : S.si).filter(d => d.status === 'Gebucht' && r2(d.gross - d.paid) > 0.004);
    const head = `<div class="card small"><b>${dt(l.date)}</b> · <b>${nf(l.amount)} EUR</b><br>${esc(l.name)}<br>${esc(l.ref)}${l.iban ? '<br>' + esc(l.iban) : ''}</div>` + FL('Aktion', SEL('mode', [['match', 'Offenen Posten ' + (K ? '(Eingangsrechnung)' : '(Ausgangsrechnung)') + ' ausgleichen'], ['book', 'Direkt auf Sachkonto buchen'], ['ignore', 'Ignorieren (z. B. Privatumsatz, Doppelzeile)']], 'redraw()'));
    if (F.mode === 'match') return head + FL('Beleg', SEL('docId', [['', '– wählen –'], ...docs.map(d => [d.id, d.no + ' · ' + esc((S.partners.find(p => p.id === (d.vendorId || d.customerId)) || {}).name || '') + ' · offen ' + nf(d.gross - d.paid) + (sg.some(s => s.doc.id === d.id) ? ' ★' : '')])], 'redraw()')) + (F.docId && (() => { const d = docs.find(x => x.id === F.docId); const open = d ? r2(d.gross - d.paid) : 0, diff = r2(open - Math.abs(l.amount)); return diff > 0.004 ? FL('Skonto (Differenz ' + nf(diff) + ' EUR)', I('skonto', 'number')) : diff < -0.004 ? '<div class="err">Der Betrag übersteigt den offenen Posten.</div>' : ''; })() || '');
    if (F.mode === 'book') return head + row(FL('Sachkonto', SEL('acc', accOpts(['A', 'P', 'E', 'X'], true).filter(o => !o[0] || (!controlAccs().includes(o[0]) && o[0] !== mx('bank'))))), FL('Kostenstelle', SEL('cc', ccOpts()))) + FL('Buchungstext', I('text', 'text', 'placeholder="' + esc(l.name) + '"'));
    return head + FL('Grund (Pflicht)', TA('reason'));
  },
  submit: () => F.mode === 'match' ? (F.docId ? bankMatch(F.id, F.docId, +String(F.skonto || '0').replace(',', '.') || 0) : (() => { throw new Error('Bitte einen Beleg wählen.'); })()) : F.mode === 'book' ? bankBook(F.id, F) : bankIgnore(F.id, F.reason)
};

/* ===================== Mahnwesen ===================== */
PAGES.dun = () => {
  const t = curTab('dun', 'vorschlag'), cfg = S.settings.dunCfg; UI.dunDate = UI.dunDate || today(); let h = `<div class="ph"><h2>Mahnwesen</h2><div class="pa">${t === 'einst' ? btn('Einstellungen ändern', "A.form('dunCfg')", '', 'acc.edit') : ''}</div></div>` + tabs('dun', [['vorschlag', 'Mahnvorschlag'], ['mahn', 'Mahnungen (' + S.dun.length + ')'], ['einst', 'Einstellungen']]);
  if (t === 'vorschlag') {
    const P = dunProposal(UI.dunDate);
    h += `<div class="card"><label class="f"><span>Stichtag</span><input type="date" value="${UI.dunDate}" onchange="UI.dunDate=this.value;render()"></label><div class="muted small">Vorgeschlagen werden fällige, nicht gesperrte Ausgangsrechnungen anhand der Tage nach Fälligkeit und der zuletzt versendeten Mahnstufe.</div></div>` +
      tb([['Kunde', r => '<b>' + esc(partnerOf(r.customerId).name) + '</b>'], ['Rechnungen', r => r.docs.map(d => esc(d.no) + ' <span class="muted">(' + d.over + ' T.)</span>').join(', ')], ['Stufe', r => esc(r.levelName)], ['Offen', r => nf(r.open), 'r'], ['Gebühr / Zinsen', r => nf(r.fee) + ' / ' + nf(r.interest), 'r'], ['', r => btn('Mahnung erstellen', `A.dunMake('${r.customerId}',${r.level})`, '', 'dun.post')]], P);
    const od = S.si.filter(d => d.status === 'Gebucht' && r2(d.gross - d.paid) > 0.004 && daysBetween(d.due, UI.dunDate) > 0);
    if (od.length) h += '<h4>Fällige Rechnungen und Mahnsperre</h4>' + tb([['Rechnung', r => '<b>' + esc(r.no) + '</b>'], ['Kunde', r => esc(partnerOf(r.customerId).name)], ['Fällig', r => dt(r.due)], ['Offen', r => nf(r.gross - r.paid), 'r'], ['Mahnstufe', r => r.dunLevel ? esc(cfg.levels[r.dunLevel - 1].name) : muted('–')], ['Sperre', r => r.dunHold ? `<span class="pill warn">${esc(r.dunHold)}</span> ` + btn('aufheben', `A.run(()=>holdDun('${r.id}',false),'Mahnsperre aufgehoben')`, 'ghost', 'dun.post') : btn('sperren', `A.form('dunhold','${r.id}')`, 'ghost', 'dun.post')]], od);
  } else if (t === 'mahn') {
    h += tb([['Nr.', r => '<b>' + esc(r.no) + '</b>'], ['Datum', r => dt(r.date)], ['Kunde', r => esc(partnerOf(r.customerId).name)], ['Stufe', r => esc(r.levelName)], ['Rechnungen', r => r.docs.length, 'r'], ['Gesamt', r => nf(r.total), 'r'], ['Zahlungsziel', r => dt(r.deadline)]], S.dun.slice().reverse(), r => `A.doc('dun','${r.id}')`);
  } else {
    h += `<div class="card"><h3>Mahnstufen</h3>${tb([['Stufe', r => '<b>' + esc(r.name) + '</b>'], ['ab Tagen nach Fälligkeit', r => r.days, 'r'], ['Mahngebühr (€)', r => nf(r.fee), 'r']], cfg.levels)}<p>Verzugszinsen: <b>${cfg.interest ? nf(cfg.interest) + ' % p. a.' : 'nicht berechnet'}</b></p><div class="muted small">Gebühren und Zinsen erscheinen nur auf dem Mahnschreiben; sie werden nicht automatisch als offener Posten gebucht. Der gesetzliche Verzugszins bei B2B-Geschäften beträgt nach § 288 BGB 9 Prozentpunkte über dem Basiszinssatz – bitte den aktuellen Wert selbst eintragen.</div></div>`;
  }
  return h;
};
A.dunMake = (cid, level) => A.run(() => { const P = dunProposal(UI.dunDate).find(p => p.customerId === cid); if (!P) throw new Error('Kein Vorschlag mehr vorhanden.'); const id = createDun({ customerId: cid, level, docIds: P.docs.map(d => d.docId), date: UI.dunDate }); UI.tab.dun = 'mahn'; setTimeout(() => A.doc('dun', id), 50); }, 'Mahnung erstellt');
FORMS.dunhold = { title: () => 'Mahnsperre setzen', ok: 'Mahnsperre gesetzt', label: 'Sperren', init: id => ({ id, reason: '' }), body: () => FL('Grund (z. B. Reklamation, Zahlungsvereinbarung)', TA('reason')), submit: () => holdDun(F.id, true, F.reason) };
FORMS.dunCfg = {
  title: () => 'Mahnwesen einrichten', ok: 'Mahnwesen gespeichert', label: 'Speichern',
  init: () => ({ levels: S.settings.dunCfg.levels.map(l => Object.assign({}, l)), interest: S.settings.dunCfg.interest }),
  body: () => F.levels.map((l, i) => `<fieldset><legend>Stufe ${i + 1}</legend>` + row(FL('Bezeichnung', I('levels.' + i + '.name')), FL('ab Tagen nach Fälligkeit', I('levels.' + i + '.days', 'number')), FL('Mahngebühr (€)', I('levels.' + i + '.fee', 'number'))) + '</fieldset>').join('') + `<div>${F.levels.length < 5 ? '<button class="btn ghost" onclick="F.levels.push({name:\'\',days:(+F.levels[F.levels.length-1].days||0)+14,fee:0});redraw()">+ Stufe</button> ' : ''}${F.levels.length > 1 ? '<button class="btn ghost" onclick="F.levels.pop();redraw()">Letzte Stufe entfernen</button>' : ''}</div>` + FL('Verzugszins % p. a. (0 = nicht berechnen)', I('interest', 'number')),
  submit: () => saveDunCfg(F)
};
const dunDoc = id => {
  const m = g('dun', id), c = partnerOf(m.customerId), body = `<p>${m.level === 0 ? 'sicherlich haben Sie übersehen, dass die folgenden Rechnungen noch nicht beglichen sind. Wir bitten Sie, den offenen Betrag bis zum <b>' + dt(m.deadline) + '</b> zu überweisen.' : 'trotz unserer bisherigen Schreiben konnten wir für die folgenden Rechnungen keinen Zahlungseingang feststellen. Wir fordern Sie auf, den offenen Betrag bis zum <b>' + dt(m.deadline) + '</b> zu überweisen.'}</p>` +
    tbl([['Rechnung'], ['Datum'], ['Fällig'], ['Tage', 'r'], ['Offen', 'r']], m.docs.map(d => '<tr>' + td(esc(d.no)) + td(dt(d.date)) + td(dt(d.due)) + td(d.over, 'r') + td(nf(d.open), 'r') + '</tr>')) +
    `<table class="sum"><tr><td>Offene Rechnungsbeträge</td><td>${eur(m.open)}</td></tr>${m.fee ? `<tr><td>Mahngebühr</td><td>${eur(m.fee)}</td></tr>` : ''}${m.interest ? `<tr><td>Verzugszinsen (${nf(S.settings.dunCfg.interest)} % p. a.)</td><td>${eur(m.interest)}</td></tr>` : ''}<tr class="g"><td>Gesamtbetrag</td><td>${eur(m.total)}</td></tr></table><p class="small">Sollten Sie zwischenzeitlich gezahlt haben, betrachten Sie dieses Schreiben bitte als gegenstandslos.</p>`;
  return shell('dun', m.no, addrBlock(c, 'Kunde'), [['Datum', dt(m.date)], ['Kunden-Nr.', c.no], ['Stufe', m.levelName]], body, sigBox(['Buchhaltung']));
};
{ const _dh = docHtml; docHtml = (kind, id) => kind === 'dun' ? dunDoc(id) : _dh(kind, id); }

/* ===================== Anlagenbuchhaltung ===================== */
PAGES.assets = () => {
  const A_ = S.assets, tot = k => r2(A_.filter(a => a.status !== 'abgegangen').reduce((s, a) => s + (k === 'ak' ? a.cost : k === 'afa' ? a.accDepr : assetBook(a)), 0));
  return `<div class="ph"><h2>Anlagenbuchhaltung</h2><div class="pa">${btn('+ Anlage', "A.form('asset')", '', 'asset.edit')}${btn('Abschreibung buchen', "A.form('afa')", 'ghost', 'asset.edit')}${btn('Anlagenspiegel (CSV)', 'A.assetCsv()', 'ghost')}</div></div>
  <div class="kpis">${kpi('Anschaffungskosten', eur(tot('ak')), A_.filter(a => a.status !== 'abgegangen').length + ' Anlagen im Bestand')}${kpi('Kumulierte Abschreibung', eur(tot('afa')), S.afaRuns.length + ' Abschreibungsläufe')}${kpi('Restbuchwert', eur(tot('rest')), '')}</div>` +
    tb([['Nr.', r => '<b>' + esc(r.no) + '</b>'], ['Bezeichnung', r => esc(r.name)], ['Konto', r => esc(r.cls)], ['Anschaffung', r => dt(r.acqDate)], ['AK netto', r => nf(r.cost), 'r'], ['Methode', r => r.method === 'gwg' ? 'GWG sofort' : 'linear ' + r.life + ' J.'], ['Kum. AfA', r => nf(r.accDepr), 'r'], ['Restbuchwert', r => '<b>' + nf(assetBook(r)) + '</b>', 'r'], ['Status', r => pill(r.status)]], A_.slice().reverse(), r => vc('asset', r.id));
};
VIEW.asset = id => { const a = g('assets', id), runs = S.afaRuns.filter(r => a.method === 'linear'); return { title: a.no + ' · ' + a.name, status: a.status, audit: [a.no], gl: [a.no], head: kv([['Anlagekonto', esc(accTxt(a.cls))], ['Anschaffung', dt(a.acqDate)], ['AK netto', eur(a.cost)], ['Steuersatz', a.vatRate + ' %'], ['Methode', a.method === 'gwg' ? 'Sofortabschreibung (GWG)' : 'linear über ' + a.life + ' Jahre (monatsgenau)'], ['Abgeschrieben bis', a.afaUpTo], ['Kum. AfA', eur(a.accDepr)], ['Restbuchwert', eur(assetBook(a))], ['Lieferant / Rechnung', esc((a.vendor || '') + ' ' + (a.invNo || ''))], ['Kostenstelle', esc(a.cc || '')], ['Abgang', a.dispose ? dt(a.dispose.date) + ' · ' + esc(a.dispose.reason) : '']]), body: '', actions: a.status === 'aktiv' || a.status === 'abgeschrieben' ? act('Ausscheiden / Abgang', `A.form('assetout','${id}')`, 'ghost', 'asset.edit') : '' }; };
A.assetCsv = () => dlFile('anlagenspiegel.csv', csvOf(['Nr', 'Bezeichnung', 'Konto', 'Anschaffung', 'AK netto', 'Methode', 'Nutzungsdauer', 'Kum. AfA', 'Restbuchwert', 'Status'], S.assets.map(a => [a.no, a.name, a.cls, a.acqDate, nf(a.cost), a.method, a.life, nf(a.accDepr), nf(assetBook(a)), a.status])), 'text/csv');
FORMS.asset = {
  title: () => 'Anlage anlegen', ok: 'Anlage gebucht', label: 'Zugang buchen',
  init: () => ({ name: '', cost: '', acqDate: today(), cls: '', life: 5, method: 'linear', vat: S.settings.vatStd, counter: mx('bank'), vendor: '', invNo: '', cc: '', note: '' }),
  body: () => row(FL('Bezeichnung', I('name')), FL('Anschaffungskosten netto (€)', I('cost', 'number')), FL('Anschaffungsdatum', I('acqDate', 'date'))) + row(FL('Anlagekonto (Klasse 0)', SEL('cls', accOpts(['A'], true).filter(o => !o[0] || /^0/.test(o[0])))), FL('Abschreibung', SEL('method', [['linear', 'linear (Nutzungsdauer)'], ['gwg', 'Sofortabschreibung GWG bis ' + GWG_LIMIT + ' € netto']], 'redraw()')), F.method === 'linear' ? FL('Nutzungsdauer (Jahre)', I('life', 'number')) : '') +
    row(FL('Steuersatz', SEL('vat', taxCodes().map(c => [c.rate, c.rate + ' %']))), FL('Bezahlt über / Gegenkonto', SEL('counter', [[mx('bank'), accTxt(mx('bank'))], [mx('cash'), accTxt(mx('cash'))], ...ACCOUNTS.filter(a => a[2] === 'P' && /^1/.test(a[0]) && !controlAccs().includes(a[0])).map(a => [a[0], accTxt(a[0])])])), FL('Kostenstelle', SEL('cc', ccOpts()))) + row(FL('Lieferant', I('vendor')), FL('Rechnungsnr.', I('invNo'))) + FL('Notiz', TA('note')) + '<div class="muted small">Der Zugang wird zu den Anschaffungskosten gebucht, die Vorsteuer separat. Die Abschreibung erfolgt direkt auf das Anlagekonto. Bitte Nutzungsdauer nach den amtlichen AfA-Tabellen wählen.</div>',
  submit: () => saveAsset(F)
};
FORMS.afa = { title: () => 'Abschreibung buchen', ok: 'Abschreibung gebucht', label: 'Buchen', init: () => ({ period: prevMonth() }), body: () => FL('Monat (JJJJ-MM)', I('period', 'month')) + '<div class="muted small">Bucht die lineare Abschreibung aller aktiven Anlagen bis einschließlich zum gewählten Monat (monatsgenau ab Anschaffungsmonat). Ein Monat kann nur einmal gebucht werden; fehlende frühere Monate werden nachgeholt.</div>', submit: () => afaRun(F.period) };
FORMS.assetout = { title: () => 'Anlagenabgang', ok: 'Abgang gebucht', label: 'Ausscheiden', init: id => ({ id, date: today(), reason: '' }), body: () => row(FL('Datum', I('date', 'date'))) + FL('Grund (Verkauf, Verschrottung, Verlust …)', TA('reason')) + '<div class="muted small">Der Restbuchwert wird auf ' + esc(accTxt(mx('assetloss'))) + ' gebucht. Einen Verkaufserlös buchen Sie separat als Zahlungseingang bzw. manuelle Buchung.</div>', submit: () => disposeAsset(F.id, F.date, F.reason) };

/* ===================== Schnittstellen ===================== */
PAGES.iface = () => {
  const t = curTab('iface', 'datev'), I_ = UI.ifc || (UI.ifc = { from: today().slice(0, 4) + '-01-01', to: today(), berater: '', mandant: '', sel: Object.keys(EXPORT_SETS).reduce((o, k) => (o[k] = true, o), {}) });
  let h = `<div class="ph"><h2>Schnittstellen</h2></div>` + tabs('iface', [['datev', 'DATEV'], ['export', 'Datenexport'], ['hooks', 'Webhooks (' + S.hooks.length + ')'], ['outbox', 'Ereignis-Ausgang (' + S.outbox.filter(o => o.status !== 'gesendet').length + ')']]);
  if (t === 'datev') {
    h += `<div class="card"><h3>DATEV-Buchungsstapel (EXTF)</h3><div class="fr"><label class="f"><span>von</span><input type="date" value="${I_.from}" onchange="UI.ifc.from=this.value"></label><label class="f"><span>bis</span><input type="date" value="${I_.to}" onchange="UI.ifc.to=this.value"></label>
    <label class="f"><span>Beraternummer</span><input value="${esc(I_.berater)}" oninput="UI.ifc.berater=this.value" inputmode="numeric"></label><label class="f"><span>Mandantennummer</span><input value="${esc(I_.mandant)}" oninput="UI.ifc.mandant=this.value" inputmode="numeric"></label></div>
    <div class="pa">${btn('Buchungsstapel erzeugen', 'A.datev()', '', 'data.export')}</div>
    <div class="muted small" style="margin-top:8px">Format: DATEV-Format Buchungsstapel, Version 700 / Formatversion 12, Sachkontenlänge 4 (SKR03), Währung EUR. Sammelbuchungen werden in Konto/Gegenkonto-Paare aufgeteilt. Für Konten mit DATEV-Steuerautomatik (z. B. Erlös- und Wareneingangskonten) wird der Steuerschlüssel „40“ gesetzt, weil Umsatz- und Vorsteuer hier bereits als eigene Zeilen gebucht sind. <b>Bitte den Import einmal mit Ihrem Steuerberater testen</b> – ein Live-Test mit DATEV war hier nicht möglich.</div></div>`;
  } else if (t === 'export') {
    h += `<div class="card"><h3>Daten exportieren</h3><div class="chkrow">${Object.keys(EXPORT_SETS).map(k => `<label class="chk"><input type="checkbox" ${I_.sel[k] ? 'checked' : ''} onchange="UI.ifc.sel['${k}']=this.checked"> ${esc(EXPORT_SETS[k][0])}</label>`).join('')}</div>
    <div class="pa">${btn('Als JSON exportieren', 'A.jsonExp()', '', 'data.export')}${btn('Kontenplan mit Salden (CSV)', 'A.kpExp()', 'ghost', 'data.export')}${btn('Zum Rapid Start (CSV/Excel)', "A.go('rapid')", 'ghost')}</div><div class="muted small" style="margin-top:8px">Das JSON enthält die gewählten Datensätze unverändert (Dokumente und Bilder nicht – dafür gibt es den ZIP-Export im Bereich Dokumente). Stamm- und Bewegungsdaten als CSV/Excel finden Sie im Rapid Start.</div></div>`;
  } else if (t === 'hooks') {
    h += `<div class="pa" style="margin-bottom:8px">${btn('+ Webhook', "A.form('hook')", '', 'admin.settings')}</div><div class="card small">Webhooks melden Ereignisse (z. B. „Ausgangsrechnung gebucht“) an ein Fremdsystem. Die Meldung wird zusammen mit der Buchung in den Ereignis-Ausgang gestellt und von der Windows-App per HTTPS gesendet (signiert mit HMAC-SHA-256 im Header <code>X-Phytops-Signature</code>). Im Browser ist kein automatischer Versand möglich.</div>` +
      tb([['Bezeichnung', r => '<b>' + esc(r.name) + '</b>'], ['Adresse', r => esc(r.url)], ['Ereignisse', r => r.events.map(e => esc((HOOK_EVENTS.find(x => x[0] === e) || [e, e])[1])).join(', ')], ['Status', r => r.active ? pill('aktiv') : '<span class="pill mute">inaktiv</span>']], S.hooks, r => can('admin.settings') ? `A.form('hook','${r.id}')` : '');
  } else {
    h += `<div class="pa" style="margin-bottom:8px">${btn('Jetzt senden', 'A.sendBox()', '', 'admin.settings')}${btn('Als Datei exportieren', 'A.boxExp()', 'ghost', 'data.export')}${btn('Gesendete entfernen', "A.run(()=>{S.outbox=S.outbox.filter(o=>o.status!=='gesendet');save()},'Entfernt')", 'ghost', 'admin.settings')}</div>` +
      tb([['Zeit', r => dtt(r.ts)], ['Ereignis', r => esc((HOOK_EVENTS.find(x => x[0] === r.event) || [r.event, r.event])[1])], ['Beleg', r => esc(r.payload.no || '')], ['Webhook', r => esc((S.hooks.find(x => x.id === r.hookId) || {}).name || '–')], ['Status', r => pill(r.status) + (r.err ? ' <span class="muted small">' + esc(r.err) + '</span>' : '')]], S.outbox.slice().reverse().slice(0, 200));
  }
  return h;
};
A.datev = () => { try { const e = datevExport(UI.ifc); dlBytes('EXTF_Buchungsstapel_' + UI.ifc.from + '_' + UI.ifc.to + '.csv', 'text/csv', toCp1252(e.text)); toast(e.n + ' Buchungszeilen exportiert'); tx(() => audit('DATEV-Export', 'System', 'DATEV', UI.ifc.from + ' bis ' + UI.ifc.to + ' · ' + e.n + ' Zeilen')); } catch (e) { toast(e.message, 'err'); } };
A.jsonExp = () => { try { const keys = Object.keys(UI.ifc.sel).filter(k => UI.ifc.sel[k]); if (!keys.length) throw new Error('Bitte mindestens einen Datensatz wählen.'); const o = tx(() => exportJson(keys)); dlFile('phytops-export-' + today() + '.json', JSON.stringify(o, null, 1), 'application/json'); } catch (e) { toast(e.message, 'err'); } render(); };
A.kpExp = () => { try { dlFile('kontenplan-salden.csv', csvOf(exportKontenplan()[0], exportKontenplan().slice(1)), 'text/csv'); } catch (e) { toast(e.message, 'err'); } };
A.sendBox = async () => { try { const r = await sendOutbox(); toast(r.note || (r.sent + ' gesendet' + (r.failed ? ', ' + r.failed + ' fehlgeschlagen' : '')), r.failed ? 'err' : ''); } catch (e) { toast(e.message, 'err'); } render(); };
A.boxExp = () => dlFile('ereignisse.ndjson', S.outbox.map(o => JSON.stringify({ id: o.id, ts: o.ts, event: o.event, data: o.payload, hook: (S.hooks.find(h => h.id === o.hookId) || {}).name })).join('\n'), 'application/x-ndjson');
FORMS.hook = {
  title: () => F.id ? 'Webhook bearbeiten' : 'Neuer Webhook', ok: 'Webhook gespeichert', label: 'Speichern',
  init: id => id ? Object.assign({}, g('hooks', id), { events: g('hooks', id).events.slice() }) : { name: '', url: 'https://', secret: '', events: [], active: true },
  body: () => row(FL('Bezeichnung', I('name')), FL('Adresse (https://…)', I('url'))) + FL('Geheimnis für die Signatur (optional)', I('secret', 'password', 'autocomplete="new-password"')) + '<h4>Ereignisse</h4><div class="chkrow">' + HOOK_EVENTS.map(e => `<label class="chk"><input type="checkbox" ${F.events.includes(e[0]) ? 'checked' : ''} onchange="F.events=this.checked?[...F.events,'${e[0]}']:F.events.filter(x=>x!=='${e[0]}')"> ${esc(e[1])}</label>`).join('') + '</div>' + CHK('active', 'aktiv'),
  submit: () => saveHook(F)
};

/* ===================== Dokumente (DMS) und Artikelbilder ===================== */
const fileSize = n => n > 1048576 ? nf(n / 1048576, 1) + ' MB' : nf(n / 1024, 0) + ' KB';
const expPill = d => { if (!d.validUntil) return ''; const left = daysBetween(today(), d.validUntil); return left < 0 ? '<span class="pill bad">abgelaufen ' + dt(d.validUntil) + '</span>' : left <= 60 ? `<span class="pill warn">${dt(d.validUntil)} · ${left} T.</span>` : dt(d.validUntil); };
PAGES.dms = () => {
  const q = UI.dmsType || '', L = dmsCurrent().filter(d => d.type !== 'Artikelbild' && (!q || d.type === q)).slice().reverse(), ex = dmsExpiry(60).filter(x => x.d.type !== 'Artikelbild'), nImg = S.items.filter(i => i.img).length;
  return `<div class="ph"><h2>Dokumente (DMS)</h2><div class="pa"><input class="srch" placeholder="Suchen …" value="${esc(UI.q)}" onchange="UI.q=this.value;render()">${btn('+ Dokument', "A.form('dmsadd')", '', 'dms.edit')}${btn('Artikelbilder importieren', "A.form('imgimp')", 'ghost', 'dms.edit')}${btn('ZIP-Export', 'A.dmsZip()', 'ghost', 'dms.edit')}</div></div>
  ${ex.length ? `<div class="card warnbox"><b>${ex.length} Dokument(e) laufen ab oder sind abgelaufen:</b> ${ex.slice(0, 6).map(x => esc(x.d.title) + ' (' + (x.left < 0 ? 'abgelaufen' : 'in ' + x.left + ' T.') + ')').join(' · ')}</div>` : ''}
  <div class="fr"><label class="f"><span>Dokumentart</span><select onchange="UI.dmsType=this.value;render()"><option value="">alle</option>${DMS_TYPES.filter(t => t !== 'Artikelbild').map(t => `<option ${q === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label><div class="muted small" style="align-self:end;padding-bottom:10px">${nImg} Artikel mit Bild · Bilder verwalten Sie am Artikel.</div></div>` +
    tb([['Nr.', r => '<b>' + esc(r.no) + '</b>'], ['Bezeichnung', r => esc(r.title)], ['Art', r => esc(r.type)], ['Zuordnung', r => esc(dmsRefLabel(r))], ['Datei', r => esc(r.fileName) + ' <span class="muted small">' + fileSize(r.size) + '</span>'], ['V.', r => r.version, 'r'], ['Gültig bis', r => expPill(r)], ['', r => `<a class="lnk" onclick="event.stopPropagation();A.dmsOpen('${r.id}')">öffnen</a>`]], L.filter(r => !UI.q || (r.no + r.title + r.fileName + dmsRefLabel(r)).toLowerCase().includes(UI.q.toLowerCase())), r => vc('dms', r.id));
};
VIEW.dms = id => { const d = g('dms', id), hist = []; let x = d; while (x && x.replaces) { x = S.dms.find(y => y.id === x.replaces); if (x) hist.push(x); }
  return { title: d.no + ' · ' + d.title, status: d.deleted ? 'Gelöscht' : d.replacedBy ? 'Ersetzt' : 'Aktuell', audit: [d.no], head: kv([['Art', esc(d.type)], ['Zuordnung', esc(dmsRefLabel(d))], ['Datei', esc(d.fileName) + ' · ' + fileSize(d.size)], ['Version', d.version], ['Gültig bis', dt(d.validUntil)], ['Abgelegt von', esc(d.byName) + ' · ' + dtt(d.at)], ['Prüfsumme (SHA-256)', `<code style="font-size:11px;word-break:break-all">${d.sha}</code>`], ['Notiz', esc(d.note)], ['Gelöscht', d.deleted ? esc(d.deleted.reason) + ' · ' + dtt(d.deleted.at) : '']]),
    body: hist.length ? '<h4>Frühere Versionen</h4>' + tb([['Nr.', r => esc(r.no)], ['Version', r => r.version], ['Datei', r => esc(r.fileName)], ['Abgelegt', r => dtt(r.at)], ['', r => `<a class="lnk" onclick="A.dmsOpen('${r.id}')">öffnen</a>`]], hist) : '', actions: d.deleted ? '' : act('Öffnen / herunterladen', `A.dmsOpen('${id}')`) + (d.replacedBy ? '' : act('Neue Version hochladen', `A.form('dmsadd',null,'ver','${id}')`, 'ghost', 'dms.edit')) + act('Löschen', `A.form('dmsdel','${id}')`, 'ghost', 'dms.delete') };
};
A.dmsOpen = async id => { try { const r = await dmsRead(id, true); dlBytes(r.d.fileName, r.d.mime, r.data); } catch (e) { toast(e.message, 'err'); } };
A.dmsZip = async () => { try { dlBytes('dokumente-' + today() + '.zip', 'application/zip', await dmsZip()); toast('ZIP erzeugt'); } catch (e) { toast(e.message, 'err'); } };
async function pickDoc(el) { const f = el.files[0]; if (!f) return; try { F.file = { name: f.name, data: await readBytes(f) }; if (!F.title) F.title = f.name.replace(/\.[^.]+$/, ''); } catch (e) { toast('Datei nicht lesbar', 'err'); } redraw(); }
const refOpts = t => t === 'item' ? S.items.map(i => [i.id, i.no + ' ' + i.name]) : t === 'partner' ? S.partners.map(p => [p.id, p.no + ' ' + p.name]) : t === 'batch' ? S.batches.map(b => [b.id, b.no]) : [];
FORMS.dmsadd = {
  title: () => F.replaces ? 'Neue Version hochladen' : 'Dokument ablegen', ok: 'Dokument abgelegt', label: 'Ablegen',
  init: (_, refType, refId) => { const replaces = refType === 'ver' ? refId : '', old = replaces && g('dms', replaces); return old ? { title: old.title, type: old.type, refType: old.refType, refId: old.refId, validUntil: '', note: '', replaces, file: null } : { title: '', type: 'CoA / Analysenzertifikat', refType: refType || 'general', refId: refId || '', validUntil: '', note: '', replaces: '', file: null }; },
  body: () => FL('Datei (PDF, Bild, Office, XML …)', '<input type="file" onchange="pickDoc(this)">') + (F.file ? `<div class="muted small">Gewählt: <b>${esc(F.file.name)}</b> · ${fileSize(F.file.data.length)}</div>` : '') + row(FL('Bezeichnung', I('title')), FL('Dokumentart', SEL('type', DMS_TYPES.filter(t => t !== 'Artikelbild'), 'redraw()', F.replaces ? 'disabled' : ''))) +
    (F.replaces ? '' : row(FL('Zuordnung', SEL('refType', DMS_REFS, "F.refId='';redraw()")), F.refType !== 'general' ? FL('Bezug', SEL('refId', [['', '– wählen –'], ...refOpts(F.refType)])) : '')) + row(FL('Gültig bis (z. B. Zertifikat, Erlaubnis)', I('validUntil', 'date')), FL('Notiz', I('note'))) +
    '<div class="muted small">Die Datei bleibt auf diesem Gerät; im Audit Trail werden Name, Ablage und Prüfsumme festgehalten. Beim Öffnen wird die Prüfsumme kontrolliert. Erlaubt bis 15 MB.</div>',
  submit: () => { if (!F.file) throw new Error('Bitte eine Datei wählen.'); return dmsAdd(F); }
};
FORMS.dmsdel = { title: () => 'Dokument löschen', ok: 'Dokument gelöscht', label: 'Löschen', init: id => ({ id, reason: '' }), body: () => FL('Löschgrund (Pflicht)', TA('reason')) + '<div class="muted small">Die Datei wird entfernt, der Eintrag samt Grund bleibt im Audit Trail.</div>', submit: () => dmsDelete(F.id, F.reason) };

/* Artikelbilder: Miniaturen, Ansicht, Upload, Stapelimport */
const BLOBURL = new Map();
const thumbOf = it => it && it.img ? `<img class="th" data-th="${it.img}" alt="">` : '';
async function hydrate() {
  for (const el of document.querySelectorAll('img[data-th]:not([src])')) {
    const id = el.dataset.th, big = el.dataset.big, key = (big ? 'b:' : 't:') + id; let u = BLOBURL.get(key);
    if (!u) { const d = (S.dms || []).find(x => x.id === id); let b = !big && await BLOBS.get('th:' + id) || (d && await BLOBS.get(d.sha)); if (!b) continue; u = URL.createObjectURL(new Blob([b], { type: !big && await BLOBS.get('th:' + id) ? 'image/jpeg' : (d && d.mime) || 'image/jpeg' })); BLOBURL.set(key, u); }
    el.src = u;
  }
}
{ const _r = render; render = function () { _r.apply(this, arguments); hydrate(); }; const _dm = drawModal; drawModal = function () { _dm.apply(this, arguments); hydrate(); }; }
async function makeThumb(u8, mime) {
  try { const bm = await createImageBitmap(new Blob([u8], { type: mime })), s = Math.min(1, 220 / Math.max(bm.width, bm.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(bm.width * s)); c.height = Math.max(1, Math.round(bm.height * s)); c.getContext('2d').drawImage(bm, 0, 0, c.width, c.height); const b = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.82)); return b ? new Uint8Array(await b.arrayBuffer()) : null; } catch (e) { return null; }
}
const mimeOf = n => DMS_EXT[extOf(n)] || 'image/jpeg';
async function imgPick(el) { const f = el.files[0]; if (!f) return; try { F.file = { name: f.name, data: await readBytes(f) }; } catch (e) { toast('Datei nicht lesbar', 'err'); } redraw(); }
FORMS.itemimg = {
  title: () => 'Artikelbild · ' + g('items', F.id).no, ok: 'Bild gespeichert', label: 'Speichern',
  init: id => ({ id, file: null }),
  body: () => FL('Bild (PNG, JPG, WEBP, GIF · bis 8 MB)', '<input type="file" accept="image/*" onchange="imgPick(this)">') + (F.file ? `<div class="muted small">Gewählt: <b>${esc(F.file.name)}</b> · ${fileSize(F.file.data.length)}</div>` : '') + '<div class="muted small">Ein vorhandenes Bild wird als neue Version ersetzt; das alte bleibt in der Dokumentenhistorie.</div>',
  submit: async () => { if (!F.file) throw new Error('Bitte ein Bild wählen.'); const th = await makeThumb(F.file.data, mimeOf(F.file.name)); await setItemImage(F.id, F.file, th); }
};
FORMS.imgimp = {
  title: () => 'Artikelbilder importieren', ok: r => r + ' Bild(er) importiert', label: 'Importieren',
  init: () => ({ files: [], plan: null }),
  body: () => FL('Bilddateien (mehrere wählbar) – Dateiname = Artikelnummer, z. B. A-1001.jpg', '<input type="file" accept="image/*" multiple onchange="imgMulti(this)">') + (F.plan ? `<div class="card small"><b>${F.plan.ok.length}</b> zugeordnet · <b>${F.plan.none.length}</b> ohne Artikel · <b>${F.plan.dup.length}</b> doppelt · <b>${F.plan.bad.length}</b> kein Bild</div>` + (F.plan.ok.length ? tb([['Datei', r => esc(r.name)], ['Artikel', r => esc(r.item.no + ' ' + r.item.name)], ['Ersetzt', r => r.item.img ? 'bestehendes Bild' : '']], F.plan.ok) : '') + (F.plan.none.length ? '<h4>Keinem Artikel zugeordnet (wird übersprungen)</h4><div class="muted small">' + F.plan.none.map(x => esc(x.name)).join(', ') + '</div>' : '') + (F.plan.dup.length ? '<h4>Doppelt (wird übersprungen)</h4><div class="muted small">' + F.plan.dup.map(x => esc(x.name) + ' → ' + esc(x.item.no) + ' (bereits ' + esc(x.first) + ')').join(', ') + '</div>' : '') + (F.plan.bad.length ? '<h4>Kein Bildformat</h4><div class="muted small">' + F.plan.bad.map(x => esc(x.name)).join(', ') + '</div>' : '') : ''),
  submit: async () => { if (!F.plan || !F.plan.ok.length) throw new Error('Keine Datei ist einem Artikel zugeordnet.'); let n = 0; const err = []; for (const m of F.plan.ok) { const f = F.files.find(x => x.name === m.name); try { await setItemImage(m.item.id, f, await makeThumb(f.data, mimeOf(f.name))); n++; } catch (e) { err.push(m.name + ': ' + e.message); } } if (err.length) throw new Error(n + ' Bild(er) importiert, ' + err.length + ' fehlgeschlagen – ' + err.slice(0, 3).join(' | ')); return n; }
};
async function imgMulti(el) { try { F.files = []; for (const f of el.files) F.files.push({ name: f.name, data: await readBytes(f) }); F.plan = matchImageNames(F.files.map(f => f.name)); } catch (e) { toast('Dateien nicht lesbar', 'err'); } redraw(); }

/* Dokumente und Bild an Artikel, Partner, Charge */
const docsBlock = (k, id) => { const L = dmsFor(k, id).filter(d => d.type !== 'Artikelbild'); return `<h4>Dokumente</h4>` + (L.length ? tb([['Nr.', r => '<b>' + esc(r.no) + '</b>'], ['Bezeichnung', r => esc(r.title)], ['Art', r => esc(r.type)], ['Gültig bis', r => expPill(r)], ['', r => `<a class="lnk" onclick="A.dmsOpen('${r.id}')">öffnen</a>`]], L) : '<div class="muted small">Keine Dokumente abgelegt.</div>'); };
['item', 'partner', 'batch'].forEach(k => {
  const o = VIEW[k]; VIEW[k] = id => {
    const v = o(id), it = k === 'item' ? g('items', id) : null;
    if (it) { v.head = (it.img ? `<div class="itimg"><img data-th="${it.img}" data-big="1" alt="Artikelbild"></div>` : '') + v.head; v.actions = (v.actions || '') + act(it.img ? 'Bild ändern' : 'Bild hochladen', `A.form('itemimg','${id}')`, 'ghost', 'dms.edit') + (it.img ? act('Bild entfernen', `A.run(()=>removeItemImage('${id}').then(()=>{render();drawModal()}).catch(e=>toast(e.message,'err')),'Bild wird entfernt')`, 'ghost', 'dms.delete') : ''); }
    v.body = (v.body || '') + docsBlock(k, id); v.actions = (v.actions || '') + act('+ Dokument', `A.form('dmsadd',null,'${k}','${id}')`, 'ghost', 'dms.edit'); return v;
  };
});

/* Aufgabenliste und Dashboard ergänzen */
{
  const _t = tasks; tasks = function () {
    const T = _t.apply(this, arguments), add = (perm, page, text, id, kind) => { if (can(perm)) T.push({ page, text, id, kind }); };
    S.invc.filter(c => c.status === 'Gezählt').forEach(c => add('inv.post', 'invc', 'Inventur ' + c.no + ' – Differenzen prüfen und buchen', c.id, 'invc'));
    S.invc.filter(c => c.status === 'Zählung').forEach(c => add('inv.count', 'invc', 'Inventur ' + c.no + ' – Zählung erfassen', c.id, 'invc'));
    const nb = S.bank.filter(l => l.status === 'offen').length; if (nb) add('bank.post', 'bank', nb + ' Bankzeile(n) zuordnen', 'bank', 'bank');
    dmsExpiry(30).filter(x => x.d.type !== 'Artikelbild').forEach(x => add('dms.edit', 'dms', 'Dokument ' + x.d.no + ' „' + x.d.title + '“ ' + (x.left < 0 ? 'ist abgelaufen' : 'läuft in ' + x.left + ' Tagen ab'), x.d.id, 'dms'));
    if (S.assets.some(a => a.status === 'aktiv' && a.method === 'linear' && a.acqDate.slice(0, 7) <= prevMonth()) && !S.afaRuns.some(r => r.period === prevMonth() && !r.reversed)) add('asset.edit', 'assets', 'Abschreibung für ' + prevMonth().slice(5) + '/' + prevMonth().slice(0, 4) + ' buchen', 'afa', 'afa');
    return T;
  };
  const _tk = A.task; A.task = function (i) { const t = tasks()[i]; if (t && ['invc', 'bank', 'dms', 'afa'].includes(t.kind)) { go(t.page); return; } return _tk.call(A, i); };
}

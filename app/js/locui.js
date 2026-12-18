'use strict';
/* Phytops ERP – Lagerorte, Lagerplätze und Umlagerungen (Oberfläche) */
const locOpts = pred => S.locations.filter(l => l.active && (!pred || pred(l))).map(l => [l.id, l.no + ' · ' + l.name]);
const binOpts = (locId, req) => [['', req ? '– Platz wählen –' : '– ohne Platz –'], ...S.bins.filter(b => b.locId === locId && b.active).map(b => [b.id, b.no + (b.name ? ' · ' + b.name : '')])];
/* Lagerort- und Lagerplatzauswahl (zwei Felder); pl/pb = Pfade im Formularobjekt F */
function LOCSEL(pl, pb, pred) {
  const lid = gv(pl) || '', l = locOf(lid), hasBins = l && (l.useBins || S.bins.some(b => b.locId === l.id && b.active));
  return `<span class="locsel">${SEL(pl, [['', '– Lagerort –'], ...locOpts(pred)], `sv('${pb}','');redraw()`)}${hasBins ? SEL(pb, binOpts(lid, l.useBins)) : ''}</span>`;
}
const locPill = l => `<span class="pill ${l.avail ? 'ok' : l.type === 'Quarantäne' ? 'warn' : l.type === 'Gesperrt' ? 'bad' : 'info'}">${esc(l.type)}${l.avail ? ' · lieferfähig' : ''}</span>`;

FORMS.loc = {
  title: () => F.id ? 'Lagerort bearbeiten' : 'Neuer Lagerort', ok: 'Lagerort gespeichert', label: 'Speichern',
  init: id => id ? Object.assign({}, g('locations', id)) : { no: '', name: '', type: 'Lager', avail: true, useBins: false, active: true },
  body: () => row(FL('Kürzel', I('no')), FL('Bezeichnung', I('name')), FL('Typ', SEL('type', LOC_TYPES, 'redraw()'))) +
    '<div class="chkrow">' + ((F.type === 'Lager' || F.type === 'Versand') ? CHK('avail', 'lieferfähig (Bestand darf geliefert und verbraucht werden)') : '') + CHK('useBins', 'mit Lagerplätzen führen (Platz ist dann bei jeder Buchung Pflicht)') + CHK('active', 'aktiv') + '</div>' +
    (F.useBins && F.id ? FL('Standardplatz für automatische Umlagerungen', SEL('defBin', [['', '– erster aktiver Platz –'], ...S.bins.filter(b => b.locId === F.id && b.active).map(b => [b.id, b.no])])) : '') +
    '<div class="muted small">Lieferfähig sind nur Lagerorte vom Typ Lager/Versand. Ware in Quarantäne- oder Sperrlagern wird weder geliefert noch verbraucht. Welche Lagerorte für Wareneingang, Freigabe und Sperre gelten, legen Sie über „Standardlagerorte“ fest.</div>',
  submit: () => saveLoc(F)
};
FORMS.bin = {
  title: () => F.id ? 'Lagerplatz bearbeiten' : 'Neuer Lagerplatz', ok: 'Lagerplatz gespeichert', label: 'Speichern',
  init: id => id ? Object.assign({}, g('bins', id)) : { locId: UI.locSel || (S.locations[0] || {}).id || '', no: '', name: '', active: true },
  body: () => row(FL('Lagerort', SEL('locId', locOpts(), 'live()', F.id ? 'disabled' : '')), FL('Lagerplatz', I('no')), FL('Bezeichnung (optional)', I('name'))) + (F.id ? '<div class="chkrow">' + CHK('active', 'aktiv') + '</div>' : ''),
  submit: () => saveBin(F)
};
FORMS.binser = {
  title: 'Lagerplätze als Serie anlegen', ok: 'Lagerplätze angelegt', label: 'Anlegen',
  init: () => ({ locId: UI.locSel || (S.locations[0] || {}).id || '', prefix: 'A-', from: 1, to: 10, width: 2 }),
  body: () => FL('Lagerort', SEL('locId', locOpts())) + row(FL('Präfix', I('prefix')), FL('von', I('from', 'number')), FL('bis', I('to', 'number')), FL('Stellen', I('width', 'number'))) + '<div class="muted small" id="live"></div>',
  submit: () => saveBinSeries(F), after: n => toast(n + ' Lagerplätze neu angelegt')
};
LIVE.binser = () => { const e = document.getElementById('live'), a = parseInt(F.from), b = parseInt(F.to), w = Math.max(1, parseInt(F.width) || 2); if (e) e.textContent = a >= 0 && b >= a ? 'Beispiel: ' + (F.prefix || '').toUpperCase() + String(a).padStart(w, '0') + ' … ' + (F.prefix || '').toUpperCase() + String(b).padStart(w, '0') + ' (' + (b - a + 1) + ' Plätze)' : ''; };

FORMS.locmap = {
  title: 'Standardlagerorte', ok: 'Standardlagerorte gespeichert', label: 'Speichern',
  init: () => Object.assign({ recv: '', release: '', block: '' }, S.settings.locMap || {}),
  body: () => FL('Wareneingang und Fertigware (z. B. Quarantänelager)', SEL('recv', [['', '– keiner (bei jeder Buchung wählen) –'], ...locOpts(l => !l.avail)])) + FL('Nach QS-Freigabe automatisch umlagern nach (lieferfähig)', SEL('release', [['', '– keine automatische Umlagerung –'], ...locOpts(l => l.avail)])) + FL('Nach QS-Sperre automatisch umlagern nach (z. B. Sperrlager)', SEL('block', [['', '– keine automatische Umlagerung –'], ...locOpts(l => !l.avail)])) + '<div class="muted small">Alles ist optional. Ohne Standardlagerort wählen Sie den Lagerort bei jedem Wareneingang selbst, und es erfolgt keine automatische Umlagerung. Bei Orten mit Platzführung gilt der Standardplatz bzw. der erste aktive Platz.</div>',
  submit: () => setLocMap(F)
};
/* ----- Umlagerung ----- */
const trBatches = () => S.batches.filter(b => b.qty > 0 && b.status !== 'Vernichtet').sort((a, b) => itemOf(a.itemId).no.localeCompare(itemOf(b.itemId).no) || (a.expiry || '').localeCompare(b.expiry || ''));
function trLine(bid) { const l = { batchId: bid || '', from: '', qty: '', toLoc: '', toBin: '' }; trPick(l); return l; }
function trPick(l) { const b = S.batches.find(x => x.id === l.batchId); if (!b) { l.from = ''; return; } const p = posOf(b)[0]; l.from = p ? p.loc + '|' + (p.bin || '') : ''; l.qty = p ? p.qty : ''; }
function trAdd() { F.lines.push(trLine('')); redraw(); }
function trDel(i) { F.lines.splice(i, 1); if (!F.lines.length) F.lines.push(trLine('')); redraw(); }
FORMS.tr = {
  title: 'Umlagerung buchen', ok: 'Umlagerung gebucht', label: 'Umlagern',
  init: bid => ({ date: today(), reason: '', lines: [trLine(bid)] }),
  body: () => row(FL('Datum', I('date', 'date')), FL('Grund / Bemerkung', I('reason'))) +
    `<table class="le"><thead><tr><th>Charge</th><th>Von (Lagerort / Platz, Menge)</th><th>Menge</th><th>Nach (Lagerort / Platz)</th><th></th></tr></thead><tbody>${F.lines.map((l, i) => { const b = S.batches.find(x => x.id === l.batchId);
      return `<tr><td>${SEL('lines.' + i + '.batchId', [['', '– Charge –'], ...trBatches().map(x => [x.id, x.no + ' · ' + itemOf(x.itemId).no + ' · ' + batchState(x)])], `trPick(F.lines[${i}]);redraw()`)}</td>
      <td>${b ? SEL('lines.' + i + '.from', posOf(b).map(p => [p.loc + '|' + (p.bin || ''), locName(p.loc, p.bin) + ' · ' + nq(p.qty) + ' ' + itemOf(b.itemId).uom])) : ''}</td>
      <td>${I('lines.' + i + '.qty', 'number')}</td><td>${LOCSEL('lines.' + i + '.toLoc', 'lines.' + i + '.toBin')}</td><td><button class="x" onclick="trDel(${i})">✕</button></td></tr>`; }).join('')}</tbody></table><button class="btn sm ghost" onclick="trAdd()">+ Position</button>
    <div class="muted small">Eine Umlagerung ändert weder Menge noch Wert der Charge und erzeugt keine Sachkontenbuchung. Nicht freigegebene oder abgelaufene Ware darf nicht in einen lieferfähigen Lagerort gelegt werden.</div>`,
  submit: () => postTransfer(Object.assign({}, F, { lines: F.lines.map(l => ({ batchId: l.batchId, qty: l.qty, fromLoc: (l.from || '|').split('|')[0], fromBin: (l.from || '|').split('|')[1] || '', toLoc: l.toLoc, toBin: l.toBin })) })), after: id => A.view('tr', id)
};
VIEW.tr = id => { const d = g('tr', id); return { title: d.no + ' · Umlagerung', status: d.status, audit: [d.no], head: kv([['Datum', dt(d.date)], ['Grund', esc(d.reason)], ['Gebucht von', esc(userName(d.by))]]),
  body: tb([['Charge', r => lnk('batch', r.batchId, r.batchNo)], ['Artikel', r => esc(itemOf(r.itemId).no + ' ' + itemOf(r.itemId).name)], ['Menge', r => nq(r.qty) + ' ' + esc(itemOf(r.itemId).uom), 'r'], ['Von', r => esc(locName(r.fromLoc, r.fromBin))], ['Nach', r => esc(locName(r.toLoc, r.toBin))]], d.lines), actions: '' }; };
PAGES.transfers = () => listPage('Umlagerungen', btn('+ Umlagerung', "A.form('tr')", '', 'stock.move'), [['Nr.', r => '<b>' + esc(r.no) + '</b>'], ['Datum', r => dt(r.date)], ['Positionen', r => r.lines.map(l => esc(l.batchNo + ' ' + nq(l.qty) + ' ' + locName(l.fromLoc, l.fromBin) + ' → ' + locName(l.toLoc, l.toBin))).join('<br>')], ['Grund', r => esc(r.reason)], ['Von', r => esc(userName(r.by))]], S.tr.slice().reverse(), r => vc('tr', r.id), r => r.no + r.reason + r.lines.map(l => l.batchNo).join(' '));

/* ----- Seite Lagerorte & Lagerplätze ----- */
UI.locSel = '';
PAGES.locations = () => {
  const t = curTab('loc', 'orte'), sums = stockByLoc(), am = S.settings.autoMove !== false;
  const acts = `<input class="srch" placeholder="Suchen …" value="${esc(UI.q)}" onchange="UI.q=this.value;render()">` + (t === 'orte' ? btn('+ Lagerort', "A.form('loc')", '', 'loc.edit') : btn('+ Lagerplatz', "A.form('bin')", '', 'loc.edit') + btn('Serie anlegen', "A.form('binser')", 'ghost', 'loc.edit'));
  let h = `<div class="ph"><h2>Lagerorte &amp; Lagerplätze</h2><div class="pa">${acts}</div></div>` + tabs('loc', [['orte', 'Lagerorte (' + S.locations.length + ')'], ['plaetze', 'Lagerplätze (' + S.bins.length + ')']]);
  if (t === 'orte') {
    const lm = S.settings.locMap || {}, nm = k => lm[k] && locOf(lm[k]) ? '<b>' + esc(locOf(lm[k]).no) + '</b>' : muted('nicht festgelegt');
    h += `<div class="card small">Standardlagerorte – Wareneingang: ${nm('recv')} · nach Freigabe: ${nm('release')} · nach Sperre: ${nm('block')}. Automatische Umlagerung nach QS: <b>${am ? 'an' : 'aus'}</b> ${can('admin.settings') ? `<a class="lnk" onclick="A.run(()=>setAutoMove(${!am}),'Einstellung gespeichert')">${am ? 'ausschalten' : 'einschalten'}</a>` : ''} ${btn('Standardlagerorte festlegen', "A.form('locmap')", 'ghost', 'loc.edit')}</div>` + (S.locations.length ? '' : '<div class="empty">Noch keine Lagerorte. Legen Sie zuerst Ihre Lagerorte an (z. B. Quarantänelager, Hauptlager, Sperrlager) – ohne Lagerort ist kein Wareneingang buchbar.</div>') +
      tb([['Lagerort', r => '<b>' + esc(r.no) + '</b> ' + esc(r.name)], ['Typ', r => locPill(r) + (r.active ? '' : ' <span class="pill mute">gesperrt</span>')], ['Plätze', r => r.useBins ? 'Pflicht · ' + S.bins.filter(b => b.locId === r.id).length : S.bins.filter(b => b.locId === r.id).length ? 'optional · ' + S.bins.filter(b => b.locId === r.id).length : muted('keine')], ['Chargen', r => (sums[r.id] ? sums[r.id].batches.size : 0), 'r'], ['Bestand', r => sums[r.id] ? sumTxt(sums[r.id].qty) : '–', 'r'], ['Wert', r => sums[r.id] ? eur(sums[r.id].value) : '–', 'r']],
        S.locations.filter(l => !UI.q || (l.no + l.name).toLowerCase().includes(UI.q.toLowerCase())), r => `A.form('loc','${r.id}')`);
  } else {
    h += tb([['Lagerort', r => '<b>' + esc((locOf(r.locId) || {}).no) + '</b>'], ['Lagerplatz', r => '<b>' + esc(r.no) + '</b>'], ['Bezeichnung', r => esc(r.name)], ['Status', r => r.active ? '' : '<span class="pill mute">gesperrt</span>'], ['Chargen', r => S.batches.filter(b => posOf(b).some(p => p.bin === r.id)).length, 'r'], ['Bestand', r => { const m = {}; S.batches.forEach(b => posOf(b).forEach(p => { if (p.bin === r.id) { const u = itemOf(b.itemId).uom; m[u] = r3((m[u] || 0) + p.qty); } })); return sumTxt(m); }, 'r']],
      S.bins.filter(x => !UI.q || ((locOf(x.locId) || {}).no + x.no + x.name).toLowerCase().includes(UI.q.toLowerCase())).sort((a, b) => ((locOf(a.locId) || {}).no + a.no).localeCompare((locOf(b.locId) || {}).no + b.no)), r => `A.form('bin','${r.id}')`);
  }
  return h;
};

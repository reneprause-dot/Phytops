'use strict';
/* Phytops ERP – Bestandsliste (Chargenverwaltung) und Chargenstatus */
UI.stk = { asOf: '', item: '', zero: false, loc: '' };
const locTxt = (r, sep) => (r.locs || []).map(p => '<span class="nw">' + esc(locName(p.loc, p.bin)) + (r.locs.length > 1 ? ' ' + muted(nq(p.qty)) : '') + '</span>').join(sep || '<br>') || muted('–');
const STATE_CLS = { Quarantäne: 'warn', Freigegeben: 'ok', Gesperrt: 'bad', Abgelaufen: 'bad', Verbraucht: 'mute', Vernichtet: 'bad' };
const statePill = s => `<span class="pill ${STATE_CLS[s] || 'info'}">${esc(s)}</span>`;
const sumTxt = m => Object.keys(m).map(u => nq(m[u]) + ' ' + esc(u)).join(' · ') || '–';
const stkOpts = st => ({ asOf: UI.stk.asOf, itemId: UI.stk.item, state: st, zero: UI.stk.zero, locId: UI.stk.loc });
const stkText = r => r.it.no + ' ' + r.it.name + ' ' + r.b.no + ' ' + r.b.vendorLot + ' ' + r.state;
function stkExpiry(r) {
  if (!r.b.expiry) return '';
  const w = S.settings.expiryWarn; let tag = '';
  if (r.qty > 1e-9) tag = r.days < 0 ? ' <span class="pill bad">abgelaufen</span>' : r.days <= w ? ' <span class="pill warn">' + r.days + ' T</span>' : ' ' + muted(r.days + ' T');
  return dt(r.b.expiry) + tag;
}
function stkCsv() {
  const rows = stockList(stkOpts(curTab('stkst', 'alle'))).filter(r => !UI.q || stkText(r).toLowerCase().includes(UI.q.toLowerCase()));
  const head = ['Artikel-Nr.', 'Artikel', 'Charge', 'Herstellercharge', 'Status', 'Verfall', 'Restlaufzeit (Tage)', 'Menge', 'ME', 'Einstand je ME', 'Wert (EUR)', 'Lagerort', 'Herkunft', 'Eingang'];
  dlFile('bestandsliste-' + (UI.stk.asOf || today()) + '.csv', csvOf(head, rows.map(r => [r.it.no, r.it.name, r.b.no, r.b.vendorLot, r.state, r.b.expiry || '', r.days ?? '', String(r.qty).replace('.', ','), r.it.uom, String(r.unit).replace('.', ','), String(r.value).replace('.', ','), (r.locs || []).map(p => locName(p.loc, p.bin) + (r.locs.length > 1 ? ' (' + String(p.qty).replace('.', ',') + ')' : '')).join(' + '), ({ WE: 'WE ', FA: 'FA ', ER: 'AB ' }[r.b.src] || '') + r.b.srcNo, r.b.date])), 'text/csv;charset=utf-8');
}
function stkFilters() {
  const items = S.items.filter(i => S.batches.some(b => b.itemId === i.id));
  return `<div class="card"><div class="pa" style="flex-wrap:wrap;gap:10px;align-items:end">
    <label class="f"><span>Artikel</span><select onchange="UI.stk.item=this.value;render()"><option value="">Alle Artikel</option>${items.map(i => `<option value="${i.id}" ${UI.stk.item === i.id ? 'selected' : ''}>${esc(i.no + ' ' + i.name)}</option>`).join('')}</select></label>
    <label class="f"><span>Lagerort</span><select onchange="UI.stk.loc=this.value;render()"><option value="">Alle Lagerorte</option>${S.locations.map(l => `<option value="${l.id}" ${UI.stk.loc === l.id ? 'selected' : ''}>${esc(l.no + ' · ' + l.name)}</option>`).join('')}</select></label>
    <label class="f"><span>Stichtag (leer = aktuell)</span><input type="date" value="${UI.stk.asOf}" max="${today()}" onchange="UI.stk.asOf=this.value;render()"></label>
    <label class="f"><span>&nbsp;</span><span><input type="checkbox" ${UI.stk.zero ? 'checked' : ''} onchange="UI.stk.zero=this.checked;render()"> auch Chargen ohne Bestand</span></label>
  </div>${UI.stk.asOf ? `<div class="muted small" style="margin-top:6px">Stichtagsbestand ${dt(UI.stk.asOf)}: Mengen und Werte aus den Artikelposten, QS-Status aus dem Audit Trail zum Stichtag.</div>` : ''}</div>`;
}
function stkListTab() {
  const st = curTab('stkst', 'alle'), all = stockList({ asOf: UI.stk.asOf, itemId: UI.stk.item, zero: true, locId: UI.stk.loc });
  const cnt = k => all.filter(r => r.state === k).length, withStock = all.filter(r => r.qty > 1e-9).length;
  const chips = [['alle', 'Alle mit Bestand (' + withStock + ')'], ...['Quarantäne', 'Freigegeben', 'Gesperrt', 'Abgelaufen'].map(k => [k, k + ' (' + cnt(k) + ')']), ['Verbraucht', 'Verbraucht (' + cnt('Verbraucht') + ')'], ['Vernichtet', 'Vernichtet (' + cnt('Vernichtet') + ')']];
  const rows = stockList(stkOpts(st)).filter(r => !UI.q || stkText(r).toLowerCase().includes(UI.q.toLowerCase())), sm = stockSums(rows);
  return stkFilters() + tabs('stkst', chips) + `<div class="muted small cnt">${rows.length} Chargen · ${sumTxt(sm.byUom)} · Wert ${eur(sm.value)}</div>` +
    tb([['Artikel', r => '<b>' + esc(r.it.no) + '</b> ' + esc(r.it.name)], ['Charge', r => '<b class="nw">' + esc(r.b.no) + '</b>'], ['Herstellercharge', r => esc(r.b.vendorLot)], ['Status', r => statePill(r.state)], ['Lagerort', r => locTxt(r)], ['Verfall / Restlaufzeit', stkExpiry], ['Menge', r => '<span class="nw">' + nq(r.qty) + ' ' + esc(r.it.uom) + '</span>', 'r'], ['Einstand/ME', r => r.qty > 1e-9 ? nf(r.unit) : '', 'r'], ['Wert', r => '<span class="nw">' + eur(r.value) + '</span>', 'r'], ['Herkunft', r => '<span class="nw">' + ({ WE: 'WE ', FA: 'FA ', ER: 'AB ' }[r.b.src] || '') + esc(r.b.srcNo) + '</span>' + '<br>' + muted(dt(r.b.date))]], rows, r => vc('batch', r.b.id)) +
    `<div class="card sum2"><b>Summe:</b> ${rows.length} Chargen · ${sumTxt(sm.byUom)} · <b>Wert ${eur(sm.value)}</b></div>`;
}
function stkStatusTab() {
  const all = stockList({ asOf: UI.stk.asOf, itemId: UI.stk.item, zero: true, locId: UI.stk.loc });
  const kp = k => { const r = all.filter(x => x.state === k), sm = stockSums(r); return kpi(k, r.length + ' Charge(n)', sumTxt(sm.byUom) + ' · ' + eur(sm.value), k === 'Gesperrt' || k === 'Abgelaufen' ? (r.length ? 'bad' : '') : k === 'Freigegeben' ? 'good' : '', `UI.tab['stock']='charge';UI.tab['stkst']='${k}';render()`); };
  const items = S.items.filter(i => all.some(r => r.it.id === i.id)), cell = (i, k) => { const q = r3(all.filter(r => r.it.id === i.id && r.state === k).reduce((a, r) => a + r.qty, 0)); return q ? nq(q) : muted('–'); };
  const hist = S.audit.filter(e => e.objType === 'Charge' && /^(Chargenentscheidung|Charge vernichtet)/.test(e.action)).slice(-15).reverse();
  return stkFilters() + `<div class="kpis">${BATCH_STATES.map(kp).join('')}</div>
  <div class="card"><h3>Menge je Artikel und Chargenstatus</h3>${tb([['Artikel', i => '<b>' + esc(i.no) + '</b> ' + esc(i.name)], ...['Quarantäne', 'Freigegeben', 'Gesperrt', 'Abgelaufen'].map(k => [k, i => cell(i, k), 'r']), ['ME', i => esc(i.uom)]], items)}</div>
  <div class="card"><h3>So läuft der Chargenstatus</h3><div class="small"><p><b>Quarantäne</b> – jede Charge startet nach Wareneingang bzw. Fertigung in Quarantäne und ist nicht lieferbar.<br>
  <b>Freigegeben</b> – nur durch die QS mit Prüfpunkten, CoA, THC/CBD und E-Signatur (Vier-Augen-Prinzip). Nur freigegebene, nicht abgelaufene Chargen werden nach FEFO (kürzestes Verfallsdatum zuerst) geliefert oder verbraucht.<br>
  <b>Gesperrt</b> – QS-Entscheidung gegen die Freigabe. Gesperrte Chargen können mit Zeugen vernichtet werden.<br>
  <b>Abgelaufen</b> – ergibt sich automatisch aus dem Verfallsdatum, die Charge ist nicht mehr lieferbar.<br>
  <b>Verbraucht / Vernichtet</b> – Bestand ist aufgebraucht bzw. vernichtet (Vernichtungsprotokoll mit Zeuge).</p></div></div>
  <div class="card"><h3>Letzte Statusentscheidungen</h3>${tb([['Zeit', r => dtt(r.ts)], ['Charge', r => '<b>' + esc(r.objId) + '</b>'], ['Entscheidung', r => esc(r.action.replace('Chargenentscheidung: ', ''))], ['Benutzer', r => esc(r.userName)], ['Begründung', r => esc(r.details)]], hist, r => { const b = S.batches.find(x => x.no === r.objId); return b ? vc('batch', b.id) : ''; })}</div>`;
}
/* Bestand je Lagerort und Lagerplatz */
function stkLocTab() {
  const rows = stockPosRows({ asOf: UI.stk.asOf, itemId: UI.stk.item, locId: UI.stk.loc }).filter(r => !UI.q || (r.it.no + r.it.name + r.b.no + r.b.vendorLot + locName(r.loc, r.bin)).toLowerCase().includes(UI.q.toLowerCase())), sm = {}, byLoc = {};
  rows.forEach(r => { const k = r.loc; (byLoc[k] = byLoc[k] || { qty: {}, value: 0, n: 0 }); byLoc[k].qty[r.it.uom] = r3((byLoc[k].qty[r.it.uom] || 0) + r.qty); byLoc[k].value = r2(byLoc[k].value + r.value); byLoc[k].n++; sm[r.it.uom] = r3((sm[r.it.uom] || 0) + r.qty); });
  const locs = S.locations.filter(l => byLoc[l.id]);
  return stkFilters() + `<div class="kpis">${locs.map(l => kpi(l.no + ' · ' + l.name, sumTxt(byLoc[l.id].qty), byLoc[l.id].n + ' Position(en) · ' + eur(byLoc[l.id].value), l.avail ? 'good' : l.type === 'Gesperrt' ? 'bad' : '', `UI.stk.loc='${l.id}';render()`)).join('') || '<div class="empty">Kein Bestand.</div>'}</div>` +
    `<div class="muted small cnt">${rows.length} Lagerpositionen · ${sumTxt(sm)} · Wert ${eur(r2(rows.reduce((a, r) => a + r.value, 0)))}</div>` +
    tb([['Lagerort', r => '<b class="nw">' + esc((locOf(r.loc) || {}).no || '?') + '</b> ' + muted((locOf(r.loc) || {}).avail ? 'lieferfähig' : '')], ['Platz', r => '<span class="nw">' + esc(r.bin && binOf(r.bin) ? binOf(r.bin).no : '–') + '</span>'], ['Artikel', r => '<b>' + esc(r.it.no) + '</b> ' + esc(r.it.name)], ['Charge', r => '<b class="nw">' + esc(r.b.no) + '</b>'], ['Status', r => statePill(r.state)], ['Verfall', r => dt(r.b.expiry)], ['Menge', r => '<span class="nw">' + nq(r.qty) + ' ' + esc(r.it.uom) + '</span>', 'r'], ['Wert', r => '<span class="nw">' + eur(r.value) + '</span>', 'r']], rows, r => vc('batch', r.b.id));
}
function stkLocCsv() {
  const rows = stockPosRows({ asOf: UI.stk.asOf, itemId: UI.stk.item, locId: UI.stk.loc });
  dlFile('bestand-je-lagerplatz-' + (UI.stk.asOf || today()) + '.csv', csvOf(['Lagerort', 'Lagerplatz', 'Artikel-Nr.', 'Artikel', 'Charge', 'Herstellercharge', 'Status', 'Verfall', 'Menge', 'ME', 'Wert (EUR)'], rows.map(r => [(locOf(r.loc) || {}).no, r.bin && binOf(r.bin) ? binOf(r.bin).no : '', r.it.no, r.it.name, r.b.no, r.b.vendorLot, r.state, r.b.expiry || '', String(r.qty).replace('.', ','), r.it.uom, String(r.value).replace('.', ',')])), 'text/csv;charset=utf-8');
}
PAGES.stock = () => {
  const t = curTab('stock', 'charge');
  const acts = `<input class="srch" placeholder="Suchen …" value="${esc(UI.q)}" onchange="UI.q=this.value;render()">${t === 'charge' ? btn('⬇ CSV', 'stkCsv()') + btn('🖨 Drucken', 'window.print()', 'ghost') : t === 'ort' ? btn('⬇ CSV', 'stkLocCsv()') + btn('🖨 Drucken', 'window.print()', 'ghost') : ''}${t === 'charge' || t === 'ort' ? btn('⇄ Umlagern', "A.form('tr')", 'ghost', 'stock.move') : ''}`;
  return `<div class="ph"><h2>Bestand &amp; Chargenstatus</h2><div class="pa">${acts}</div></div>` + tabs('stock', [['charge', 'Bestandsliste (Chargen)'], ['ort', 'Je Lagerort / Lagerplatz'], ['status', 'Chargenstatus'], ['artikel', 'Je Artikel']]) +
    (t === 'charge' ? stkListTab() : t === 'ort' ? stkLocTab() : t === 'status' ? stkStatusTab() :
      listPage('Bestand je Artikel', '', [['Artikel', r => '<b>' + esc(r.no) + '</b> ' + esc(r.name)], ['Typ', r => esc(r.type)], ['Frei', r => nq(stockOf(r.id).free), 'r'], ['Quarantäne', r => nq(stockOf(r.id).quar), 'r'], ['Gesperrt', r => nq(stockOf(r.id).blocked), 'r'], ['Abgelaufen', r => nq(stockOf(r.id).expired), 'r'], ['ME', r => esc(r.uom)], ['Wert', r => eur(stockOf(r.id).value), 'r']], S.items.slice(), null, r => r.no + r.name) + `<div class="card sum2"><b>Gesamtwert Lager:</b> ${eur(stockValue())}</div>`);
};

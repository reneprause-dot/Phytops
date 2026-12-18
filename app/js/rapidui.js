'use strict';
/* Phytops ERP – Rapid Start: Oberfläche für Stapelimport und -export */
UI.rs = { key: 'items', name: '', rows: [], unknown: [], prev: null, err: '', skip: false, date: '', pw: '' };
const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
function rsKey(k) { UI.rs = Object.assign(UI.rs, { key: k, name: '', rows: [], unknown: [], prev: null, err: '', skip: false, pw: '' }); render(); }
async function rsPick(file) {
  if (!file) return;
  try {
    const x = /\.xlsx$/i.test(file.name), buf = new Uint8Array(await file.arrayBuffer()), f = await rsReadFile(file.name, buf), m = rsMap(RS[UI.rs.key], f);
    if (!m.rows.length) throw new Error('Die Datei enthält keine Datenzeilen.'); if (m.rows.length > 20000) throw new Error('Zu viele Zeilen (höchstens 20.000 je Import).');
    Object.assign(UI.rs, { name: file.name, rows: m.rows, unknown: m.unknown, err: '', prev: null }); rsPreview();
  } catch (e) { Object.assign(UI.rs, { rows: [], prev: null, err: e.message, name: file.name }); render(); }
}
function rsPreview() { try { UI.rs.prev = rsRun(UI.rs.key, UI.rs.rows, { date: UI.rs.date || today() }); UI.rs.err = ''; } catch (e) { UI.rs.err = e.message; UI.rs.prev = null; } render(); }
function rsCommit() {
  const R = UI.rs, T = RS[R.key], p = R.prev; if (!p) return; const n = p.results.filter(r => r.status !== 'Fehler').length;
  if (!confirm(n + ' Datensätze in „' + T.label + '“ übernehmen' + (p.errors ? ' (' + p.errors + ' fehlerhafte Zeilen werden übersprungen)' : '') + '?\n\nDer Import wird im Audit Trail protokolliert.')) return;
  try {
    const r = rsRun(R.key, R.rows, { commit: true, skipErrors: R.skip, date: R.date || today(), pw: R.pw, fileName: R.name });
    if (r.committed) { toast(r.created + ' neu, ' + r.updated + ' geändert' + (r.errors ? ', ' + r.errors + ' übersprungen' : '')); Object.assign(R, { rows: [], name: '', prev: null, err: '', pw: '', done: r }); } else { R.prev = r; R.err = r.msg || 'Nichts übernommen.'; }
  } catch (e) { R.err = e.message; }
  render();
}
function rsTpl(key, fmt) { const t = rsTemplate(key); if (fmt === 'xlsx') dlBytes('vorlage-' + key + '.xlsx', XLSX_MIME, rsBuildXLSX(RS[key].label, t.head, t.rows)); else dlFile('vorlage-' + key + '.csv', rsCsvText(t.head, t.rows), 'text/csv;charset=utf-8'); }
function rsDownload(key, fmt) {
  try {
    const x = rsExport(key), lab = (RS[key] || RSX[key]).label, base = 'phytops-' + key + '-' + today();
    if (fmt === 'xlsx') dlBytes(base + '.xlsx', XLSX_MIME, rsBuildXLSX(lab, x.head, x.rows)); else dlFile(base + '.csv', rsCsvText(x.head, x.rows), 'text/csv;charset=utf-8');
    tx(() => audit('Datenexport', 'Export', key, lab + ' · ' + x.rows.length + ' Zeilen · ' + fmt.toUpperCase())); toast(x.rows.length + ' Zeilen exportiert');
  } catch (e) { toast(e.message, 'err'); }
}
const RS_PILL = { neu: 'ok', aktualisiert: 'info', Fehler: 'bad' };
function rsImportTab() {
  const R = UI.rs, T = RS[R.key], p = R.prev, opening = !!T.opening, tabs_ = RS_ORDER.filter(k => can(RS[k].perm));
  if (!tabs_.length) return '<div class="empty">Für Ihre Rolle ist kein Import freigegeben.</div>';
  if (!can(T.perm)) R.key = tabs_[0];
  let h = `<div class="card"><div class="pa" style="flex-wrap:wrap;gap:10px;align-items:end"><label class="f"><span>1. Was soll importiert werden?</span><select onchange="rsKey(this.value)">${RS_ORDER.map(k => `<option value="${k}" ${k === R.key ? 'selected' : ''} ${can(RS[k].perm) ? '' : 'disabled'}>${esc(RS[k].label)}</option>`).join('')}</select></label>
    <label class="f"><span>2. Vorlage laden</span><span>${btn('CSV', `rsTpl('${R.key}','csv')`, 'ghost')} ${btn('Excel', `rsTpl('${R.key}','xlsx')`, 'ghost')}</span></label>
    <label class="f"><span>3. Datei auswählen (.csv oder .xlsx)</span><input type="file" accept=".csv,.txt,.xlsx" onchange="rsPick(this.files[0]);this.value=''"></label></div>
    ${opening ? `<div class="pa" style="flex-wrap:wrap;gap:10px;align-items:end;margin-top:8px"><label class="f"><span>Eröffnungsdatum (Stichtag der Übernahme)</span><input type="date" value="${R.date || today()}" max="${today()}" onchange="UI.rs.date=this.value;${R.rows.length ? 'rsPreview()' : 'render()'}"></label></div><div class="muted small">Jede Zeile legt eine Charge mit Menge, Wert, Status und Lagerort/-platz an. Gebucht wird Soll Lagerkonto an Haben 9000 Eröffnungsbilanz. Freigegeben/Gesperrt übernehmen nur Benutzer mit dem Recht „Chargen prüfen“ (Rolle „Datenmigration“).</div>` : ''}</div>`;
  h += `<details class="card"><summary><b>Spalten der Vorlage „${esc(T.label)}“</b> <span class="muted small">(${T.cols.length} Spalten)</span></summary>` + tb([['Spalte', c => '<b>' + esc(c.h) + '</b>'], ['Pflicht', c => c.req ? 'bei Neuanlage' : ''], ['Format', c => ({ str: 'Text', num: 'Zahl (Dezimalkomma)', bool: 'Ja / Nein', date: 'Datum TT.MM.JJJJ', enum: (c.en || []).join(' / ') })[c.t]], ['Hinweis', c => esc(c.d)]], T.cols) +
    `<div class="muted small">Vorhandene Datensätze werden über ${T.key === 'no' ? 'die Nummer' : T.key ? 'das Schlüsselfeld' : 'nichts (immer Neuanlage)'} erkannt und aktualisiert: leere Zellen lassen den bisherigen Wert unverändert. Zahlen mit Dezimalkomma (1.234,50); „1.000“ ist mehrdeutig und wird abgewiesen.</div></details>`;
  if (R.done) h += `<div class="okbox">Import abgeschlossen: ${R.done.created} neu, ${R.done.updated} geändert${R.done.errors ? ', ' + R.done.errors + ' übersprungen' : ''}. Im Audit Trail protokolliert.</div>`;
  if (R.err) h += `<div class="err">${esc(R.err)}</div>`;
  if (R.rows.length && p) {
    const ok = p.results.filter(r => r.status !== 'Fehler').length, shown = p.results.slice().sort((a, b) => (b.status === 'Fehler') - (a.status === 'Fehler') || a.n - b.n).slice(0, 300);
    h += `<div class="card"><h3>Vorschau: ${esc(R.name)}</h3>${R.unknown.length ? `<div class="warnbox">Nicht erkannte Spalten werden ignoriert: ${R.unknown.map(esc).join(', ')}</div>` : ''}
      <div class="kpis">${kpi('Zeilen', R.rows.length, 'in der Datei')}${kpi('Neu', p.created, 'werden angelegt', 'good')}${kpi('Geändert', p.updated, 'vorhandene Datensätze')}${kpi('Fehler', p.errors, p.errors ? 'bitte korrigieren' : 'alles in Ordnung', p.errors ? 'bad' : 'good')}</div>
      ${tb([['Zeile', r => r.n, 'r'], ['Ergebnis', r => `<span class="pill ${RS_PILL[r.status]}">${esc(r.status)}</span>`], ['Datensatz', r => esc(r.ref || '')], ['Meldung', r => esc(r.msg || '')]], shown)}${p.results.length > 300 ? `<div class="muted small">Die ersten 300 von ${p.results.length} Zeilen werden angezeigt (Fehler zuerst).</div>` : ''}
      <div class="pa" style="margin-top:10px;flex-wrap:wrap;gap:10px;align-items:end">${p.errors ? `<label class="chk"><input type="checkbox" ${R.skip ? 'checked' : ''} onchange="UI.rs.skip=this.checked;render()"> Fehlerzeilen überspringen, Rest übernehmen</label>` : ''}
      ${opening && S.settings.eSign ? `<label class="f"><span>E-Signatur – Ihr Passwort</span><input type="password" autocomplete="current-password" value="${esc(R.pw)}" oninput="UI.rs.pw=this.value"></label>` : ''}
      ${btn('Neu prüfen', 'rsPreview()', 'ghost')}<button class="btn" ${ok && (!p.errors || R.skip) ? '' : 'disabled'} onclick="rsCommit()">${ok} Datensätze übernehmen</button></div>
      <div class="muted small">Die Vorschau ändert nichts. Beim Übernehmen gilt: ganz oder gar nicht – ohne „Fehlerzeilen überspringen“ wird bei einem Fehler nichts gebucht.</div></div>`;
  }
  return h;
}
function rsExportTab() {
  const all = [...RS_ORDER.map(k => [k, RS[k].label, RS_VIEW[k], k === 'opening' ? 'aktueller Bestand im Importformat (Anfangsbestand)' : 'im Importformat (wieder importierbar)']), ...Object.keys(RSX).map(k => [k, RSX[k].label, RSX[k].perm, 'nur Lesen'])].filter(x => can(x[2]));
  if (!can('data.export')) return '<div class="empty">Für Ihre Rolle ist kein Export freigegeben.</div>';
  return `<div class="muted small cnt">Exporte enthalten alle Datensätze, für die Ihre Rolle Leserechte hat. Jeder Export wird im Audit Trail protokolliert.</div>` + tb([['Daten', r => '<b>' + esc(r[1]) + '</b>'], ['Format', r => muted(r[3])], ['Download', r => `<button class="btn sm ghost" onclick="rsDownload('${r[0]}','csv')">CSV</button> <button class="btn sm ghost" onclick="rsDownload('${r[0]}','xlsx')">Excel</button>`]], all);
}
PAGES.rapid = () => {
  const t = curTab('rapid', can('data.import') ? 'imp' : 'exp');
  return `<div class="ph"><h2>Rapid Start – Stapelimport &amp; -export</h2></div>` + tabs('rapid', [...(can('data.import') ? [['imp', 'Import']] : []), ...(can('data.export') ? [['exp', 'Export']] : [])]) + (t === 'imp' && can('data.import') ? rsImportTab() : rsExportTab());
};

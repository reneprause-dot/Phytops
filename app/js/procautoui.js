'use strict';
/* Phytops ERP – Prozess-Automat: Oberfläche (ab Version 1.10.0), Logik in procauto.js */
/* ---------- Oberfläche ---------- */
PAGEPERM.procauto = 'proc.run';
(function () { const g_ = NAV.find(x => x[0] === 'Kontrolle'); if (g_) g_[1].splice(g_[1].length - 1, 0, ['procauto', 'Prozess-Automat', '▶']); })();
UI.pa = UI.pa || { name: 'Einkauf → Verkauf komplett', skip: true, stop: true, steps: PA_TEMPLATE() };
const paEnt = (coll, sel) => `<option value="">– wählen –</option>` + S[coll === 'items' ? 'items' : 'partners'].filter(x => coll === 'items' ? !x.blocked : (x.kind === (coll === 'vendors' ? 'K' : 'D') && x.status === 'Freigegeben')).map(x => `<option value="${x.id}" ${x.id === sel ? 'selected' : ''}>${esc(x.no + ' ' + x.name)}</option>`).join('');
function paField(i, f, v) {
  const [k, lab, ty, o] = f, h = `onchange="paSet(${i},'${k}',this.value)"`;
  const inp = ty === 'sel' ? `<select ${h}>${o.map(x => `<option value="${x[0]}" ${x[0] === v ? 'selected' : ''}>${esc(x[1])}</option>`).join('')}</select>` : ty === 'ent' ? `<select ${h}>${paEnt(o, v)}</select>` : `<input ${h} type="${ty === 'num' ? 'number' : 'text'}" value="${esc(v == null ? '' : v)}" style="width:${ty === 'num' ? '110' : '190'}px">`;
  return `<label class="small" style="display:inline-block;margin:2px 10px 2px 0">${esc(lab)}<br>${inp}</label>`;
}
const paRefLink = r => ['item', 'partner', 'po', 'gr', 'pi', 'so', 'batch'].includes(r.type) ? `<a href="#" onclick="A.view('${r.type}','${r.id}');return false">${esc(r.label)} ${esc(r.no)}</a>` : `<span>${esc(r.label)} ${esc(r.no)}</span>`;
const paRefAny = r => r.type === 'dn' || r.type === 'si' ? `<a href="#" onclick="A.view('${r.type}','${r.id}');return false">${esc(r.label)} ${esc(r.no)}</a>` : paRefLink(r);
Object.assign(window, {
  paSet(i, k, v) { if (i < 0) UI.pa[k] = v; else UI.pa.steps[i].p[k] = v; if (k === 'mode') render(); },
  paAdd() { const t = $('paNew').value; UI.pa.steps.push({ t, p: Object.assign({}, PA_STEPS[t].def) }); render(); },
  paDel(i) { UI.pa.steps.splice(i, 1); render(); },
  paMove(i, d) { const s = UI.pa.steps, j = i + d; if (j < 0 || j >= s.length) return; [s[i], s[j]] = [s[j], s[i]]; render(); },
  paTpl() { UI.pa = { name: 'Einkauf → Verkauf komplett', skip: true, stop: true, steps: PA_TEMPLATE() }; render(); },
  paClear() { UI.pa.steps = []; render(); },
  paSave() { try { const n = (UI.pa.name || '').trim(); paSaveScn(JSON.parse(JSON.stringify(UI.pa))); toast('Szenario gespeichert'); render(); } catch (e) { toast(e.message, 'err'); } },
  paLoad(id) { const s = (S.procScn || []).find(x => x.id === id); if (s) { UI.pa = JSON.parse(JSON.stringify(s)); render(); } },
  paDelScnUi(id) { if (!confirm('Szenario löschen?')) return; try { paDelScn(id); } catch (e) { toast(e.message, 'err'); } render(); },
  paGo() {
    try {
      if (UI.pa.skip && !confirm('ACHTUNG: Der Durchlauf erzeugt ECHTE Datensätze (Artikel, Partner, Belege, Buchungen) in Ihrem Datenbestand und überspringt dabei Freigaben, Vier-Augen-Prinzip und E-Signatur.\n\nNach dem Test können Sie über Administration → Daten & Sicherung „Testdaten löschen“ aufräumen.\n\nFortfahren?')) return;
      const run = paRun(JSON.parse(JSON.stringify(UI.pa))); UI.paShow = run.id; save(); toast(run.ok ? 'Durchlauf erfolgreich: ' + run.no : 'Durchlauf mit Fehler: ' + run.no, run.ok ? '' : 'err'); render();
    } catch (e) { toast(e.message, 'err'); }
  }
});
PAGES.procauto = () => {
  const P = UI.pa, runs = (S.procRuns || []).slice().reverse(), shown = runs.find(r => r.id === UI.paShow) || runs[0];
  const steps = P.steps.map((st, i) => { const d = PA_STEPS[st.t]; return `<div class="stp" style="display:block;border-bottom:1px solid var(--ln);padding:6px 0"><div style="display:flex;gap:6px;align-items:center"><b>${i + 1}. ${esc(d.name)}</b><span style="flex:1"></span><button class="btn sm ghost" onclick="paMove(${i},-1)">▲</button><button class="btn sm ghost" onclick="paMove(${i},1)">▼</button><button class="btn sm ghost" onclick="paDel(${i})">✕</button></div>${d.fields.map(f => paField(i, f, st.p[f[0]] !== undefined ? st.p[f[0]] : d.def[f[0]])).filter((x, j) => !(d.fields[j][0] === 'id' && st.p.mode !== 'existing') && !(['name', 'type', 'uom', 'price'].includes(d.fields[j][0]) && st.t !== 'so' && st.t !== 'po' && st.p.mode && st.p.mode !== 'new')).join('')}</div>`; }).join('') || '<div class="muted">Noch keine Schritte – Vorlage laden oder Schritt hinzufügen.</div>';
  const log = shown ? `<div class="card"><h3>Ergebnis ${esc(shown.no)} – ${esc(shown.name)} ${shown.ok ? '<span class="pill ok">erfolgreich</span>' : '<span class="pill bad">Fehler</span>'}</h3><div class="muted small">${dt(shown.ts.slice(0, 10))} · ${esc(shown.byName)} · Kontrollen ${shown.skip ? '<b>übersprungen</b>' : 'aktiv'}</div>${shown.steps.map((s, i) => `<div class="stp" style="display:block;padding:4px 0"><span class="pill ${s.ok ? 'ok' : 'bad'}">${s.ok ? '✓' : '✗'}</span> <b>${i + 1}. ${esc(s.label)}</b> – ${esc(s.msg)}<div class="small">${s.refs.map(paRefAny).join(' · ')}</div></div>`).join('')}<p class="muted small">Die erzeugten Datensätze sind jetzt in den normalen Listen/Archiven sichtbar (Artikel/Partner mit „[AUTO]“ im Namen).</p></div>` : '';
  return `<div class="ph"><h2>Prozess-Automat</h2></div><div class="card"><h3>Szenario zusammenklicken</h3><p class="muted">Schritte hinzufügen, Reihenfolge ändern, Stammdaten (Artikel, Lieferant, Kunde) neu anlegen lassen, vorhandene wählen oder zufällig ziehen. Beim Start werden die Schritte <b>echt</b> ausgeführt; die Datensätze bleiben sichtbar.</p>
  <label class="small">Szenarioname <input value="${esc(P.name)}" onchange="paSet(-1,'name',this.value)" style="width:260px"></label>
  <label class="small" style="margin-left:12px"><input type="checkbox" ${P.skip ? 'checked' : ''} onchange="paSet(-1,'skip',this.checked)"> Kontrollen überspringen (Freigaben, Vier-Augen, E-Signatur, Rechte)</label>
  <label class="small" style="margin-left:12px"><input type="checkbox" ${P.stop !== false ? 'checked' : ''} onchange="paSet(-1,'stop',this.checked)"> bei Fehler abbrechen</label>
  <div style="margin-top:8px">${steps}</div>
  <div class="pa" style="margin-top:8px"><select id="paNew">${Object.keys(PA_STEPS).map(k => `<option value="${k}">${esc(PA_STEPS[k].name)}</option>`).join('')}</select><button class="btn sm ghost" onclick="paAdd()">+ Schritt</button><button class="btn sm ghost" onclick="paTpl()">Vorlage: kompletter Durchlauf</button><button class="btn sm ghost" onclick="paClear()">Leeren</button><button class="btn sm ghost" onclick="paSave()">Szenario speichern</button><button class="btn" id="paGo" onclick="paGo()">▶ Durchlauf starten</button></div></div>
  ${(S.procScn || []).length ? `<div class="card"><h3>Gespeicherte Szenarien</h3>${S.procScn.map(s => `<div class="stp"><span>${esc(s.name)} · ${s.steps.length} Schritte</span><span><button class="btn sm ghost" onclick="paLoad('${s.id}')">Laden</button> <button class="btn sm ghost" onclick="paDelScnUi('${s.id}')">Löschen</button></span></div>`).join('')}</div>` : ''}
  ${log}
  ${runs.length ? `<div class="card"><h3>Bisherige Durchläufe</h3>${runs.slice(0, 15).map(r => `<div class="stp"><span>${esc(r.no)} · ${dt(r.ts.slice(0, 10))} · ${esc(r.name)} · ${r.done}/${r.steps.length} ${r.ok ? '<span class="pill ok">ok</span>' : '<span class="pill bad">Fehler</span>'}</span><button class="btn sm ghost" onclick="UI.paShow='${r.id}';render()">Anzeigen</button></div>`).join('')}</div>` : ''}`;
};

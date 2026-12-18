'use strict';
/* Phytops ERP – Assistent
   1) Offline-Lotse (immer verfügbar): Seitenhilfe, rollenbezogene „Nächste Schritte“, geführte Prozessabläufe
   2) Optionaler KI-Chat (Claude API, Schlüssel im Adminbereich; nur auf Anforderung, nie automatisch) */
const AST = { open: false, msgs: [], busy: false, flow: 'einkauf' };
const PAGE_NAMES = { evcheck: 'E-Rechnung prüfen', dash: 'Übersicht', items: 'Artikel', vendors: 'Lieferanten', customers: 'Kunden', po: 'Bestellungen', gr: 'Wareneingänge', pi: 'Eingangsrechnungen', batches: 'Chargen / QS', stock: 'Bestand', transfers: 'Umlagerungen', locations: 'Lagerorte & -plätze', rapid: 'Rapid Start (Import/Export)', ile: 'Artikelposten', mo: 'Fertigung', so: 'Kundenaufträge', dn: 'Lieferungen', si: 'Ausgangsrechnungen', ap: 'Kreditoren-OP', ar: 'Debitoren-OP', gl: 'Sachposten', rep: 'Auswertungen', appr: 'Aufgaben & Freigaben', audit: 'Audit Trail', admin: 'Administration' };
const HELP = {
  dash: 'Überblick über Kennzahlen, Prozessketten und Systemkontrollen. Klicken Sie auf eine Kachel der Prozesskette, um direkt zum Vorgang zu springen.',
  items: 'Artikelstamm: Rohware (Bulk), Verpackung, Handelsware und Fertigerzeugnisse. Fertigerzeugnisse benötigen eine Stückliste.',
  vendors: 'Lieferantenstamm (Kreditoren). Neue Lieferanten müssen von der QS qualifiziert werden, bevor bestellt werden kann. Die Erlaubnisnummer ist optional und kann später nachgetragen werden.',
  customers: 'Kundenstamm (Debitoren). Kunden müssen qualifiziert sein; Zahlungsziel und Kreditlimit steuern die Auftragsfreigabe. Die Erlaubnisnummer (z. B. BtM-/Apothekenerlaubnis) ist optional.',
  po: 'Bestellung anlegen → einreichen. Über dem Freigabelimit entscheidet die Geschäftsleitung (Vier-Augen + E-Signatur). Danach kann der Wareneingang gebucht werden.',
  gr: 'Wareneingang buchen: Eingangskontrolle bestätigen, Lieferantencharge und Verfallsdatum erfassen. Jede Charge startet in Quarantäne.',
  pi: 'Eingangsrechnung gegen Bestellung und Wareneingang abgleichen (3-Wege-Abgleich). Abweichungen über der Toleranz gehen zur Freigabe.',
  batches: 'Chargenverwaltung: QS prüft Quarantäne-Chargen (CoA, THC/CBD, Prüfpunkte) und gibt frei oder sperrt. Gesperrte Chargen können mit Zeugen vernichtet werden.',
  stock: 'Bestandsliste je Charge mit Lagerort (Status, Verfall, Menge, Wert, Stichtag, Lagerort-Filter, CSV), Bestand je Lagerort/Lagerplatz, Chargenstatus-Übersicht und Bestand je Artikel.',
  transfers: 'Umlagerungen zwischen Lagerorten und Lagerplätzen (Menge und Wert bleiben unverändert; nicht freigegebene Ware darf nicht in lieferfähige Lagerorte).',
  locations: 'Lagerorte (Hauptlager, Quarantäne-, Sperrlager u. a.) und optionale Lagerplätze pflegen; Lieferfähigkeit und Platzpflicht je Lagerort.',
  rapid: 'Rapid Start: Artikel, Lieferanten, Kunden, Lagerorte, Lagerplätze und Anfangsbestände per CSV/Excel im Stapel importieren (mit Vorschau, atomar) sowie Daten exportieren.',
  ile: 'Lückenloses Artikelposten-Journal aller Bestandsbewegungen mit Belegbezug.',
  mo: 'Fertigung: Auftrag anlegen → QS-Freigabe → rückmelden (Chargenverbrauch, Gutmenge, Verfall). Die Fertigware startet in Quarantäne.',
  so: 'Kundenauftrag anlegen → einreichen. Bei Überschreitung des Kreditlimits ist eine Freigabe nötig. Danach Lieferschein buchen.',
  dn: 'Lieferschein buchen: nur QS-freigegebene, nicht abgelaufene Chargen (FEFO-Vorschlag). Bucht den Wareneinsatz und druckt den Lieferschein.',
  si: 'Ausgangsrechnung aus gelieferten, noch nicht berechneten Mengen erstellen. Bucht Forderung, Erlös und Umsatzsteuer.',
  ap: 'Offene Verbindlichkeiten mit Altersstruktur; Zahlungen buchen.',
  ar: 'Offene Forderungen mit Altersstruktur; Zahlungseingänge buchen.',
  gl: 'Alle Sachposten der Finanzbuchhaltung. Abstimmkonten (Lager, Debitoren, Kreditoren, GR/IR) werden nur durch Prozesse bebucht.',
  rep: 'Saldenliste, Gewinn- und Verlustrechnung, Bilanz und Systemkontrollen (Abstimmungen, Audit-Kette).',
  appr: 'Ihre persönliche Aufgabenliste – abhängig von Ihrer Rolle: Freigaben, Prüfungen, Buchungen.',
  audit: 'Manipulationssicherer Audit Trail (Hash-Kette): wer hat wann was mit welchem Wert geändert.',
  admin: 'Benutzer, Rollen & Rechte (inkl. Funktionstrennungs-Prüfung), Systemeinstellungen, KI-Assistent und Datensicherung.'
};
const FLOWS = {
  einkauf: ['Einkauf (Bestellung → Zahlung)', [
    ['Lieferant anlegen und von der QS qualifizieren', 'vendors', () => S.partners.some(p => p.kind === 'K' && p.status === 'Freigegeben')],
    ['Artikel (Rohware/Verpackung) anlegen', 'items', () => S.items.some(i => i.type !== 'Fertigerzeugnis')],
    ['Bestellung anlegen und einreichen', 'po', () => S.po.some(p => p.status !== 'Entwurf')],
    ['Bestellung freigeben (falls über Limit)', 'appr', () => S.po.some(p => p.status === 'Freigegeben')],
    ['Wareneingang buchen (Charge entsteht in Quarantäne)', 'gr', () => S.gr.length > 0],
    ['QS prüft und gibt die Charge frei', 'batches', () => S.batches.some(b => b.status === 'Freigegeben')],
    ['Eingangsrechnung erfassen (3-Wege-Abgleich)', 'pi', () => S.pi.some(p => p.status === 'Gebucht')],
    ['Rechnung bezahlen', 'ap', () => S.pay.some(p => p.kind === 'K')]]],
  fertigung: ['Fertigung (Auftrag → Fertigware)', [
    ['Fertigerzeugnis mit Stückliste im Artikelstamm anlegen', 'items', () => S.items.some(i => i.type === 'Fertigerzeugnis')],
    ['Fertigungsauftrag anlegen und zur QS-Freigabe einreichen', 'mo', () => S.mo.some(m => m.status !== 'Entwurf')],
    ['QS gibt den Fertigungsauftrag frei', 'appr', () => S.mo.some(m => ['Freigegeben', 'Abgeschlossen'].includes(m.status))],
    ['Fertigung rückmelden (Chargenverbrauch, Gutmenge, Verfall)', 'mo', () => S.mo.some(m => m.status === 'Abgeschlossen')],
    ['QS gibt die Fertigware-Charge frei', 'batches', () => S.batches.some(b => b.src === 'FA' && b.status === 'Freigegeben')]]],
  verkauf: ['Verkauf (Auftrag → Zahlungseingang)', [
    ['Kunde anlegen und qualifizieren lassen', 'customers', () => S.partners.some(p => p.kind === 'D' && p.status === 'Freigegeben')],
    ['Kundenauftrag anlegen und einreichen', 'so', () => S.so.some(s => s.status !== 'Entwurf')],
    ['Auftrag freigeben (falls Kreditlimit überschritten)', 'appr', () => S.so.some(s => s.status === 'Freigegeben')],
    ['Lieferschein buchen und drucken', 'dn', () => S.dn.length > 0],
    ['Ausgangsrechnung erstellen und drucken', 'si', () => S.si.length > 0],
    ['Zahlungseingang buchen', 'ar', () => S.pay.some(p => p.kind === 'D')]]]
};
function astContextText() {
  const u = me(), r = roleOf(u), tk = tasks().slice(0, 8).map(t => '- ' + t.text + ' [[go:' + t.page + ']]').join('\n') || '(keine offenen Aufgaben)';
  const ic = integrity().map(c => (c.ok ? 'OK ' : 'FEHLER ') + c.n).join('; ');
  return `Aktuelle Seite: ${PAGE_NAMES[UI.page] || UI.page} (${UI.page}). Benutzer: ${u.name}, Rolle: ${r.name}. Rechte: ${r.perms.join(', ')}.
Offene Aufgaben des Benutzers:\n${tk}\nKennzahlen: ${S.po.length} Bestellungen, ${S.batches.length} Chargen (${S.batches.filter(b => b.status === 'Quarantäne').length} in Quarantäne), ${S.so.length} Aufträge, ${S.si.length} Ausgangsrechnungen, ${S.pi.length} Eingangsrechnungen.\nSystemkontrollen: ${ic}.`;
}
const AI_SYSTEM = `Du bist der Assistent im Phytops ERP, einem einfachen ERP für Import und Vertrieb von Medizinalcannabis (B2B) mit Einkauf, Wareneingang, Chargenverwaltung/QS, Fertigung, Verkauf, Finanzbuchhaltung, Debitoren/Kreditoren, Freigaben (Vier-Augen-Prinzip, E-Signatur), Rollen/Rechten und Audit Trail.
Prozesskette Einkauf: Lieferant qualifizieren → Bestellung → (Freigabe über Limit) → Wareneingang (Quarantäne) → QS-Freigabe → Eingangsrechnung (3-Wege-Abgleich) → Zahlung. Fertigung: Auftrag → QS-Freigabe → Rückmeldung → QS-Freigabe der Charge. Verkauf: Auftrag → (Kreditlimit-Freigabe) → Lieferschein (nur freigegebene Chargen, FEFO) → Ausgangsrechnung → Zahlungseingang.
Regeln: Antworte immer auf Deutsch, knapp und konkret, Schritt für Schritt führend. Verweise auf Seiten mit [[go:SEITE|Beschriftung]] mit SEITE aus: dash, items, vendors, customers, po, gr, pi, batches, stock, ile, mo, so, dn, si, ap, ar, gl, rep, appr, audit, admin. Du führst keine Aktionen selbst aus und behauptest nie, etwas gebucht zu haben. Erfinde keine Daten; nutze nur den übergebenen Kontext. Berücksichtige die Rechte des Benutzers: sage, wenn eine andere Rolle zuständig ist. Gib keine Rechts- oder Steuerberatung; weise bei regulatorischen Fragen (Erlaubnisse, GDP/GMP, MedCanG) darauf hin, dass die zuständige Person/Behörde zu prüfen ist.`;
async function askAI(q) {
  const ai = getAI(); if (!ai.enabled || !ai.key) throw new Error('KI-Chat ist nicht aktiviert (Administration → KI-Assistent).');
  const hist = AST.msgs.filter(m => m.role === 'user' || m.role === 'assistant').slice(-10).map(m => ({ role: m.role, content: m.text }));
  const res = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': ai.key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' }, body: JSON.stringify({ model: ai.model, max_tokens: 1024, system: AI_SYSTEM + '\n\n' + astContextText(), messages: hist }) });
  if (!res.ok) { const t = await res.text(); throw new Error('KI-Fehler ' + res.status + ': ' + t.slice(0, 180)); }
  const j = await res.json(); return (j.content || []).filter(c => c.type === 'text').map(c => c.text).join('\n');
}
function astMd(t) {
  let h = esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\[\[go:([a-z]+)(?:\|([^\]]*))?\]\]/g, (m, p, l) => PAGE_NAMES[p] ? `<button class="btn sm" onclick="A.go('${p}')">${l || PAGE_NAMES[p]} ➜</button>` : '');
  return h.replace(/\n/g, '<br>');
}
function astHtml() {
  const ai = getAI(), chatOn = ai.enabled && ai.key && can('ai.use'); const tk = tasks();
  const fl = FLOWS[AST.flow];
  return `<div class="ast-h"><b>✦ Assistent</b><button class="x" onclick="A.ast()">✕</button></div><div class="ast-b" id="astb">
  <div class="ast-sec"><div class="lbl">Diese Seite: ${esc(PAGE_NAMES[UI.page] || '')}</div><div>${esc(HELP[UI.page] || '')}</div></div>
  <div class="ast-sec"><div class="lbl">Nächste Schritte für Sie (${tk.length})</div>${tk.length ? tk.slice(0, 8).map((t, i) => `<div class="stp"><span>${esc(t.text)}</span><button class="btn sm" onclick="A.task(${i})">Los</button></div>`).join('') + (tk.length > 8 ? `<div class="muted">… und ${tk.length - 8} weitere unter „Aufgaben & Freigaben“.</div>` : '') : '<div class="muted">Aktuell nichts offen. 🎉</div>'}</div>
  <div class="ast-sec"><div class="lbl">Prozess-Lotse</div><select onchange="AST.flow=this.value;astRefresh()">${Object.keys(FLOWS).map(k => `<option value="${k}" ${k === AST.flow ? 'selected' : ''}>${esc(FLOWS[k][0])}</option>`).join('')}</select>
   ${fl[1].map((s, i) => `<div class="stp ${s[2]() ? 'done' : ''}"><span>${s[2]() ? '✓' : (i + 1) + '.'} ${esc(s[0])}</span><button class="btn sm ghost" onclick="A.go('${s[1]}')">Öffnen</button></div>`).join('')}</div>
  <div class="ast-sec"><div class="lbl">Fragen an den Assistenten</div>${chatOn ? `<div class="chat">${AST.msgs.map(m => `<div class="msg ${m.role}">${m.role === 'assistant' ? astMd(m.text) : esc(m.text)}</div>`).join('')}${AST.busy ? '<div class="msg assistant muted">denkt nach …</div>' : ''}</div>
   <div class="qk">${['Was muss ich als Nächstes tun?', 'Wie lege ich eine Bestellung an?', 'Erkläre mir den Prozess der Chargenfreigabe.'].map(q => `<button class="btn sm ghost" onclick="astSend(${JSON.stringify(q).replace(/"/g, '&quot;')})">${esc(q)}</button>`).join('')}</div>
   <div class="chatin"><input id="astq" placeholder="Frage eingeben …" onkeydown="if(event.key==='Enter')astSend()"><button class="btn" onclick="astSend()">Senden</button></div><div class="muted small">Hinweis: Ihre Frage und ein kurzer Systemkontext (Rolle, offene Aufgaben, Kennzahlen) werden an die Claude-API übermittelt. Der Assistent führt keine Buchungen aus.</div>`
    : `<div class="muted">Der KI-Chat ist optional. Ein Administrator kann ihn unter <b>Administration → KI-Assistent</b> mit einem API-Schlüssel aktivieren. Lotse und Aufgaben funktionieren auch ohne.</div>`}</div></div>`;
}
function astRefresh() { const el = document.getElementById('ast'); if (!el) return; el.className = 'ast' + (AST.open ? ' open' : ''); if (AST.open) { const sc = el.querySelector('.ast-b'), top = sc ? sc.scrollTop : 0; el.innerHTML = astHtml(); const nb = el.querySelector('.ast-b'); if (nb) nb.scrollTop = top; } }
async function astSend(q) {
  const inp = document.getElementById('astq'); q = (q || (inp && inp.value) || '').trim(); if (!q || AST.busy) return;
  AST.msgs.push({ role: 'user', text: q }); AST.busy = true; astRefresh();
  try { const a = await askAI(q); tx(() => audit('KI-Anfrage', 'Assistent', me().login, 'Seite ' + UI.page + ' · Frage-Länge ' + q.length)); AST.msgs.push({ role: 'assistant', text: a }); }
  catch (e) { AST.msgs.push({ role: 'assistant', text: '⚠ ' + e.message }); }
  AST.busy = false; astRefresh(); const b = document.getElementById('astb'); if (b) b.scrollTop = b.scrollHeight;
}

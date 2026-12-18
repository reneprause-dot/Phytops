'use strict';
/* Phytops ERP – Belegerstellung (druckbar / als PDF speichern) */
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = (x, d = 2) => new Intl.NumberFormat('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d }).format(+x || 0);
const nq = x => new Intl.NumberFormat('de-DE', { maximumFractionDigits: 3 }).format(+x || 0);
const eur = x => nf(x, 2) + ' €';
const dt = s => s ? s.slice(8, 10) + '.' + s.slice(5, 7) + '.' + s.slice(0, 4) : '';
const dtt = s => s ? new Date(s).toLocaleString('de-DE') : '';
const itemOf = id => S.items.find(i => i.id === id) || { no: '?', name: '?', uom: '' };
const partnerOf = id => S.partners.find(p => p.id === id) || { name: '?' };

const DOCS = {
  po: 'Bestellung', gr: 'Wareneingangsbeleg', pi: 'Buchungsbeleg Eingangsrechnung', so: 'Auftragsbestätigung', dn: 'Lieferschein',
  si: 'Rechnung', mo: 'Fertigungs- / Herstellungsprotokoll', batch: 'Chargenfreigabeprotokoll', pay: 'Zahlungsbeleg'
};
const coBlock = () => { const c = S.settings.co; return `<b>${esc(c.name)}</b><br>${esc(c.street)} · ${esc(c.zip)} ${esc(c.city)}<br>${c.vatId ? 'USt-IdNr. ' + esc(c.vatId) + '<br>' : ''}${c.taxNo ? 'Steuer-Nr. ' + esc(c.taxNo) + '<br>' : ''}${c.erlaubnis ? 'Erlaubnis-Nr. ' + esc(c.erlaubnis) + (c.erlaubnisBis ? ' (gültig bis ' + dt(c.erlaubnisBis) + ')' : '') + '<br>' : ''}${c.phone ? 'Tel. ' + esc(c.phone) + ' ' : ''}${c.email ? esc(c.email) : ''}`; };
const addrBlock = (p, label) => `<div class="lbl">${label}</div><b>${esc(p.name)}</b><br>${esc(p.street || '')}<br>${esc(p.zip || '')} ${esc(p.city || '')} ${p.country && p.country !== 'DE' ? '(' + esc(p.country) + ')' : ''}${p.vatId ? '<br>USt-IdNr. ' + esc(p.vatId) : ''}${p.erlaubnis ? '<br>' + esc(p.erlaubnisArt || 'Erlaubnis') + '-Nr. ' + esc(p.erlaubnis) + (p.erlaubnisBis ? ' (bis ' + dt(p.erlaubnisBis) + ')' : '') : ''}`;
const metaTbl = pairs => `<table class="meta">${pairs.filter(p => p[1] !== '' && p[1] != null).map(p => `<tr><td>${esc(p[0])}</td><td>${esc(p[1])}</td></tr>`).join('')}</table>`;
const sigBox = labels => `<div class="sigs">${labels.map(l => `<div><div class="line"></div>${esc(l)}</div>`).join('')}</div>`;
function shell(kind, no, left, meta, body, foot) {
  const c = S.settings.co;
  return `<div class="doc"><div class="dhead"><div class="co">${coBlock()}</div><div class="dtitle"><div class="t">${esc(DOCS[kind])}</div><div class="n">${esc(no)}</div></div></div>
  <div class="dmid"><div class="addr">${left}</div>${metaTbl(meta)}</div>${body}<div class="dfoot">${foot || ''}<div class="small">Erstellt am ${dtt(new Date().toISOString())} von ${esc(me() ? me().name : '')} · ${esc(c.name)}${c.iban ? ' · IBAN ' + esc(c.iban) + (c.bic ? ' · BIC ' + esc(c.bic) : '') : ''} · Phytops ERP v${APP_VERSION}</div></div></div>`;
}
const tbl = (head, rows, cls) => `<table class="lines ${cls || ''}"><thead><tr>${head.map(h => `<th class="${h[1] || ''}">${esc(h[0])}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>`;
const td = (v, c) => `<td class="${c || ''}">${v}</td>`;
const sumBlock = t => `<table class="sum"><tr><td>Netto</td><td>${eur(t.net)}</td></tr><tr><td>Umsatzsteuer</td><td>${eur(t.vat)}</td></tr><tr class="g"><td>Gesamtbetrag</td><td>${eur(t.gross)}</td></tr></table>`;
const glOf = no => { const l = S.gl.filter(x => x.src === no); return l.length ? `<h4>Buchungsbeleg ${esc(l[0].no)}</h4>` + tbl([['Konto'], ['Bezeichnung'], ['Soll', 'r'], ['Haben', 'r']], l.map(x => '<tr>' + td(x.acc) + td(esc(accOf(x.acc)[1])) + td(x.d ? nf(x.d) : '', 'r') + td(x.c ? nf(x.c) : '', 'r') + '</tr>')) : ''; };

function docHtml(kind, id) {
  const coll = { po: 'po', gr: 'gr', pi: 'pi', so: 'so', dn: 'dn', si: 'si', mo: 'mo', batch: 'batches', pay: 'pay' }[kind]; const d = S[coll].find(x => x.id === id); if (!d) return '<p>Beleg nicht gefunden.</p>';
  if (kind === 'po') {
    const v = partnerOf(d.vendorId), t = poTotals(d);
    return shell(kind, d.no, addrBlock(v, 'Lieferant'), [['Bestelldatum', dt(d.date)], ['Wunschliefertermin', dt(d.delivery)], ['Lieferanten-Nr.', v.no], ['Status', d.status], ['Freigabe', d.approval ? d.approval.name + ' · ' + dtt(d.approval.at) : '']],
      tbl([['Pos'], ['Art.-Nr.'], ['Bezeichnung'], ['Menge', 'r'], ['ME'], ['Preis', 'r'], ['Netto', 'r'], ['USt', 'r']], d.lines.map((l, i) => { const it = itemOf(l.itemId); return '<tr>' + td(i + 1) + td(esc(it.no)) + td(esc(it.name)) + td(nq(l.qty), 'r') + td(esc(it.uom)) + td(nf(l.price, 4), 'r') + td(nf(l.qty * l.price), 'r') + td(l.vat + ' %', 'r') + '</tr>'; })) + sumBlock(t) +
      `<p>${esc(d.note)}</p><p class="small">Bitte mit der Lieferung ein Analysenzertifikat (CoA) je Charge sowie die erforderlichen Erlaubnis-/Einfuhrnachweise beilegen. Ware wird bis zur QS-Freigabe in Quarantäne geführt.</p>`, sigBox(['Einkauf', 'Freigabe (bei Überschreitung des Limits)']));
  }
  if (kind === 'so') {
    const c = partnerOf(d.customerId), t = totals(d.lines);
    return shell(kind, d.no, addrBlock(c, 'Kunde'), [['Auftragsdatum', dt(d.date)], ['Liefertermin', dt(d.delivery)], ['Kunden-Nr.', c.no], ['Ihre Referenz', d.custRef], ['Zahlungsziel', (c.terms || 0) + ' Tage']],
      tbl([['Pos'], ['Art.-Nr.'], ['Bezeichnung'], ['Menge', 'r'], ['ME'], ['Preis', 'r'], ['Netto', 'r'], ['USt', 'r']], d.lines.map((l, i) => { const it = itemOf(l.itemId); return '<tr>' + td(i + 1) + td(esc(it.no)) + td(esc(it.name)) + td(nq(l.qty), 'r') + td(esc(it.uom)) + td(nf(l.price), 'r') + td(nf(l.qty * l.price), 'r') + td(l.vat + ' %', 'r') + '</tr>'; })) + sumBlock(t) + `<p>${esc(d.note)}</p>`, sigBox(['Vertrieb']));
  }
  if (kind === 'gr') {
    const v = partnerOf(d.vendorId);
    return shell(kind, d.no, addrBlock(v, 'Lieferant'), [['Buchungsdatum', dt(d.date)], ['Bestellung', d.poNo], ['Lieferschein Lieferant', d.deliveryNote], ['Einfuhr-/Versandreferenz', d.importRef], ['Eingangskontrolle', 'Verpackung/Siegel i. O.; Transportbedingungen i. O.'], ['Gebucht von', (S.users.find(u => u.id === d.by) || {}).name]],
      tbl([['Pos'], ['Art.-Nr.'], ['Bezeichnung'], ['Interne Charge'], ['Herstellercharge'], ['Verfall'], ['THC/CBD (deklariert)'], ['Menge', 'r'], ['Lagerort'], ['Status']], d.lines.map((l, i) => { const it = itemOf(l.itemId); return '<tr>' + td(i + 1) + td(esc(it.no)) + td(esc(it.name)) + td('<b>' + esc(l.batchNo) + '</b>') + td(esc(l.vendorLot)) + td(dt(l.expiry)) + td(l.thcDecl + ' / ' + l.cbdDecl + ' %') + td(nq(l.qty) + ' ' + esc(it.uom), 'r') + td(esc(locName(l.locId || 'loc_ql', l.binId))) + td('Quarantäne') + '</tr>'; })) +
      `<p class="small">Die Ware ist bis zur Entscheidung der Qualitätssicherung gesperrt (Quarantäne) und darf nicht verwendet oder ausgeliefert werden.</p>` + glOf(d.no), sigBox(['Wareneingang / Lager', 'Qualitätssicherung (Kenntnisnahme)']));
  }
  if (kind === 'pi') {
    const v = partnerOf(d.vendorId);
    return shell(kind, d.no, addrBlock(v, 'Lieferant'), [['Rechnungs-Nr. Lieferant', d.vendorInvNo], ['Rechnungsdatum', dt(d.date)], ['Fällig am', dt(d.due)], ['Status', d.status], ['Bezahlt', eur(d.paid)], ['Offen', eur(d.gross - d.paid)]],
      tbl([['Pos'], ['Bestellung'], ['Art.-Nr.'], ['Wareneingang'], ['Menge', 'r'], ['Preis Bestellung', 'r'], ['Preis Rechnung', 'r'], ['Netto', 'r']], d.lines.map((l, i) => '<tr>' + td(i + 1) + td(esc(l.poNo)) + td(esc(itemOf(l.itemId).no)) + td(esc((l.grRefs || []).join(', '))) + td(nq(l.qty), 'r') + td(nf(l.poPrice, 4), 'r') + td(nf(l.price, 4), 'r') + td(nf(l.net), 'r') + '</tr>')) +
      `<table class="sum"><tr><td>Fracht/Zoll (netto)</td><td>${eur(d.freight)}</td></tr><tr><td>Preisdifferenz zur Bestellung</td><td>${eur(d.diff)}</td></tr><tr><td>Netto</td><td>${eur(d.net)}</td></tr><tr><td>Vorsteuer</td><td>${eur(d.vat)}</td></tr><tr class="g"><td>Brutto</td><td>${eur(d.gross)}</td></tr></table>` + (d.approval ? `<p class="small">Abweichungsfreigabe: ${esc(d.approval.name)} · ${dtt(d.approval.at)} · „${esc(d.approval.comment)}“</p>` : '') + glOf(d.no), sigBox(['Buchhaltung', 'Freigabe (bei Abweichung)']));
  }
  if (kind === 'dn') {
    const c = partnerOf(d.customerId);
    return shell(kind, d.no, addrBlock(c, 'Warenempfänger'), [['Lieferdatum', dt(d.date)], ['Auftrag', d.soNo], ['Kunden-Nr.', c.no], ['Versand', d.carrier], ['Bemerkung', d.note]],
      tbl([['Pos'], ['Art.-Nr.'], ['Bezeichnung'], ['Charge'], ['Herstellercharge'], ['Verfall'], ['THC/CBD'], ['Entnahme aus'], ['Menge', 'r']], d.lines.map((l, i) => { const it = itemOf(l.itemId); return '<tr>' + td(i + 1) + td(esc(it.no)) + td(esc(it.name)) + td('<b>' + esc(l.batchNo) + '</b>') + td(esc(l.vendorLot)) + td(dt(l.expiry)) + td(l.thc + ' / ' + l.cbd + ' %') + td(esc(l.from || '')) + td(nq(l.qty) + ' ' + esc(it.uom), 'r') + '</tr>'; })) +
      `<p class="small">Die gelieferten Chargen sind durch die Qualitätssicherung freigegeben. Medizinalcannabis darf nur an hierzu berechtigte Empfänger abgegeben werden. Die Rückverfolgbarkeit erfolgt über die oben genannten Chargennummern.</p>` +
      `<div class="recv"><b>Empfangsbestätigung</b><br>Ware vollständig und unbeschädigt erhalten.<div class="sigs"><div><div class="line"></div>Datum</div><div><div class="line"></div>Name in Druckschrift</div><div><div class="line"></div>Unterschrift / Stempel</div></div></div>`, sigBox(['Versand / Lager']));
  }
  if (kind === 'si') {
    const c = partnerOf(d.customerId); const dns = [...new Set(d.lines.flatMap(l => l.dnRefs || []))];
    return shell(kind, d.no, addrBlock(c, 'Rechnungsempfänger'), [['Rechnungsdatum', dt(d.date)], ['Leistungs-/Lieferdatum', dt(d.serviceDate)], ['Kunden-Nr.', c.no], ['Auftrag', d.soNo], ['Lieferschein(e)', dns.join(', ')], ['Zahlbar bis', dt(d.due)]],
      tbl([['Pos'], ['Art.-Nr.'], ['Bezeichnung'], ['Menge', 'r'], ['ME'], ['Preis', 'r'], ['Netto', 'r'], ['USt', 'r']], d.lines.map((l, i) => { const it = itemOf(l.itemId); return '<tr>' + td(i + 1) + td(esc(it.no)) + td(esc(it.name)) + td(nq(l.qty), 'r') + td(esc(it.uom)) + td(nf(l.price), 'r') + td(nf(l.net), 'r') + td(l.vat + ' %', 'r') + '</tr>'; })) + sumBlock(d) +
      `<p>Zahlungsbedingung: zahlbar innerhalb von ${(c.terms || 0)} Tagen ohne Abzug auf das Konto ${esc(S.settings.co.iban)}${S.settings.co.bic ? ' (BIC ' + esc(S.settings.co.bic) + ')' : ''}. Verwendungszweck: ${esc(d.no)}.</p>`, '');
  }
  if (kind === 'mo') {
    const it = itemOf(d.itemId), r = d.result;
    return shell(kind, d.no, `<div class="lbl">Erzeugnis</div><b>${esc(it.no)} · ${esc(it.name)}</b><br>Sollmenge ${nq(d.qty)} ${esc(it.uom)}`, [['Datum', dt(r ? r.date : d.date)], ['Status', d.status], ['Freigabe QS', d.approval ? d.approval.name + ' · ' + dtt(d.approval.at) : ''], ['Ausbeute', r ? r.yield + ' %' : ''], ['Fertigware-Charge', r ? r.batchNo : '']],
      '<h4>Stückliste (Soll)</h4>' + tbl([['Komponente'], ['Soll-Menge', 'r']], d.comp.map(c => '<tr>' + td(esc(itemOf(c.itemId).no + ' ' + itemOf(c.itemId).name)) + td(nq(c.qty) + ' ' + esc(itemOf(c.itemId).uom), 'r') + '</tr>')) +
      (r ? '<h4>Verbrauch (Ist, chargenbezogen)</h4>' + tbl([['Komponente'], ['Charge'], ['Menge', 'r'], ['Wert', 'r']], r.cons.map(c => '<tr>' + td(esc(itemOf(c.itemId).no + ' ' + itemOf(c.itemId).name)) + td(esc(c.batchNo)) + td(nq(c.qty), 'r') + td(eur(c.cost), 'r') + '</tr>')) + `<table class="sum"><tr><td>Materialwert</td><td>${eur(r.consVal)}</td></tr><tr><td>Fertigungskosten</td><td>${eur(r.procCost)}</td></tr><tr class="g"><td>Wert Fertigware (${nq(r.outQty)} ${esc(it.uom)})</td><td>${eur(r.outVal)}</td></tr></table>` + glOf(d.no) : '<p class="small">Noch nicht rückgemeldet.</p>'), sigBox(['Hersteller / Fertigung', 'Qualitätssicherung']));
  }
  if (kind === 'batch') {
    const it = itemOf(d.itemId), q = d.qc, mv = S.ile.filter(e => e.batchId === d.id);
    return shell(kind, d.no, `<div class="lbl">Artikel</div><b>${esc(it.no)} · ${esc(it.name)}</b>`, [['Herkunft', d.src === 'WE' ? 'Wareneingang ' + d.srcNo : 'Fertigung ' + d.srcNo], ['Herstellercharge', d.vendorLot], ['Verfall', dt(d.expiry)], ['THC/CBD deklariert', d.thcDecl + ' / ' + d.cbdDecl + ' %'], ['THC/CBD Prüfergebnis', d.thc != null ? d.thc + ' / ' + d.cbd + ' %' : ''], ['Status', d.status], ['Restmenge', nq(d.qty) + ' ' + it.uom], ['Lagerort(e)', posOf(d).map(p => locName(p.loc, p.bin) + ' ' + nq(p.qty)).join(' · ')]],
      (q ? '<h4>Entscheidung</h4>' + metaTbl([['Entscheidung', q.decision], ['CoA-Nr.', q.coa], ['Prüfpunkte', it.type === 'Verpackung' ? 'Identität/Konformität ' + (q.checks.c1 ? 'i. O.' : '–') : `Identität ${q.checks.c1 ? 'i. O.' : '–'} · Gehalt ${q.checks.c2 ? 'i. O.' : '–'} · Mikrobiologie ${q.checks.c3 ? 'i. O.' : '–'} · Rückstände ${q.checks.c4 ? 'i. O.' : '–'}`], ['Befund/Kommentar', q.comment], ['Entschieden von', q.name + ' · ' + dtt(q.at) + (S.settings.eSign ? ' (E-Signatur)' : '')]]) : '<p>Noch keine QS-Entscheidung (Quarantäne).</p>') +
      '<h4>Chargenbewegungen</h4>' + tbl([['Datum'], ['Bewegung'], ['Beleg'], ['Lagerort'], ['Menge', 'r'], ['Wert', 'r']], mv.map(e => '<tr>' + td(dt(e.date)) + td(esc(e.type)) + td(esc(e.docNo)) + td(esc(locName(e.locId, e.binId))) + td(nq(e.qty), 'r') + td(nf(e.value), 'r') + '</tr>')), sigBox(['Qualitätssicherung', 'Sachkundige Person (falls gefordert)']));
  }
  if (kind === 'pay') {
    const p = partnerOf(d.partnerId);
    return shell(kind, d.no, addrBlock(p, d.kind === 'K' ? 'Zahlungsempfänger' : 'Zahler'), [['Datum', dt(d.date)], ['Beleg', d.docNo], ['Betrag', eur(d.amount)], ['Referenz', d.ref], ['Buchung', d.glNo]], glOf(d.docNo), sigBox(['Buchhaltung']));
  }
  return '';
}

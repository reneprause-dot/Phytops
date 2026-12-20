'use strict';
/* Phytops ERP – Prozess-Automat (ab Version 1.10.0)
   Spielt eine zusammengeklickte Prozessfolge (z. B. Artikel → Lieferant → Bestellung → Wareneingang → QS-Freigabe →
   Kunde → Kundenauftrag → Lieferung → Rechnung → Zahlung) mit variablen Stammdaten ECHT durch. Die Datensätze bleiben
   danach im System sichtbar (Kennzeichnung „[AUTO]“ im Namen bzw. Beleg-Log). Optional werden Kontrollen (Freigaben,
   Vier-Augen-Prinzip, E-Signatur, Rechteprüfung) nur für den Durchlauf übersprungen (AUTOMAT in core.js); jede Aktion
   wird im Audit Trail mit „[Prozess-Automat]“ gekennzeichnet. Voraussetzung: Recht „proc.run“ (nur Administrator). */
const PA_STEPS = {
  item: { name: 'Artikel anlegen / wählen', ent: 'item', fields: [['mode', 'Daten', 'sel', [['new', 'neu anlegen'], ['existing', 'vorhandenen wählen'], ['random', 'zufällig vorhandenen']]], ['id', 'Artikel (bei „wählen“)', 'ent', 'items'], ['name', 'Bezeichnung (leer = automatisch)', 'txt'], ['type', 'Typ', 'sel', [['Rohware', 'Rohware'], ['Handelsware', 'Handelsware']]], ['uom', 'Einheit', 'txt'], ['price', 'Verkaufspreis je Einheit', 'num']], def: { mode: 'new', id: '', name: '', type: 'Rohware', uom: 'g', price: 8 } },
  vendor: { name: 'Lieferant anlegen / wählen (+ qualifizieren)', ent: 'vendor', fields: [['mode', 'Daten', 'sel', [['new', 'neu anlegen'], ['existing', 'vorhandenen wählen'], ['random', 'zufällig vorhandenen']]], ['id', 'Lieferant (bei „wählen“)', 'ent', 'vendors'], ['name', 'Name (leer = automatisch)', 'txt']], def: { mode: 'new', id: '', name: '' } },
  customer: { name: 'Kunde anlegen / wählen (+ qualifizieren)', ent: 'customer', fields: [['mode', 'Daten', 'sel', [['new', 'neu anlegen'], ['existing', 'vorhandenen wählen'], ['random', 'zufällig vorhandenen']]], ['id', 'Kunde (bei „wählen“)', 'ent', 'customers'], ['name', 'Name (leer = automatisch)', 'txt']], def: { mode: 'new', id: '', name: '' } },
  po: { name: 'Bestellung anlegen + freigeben', fields: [['qty', 'Menge', 'num'], ['price', 'Einkaufspreis je Einheit', 'num']], def: { qty: 1000, price: 4 } },
  gr: { name: 'Wareneingang buchen', fields: [['qty', 'Menge (0 = komplett)', 'num']], def: { qty: 0 } },
  qc: { name: 'QS-Freigabe der Charge', fields: [], def: {} },
  pi: { name: 'Eingangsrechnung erfassen (+ freigeben)', fields: [], def: {} },
  payout: { name: 'Eingangsrechnung bezahlen', fields: [], def: {} },
  so: { name: 'Kundenauftrag anlegen + freigeben', fields: [['qty', 'Menge', 'num'], ['price', 'Preis je Einheit (0 = Artikelpreis)', 'num']], def: { qty: 500, price: 0 } },
  dn: { name: 'Lieferung buchen (FEFO)', fields: [], def: {} },
  si: { name: 'Ausgangsrechnung erstellen', fields: [], def: {} },
  payin: { name: 'Zahlungseingang buchen', fields: [], def: {} }
};
const PA_TEMPLATE = () => ['item', 'vendor', 'po', 'gr', 'qc', 'pi', 'payout', 'customer', 'so', 'dn', 'si', 'payin'].map(t => ({ t, p: Object.assign({}, PA_STEPS[t].def) }));
const paNum = (v, d) => (isFinite(+v) && +v > 0) ? +v : d;
function paPick(coll, kindFilter, p, ctx) {
  const pool = S[coll].filter(kindFilter);
  if (p.mode === 'existing') { const x = pool.find(i => i.id === p.id); if (!x) throw new Error('Kein vorhandener Datensatz gewählt.'); return x; }
  if (!pool.length) throw new Error('Kein freigegebener Datensatz vorhanden – bitte „neu anlegen“ wählen.'); return pool[Math.floor(Math.random() * pool.length)];
}
function paRef(ctx, type, id, no, label) { ctx.refs.push({ type, id, no, label }); return { id, no }; }
function paLocs(ctx) { /* Lagerorte nur anlegen, wenn der Anwender noch keine Standardlagerorte hinterlegt hat */
  const m = Object.assign({ recv: '', release: '', block: '' }, S.settings.locMap || {}), ok = k => m[k] && locOf(m[k]) && locOf(m[k]).active; if (ok('recv') && ok('release')) return '';
  const q = S.locations.find(l => l.no === 'AUTO-QUA') || locOf(saveLoc({ no: 'AUTO-QUA', name: '[AUTO] Quarantäne', type: 'Quarantäne' })), l = S.locations.find(x => x.no === 'AUTO-LAG') || locOf(saveLoc({ no: 'AUTO-LAG', name: '[AUTO] Lager', type: 'Lager', avail: true }));
  setLocMap({ recv: ok('recv') ? m.recv : q.id, release: ok('release') ? m.release : l.id, block: m.block }); paRef(ctx, 'loc', l.id, l.no, 'Lagerorte (automatisch angelegt)'); return ' · Lagerorte AUTO-QUA/AUTO-LAG angelegt';
}
const PA_RUN = {
  item(p, ctx) {
    let it; if (p.mode === 'new') { const nm = (p.name || '').trim() || '[AUTO] Testartikel ' + ctx.seq; const id = saveItem({ name: nm, type: p.type || 'Rohware', uom: p.uom || 'g', price: paNum(p.price, 8), vat: 19, stdCost: paNum(p.price, 8) / 2 }); it = g('items', id); it.auto = ctx.runId; }
    else it = paPick('items', i => !i.blocked && ['Rohware', 'Handelsware'].includes(i.type), p);
    ctx.item = it; paRef(ctx, 'item', it.id, it.no, 'Artikel ' + it.name); return (p.mode === 'new' ? 'angelegt: ' : 'verwendet: ') + it.no + ' ' + it.name;
  },
  partner(kind, p, ctx) {
    let pt; if (p.mode === 'new') { const nm = (p.name || '').trim() || '[AUTO] ' + (kind === 'K' ? 'Lieferant ' : 'Kunde ') + ctx.seq; const id = savePartner({ kind, name: nm, street: 'Teststraße 1', zip: '47443', city: 'Moers', country: 'DE', terms: 14, email: 'test@example.com' }); submitPartner(id); pt = g('partners', id); if (pt.status === 'Zur Freigabe') { decidePartner(id, 'ok', 'Prozess-Automat', ''); pt = g('partners', id); } pt.auto = ctx.runId; }
    else pt = paPick('partners', x => x.kind === kind && x.status === 'Freigegeben', p);
    if (pt.status !== 'Freigegeben') throw new Error((kind === 'K' ? 'Lieferant' : 'Kunde') + ' nicht freigegeben (Status ' + pt.status + ') – Freigabe-Kontrollen nicht übersprungen?');
    ctx[kind === 'K' ? 'vendor' : 'customer'] = pt; paRef(ctx, 'partner', pt.id, pt.no, (kind === 'K' ? 'Lieferant ' : 'Kunde ') + pt.name); return (p.mode === 'new' ? 'angelegt + freigegeben: ' : 'verwendet: ') + pt.no + ' ' + pt.name;
  },
  vendor(p, ctx) { return PA_RUN.partner('K', p, ctx); },
  customer(p, ctx) { return PA_RUN.partner('D', p, ctx); },
  po(p, ctx) {
    if (!ctx.item) throw new Error('Vorher einen Schritt „Artikel“ einfügen.'); if (!ctx.vendor) throw new Error('Vorher einen Schritt „Lieferant“ einfügen.');
    const id = savePO({ vendorId: ctx.vendor.id, lines: [{ itemId: ctx.item.id, qty: paNum(p.qty, 1000), price: paNum(p.price, 4), vat: 19 }] }); submitPO(id); let po = g('po', id);
    if (po.status === 'Zur Freigabe') { decidePO(id, 'ok', 'Prozess-Automat', ''); po = g('po', id); } if (po.status !== 'Freigegeben') throw new Error('Bestellung nicht freigegeben (Status ' + po.status + ').');
    ctx.po = po; paRef(ctx, 'po', po.id, po.no, 'Bestellung'); return 'Bestellung ' + po.no + ' · ' + po.lines[0].qty + ' ' + ctx.item.uom;
  },
  gr(p, ctx) {
    if (!ctx.po) throw new Error('Vorher einen Schritt „Bestellung“ einfügen.'); const locMsg = paLocs(ctx), po = g('po', ctx.po.id), l = po.lines[0], open = r3(l.qty - (l.recv || 0)), q = +p.qty > 0 ? Math.min(+p.qty, open) : open;
    const id = postGR({ poId: po.id, deliveryNote: 'LS-AUTO-' + ctx.seq, sealOk: true, tempOk: true, lines: [{ poLineId: l.id, qty: q, vendorLot: 'AUTO-' + ctx.seq + '-' + (ctx.n++), expiry: addDays(today(), 365), thc: 1, cbd: 1 }] }); const gr = g('gr', id);
    ctx.gr = gr; ctx.batchIds = gr.lines.map(x => x.batchId); paRef(ctx, 'gr', gr.id, gr.no, 'Wareneingang'); gr.lines.forEach(x => { const b = g('batches', x.batchId); paRef(ctx, 'batch', b.id, b.no, 'Charge (Quarantäne)'); }); return 'Wareneingang ' + gr.no + ' · ' + q + ' ' + ctx.item.uom + ' → Quarantäne' + locMsg;
  },
  qc(p, ctx) {
    if (!ctx.batchIds || !ctx.batchIds.length) throw new Error('Vorher einen Schritt „Wareneingang“ einfügen.'); const out = [];
    ctx.batchIds.forEach(bid => { const b = g('batches', bid); qcDecide(bid, { decision: 'Freigegeben', comment: 'Prozess-Automat: Prüfung bestanden', coa: 'CoA-AUTO-' + ctx.seq, checks: { c1: true, c2: true, c3: true, c4: true }, thc: 1, cbd: 1 }); out.push(b.no); }); return 'Charge(n) freigegeben: ' + out.join(', ');
  },
  pi(p, ctx) {
    if (!ctx.po) throw new Error('Vorher einen Schritt „Bestellung“ einfügen.'); const po = g('po', ctx.po.id), l = po.lines[0], q = r3((l.recv || 0) - (l.inv || 0)); if (!(q > 0)) throw new Error('Nichts zu berechnen (kein Wareneingang?).');
    const id = savePI({ vendorId: po.vendorId, vendorInvNo: 'ER-AUTO-' + ctx.seq + '-' + (ctx.n++), lines: [{ poId: po.id, poLineId: l.id, qty: q, price: l.price }] }); let pi = g('pi', id);
    if (pi.status === 'Zur Freigabe') { decidePI(id, 'ok', 'Prozess-Automat', ''); pi = g('pi', id); } if (pi.status !== 'Gebucht') throw new Error('Eingangsrechnung nicht gebucht (Status ' + pi.status + ').');
    ctx.pi = pi; paRef(ctx, 'pi', pi.id, pi.no, 'Eingangsrechnung'); return 'Eingangsrechnung ' + pi.no + ' · brutto ' + pi.gross.toFixed(2) + ' EUR';
  },
  payout(p, ctx) { if (!ctx.pi) throw new Error('Vorher einen Schritt „Eingangsrechnung“ einfügen.'); const pi = g('pi', ctx.pi.id), amt = r2(pi.gross - pi.paid); payDoc('K', pi.id, amt, today(), 'AUTO'); return 'bezahlt: ' + amt.toFixed(2) + ' EUR'; },
  so(p, ctx) {
    if (!ctx.item) throw new Error('Vorher einen Schritt „Artikel“ einfügen.'); if (!ctx.customer) throw new Error('Vorher einen Schritt „Kunde“ einfügen.'); const q = paNum(p.qty, 500), price = paNum(p.price, ctx.item.price || 8);
    const id = saveSO({ customerId: ctx.customer.id, lines: [{ itemId: ctx.item.id, qty: q, price, vat: 19 }] }); submitSO(id); let so = g('so', id);
    if (so.status === 'Zur Freigabe') { decideSO(id, 'ok', 'Prozess-Automat', ''); so = g('so', id); } if (so.status !== 'Freigegeben') throw new Error('Kundenauftrag nicht freigegeben (Status ' + so.status + ').');
    ctx.so = so; paRef(ctx, 'so', so.id, so.no, 'Kundenauftrag'); return 'Kundenauftrag ' + so.no + ' · ' + q + ' ' + ctx.item.uom + ' à ' + price;
  },
  dn(p, ctx) {
    if (!ctx.so) throw new Error('Vorher einen Schritt „Kundenauftrag“ einfügen.'); const so = g('so', ctx.so.id), l = so.lines[0], q = r3(l.qty - (l.del || 0)), al = allocFEFO(l.itemId, q);
    if (al.short > 1e-9 || !al.alloc.length) throw new Error('Nicht genug freigegebener Bestand (fehlt: ' + (al.short || q) + '). QS-Freigabe/Wareneingang prüfen.');
    const id = postDN({ soId: so.id, lines: [{ soLineId: l.id, allocs: al.alloc }] }); const dn = g('dn', id); ctx.dn = dn; paRef(ctx, 'dn', dn.id, dn.no, 'Lieferung'); return 'Lieferung ' + dn.no + ' · ' + q + ' ' + ctx.item.uom;
  },
  si(p, ctx) {
    if (!ctx.so) throw new Error('Vorher einen Schritt „Kundenauftrag“ einfügen.'); const so = g('so', ctx.so.id), l = so.lines[0], q = r3((l.del || 0) - (l.inv || 0)); if (!(q > 0)) throw new Error('Nichts zu berechnen (keine Lieferung?).');
    const id = postSI({ soId: so.id, lines: [{ soLineId: l.id, qty: q }] }); const si = g('si', id); ctx.si = si; paRef(ctx, 'si', si.id, si.no, 'Ausgangsrechnung'); return 'Ausgangsrechnung ' + si.no + ' · brutto ' + si.gross.toFixed(2) + ' EUR';
  },
  payin(p, ctx) { if (!ctx.si) throw new Error('Vorher einen Schritt „Ausgangsrechnung“ einfügen.'); const si = g('si', ctx.si.id), amt = r2(si.gross - si.paid); payDoc('D', si.id, amt, today(), 'AUTO'); return 'Zahlungseingang: ' + amt.toFixed(2) + ' EUR'; }
};
function paSaveScn(o) { return tx(() => { need('proc.run'); const n = String(o.name || '').trim(); if (!n) throw new Error('Bitte einen Szenarionamen eingeben.'); S.procScn = S.procScn || []; const c = JSON.parse(JSON.stringify(o)), ex = S.procScn.find(x => x.name === n); if (ex) Object.assign(ex, c); else S.procScn.push(Object.assign({ id: uid('ps') }, c)); }); }
function paDelScn(id) { return tx(() => { need('proc.run'); S.procScn = (S.procScn || []).filter(x => x.id !== id); }); }
/* Durchlauf. sc = {name, skip, stop, steps:[{t,p}]} – Ergebnis wird in S.procRuns abgelegt. */
function paRun(sc) {
  need('proc.run'); S.procRuns = S.procRuns || []; if (!sc.steps || !sc.steps.length) throw new Error('Das Szenario hat keine Schritte.');
  const runId = uid('pr'), seq = (S.procRuns.length + 1), ctx = { runId, seq, n: 1, refs: [] }, run = { id: runId, no: 'PA-' + String(seq).padStart(4, '0'), ts: new Date().toISOString(), by: CUR, byName: me() ? me().name : '', name: sc.name || 'Durchlauf', skip: !!sc.skip, steps: [], ok: true };
  const keep = AUTOMAT; audit('Prozess-Automat gestartet', 'Prozess-Automat', run.no, (sc.name || '') + ' · ' + sc.steps.length + ' Schritte · Kontrollen ' + (sc.skip ? 'ÜBERSPRUNGEN' : 'aktiv'));
  AUTOMAT = !!sc.skip;
  try {
    for (const st of sc.steps) {
      const def = PA_STEPS[st.t], rec = { t: st.t, label: def ? def.name : st.t, ok: true, msg: '', refs: [] }, n0 = ctx.refs.length; run.steps.push(rec);
      try { if (!PA_RUN[st.t]) throw new Error('Unbekannter Schritt.'); rec.msg = PA_RUN[st.t](Object.assign({}, def.def, st.p || {}), ctx); } catch (e) { rec.ok = false; rec.msg = e.message; run.ok = false; }
      rec.refs = ctx.refs.slice(n0); if (!rec.ok && sc.stop !== false) break;
    }
  } finally { AUTOMAT = keep; }
  run.done = run.steps.filter(s => s.ok).length; S.procRuns.push(run); audit('Prozess-Automat beendet', 'Prozess-Automat', run.no, (run.ok ? 'erfolgreich' : 'MIT FEHLER') + ' · ' + run.done + '/' + sc.steps.length + ' Schritte'); return run;
}

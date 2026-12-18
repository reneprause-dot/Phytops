'use strict';
/* Phytops ERP – E-Rechnungs-Prüfung (eigene Implementierung der zentralen EN-16931-/XRechnung-/Peppol-Regeln).
   KEIN Ersatz für den KoSIT-Validator: geprüft werden Syntax, Pflichtfelder und Rechenregeln, nicht das vollständige Schematron-Regelwerk. */
const CII_NS = 'urn:un:unece:uncefact:data:standard:CrossIndustryInvoice:100', UBL_NS = 'urn:oasis:names:specification:ubl:schema:xsd:Invoice-2', UBLCN_NS = 'urn:oasis:names:specification:ubl:schema:xsd:CreditNote-2';
const TYPE_CODES = ['71', '80', '81', '82', '83', '84', '102', '218', '219', '261', '262', '295', '296', '308', '325', '326', '380', '381', '383', '384', '386', '388', '389', '390', '393', '394', '395', '396', '420', '456', '457', '458', '527', '575', '623', '633', '751', '780', '935'];
const VAT_CATS = ['S', 'Z', 'E', 'AE', 'K', 'G', 'O', 'L', 'M'];
const KNOWN_GUIDELINES = { 'urn:cen.eu:en16931:2017': 'EN 16931 / ZUGFeRD / Factur-X (EN 16931)', 'urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0': 'XRechnung 3.0', 'urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_2.3': 'XRechnung 2.3 (veraltet)', 'urn:cen.eu:en16931:2017#compliant#urn:fdc:peppol.eu:2017:poacc:billing:3.0': 'Peppol BIS Billing 3.0', 'urn:cen.eu:en16931:2017#conformant#urn:xeinkauf.de:kosit:extension:xrechnung_3.0': 'XRechnung 3.0 Extension' };
const ln = e => e.localName || String(e.nodeName).split(':').pop();
const kids = (e, n) => e ? Array.from(e.children).filter(c => ln(c) === n) : [];
const kid = (e, n) => kids(e, n)[0] || null;
const path = (e, p) => { let cur = [e]; String(p).split('/').forEach(n => { cur = cur.flatMap(x => x ? kids(x, n) : []); }); return cur; };
const pv = (e, p) => { const r = path(e, p)[0]; return r ? r.textContent.trim() : ''; };
const num = s => { const v = parseFloat(String(s).replace(',', '.')); return isNaN(v) ? null : v; };
const rd2 = x => Math.round((x + Number.EPSILON) * 100) / 100;
const dpOK = s => /^-?\d+(\.\d{1,2})?$/.test(String(s).trim());

function evExtract(doc) {
  const root = doc.documentElement, d = { lines: [], groups: [], seller: {}, buyer: {}, pay: {}, totals: {}, allow: 0 };
  const ns = root.namespaceURI;
  if (ns === CII_NS && ln(root) === 'CrossIndustryInvoice') {
    d.syntax = 'CII'; const ctx = kid(root, 'ExchangedDocumentContext'), ex = kid(root, 'ExchangedDocument'), tr = kid(root, 'SupplyChainTradeTransaction');
    d.guideline = pv(ctx, 'GuidelineSpecifiedDocumentContextParameter/ID'); d.process = pv(ctx, 'BusinessProcessSpecifiedDocumentContextParameter/ID');
    d.id = pv(ex, 'ID'); d.type = pv(ex, 'TypeCode'); d.date = pv(ex, 'IssueDateTime/DateTimeString'); d.dateFmt = (path(ex, 'IssueDateTime/DateTimeString')[0] || { getAttribute: () => '' }).getAttribute('format');
    const ag = kid(tr, 'ApplicableHeaderTradeAgreement'), de = kid(tr, 'ApplicableHeaderTradeDelivery'), se = kid(tr, 'ApplicableHeaderTradeSettlement');
    d.buyerRef = pv(ag, 'BuyerReference'); d.orderRef = pv(ag, 'BuyerOrderReferencedDocument/IssuerAssignedID');
    const party = (p, seller) => { const a = path(p, 'PostalTradeAddress')[0], ep = path(p, 'URIUniversalCommunication/URIID')[0], vat = path(p, 'SpecifiedTaxRegistration').find(x => (kid(x, 'ID') || { getAttribute: () => '' }).getAttribute('schemeID') === 'VA'), fc = path(p, 'SpecifiedTaxRegistration').find(x => (kid(x, 'ID') || { getAttribute: () => '' }).getAttribute('schemeID') === 'FC'); return { name: pv(p, 'Name'), street: pv(a, 'LineOne'), city: pv(a, 'CityName'), zip: pv(a, 'PostcodeCode'), country: pv(a, 'CountryID'), vat: vat ? pv(vat, 'ID') : '', tax: fc ? pv(fc, 'ID') : '', legal: pv(p, 'SpecifiedLegalOrganization/ID'), ep: ep ? { id: ep.textContent.trim(), scheme: ep.getAttribute('schemeID') || '' } : null, contact: { name: pv(p, 'DefinedTradeContact/PersonName'), phone: pv(p, 'DefinedTradeContact/TelephoneUniversalCommunication/CompleteNumber'), email: pv(p, 'DefinedTradeContact/EmailURIUniversalCommunication/URIID') } }; };
    d.seller = party(kid(ag, 'SellerTradeParty'), true); d.buyer = party(kid(ag, 'BuyerTradeParty'));
    d.currency = pv(se, 'InvoiceCurrencyCode'); d.pay.code = pv(se, 'SpecifiedTradeSettlementPaymentMeans/TypeCode'); d.pay.iban = pv(se, 'SpecifiedTradeSettlementPaymentMeans/PayeePartyCreditorFinancialAccount/IBANID'); d.due = pv(se, 'SpecifiedTradePaymentTerms/DueDateDateTime/DateTimeString'); d.terms = pv(se, 'SpecifiedTradePaymentTerms/Description');
    kids(tr, 'IncludedSupplyChainTradeLineItem').forEach(li => { const q = path(li, 'SpecifiedLineTradeDelivery/BilledQuantity')[0], t = path(li, 'SpecifiedLineTradeSettlement/ApplicableTradeTax')[0]; d.lines.push({ id: pv(li, 'AssociatedDocumentLineDocument/LineID'), name: pv(li, 'SpecifiedTradeProduct/Name'), qty: q ? num(q.textContent) : null, unit: q ? q.getAttribute('unitCode') || '' : '', price: num(pv(li, 'SpecifiedLineTradeAgreement/NetPriceProductTradePrice/ChargeAmount')), net: num(pv(li, 'SpecifiedLineTradeSettlement/SpecifiedTradeSettlementLineMonetarySummation/LineTotalAmount')), cat: t ? pv(t, 'CategoryCode') : '', pct: t && pv(t, 'RateApplicablePercent') !== '' ? num(pv(t, 'RateApplicablePercent')) : null, hasAC: path(li, 'SpecifiedLineTradeSettlement/SpecifiedTradeAllowanceCharge').length > 0 }); });
    kids(se, 'ApplicableTradeTax').forEach(t => d.groups.push({ cat: pv(t, 'CategoryCode'), pct: pv(t, 'RateApplicablePercent') !== '' ? num(pv(t, 'RateApplicablePercent')) : null, basis: num(pv(t, 'BasisAmount')), tax: num(pv(t, 'CalculatedAmount')), reason: pv(t, 'ExemptionReason'), reasonCode: pv(t, 'ExemptionReasonCode') }));
    const ms = kid(se, 'SpecifiedTradeSettlementHeaderMonetarySummation'); d.totals = { line: num(pv(ms, 'LineTotalAmount')), charge: num(pv(ms, 'ChargeTotalAmount')) || 0, allow: num(pv(ms, 'AllowanceTotalAmount')) || 0, basis: num(pv(ms, 'TaxBasisTotalAmount')), tax: num(pv(ms, 'TaxTotalAmount')), round: num(pv(ms, 'RoundingAmount')) || 0, gross: num(pv(ms, 'GrandTotalAmount')), prepaid: num(pv(ms, 'TotalPrepaidAmount')) || 0, due: num(pv(ms, 'DuePayableAmount')) };
    d.rawAmounts = [...path(ms, 'LineTotalAmount'), ...path(ms, 'TaxBasisTotalAmount'), ...path(ms, 'GrandTotalAmount'), ...path(ms, 'DuePayableAmount')].map(x => x.textContent.trim()); d.hasDocAC = kids(se, 'SpecifiedTradeAllowanceCharge').length > 0;
  } else if ((ns === UBL_NS && ln(root) === 'Invoice') || (ns === UBLCN_NS && ln(root) === 'CreditNote')) {
    d.syntax = 'UBL'; d.guideline = pv(root, 'CustomizationID'); d.process = pv(root, 'ProfileID'); d.id = pv(root, 'ID'); d.date = pv(root, 'IssueDate'); d.due = pv(root, 'DueDate'); d.type = pv(root, ln(root) === 'Invoice' ? 'InvoiceTypeCode' : 'CreditNoteTypeCode'); d.currency = pv(root, 'DocumentCurrencyCode'); d.buyerRef = pv(root, 'BuyerReference'); d.orderRef = pv(root, 'OrderReference/ID');
    const party = p => { const a = path(p, 'PostalAddress')[0], ep = path(p, 'EndpointID')[0], ts = path(p, 'PartyTaxScheme'), v = ts.find(x => pv(x, 'TaxScheme/ID') === 'VAT'), l = ts.find(x => pv(x, 'TaxScheme/ID') === 'LOC'); return { name: pv(p, 'PartyLegalEntity/RegistrationName') || pv(p, 'PartyName/Name'), street: pv(a, 'StreetName'), city: pv(a, 'CityName'), zip: pv(a, 'PostalZone'), country: pv(a, 'Country/IdentificationCode'), vat: v ? pv(v, 'CompanyID') : '', tax: l ? pv(l, 'CompanyID') : '', legal: pv(p, 'PartyLegalEntity/CompanyID'), ep: ep ? { id: ep.textContent.trim(), scheme: ep.getAttribute('schemeID') || '' } : null, contact: { name: pv(p, 'Contact/Name'), phone: pv(p, 'Contact/Telephone'), email: pv(p, 'Contact/ElectronicMail') } }; };
    d.seller = party(path(root, 'AccountingSupplierParty/Party')[0]); d.buyer = party(path(root, 'AccountingCustomerParty/Party')[0]); d.pay.code = pv(root, 'PaymentMeans/PaymentMeansCode'); d.pay.iban = pv(root, 'PaymentMeans/PayeeFinancialAccount/ID'); d.terms = pv(root, 'PaymentTerms/Note');
    path(root, ln(root) === 'Invoice' ? 'InvoiceLine' : 'CreditNoteLine').forEach(li => { const q = path(li, ln(root) === 'Invoice' ? 'InvoicedQuantity' : 'CreditedQuantity')[0], c = path(li, 'Item/ClassifiedTaxCategory')[0]; d.lines.push({ id: pv(li, 'ID'), name: pv(li, 'Item/Name'), qty: q ? num(q.textContent) : null, unit: q ? q.getAttribute('unitCode') || '' : '', price: num(pv(li, 'Price/PriceAmount')), net: num(pv(li, 'LineExtensionAmount')), cat: c ? pv(c, 'ID') : '', pct: c && pv(c, 'Percent') !== '' ? num(pv(c, 'Percent')) : null, hasAC: path(li, 'AllowanceCharge').length > 0 }); });
    path(root, 'TaxTotal/TaxSubtotal').forEach(t => d.groups.push({ cat: pv(t, 'TaxCategory/ID'), pct: pv(t, 'TaxCategory/Percent') !== '' ? num(pv(t, 'TaxCategory/Percent')) : null, basis: num(pv(t, 'TaxableAmount')), tax: num(pv(t, 'TaxAmount')), reason: pv(t, 'TaxCategory/TaxExemptionReason'), reasonCode: pv(t, 'TaxCategory/TaxExemptionReasonCode') }));
    const lm = path(root, 'LegalMonetaryTotal')[0]; d.totals = { line: num(pv(lm, 'LineExtensionAmount')), basis: num(pv(lm, 'TaxExclusiveAmount')), gross: num(pv(lm, 'TaxInclusiveAmount')), allow: num(pv(lm, 'AllowanceTotalAmount')) || 0, charge: num(pv(lm, 'ChargeTotalAmount')) || 0, prepaid: num(pv(lm, 'PrepaidAmount')) || 0, round: num(pv(lm, 'PayableRoundingAmount')) || 0, due: num(pv(lm, 'PayableAmount')), tax: num(pv(root, 'TaxTotal/TaxAmount')) };
    d.rawAmounts = ['LineExtensionAmount', 'TaxExclusiveAmount', 'TaxInclusiveAmount', 'PayableAmount'].map(n => pv(lm, n)); d.hasDocAC = path(root, 'AllowanceCharge').length > 0;
  } else return null;
  return d;
}

function evValidate(xmlText) {
  const R = [], add = (sev, rule, msg) => R.push({ sev, rule, msg }); let meta = { syntax: '?', profile: '' };
  const doc = new DOMParser().parseFromString(xmlText, 'application/xml'), pe = doc.getElementsByTagName('parsererror')[0];
  if (pe) { add('error', 'XML', 'Datei ist kein wohlgeformtes XML: ' + pe.textContent.replace(/\s+/g, ' ').slice(0, 200)); return { ok: false, meta, R }; }
  const d = evExtract(doc); if (!d) { add('error', 'SYNTAX', 'Kein unterstütztes Rechnungsformat. Erwartet: UN/CEFACT CII (CrossIndustryInvoice) oder UBL 2.1 (Invoice/CreditNote). Wurzelelement: ' + doc.documentElement.nodeName); return { ok: false, meta, R }; }
  const E = (rule, msg) => add('error', rule, msg), W = (rule, msg) => add('warn', rule, msg), req = (rule, v, what) => { if (v === '' || v == null) E(rule, what + ' fehlt.'); };
  meta = { syntax: d.syntax, guideline: d.guideline, profile: KNOWN_GUIDELINES[d.guideline] || 'unbekannt', id: d.id, date: d.date, lines: d.lines.length, gross: d.totals.gross, currency: d.currency };
  const xr = /xrechnung/.test(d.guideline), pep = /peppol/.test(d.guideline);
  if (!d.guideline) E('BR-01', 'Spezifikationskennung (BT-24) fehlt.'); else if (!KNOWN_GUIDELINES[d.guideline]) W('BT-24', 'Unbekannte Spezifikationskennung: ' + d.guideline); else if (/2\.3/.test(d.guideline)) W('BT-24', 'XRechnung 2.3 ist veraltet – aktuell ist 3.0.');
  if (d.syntax === 'CII' && /peppol/.test(d.guideline) === false && pep) { }
  if ((xr || pep) && d.syntax === 'UBL' && !d.process) E('BR-CL', 'Geschäftsprozess (BT-23, ProfileID) fehlt.');
  req('BR-02', d.id, 'Rechnungsnummer (BT-1)'); if (d.id && d.id.length > 35) W('BT-1', 'Rechnungsnummer ist ungewöhnlich lang.');
  if (!d.date) E('BR-03', 'Rechnungsdatum (BT-2) fehlt.'); else { const iso = d.syntax === 'CII' ? (d.dateFmt === '102' && /^\d{8}$/.test(d.date) ? d.date.replace(/(\d{4})(\d{2})(\d{2})/, '$1-$2-$3') : '') : d.date; if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || isNaN(Date.parse(iso))) E('BR-03', 'Rechnungsdatum ungültig' + (d.syntax === 'CII' ? ' (erwartet format="102", JJJJMMTT)' : ' (erwartet JJJJ-MM-TT)') + ': ' + d.date); }
  if (!TYPE_CODES.includes(d.type)) E('BR-04', 'Rechnungstyp (BT-3) fehlt oder ungültig: „' + d.type + '“.');
  if (!/^[A-Z]{3}$/.test(d.currency)) E('BR-05', 'Währungscode (BT-5) fehlt oder ungültig.');
  req('BR-06', d.seller.name, 'Verkäufername (BT-27)'); req('BR-08', d.seller.city, 'Verkäufer-Ort (BT-37)'); if (!/^[A-Z]{2}$/.test(d.seller.country)) E('BR-09', 'Verkäufer-Land (BT-40) fehlt oder ist kein ISO-Code.');
  req('BR-07', d.buyer.name, 'Käufername (BT-44)'); req('BR-10', d.buyer.city, 'Käufer-Ort (BT-52)'); if (!/^[A-Z]{2}$/.test(d.buyer.country)) E('BR-11', 'Käufer-Land (BT-55) fehlt oder ist kein ISO-Code.');
  if (!d.lines.length) E('BR-16', 'Die Rechnung enthält keine Positionen.');
  if (!d.seller.vat && !d.seller.tax && !d.seller.legal) E('BR-CO-26', 'Verkäufer-Identifikation fehlt (USt-IdNr., Steuernummer oder Registernummer).');
  if (d.groups.some(g => g.cat === 'S') && !d.seller.vat && !d.seller.tax) E('BR-S-02', 'Bei USt-Kategorie S sind USt-IdNr. oder Steuernummer des Verkäufers Pflicht.');
  if (d.seller.vat && !/^[A-Z]{2}[A-Z0-9]{2,12}$/.test(d.seller.vat.replace(/\s/g, ''))) W('BT-31', 'USt-IdNr. des Verkäufers hat ein ungewöhnliches Format: ' + d.seller.vat);
  if (d.pay.code === '58' || d.pay.code === '30') { if (!d.pay.iban) E('BR-50', 'Zahlungsart ' + d.pay.code + ' verlangt eine IBAN (BT-84).'); else if (!ibanOK(d.pay.iban)) E('BT-84', 'IBAN ist ungültig (Prüfsumme): ' + d.pay.iban); }
  if (!d.pay.code) W('BT-81', 'Zahlungsart (BT-81) fehlt.');
  /* Positionen */
  const cats = {}, rn = (x, r) => x == null ? 0 : x;
  d.lines.forEach((l, i) => { const w = 'Pos. ' + (l.id || i + 1) + ': ';
    if (!l.id) E('BR-21', w + 'Positionsnummer fehlt.'); if (l.qty == null) E('BR-22', w + 'Menge fehlt/ungültig.'); if (!l.unit) E('BR-23', w + 'Einheit (unitCode) fehlt.'); if (l.net == null) E('BR-24', w + 'Positionsnettobetrag fehlt.'); if (!l.name) E('BR-25', w + 'Artikelbezeichnung fehlt.'); if (l.price == null) E('BR-26', w + 'Nettopreis fehlt.'); else if (l.price < 0) E('BR-27', w + 'Nettopreis darf nicht negativ sein.');
    if (!VAT_CATS.includes(l.cat)) E('BR-CO-04', w + 'USt-Kategorie fehlt/ungültig: „' + l.cat + '“.'); else if (l.cat === 'S' && !(l.pct > 0)) E('BR-S-05', w + 'Bei Kategorie S muss der Satz > 0 sein.');
    if (l.qty != null && l.price != null && l.net != null && !l.hasAC && Math.abs(rd2(l.qty * l.price) - l.net) > 0.0051) E('BR-CO-?', w + 'Nettobetrag ' + l.net + ' ≠ Menge × Preis (' + rd2(l.qty * l.price).toFixed(2) + ').');
    if (l.net != null && VAT_CATS.includes(l.cat)) { const k = l.cat + '|' + (l.pct == null ? '' : l.pct); cats[k] = (cats[k] || 0) + l.net; } if (l.hasAC) W('LINE-AC', w + 'Positions-Zu-/Abschläge vorhanden – nicht vollständig geprüft.'); });
  /* Summen (BR-CO-10 … 16) */
  const t = d.totals; ['line', 'basis', 'tax', 'gross', 'due'].forEach(k => { if (t[k] == null) E('BR-' + ({ line: '12', basis: 'CO-13', tax: 'CO-14', gross: '14', due: '15' }[k]), 'Summenfeld „' + ({ line: 'Summe Positionsnetto (BT-106)', basis: 'Netto ohne USt (BT-109)', tax: 'USt-Gesamtbetrag (BT-110)', gross: 'Brutto (BT-112)', due: 'Zahlbetrag (BT-115)' }[k]) + '“ fehlt.'); });
  (d.rawAmounts || []).forEach(a => { if (a && !dpOK(a)) W('BR-DEC', 'Betrag „' + a + '“ hat mehr als 2 Nachkommastellen oder ist ungültig.'); });
  if (t.line != null) { const sl = rd2(d.lines.reduce((a, l) => a + rn(l.net), 0)); if (Math.abs(sl - t.line) > 0.0051) E('BR-CO-10', 'Summe der Positionen (' + sl.toFixed(2) + ') ≠ Summe Positionsnetto (' + t.line.toFixed(2) + ').'); if (t.basis != null && Math.abs(rd2(t.line - t.allow + t.charge) - t.basis) > 0.0051) E('BR-CO-13', 'Netto ohne USt (' + t.basis.toFixed(2) + ') ≠ Positionen − Nachlässe + Zuschläge (' + rd2(t.line - t.allow + t.charge).toFixed(2) + ').'); }
  if (t.basis != null && t.tax != null && t.gross != null && Math.abs(rd2(t.basis + t.tax) - t.gross) > 0.0051) E('BR-CO-15', 'Brutto (' + t.gross.toFixed(2) + ') ≠ Netto + USt (' + rd2(t.basis + t.tax).toFixed(2) + ').');
  if (t.gross != null && t.due != null && Math.abs(rd2(t.gross - t.prepaid + t.round) - t.due) > 0.0051) E('BR-CO-16', 'Zahlbetrag (' + t.due.toFixed(2) + ') ≠ Brutto − Anzahlungen + Rundung (' + rd2(t.gross - t.prepaid + t.round).toFixed(2) + ').');
  if (!d.groups.length) E('BR-CO-18', 'Mindestens eine USt-Aufschlüsselung (BG-23) ist erforderlich.');
  let st = 0; d.groups.forEach(g => { const w = 'USt-Gruppe ' + g.cat + (g.pct != null ? ' ' + g.pct + ' %' : '') + ': '; st += rn(g.tax);
    if (!VAT_CATS.includes(g.cat)) { E('BR-CO-04', w + 'Kategorie ungültig.'); return; } if (g.basis == null) E('BR-45', w + 'Bemessungsgrundlage fehlt.'); if (g.tax == null) E('BR-46', w + 'Steuerbetrag fehlt.');
    if (g.cat === 'S' && g.pct != null && g.basis != null && g.tax != null && Math.abs(rd2(g.basis * g.pct / 100) - g.tax) > 0.0051) E('BR-CO-17', w + 'Steuerbetrag ' + g.tax.toFixed(2) + ' ≠ Basis × Satz (' + rd2(g.basis * g.pct / 100).toFixed(2) + ').');
    if (['E', 'K', 'G', 'O', 'AE'].includes(g.cat)) { if (g.tax != null && Math.abs(g.tax) > 0.0051) E('BR-' + g.cat + '-09', w + 'Steuerbetrag muss 0 sein.'); if (!g.reason && !g.reasonCode) E('BR-' + g.cat + '-10', w + 'Befreiungsgrund (Text oder Code) fehlt.'); }
    if (g.cat === 'K' && !d.buyer.vat) E('BR-IC-12', w + 'Innergemeinschaftliche Lieferung: USt-IdNr. des Käufers fehlt.'); if (g.cat === 'K' && d.buyer.country === d.seller.country) E('BR-IC-12', w + 'Kategorie K erfordert unterschiedliche Länder bei Verkäufer und Käufer.'); if (g.cat === 'G' && d.buyer.country && d.buyer.country === d.seller.country) W('BR-G', w + 'Ausfuhr (G) bei gleichem Land von Verkäufer und Käufer ist ungewöhnlich.');
    if (g.basis != null && !d.hasDocAC) { const k = g.cat + '|' + (g.pct == null ? '' : g.pct); const ls = rd2(cats[k] || 0); if (Math.abs(ls - g.basis) > 0.0051) E('BR-' + g.cat + '-08', w + 'Bemessungsgrundlage ' + g.basis.toFixed(2) + ' ≠ Summe der zugehörigen Positionen (' + ls.toFixed(2) + ').'); } });
  d.lines.forEach(l => { if (VAT_CATS.includes(l.cat) && !d.groups.some(g => g.cat === l.cat && (g.pct == null ? '' : g.pct) === (l.pct == null ? '' : l.pct))) E('BR-CO-18', 'Pos. ' + l.id + ': keine USt-Aufschlüsselung für Kategorie ' + l.cat + (l.pct != null ? ' ' + l.pct + ' %' : '') + '.'); });
  if (d.groups.length && t.tax != null && Math.abs(rd2(st) - t.tax) > 0.0051) E('BR-CO-14', 'USt-Gesamtbetrag (' + t.tax.toFixed(2) + ') ≠ Summe der USt-Gruppen (' + rd2(st).toFixed(2) + ').');
  if (d.hasDocAC) W('DOC-AC', 'Zu-/Abschläge auf Belegebene vorhanden – nur Summenlogik geprüft.');
  /* XRechnung-Zusatzregeln (BR-DE) */
  if (xr) { req('BR-DE-15', d.buyerRef, 'Käuferreferenz / Leitweg-ID (BT-10)'); if (d.buyerRef && /^\d{2,12}(-[A-Za-z0-9]{1,30})?-\d{2}$/.test(d.buyerRef) && !leitwegCheck(d.buyerRef).ok) W('BT-10', 'Käuferreferenz sieht wie eine Leitweg-ID aus, die Prüfziffer stimmt aber nicht: ' + leitwegCheck(d.buyerRef).msg);
    if (!d.seller.contact.name) E('BR-DE-2', 'Verkäufer-Kontakt: Name (BT-41) fehlt.'); if (!d.seller.contact.phone) E('BR-DE-5', 'Verkäufer-Kontakt: Telefon (BT-42) fehlt.'); if (!d.seller.contact.email) E('BR-DE-6', 'Verkäufer-Kontakt: E-Mail (BT-43) fehlt.'); else if (!emailOK(d.seller.contact.email)) E('BR-DE-7', 'Verkäufer-Kontakt: E-Mail ungültig.');
    if (!d.seller.street) E('BR-DE-3', 'Verkäufer-Straße (BT-35) fehlt.'); if (!d.seller.zip) E('BR-DE-4', 'Verkäufer-PLZ (BT-38) fehlt.'); if (!d.buyer.street) W('BT-50', 'Käufer-Straße fehlt.'); if (!d.buyer.zip) W('BT-53', 'Käufer-PLZ fehlt.');
    if (!d.seller.ep || !d.seller.ep.id) E('BR-DE-?', 'Elektronische Adresse des Verkäufers (BT-34) fehlt.'); if (!d.buyer.ep || !d.buyer.ep.id) E('BR-DE-?', 'Elektronische Adresse des Käufers (BT-49) fehlt.');
    if (!d.terms && !d.due) W('BR-CO-25', 'Zahlungsziel/Fälligkeit fehlt (Pflicht, wenn ein Betrag fällig ist).'); }
  if (pep) { ['seller', 'buyer'].forEach(k => { const e = d[k].ep; if (!e || !e.id) E('PEPPOL-R020', (k === 'seller' ? 'Verkäufer' : 'Käufer') + ': elektronische Adresse (EndpointID) fehlt.'); else if (!e.scheme) E('PEPPOL-R010', (k === 'seller' ? 'Verkäufer' : 'Käufer') + ': EndpointID ohne schemeID.'); }); if (!d.buyerRef && !d.orderRef) E('PEPPOL-R003', 'Käuferreferenz (BT-10) oder Bestellreferenz (BT-13) erforderlich.'); }
  [d.seller.ep, d.buyer.ep].forEach(e => { if (e && e.scheme === 'EM' && !emailOK(e.id)) W('BT-34/49', 'Elektronische Adresse (EM) ist keine gültige E-Mail: ' + e.id); });
  if (d.syntax === 'CII' && /zugferd|factur/i.test('') ) { }
  return { ok: !R.some(r => r.sev === 'error'), meta, R };
}
if (typeof module !== 'undefined') module.exports = {};

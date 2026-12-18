'use strict';
/* Phytops ERP – E-Rechnung nach EN 16931: XRechnung (CII/UBL), ZUGFeRD/Factur-X (CII im PDF), Peppol BIS Billing 3.0 (UBL) */
const EINV_FORMATS = [
  { id: 'xrechnung-cii', name: 'XRechnung 3.0 (CII, XML)', kind: 'cii', xml: 'xrechnung', cust: 'urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0', suffix: 'xrechnung', transports: ['mail-xml', 'mail-xml-pdf', 'download'] },
  { id: 'xrechnung-ubl', name: 'XRechnung 3.0 (UBL, XML)', kind: 'ubl', xml: 'xrechnung', cust: 'urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0', suffix: 'xrechnung-ubl', transports: ['mail-xml', 'mail-xml-pdf', 'download'] },
  { id: 'zugferd', name: 'ZUGFeRD 2.x / Factur-X (Profil EN 16931, PDF mit eingebettetem XML)', kind: 'cii', xml: 'zugferd', cust: 'urn:cen.eu:en16931:2017', suffix: 'zugferd', pdf: true, transports: ['mail-pdf', 'download'] },
  { id: 'peppol', name: 'Peppol BIS Billing 3.0 (UBL, XML)', kind: 'ubl', xml: 'peppol', cust: 'urn:cen.eu:en16931:2017#compliant#urn:fdc:peppol.eu:2017:poacc:billing:3.0', suffix: 'peppol', transports: ['mail-xml', 'mail-xml-pdf', 'download'] }
];
const EINV_TRANSPORTS = { 'mail-xml': 'E-Mail – nur XML', 'mail-xml-pdf': 'E-Mail – XML + PDF-Sichtbeleg', 'mail-pdf': 'E-Mail – ZUGFeRD-PDF (XML eingebettet)', 'download': 'Nur Datei erzeugen (Download, z. B. für Upload beim Peppol-Access-Point/Portal)' };
const EU_COUNTRIES = ['AT', 'BE', 'BG', 'CY', 'CZ', 'DK', 'EE', 'ES', 'FI', 'FR', 'GR', 'HR', 'HU', 'IE', 'IT', 'LT', 'LU', 'LV', 'MT', 'NL', 'PL', 'PT', 'RO', 'SE', 'SI', 'SK'];
const UNIT_CODES = { 'g': 'GRM', 'kg': 'KGM', 'mg': 'MGM', 'stk': 'C62', 'stück': 'C62', 'st': 'C62', 'l': 'LTR', 'ml': 'MLT', 'pkg': 'XPK', 'dose': 'C62' };
const unitCode = u => (typeof uneceOf === 'function' && uneceOf(String(u || '').trim())) || UNIT_CODES[String(u || '').trim().toLowerCase()] || 'C62';
const einvFmt = id => EINV_FORMATS.find(f => f.id === id);
const xe = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c])).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
const n2 = x => (Math.round((+x + Number.EPSILON) * 100) / 100).toFixed(2);
const nq4 = x => { let s = (+x).toFixed(4).replace(/0+$/, ''); if (/\.\d?$/.test(s)) s = (+x).toFixed(2); return s; };
const d8 = iso => String(iso || '').replace(/-/g, '');

/* Normalisierte Rechnungsdaten aus Beleg + Stammdaten */
function einvData(si) {
  const co = S.settings.co, ev = S.settings.einv, c = S.partners.find(p => p.id === si.customerId) || {};
  const country = (c.country || 'DE').toUpperCase();
  const euC = typeof isEUCountry === 'function' ? isEUCountry(country) : EU_COUNTRIES.includes(country);
  const catOf = (pct, vg) => pct > 0 ? { cat: 'S', reason: '' } : vg && (vg.cat === 'Z' || vg.cat === 'O') ? { cat: vg.cat, reason: vg.cat === 'O' ? (vg.reason || ev.exemptDE) : '' } : country === 'DE' ? { cat: 'E', reason: (vg && vg.reason) || ev.exemptDE } : euC && c.vatId ? { cat: 'K', reason: ev.exemptEU } : { cat: 'G', reason: ev.exportReason };
  const lines = si.lines.map((l, i) => { const it = S.items.find(x => x.id === l.itemId) || {}; const t = catOf(+l.vat, typeof vatGrpOf === 'function' && it.vatGroup ? vatGrpOf(it.vatGroup) : null); return { id: i + 1, gtin: it.gtin || '', origin: it.origin || '', hs: it.hsCode || '', itemNo: it.no || '', name: it.name || '', qty: +l.qty, unit: unitCode(it.uom), price: +l.price, net: +l.net, pct: +l.vat, cat: t.cat, reason: t.reason }; });
  const gm = {}; lines.forEach(l => { const k = l.cat + '|' + l.pct; (gm[k] = gm[k] || { cat: l.cat, pct: l.pct, reason: l.reason, basis: 0 }).basis += l.net; });
  const groups = Object.values(gm).map(g => ({ ...g, basis: +n2(g.basis), tax: +n2(g.basis * g.pct / 100) }));
  const net = +n2(lines.reduce((a, l) => a + l.net, 0)), tax = +n2(groups.reduce((a, g) => a + g.tax, 0));
  const dns = [...new Set(lines.flatMap(l => (si.lines.find((x, i) => i + 1 === l.id) || {}).dnRefs || []))];
  return {
    no: si.no, date: si.date, due: si.due, service: si.serviceDate || si.date, orderRef: si.soNo || '', dnRefs: dns, currency: 'EUR', type: si.isCN ? '381' : '380', precNo: si.isCN ? si.docNo : '',
    terms: si.isCN ? 'Gutschrift zu Rechnung ' + si.docNo : (typeof payTermOf === 'function' && c.payTerm && payTermOf(c.payTerm) && payTermOf(c.payTerm).text) || 'Zahlbar bis ' + String(si.due || '').split('-').reverse().join('.') + ' ohne Abzug',
    seller: { name: co.name, street: co.street, zip: co.zip, city: co.city, country: (co.country || 'DE').toUpperCase(), vatId: (co.vatId || '').replace(/\s+/g, ''), taxNo: co.taxNo || '', regNo: ev.regNo || '', iban: (co.iban || '').replace(/\s+/g, ''), bic: (co.bic || '').replace(/\s+/g, ''), contact: { name: ev.contactName, phone: ev.contactPhone, email: ev.contactEmail }, ep: { scheme: ev.endpointScheme || 'EM', id: ev.endpointId }, peppol: { scheme: ev.peppolScheme, id: ev.peppolId } },
    buyer: { no: c.no || '', name: c.name || '', street: c.street || '', zip: c.zip || '', city: c.city || '', country, vatId: (c.vatId || '').replace(/\s+/g, ''), ref: c.buyerRef || '', email: c.einvEmail || c.email || '', ep: c.endpointId ? { scheme: c.endpointScheme || 'EM', id: c.endpointId } : (c.einvEmail || c.email ? { scheme: 'EM', id: c.einvEmail || c.email } : null), orderRefRequired: !!c.orderRefRequired },
    paymentCode: (typeof payMeansOf === 'function' && c.payMeans && payMeansOf(c.payMeans) ? payMeansOf(c.payMeans).unece : '') || ev.paymentCode || '58', lines, groups, net, tax, gross: +n2(net + tax), siGross: si.gross
  };
}

/* Prüfung der Pflichtangaben (Auszug der Regeln aus EN 16931 / XRechnung / Peppol) */
function einvCheck(si, fmtId) {
  const f = einvFmt(fmtId), d = einvData(si), E = [], W = [], ev = S.settings.einv; if (!f) return { errors: ['Unbekanntes Format.'], warnings: [], d };
  const need = (ok, msg) => { if (!ok) E.push(msg); };
  need(ev.enabled, 'E-Rechnung ist nicht eingerichtet (Administration → E-Rechnung).');
  need(!(si.isCN && f.xml === 'peppol'), 'Peppol BIS verlangt für Gutschriften das UBL-Format „CreditNote“ – bitte XRechnung oder ZUGFeRD verwenden.');
  const s = d.seller, b = d.buyer;
  need(s.name && s.street && s.zip && s.city && s.country, 'Verkäufer: Name und vollständige Anschrift in den Firmendaten pflegen (BT-27, BT-35…BT-40).');
  need(s.vatId || s.taxNo, 'Verkäufer: USt-IdNr. oder Steuernummer pflegen (BT-31/BT-32, BR-CO-9).');
  if (s.vatId) need(/^[A-Z]{2}[A-Z0-9]{2,12}$/.test(s.vatId), 'Verkäufer: USt-IdNr. hat kein gültiges Format.');
  if (f.xml !== 'zugferd') { need(s.contact.name && s.contact.phone && emailOK(s.contact.email), 'Verkäufer-Kontakt (Name, Telefon, E-Mail) pflegen (BR-DE-2/-5/-6).'); }
  need(d.paymentCode !== '58' && d.paymentCode !== '30' || ibanOK(s.iban), 'Verkäufer: gültige IBAN in den Firmendaten pflegen (BT-84).');
  if (f.xml === 'peppol') need(s.peppol.id && s.peppol.scheme, 'Verkäufer: Peppol-Teilnehmer-ID (Schema + ID) in der E-Rechnung-Einrichtung pflegen (BT-34).');
  else if (f.xml === 'xrechnung') need(s.ep.id, 'Verkäufer: elektronische Adresse (BT-34) in der E-Rechnung-Einrichtung pflegen.');
  need(b.name && b.street && b.zip && b.city && b.country, 'Kunde „' + b.name + '“: Name und vollständige Anschrift pflegen (BT-44, BT-50…BT-55).');
  if (f.xml === 'xrechnung') { need(b.ref, 'Kunde „' + b.name + '“: Leitweg-ID / Käuferreferenz pflegen (BT-10, Pflicht bei XRechnung; bei Nicht-Behörden eine vereinbarte Referenz).'); need(b.ep, 'Kunde „' + b.name + '“: elektronische Adresse (E-Mail oder Peppol-ID) pflegen (BT-49).'); }
  if (f.xml === 'peppol') { need(b.ep, 'Kunde „' + b.name + '“: Peppol-ID (Schema + ID) im Kundenstamm pflegen (BT-49).'); need(b.ref || d.orderRef, 'Kunde: Käuferreferenz oder Bestellnummer erforderlich (BT-10/BT-13).'); }
  if (b.ep && b.ep.scheme === 'EM') need(emailOK(b.ep.id), 'Kunde: E-Mail-Adresse der elektronischen Adresse ist ungültig.');
  if (b.orderRefRequired) need(d.orderRef, 'Kunde verlangt Bestellreferenz (BT-13) – am Auftrag fehlt sie.');
  d.groups.forEach(g => { if (g.cat === 'K') need(b.vatId, 'Steuerfreie innergemeinschaftliche Lieferung: USt-IdNr. des Kunden pflegen (BR-IC-11/-12).'); if (g.cat !== 'S') need(g.reason, 'Steuerbefreiungsgrund für Kategorie ' + g.cat + ' in der E-Rechnung-Einrichtung pflegen (BR-E-10 ff.).'); if (g.cat === 'S') need(g.pct > 0, 'Steuersatz fehlt.'); });
  need(d.lines.length > 0, 'Keine Positionen.'); need(Math.abs(d.net + d.tax - d.siGross) < 0.005, 'Summen des Belegs stimmen nicht mit der Berechnung nach EN 16931 überein (' + n2(d.siGross) + ' ≠ ' + n2(d.gross) + ') – Beleg prüfen.');
  need(/^\d{4}-\d{2}-\d{2}$/.test(d.date || ''), 'Rechnungsdatum fehlt.'); need(d.no && d.no.length <= 35, 'Rechnungsnummer fehlt oder zu lang.');
  if (f.pdf) W.push('ZUGFeRD-Container: Das eingebettete XML entspricht dem Profil EN 16931. Das PDF wird ohne eingebettete Schriften erzeugt und ist daher nicht als PDF/A-3 zertifiziert – für Empfänger mit strenger PDF/A-Prüfung bitte XML-Formate (XRechnung) bevorzugen.');
  W.push('Die erzeugte Datei wurde nicht gegen den KoSIT-Validator geprüft. Vor produktivem Einsatz einmal mit dem offiziellen Validator/Mustang prüfen.');
  if (f.xml === 'peppol') W.push('Der Versand über das Peppol-Netzwerk selbst (AS4) erfolgt über einen Access-Point-Anbieter; die Datei kann dort hochgeladen oder per E-Mail an den Anbieter gesendet werden.');
  return { errors: E, warnings: W, d };
}

/* ---------- CII (XRechnung / ZUGFeRD) ---------- */
function buildCII(d, f) {
  const T = (n, v) => v === '' || v == null ? '' : `<${n}>${xe(v)}</${n}>`;
  const party = (p, seller) => `<ram:Name>${xe(p.name)}</ram:Name>` + (seller && p.regNo ? `<ram:SpecifiedLegalOrganization><ram:ID>${xe(p.regNo)}</ram:ID></ram:SpecifiedLegalOrganization>` : '') +
    (seller && p.contact && p.contact.name ? `<ram:DefinedTradeContact><ram:PersonName>${xe(p.contact.name)}</ram:PersonName>${p.contact.phone ? `<ram:TelephoneUniversalCommunication><ram:CompleteNumber>${xe(p.contact.phone)}</ram:CompleteNumber></ram:TelephoneUniversalCommunication>` : ''}${p.contact.email ? `<ram:EmailURIUniversalCommunication><ram:URIID>${xe(p.contact.email)}</ram:URIID></ram:EmailURIUniversalCommunication>` : ''}</ram:DefinedTradeContact>` : '') +
    `<ram:PostalTradeAddress><ram:PostcodeCode>${xe(p.zip)}</ram:PostcodeCode><ram:LineOne>${xe(p.street)}</ram:LineOne><ram:CityName>${xe(p.city)}</ram:CityName><ram:CountryID>${xe(p.country)}</ram:CountryID></ram:PostalTradeAddress>` +
    (p.ep && p.ep.id ? `<ram:URIUniversalCommunication><ram:URIID schemeID="${xe(p.ep.scheme)}">${xe(p.ep.id)}</ram:URIID></ram:URIUniversalCommunication>` : '') +
    (p.vatId ? `<ram:SpecifiedTaxRegistration><ram:ID schemeID="VA">${xe(p.vatId)}</ram:ID></ram:SpecifiedTaxRegistration>` : '') + (seller && p.taxNo ? `<ram:SpecifiedTaxRegistration><ram:ID schemeID="FC">${xe(p.taxNo)}</ram:ID></ram:SpecifiedTaxRegistration>` : '');
  const sellerEp = f.xml === 'peppol' ? d.seller.peppol : d.seller.ep;
  const sl = { ...d.seller, ep: sellerEp };
  const lines = d.lines.map(l => `<ram:IncludedSupplyChainTradeLineItem><ram:AssociatedDocumentLineDocument><ram:LineID>${l.id}</ram:LineID></ram:AssociatedDocumentLineDocument><ram:SpecifiedTradeProduct>${l.gtin ? `<ram:GlobalID schemeID="0160">${xe(l.gtin)}</ram:GlobalID>` : ''}<ram:SellerAssignedID>${xe(l.itemNo)}</ram:SellerAssignedID><ram:Name>${xe(l.name)}</ram:Name>${l.hs ? `<ram:DesignatedProductClassification><ram:ClassCode listID="HS">${xe(l.hs)}</ram:ClassCode></ram:DesignatedProductClassification>` : ''}${l.origin ? `<ram:OriginTradeCountry><ram:ID>${xe(l.origin)}</ram:ID></ram:OriginTradeCountry>` : ''}</ram:SpecifiedTradeProduct><ram:SpecifiedLineTradeAgreement><ram:NetPriceProductTradePrice><ram:ChargeAmount>${nq4(l.price)}</ram:ChargeAmount></ram:NetPriceProductTradePrice></ram:SpecifiedLineTradeAgreement><ram:SpecifiedLineTradeDelivery><ram:BilledQuantity unitCode="${l.unit}">${nq4(l.qty)}</ram:BilledQuantity></ram:SpecifiedLineTradeDelivery><ram:SpecifiedLineTradeSettlement><ram:ApplicableTradeTax><ram:TypeCode>VAT</ram:TypeCode><ram:CategoryCode>${l.cat}</ram:CategoryCode>${l.cat === 'S' ? `<ram:RateApplicablePercent>${n2(l.pct)}</ram:RateApplicablePercent>` : ''}</ram:ApplicableTradeTax><ram:SpecifiedTradeSettlementLineMonetarySummation><ram:LineTotalAmount>${n2(l.net)}</ram:LineTotalAmount></ram:SpecifiedTradeSettlementLineMonetarySummation></ram:SpecifiedLineTradeSettlement></ram:IncludedSupplyChainTradeLineItem>`).join('');
  const taxes = d.groups.map(g => `<ram:ApplicableTradeTax><ram:CalculatedAmount>${n2(g.tax)}</ram:CalculatedAmount><ram:TypeCode>VAT</ram:TypeCode>${g.cat !== 'S' ? `<ram:ExemptionReason>${xe(g.reason)}</ram:ExemptionReason>` : ''}<ram:BasisAmount>${n2(g.basis)}</ram:BasisAmount><ram:CategoryCode>${g.cat}</ram:CategoryCode>${g.cat === 'S' ? `<ram:RateApplicablePercent>${n2(g.pct)}</ram:RateApplicablePercent>` : ''}</ram:ApplicableTradeTax>`).join('');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<rsm:CrossIndustryInvoice xmlns:rsm="urn:un:unece:uncefact:data:standard:CrossIndustryInvoice:100" xmlns:ram="urn:un:unece:uncefact:data:standard:ReusableAggregateBusinessInformationEntity:100" xmlns:udt="urn:un:unece:uncefact:data:standard:UnqualifiedDataType:100" xmlns:qdt="urn:un:unece:uncefact:data:standard:QualifiedDataType:100" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">` +
    `<rsm:ExchangedDocumentContext>${f.xml === 'xrechnung' || f.xml === 'peppol' ? '<ram:BusinessProcessSpecifiedDocumentContextParameter><ram:ID>urn:fdc:peppol.eu:2017:poacc:billing:01:1.0</ram:ID></ram:BusinessProcessSpecifiedDocumentContextParameter>' : ''}<ram:GuidelineSpecifiedDocumentContextParameter><ram:ID>${f.cust}</ram:ID></ram:GuidelineSpecifiedDocumentContextParameter></rsm:ExchangedDocumentContext>` +
    `<rsm:ExchangedDocument><ram:ID>${xe(d.no)}</ram:ID><ram:TypeCode>${d.type}</ram:TypeCode><ram:IssueDateTime><udt:DateTimeString format="102">${d8(d.date)}</udt:DateTimeString></ram:IssueDateTime></rsm:ExchangedDocument>` +
    `<rsm:SupplyChainTradeTransaction>${lines}<ram:ApplicableHeaderTradeAgreement>${d.buyer.ref ? T('ram:BuyerReference', d.buyer.ref) : ''}<ram:SellerTradeParty>${party(sl, true)}</ram:SellerTradeParty><ram:BuyerTradeParty>${party(d.buyer, false)}</ram:BuyerTradeParty>${d.orderRef ? `<ram:BuyerOrderReferencedDocument><ram:IssuerAssignedID>${xe(d.orderRef)}</ram:IssuerAssignedID></ram:BuyerOrderReferencedDocument>` : ''}</ram:ApplicableHeaderTradeAgreement>` +
    `<ram:ApplicableHeaderTradeDelivery><ram:ActualDeliverySupplyChainEvent><ram:OccurrenceDateTime><udt:DateTimeString format="102">${d8(d.service)}</udt:DateTimeString></ram:OccurrenceDateTime></ram:ActualDeliverySupplyChainEvent>${d.dnRefs.length ? `<ram:DespatchAdviceReferencedDocument><ram:IssuerAssignedID>${xe(d.dnRefs.join(', ').slice(0, 100))}</ram:IssuerAssignedID></ram:DespatchAdviceReferencedDocument>` : ''}</ram:ApplicableHeaderTradeDelivery>` +
    `<ram:ApplicableHeaderTradeSettlement><ram:PaymentReference>${xe(d.no)}</ram:PaymentReference><ram:InvoiceCurrencyCode>${d.currency}</ram:InvoiceCurrencyCode><ram:SpecifiedTradeSettlementPaymentMeans><ram:TypeCode>${d.paymentCode}</ram:TypeCode>${d.seller.iban ? `<ram:PayeePartyCreditorFinancialAccount><ram:IBANID>${xe(d.seller.iban)}</ram:IBANID></ram:PayeePartyCreditorFinancialAccount>` : ''}${d.seller.bic ? `<ram:PayeeSpecifiedCreditorFinancialInstitution><ram:BICID>${xe(d.seller.bic)}</ram:BICID></ram:PayeeSpecifiedCreditorFinancialInstitution>` : ''}</ram:SpecifiedTradeSettlementPaymentMeans>${taxes}` +
    `<ram:SpecifiedTradePaymentTerms><ram:Description>${xe(d.terms)}</ram:Description><ram:DueDateDateTime><udt:DateTimeString format="102">${d8(d.due)}</udt:DateTimeString></ram:DueDateDateTime></ram:SpecifiedTradePaymentTerms>` +
    `<ram:SpecifiedTradeSettlementHeaderMonetarySummation><ram:LineTotalAmount>${n2(d.net)}</ram:LineTotalAmount><ram:TaxBasisTotalAmount>${n2(d.net)}</ram:TaxBasisTotalAmount><ram:TaxTotalAmount currencyID="${d.currency}">${n2(d.tax)}</ram:TaxTotalAmount><ram:GrandTotalAmount>${n2(d.gross)}</ram:GrandTotalAmount><ram:DuePayableAmount>${n2(d.gross)}</ram:DuePayableAmount></ram:SpecifiedTradeSettlementHeaderMonetarySummation>${d.precNo ? `<ram:InvoiceReferencedDocument><ram:IssuerAssignedID>${xe(d.precNo)}</ram:IssuerAssignedID></ram:InvoiceReferencedDocument>` : ''}</ram:ApplicableHeaderTradeSettlement></rsm:SupplyChainTradeTransaction></rsm:CrossIndustryInvoice>`;
}

/* ---------- UBL 2.1 (XRechnung-UBL / Peppol BIS 3.0) ---------- */
function buildUBL(d, f) {
  const C = d.currency, ep = (e) => e && e.id ? `<cbc:EndpointID schemeID="${xe(e.scheme)}">${xe(e.id)}</cbc:EndpointID>` : '';
  const addr = p => `<cac:PostalAddress><cbc:StreetName>${xe(p.street)}</cbc:StreetName><cbc:CityName>${xe(p.city)}</cbc:CityName><cbc:PostalZone>${xe(p.zip)}</cbc:PostalZone><cac:Country><cbc:IdentificationCode>${xe(p.country)}</cbc:IdentificationCode></cac:Country></cac:PostalAddress>`;
  const tax = p => (p.vatId ? `<cac:PartyTaxScheme><cbc:CompanyID>${xe(p.vatId)}</cbc:CompanyID><cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:PartyTaxScheme>` : '') + (p.taxNo && !p.vatId ? `<cac:PartyTaxScheme><cbc:CompanyID>${xe(p.taxNo)}</cbc:CompanyID><cac:TaxScheme><cbc:ID>LOC</cbc:ID></cac:TaxScheme></cac:PartyTaxScheme>` : '');
  const sEp = f.xml === 'peppol' ? d.seller.peppol : d.seller.ep;
  const sup = `<cac:AccountingSupplierParty><cac:Party>${ep(sEp)}<cac:PartyName><cbc:Name>${xe(d.seller.name)}</cbc:Name></cac:PartyName>${addr(d.seller)}${tax(d.seller)}<cac:PartyLegalEntity><cbc:RegistrationName>${xe(d.seller.name)}</cbc:RegistrationName>${d.seller.regNo ? `<cbc:CompanyID>${xe(d.seller.regNo)}</cbc:CompanyID>` : ''}</cac:PartyLegalEntity><cac:Contact><cbc:Name>${xe(d.seller.contact.name)}</cbc:Name><cbc:Telephone>${xe(d.seller.contact.phone)}</cbc:Telephone><cbc:ElectronicMail>${xe(d.seller.contact.email)}</cbc:ElectronicMail></cac:Contact></cac:Party></cac:AccountingSupplierParty>`;
  const cus = `<cac:AccountingCustomerParty><cac:Party>${ep(d.buyer.ep)}<cac:PartyName><cbc:Name>${xe(d.buyer.name)}</cbc:Name></cac:PartyName>${addr(d.buyer)}${tax(d.buyer)}<cac:PartyLegalEntity><cbc:RegistrationName>${xe(d.buyer.name)}</cbc:RegistrationName></cac:PartyLegalEntity></cac:Party></cac:AccountingCustomerParty>`;
  const cat = (c, pct, reason) => `<cac:TaxCategory><cbc:ID>${c}</cbc:ID>${c === 'S' ? `<cbc:Percent>${n2(pct)}</cbc:Percent>` : ''}${c !== 'S' ? `<cbc:TaxExemptionReason>${xe(reason)}</cbc:TaxExemptionReason>` : ''}<cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:TaxCategory>`;
  const CN = d.type === '381', LN = CN ? 'CreditNoteLine' : 'InvoiceLine', QN = CN ? 'CreditedQuantity' : 'InvoicedQuantity';
  const lines = d.lines.map(l => `<cac:${LN}><cbc:ID>${l.id}</cbc:ID><cbc:${QN} unitCode="${l.unit}">${nq4(l.qty)}</cbc:${QN}><cbc:LineExtensionAmount currencyID="${C}">${n2(l.net)}</cbc:LineExtensionAmount><cac:Item><cbc:Name>${xe(l.name)}</cbc:Name><cac:SellersItemIdentification><cbc:ID>${xe(l.itemNo)}</cbc:ID></cac:SellersItemIdentification>${l.gtin ? `<cac:StandardItemIdentification><cbc:ID schemeID="0160">${xe(l.gtin)}</cbc:ID></cac:StandardItemIdentification>` : ''}${l.origin ? `<cac:OriginCountry><cbc:IdentificationCode>${xe(l.origin)}</cbc:IdentificationCode></cac:OriginCountry>` : ''}${l.hs ? `<cac:CommodityClassification><cbc:ItemClassificationCode listID="HS">${xe(l.hs)}</cbc:ItemClassificationCode></cac:CommodityClassification>` : ''}<cac:ClassifiedTaxCategory><cbc:ID>${l.cat}</cbc:ID>${l.cat === 'S' ? `<cbc:Percent>${n2(l.pct)}</cbc:Percent>` : ''}<cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:ClassifiedTaxCategory></cac:Item><cac:Price><cbc:PriceAmount currencyID="${C}">${nq4(l.price)}</cbc:PriceAmount></cac:Price></cac:${LN}>`).join('');
  const subs = d.groups.map(g => `<cac:TaxSubtotal><cbc:TaxableAmount currencyID="${C}">${n2(g.basis)}</cbc:TaxableAmount><cbc:TaxAmount currencyID="${C}">${n2(g.tax)}</cbc:TaxAmount>${cat(g.cat, g.pct, g.reason)}</cac:TaxSubtotal>`).join('');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<${CN ? 'CreditNote' : 'Invoice'} xmlns="urn:oasis:names:specification:ubl:schema:xsd:${CN ? 'CreditNote' : 'Invoice'}-2" xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2" xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">` +
    `<cbc:CustomizationID>${f.cust}</cbc:CustomizationID><cbc:ProfileID>urn:fdc:peppol.eu:2017:poacc:billing:01:1.0</cbc:ProfileID><cbc:ID>${xe(d.no)}</cbc:ID><cbc:IssueDate>${d.date}</cbc:IssueDate>${CN ? '' : `<cbc:DueDate>${d.due}</cbc:DueDate>`}<cbc:${CN ? 'CreditNoteTypeCode' : 'InvoiceTypeCode'}>${d.type}</cbc:${CN ? 'CreditNoteTypeCode' : 'InvoiceTypeCode'}><cbc:DocumentCurrencyCode>${C}</cbc:DocumentCurrencyCode>${d.buyer.ref ? `<cbc:BuyerReference>${xe(d.buyer.ref)}</cbc:BuyerReference>` : ''}` +
    `${d.orderRef ? `<cac:OrderReference><cbc:ID>${xe(d.orderRef)}</cbc:ID></cac:OrderReference>` : ''}${d.precNo ? `<cac:BillingReference><cac:InvoiceDocumentReference><cbc:ID>${xe(d.precNo)}</cbc:ID></cac:InvoiceDocumentReference></cac:BillingReference>` : ''}${d.dnRefs.length ? `<cac:DespatchDocumentReference><cbc:ID>${xe(d.dnRefs.join(', ').slice(0, 100))}</cbc:ID></cac:DespatchDocumentReference>` : ''}${sup}${cus}<cac:Delivery><cbc:ActualDeliveryDate>${d.service}</cbc:ActualDeliveryDate></cac:Delivery>` +
    `<cac:PaymentMeans><cbc:PaymentMeansCode>${d.paymentCode}</cbc:PaymentMeansCode><cbc:PaymentID>${xe(d.no)}</cbc:PaymentID>${d.seller.iban ? `<cac:PayeeFinancialAccount><cbc:ID>${xe(d.seller.iban)}</cbc:ID>${d.seller.bic ? `<cac:FinancialInstitutionBranch><cbc:ID>${xe(d.seller.bic)}</cbc:ID></cac:FinancialInstitutionBranch>` : ''}</cac:PayeeFinancialAccount>` : ''}</cac:PaymentMeans>` +
    `<cac:PaymentTerms><cbc:Note>${xe(d.terms)}</cbc:Note></cac:PaymentTerms><cac:TaxTotal><cbc:TaxAmount currencyID="${C}">${n2(d.tax)}</cbc:TaxAmount>${subs}</cac:TaxTotal>` +
    `<cac:LegalMonetaryTotal><cbc:LineExtensionAmount currencyID="${C}">${n2(d.net)}</cbc:LineExtensionAmount><cbc:TaxExclusiveAmount currencyID="${C}">${n2(d.net)}</cbc:TaxExclusiveAmount><cbc:TaxInclusiveAmount currencyID="${C}">${n2(d.gross)}</cbc:TaxInclusiveAmount><cbc:PayableAmount currencyID="${C}">${n2(d.gross)}</cbc:PayableAmount></cac:LegalMonetaryTotal>${lines}</${CN ? 'CreditNote' : 'Invoice'}>`;
}

/* ---------- PDF (Sichtbeleg / ZUGFeRD-Container) ohne Fremdbibliothek ---------- */
const HW = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
const WIN = { '€': 0x80, '–': 0x96, '—': 0x97, '„': 0x84, '“': 0x93, '”': 0x94, '’': 0x92, '‘': 0x91, '•': 0x95 };
const pdfCode = ch => { const c = ch.charCodeAt(0); return WIN[ch] != null ? WIN[ch] : (c < 256 ? c : 63); };
const pdfTxt = s => Array.from(String(s == null ? '' : s)).map(ch => { const c = pdfCode(ch); return c === 40 || c === 41 || c === 92 ? '\\' + String.fromCharCode(c) : c >= 32 && c < 127 ? String.fromCharCode(c) : '\\' + c.toString(8).padStart(3, '0'); }).join('');
const tw = (s, sz, bold) => Array.from(String(s)).reduce((a, ch) => { const c = pdfCode(ch); return a + (c >= 32 && c < 127 ? HW[c - 32] : 556); }, 0) * sz / 1000 * (bold ? 1.05 : 1);
const dmy = iso => String(iso || '').split('-').reverse().join('.');
const eurS = x => (+x).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';

function pdfInvoice(d, xml, f) {
  const pages = []; let cur = null, y = 0;
  const np = () => { cur = []; pages.push(cur); y = 800; };
  const txt = (x, yy, s, sz, bold, right) => { const w = right ? tw(s, sz, bold) : 0; cur.push(`BT /${bold ? 'F2' : 'F1'} ${sz} Tf ${(x - w).toFixed(2)} ${yy.toFixed(2)} Td (${pdfTxt(s)}) Tj ET`); };
  const line = (x1, y1, x2, y2) => cur.push(`0.6 w ${x1} ${y1} m ${x2} ${y2} l S`);
  np(); const s = d.seller, b = d.buyer;
  txt(40, y, s.name, 12, true); txt(40, y - 13, s.street + ' · ' + s.zip + ' ' + s.city, 8.5); txt(555, y, 'Rechnung', 20, true, true); txt(555, y - 18, d.no, 11, false, true); y -= 55;
  txt(40, y, 'Rechnungsempfänger', 7.5); y -= 12; txt(40, y, b.name, 10, true); txt(40, y - 12, b.street, 10); txt(40, y - 24, b.zip + ' ' + b.city + (b.country !== 'DE' ? ', ' + b.country : ''), 10);
  const meta = [['Rechnungsdatum', dmy(d.date)], ['Leistungsdatum', dmy(d.service)], ['Kunden-Nr.', b.no], ['Auftrag', d.orderRef], ['Lieferschein(e)', d.dnRefs.join(', ')], ['Zahlbar bis', dmy(d.due)], ['Käuferreferenz', b.ref]].filter(m => m[1]);
  meta.forEach((m, i) => { txt(330, y - i * 12, m[0], 9); txt(555, y - i * 12, String(m[1]).slice(0, 38), 9, false, true); }); y -= Math.max(60, meta.length * 12 + 14);
  const hdr = () => { line(40, y + 11, 555, y + 11); txt(40, y, 'Pos', 8.5, true); txt(65, y, 'Art.-Nr.', 8.5, true); txt(125, y, 'Bezeichnung', 8.5, true); txt(385, y, 'Menge', 8.5, true, true); txt(430, y, 'Preis', 8.5, true, true); txt(500, y, 'Netto', 8.5, true, true); txt(555, y, 'USt', 8.5, true, true); line(40, y - 4, 555, y - 4); y -= 17; };
  hdr();
  d.lines.forEach(l => { if (y < 150) { np(); hdr(); } txt(40, y, String(l.id), 9); txt(65, y, l.itemNo, 9); txt(125, y, l.name.length > 52 ? l.name.slice(0, 51) + '…' : l.name, 9); txt(385, y, (+l.qty).toLocaleString('de-DE', { maximumFractionDigits: 4 }) + ' ' + ({ GRM: 'g', KGM: 'kg', MGM: 'mg', C62: 'Stk', LTR: 'l', MLT: 'ml', XPK: 'Pkg' }[l.unit] || l.unit), 9, false, true); txt(430, y, (+l.price).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 4 }), 9, false, true); txt(500, y, (+l.net).toLocaleString('de-DE', { minimumFractionDigits: 2 }), 9, false, true); txt(555, y, l.cat === 'S' ? l.pct + ' %' : l.cat, 9, false, true); y -= 14; });
  if (y < 190) { np(); } line(40, y + 6, 555, y + 6); y -= 8;
  txt(450, y, 'Nettobetrag', 9, false, true); txt(555, y, eurS(d.net), 9, false, true); y -= 13;
  d.groups.forEach(g => { txt(450, y, g.cat === 'S' ? 'Umsatzsteuer ' + g.pct + ' %' : 'USt-frei (' + g.cat + ')', 9, false, true); txt(555, y, eurS(g.tax), 9, false, true); y -= 13; });
  txt(450, y, 'Gesamtbetrag', 11, true, true); txt(555, y, eurS(d.gross), 11, true, true); y -= 26;
  d.groups.filter(g => g.cat !== 'S').forEach(g => { txt(40, y, g.reason, 9); y -= 12; });
  txt(40, y, d.terms + '.', 9); y -= 12; txt(40, y, 'Zahlung auf IBAN ' + s.iban + (s.bic ? ', BIC ' + s.bic : '') + ', Verwendungszweck ' + d.no + '.', 9); y -= 12;
  if (xml) { txt(40, y, 'Diese Rechnung enthält die strukturierten Rechnungsdaten (XML, EN 16931) als Anhang „factur-x.xml“.', 8.5); y -= 12; }
  const foot = (pg) => { const t = s.name + ' · ' + s.street + ', ' + s.zip + ' ' + s.city + (s.vatId ? ' · USt-IdNr. ' + s.vatId : '') + (s.taxNo ? ' · St.-Nr. ' + s.taxNo : '') + (s.regNo ? ' · ' + s.regNo : ''); cur = pages[pg]; txt(40, 30, t, 7.5); txt(555, 30, 'Seite ' + (pg + 1) + '/' + pages.length, 7.5, false, true); };
  pages.forEach((_, i) => foot(i));
  /* Objektaufbau */
  const objs = []; const add = o => { objs.push(o); return objs.length; };
  const E = new TextEncoder(); const catId = add(null), pagesId = add(null), f1 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'), f2 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  const kids = pages.map(ops => { const cs = ops.join('\n'); const cid = add({ stream: E.encode(cs), dict: '' }); return add(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R >> >> /Contents ${cid} 0 R >>`); });
  const now = new Date(); const pd = 'D:' + now.toISOString().replace(/[-:T]/g, '').slice(0, 14) + 'Z';
  let extra = '';
  if (xml) {
    const xb = E.encode(xml); const ef = add({ stream: xb, dict: `/Type /EmbeddedFile /Subtype /text#2Fxml /Params << /Size ${xb.length} /ModDate (${pd}) >>` });
    const fs = add(`<< /Type /Filespec /F (factur-x.xml) /UF (factur-x.xml) /AFRelationship /Data /Desc (Factur-X/ZUGFeRD Rechnungsdaten) /EF << /F ${ef} 0 R /UF ${ef} 0 R >> >>`);
    const xmp = E.encode(`<?xpacket begin="\uFEFF" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:fx="urn:factur-x:pdfa:CrossIndustryDocument:invoice:1p0#"><fx:DocumentType>INVOICE</fx:DocumentType><fx:DocumentFileName>factur-x.xml</fx:DocumentFileName><fx:Version>1.0</fx:Version><fx:ConformanceLevel>EN 16931</fx:ConformanceLevel></rdf:Description></rdf:RDF></x:xmpmeta><?xpacket end="w"?>`);
    const mdId = add({ stream: xmp, dict: '/Type /Metadata /Subtype /XML' }); extra = ` /Names << /EmbeddedFiles << /Names [(factur-x.xml) ${fs} 0 R] >> >> /AF [${fs} 0 R] /Metadata ${mdId} 0 R`;
  }
  const info = add(`<< /Title (${pdfTxt('Rechnung ' + d.no)}) /Author (${pdfTxt(s.name)}) /Producer (Phytops ERP) /CreationDate (${pd}) >>`);
  objs[catId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R${extra} >>`; objs[pagesId - 1] = `<< /Type /Pages /Kids [${kids.map(k => k + ' 0 R').join(' ')}] /Count ${kids.length} >>`;
  const parts = []; let off = 0; const push = u => { parts.push(u); off += u.length; }; const A = x => E.encode(x); const offs = [];
  push(A('%PDF-1.7\n')); push(new Uint8Array([0x25, 0xE2, 0xE3, 0xCF, 0xD3, 0x0A])); 
  objs.forEach((o, i) => { offs.push(off); if (typeof o === 'string') push(A(`${i + 1} 0 obj\n${o}\nendobj\n`)); else { push(A(`${i + 1} 0 obj\n<< ${o.dict} /Length ${o.stream.length} >>\nstream\n`)); push(o.stream); push(A('\nendstream\nendobj\n')); } });
  const xr = off; push(A(`xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map(x => String(x).padStart(10, '0') + ' 00000 n \n').join('') + `trailer\n<< /Size ${objs.length + 1} /Root ${catId} 0 R /Info ${info} 0 R >>\nstartxref\n${xr}\n%%EOF\n`));
  const out = new Uint8Array(off); let p = 0; parts.forEach(u => { out.set(u, p); p += u.length; }); return out;
}

/* ---------- Dateien je Format/Übertragungsweg ---------- */
function einvFiles(si, fmtId, transport) {
  const f = einvFmt(fmtId), c = einvCheck(si, fmtId); if (c.errors.length) throw new Error('E-Rechnung nicht erzeugbar: ' + c.errors[0]);
  const d = c.d, E = new TextEncoder(), base = String(si.no).replace(/[^\w\-]/g, '_'), xml = f.kind === 'cii' ? buildCII(d, f) : buildUBL(d, f), files = [];
  if (f.pdf) files.push({ name: base + '_zugferd.pdf', mime: 'application/pdf', bytes: pdfInvoice(d, xml, f), role: 'pdf+xml' });
  else { files.push({ name: base + '_' + f.suffix + '.xml', mime: 'application/xml', bytes: E.encode(xml), role: 'xml' }); if (transport === 'mail-xml-pdf') files.push({ name: base + '.pdf', mime: 'application/pdf', bytes: pdfInvoice(d, null, f), role: 'pdf' }); }
  return files;
}
if (typeof module !== 'undefined') module.exports = {};

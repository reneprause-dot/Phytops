'use strict';
/* Phytops ERP – Stammdatentabellen und erweiterte Artikel-/Partnerdaten (ab Version 1.9.0)
   Relationstabellen im Stil von Dynamics 365 Business Central: Einheiten (mit UN/ECE-Code), Länder, Artikelkategorien,
   MwSt.-Produktbuchungsgruppen, Lagerbuchungsgruppen, Zahlungsbedingungen, Zahlungsformen, Lieferbedingungen (Incoterms),
   Versandarten, Zolltarifnummern, Sorten, Darreichungsformen, E-Rechnungs-Adress-Schemata.
   Bezug zwischen Tabellen und Karten immer über den Code. Codes lassen sich nicht ändern oder löschen, solange sie verwendet werden. */

const MD_ENUM = {
  btm: ['Betäubungsmittel (Anlage III BtMG)', 'Kein Betäubungsmittel', 'Ausgenommene Zubereitung', 'Noch nicht festgelegt'],
  grow: ['', 'Indoor', 'Gewächshaus', 'Outdoor'],
  quality: ['', 'Pharmazeutische Qualität (GMP)', 'GACP-konform', 'Sonstige'],
  vatCat: ['S', 'Z', 'E', 'O'],
  region: ['Inland', 'EU', 'Drittland'],
};
const MD_VATCAT_TXT = { S: 'S – Regelsatz/ermäßigt', Z: 'Z – Nullsatz', E: 'E – steuerbefreit', O: 'O – nicht steuerbar' };
const MC = (k, h, o) => Object.assign({ k, h, t: 'str' }, o || {});

/* ---------- Tabellendefinitionen ---------- */
const MD = {
  uoms: { label: 'Einheiten', one: 'Einheit', upper: false, info: 'Basis- und Umrechnungseinheiten. Der UN/ECE-Code (Recommendation 20) wird auf der E-Rechnung ausgegeben.', cols: [
    MC('code', 'Code', { req: true, max: 10, d: 'z. B. g, kg, Stk' }), MC('name', 'Bezeichnung', { req: true }), MC('unece', 'UN/ECE-Code', { req: true, re: /^[A-Z0-9]{2,3}$/, d: 'z. B. GRM (Gramm), KGM (Kilogramm), C62 (Stück), MLT, LTR' }), MC('dec', 'Nachkommastellen', { t: 'num', d: '0 bis 4' }), MC('active', 'Aktiv', { t: 'bool' })] },
  countries: { label: 'Länder / Regionen', one: 'Land', upper: true, info: 'ISO-3166-Länder mit EU-Kennzeichen. Das EU-Kennzeichen steuert die Steuerkategorie auf der E-Rechnung (innergemeinschaftliche Lieferung).', cols: [
    MC('code', 'ISO-Code', { req: true, re: /^[A-Z]{2}$/, d: 'zweistellig, z. B. DE' }), MC('name', 'Name', { req: true }), MC('iso3', 'ISO-Code 3', { re: /^[A-Z]{3}$/, d: 'optional, z. B. DEU' }), MC('eu', 'EU-Mitglied', { t: 'bool' }), MC('vatPrefix', 'USt-IdNr.-Präfix', { re: /^[A-Z]{2}$/, d: 'z. B. DE, Griechenland = EL' }), MC('active', 'Aktiv', { t: 'bool' })] },
  itemCats: { label: 'Artikelkategorien', one: 'Artikelkategorie', upper: true, info: 'Hierarchisch (übergeordnete Kategorie).', cols: [
    MC('code', 'Code', { req: true, max: 20 }), MC('name', 'Bezeichnung', { req: true }), MC('parent', 'Übergeordnet', { ref: 'itemCats', d: 'Code der übergeordneten Kategorie' }), MC('active', 'Aktiv', { t: 'bool' })] },
  vatGroups: { label: 'MwSt.-Produktbuchungsgruppen', one: 'MwSt.-Produktbuchungsgruppe', upper: true, info: 'Steuersatz je Artikel. Bei 0 % bestimmt die Steuerkategorie (UNTDID 5305), wie die E-Rechnung die Position ausweist.', cols: [
    MC('code', 'Code', { req: true, max: 20 }), MC('name', 'Bezeichnung', { req: true }), MC('rate', 'Steuersatz %', { t: 'num', req: true }), MC('cat', 'Steuerkategorie (E-Rechnung)', { t: 'enum', en: MD_ENUM.vatCat, d: 'S Regelsatz, Z Nullsatz, E steuerbefreit, O nicht steuerbar; bei Satz > 0 immer S' }), MC('reason', 'Befreiungsgrund (Text)', { d: 'erscheint bei Kategorie E/O auf der E-Rechnung (BT-120)' }), MC('active', 'Aktiv', { t: 'bool' })] },
  postGroups: { label: 'Lagerbuchungsgruppen', one: 'Lagerbuchungsgruppe', upper: true, info: 'Optionale Abweichung von der Buchungsmatrix: eigene Bestands- und Wareneinsatzkonten (SKR03) für Artikel dieser Gruppe.', cols: [
    MC('code', 'Code', { req: true, max: 20 }), MC('name', 'Bezeichnung', { req: true }), MC('invAcc', 'Bestandskonto', { req: true, d: 'Aktivkonto' }), MC('cogsAcc', 'Wareneinsatzkonto', { req: true, d: 'Aufwandskonto' }), MC('active', 'Aktiv', { t: 'bool' })] },
  payTerms: { label: 'Zahlungsbedingungen', one: 'Zahlungsbedingung', upper: true, info: 'Zahlungsziel und Skonto. Der Text erscheint als Zahlungsbedingung (BT-20) auf der E-Rechnung.', cols: [
    MC('code', 'Code', { req: true, max: 20 }), MC('name', 'Bezeichnung', { req: true }), MC('days', 'Zahlungsziel (Tage)', { t: 'num', req: true }), MC('skPct', 'Skonto %', { t: 'num' }), MC('skDays', 'Skonto Tage', { t: 'num' }), MC('text', 'Text für E-Rechnung', { d: 'leer = automatisch „Zahlbar bis …“' }), MC('active', 'Aktiv', { t: 'bool' })] },
  payMeans: { label: 'Zahlungsformen', one: 'Zahlungsform', upper: true, info: 'Der UNTDID-4461-Code wird als Zahlungsart (BT-81) in die E-Rechnung übernommen.', cols: [
    MC('code', 'Code', { req: true, max: 20 }), MC('name', 'Bezeichnung', { req: true }), MC('unece', 'UNTDID-4461-Code', { req: true, re: /^[A-Z0-9]{1,3}$/, d: '58 SEPA-Überweisung, 59 SEPA-Lastschrift, 30 Überweisung, 10 Bar, 48 Karte' }), MC('active', 'Aktiv', { t: 'bool' })] },
  shipTerms: { label: 'Lieferbedingungen (Incoterms)', one: 'Lieferbedingung', upper: true, info: 'Incoterms® 2020 und eigene Bedingungen.', cols: [
    MC('code', 'Code', { req: true, max: 10 }), MC('name', 'Bezeichnung', { req: true }), MC('active', 'Aktiv', { t: 'bool' })] },
  shipMethods: { label: 'Versandarten', one: 'Versandart', upper: true, info: 'Spediteure und Versandwege.', cols: [
    MC('code', 'Code', { req: true, max: 20 }), MC('name', 'Bezeichnung', { req: true }), MC('track', 'Sendungsverfolgung (URL)', { d: 'optional' }), MC('active', 'Aktiv', { t: 'bool' })] },
  hsCodes: { label: 'Zolltarifnummern', one: 'Zolltarifnummer', upper: false, info: 'KN/HS-Codes für Außenhandel (6 bis 10 Ziffern). Bitte mit Zoll bzw. Steuerberater abstimmen.', cols: [
    MC('code', 'Tarifnummer', { req: true, re: /^\d{6,10}$/, d: '6–10 Ziffern ohne Leerzeichen' }), MC('name', 'Bezeichnung', { req: true }), MC('active', 'Aktiv', { t: 'bool' })] },
  strains: { label: 'Sorten', one: 'Sorte', upper: true, info: 'Cannabissorten mit typischer Wirkstoffspanne.', cols: [
    MC('code', 'Code', { req: true, max: 20 }), MC('name', 'Sortenname', { req: true }), MC('kind', 'Typ', { t: 'enum', en: ['', 'Sativa', 'Indica', 'Hybrid', 'Sonstige'] }), MC('thcMin', 'THC % von', { t: 'num' }), MC('thcMax', 'THC % bis', { t: 'num' }), MC('cbdMin', 'CBD % von', { t: 'num' }), MC('cbdMax', 'CBD % bis', { t: 'num' }), MC('active', 'Aktiv', { t: 'bool' })] },
  dosageForms: { label: 'Darreichungsformen', one: 'Darreichungsform', upper: true, info: 'z. B. Blüten, Extrakt, Granulat.', cols: [
    MC('code', 'Code', { req: true, max: 20 }), MC('name', 'Bezeichnung', { req: true }), MC('active', 'Aktiv', { t: 'bool' })] },
  btmStati: { label: 'BtM-/Rechtsstatus', one: 'Rechtsstatus', upper: false, info: 'Auswahlliste für das Feld „BtM-/Rechtsstatus“ am Artikel. Die Bezeichnung wird am Artikel gespeichert.', cols: [
    MC('code', 'Bezeichnung', { req: true, max: 80, d: 'wird am Artikel gespeichert' }), MC('name', 'Beschreibung'), MC('active', 'Aktiv', { t: 'bool' })] },
  growMethods: { label: 'Anbauarten', one: 'Anbauart', upper: false, info: 'Auswahlliste für das Feld „Anbauart“ am Artikel.', cols: [
    MC('code', 'Bezeichnung', { req: true, max: 80 }), MC('name', 'Beschreibung'), MC('active', 'Aktiv', { t: 'bool' })] },
  qualities: { label: 'Qualitätsstufen', one: 'Qualitätsstufe', upper: false, info: 'Auswahlliste für das Feld „Qualität“ am Artikel (z. B. GMP, GACP).', cols: [
    MC('code', 'Bezeichnung', { req: true, max: 80 }), MC('name', 'Beschreibung'), MC('active', 'Aktiv', { t: 'bool' })] },
  permitKinds: { label: 'Erlaubnisarten', one: 'Erlaubnisart', upper: false, info: 'Auswahlliste für „Art der Erlaubnis“ bei Kunden und Lieferanten.', cols: [
    MC('code', 'Bezeichnung', { req: true, max: 80 }), MC('name', 'Beschreibung'), MC('active', 'Aktiv', { t: 'bool' })] },
  einvSchemes: { label: 'Adress-Schemata (E-Rechnung)', one: 'Adress-Schema', upper: true, info: 'Kennungen der elektronischen Adresse (ISO 6523 / EAS), z. B. 0204 Leitweg-ID.', cols: [
    MC('code', 'Code', { req: true, re: /^[0-9A-Z]{2,4}$/ }), MC('name', 'Bezeichnung', { req: true }), MC('active', 'Aktiv', { t: 'bool' })] },
};
const MD_ORDER = ['uoms', 'countries', 'itemCats', 'vatGroups', 'postGroups', 'payTerms', 'payMeans', 'shipTerms', 'shipMethods', 'hsCodes', 'strains', 'dosageForms', 'btmStati', 'growMethods', 'qualities', 'permitKinds', 'einvSchemes'];

/* Standard-Codelisten (öffentliche Normen, keine Geschäftsdaten); Anwender können ergänzen und deaktivieren */
const MD_SEED = {
  uoms: [['g', 'Gramm', 'GRM', 3], ['kg', 'Kilogramm', 'KGM', 3], ['mg', 'Milligramm', 'MGM', 3], ['Stk', 'Stück', 'C62', 0], ['ml', 'Milliliter', 'MLT', 3], ['l', 'Liter', 'LTR', 3], ['Pkg', 'Packung', 'XPK', 0]],
  countries: [['DE', 'Deutschland', 'DEU', 1, 'DE'], ['AT', 'Österreich', 'AUT', 1, 'AT'], ['BE', 'Belgien', 'BEL', 1, 'BE'], ['BG', 'Bulgarien', 'BGR', 1, 'BG'], ['HR', 'Kroatien', 'HRV', 1, 'HR'], ['CY', 'Zypern', 'CYP', 1, 'CY'], ['CZ', 'Tschechien', 'CZE', 1, 'CZ'], ['DK', 'Dänemark', 'DNK', 1, 'DK'], ['EE', 'Estland', 'EST', 1, 'EE'], ['FI', 'Finnland', 'FIN', 1, 'FI'], ['FR', 'Frankreich', 'FRA', 1, 'FR'], ['GR', 'Griechenland', 'GRC', 1, 'EL'], ['HU', 'Ungarn', 'HUN', 1, 'HU'], ['IE', 'Irland', 'IRL', 1, 'IE'], ['IT', 'Italien', 'ITA', 1, 'IT'], ['LV', 'Lettland', 'LVA', 1, 'LV'], ['LT', 'Litauen', 'LTU', 1, 'LT'], ['LU', 'Luxemburg', 'LUX', 1, 'LU'], ['MT', 'Malta', 'MLT', 1, 'MT'], ['NL', 'Niederlande', 'NLD', 1, 'NL'], ['PL', 'Polen', 'POL', 1, 'PL'], ['PT', 'Portugal', 'PRT', 1, 'PT'], ['RO', 'Rumänien', 'ROU', 1, 'RO'], ['SK', 'Slowakei', 'SVK', 1, 'SK'], ['SI', 'Slowenien', 'SVN', 1, 'SI'], ['ES', 'Spanien', 'ESP', 1, 'ES'], ['SE', 'Schweden', 'SWE', 1, 'SE'],
    ['CH', 'Schweiz', 'CHE', 0, ''], ['GB', 'Vereinigtes Königreich', 'GBR', 0, ''], ['NO', 'Norwegen', 'NOR', 0, ''], ['US', 'Vereinigte Staaten', 'USA', 0, ''], ['CA', 'Kanada', 'CAN', 0, ''], ['AU', 'Australien', 'AUS', 0, ''], ['IL', 'Israel', 'ISR', 0, ''], ['CO', 'Kolumbien', 'COL', 0, ''], ['MK', 'Nordmazedonien', 'MKD', 0, ''], ['LS', 'Lesotho', 'LSO', 0, ''], ['JM', 'Jamaika', 'JAM', 0, ''], ['UY', 'Uruguay', 'URY', 0, ''], ['ZA', 'Südafrika', 'ZAF', 0, ''], ['TH', 'Thailand', 'THA', 0, ''], ['MW', 'Malawi', 'MWI', 0, ''], ['ZW', 'Simbabwe', 'ZWE', 0, '']],
  vatGroups: [['UST19', 'Umsatzsteuer Regelsatz 19 %', 19, 'S', ''], ['UST7', 'Umsatzsteuer ermäßigt 7 %', 7, 'S', ''], ['UST0', 'Umsatzsteuer 0 % (steuerfrei/Export)', 0, 'E', '']],
  payMeans: [['UEBERWEISUNG', 'Überweisung (SEPA)', '58'], ['LASTSCHRIFT', 'Lastschrift (SEPA)', '59'], ['BAR', 'Barzahlung', '10'], ['KARTE', 'Kartenzahlung', '48']],
  shipTerms: [['EXW', 'Ex Works (ab Werk)'], ['FCA', 'Free Carrier (frei Frachtführer)'], ['CPT', 'Carriage Paid To (frachtfrei)'], ['CIP', 'Carriage and Insurance Paid To'], ['DAP', 'Delivered at Place'], ['DPU', 'Delivered at Place Unloaded'], ['DDP', 'Delivered Duty Paid'], ['FAS', 'Free Alongside Ship'], ['FOB', 'Free On Board'], ['CFR', 'Cost and Freight'], ['CIF', 'Cost, Insurance and Freight']],
  einvSchemes: [['EM', 'E-Mail-Adresse'], ['0204', 'Leitweg-ID (Deutschland)'], ['9930', 'USt-IdNr. Deutschland'], ['0088', 'GLN (EAN-Standortnummer)'], ['0060', 'DUNS-Nummer'], ['0007', 'Organisationsnr. Schweden'], ['0192', 'Organisationsnr. Norwegen']],
};
const MD_SEED2 = {
  itemCats: [['BLUETEN', 'Cannabisblüten', ''], ['EXTRAKTE', 'Cannabisextrakte', ''], ['DRONABINOL', 'Dronabinol / THC-Zubereitungen', ''], ['CBD', 'Cannabidiol (CBD)', ''], ['FERTIGARZNEI', 'Fertigarzneimittel', ''], ['REZEPTUR', 'Rezepturarzneimittel', ''], ['VERPACKUNG', 'Verpackungsmaterial', ''], ['VP-PRIM', 'Primärpackmittel', 'VERPACKUNG'], ['VP-SEK', 'Sekundärpackmittel', 'VERPACKUNG'], ['ETIKETTEN', 'Etiketten und Beipackzettel', 'VERPACKUNG']],
  dosageForms: [['BLUETEN', 'Cannabisblüten, getrocknet'], ['BLUETEN-ZERKL', 'Cannabisblüten, zerkleinert/gemahlen'], ['EXTRAKT', 'Cannabisextrakt'], ['OEL', 'Öl zum Einnehmen'], ['TROPFEN', 'Tropfen zum Einnehmen'], ['KAPSELN', 'Kapseln'], ['SPRAY', 'Spray zur Anwendung in der Mundhöhle'], ['GRANULAT', 'Granulat'], ['ISOLAT', 'Isolat (kristallin)']],
  strains: [['AMNESIA-HAZE', 'Amnesia Haze', 'Sativa'], ['JACK-HERER', 'Jack Herer', 'Sativa'], ['SUPER-LEMON-HAZE', 'Super Lemon Haze', 'Sativa'], ['NORTHERN-LIGHTS', 'Northern Lights', 'Indica'], ['GRANDDADDY-PURPLE', 'Granddaddy Purple', 'Indica'], ['OG-KUSH', 'OG Kush', 'Hybrid'], ['GIRL-SCOUT-COOKIES', 'Girl Scout Cookies', 'Hybrid'], ['BLUE-DREAM', 'Blue Dream', 'Hybrid'], ['WHITE-WIDOW', 'White Widow', 'Hybrid'], ['GELATO', 'Gelato', 'Hybrid'], ['HARLEQUIN', 'Harlequin (CBD-reich)', 'Sativa'], ['ACDC', 'ACDC (CBD-reich)', 'Hybrid']],
  hsCodes: [['12119086', 'Pflanzen und Pflanzenteile für Pharmazie u. ä., andere (u. a. getrocknete Cannabisblüten)'], ['130219', 'Pflanzensäfte und -auszüge, andere (u. a. Cannabisextrakt), HS 1302.19'], ['293295', 'Tetrahydrocannabinole, alle Isomere (z. B. Dronabinol), HS 2932.95'], ['29329500', 'Tetrahydrocannabinole, alle Isomere (EU-Warennummer)']],
  shipMethods: [['DHL-PAKET', 'DHL Paket'], ['DHL-EXPRESS', 'DHL Express'], ['UPS', 'UPS'], ['DPD', 'DPD'], ['SPEDITION', 'Spedition (Stückgut)'], ['KUEHL', 'Temperaturgeführter Transport'], ['KURIER', 'Sicherheits-/Wertkurier'], ['ABHOLUNG', 'Selbstabholung']],
  payTerms: [['N0', 'Sofort fällig', 0, 0, 0], ['N14', '14 Tage netto', 14, 0, 0], ['N30', '30 Tage netto', 30, 0, 0], ['N60', '60 Tage netto', 60, 0, 0], ['S14-2', '14 Tage 2 % Skonto, 30 Tage netto', 30, 2, 14]],
  btmStati: [['Betäubungsmittel (Anlage III BtMG)', 'Verkehrsfähig nur mit Erlaubnis nach BtMG'], ['Kein Betäubungsmittel', ''], ['Ausgenommene Zubereitung', 'Ausgenommene Zubereitung nach BtMG'], ['Noch nicht festgelegt', '']],
  growMethods: [['Indoor', ''], ['Gewächshaus', ''], ['Outdoor', '']],
  qualities: [['Pharmazeutische Qualität (GMP)', ''], ['GACP-konform', ''], ['Sonstige', '']],
  permitKinds: [['BtM-Erlaubnis', ''], ['Großhandelserlaubnis (GDP)', ''], ['Herstellungs-/Einfuhrerlaubnis (GMP)', ''], ['Apothekenbetriebserlaubnis', ''], ['Sonstige', '']],
};
const MD_SEEDVER = 2;
/* Vorbelegung: nur fehlende Codes werden ergänzt; je Datenbestand einmal je Stand der Codelisten (Stand 2) */
function mdSeed(force) {
  if (!S.meta) S.meta = {};
  const run = force || (S.meta.mdSeedVer || (S.meta.mdSeeded ? 1 : 0)) < MD_SEEDVER, was1 = S.meta.mdSeeded || (S.meta.mdSeedVer || 0) >= 1;
  const add = (c, rows, f, ver) => { const fresh = !S[c]; if (!S[c]) S[c] = []; if (!run) return; if (!fresh && ver === 1 && was1 && !force) return; rows.forEach(r => { if (!S[c].some(x => String(x.code).toLowerCase() === String(r[0]).toLowerCase())) S[c].push(Object.assign({ id: uid('md'), active: true }, f(r))); }); };
  add('uoms', MD_SEED.uoms, r => ({ code: r[0], name: r[1], unece: r[2], dec: r[3] }), 1);
  add('countries', MD_SEED.countries, r => ({ code: r[0], name: r[1], iso3: r[2], eu: !!r[3], vatPrefix: r[4] }), 1);
  add('vatGroups', MD_SEED.vatGroups, r => ({ code: r[0], name: r[1], rate: r[2], cat: r[3], reason: r[4] }), 1);
  add('payMeans', MD_SEED.payMeans, r => ({ code: r[0], name: r[1], unece: r[2] }), 1);
  add('shipTerms', MD_SEED.shipTerms, r => ({ code: r[0], name: r[1] }), 1);
  add('einvSchemes', MD_SEED.einvSchemes, r => ({ code: r[0], name: r[1] }), 1);
  add('itemCats', MD_SEED2.itemCats, r => ({ code: r[0], name: r[1], parent: r[2] }), 2);
  add('dosageForms', MD_SEED2.dosageForms, r => ({ code: r[0], name: r[1] }), 2);
  add('strains', MD_SEED2.strains, r => ({ code: r[0], name: r[1], kind: r[2], thcMin: '', thcMax: '', cbdMin: '', cbdMax: '' }), 2);
  add('hsCodes', MD_SEED2.hsCodes, r => ({ code: r[0], name: r[1] }), 2);
  add('shipMethods', MD_SEED2.shipMethods, r => ({ code: r[0], name: r[1], track: '' }), 2);
  add('payTerms', MD_SEED2.payTerms, r => ({ code: r[0], name: r[1], days: r[2], skPct: r[3] || '', skDays: r[4] || '', text: '' }), 2);
  ['btmStati', 'growMethods', 'qualities', 'permitKinds'].forEach(c => add(c, MD_SEED2[c], r => ({ code: r[0], name: r[1] }), 2));
  MD_ORDER.forEach(c => { if (!S[c]) S[c] = []; });
  if (run) { S.meta.mdSeeded = true; S.meta.mdSeedVer = MD_SEEDVER; }
}
/* Migration: bestehende Artikel/Partner auf die Tabellen abbilden, fehlende Codes werden angelegt */
function mdMigrate() {
  mdSeed();
  const ensure = (c, code, mk) => { if (code && !mdGet(c, code)) S[c].push(Object.assign({ id: uid('md'), active: true, code }, mk)); };
  S.items.forEach(it => {
    if (it.uom) { const u = mdGet('uoms', it.uom); if (u) it.uom = u.code; else { const un = typeof UNIT_CODES !== 'undefined' ? UNIT_CODES[String(it.uom).toLowerCase()] : ''; ensure('uoms', it.uom, { name: it.uom, unece: un || 'C62', dec: 3 }); } }
    if (it.vatGroup === undefined) { const vg = S.vatGroups.find(v => v.rate === +it.vat); if (vg) it.vatGroup = vg.code; else if (it.vat !== undefined && it.vat !== '') { ensure('vatGroups', 'UST' + String(it.vat).replace('.', '_'), { name: 'Umsatzsteuer ' + it.vat + ' %', rate: +it.vat, cat: +it.vat > 0 ? 'S' : 'E', reason: '' }); it.vatGroup = 'UST' + String(it.vat).replace('.', '_'); } else it.vatGroup = ''; }
    if (it.sorte && !it.strain) { const code = String(it.sorte).toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 20); if (code) { ensure('strains', code, { name: it.sorte, kind: '', thcMin: 0, thcMax: 0, cbdMin: 0, cbdMax: 0 }); it.strain = code; } }
    ['btmStatus', 'growMethod', 'quality'].forEach(k => { const c = { btmStatus: 'btmStati', growMethod: 'growMethods', quality: 'qualities' }[k]; if (it[k]) ensure(c, it[k], { name: '' }); });
    ['units', 'cat', 'gtin', 'hsCode', 'origin', 'form', 'postGroup', 'name2', 'searchName', 'btmStatus', 'manufacturerId', 'vendorId', 'vendorItemNo', 'storeNote', 'permitNo', 'permitUntil', 'pzn', 'terpenes', 'growMethod', 'quality', 'note'].forEach(k => { if (it[k] === undefined) it[k] = k === 'units' ? [] : ''; });
    ['leadDays', 'reorder', 'safety', 'maxStock', 'storeTempMin', 'storeTempMax', 'weightNet', 'weightGross', 'thcMin', 'thcMax', 'cbdMin', 'cbdMax'].forEach(k => { if (it[k] === undefined) it[k] = ''; });
    if (it.irradiated === undefined) it.irradiated = false; if (!it.btmStatus) it.btmStatus = it.reg ? MD_ENUM.btm[0] : MD_ENUM.btm[3];
  });
  S.partners.forEach(p => {
    const cc = (p.country || 'DE').toUpperCase(); ensure('countries', cc, { name: cc, iso3: '', eu: false, vatPrefix: '' });
    if (p.payTerm === undefined) { const d = +p.terms || 0, code = 'N' + d; ensure('payTerms', code, { name: d + ' Tage netto', days: d, skPct: 0, skDays: 0, text: '' }); p.payTerm = code; }
    if (p.erlaubnisArt) ensure('permitKinds', p.erlaubnisArt, { name: '' });
    if (p.endpointScheme) ensure('einvSchemes', p.endpointScheme, { name: p.endpointScheme });
    ['name2', 'searchName', 'street2', 'region', 'mobile', 'web', 'payMeans', 'shipTerms', 'shipMethod', 'lastAudit'].forEach(k => { if (p[k] === undefined) p[k] = ''; });
    if (p.auditMonths === undefined) p.auditMonths = ''; if (!p.contacts) p.contacts = p.contact ? [{ name: p.contact, func: '', email: p.email || '', phone: p.phone || '' }] : []; if (p.leadDays === undefined) p.leadDays = '';
    if (!p.banks) p.banks = p.iban ? [{ name: '', iban: p.iban, bic: p.bic || '', def: true }] : [];
  });
}

/* ---------- Zugriff ---------- */
const mdGet = (c, code) => (S[c] || []).find(x => String(x.code).toLowerCase() === String(code ?? '').toLowerCase());
const mdActive = c => (S[c] || []).filter(x => x.active !== false);
const uomOf = code => mdGet('uoms', code);
const uneceOf = code => { const u = uomOf(code); return u ? u.unece : ''; };
const countryOf = code => mdGet('countries', code);
const isEUCountry = code => { const c = countryOf(code); return c ? !!c.eu : (typeof EU_COUNTRIES !== 'undefined' && EU_COUNTRIES.includes(String(code).toUpperCase())); };
const vatGrpOf = code => mdGet('vatGroups', code);
const payTermOf = code => mdGet('payTerms', code);
const payMeansOf = code => mdGet('payMeans', code);
const pgOf = code => mdGet('postGroups', code);
const mdName = (c, code) => { const r = mdGet(c, code); return r ? r.name : ''; };
/* Optionen für Auswahlfelder: aktive Einträge plus der aktuell gespeicherte Wert */
const mdOpts = (c, cur, blank, fmt) => [...(blank === false ? [] : [['', '– keine Angabe –']]), ...(S[c] || []).filter(x => x.active !== false || String(x.code).toLowerCase() === String(cur ?? '').toLowerCase()).map(x => [x.code, fmt ? fmt(x) : x.code + (x.name ? ' · ' + x.name : '') + (x.active === false ? ' (inaktiv)' : '')])];

/* Verwendungsnachweis je Tabelle */
function mdRefs(c, code) {
  const eq = v => String(v ?? '').toLowerCase() === String(code).toLowerCase(), n = (arr, f) => arr.filter(f).length;
  switch (c) {
    case 'uoms': return n(S.items, i => eq(i.uom) || (i.units || []).some(u => eq(u.uom)));
    case 'countries': return n(S.partners, p => eq(p.country)) + n(S.items, i => eq(i.origin)) + n(S.batches, b => eq(b.origin));
    case 'itemCats': return n(S.items, i => eq(i.cat)) + n(S.itemCats, x => eq(x.parent));
    case 'vatGroups': return n(S.items, i => eq(i.vatGroup));
    case 'postGroups': return n(S.items, i => eq(i.postGroup));
    case 'payTerms': return n(S.partners, p => eq(p.payTerm));
    case 'payMeans': return n(S.partners, p => eq(p.payMeans));
    case 'shipTerms': return n(S.partners, p => eq(p.shipTerms));
    case 'shipMethods': return n(S.partners, p => eq(p.shipMethod));
    case 'hsCodes': return n(S.items, i => eq(i.hsCode));
    case 'strains': return n(S.items, i => eq(i.strain));
    case 'dosageForms': return n(S.items, i => eq(i.form));
    case 'btmStati': return n(S.items, i => eq(i.btmStatus));
    case 'growMethods': return n(S.items, i => eq(i.growMethod));
    case 'qualities': return n(S.items, i => eq(i.quality));
    case 'permitKinds': return n(S.partners, p => eq(p.erlaubnisArt));
    case 'einvSchemes': return n(S.partners, p => eq(p.endpointScheme));
  } return 0;
}

/* ---------- Speichern / Löschen ---------- */
function mdCheck(c, o, ex) {
  const acc = (no, types, what) => { const a = accOf(no); if (!a) throw new Error(what + ': Konto ' + no + ' existiert nicht.'); if (!types.includes(a[2])) throw new Error(what + ': Konto ' + no + ' hat die falsche Kontoart.'); };
  if (c === 'uoms') { if (o.dec !== '' && o.dec != null && !(o.dec >= 0 && o.dec <= 4 && Number.isInteger(+o.dec))) throw new Error('Nachkommastellen: ganze Zahl von 0 bis 4.'); }
  if (c === 'vatGroups') { if (!(o.rate >= 0 && o.rate <= 100)) throw new Error('Steuersatz muss zwischen 0 und 100 liegen.'); if (o.rate > 0) o.cat = 'S'; else if (!o.cat || o.cat === 'S') o.cat = 'E'; if (o.cat === 'S' && o.rate === 0) throw new Error('Kategorie S ist nur bei Steuersatz über 0 zulässig.'); }
  if (c === 'postGroups') { acc(o.invAcc, ['A'], 'Bestandskonto'); acc(o.cogsAcc, ['X'], 'Wareneinsatzkonto'); }
  if (c === 'payTerms') { if (!(o.days >= 0 && o.days <= 365)) throw new Error('Zahlungsziel: 0 bis 365 Tage.'); if (o.skPct && (o.skPct < 0 || o.skPct > 20)) throw new Error('Skonto: 0 bis 20 %.'); if (o.skPct && !(o.skDays >= 0 && o.skDays < o.days)) throw new Error('Skontofrist muss kürzer als das Zahlungsziel sein.'); }
  if (c === 'itemCats' && o.parent) { const par = mdGet('itemCats', o.parent); if (!par) throw new Error('Übergeordnete Kategorie ' + o.parent + ' existiert nicht.'); if (ex) { let p = par, guard = 0; while (p && guard++ < 50) { if (p.code === ex.code) throw new Error('Kategorien dürfen sich nicht selbst enthalten (Zirkelbezug).'); p = p.parent ? mdGet('itemCats', p.parent) : null; } } }
  if (c === 'strains') { if (o.thcMin > o.thcMax && o.thcMax) throw new Error('THC: „von“ ist größer als „bis“.'); if (o.cbdMin > o.cbdMax && o.cbdMax) throw new Error('CBD: „von“ ist größer als „bis“.'); }
  if (c === 'countries' && o.vatPrefix === '' && o.eu) { /* erlaubt: Präfix kann nachgetragen werden */ }
  if (c === 'shipMethods' && o.track && !/^https:\/\//i.test(o.track)) throw new Error('Sendungsverfolgung: nur https://-Adressen.');
}
function mdNorm(c, f) {
  const T = MD[c], o = {};
  T.cols.forEach(col => {
    let v = f[col.k]; const lbl = col.h;
    if (col.t === 'bool') { o[col.k] = v === undefined ? true : !!v; return; }
    if (col.t === 'num') { if (v === '' || v == null) { if (col.req) throw new Error(lbl + ' fehlt.'); o[col.k] = ''; return; } const n = typeof v === 'number' ? v : parseFloat(String(v).replace(',', '.')); if (isNaN(n)) throw new Error(lbl + ': keine Zahl.'); o[col.k] = n; return; }
    v = v == null ? '' : String(v).trim();
    if (col.k === 'code') { if (T.upper) v = v.toUpperCase(); }
    if (col.t === 'enum' && v && !col.en.includes(v)) throw new Error(lbl + ': „' + v + '“ nicht zulässig (' + col.en.filter(Boolean).join(', ') + ').');
    if (col.k !== 'code' && col.re && col.k !== 'name' && T.upper && ['vatPrefix', 'iso3'].includes(col.k)) v = v.toUpperCase();
    if (col.k === 'unece') v = v.toUpperCase();
    if (!v && col.req) throw new Error(lbl + ' fehlt.');
    if (v && col.re && !col.re.test(v)) throw new Error(lbl + ': Format ungültig' + (col.d ? ' (' + col.d + ')' : '') + '.');
    if (v && col.max && v.length > col.max) throw new Error(lbl + ': höchstens ' + col.max + ' Zeichen.');
    if (col.ref && v && !mdGet(col.ref, v)) throw new Error(lbl + ': „' + v + '“ existiert nicht.');
    o[col.k] = v;
  }); return o;
}
function saveMD(c, f) {
  return tx(() => {
    need('md.edit'); const T = MD[c]; if (!T) throw new Error('Unbekannte Tabelle.'); const o = mdNorm(c, f);
    const dup = (S[c] || []).find(x => String(x.code).toLowerCase() === o.code.toLowerCase() && x.id !== f.id);
    if (dup) throw new Error(T.one + ' „' + o.code + '“ existiert bereits.');
    if (f.id) {
      const ex = (S[c] || []).find(x => x.id === f.id); if (!ex) throw new Error('Datensatz nicht gefunden.');
      if (ex.code.toLowerCase() !== o.code.toLowerCase() && mdRefs(c, ex.code)) throw new Error('Der Code „' + ex.code + '“ wird verwendet und kann nicht geändert werden. Bitte stattdessen einen neuen Eintrag anlegen.');
      mdCheck(c, o, ex); const ch = diffObj(ex, o); if (!ch.length) return ex.id; Object.assign(ex, o); audit('Stammdatentabelle geändert', T.label, ex.code, ex.name, ch); mdRebuildAcc(c); return ex.id;
    }
    mdCheck(c, o, null); const r = Object.assign({ id: uid('md') }, o); S[c].push(r); audit('Stammdatentabelle angelegt', T.label, r.code, r.name); mdRebuildAcc(c); return r.id;
  });
}
function deleteMD(c, id) {
  return tx(() => {
    need('md.edit'); const T = MD[c], r = (S[c] || []).find(x => x.id === id); if (!r) throw new Error('Datensatz nicht gefunden.');
    const n = mdRefs(c, r.code); if (n) throw new Error('„' + r.code + '“ wird in ' + n + ' Datensatz/Datensätzen verwendet und kann nicht gelöscht werden. Bitte stattdessen deaktivieren.');
    S[c] = S[c].filter(x => x.id !== id); audit('Stammdatentabelle gelöscht', T.label, r.code, r.name); mdRebuildAcc(c);
  });
}
function mdRebuildAcc() { /* Platzhalter: Konten stammen aus Kontenplan, Tabellen wirken über pgOf() */ }

/* ---------- Karten: Zusatzfelder prüfen ---------- */
const gtinOK = v => { const s = String(v || ''); if (!/^\d{8}$|^\d{12,14}$/.test(s)) return false; const d = s.split('').map(Number), chk = d.pop(); let sum = 0; d.reverse().forEach((x, i) => { sum += x * (i % 2 === 0 ? 3 : 1); }); return (10 - sum % 10) % 10 === chk; };
const pznOK = v => { const s = String(v || ''); if (!/^\d{8}$/.test(s)) return false; let sum = 0; for (let i = 0; i < 7; i++) sum += (+s[i]) * (i + 1); const c = sum % 11; return c !== 10 && c === +s[7]; };
function mdRef(c, v, label, ex, key) { /* Wert muss in der Tabelle existieren und aktiv sein (außer unverändert) */
  v = String(v ?? '').trim(); if (!v) return ''; const r = mdGet(c, v); if (!r) throw new Error(label + ': „' + v + '“ existiert nicht in der Tabelle ' + MD[c].label + '.');
  if (r.active === false && !(ex && String(ex[key] || '').toLowerCase() === v.toLowerCase())) throw new Error(label + ': „' + r.code + '“ ist deaktiviert.'); return r.code;
}
const mdNum = (v, label, min, max) => { if (v === '' || v == null) return ''; const n = typeof v === 'number' ? v : parseFloat(String(v).replace(',', '.')); if (isNaN(n)) throw new Error(label + ': keine Zahl.'); if (min != null && n < min) throw new Error(label + ': mindestens ' + min + '.'); if (max != null && n > max) throw new Error(label + ': höchstens ' + max + '.'); return n; };
function itemExtra(f, ex) {
  const E = ex || {}, o = {}, str = (k, max) => { const v = String(f[k] ?? '').trim(); if (max && v.length > max) throw new Error(k + ' zu lang.'); return v; };
  o.name2 = str('name2', 100); o.searchName = str('searchName', 60);
  o.uom = mdRef('uoms', f.uom || E.uom || 'g', 'Einheit', E, 'uom') || 'g';
  o.cat = mdRef('itemCats', f.cat, 'Artikelkategorie', E, 'cat');
  o.vatGroup = mdRef('vatGroups', f.vatGroup, 'MwSt.-Produktbuchungsgruppe', E, 'vatGroup');
  if (o.vatGroup) o.vat = vatGrpOf(o.vatGroup).rate; else if (f.vat !== undefined && f.vat !== '' && +f.vat >= 0) { const vg = S.vatGroups.find(v => v.rate === +f.vat && v.active !== false); o.vatGroup = vg ? vg.code : ''; }
  o.postGroup = mdRef('postGroups', f.postGroup, 'Lagerbuchungsgruppe', E, 'postGroup');
  if (ex && (E.postGroup || '') !== o.postGroup && S.batches.some(b => b.itemId === ex.id)) throw new Error('Die Lagerbuchungsgruppe kann nicht geändert werden, solange Chargen existieren (Bestandskonten würden sich verschieben).');
  o.hsCode = mdRef('hsCodes', f.hsCode, 'Zolltarifnummer', E, 'hsCode'); o.origin = mdRef('countries', f.origin, 'Ursprungsland', E, 'origin');
  o.strain = mdRef('strains', f.strain, 'Sorte', E, 'strain'); o.form = mdRef('dosageForms', f.form, 'Darreichungsform', E, 'form');
  if (o.strain) o.sorte = mdName('strains', o.strain); else o.sorte = String(f.sorte || '').trim();
  const g_ = String(f.gtin || '').replace(/\s+/g, ''); if (g_ && !gtinOK(g_)) throw new Error('GTIN/EAN ungültig (8, 12, 13 oder 14 Ziffern mit korrekter Prüfziffer).'); o.gtin = g_;
  const pz = String(f.pzn || '').replace(/\s+/g, ''); if (pz && !pznOK(pz)) throw new Error('PZN ungültig (8 Ziffern mit korrekter Prüfziffer).'); o.pzn = pz;
  ['manufacturerId', 'vendorId'].forEach(k => { const v = f[k] || ''; if (v) { const p = S.partners.find(x => x.id === v); if (!p || p.kind !== 'K') throw new Error((k === 'vendorId' ? 'Standardlieferant' : 'Hersteller') + ' muss ein angelegter Lieferant sein.'); } o[k] = v; });
  o.vendorItemNo = str('vendorItemNo', 60); o.storeNote = str('storeNote', 200); o.terpenes = str('terpenes', 200); o.note = str('note', 500);
  o.leadDays = mdNum(f.leadDays, 'Beschaffungszeit (Tage)', 0, 3650); o.reorder = mdNum(f.reorder, 'Meldebestand', 0); o.safety = mdNum(f.safety, 'Sicherheitsbestand', 0); o.maxStock = mdNum(f.maxStock, 'Maximalbestand', 0);
  o.storeTempMin = mdNum(f.storeTempMin, 'Lagertemperatur min.', -80, 80); o.storeTempMax = mdNum(f.storeTempMax, 'Lagertemperatur max.', -80, 80); if (o.storeTempMin !== '' && o.storeTempMax !== '' && o.storeTempMin > o.storeTempMax) throw new Error('Lagertemperatur: min. ist größer als max.');
  if (o.reorder !== '' && o.maxStock !== '' && o.maxStock && o.reorder > o.maxStock) throw new Error('Meldebestand darf den Maximalbestand nicht überschreiten.');
  o.weightNet = mdNum(f.weightNet, 'Nettogewicht', 0); o.weightGross = mdNum(f.weightGross, 'Bruttogewicht', 0); if (o.weightNet !== '' && o.weightGross !== '' && o.weightGross < o.weightNet) throw new Error('Bruttogewicht ist kleiner als das Nettogewicht.');
  ['thcMin', 'thcMax', 'cbdMin', 'cbdMax'].forEach(k => { o[k] = mdNum(f[k], k.startsWith('thc') ? 'THC-Spezifikation' : 'CBD-Spezifikation', 0, 100); });
  if (o.thcMin !== '' && o.thcMax !== '' && o.thcMin > o.thcMax) throw new Error('THC-Spezifikation: „von“ ist größer als „bis“.'); if (o.cbdMin !== '' && o.cbdMax !== '' && o.cbdMin > o.cbdMax) throw new Error('CBD-Spezifikation: „von“ ist größer als „bis“.');
  { const dflt = mdGet('btmStati', MD_ENUM.btm[3]); o.btmStatus = mdRef('btmStati', f.btmStatus, 'BtM-/Rechtsstatus', E, 'btmStatus') || (E.btmStatus && mdGet('btmStati', E.btmStatus) ? E.btmStatus : (dflt && dflt.active !== false ? dflt.code : '')); }
  o.growMethod = mdRef('growMethods', f.growMethod, 'Anbauart', E, 'growMethod'); o.quality = mdRef('qualities', f.quality, 'Qualität', E, 'quality'); o.irradiated = !!f.irradiated;
  o.permitNo = str('permitNo', 60); o.permitUntil = f.permitUntil || ''; if (o.permitUntil && !/^\d{4}-\d{2}-\d{2}$/.test(o.permitUntil)) throw new Error('Genehmigung gültig bis: ungültiges Datum.');
  const seen = new Set([o.uom.toLowerCase()]);
  o.units = (f.units || []).filter(u => u && u.uom).map(u => { const code = mdRef('uoms', u.uom, 'Alternative Einheit', null, ''); if (seen.has(code.toLowerCase())) throw new Error('Einheit „' + code + '“ ist doppelt (oder gleich der Basiseinheit).'); seen.add(code.toLowerCase()); const q = +u.qty; if (!(q > 0)) throw new Error('Umrechnung für „' + code + '“: Menge je Basiseinheit muss größer 0 sein.'); return { uom: code, qty: r4(q), sales: !!u.sales, purch: !!u.purch }; });
  return o;
}
function partnerExtra(f, ex, kind) {
  const E = ex || {}, o = {}, str = (k, max) => { const v = String(f[k] ?? '').trim(); if (max && v.length > max) throw new Error(k + ' zu lang.'); return v; };
  o.name2 = str('name2', 100); o.searchName = str('searchName', 60); o.street2 = str('street2', 100); o.region = str('region', 60); o.mobile = str('mobile', 40); o.web = str('web', 200);
  if (o.web && !/^https?:\/\//i.test(o.web)) throw new Error('Webseite: bitte mit http:// oder https:// angeben.');
  o.country = mdRef('countries', (f.country || 'DE').toUpperCase(), 'Land', E, 'country') || 'DE';
  o.erlaubnisArt = mdRef('permitKinds', f.erlaubnisArt, 'Art der Erlaubnis', E, 'erlaubnisArt');
  o.payTerm = mdRef('payTerms', f.payTerm, 'Zahlungsbedingung', E, 'payTerm'); if (o.payTerm) o.terms = payTermOf(o.payTerm).days;
  o.payMeans = mdRef('payMeans', f.payMeans, 'Zahlungsform', E, 'payMeans'); o.shipTerms = mdRef('shipTerms', f.shipTerms, 'Lieferbedingung', E, 'shipTerms'); o.shipMethod = mdRef('shipMethods', f.shipMethod, 'Versandart', E, 'shipMethod');
  if (f.endpointScheme) o.endpointScheme = mdRef('einvSchemes', f.endpointScheme, 'Adress-Schema', E, 'endpointScheme');
  o.leadDays = mdNum(f.leadDays, 'Lieferzeit (Tage)', 0, 3650); o.lastAudit = f.lastAudit || ''; if (o.lastAudit && !/^\d{4}-\d{2}-\d{2}$/.test(o.lastAudit)) throw new Error('Letztes Audit: ungültiges Datum.'); if (o.lastAudit > today()) throw new Error('Letztes Audit liegt in der Zukunft.');
  o.auditMonths = mdNum(f.auditMonths, 'Audit-Intervall (Monate)', 1, 120);
  o.contacts = (f.contacts || []).filter(c => c && (c.name || c.email || c.phone)).map(c => { if (!String(c.name || '').trim()) throw new Error('Ansprechpartner: Name fehlt.'); if (c.email && !emailOK(c.email)) throw new Error('Ansprechpartner ' + c.name + ': E-Mail ungültig.'); return { name: String(c.name).trim(), func: String(c.func || '').trim(), email: String(c.email || '').trim(), phone: String(c.phone || '').trim() }; });
  const banks = (f.banks || []).filter(b => b && (b.iban || b.bic || b.name)).map(b => { const iban = String(b.iban || '').replace(/\s+/g, '').toUpperCase(); if (!iban) throw new Error('Bankverbindung: IBAN fehlt.'); if (!ibanOK(iban)) throw new Error('Bankverbindung: IBAN ' + iban + ' ungültig (Prüfsumme).'); return { name: String(b.name || '').trim(), iban, bic: String(b.bic || '').replace(/\s+/g, '').toUpperCase(), def: !!b.def }; });
  if (banks.length && !banks.some(b => b.def)) banks[0].def = true; let seenDef = false; banks.forEach(b => { if (b.def) { if (seenDef) b.def = false; seenDef = true; } });
  if (new Set(banks.map(b => b.iban)).size !== banks.length) throw new Error('Bankverbindung: IBAN doppelt erfasst.');
  o.banks = banks; const d = banks.find(b => b.def); if (d) { o.iban = d.iban; o.bic = d.bic; } else if (f.iban) { o.iban = String(f.iban).replace(/\s+/g, '').toUpperCase(); o.bic = String(f.bic || '').replace(/\s+/g, '').toUpperCase(); o.banks = [{ name: '', iban: o.iban, bic: o.bic, def: true }]; } else { o.iban = ''; o.bic = ''; }
  const mainC = o.contacts[0]; if (mainC && !f.contact) o.contact = mainC.name;
  return o;
}
const partnerNextAudit = p => p.lastAudit && p.auditMonths ? (() => { const d = new Date(p.lastAudit + 'T12:00:00'); d.setMonth(d.getMonth() + (+p.auditMonths)); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); })() : '';
/* Prüfung der Spezifikation bei der QS-Freigabe (nur wenn am Artikel hinterlegt) */
function specCheck(it, thc, cbd) {
  const out = []; const chk = (v, mn, mx, nm) => { if (v == null || v === '') return; if (mn !== '' && mn != null && v < mn) out.push(nm + ' ' + v + ' % liegt unter der Spezifikation (' + mn + (mx !== '' && mx != null ? '–' + mx : '') + ' %)'); if (mx !== '' && mx != null && v > mx) out.push(nm + ' ' + v + ' % liegt über der Spezifikation (' + (mn !== '' && mn != null ? mn + '–' : '') + mx + ' %)'); };
  chk(thc, it.thcMin, it.thcMax, 'THC'); chk(cbd, it.cbdMin, it.cbdMax, 'CBD'); return out;
}
/* Mengenumrechnung über die Artikel-Einheiten */
function uomConv(it, qty, fromUom, toUom) {
  const f = (u) => { if (!u || String(u).toLowerCase() === String(it.uom).toLowerCase()) return 1; const x = (it.units || []).find(y => String(y.uom).toLowerCase() === String(u).toLowerCase()); if (!x) throw new Error('Einheit ' + u + ' ist beim Artikel ' + it.no + ' nicht hinterlegt.'); return x.qty; };
  return r4(qty * f(fromUom) / f(toUom));
}

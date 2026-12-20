'use strict';
/* ==========================================================================
   Phytops ERP – Kernlogik
   Stammdaten · Einkauf · Lager/Chargen · Fertigung · Verkauf · Finanzbuchhaltung
   Berechtigungen · Freigaben · Audit Trail (Hash-Kette)
   Eigenständig: eigener Speicherbereich, keine Verbindung zu anderen Apps.
   ========================================================================== */
const APP_VERSION = '1.11.0';
const STORE_KEY = 'phytops.standalone.v1';
const SESS_KEY = 'phytops.standalone.session';
const AI_KEY = 'phytops.standalone.ai';
const DEMO_PW = 'Start123!';
let S = null, CUR = null;
/* Speicher-Adapter: in der Windows-App verschlüsselt (Electron safeStorage/DPAPI), im Browser localStorage */
const NS = () => (typeof window !== 'undefined' && window.nativeStore) || localStorage;

/* ---------- Berechtigungskatalog ---------- */
const PERMS = [
  ['view.stamm', 'Stammdaten ansehen', 'Ansicht'], ['view.einkauf', 'Einkauf ansehen', 'Ansicht'],
  ['view.lager', 'Lager & Chargen ansehen', 'Ansicht'], ['view.fertigung', 'Fertigung ansehen', 'Ansicht'],
  ['view.verkauf', 'Verkauf ansehen', 'Ansicht'], ['view.finanzen', 'Finanzen ansehen', 'Ansicht'],
  ['view.audit', 'Audit Trail ansehen', 'Ansicht'],
  ['item.edit', 'Artikel anlegen/ändern', 'Stammdaten'], ['loc.edit', 'Lagerorte/Lagerplätze pflegen', 'Stammdaten'], ['proc.run', 'Prozess-Automat ausführen (Testdurchläufe mit echten Datensätzen, überspringt Freigaben/Vier-Augen)', 'Administration'], ['md.edit', 'Stammdatentabellen pflegen (Einheiten, Länder, Kategorien, Buchungsgruppen …)', 'Stammdaten'], ['partner.edit', 'Lieferanten/Kunden anlegen/ändern', 'Stammdaten'],
  ['partner.approve', 'Lieferanten/Kunden qualifizieren', 'Stammdaten'],
  ['po.edit', 'Bestellung erfassen', 'Einkauf'], ['po.approve', 'Bestellung freigeben', 'Einkauf'],
  ['gr.post', 'Wareneingang buchen', 'Einkauf'], ['stock.move', 'Umlagerung buchen', 'Lager'], ['pi.post', 'Eingangsrechnung buchen', 'Einkauf'],
  ['pi.approve', 'Rechnungsabweichung freigeben', 'Einkauf'],
  ['batch.qc', 'Chargen prüfen/freigeben/sperren (QS)', 'Qualität'], ['batch.destroy', 'Chargen vernichten', 'Qualität'],
  ['mo.edit', 'Fertigungsauftrag erfassen', 'Fertigung'], ['mo.release', 'Fertigungsauftrag freigeben (QS)', 'Fertigung'],
  ['mo.complete', 'Fertigung rückmelden', 'Fertigung'],
  ['so.edit', 'Kundenauftrag erfassen', 'Verkauf'], ['so.approve', 'Kundenauftrag freigeben (Kreditlimit)', 'Verkauf'],
  ['dn.post', 'Lieferung / Lieferschein buchen', 'Verkauf'], ['si.post', 'Ausgangsrechnung erstellen', 'Verkauf'], ['si.einvoice', 'E-Rechnung erzeugen & per Mail versenden', 'Verkauf'],
  ['cn.post', 'Gutschriften / Rechnungsstorno buchen', 'Finanzen'], ['pay.reverse', 'Zahlungen stornieren', 'Finanzen'], ['ret.post', 'Retoure / Rücklieferung / Beleg-Storno (Lager)', 'Lager'],
  ['pay.out', 'Zahlung an Lieferanten buchen', 'Finanzen'], ['pay.in', 'Zahlungseingang buchen', 'Finanzen'],
  ['gl.manual', 'Manuelle Buchung', 'Finanzen'],
  ['admin.users', 'Benutzer verwalten', 'Administration'], ['admin.roles', 'Rollen & Rechte verwalten', 'Administration'],
  ['admin.settings', 'Systemeinstellungen', 'Administration'], ['data.import', 'Stapelimport (Rapid Start) nutzen', 'Administration'], ['data.export', 'Stapelexport / Datenexport nutzen', 'Administration'], ['admin.data', 'Datensicherung / Zurücksetzen', 'Administration'],
  ['ai.use', 'KI-Assistent nutzen', 'Administration'],
  ['acc.edit', 'Kontenplan, Buchungsmatrix, Kostenstellen pflegen', 'Finanzen'], ['bank.post', 'Bankabgleich: Kontoauszüge importieren und buchen', 'Finanzen'], ['dun.post', 'Mahnwesen: Mahnungen erstellen', 'Finanzen'],
  ['ust.post', 'USt-Voranmeldung erstellen und verbuchen', 'Finanzen'], ['asset.edit', 'Anlagenbuchhaltung (Zugang, AfA, Abgang)', 'Finanzen'],
  ['inv.count', 'Inventur zählen / erfassen', 'Lager'], ['inv.post', 'Inventurdifferenzen buchen', 'Lager'], ['dms.edit', 'Dokumente / Artikelbilder hochladen', 'Stammdaten'], ['dms.delete', 'Dokumente löschen', 'Stammdaten']
];
const ALLV = ['view.stamm', 'view.einkauf', 'view.lager', 'view.fertigung', 'view.verkauf', 'view.finanzen', 'view.audit'];
const DEFAULT_ROLES = [
  { id: 'admin', name: 'Administrator (System)', system: true, perms: [...ALLV, 'admin.users', 'admin.roles', 'admin.settings', 'admin.data', 'loc.edit', 'data.import', 'data.export', 'ai.use', 'acc.edit', 'dms.edit', 'dms.delete', 'md.edit', 'proc.run'] },
  { id: 'einkauf', name: 'Einkauf', perms: ['view.stamm', 'view.einkauf', 'view.lager', 'item.edit', 'md.edit', 'partner.edit', 'po.edit', 'data.import', 'data.export', 'ai.use'] },
  { id: 'lager', name: 'Lager / Logistik / Fertigung', perms: ['view.stamm', 'view.einkauf', 'view.lager', 'view.fertigung', 'view.verkauf', 'gr.post', 'dn.post', 'mo.edit', 'mo.complete', 'stock.move', 'loc.edit', 'ret.post', 'data.import', 'data.export', 'ai.use'] },
  { id: 'qs', name: 'Qualitätssicherung (QS)', perms: ['view.stamm', 'view.einkauf', 'view.lager', 'view.fertigung', 'view.verkauf', 'view.audit', 'item.edit', 'partner.approve', 'batch.qc', 'batch.destroy', 'mo.release', 'stock.move', 'data.export', 'ai.use'] },
  { id: 'vertrieb', name: 'Vertrieb', perms: ['view.stamm', 'view.lager', 'view.verkauf', 'partner.edit', 'so.edit', 'data.export', 'ai.use'] },
  { id: 'fibu', name: 'Finanzbuchhaltung', perms: ['view.stamm', 'view.einkauf', 'view.verkauf', 'view.finanzen', 'partner.edit', 'pi.post', 'si.post', 'si.einvoice', 'pay.out', 'pay.in', 'cn.post', 'gl.manual', 'data.import', 'data.export', 'ai.use'] },
  { id: 'migration', name: 'Datenmigration (Einrichtung, befristet)', perms: [...ALLV, 'item.edit', 'partner.edit', 'loc.edit', 'gl.manual', 'batch.qc', 'data.import', 'data.export'] },
  { id: 'leitung', name: 'Geschäftsleitung', perms: [...ALLV, 'po.approve', 'pi.approve', 'so.approve', 'pay.reverse', 'data.export', 'ai.use'] }
];
/* Funktionstrennung (Segregation of Duties): Kombinationen, die in einer Rolle vermieden werden sollen */
const SOD = [
  ['po.edit', 'po.approve', 'Bestellung erfassen und selbst freigeben'],
  ['po.edit', 'gr.post', 'Bestellen und Ware annehmen'],
  ['gr.post', 'batch.qc', 'Ware annehmen und selbst zur Verwendung freigeben'],
  ['mo.complete', 'batch.qc', 'Produzieren und selbst freigeben'],
  ['mo.edit', 'mo.release', 'Fertigungsauftrag erfassen und selbst freigeben'],
  ['pi.post', 'pi.approve', 'Rechnung buchen und Abweichung selbst freigeben'],
  ['pi.post', 'pay.out', 'Rechnung buchen und bezahlen'],
  ['so.edit', 'so.approve', 'Auftrag erfassen und Kreditlimit selbst freigeben'],
  ['partner.edit', 'partner.approve', 'Partner anlegen und selbst qualifizieren'],
  ['batch.qc', 'batch.destroy', 'Chargen freigeben und vernichten'],
  ['gl.manual', 'pay.out', 'Manuell buchen und Zahlungen ausführen'],
  ['inv.count', 'inv.post', 'Inventur zählen und die Differenz selbst buchen'],
  ['admin.users', 'gl.manual', 'Benutzer verwalten und Buchungen erfassen']
];
function sodConflicts(perms) { return SOD.filter(([a, b]) => perms.includes(a) && perms.includes(b)).map(x => x[2]); }

/* ---------- Kontenplan SKR03 und Buchungsmatrix ---------- */
/* Der Kontenrahmen steht in skr03.js; eigene Konten ergänzt der Anwender (S.settings.accExtra).
   Alle automatischen Buchungen lösen ihre Konten über die Buchungsmatrix auf (Standard: SKR03). */
let ACCOUNTS = SKR03.slice();
function rebuildAcc() { const ex = ((typeof S !== 'undefined' && S && S.settings && S.settings.accExtra) || []).map(a => [a.no, a.name, a.type, true]); ACCOUNTS = SKR03.concat(ex).sort((x, y) => x[0] < y[0] ? -1 : 1); }
const TYPES = ['Rohware', 'Verpackung', 'Handelsware', 'Fertigerzeugnis'];
const MX_DEF = { bank: '1200', ar: '1400', ap: '1600', grir: '1700', freight: '3800', ppv: '3700', scrap: '4900', own: '8990', invdiff: '3950', vatpay: '1780', capital: '0800', opening: '9000', afa: '4830', gwg: '4855', assetloss: '2310', cash: '1000', fee: '2705' };
const MX_ROLES = [
  ['ar', 'Forderungen aus Lieferungen und Leistungen (Debitoren-Sammelkonto)', 'A'], ['ap', 'Verbindlichkeiten aus Lieferungen und Leistungen (Kreditoren-Sammelkonto)', 'P'],
  ['grir', 'Wareneingang nicht fakturiert (Verrechnung Wareneingang/Rechnung)', 'P'], ['bank', 'Bank (Zahlungsverkehr)', 'A'], ['cash', 'Kasse', 'A'],
  ['freight', 'Bezugsnebenkosten (Fracht, Zoll)', 'X'], ['ppv', 'Einkaufspreisdifferenzen (Rechnung ≠ Bestellpreis)', 'X'], ['scrap', 'Vernichtung / Bestandsverluste', 'X'],
  ['own', 'Fertigungsumlage (aktivierte Eigenleistung)', 'E'], ['invdiff', 'Inventurdifferenzen (Bestandsveränderung)', 'X'],
  ['vatpay', 'Umsatzsteuer-Vorauszahlungen (Verrechnung Voranmeldung)', 'P'], ['capital', 'Gezeichnetes Kapital', 'P'], ['opening', 'Saldenvorträge / Eröffnungsbilanz', 'P'],
  ['afa', 'Abschreibungen auf Sachanlagen', 'X'], ['gwg', 'Sofortabschreibung geringwertiger Wirtschaftsgüter', 'X'], ['assetloss', 'Anlagenabgang (Restbuchwert bei Buchverlust)', 'X'], ['fee', 'Mahngebühren / sonstige Erträge', 'E']
];
const MX_ITEM_DEF = { Rohware: { inv: '3970', cogs: '3400' }, Verpackung: { inv: '3970', cogs: '3400' }, Handelsware: { inv: '3980', cogs: '3400' }, Fertigerzeugnis: { inv: '7110', cogs: '3400' } };
const TAX_DEF = [
  { rate: 19, rev: '8400', out: '1776', inp: '1576', skG: '8736', skR: '3736' },
  { rate: 7, rev: '8300', out: '1771', inp: '1571', skG: '8731', skR: '3731' },
  { rate: 0, rev: '8200', out: '', inp: '', skG: '8730', skR: '3730' }
];
const mx = r => ((S && S.settings && S.settings.matrix) || {})[r] || MX_DEF[r];
const mxItem = t => Object.assign({}, MX_ITEM_DEF[t] || MX_ITEM_DEF.Handelsware, ((S && S.settings && S.settings.matrixItem) || {})[t] || {});
const taxCodes = () => (S && S.settings && S.settings.taxCodes && S.settings.taxCodes.length ? S.settings.taxCodes : TAX_DEF);
const taxCode = rate => { const c = taxCodes().find(x => +x.rate === +rate); if (!c) throw new Error('Steuersatz ' + rate + ' % ist in der Buchungsmatrix (Steuerschlüssel) nicht angelegt.'); return c; };
const invAcc = it => { const pg = it.postGroup && typeof pgOf === 'function' ? pgOf(it.postGroup) : null; return pg ? pg.invAcc : mxItem(it.type).inv; };
const cogsAcc = it => { const pg = it.postGroup && typeof pgOf === 'function' ? pgOf(it.postGroup) : null; return pg ? pg.cogsAcc : mxItem(it.type).cogs; };
const invAccs = () => [...new Set([...TYPES.map(t => mxItem(t).inv), ...((S && S.postGroups) || []).map(x => x.invAcc)])];
const controlAccs = () => [...new Set([mx('ar'), mx('ap'), mx('grir'), ...invAccs()])];
const accOf = a => ACCOUNTS.find(x => x[0] === a);
const sumBy = (m, k, v) => { m[k] = r2((m[k] || 0) + v); };
/* Netto und USt je Steuersatz (Summe je Satz gerundet, EN 16931 BR-CO-17); extra = zusätzliche Nettobeträge je Satz, z. B. Fracht */
function taxBreak(lines, extraNet, extraRate) {
  const by = {}; lines.forEach(l => { const n = r2(l.qty * l.price); by[+l.vat] = by[+l.vat] || { net: 0, vat: 0 }; by[+l.vat].net = r2(by[+l.vat].net + n); });
  if (extraNet) { const r = +(extraRate ?? S.settings.vatStd); by[r] = by[r] || { net: 0, vat: 0 }; by[r].net = r2(by[r].net + extraNet); }
  Object.keys(by).forEach(k => { by[k].vat = r2(by[k].net * (+k) / 100); }); return by;
}
const vatSum = by => r2(Object.values(by).reduce((a, x) => a + x.vat, 0));
/* USt-Aufteilung eines Belegs (Ausgangs-/Eingangsrechnung, Gutschrift); ältere Belege ohne Aufteilung werden aus den Zeilen berechnet */
function docTax(d) {
  if (d.vatBy) return d.vatBy; const by = {};
  (d.lines || []).forEach(l => { const n = r2(l.qty * l.price), r = +l.vat; by[r] = by[r] || { net: 0, vat: 0 }; by[r].net = r2(by[r].net + n); by[r].vat = r2(by[r].vat + r2(n * r / 100)); });
  if (d.freight > 0) { const r = +S.settings.vatStd; by[r] = by[r] || { net: 0, vat: 0 }; by[r].net = r2(by[r].net + d.freight); by[r].vat = r2(by[r].vat + r2(d.freight * r / 100)); }
  const diff = r2((d.vat || 0) - vatSum(by)); if (diff && Object.keys(by).length) { const k = Object.keys(by).sort((a, b) => by[b].net - by[a].net)[0]; by[k].vat = r2(by[k].vat + diff); } return by;
}

/* ---------- Hilfsfunktionen ---------- */
const r2 = x => Math.round((+x + Number.EPSILON) * 100) / 100;
const r3 = x => Math.round((+x + Number.EPSILON) * 1000) / 1000;
const r4 = x => Math.round((+x + Number.EPSILON) * 10000) / 10000;
const pad2 = n => String(n).padStart(2, '0');
const today = () => { const d = new Date(); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); };
const addDays = (iso, n) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); };
const daysBetween = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 86400000);
const uid = p => p + '_' + (++S.meta.seq).toString(36);
function nextNo(prefix, key, pad, start) { const n = (S.meta.cnt[key] || ((start || 1) - 1)) + 1; S.meta.cnt[key] = n; return prefix + String(n).padStart(pad, '0'); }
const g = (c, id) => { const x = S[c].find(y => y.id === id); if (!x) throw new Error('Datensatz nicht gefunden (' + c + ').'); return x; };
const fmtV = v => v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
function diffObj(a, b) { const ch = []; Object.keys(b).forEach(k => { if (JSON.stringify(a[k] ?? null) !== JSON.stringify(b[k] ?? null)) ch.push({ f: k, old: fmtV(a[k]), new: fmtV(b[k]) }); }); return ch; }
const lineSum = ls => ls.map(l => { const it = S.items.find(i => i.id === l.itemId); return (it ? it.no : '?') + ' ' + l.qty + '×' + l.price; }).join('; ');

/* ---------- SHA-256 (synchron, für Audit-Kette & Passwort-Hash) ---------- */
const K256 = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
const ror = (x, n) => (x >>> n) | (x << (32 - n));
function sha256(str) {
  const bytes = Array.from(new TextEncoder().encode(str)); const l = bytes.length * 8;
  bytes.push(0x80); while (bytes.length % 64 !== 56) bytes.push(0);
  const hi = Math.floor(l / 4294967296), lo = l >>> 0;
  for (let i = 3; i >= 0; i--) bytes.push((hi >>> (i * 8)) & 255);
  for (let i = 3; i >= 0; i--) bytes.push((lo >>> (i * 8)) & 255);
  let h = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]; const w = new Array(64);
  for (let o = 0; o < bytes.length; o += 64) {
    for (let i = 0; i < 16; i++) w[i] = (bytes[o + 4 * i] << 24) | (bytes[o + 4 * i + 1] << 16) | (bytes[o + 4 * i + 2] << 8) | bytes[o + 4 * i + 3];
    for (let i = 16; i < 64; i++) { const s0 = ror(w[i - 15], 7) ^ ror(w[i - 15], 18) ^ (w[i - 15] >>> 3), s1 = ror(w[i - 2], 17) ^ ror(w[i - 2], 19) ^ (w[i - 2] >>> 10); w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0; }
    let [a, b, c, d, e, f, gg, hh] = h;
    for (let i = 0; i < 64; i++) {
      const S1 = ror(e, 6) ^ ror(e, 11) ^ ror(e, 25), ch = (e & f) ^ (~e & gg), t1 = (hh + S1 + ch + K256[i] + w[i]) | 0;
      const S0 = ror(a, 2) ^ ror(a, 13) ^ ror(a, 22), mj = (a & b) ^ (a & c) ^ (b & c), t2 = (S0 + mj) | 0;
      hh = gg; gg = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    h = [(h[0] + a) | 0, (h[1] + b) | 0, (h[2] + c) | 0, (h[3] + d) | 0, (h[4] + e) | 0, (h[5] + f) | 0, (h[6] + gg) | 0, (h[7] + hh) | 0];
  }
  return h.map(x => (x >>> 0).toString(16).padStart(8, '0')).join('');
}

/* ---------- Zustand, Speicherung, Transaktionen ---------- */
function blank(demo) { const keep = S, s = blank0(demo); S = s; try { if (typeof mdSeed === 'function') mdSeed(); } finally { S = keep; } return s; }
function blank0(demo) {
  const mk = (id, login, name, roleId) => ({ id, login, name, roleId, active: true, pw: mkPw(demo ? DEMO_PW : 'Admin123!'), mustChange: !demo, failed: 0, locked: false });
  const users = demo ? [mk('u_admin', 'admin', 'Alex Admin', 'admin'), mk('u_ek', 'einkauf', 'Erika Einkauf', 'einkauf'), mk('u_lg', 'lager', 'Lars Lager', 'lager'),
    mk('u_qs', 'qs', 'Quirin Qualität', 'qs'), mk('u_vt', 'vertrieb', 'Vera Vertrieb', 'vertrieb'), mk('u_fb', 'fibu', 'Frieda Fibu', 'fibu'), mk('u_gl', 'leitung', 'Gero Leitung', 'leitung')]
    : [mk('u_admin', 'admin', 'Administrator', 'admin')];
  return {
    v: 1, meta: { seq: 0, cnt: {}, created: new Date().toISOString() },
    settings: {
      co: { name: 'Phytops Trade GmbH', street: 'Musterstraße 1', zip: '40213', city: 'Düsseldorf', country: 'DE', vatId: 'DE123456789', taxNo: '', iban: 'DE00 0000 0000 0000 0000 00', bic: '', phone: '', email: '', erlaubnis: '', erlaubnisBis: '' },
      appr: { po: true, pi: true, so: true, mo: true, partner: true }, mail: defMail(), einv: defEinv(), fourEyes: true, eSign: true, poLimit: 25000, piTol: 2, tolerance: 5, vatStd: 19, expiryWarn: 180, sessionMin: 30, maxFail: 5, demoMode: !!demo, autoMove: true, locMap: { recv: '', release: '', block: '' }
    },
    roles: JSON.parse(JSON.stringify(DEFAULT_ROLES)), users,
    locations: locDefaults(), bins: [], tr: [], cn: [], ret: [], mails: [], items: [], partners: [], po: [], gr: [], pi: [], so: [], dn: [], si: [], mo: [], batches: [], ile: [], gl: [], pay: [], audit: []
  };
}
const defMail = () => ({ enabled: false, host: '', port: 587, security: 'starttls', user: '', from: '', fromName: '', replyTo: '', bcc: '', allowSelfSigned: false });
const defEinv = () => ({ enabled: false, defaultFormat: 'xrechnung-cii', defaultTransport: 'mail-xml', contactName: '', contactPhone: '', contactEmail: '', endpointScheme: 'EM', endpointId: '', peppolScheme: '0204', peppolId: '', regNo: '', paymentCode: '58', exemptDE: 'Steuerfreie Lieferung', exemptEU: 'Steuerfreie innergemeinschaftliche Lieferung', exportReason: 'Steuerfreie Ausfuhrlieferung', mailSubject: 'Rechnung {nr} von {firma}', mailText: 'Guten Tag,\n\nanbei erhalten Sie unsere Rechnung {nr} vom {datum} über {betrag}.\nFällig am {faellig}.\n\nMit freundlichen Grüßen\n{firma}' });
const apprOn = k => !(S.settings.appr && S.settings.appr[k] === false);
function migrate() {
  const st = S.settings; st.appr = Object.assign({ po: true, pi: true, so: true, mo: true, partner: true }, st.appr || {});
  st.mail = Object.assign(defMail(), st.mail || {}); st.einv = Object.assign(defEinv(), st.einv || {}); if (!S.mails) S.mails = [];
  if (!S.locations) S.locations = []; if (!S.bins) S.bins = []; if (!S.tr) S.tr = []; if (st.autoMove === undefined) st.autoMove = true; st.locMap = Object.assign({ recv: '', release: '', block: '' }, st.locMap || {});
  if (typeof mdMigrate === 'function') mdMigrate();
  S.batches.forEach(b => { if (!b.pos) b.pos = b.qty > 0 ? [{ loc: '', bin: '', qty: b.qty }] : []; });
  S.ile.forEach(e => { if (e.locId === undefined) { e.locId = ''; e.binId = ''; } });
  if (!S.roles.some(r => r.id === 'migration')) S.roles.push(Object.assign(JSON.parse(JSON.stringify(DEFAULT_ROLES.find(r => r.id === 'migration'))), { v13: true }));
  S.roles.forEach(r => { if (!r.v13) { r.v13 = true; const add = { admin: ['loc.edit', 'data.import', 'data.export'], einkauf: ['data.import', 'data.export'], lager: ['stock.move', 'loc.edit', 'data.import', 'data.export'], qs: ['stock.move', 'data.export'], vertrieb: ['data.export'], fibu: ['data.import', 'data.export'], leitung: ['data.export'] }[r.id] || []; add.forEach(k => { if (!r.perms.includes(k)) r.perms.push(k); }); } });
  S.roles.forEach(r => { if (!r.v14) { r.v14 = true; const add = { lager: ['ret.post'], fibu: ['cn.post'], leitung: ['pay.reverse'] }[r.id] || []; if (r.id === 'migration') add.push('cn.post', 'ret.post'); add.forEach(k => { if (!r.perms.includes(k)) r.perms.push(k); }); } });
  if (!S.cn) S.cn = []; if (!S.ret) S.ret = [];
  /* Version 1.7: SKR03, Buchungsmatrix, neue Sammlungen, Rechte */
  st.matrix = st.matrix || {}; st.matrixItem = st.matrixItem || {}; if (!st.taxCodes || !st.taxCodes.length) st.taxCodes = JSON.parse(JSON.stringify(TAX_DEF)); if (!st.accExtra) st.accExtra = [];
  ['costCenters', 'assets', 'bank', 'dun', 'invc', 'dms', 'hooks', 'outbox', 'ustva', 'afaRuns'].forEach(k => { if (!S[k]) S[k] = []; });
  if (!st.dunCfg) st.dunCfg = { levels: [{ name: 'Zahlungserinnerung', days: 7, fee: 0 }, { name: '1. Mahnung', days: 21, fee: 0 }, { name: '2. Mahnung', days: 35, fee: 0 }], interest: 0 };
  if (st.coa !== 'SKR03') {
    const MAP = { '1100': '3970', '1140': '7110', '1160': '3980', '1610': '1700', '3806': '1776', '4000': '8400', '4800': '8990', '5000': '3400', '5300': '3800', '5900': '3700', '5910': '4900', '4730': '8736', '5730': '3736', '6000': '4900' }, mp = a => MAP[a] || a;
    S.gl.forEach(x => { x.acc = mp(x.acc); }); (S.pay || []).forEach(p => (p.gls || []).forEach(l => { l.acc = mp(l.acc); })); st.coa = 'SKR03';
  }
  rebuildAcc();
  S.roles.forEach(r => { if (!r.v17) { r.v17 = true; const add = { admin: ['acc.edit', 'dms.edit', 'dms.delete'], einkauf: ['dms.edit'], lager: ['inv.count', 'dms.edit'], qs: ['inv.count', 'inv.post', 'dms.edit', 'dms.delete'], vertrieb: ['dms.edit'], fibu: ['acc.edit', 'bank.post', 'dun.post', 'ust.post', 'asset.edit', 'inv.post', 'dms.edit'], migration: ['acc.edit', 'dms.edit'], leitung: ['inv.post', 'ust.post', 'dms.delete'] }[r.id] || []; add.forEach(k => { if (!r.perms.includes(k)) r.perms.push(k); }); } });
  S.roles.forEach(r => { if (!r.v20) { r.v20 = true; if (r.id === 'admin' && !r.perms.includes('proc.run')) r.perms.push('proc.run'); } });
  S.roles.forEach(r => { if (!r.v19) { r.v19 = true; if (r.id === 'admin' || ['item.edit', 'partner.edit', 'acc.edit', 'loc.edit'].some(k => r.perms.includes(k))) if (!r.perms.includes('md.edit')) r.perms.push('md.edit'); } });
  S.roles.forEach(r => { if (r.perms.includes('si.post') && !r.perms.includes('si.einvoice') && !r.einvMigrated) { r.perms.push('si.einvoice'); } r.einvMigrated = true; });
}
let SANDBOX = false; /* Testautomation: Testumgebung, nichts wird gespeichert */
function save() { if (SANDBOX) return; try { NS().setItem(STORE_KEY, JSON.stringify(S)); } catch (e) { throw new Error('Speichern fehlgeschlagen (Speicher voll?).'); } }
let TX_BULK = false; /* Stapelimport: Buchungen laufen ohne eigene Sicherung, der Import sichert und stellt selbst wieder her */
function tx(fn) { if (TX_BULK) return fn(); const snap = JSON.stringify(S); try { const r = fn(); save(); return r; } catch (e) { S = JSON.parse(snap); throw e; } }
function as(uidv, fn) { const o = CUR; CUR = uidv; try { return fn(); } finally { CUR = o; } }
const me = () => S && CUR ? S.users.find(u => u.id === CUR) : null;
const roleOf = u => u ? S.roles.find(r => r.id === u.roleId) : null;
let AUTOMAT = false; /* Prozess-Automat: überspringt Rechte, Vier-Augen-Prinzip und E-Signatur nur während eines ausdrücklich gestarteten Durchlaufs (siehe procauto.js) */
function can(p) { if (AUTOMAT) return true; const r = roleOf(me()); return !!r && r.perms.includes(p); }
function need(p) { if (!can(p)) { const pl = PERMS.find(x => x[0] === p); throw new Error('Keine Berechtigung: „' + (pl ? pl[1] : p) + '“ ist für Ihre Rolle nicht freigegeben.'); } }
function fourEyes(creatorId, what) { if (AUTOMAT) return; if (S.settings.fourEyes && creatorId === CUR) throw new Error('Vier-Augen-Prinzip: ' + what + ' darf nicht durch denselben Benutzer erfolgen, der den Vorgang erfasst hat.'); }

/* ---------- Passwörter, Anmeldung, Sitzung ---------- */
function hashPw(pw, salt) { let h = salt + '|' + pw; for (let i = 0; i < 2000; i++) h = sha256(h + salt); return h; }
function mkPw(pw) { const salt = sha256(String(Math.random()) + Date.now()).slice(0, 16); return { salt, hash: hashPw(pw, salt) }; }
const pwOK = (u, pw) => !!u && !!u.pw && hashPw(String(pw ?? ''), u.pw.salt) === u.pw.hash;
function pwPolicy(pw) { if (!pw || pw.length < 8 || !/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) throw new Error('Passwort: mindestens 8 Zeichen, mit Buchstaben und Ziffern.'); }
function signCheck(sig) { if (AUTOMAT || !S.settings.eSign) return; if (!sig || !pwOK(me(), sig)) throw new Error('E-Signatur fehlgeschlagen: Passwort falsch oder nicht angegeben.'); }
const sess = { get() { try { return JSON.parse(sessionStorage.getItem(SESS_KEY)); } catch (e) { return null; } }, set(v) { if (SANDBOX) return; try { v ? sessionStorage.setItem(SESS_KEY, JSON.stringify(v)) : sessionStorage.removeItem(SESS_KEY); } catch (e) { } } };
function login(lg, pw) {
  const sys = { id: '-', name: '(nicht angemeldet)', roleId: '-' };
  const u = S.users.find(x => x.login.toLowerCase() === String(lg).trim().toLowerCase());
  if (!u) { audit('Anmeldung fehlgeschlagen', 'Benutzer', String(lg), 'Unbekannter Benutzer', null, sys); save(); throw new Error('Anmeldung fehlgeschlagen.'); }
  if (!u.active) { audit('Anmeldung abgewiesen', 'Benutzer', u.login, 'Benutzer deaktiviert', null, sys); save(); throw new Error('Dieser Benutzer ist deaktiviert.'); }
  if (u.locked) { audit('Anmeldung abgewiesen', 'Benutzer', u.login, 'Benutzer gesperrt', null, sys); save(); throw new Error('Benutzer ist gesperrt – bitte Administrator kontaktieren.'); }
  if (!pwOK(u, pw)) {
    u.failed = (u.failed || 0) + 1; const lock = u.failed >= S.settings.maxFail; if (lock) u.locked = true;
    audit('Anmeldung fehlgeschlagen', 'Benutzer', u.login, 'Fehlversuch ' + u.failed + (lock ? ' – Benutzer gesperrt' : ''), null, sys); save();
    throw new Error(lock ? 'Zu viele Fehlversuche – Benutzer gesperrt.' : 'Anmeldung fehlgeschlagen.');
  }
  u.failed = 0; u.lastLogin = new Date().toISOString(); CUR = u.id; sess.set({ uid: u.id, ts: Date.now() });
  audit('Anmeldung', 'Benutzer', u.login, 'Rolle: ' + roleOf(u).name); save(); return u;
}
function quickSwitch(id) { if (!S.settings.demoMode) throw new Error('Schnellwechsel ist nur im Demo-Modus aktiv.'); const u = g('users', id); if (!u.active) throw new Error('Benutzer deaktiviert.'); CUR = u.id; sess.set({ uid: u.id, ts: Date.now() }); audit('Benutzerwechsel (Demo)', 'Benutzer', u.login, ''); save(); }
function logout(reason) { if (CUR) { audit('Abmeldung', 'Benutzer', me().login, reason || ''); save(); } CUR = null; sess.set(null); }
function touch() { if (CUR) sess.set({ uid: CUR, ts: Date.now() }); }
function sessionExpired() { const s = sess.get(); return !s || (Date.now() - s.ts) > S.settings.sessionMin * 60000; }
function restoreSession() { const s = sess.get(); if (!s) return false; const u = S.users.find(x => x.id === s.uid && x.active && !x.locked); if (!u || sessionExpired()) { sess.set(null); return false; } CUR = u.id; return true; }
function changePw(oldPw, newPw) {
  const u = me(); if (!u) throw new Error('Nicht angemeldet.'); if (!pwOK(u, oldPw)) throw new Error('Aktuelles Passwort ist falsch.');
  pwPolicy(newPw); if (newPw === oldPw) throw new Error('Das neue Passwort muss sich vom alten unterscheiden.');
  u.pw = mkPw(newPw); u.mustChange = false; audit('Passwort geändert', 'Benutzer', u.login, ''); save();
}

/* ---------- Audit Trail (Hash-Kette) ---------- */
function auditHash(prev, e) { return sha256(prev + '|' + JSON.stringify([e.seq, e.ts, e.user, e.role, e.action, e.objType, e.objId, e.details, e.changes])); }
function audit(action, objType, objId, details, changes, actor) {
  const a0 = actor || me() || { id: '-', name: '(System)', roleId: '-' }; const a = AUTOMAT && !actor ? { id: a0.id, login: a0.login || a0.id, name: 'Prozess-Automat (' + (a0.name || a0.login) + ')', roleId: a0.roleId } : a0; if (AUTOMAT) details = (details ? details + ' ' : '') + '[Prozess-Automat]';
  const prev = S.audit.length ? S.audit[S.audit.length - 1].hash : 'GENESIS';
  const rl = S.roles.find(r => r.id === a.roleId);
  const e = { seq: S.audit.length + 1, ts: new Date().toISOString(), user: a.login || a.id, userName: a.name, role: rl ? rl.name : '-', action, objType, objId: String(objId || ''), details: details || '', changes: changes || [], prev };
  e.hash = auditHash(prev, e); S.audit.push(e);
  if (typeof onAudit === 'function') onAudit(e); /* Ereignis-Ausgang (Webhooks), siehe fibu.js */
}
function verifyAudit() { let prev = 'GENESIS'; for (const e of S.audit) { if (e.prev !== prev || e.hash !== auditHash(prev, e)) return { ok: false, seq: e.seq }; prev = e.hash; } return { ok: true, n: S.audit.length }; }

/* ---------- Buchungslogik ---------- */
function glPost(date, text, lines, src, cc) {
  lines = lines.filter(l => r2(l.d || 0) !== 0 || r2(l.c || 0) !== 0);
  if (!lines.length) return null;
  if (S.settings.lockedUntil && date <= S.settings.lockedUntil) throw new Error('Buchungsperiode bis ' + S.settings.lockedUntil + ' ist gesperrt – Buchung mit Datum ' + date + ' nicht möglich.');
  const sd = r2(lines.reduce((s, l) => s + (l.d || 0), 0)), sc = r2(lines.reduce((s, l) => s + (l.c || 0), 0));
  if (sd !== sc) throw new Error('Buchung nicht ausgeglichen (Soll ' + sd + ' ≠ Haben ' + sc + ').');
  const no = nextNo('BU-', 'gl', 6);
  lines.forEach(l => { const ac = accOf(l.acc); if (!ac) throw new Error('Konto ' + l.acc + ' existiert nicht.'); const k = (ac[2] === 'E' || ac[2] === 'X') ? (l.cc || cc || '') : ''; S.gl.push({ id: uid('g'), no, date, acc: l.acc, d: r2(l.d || 0), c: r2(l.c || 0), text, src: src || '', by: CUR, ts: new Date().toISOString(), ...(k ? { cc: k } : {}) }); });
  audit('Buchung', 'Sachposten', no, text + ' · ' + sd.toFixed(2) + ' EUR');
  return no;
}
function pushILE(type, b, qty, value, docNo, date, locId, binId) { S.ile.push({ id: uid('e'), no: S.ile.length + 1, date: date || today(), type, itemId: b.itemId, batchId: b.id, batchNo: b.no, qty: r3(qty), value: r2(value), docNo, locId: locId || '', binId: binId || '' }); }

/* ---------- Lagerorte & Lagerplätze ---------- */
const LOC_TYPES = ['Lager', 'Quarantäne', 'Gesperrt', 'Versand', 'Sonstiges'];
const locDefaults = () => []; /* keine vorgefertigten Lagerorte: alles wird vom Anwender angelegt */
const isAvail = lid => lid === '' ? true : !!(locOf(lid) || {}).avail; /* ohne Zuordnung (Altbestand) = lieferfähig */
const locOf = id => (S.locations || []).find(l => l.id === id);
const binOf = id => (S.bins || []).find(x => x.id === id);
const locName = (lid, bid) => { const l = locOf(lid); return l ? l.no + (bid && binOf(bid) ? ' / ' + binOf(bid).no : '') : '–'; };
function chkLoc(locId, binId, what) {
  const l = locOf(locId); if (!l) throw new Error((S.locations.length ? 'Lagerort fehlt oder ist unbekannt' : 'Es sind noch keine Lagerorte angelegt (Lager & Qualität → Lagerorte & -plätze)') + (what ? ' (' + what + ')' : '') + '.'); if (!l.active) throw new Error('Lagerort ' + l.no + ' ist gesperrt.');
  if (binId) { const x = binOf(binId); if (!x || x.locId !== l.id) throw new Error('Lagerplatz gehört nicht zu Lagerort ' + l.no + '.'); if (!x.active) throw new Error('Lagerplatz ' + x.no + ' ist gesperrt.'); }
  else if (l.useBins) throw new Error('Lagerort ' + l.no + ' wird mit Lagerplätzen geführt – bitte einen Lagerplatz angeben.');
  return { loc: l.id, bin: binId || '' };
}
const posOf = b => b.pos || (b.pos = b.qty > 0 ? [{ loc: '', bin: '', qty: b.qty }] : []);
const defLoc = kind => { const id = (S.settings.locMap || {})[kind]; return (id && locDest(id)) || { loc: '', bin: '' }; };
function posAdd(b, loc, bin, q) { const p = posOf(b), x = p.find(y => y.loc === loc && (y.bin || '') === (bin || '')); if (x) x.qty = r3(x.qty + q); else p.push({ loc, bin: bin || '', qty: r3(q) }); }
const availQty = b => r3(posOf(b).reduce((a, p) => a + (isAvail(p.loc) ? p.qty : 0), 0));
/* Menge aus Lagerpositionen entnehmen. how: 'avail' (nur lieferfähige Lagerorte), 'any' (gesperrte zuerst) oder {loc,bin} */
function posTake(b, q, how) {
  const p = posOf(b); let cand;
  if (how && how.loc) cand = p.filter(x => x.loc === how.loc && (x.bin || '') === (how.bin || ''));
  else if (how === 'avail') cand = p.filter(x => isAvail(x.loc));
  else cand = p.slice().sort((x, y) => (isAvail(x.loc) ? 1 : 0) - (isAvail(y.loc) ? 1 : 0));
  const have = r3(cand.reduce((a, x) => a + x.qty, 0));
  if (q > have + 1e-9) throw new Error('Charge ' + b.no + ': nur ' + have + ' ' + (how === 'avail' ? 'in lieferfähigen Lagerorten ' : how && how.loc ? 'auf ' + locName(how.loc, how.bin) + ' ' : '') + 'verfügbar.');
  const out = []; let n = q; for (const x of cand) { if (n <= 1e-9) break; const t = Math.min(x.qty, n); x.qty = r3(x.qty - t); n = r3(n - t); out.push({ loc: x.loc, bin: x.bin, qty: r3(t) }); }
  b.pos = p.filter(x => x.qty > 1e-9); return out;
}
/* Abgang buchen (Menge, Wert, Lagerposition) und Artikelposten je Lagerposition schreiben; liefert die Kosten */
let LAST_TAKEN = [];
function issueILE(type, b, q, docNo, date, how) {
  q = r3(q); if (q > b.qty + 1e-9) throw new Error('Charge ' + b.no + ': nur ' + b.qty + ' verfügbar.');
  const taken = LAST_TAKEN = posTake(b, q, how), cost = Math.abs(b.qty - q) < 1e-9 ? b.value : r2(b.value * q / b.qty);
  b.qty = r3(b.qty - q); b.value = r2(b.value - cost); if (b.qty <= 0) { b.qty = 0; b.value = 0; }
  let rest = cost; taken.forEach((t, i) => { const v = i === taken.length - 1 ? rest : r2(cost * t.qty / q); rest = r2(rest - v); pushILE(type, b, -t.qty, -v, docNo, date, t.loc, t.bin); });
  return cost;
}
/* Umlagerung innerhalb einer Charge (Menge und Wert bleiben unverändert, keine Sachkontenbuchung) */
function moveStock(type, b, q, from, to, docNo, date) {
  q = r3(q); posTake(b, q, from); const val = b.qty > 0 ? r2(b.value * q / b.qty) : 0;
  pushILE(type, b, -q, -val, docNo, date, from.loc, from.bin); pushILE(type, b, q, val, docNo, date, to.loc, to.bin); posAdd(b, to.loc, to.bin, q);
}
/* Zielplatz eines Lagerorts für automatische Umlagerungen (bei Platzführung: Standardplatz bzw. erster aktiver Platz) */
function locDest(locId) {
  const l = locOf(locId); if (!l || !l.active) return null; if (!l.useBins) return { loc: l.id, bin: '' };
  const x = (l.defBin && binOf(l.defBin) && binOf(l.defBin).active ? binOf(l.defBin) : (S.bins || []).find(y => y.locId === l.id && y.active)); return x ? { loc: l.id, bin: x.id } : null;
}
/* Nach der QS-Entscheidung: Ware aus Quarantäne-/Sperrlagern ins Hauptlager (Freigabe) bzw. aus lieferfähigen Lagern/Quarantäne ins Sperrlager (Sperre) */
function autoMoveAfterQC(b) {
  if (S.settings.autoMove === false) return '';
  const rel = b.status === 'Freigegeben', tid = (S.settings.locMap || {})[rel ? 'release' : 'block']; if (!tid) return '';
  const dest = locDest(tid); if (!dest) return ' · keine automatische Umlagerung (Zielort/-platz nicht nutzbar)';
  const todo = posOf(b).filter(p => { if (p.loc === dest.loc && (p.bin || '') === dest.bin) return false; const l = locOf(p.loc) || {}; return rel ? (l.type === 'Quarantäne' || l.type === 'Gesperrt') : (l.type === 'Quarantäne' || isAvail(p.loc)); });
  todo.forEach(p => moveStock('Umlagerung (QS)', b, p.qty, { loc: p.loc, bin: p.bin }, dest, b.no, today()));
  return todo.length ? ' · umgelagert nach ' + locName(dest.loc, dest.bin) : '';
}
function setLocMap(f) {
  return tx(() => {
    need('loc.edit'); const m = {}; ['recv', 'release', 'block'].forEach(k => { const id = f[k] || ''; if (id) { const l = locOf(id); if (!l || !l.active) throw new Error('Lagerort für „' + k + '“ ist unbekannt oder gesperrt.'); if (k === 'release' && !l.avail) throw new Error('Das Ziel nach der Freigabe muss ein lieferfähiger Lagerort sein.'); if (k !== 'release' && l.avail) throw new Error('Wareneingang und Sperrziel dürfen nicht lieferfähig sein.'); } m[k] = id; });
    const old = S.settings.locMap || {}; S.settings.locMap = m; audit('Standardlagerorte geändert', 'System', 'Lager', ['recv', 'release', 'block'].map(k => ({ recv: 'Wareneingang', release: 'nach Freigabe', block: 'nach Sperre' }[k] + ': ' + (m[k] ? locOf(m[k]).no : '–'))).join(' · '), ['recv', 'release', 'block'].filter(k => (old[k] || '') !== m[k]).map(k => ({ f: k, old: old[k] ? (locOf(old[k]) || {}).no : '', new: m[k] ? locOf(m[k]).no : '' })));
  });
}
function saveLoc(f) {
  return tx(() => {
    need('loc.edit'); const no = (f.no || '').trim().toUpperCase().replace(/\s+/g, '-'); if (!no) throw new Error('Lagerort-Kürzel fehlt.'); if (!f.name || !f.name.trim()) throw new Error('Bezeichnung fehlt.');
    if (!LOC_TYPES.includes(f.type)) throw new Error('Lagerorttyp ungültig.');
    const o = { name: f.name.trim(), type: f.type, avail: (f.type === 'Lager' || f.type === 'Versand') && !!f.avail, useBins: !!f.useBins, defBin: f.defBin || '', active: f.active !== false };
    if (o.defBin && (!binOf(o.defBin) || binOf(o.defBin).locId !== (f.id || ''))) o.defBin = '';
    if (S.locations.some(l => l.no === no && l.id !== f.id)) throw new Error('Lagerort ' + no + ' existiert bereits.');
    if (f.id) {
      const l = locOf(f.id); if (!l) throw new Error('Lagerort nicht gefunden.'); const have = S.batches.filter(b => posOf(b).some(p => p.loc === l.id));
      if (!o.active && Object.values(S.settings.locMap || {}).includes(l.id)) throw new Error('Lagerort ' + l.no + ' ist als Standardlagerort hinterlegt.');
      if (!o.active && have.length) throw new Error('Lagerort ' + l.no + ' kann nicht gesperrt werden – es liegt noch Bestand (' + have.length + ' Charge(n)).');
      if (o.useBins && !l.useBins && have.some(b => posOf(b).some(p => p.loc === l.id && !p.bin))) throw new Error('Platzführung kann nicht aktiviert werden – es liegt Bestand ohne Lagerplatz auf ' + l.no + '. Erst umlagern.');
      if (!o.useBins && l.useBins && have.some(b => posOf(b).some(p => p.loc === l.id && p.bin))) throw new Error('Platzführung kann nicht abgeschaltet werden – es liegt Bestand auf Lagerplätzen.');
      if (o.avail !== l.avail && have.length) throw new Error('Lieferfähigkeit kann nicht geändert werden, solange Bestand auf ' + l.no + ' liegt (Umlagern oder leerräumen).');
      const ch = diffObj(l, Object.assign({}, o, { no })); Object.assign(l, o, { no }); audit('Lagerort geändert', 'Lagerort', l.no, l.name, ch); return l.id;
    }
    const l = { id: uid('loc'), no, ...o, defBin: '', sys: false }; S.locations.push(l); audit('Lagerort angelegt', 'Lagerort', l.no, l.name + ' · ' + l.type + (l.avail ? ' · lieferfähig' : '')); return l.id;
  });
}
function saveBin(f) {
  return tx(() => {
    need('loc.edit'); const l = locOf(f.locId); if (!l) throw new Error('Lagerort wählen.'); const no = (f.no || '').trim().toUpperCase().replace(/\s+/g, '-'); if (!no) throw new Error('Lagerplatz-Kürzel fehlt.');
    if (S.bins.some(x => x.locId === l.id && x.no === no && x.id !== f.id)) throw new Error('Lagerplatz ' + no + ' existiert auf ' + l.no + ' bereits.');
    if (f.id) {
      const x = binOf(f.id); if (!x) throw new Error('Lagerplatz nicht gefunden.'); const act = f.active !== false;
      if (!act && S.batches.some(b => posOf(b).some(p => p.bin === x.id))) throw new Error('Lagerplatz ' + x.no + ' kann nicht gesperrt werden – es liegt Bestand darauf.');
      const ch = diffObj(x, { no, name: (f.name || '').trim(), active: act }); x.no = no; x.name = (f.name || '').trim(); x.active = act; audit('Lagerplatz geändert', 'Lagerplatz', l.no + '/' + x.no, x.name, ch); return x.id;
    }
    const x = { id: uid('bin'), locId: l.id, no, name: (f.name || '').trim(), active: true }; S.bins.push(x); audit('Lagerplatz angelegt', 'Lagerplatz', l.no + '/' + x.no, x.name); return x.id;
  });
}
function saveBinSeries(f) {
  return tx(() => {
    need('loc.edit'); const l = locOf(f.locId); if (!l) throw new Error('Lagerort wählen.'); const from = parseInt(f.from), to = parseInt(f.to), w = Math.max(1, parseInt(f.width) || 2), pre = (f.prefix || '').trim().toUpperCase();
    if (!(from >= 0 && to >= from) || to - from > 499) throw new Error('Bereich ungültig (höchstens 500 Plätze je Serie).'); let n = 0;
    for (let i = from; i <= to; i++) { const no = pre + String(i).padStart(w, '0'); if (!S.bins.some(x => x.locId === l.id && x.no === no)) { S.bins.push({ id: uid('bin'), locId: l.id, no, name: '', active: true }); n++; } }
    audit('Lagerplatz-Serie angelegt', 'Lagerort', l.no, n + ' Plätze (' + pre + String(from).padStart(w, '0') + ' – ' + pre + String(to).padStart(w, '0') + ')'); return n;
  });
}
function setAutoMove(on) { return tx(() => { need('admin.settings'); S.settings.autoMove = !!on; audit('Einstellung geändert', 'System', 'Lager', 'Automatische Umlagerung nach QS-Entscheidung: ' + (on ? 'an' : 'aus'), [{ f: 'autoMove', old: !on, new: !!on }]); }); }
function postTransfer(f) {
  return tx(() => {
    need('stock.move'); const lines = (f.lines || []).filter(l => l.batchId && +l.qty > 0); if (!lines.length) throw new Error('Keine Umlagerungsmenge erfasst.'); const date = f.date || today(), no = nextNo('UL-', 'tr', 5);
    const tr = { id: uid('tr'), no, date, reason: (f.reason || '').trim(), lines: [], status: 'Gebucht', by: CUR, ts: new Date().toISOString() };
    lines.forEach(l => {
      const b = g('batches', l.batchId), q = r3(+l.qty), it = g('items', b.itemId); if (b.status === 'Vernichtet' || b.qty <= 0) throw new Error('Charge ' + b.no + ' hat keinen Bestand.');
      const from = { loc: l.fromLoc, bin: l.fromBin || '' }, to = chkLoc(l.toLoc, l.toBin, 'Ziel'); if (from.loc === to.loc && from.bin === to.bin) throw new Error('Charge ' + b.no + ': Quelle und Ziel sind identisch.');
      const tl = locOf(to.loc); if (tl.avail && b.status !== 'Freigegeben') throw new Error('Charge ' + b.no + ' ist ' + b.status + ' und darf nicht in den lieferfähigen Lagerort ' + tl.no + ' (nur QS-freigegebene Ware).');
      if (tl.avail && isExpired(b)) throw new Error('Charge ' + b.no + ' ist abgelaufen und darf nicht in einen lieferfähigen Lagerort.');
      moveStock('Umlagerung', b, q, from, to, no, date); tr.lines.push({ batchId: b.id, batchNo: b.no, itemId: it.id, qty: q, fromLoc: from.loc, fromBin: from.bin, toLoc: to.loc, toBin: to.bin });
    });
    S.tr.push(tr); audit('Umlagerung gebucht', 'Umlagerung', no, tr.lines.map(l => l.batchNo + ' ' + l.qty + ' ' + locName(l.fromLoc, l.fromBin) + ' → ' + locName(l.toLoc, l.toBin)).join('; ') + (tr.reason ? ' · ' + tr.reason : '')); return tr.id;
  });
}
const chargeNo = () => { const d = new Date(); return nextNo('CH-' + String(d.getFullYear()).slice(2) + pad2(d.getMonth() + 1) + '-', 'ch' + d.getFullYear() + pad2(d.getMonth() + 1), 4); };
function totals(lines, extraNet, extraVat) {
  let net = 0, vat = 0; const grp = {}; lines.forEach(l => { const n = r2(l.qty * l.price); net += n; grp[l.vat] = (grp[l.vat] || 0) + n; });
  Object.keys(grp).forEach(k => { vat += r2(grp[k] * (+k) / 100); }); /* USt je Steuersatz auf die Summe (EN 16931 BR-CO-17) */
  net = r2(net + (extraNet || 0)); vat = r2(vat + (extraVat || 0)); return { net, vat, gross: r2(net + vat) };
}
const poTotals = d => totals(d.lines);
const isExpired = b => !!b.expiry && b.expiry < today();
function availBatches(itemId) { return S.batches.filter(b => b.itemId === itemId && b.status === 'Freigegeben' && availQty(b) > 1e-9 && !isExpired(b)).sort((a, b) => (a.expiry || '9999').localeCompare(b.expiry || '9999')); }
function allocFEFO(itemId, need_) { let n = need_; const out = []; for (const b of availBatches(itemId)) { if (n <= 1e-9) break; const q = Math.min(availQty(b), n); out.push({ itemId, batchId: b.id, qty: r3(q) }); n = r3(n - q); } return { alloc: out, short: Math.max(0, n) }; }
function stockOf(itemId) {
  const r = { free: 0, quar: 0, blocked: 0, expired: 0, value: 0 };
  S.batches.filter(b => b.itemId === itemId && b.qty > 0).forEach(b => { r.value += b.value; if (isExpired(b)) r.expired += b.qty; else if (b.status === 'Freigegeben') { const a = availQty(b); r.free += a; r.blocked += r3(b.qty - a); } else if (b.status === 'Quarantäne') r.quar += b.qty; else r.blocked += b.qty; });
  r.value = r2(r.value); return r;
}

/* ---------- Reservierung / Verfügbarkeit (ATP) und Datumsprüfung ---------- */
const soOpenLines = exceptSoId => S.so.filter(s => s.id !== exceptSoId && ['Freigegeben', 'Zur Freigabe'].includes(s.status)).flatMap(s => s.lines);
const soReserved = (itemId, exceptSoId) => r3(soOpenLines(exceptSoId).filter(l => l.itemId === itemId).reduce((a, l) => a + Math.max(0, l.qty - l.del), 0));
const soReservedBatch = (batchId, exceptSoId) => r3(soOpenLines(exceptSoId).filter(l => l.batchId === batchId).reduce((a, l) => a + Math.max(0, l.qty - l.del), 0));
const atp = (itemId, exceptSoId) => r3(availBatches(itemId).reduce((a, b) => a + availQty(b), 0) - soReserved(itemId, exceptSoId));
function chkDate(date, minDate, what, minWhat) {
  if (date > today()) throw new Error(what + ': Das Datum ' + date + ' liegt in der Zukunft.');
  if (minDate && date < minDate) throw new Error(what + ': Das Datum ' + date + ' liegt vor ' + (minWhat || 'dem Vorbeleg') + ' (' + minDate + ').');
}
/* Zuteilungsvorschlag für eine Auftragsposition: erst die vorgegebene Charge, Rest nach FEFO */
function soAlloc(l, open) {
  const out = []; let n = open;
  if (l.batchId) { const b = S.batches.find(x => x.id === l.batchId); if (b && availBatches(l.itemId).includes(b)) { const q = Math.min(availQty(b), n); if (q > 1e-9) { out.push({ itemId: l.itemId, batchId: b.id, qty: r3(q) }); n = r3(n - q); } } }
  for (const b of availBatches(l.itemId)) { if (n <= 1e-9) break; if (out.some(o => o.batchId === b.id)) continue; const q = Math.min(availQty(b), n); out.push({ itemId: l.itemId, batchId: b.id, qty: r3(q) }); n = r3(n - q); }
  return out;
}
/* Restmenge einer Bestellung / eines Auftrags schließen (Unterlieferung akzeptiert) */
function closeRest(kind, id) {
  return tx(() => {
    need(kind === 'po' ? 'po.edit' : 'so.edit'); const d = g(kind, id), key = kind === 'po' ? 'recv' : 'del'; if (d.status !== 'Freigegeben') throw new Error('Nur freigegebene Belege können abgeschlossen werden.');
    if (!d.lines.some(l => l[key] > 0)) throw new Error('Es wurde noch nichts ' + (kind === 'po' ? 'geliefert' : 'ausgeliefert') + ' – bitte stattdessen stornieren.');
    const ch = []; d.lines.forEach(l => { if (l[key] < l.qty - 1e-9) { ch.push({ f: 'Position ' + g('items', l.itemId).no, old: l.qty, new: l[key] }); l.qtyOrig = l.qtyOrig || l.qty; l.qty = l[key]; } });
    if (!ch.length) throw new Error('Keine offene Restmenge vorhanden.'); audit('Restmenge geschlossen', kind === 'po' ? 'Bestellung' : 'Kundenauftrag', d.no, ch.length + ' Position(en) auf gelieferte Menge gekürzt', ch);
  });
}

/* ---------- Chargenstatus & Bestandsliste ---------- */
const BATCH_STATES = ['Quarantäne', 'Freigegeben', 'Gesperrt', 'Abgelaufen', 'Verbraucht', 'Vernichtet'];
const qtyAt = (b, asOf) => asOf ? r3(S.ile.filter(e => e.batchId === b.id && e.date <= asOf).reduce((a, e) => a + e.qty, 0)) : b.qty;
const valAt = (b, asOf) => asOf ? r2(S.ile.filter(e => e.batchId === b.id && e.date <= asOf).reduce((a, e) => a + e.value, 0)) : b.value;
/* Wirksamer Status einer Charge. Mit Stichtag: Menge aus den Artikelposten, QS-Status aus dem Audit Trail (Chargenentscheidungen). */
function batchState(b, asOf) {
  if (b.cancelled && (!asOf || (b.cancelled.date || '') <= asOf) && qtyAt(b, asOf) <= 1e-9) return 'Storniert';
  const q = qtyAt(b, asOf); let st = b.status;
  if (asOf) { st = 'Quarantäne'; S.audit.filter(e => e.objId === b.no && /^Chargenentscheidung/.test(e.action) && e.ts.slice(0, 10) <= asOf).sort((x, y) => x.ts.localeCompare(y.ts)).forEach(e => { const c = (e.changes || []).find(x => x.f === 'status'); if (c) st = c.new; }); }
  if (q <= 1e-9) { const last = S.ile.filter(e => e.batchId === b.id && (!asOf || e.date <= asOf)).slice(-1)[0]; return last && last.type === 'Vernichtung' ? 'Vernichtet' : 'Verbraucht'; }
  if (st === 'Vernichtet') st = 'Gesperrt';
  if (b.expiry && b.expiry < (asOf || today())) return 'Abgelaufen';
  return st;
}
/* Lagerpositionen einer Charge (aktuell oder zum Stichtag aus den Artikelposten) */
function posAt(b, asOf) {
  if (!asOf) return posOf(b).map(p => ({ loc: p.loc, bin: p.bin || '', qty: p.qty }));
  const m = {}; S.ile.forEach(e => { if (e.batchId !== b.id || e.date > asOf) return; const k = (e.locId || '') + '|' + (e.binId || ''); m[k] = r3((m[k] || 0) + e.qty); });
  return Object.keys(m).filter(k => m[k] > 1e-9).map(k => { const [loc, bin] = k.split('|'); return { loc, bin, qty: m[k] }; });
}
/* Bestandsliste je Charge (FEFO-Reihenfolge je Artikel). opts: {asOf, itemId, state, zero, locId, binId} */
function stockList(opts) {
  opts = opts || {}; const asOf = opts.asOf || '', ref = asOf || today(); const rows = [];
  S.batches.forEach(b => {
    if (opts.itemId && b.itemId !== opts.itemId) return; if (asOf && b.date > asOf) return;
    const it = S.items.find(i => i.id === b.itemId) || { no: '?', name: '?', uom: '' }; let qty = qtyAt(b, asOf), value = valAt(b, asOf); const state = batchState(b, asOf), tot = qty;
    let locs = posAt(b, asOf); if (opts.locId) { locs = locs.filter(p => p.loc === opts.locId && (!opts.binId || p.bin === opts.binId)); qty = r3(locs.reduce((a, p) => a + p.qty, 0)); value = tot > 1e-9 ? r2(value * qty / tot) : 0; }
    if (opts.state && opts.state !== 'alle' ? state !== opts.state : (qty <= 1e-9 && !opts.zero)) return; if (opts.locId && qty <= 1e-9 && !opts.zero) return;
    rows.push({ b, it, qty, value, state, locs, unit: qty > 1e-9 ? r2(value / qty) : 0, days: b.expiry ? daysBetween(ref, b.expiry) : null });
  });
  return rows.sort((x, y) => x.it.no.localeCompare(y.it.no) || (x.b.expiry || '9999').localeCompare(y.b.expiry || '9999') || x.b.no.localeCompare(y.b.no));
}
/* Bestandsliste je Lagerort/Lagerplatz und Charge */
function stockPosRows(opts) {
  opts = opts || {}; const out = [];
  stockList({ asOf: opts.asOf, itemId: opts.itemId, zero: false }).forEach(r => { const tot = qtyAt(r.b, opts.asOf || ''), val = valAt(r.b, opts.asOf || '');
    r.locs.forEach(p => { if (opts.locId && p.loc !== opts.locId) return; if (opts.binId && p.bin !== opts.binId) return; if (opts.state && opts.state !== 'alle' && r.state !== opts.state) return; out.push({ b: r.b, it: r.it, state: r.state, loc: p.loc, bin: p.bin, qty: p.qty, value: tot > 1e-9 ? r2(val * p.qty / tot) : 0, days: r.days }); }); });
  const ln = x => { const l = locOf(x.loc); return (l ? l.no : '~') + '|' + (x.bin && binOf(x.bin) ? binOf(x.bin).no : ''); };
  return out.sort((x, y) => ln(x).localeCompare(ln(y)) || x.it.no.localeCompare(y.it.no) || (x.b.expiry || '9999').localeCompare(y.b.expiry || '9999'));
}
/* Summen je Lagerort/Lagerplatz (aktueller Bestand) */
function stockByLoc() {
  const m = {}; S.batches.forEach(b => posOf(b).forEach(p => { const k = p.loc; (m[k] = m[k] || { loc: p.loc, qty: {}, value: 0, batches: new Set(), bins: new Set() }); const it = S.items.find(i => i.id === b.itemId) || { uom: '' }; m[k].qty[it.uom] = r3((m[k].qty[it.uom] || 0) + p.qty); m[k].value = r2(m[k].value + (b.qty > 0 ? b.value * p.qty / b.qty : 0)); m[k].batches.add(b.id); if (p.bin) m[k].bins.add(p.bin); }));
  return m;
}
function stockSums(rows) { const m = {}; rows.forEach(r => { m[r.it.uom] = r3((m[r.it.uom] || 0) + r.qty); }); return { byUom: m, value: r2(rows.reduce((a, r) => a + r.value, 0)), n: rows.length }; }

/* ---------- Stammdaten: Artikel ---------- */
function saveItem(f) {
  return tx(() => {
    need('item.edit'); if (!f.name || !f.name.trim()) throw new Error('Bezeichnung fehlt.');
    if (!TYPES.includes(f.type)) throw new Error('Artikeltyp ungültig.');
    const o = { name: f.name.trim(), type: f.type, uom: (f.uom || 'g').trim(), sorte: f.sorte || '', thc: +f.thc || 0, cbd: +f.cbd || 0, reg: !!f.reg, vat: +f.vat >= 0 ? +f.vat : 19, stdCost: r4(+f.stdCost || 0), price: r4(+f.price || 0), prodCost: r4(+f.prodCost || 0), blocked: !!f.blocked };
    { const ex_ = f.id ? g('items', f.id) : null; if (typeof itemExtra === 'function') Object.assign(o, itemExtra(f, ex_)); }
    o.bom = o.type === 'Fertigerzeugnis' ? (f.bom || []).filter(b => b.itemId && +b.qty > 0).map(b => ({ itemId: b.itemId, qty: r3(+b.qty) })) : [];
    if (o.type === 'Fertigerzeugnis') {
      if (!o.bom.length) throw new Error('Ein Fertigerzeugnis benötigt eine Stückliste.');
      o.bom.forEach(b => { const c = g('items', b.itemId); if (c.type === 'Fertigerzeugnis') throw new Error('Stückliste: Fertigerzeugnisse sind als Komponente nicht zulässig.'); });
    }
    if (f.id) {
      const it = g('items', f.id);
      if ((it.type !== o.type || it.uom !== o.uom) && (S.batches.length && S.batches.some(b => b.itemId === it.id))) throw new Error('Typ/Einheit können nicht geändert werden, solange Chargen existieren.');
      const ch = diffObj(it, o); if (ch.length) o.modified = new Date().toISOString(); Object.assign(it, o); audit('Artikel geändert', 'Artikel', it.no, it.name, ch); return it.id;
    }
    let no = f.no && f.no.trim() ? f.no.trim() : ''; if (!no) do { no = nextNo('A-', 'item', 4, 1001); } while (S.items.some(i => i.no === no));
    if (S.items.some(i => i.no === no)) throw new Error('Artikelnummer ' + no + ' existiert bereits.');
    const it = { id: uid('i'), no, ...o, createdBy: CUR, created: new Date().toISOString() }; S.items.push(it); audit('Artikel angelegt', 'Artikel', it.no, it.name); return it.id;
  });
}

/* ---------- Stammdaten: Lieferanten / Kunden ---------- */
function partnerOK(p, what) {
  if (p.status !== 'Freigegeben') throw new Error(what + ' „' + p.name + '“ ist nicht qualifiziert/freigegeben (Status: ' + p.status + ').');
  if (p.erlaubnisBis && p.erlaubnisBis < today()) throw new Error('Die hinterlegte Erlaubnis/Zertifikat von „' + p.name + '“ ist seit ' + p.erlaubnisBis + ' abgelaufen.');
}
function savePartner(f) {
  return tx(() => {
    need('partner.edit'); if (!f.name || !f.name.trim()) throw new Error('Name fehlt.');
    const kind = f.kind === 'D' ? 'D' : 'K'; { const br = (f.buyerRef || '').trim(); if (br && /^\d{2,12}(-[A-Za-z0-9]{1,30})?-\d{2}$/.test(br) && !leitwegCheck(br).ok) throw new Error('Leitweg-ID ungültig: ' + leitwegCheck(br).msg); if (f.einvEmail && !emailOK(f.einvEmail)) throw new Error('E-Rechnung-E-Mail ungültig.'); if (f.iban && !ibanOK(String(f.iban))) throw new Error('IBAN ungültig (Prüfsumme).'); }
    const o = { name: f.name.trim(), street: f.street || '', zip: f.zip || '', city: f.city || '', country: (f.country || 'DE').toUpperCase(), contact: f.contact || '', email: f.email || '', vatId: f.vatId || '', erlaubnisArt: f.erlaubnisArt || '', erlaubnis: (f.erlaubnis || '').trim(), erlaubnisBis: f.erlaubnisBis || '', terms: Math.max(0, parseInt(f.terms) || 0), creditLimit: kind === 'D' ? (+f.creditLimit || 0) : 0,
      taxNo: (f.taxNo || '').trim(), regNo: (f.regNo || '').trim(), phone: (f.phone || '').trim(), iban: (f.iban || '').replace(/\s+/g, '').toUpperCase(), bic: (f.bic || '').replace(/\s+/g, '').toUpperCase(), buyerRef: (f.buyerRef || '').trim(), einvFormat: f.einvFormat || '', einvTransport: f.einvTransport || '', einvEmail: (f.einvEmail || '').trim(), endpointScheme: (f.endpointScheme || '').trim(), endpointId: (f.endpointId || '').trim(), orderRefRequired: !!f.orderRefRequired };
    if (typeof partnerExtra === 'function') Object.assign(o, partnerExtra(f, f.id ? g('partners', f.id) : null, kind));
    if (f.id) {
      const p = g('partners', f.id); const ch = diffObj(p, o); if (ch.length) o.modified = new Date().toISOString();
      const reset = p.status === 'Freigegeben' && ['name', 'erlaubnisArt', 'erlaubnis', 'erlaubnisBis', 'country'].some(k => p[k] !== o[k]);
      Object.assign(p, o); p.editedBy = CUR;
      if (reset) { p.status = 'Entwurf'; ch.push({ f: 'status', old: 'Freigegeben', new: 'Entwurf (Neuqualifizierung erforderlich)' }); }
      audit('Partner geändert', kind === 'D' ? 'Kunde' : 'Lieferant', p.no, p.name, ch); return p.id;
    }
    let pno; do { pno = nextNo(kind === 'D' ? 'K-' : 'L-', kind === 'D' ? 'cd' : 'ck', 5, kind === 'D' ? 10001 : 70001); } while (S.partners.some(x => x.no === pno));
    const p = { id: uid('p'), no: pno, kind, ...o, status: 'Entwurf', createdBy: CUR, editedBy: CUR };
    S.partners.push(p); audit('Partner angelegt', kind === 'D' ? 'Kunde' : 'Lieferant', p.no, p.name); return p.id;
  });
}
function submitPartner(id) { return tx(() => { need('partner.edit'); const p = g('partners', id); if (p.status !== 'Entwurf') throw new Error('Nur Entwürfe können zur Qualifizierung eingereicht werden.'); if (!apprOn('partner')) { p.status = 'Freigegeben'; p.editedBy = CUR; audit('Partner freigegeben (Freigabe-Workflow deaktiviert)', p.kind === 'D' ? 'Kunde' : 'Lieferant', p.no, p.name); return; } p.status = 'Zur Freigabe'; p.editedBy = CUR; audit('Zur Qualifizierung eingereicht', p.kind === 'D' ? 'Kunde' : 'Lieferant', p.no, p.name); }); }
function decidePartner(id, dec, comment, sig) {
  return tx(() => {
    need('partner.approve'); signCheck(sig); const p = g('partners', id); if (!comment || !comment.trim()) throw new Error('Bitte einen Kommentar angeben.');
    const old = p.status;
    if (dec === 'ok') { if (!['Zur Freigabe', 'Gesperrt'].includes(p.status)) throw new Error('Status erlaubt keine Freigabe.'); if (p.status === 'Zur Freigabe') fourEyes(p.editedBy, 'Die Qualifizierung'); p.status = 'Freigegeben'; }
    else if (dec === 'no') { if (p.status !== 'Zur Freigabe') throw new Error('Nur eingereichte Partner können abgelehnt werden.'); p.status = 'Entwurf'; }
    else if (dec === 'block') { if (p.status !== 'Freigegeben') throw new Error('Nur freigegebene Partner können gesperrt werden.'); p.status = 'Gesperrt'; }
    else throw new Error('Unbekannte Entscheidung.');
    p.approval = { by: CUR, name: me().name, at: new Date().toISOString(), decision: dec, comment };
    audit('Qualifizierung: ' + p.status, p.kind === 'D' ? 'Kunde' : 'Lieferant', p.no, comment + (S.settings.eSign ? ' · E-Signatur' : ''), [{ f: 'status', old, new: p.status }]);
  });
}

/* ---------- Belegzeilen ---------- */
function cleanLines(lines, okTypes, what) {
  const out = [];
  (lines || []).forEach(l => {
    if (!l.itemId || !(+l.qty > 0)) return; const it = g('items', l.itemId);
    if (it.blocked) throw new Error('Artikel ' + it.no + ' ist gesperrt.');
    if (!okTypes.includes(it.type)) throw new Error('Artikel ' + it.no + ' (' + it.type + ') ist für ' + what + ' nicht zulässig.');
    if (!(+l.price >= 0) || l.price === '' || l.price == null) throw new Error('Preis fehlt bei Artikel ' + it.no + '.');
    out.push({ id: l.id || uid('l'), itemId: it.id, qty: r3(+l.qty), price: r4(+l.price), vat: +l.vat >= 0 ? +l.vat : it.vat, ...(l.batchId ? { batchId: l.batchId } : {}), recv: 0, inv: 0, del: 0, grRefs: [], dnRefs: [] });
  });
  if (!out.length) throw new Error('Mindestens eine Position mit Menge erforderlich.'); return out;
}
function approvalRec(dec, comment, auto) { return { by: auto ? 'system' : CUR, name: auto ? 'automatisch' : me().name, at: new Date().toISOString(), decision: dec, comment: comment || '' }; }

/* ---------- Einkauf: Bestellung ---------- */
const chkCC = k => { k = (k || '').trim(); if (!k) return ''; if (!(S.costCenters || []).some(c => c.no === k && c.active !== false)) throw new Error('Kostenstelle ' + k + ' ist unbekannt oder gesperrt.'); return k; };
function savePO(f) {
  return tx(() => {
    need('po.edit'); const v = g('partners', f.vendorId); if (v.kind !== 'K') throw new Error('Kein Lieferant.'); partnerOK(v, 'Lieferant');
    const lines = cleanLines(f.lines, ['Rohware', 'Verpackung', 'Handelsware'], 'den Einkauf');
    if (f.id) {
      const po = g('po', f.id); if (!['Entwurf', 'Abgelehnt'].includes(po.status)) throw new Error('Bestellung ist nicht mehr änderbar (Status ' + po.status + ').');
      const ch = [{ f: 'Positionen', old: lineSum(po.lines), new: lineSum(lines) }]; if (po.vendorId !== f.vendorId) ch.push({ f: 'Lieferant', old: po.vendorId, new: f.vendorId });
      Object.assign(po, { vendorId: v.id, date: f.date || po.date, delivery: f.delivery || '', note: f.note || '', cc: chkCC(f.cc), lines, status: 'Entwurf', editedBy: CUR }); audit('Bestellung geändert', 'Bestellung', po.no, v.name, ch); return po.id;
    }
    const po = { id: uid('po'), no: nextNo('BE-', 'po', 5), vendorId: v.id, date: f.date || today(), delivery: f.delivery || '', note: f.note || '', cc: chkCC(f.cc), lines, status: 'Entwurf', createdBy: CUR, editedBy: CUR };
    S.po.push(po); audit('Bestellung angelegt', 'Bestellung', po.no, v.name + ' · ' + poTotals(po).net.toFixed(2) + ' EUR netto'); return po.id;
  });
}
function submitPO(id) {
  return tx(() => {
    need('po.edit'); const po = g('po', id); if (!['Entwurf', 'Abgelehnt'].includes(po.status)) throw new Error('Status erlaubt kein Einreichen.');
    partnerOK(g('partners', po.vendorId), 'Lieferant'); const t = poTotals(po);
    if (apprOn('po') && t.net > S.settings.poLimit) { po.status = 'Zur Freigabe'; audit('Bestellung zur Freigabe', 'Bestellung', po.no, 'Netto ' + t.net.toFixed(2) + ' > Limit ' + S.settings.poLimit); }
    else { po.status = 'Freigegeben'; po.approval = approvalRec('ok', apprOn('po') ? 'Unter Freigabelimit' : 'Freigabe-Workflow deaktiviert', true); audit('Bestellung freigegeben (automatisch)', 'Bestellung', po.no, apprOn('po') ? 'Netto ' + t.net.toFixed(2) + ' ≤ Limit' : 'Freigabe-Workflow deaktiviert'); }
    po.editedBy = CUR;
  });
}
function decidePO(id, dec, comment, sig) {
  return tx(() => {
    need('po.approve'); signCheck(sig); const po = g('po', id); if (po.status !== 'Zur Freigabe') throw new Error('Bestellung wartet nicht auf Freigabe.');
    if (!comment || !comment.trim()) throw new Error('Bitte einen Kommentar angeben.'); fourEyes(po.editedBy, 'Die Freigabe');
    po.status = dec === 'ok' ? 'Freigegeben' : 'Abgelehnt'; po.approval = approvalRec(dec, comment);
    audit('Bestellung ' + po.status.toLowerCase(), 'Bestellung', po.no, comment + (S.settings.eSign ? ' · E-Signatur' : ''), [{ f: 'status', old: 'Zur Freigabe', new: po.status }]);
  });
}
function cancelPO(id) { return tx(() => { need('po.edit'); const po = g('po', id); if (po.lines.some(l => l.recv > 0)) throw new Error('Bereits Ware eingegangen – nicht stornierbar.'); if (po.status === 'Storniert') return; const old = po.status; po.status = 'Storniert'; audit('Bestellung storniert', 'Bestellung', po.no, '', [{ f: 'status', old, new: 'Storniert' }]); }); }
function poProgress(po) {
  if (po.status !== 'Freigegeben') return po.status; const ls = po.lines, e = 1e-6;
  const allRecv = ls.every(l => l.recv >= l.qty - e), anyRecv = ls.some(l => l.recv > 0);
  if (allRecv && ls.every(l => l.inv >= l.recv - e)) return 'Abgeschlossen'; if (allRecv) return 'Geliefert'; return anyRecv ? 'Teilgeliefert' : 'Bestellt';
}

/* ---------- Wareneingang ---------- */
function postGR(f) {
  return tx(() => {
    need('gr.post'); const po = g('po', f.poId); if (po.status !== 'Freigegeben') throw new Error('Bestellung ist nicht freigegeben.');
    const v = g('partners', po.vendorId); partnerOK(v, 'Lieferant');
    if (!f.deliveryNote || !f.deliveryNote.trim()) throw new Error('Lieferschein-Nr. des Lieferanten fehlt.');
    if (!f.sealOk || !f.tempOk) throw new Error('Wareneingang nur nach bestandener Eingangskontrolle buchbar (Verpackung/Siegel und Transportbedingungen bestätigen). Sonst Reklamation – Ware nicht einbuchen.');
    const lines = (f.lines || []).filter(l => +l.qty > 0); if (!lines.length) throw new Error('Keine Menge erfasst.');
    const date = f.date || today(); chkDate(date, po.date, 'Wareneingang', 'dem Bestelldatum'); const grNo = nextNo('WE-', 'gr', 5);
    const gr = { id: uid('gr'), no: grNo, poId: po.id, poNo: po.no, vendorId: v.id, date, deliveryNote: f.deliveryNote.trim(), importRef: (f.importRef || '').trim(), sealOk: true, tempOk: true, lines: [], status: 'Gebucht', by: CUR, ts: new Date().toISOString() };
    const gl = []; let total = 0;
    lines.forEach(l => {
      const pl = po.lines.find(x => x.id === l.poLineId); if (!pl) throw new Error('Bestellposition nicht gefunden.'); const it = g('items', pl.itemId);
      const qty = r3(+l.qty), open = r3(pl.qty - pl.recv);
      if (qty > r3(open * (1 + S.settings.tolerance / 100)) + 1e-9) throw new Error('Überlieferung bei ' + it.no + ': offen ' + open + ', geliefert ' + qty + ' (Toleranz ' + S.settings.tolerance + ' %).');
      if (!l.vendorLot || !l.vendorLot.trim()) throw new Error('Hersteller-/Lieferantencharge fehlt bei ' + it.no + '.');
      if (!l.expiry) throw new Error('Verfalls-/Retest-Datum fehlt bei ' + it.no + '.'); if (l.expiry <= date) throw new Error('Charge von ' + it.no + ' ist bereits abgelaufen.');
      const val = r2(qty * pl.price), dl = l.locId ? { loc: l.locId, bin: l.binId } : defLoc('recv'), lp = chkLoc(dl.loc, dl.bin, 'Wareneingang ' + it.no);
      const b = { id: uid('b'), no: chargeNo(), itemId: it.id, vendorLot: l.vendorLot.trim(), origin: v.country, src: 'WE', srcNo: grNo, date, expiry: l.expiry, thcDecl: +l.thc || 0, cbdDecl: +l.cbd || 0, thc: null, cbd: null, qtyIn: qty, qty, value: val, status: 'Quarantäne', createdBy: CUR, qc: null, pos: [{ loc: lp.loc, bin: lp.bin, qty }] };
      S.batches.push(b); pushILE('Wareneingang', b, qty, val, grNo, date, lp.loc, lp.bin); pl.recv = r3(pl.recv + qty); pl.grRefs.push(grNo);
      gr.lines.push({ poLineId: pl.id, itemId: it.id, qty, price: pl.price, batchId: b.id, batchNo: b.no, vendorLot: b.vendorLot, expiry: b.expiry, thcDecl: b.thcDecl, cbdDecl: b.cbdDecl, locId: lp.loc, binId: lp.bin });
      gl.push({ acc: invAcc(it), d: val, c: 0 }); total += val;
    });
    gl.push({ acc: mx('grir'), d: 0, c: r2(total) });
    gr.glNo = glPost(date, 'Wareneingang ' + grNo + ' zu ' + po.no, gl, grNo, po.cc); S.gr.push(gr);
    audit('Wareneingang gebucht', 'Wareneingang', grNo, po.no + ' · ' + gr.lines.length + ' Charge(n) in Quarantäne'); return gr.id;
  });
}

/* ---------- Eingangsrechnung ---------- */
function savePI(f) {
  return tx(() => {
    need('pi.post'); const v = g('partners', f.vendorId); if (v.kind !== 'K') throw new Error('Kein Lieferant.');
    if (!f.vendorInvNo || !f.vendorInvNo.trim()) throw new Error('Rechnungsnummer des Lieferanten fehlt.');
    const inv = f.vendorInvNo.trim();
    if (S.pi.some(x => x.vendorId === v.id && x.vendorInvNo.toLowerCase() === inv.toLowerCase() && x.status !== 'Abgelehnt')) throw new Error('Dublette: Rechnung ' + inv + ' von ' + v.name + ' wurde bereits erfasst.');
    const date = f.date || today(), lines = []; let grir = 0, lineNet = 0, vat = 0, poNet = 0; const vby = {};
    (f.lines || []).forEach(l => {
      if (!(+l.qty > 0)) return; const po = g('po', l.poId), pl = po.lines.find(x => x.id === l.poLineId); if (!pl || po.vendorId !== v.id) throw new Error('Position gehört nicht zum Lieferanten.');
      const qty = r3(+l.qty), avail = r3(pl.recv - pl.inv); const it = g('items', pl.itemId);
      if (qty > avail + 1e-9) throw new Error('3-Wege-Abgleich: ' + it.no + ' – berechenbar sind nur ' + avail + ' (geliefert und noch nicht berechnet).');
      const price = r4(+l.price); if (!(price >= 0)) throw new Error('Preis fehlt bei ' + it.no + '.');
      const n = r2(qty * price), gi = r2(qty * pl.price); lineNet += n; grir += gi; poNet += gi; vat += r2(n * pl.vat / 100); vby[+pl.vat] = vby[+pl.vat] || { net: 0, vat: 0 }; vby[+pl.vat].net = r2(vby[+pl.vat].net + n); vby[+pl.vat].vat = r2(vby[+pl.vat].vat + r2(n * pl.vat / 100));
      lines.push({ poId: po.id, poNo: po.no, poLineId: pl.id, itemId: it.id, qty, price, poPrice: pl.price, vat: pl.vat, net: n, grRefs: pl.grRefs.slice() }); pl.inv = r3(pl.inv + qty);
    });
    if (!lines.length) throw new Error('Keine Rechnungspositionen.');
    chkDate(date, lines.map(l => g('po', l.poId).date).sort().pop(), 'Eingangsrechnung', 'dem Bestelldatum');
    const freight = r2(+f.freight || 0), fvat = r2(freight * S.settings.vatStd / 100); if (freight > 0) { const fr = +S.settings.vatStd; vby[fr] = vby[fr] || { net: 0, vat: 0 }; vby[fr].net = r2(vby[fr].net + freight); vby[fr].vat = r2(vby[fr].vat + fvat); }
    lineNet = r2(lineNet); grir = r2(grir); const net = r2(lineNet + freight), vatT = r2(vat + fvat), gross = r2(net + vatT);
    const diff = r2(lineNet - grir), devPct = poNet ? Math.abs(diff) / poNet * 100 : 0;
    const pi = { id: uid('pi'), no: nextNo('ER-', 'pi', 5), vendorId: v.id, vendorInvNo: inv, date, due: addDays(date, v.terms || 0), lines, freight, net, vat: vatT, vatBy: vby, gross, paid: 0, grir, diff, cc: g('po', lines[0].poId).cc || '', status: 'Gebucht', createdBy: CUR, editedBy: CUR };
    S.pi.push(pi);
    if (apprOn('pi') && devPct > S.settings.piTol) { pi.status = 'Zur Freigabe'; audit('Eingangsrechnung zur Freigabe', 'Eingangsrechnung', pi.no, 'Preisabweichung ' + diff.toFixed(2) + ' EUR (' + devPct.toFixed(1) + ' %) > Toleranz ' + S.settings.piTol + ' %'); }
    else postPI(pi);
    return pi.id;
  });
}
function postPI(pi) {
  const gl = [{ acc: mx('grir'), d: pi.grir, c: 0 }];
  if (pi.diff > 0) gl.push({ acc: mx('ppv'), d: pi.diff, c: 0 }); else if (pi.diff < 0) gl.push({ acc: mx('ppv'), d: 0, c: -pi.diff });
  if (pi.freight > 0) gl.push({ acc: mx('freight'), d: pi.freight, c: 0 }); const vt = docTax(pi); Object.keys(vt).forEach(k => { if (vt[k].vat > 0) gl.push({ acc: taxCode(k).inp, d: vt[k].vat, c: 0 }); });
  gl.push({ acc: mx('ap'), d: 0, c: pi.gross });
  pi.glNo = glPost(pi.date, 'Eingangsrechnung ' + pi.no + ' (' + pi.vendorInvNo + ')', gl, pi.no, pi.cc); pi.status = 'Gebucht'; pi.postedBy = CUR;
  audit('Eingangsrechnung gebucht', 'Eingangsrechnung', pi.no, pi.vendorInvNo + ' · brutto ' + pi.gross.toFixed(2) + ' EUR');
}
function decidePI(id, dec, comment, sig) {
  return tx(() => {
    need('pi.approve'); signCheck(sig); const pi = g('pi', id); if (pi.status !== 'Zur Freigabe') throw new Error('Rechnung wartet nicht auf Freigabe.');
    if (!comment || !comment.trim()) throw new Error('Bitte einen Kommentar angeben.'); fourEyes(pi.createdBy, 'Die Freigabe');
    pi.approval = approvalRec(dec, comment);
    if (dec === 'ok') postPI(pi);
    else { pi.lines.forEach(l => { const pl = g('po', l.poId).lines.find(x => x.id === l.poLineId); pl.inv = r3(pl.inv - l.qty); }); pi.status = 'Abgelehnt'; audit('Eingangsrechnung abgelehnt', 'Eingangsrechnung', pi.no, comment + (S.settings.eSign ? ' · E-Signatur' : '')); }
  });
}

/* ---------- Zahlungen ---------- */
/* Skonto je Steuersatz aufteilen (Anteil am Bruttobetrag): Netto-Skonto np und Steuerkorrektur vp */
function skontoSplit(doc, sk) {
  if (!(sk > 0)) return []; const by = docTax(doc), ks = Object.keys(by).filter(k => by[k].net + by[k].vat > 0), tot = ks.reduce((a, k) => a + by[k].net + by[k].vat, 0); let rest = sk;
  return ks.map((k, i) => { const gr = by[k].net + by[k].vat, share = i === ks.length - 1 ? rest : r2(sk * gr / tot); rest = r2(rest - share); const vp = by[k].vat ? r2(share * by[k].vat / gr) : 0; return { rate: +k, np: r2(share - vp), vp }; });
}
function payDoc(kind, docId, amount, date, ref, skonto) {
  return tx(() => {
    need(kind === 'K' ? 'pay.out' : 'pay.in'); const doc = g(kind === 'K' ? 'pi' : 'si', docId); if (doc.status !== 'Gebucht') throw new Error('Beleg ist nicht gebucht.');
    const open = r2(doc.gross - doc.paid), amt = r2(+amount); if (!(amt > 0)) throw new Error('Betrag fehlt.'); const sk = r2(+skonto || 0); if (sk < 0) throw new Error('Skonto darf nicht negativ sein.'); if (amt + sk > open + 0.001) throw new Error('Betrag' + (sk ? ' plus Skonto' : '') + ' übersteigt den offenen Posten (' + open.toFixed(2) + ' EUR).');
    const d = date || today(); chkDate(d, doc.date, 'Zahlung', 'dem Belegdatum'); const p = S.partners.find(x => x.id === doc.vendorId || x.id === doc.customerId);
    const sp = skontoSplit(doc, sk), gls = kind === 'K' ? [{ acc: mx('ap'), d: amt + sk, c: 0 }, { acc: mx('bank'), d: 0, c: amt }] : [{ acc: mx('bank'), d: amt, c: 0 }, { acc: mx('ar'), d: 0, c: amt + sk }];
    sp.forEach(x => { const t = taxCode(x.rate); if (kind === 'K') { gls.push({ acc: t.skR, d: 0, c: x.np }); if (x.vp) gls.push({ acc: t.inp, d: 0, c: x.vp }); } else { gls.push({ acc: t.skG, d: x.np, c: 0 }); if (x.vp) gls.push({ acc: t.out, d: x.vp, c: 0 }); } });
    const glNo = glPost(d, (kind === 'K' ? 'Zahlung an ' : 'Zahlungseingang von ') + p.name + ' zu ' + doc.no + (sk ? ' (Skonto ' + sk.toFixed(2) + ')' : ''), gls, doc.no, doc.cc);
    const pay = { id: uid('z'), no: nextNo('ZA-', 'pay', 5), kind, docId, docNo: doc.no, partnerId: p.id, date: d, amount: amt, skonto: sk, ref: ref || '', glNo, gls, by: CUR };
    S.pay.push(pay); doc.paid = r2(doc.paid + amt + sk); audit(kind === 'K' ? 'Zahlung gebucht' : 'Zahlungseingang gebucht', 'Zahlung', pay.no, doc.no + ' · ' + amt.toFixed(2) + ' EUR' + (sk ? ' · Skonto ' + sk.toFixed(2) + ' EUR' : '')); return pay.id;
  });
}

/* ---------- Verkauf: Auftrag ---------- */
const openAR = custId => r2(S.si.filter(s => s.status === 'Gebucht' && (!custId || s.customerId === custId)).reduce((a, s) => a + s.gross - s.paid, 0));
const openOrderValue = (custId, exceptId) => r2(S.so.filter(s => s.customerId === custId && s.status === 'Freigegeben' && s.id !== exceptId).reduce((a, s) => a + s.lines.reduce((x, l) => x + Math.max(0, l.qty - l.inv) * l.price * (1 + l.vat / 100), 0), 0));
function saveSO(f) {
  return tx(() => {
    need('so.edit'); const c = g('partners', f.customerId); if (c.kind !== 'D') throw new Error('Kein Kunde.'); partnerOK(c, 'Kunde');
    const lines = cleanLines(f.lines, ['Fertigerzeugnis', 'Handelsware', 'Rohware'], 'den Verkauf');
    lines.forEach((l, i) => {
      if (!l.batchId) return; const b = S.batches.find(x => x.id === l.batchId), it = g('items', l.itemId); if (!b || b.itemId !== l.itemId) throw new Error('Die gewählte Charge passt nicht zu Artikel ' + it.no + '.');
      if (b.status !== 'Freigegeben') throw new Error('Charge ' + b.no + ' ist nicht QS-freigegeben (' + b.status + ').'); if (isExpired(b)) throw new Error('Charge ' + b.no + ' ist abgelaufen.');
      const same = lines.filter((x, j) => j !== i && x.batchId === b.id).reduce((a, x) => a + x.qty, 0), free = r3(availQty(b) - soReservedBatch(b.id, f.id) - same);
      if (l.qty > free + 1e-9) throw new Error('Charge ' + b.no + ': nur ' + Math.max(0, free) + ' ' + it.uom + ' frei (nach Abzug bereits vorgesehener Mengen aus anderen Aufträgen).');
    });
    const short = [...new Set(lines.filter(l => !l.batchId).map(l => g('items', l.itemId)).filter(it => { const need_ = lines.filter(x => !x.batchId && x.itemId === it.id).reduce((a, x) => a + x.qty, 0); return need_ > atp(it.id, f.id) + 1e-9; }).map(it => it.no))];
    if (f.id) {
      const so = g('so', f.id); if (!['Entwurf', 'Abgelehnt'].includes(so.status)) throw new Error('Auftrag ist nicht mehr änderbar (Status ' + so.status + ').');
      const ch = [{ f: 'Positionen', old: lineSum(so.lines), new: lineSum(lines) }]; Object.assign(so, { customerId: c.id, date: f.date || so.date, delivery: f.delivery || '', custRef: f.custRef || '', note: f.note || '', cc: chkCC(f.cc), lines, status: 'Entwurf', editedBy: CUR });
      audit('Auftrag geändert', 'Kundenauftrag', so.no, c.name, ch); return so.id;
    }
    const so = { id: uid('so'), no: nextNo('AU-', 'so', 5), customerId: c.id, date: f.date || today(), delivery: f.delivery || '', custRef: f.custRef || '', note: f.note || '', cc: chkCC(f.cc), lines, status: 'Entwurf', createdBy: CUR, editedBy: CUR };
    S.so.push(so); audit('Auftrag angelegt', 'Kundenauftrag', so.no, c.name + ' · ' + totals(lines).net.toFixed(2) + ' EUR netto' + (short.length ? ' · Hinweis: aktuell nicht gedeckt (frei abzgl. Aufträge): ' + short.join(', ') : '')); return so.id;
  });
}
function submitSO(id) {
  return tx(() => {
    need('so.edit'); const so = g('so', id); if (!['Entwurf', 'Abgelehnt'].includes(so.status)) throw new Error('Status erlaubt kein Einreichen.');
    const c = g('partners', so.customerId); partnerOK(c, 'Kunde'); const t = totals(so.lines), exposure = r2(openAR(c.id) + openOrderValue(c.id, so.id) + t.gross);
    if (apprOn('so') && c.creditLimit > 0 && exposure > c.creditLimit) { so.status = 'Zur Freigabe'; audit('Auftrag zur Freigabe', 'Kundenauftrag', so.no, 'Obligo ' + exposure.toFixed(2) + ' > Kreditlimit ' + c.creditLimit.toFixed(2)); }
    else { so.status = 'Freigegeben'; so.approval = approvalRec('ok', apprOn('so') ? 'Innerhalb Kreditlimit' : 'Freigabe-Workflow deaktiviert', true); audit('Auftrag freigegeben (automatisch)', 'Kundenauftrag', so.no, apprOn('so') ? 'Obligo ' + exposure.toFixed(2) : 'Freigabe-Workflow deaktiviert'); }
    so.editedBy = CUR;
  });
}
function decideSO(id, dec, comment, sig) {
  return tx(() => {
    need('so.approve'); signCheck(sig); const so = g('so', id); if (so.status !== 'Zur Freigabe') throw new Error('Auftrag wartet nicht auf Freigabe.');
    if (!comment || !comment.trim()) throw new Error('Bitte einen Kommentar angeben.'); fourEyes(so.editedBy, 'Die Freigabe');
    so.status = dec === 'ok' ? 'Freigegeben' : 'Abgelehnt'; so.approval = approvalRec(dec, comment);
    audit('Auftrag ' + so.status.toLowerCase(), 'Kundenauftrag', so.no, comment + (S.settings.eSign ? ' · E-Signatur' : ''), [{ f: 'status', old: 'Zur Freigabe', new: so.status }]);
  });
}
function cancelSO(id) { return tx(() => { need('so.edit'); const so = g('so', id); if (so.lines.some(l => l.del > 0)) throw new Error('Bereits geliefert – nicht stornierbar.'); const old = so.status; so.status = 'Storniert'; audit('Auftrag storniert', 'Kundenauftrag', so.no, '', [{ f: 'status', old, new: 'Storniert' }]); }); }
function soProgress(so) {
  if (so.status !== 'Freigegeben') return so.status; const ls = so.lines, e = 1e-6;
  const allDel = ls.every(l => l.del >= l.qty - e), anyDel = ls.some(l => l.del > 0);
  if (allDel && ls.every(l => l.inv >= l.del - e)) return 'Abgeschlossen'; if (allDel) return 'Geliefert'; return anyDel ? 'Teilgeliefert' : 'Offen';
}

/* ---------- Lieferung / Lieferschein ---------- */
function postDN(f) {
  return tx(() => {
    need('dn.post'); const so = g('so', f.soId); if (so.status !== 'Freigegeben') throw new Error('Auftrag ist nicht freigegeben.'); const c = g('partners', so.customerId); partnerOK(c, 'Kunde');
    const date = f.date || today(); chkDate(date, so.date, 'Lieferung', 'dem Auftragsdatum'); const dnNo = nextNo('LS-', 'dn', 5); const dn = { id: uid('dn'), no: dnNo, soId: so.id, soNo: so.no, customerId: c.id, date, carrier: f.carrier || '', note: f.note || '', lines: [], status: 'Gebucht', by: CUR, ts: new Date().toISOString() };
    const costs = {}, cg = {}; let total = 0;
    (f.lines || []).forEach(sl => {
      const allocs = (sl.allocs || []).filter(a => a.batchId && +a.qty > 0); if (!allocs.length) return; const l = so.lines.find(x => x.id === sl.soLineId); if (!l) throw new Error('Auftragsposition nicht gefunden.'); const it = g('items', l.itemId);
      const tq = r3(allocs.reduce((s, a) => s + (+a.qty), 0)); if (tq > r3(l.qty - l.del) + 1e-9) throw new Error('Liefermenge von ' + it.no + ' übersteigt die offene Auftragsmenge (' + r3(l.qty - l.del) + ').');
      allocs.forEach(a => {
        const b = g('batches', a.batchId), q = r3(+a.qty); if (b.itemId !== it.id) throw new Error('Charge ' + b.no + ' passt nicht zum Artikel.');
        if (b.status !== 'Freigegeben') throw new Error('Charge ' + b.no + ' ist nicht QS-freigegeben (' + b.status + ').'); if (isExpired(b)) throw new Error('Charge ' + b.no + ' ist abgelaufen.'); chkDate(date, b.date, 'Lieferung', 'dem Eingangsdatum der Charge ' + b.no);
        if (l.batchId && l.batchId !== b.id) dn.dev = (dn.dev || []).concat(it.no + ': Auftrag verlangt ' + (S.batches.find(x => x.id === l.batchId) || {}).no + ', geliefert ' + b.no);
        const cost = issueILE('Verkauf', b, q, dnNo, date, 'avail'); costs[invAcc(it)] = r2((costs[invAcc(it)] || 0) + cost); cg[cogsAcc(it)] = r2((cg[cogsAcc(it)] || 0) + cost); total = r2(total + cost);
        dn.lines.push({ soLineId: l.id, itemId: it.id, batchId: b.id, batchNo: b.no, vendorLot: b.vendorLot, expiry: b.expiry, thc: b.thc ?? b.thcDecl, cbd: b.cbd ?? b.cbdDecl, qty: q, cost, returned: 0, from: LAST_TAKEN.map(t => locName(t.loc, t.bin)).join(', '), taken: LAST_TAKEN.map(t => ({ loc: t.loc, bin: t.bin, qty: t.qty })) });
      });
      l.del = r3(l.del + tq); l.dnRefs.push(dnNo);
    });
    if (!dn.lines.length) throw new Error('Keine Liefermenge erfasst.');
    const gl = Object.keys(cg).map(a => ({ acc: a, d: cg[a], c: 0 })); Object.keys(costs).forEach(a => gl.push({ acc: a, d: 0, c: costs[a] }));
    dn.totalCost = total; dn.cc = so.cc || ''; dn.glNo = glPost(date, 'Lieferung ' + dnNo + ' zu ' + so.no, gl, dnNo, so.cc); S.dn.push(dn);
    audit('Lieferschein gebucht', 'Lieferung', dnNo, so.no + ' · ' + dn.lines.length + ' Chargenzeile(n)' + (dn.dev ? ' · ABWEICHUNG Chargenvorgabe: ' + dn.dev.join('; ') : '')); return dn.id;
  });
}

/* ---------- Ausgangsrechnung ---------- */
function postSI(f) {
  return tx(() => {
    need('si.post'); const so = g('so', f.soId), c = g('partners', so.customerId); const date = f.date || today(), lines = [];
    if (so.status !== 'Freigegeben') throw new Error('Auftrag ist nicht freigegeben.'); const lastDn = S.dn.filter(d => d.soId === so.id).map(d => d.date).sort().pop(); if (!lastDn) throw new Error('Zu diesem Auftrag gibt es noch keine Lieferung.'); chkDate(date, lastDn, 'Ausgangsrechnung', 'dem letzten Lieferdatum');
    (f.lines || []).forEach(l => {
      if (!(+l.qty > 0)) return; const sl = so.lines.find(x => x.id === l.soLineId); if (!sl) throw new Error('Auftragsposition nicht gefunden.'); const it = g('items', sl.itemId), qty = r3(+l.qty);
      if (qty > r3(sl.del - sl.inv) + 1e-9) throw new Error('Abrechenbar sind nur gelieferte, noch nicht berechnete Mengen (' + it.no + ': ' + r3(sl.del - sl.inv) + ').');
      lines.push({ soLineId: sl.id, itemId: it.id, qty, price: sl.price, vat: sl.vat, net: r2(qty * sl.price), dnRefs: sl.dnRefs.slice() }); sl.inv = r3(sl.inv + qty);
    });
    if (!lines.length) throw new Error('Keine abrechenbaren Positionen.'); const t = totals(lines), vby = taxBreak(lines);
    const dnDates = S.dn.filter(d => d.soId === so.id).map(d => d.date).sort();
    const si = { id: uid('si'), no: nextNo('RE-', 'si', 5), soId: so.id, soNo: so.no, customerId: c.id, date, serviceDate: dnDates.length ? dnDates[dnDates.length - 1] : date, due: addDays(date, c.terms || 0), lines, ...t, vatBy: vby, cc: so.cc || '', paid: 0, status: 'Gebucht', createdBy: CUR };
    const sgl = [{ acc: mx('ar'), d: t.gross, c: 0 }]; Object.keys(vby).forEach(k => { const tc = taxCode(k); sgl.push({ acc: tc.rev, d: 0, c: vby[k].net }); if (vby[k].vat) sgl.push({ acc: tc.out, d: 0, c: vby[k].vat }); });
    si.glNo = glPost(date, 'Ausgangsrechnung ' + si.no + ' an ' + c.name, sgl, si.no, so.cc);
    S.si.push(si); audit('Ausgangsrechnung erstellt', 'Ausgangsrechnung', si.no, so.no + ' · brutto ' + t.gross.toFixed(2) + ' EUR'); return si.id;
  });
}

/* ---------- Fertigung ---------- */
function saveMO(f) {
  return tx(() => {
    need('mo.edit'); const it = g('items', f.itemId); if (it.type !== 'Fertigerzeugnis') throw new Error('Nur Fertigerzeugnisse mit Stückliste sind fertigbar.');
    const qty = r3(+f.qty); if (!(qty > 0)) throw new Error('Menge fehlt.'); const comp = it.bom.map(b => ({ itemId: b.itemId, qty: r3(b.qty * qty) }));
    if (f.id) { const m = g('mo', f.id); if (!['Entwurf', 'Abgelehnt'].includes(m.status)) throw new Error('Fertigungsauftrag nicht mehr änderbar.'); Object.assign(m, { itemId: it.id, qty, date: f.date || m.date, note: f.note || '', comp, status: 'Entwurf', editedBy: CUR }); audit('Fertigungsauftrag geändert', 'Fertigungsauftrag', m.no, it.no + ' × ' + qty); return m.id; }
    const m = { id: uid('mo'), no: nextNo('FA-', 'mo', 5), itemId: it.id, qty, date: f.date || today(), note: f.note || '', comp, status: 'Entwurf', createdBy: CUR, editedBy: CUR };
    S.mo.push(m); audit('Fertigungsauftrag angelegt', 'Fertigungsauftrag', m.no, it.no + ' × ' + qty); return m.id;
  });
}
function submitMO(id) { return tx(() => { need('mo.edit'); const m = g('mo', id); if (!['Entwurf', 'Abgelehnt'].includes(m.status)) throw new Error('Status erlaubt kein Einreichen.'); if (!apprOn('mo')) { m.status = 'Freigegeben'; m.editedBy = CUR; m.approval = approvalRec('ok', 'Freigabe-Workflow deaktiviert', true); audit('Fertigungsauftrag freigegeben (Freigabe-Workflow deaktiviert)', 'Fertigungsauftrag', m.no, ''); return; } m.status = 'Zur Freigabe'; m.editedBy = CUR; audit('Fertigungsauftrag zur QS-Freigabe', 'Fertigungsauftrag', m.no, ''); }); }
function decideMO(id, dec, comment, sig) {
  return tx(() => {
    need('mo.release'); signCheck(sig); const m = g('mo', id); if (m.status !== 'Zur Freigabe') throw new Error('Fertigungsauftrag wartet nicht auf Freigabe.'); if (!comment || !comment.trim()) throw new Error('Bitte einen Kommentar angeben.');
    fourEyes(m.editedBy, 'Die Freigabe'); m.status = dec === 'ok' ? 'Freigegeben' : 'Abgelehnt'; m.approval = approvalRec(dec, comment);
    audit('Fertigungsauftrag ' + m.status.toLowerCase(), 'Fertigungsauftrag', m.no, comment + (S.settings.eSign ? ' · E-Signatur' : ''), [{ f: 'status', old: 'Zur Freigabe', new: m.status }]);
  });
}
function completeMO(f) {
  return tx(() => {
    need('mo.complete'); const m = g('mo', f.id); if (m.status !== 'Freigegeben') throw new Error('Fertigungsauftrag ist nicht freigegeben.'); const it = g('items', m.itemId);
    const outQty = r3(+f.outQty); if (!(outQty > 0)) throw new Error('Gutmenge fehlt.'); const date = f.date || today(); chkDate(date, m.date, 'Fertigung', 'dem Auftragsdatum'); const cons = (f.cons || []).filter(c => c.batchId && +c.qty > 0);
    m.comp.forEach(c => { const s = r3(cons.filter(x => x.itemId === c.itemId).reduce((a, x) => a + (+x.qty), 0)); if (!(s > 0)) throw new Error('Kein Verbrauch für Komponente ' + g('items', c.itemId).no + ' erfasst.'); });
    let minExp = null, mainB = null; const credit = {}; let consVal = 0; const used = [];
    cons.forEach(c => {
      const b = g('batches', c.batchId), q = r3(+c.qty); if (b.itemId !== c.itemId || !m.comp.some(x => x.itemId === b.itemId)) throw new Error('Charge ' + b.no + ' gehört nicht zur Stückliste.');
      if (b.status !== 'Freigegeben') throw new Error('Charge ' + b.no + ' ist nicht QS-freigegeben.'); if (isExpired(b)) throw new Error('Charge ' + b.no + ' ist abgelaufen.'); chkDate(date, b.date, 'Fertigung', 'dem Eingangsdatum der Charge ' + b.no);
      const ci = g('items', b.itemId), cost = issueILE('Verbrauch', b, q, m.no, date, 'avail'); credit[invAcc(ci)] = r2((credit[invAcc(ci)] || 0) + cost); consVal = r2(consVal + cost);
      if (!minExp || (b.expiry && b.expiry < minExp)) minExp = b.expiry || minExp; if (!mainB && ci.type !== 'Verpackung') mainB = b; used.push({ itemId: b.itemId, batchId: b.id, batchNo: b.no, qty: q, cost });
    });
    if (!f.expiry) throw new Error('Verfallsdatum der Fertigware fehlt.'); if (f.expiry <= date) throw new Error('Verfallsdatum liegt in der Vergangenheit.'); if (minExp && f.expiry > minExp) throw new Error('Verfallsdatum der Fertigware darf das früheste Verfallsdatum der eingesetzten Chargen (' + minExp + ') nicht überschreiten.');
    const dl = f.locId ? { loc: f.locId, bin: f.binId } : defLoc('recv'), lp = chkLoc(dl.loc, dl.bin, 'Fertigware'), procCost = r2(it.prodCost * outQty), outVal = r2(consVal + procCost);
    const b = { id: uid('b'), no: chargeNo(), itemId: it.id, vendorLot: m.no, origin: 'DE', src: 'FA', srcNo: m.no, date, expiry: f.expiry, thcDecl: mainB ? (mainB.thc ?? mainB.thcDecl) : 0, cbdDecl: mainB ? (mainB.cbd ?? mainB.cbdDecl) : 0, thc: null, cbd: null, qtyIn: outQty, qty: outQty, value: outVal, status: 'Quarantäne', createdBy: CUR, qc: null, pos: [{ loc: lp.loc, bin: lp.bin, qty: outQty }] };
    S.batches.push(b); pushILE('Fertigung (Zugang)', b, outQty, outVal, m.no, date, lp.loc, lp.bin);
    const gl = [{ acc: invAcc(it), d: outVal, c: 0 }]; Object.keys(credit).forEach(a => gl.push({ acc: a, d: 0, c: credit[a] })); if (procCost > 0) gl.push({ acc: mx('own'), d: 0, c: procCost });
    m.status = 'Abgeschlossen'; m.result = { outQty, batchId: b.id, batchNo: b.no, cons: used, consVal, procCost, outVal, yield: r2(outQty / m.qty * 100), date, by: CUR, name: me().name };
    m.glNo = glPost(date, 'Fertigung ' + m.no + ' → ' + b.no, gl, m.no); audit('Fertigung rückgemeldet', 'Fertigungsauftrag', m.no, 'Ausbeute ' + m.result.yield + ' % · Charge ' + b.no + ' in Quarantäne'); return m.id;
  });
}

/* ---------- Qualität: Chargenfreigabe / Vernichtung ---------- */
function qcDecide(batchId, f) {
  return tx(() => {
    need('batch.qc'); signCheck(f.pw || f.sig); let b = g('batches', batchId); const it = g('items', b.itemId); if (b.status === 'Vernichtet') throw new Error('Charge ist vernichtet.');
    if (f.qty !== undefined && f.qty !== '' && f.qty !== null && +f.qty > 0 && r3(+f.qty) < r3(b.qty) - 1e-9) { if (b.status !== 'Quarantäne') throw new Error('Eine Teilentscheidung ist nur bei Chargen in Quarantäne möglich.'); b = splitBatch(b, r3(+f.qty)); } else if (+f.qty > b.qty + 1e-9) throw new Error('Teilmenge übersteigt den Chargenbestand.');
    if (!f.comment || !f.comment.trim()) throw new Error('Bitte einen Kommentar/Befund angeben.'); const old = b.status;
    if (f.decision === 'Freigegeben') {
      if (b.status === 'Freigegeben') throw new Error('Charge ist bereits freigegeben.'); if (b.status === 'Quarantäne') fourEyes(b.createdBy, 'Die QS-Freigabe'); if (isExpired(b)) throw new Error('Charge ist abgelaufen.');
      if (!f.coa || !f.coa.trim()) throw new Error('Analysenzertifikat (CoA)-Nr. fehlt.'); const ck = f.checks || {}; const need_ = it.type === 'Verpackung' ? ['c1'] : ['c1', 'c2', 'c3', 'c4'];
      if (!need_.every(k => ck[k])) throw new Error('Freigabe nur bei vollständig bestandener Prüfung (alle Prüfpunkte bestätigen).');
      if (it.type !== 'Verpackung' && (f.thc === '' || f.thc == null || f.cbd === '' || f.cbd == null || isNaN(+f.thc) || isNaN(+f.cbd))) throw new Error('THC- und CBD-Gehalt (Prüfergebnis) erforderlich.');
      if (it.type !== 'Verpackung' && typeof specCheck === 'function') { const oos = specCheck(it, +f.thc, +f.cbd); if (oos.length) throw new Error('Freigabe nicht möglich (außerhalb der Spezifikation): ' + oos.join('; ') + '. Bitte Charge sperren oder Abweichung klären.'); }
      b.thc = it.type === 'Verpackung' ? null : +f.thc; b.cbd = it.type === 'Verpackung' ? null : +f.cbd;
    } else if (f.decision !== 'Gesperrt') throw new Error('Unbekannte Entscheidung.');
    b.status = f.decision; b.qc = { by: CUR, name: me().name, at: new Date().toISOString(), decision: f.decision, coa: f.coa || '', thc: b.thc, cbd: b.cbd, checks: f.checks || {}, comment: f.comment };
    const mv = autoMoveAfterQC(b);
    audit('Chargenentscheidung: ' + b.status, 'Charge', b.no, f.comment + (S.settings.eSign ? ' · E-Signatur' : '') + mv, [{ f: 'status', old, new: b.status }]);
  });
}
function destroyBatch(batchId, qty, reason, witness, sig) {
  return tx(() => {
    need('batch.destroy'); signCheck(sig); const b = g('batches', batchId), it = g('items', b.itemId); if (b.status !== 'Gesperrt') throw new Error('Nur gesperrte Chargen können vernichtet werden.');
    const q = r3(+qty); if (!(q > 0)) throw new Error('Menge fehlt.'); if (!reason || !reason.trim()) throw new Error('Grund fehlt.'); if (!witness || !witness.trim()) throw new Error('Zeuge/zweite Person (Vernichtungsprotokoll) fehlt.');
    const no = nextNo('VN-', 'vn', 5), cost = issueILE('Vernichtung', b, q, no, today(), 'any'); if (b.qty <= 0) b.status = 'Vernichtet';
    b.destroyed = (b.destroyed || []).concat([{ no, qty: q, cost, reason, witness, by: CUR, name: me().name, at: new Date().toISOString() }]);
    glPost(today(), 'Vernichtung ' + no + ' Charge ' + b.no, [{ acc: mx('scrap'), d: cost, c: 0 }, { acc: invAcc(it), d: 0, c: cost }], no); audit('Charge vernichtet', 'Charge', b.no, no + ' · ' + q + ' ' + it.uom + ' · Zeuge: ' + witness + ' · ' + reason + (S.settings.eSign ? ' · E-Signatur' : '')); return no;
  });
}

/* ---------- Korrekturen: Zahlungsstorno, Gutschriften, Retouren, Beleg-Storno, Chargenteilung ---------- */
const reverseLines = ls => ls.map(l => ({ acc: l.acc, d: l.c || 0, c: l.d || 0 }));
function reversePay(payId, reason) {
  return tx(() => {
    need('pay.reverse'); const p = g('pay', payId); if (p.reversed) throw new Error('Zahlung ist bereits storniert.'); if (!reason || !reason.trim()) throw new Error('Bitte einen Stornogrund angeben.');
    const doc = g(p.kind === 'K' ? 'pi' : 'si', p.docId), tot = r2(p.amount + (p.skonto || 0)); if (doc.paid < tot - 0.004) throw new Error('Der bezahlte Betrag des Belegs ist kleiner als die Zahlung – Beleg wurde zwischenzeitlich anders ausgeglichen.');
    const glNo = glPost(today(), 'Storno Zahlung ' + p.no + ' (' + p.docNo + '): ' + reason.trim(), reverseLines(p.gls || (p.kind === 'K' ? [{ acc: mx('ap'), d: p.amount, c: 0 }, { acc: mx('bank'), d: 0, c: p.amount }] : [{ acc: mx('bank'), d: p.amount, c: 0 }, { acc: mx('ar'), d: 0, c: p.amount }])), p.no);
    doc.paid = r2(doc.paid - tot); p.reversed = { by: CUR, name: me().name, at: new Date().toISOString(), reason: reason.trim(), glNo }; audit('Zahlung storniert', 'Zahlung', p.no, p.docNo + ' · ' + tot.toFixed(2) + ' EUR · ' + reason.trim());
  });
}
/* Gutschrift (Kunde, D: zu Ausgangsrechnung / Lieferant, K: zu Eingangsrechnung). full = Rechnungsstorno */
function createCN(f) {
  return tx(() => {
    need('cn.post'); const K = f.kind === 'K', doc = g(K ? 'pi' : 'si', f.docId); if (doc.status !== 'Gebucht') throw new Error('Beleg ist nicht gebucht (Status ' + doc.status + ').');
    if (!f.reason || !f.reason.trim()) throw new Error('Bitte einen Grund angeben.'); const date = f.date || today(); chkDate(date, doc.date, K ? 'Lieferantengutschrift' : 'Gutschrift', 'dem Rechnungsdatum');
    const key = K ? 'poLineId' : 'soLineId', lines = [];
    (f.full ? doc.lines.map(l => ({ [key]: l[key], qty: r3(l.qty - (l.credited || 0)) })) : (f.lines || [])).forEach(x => {
      if (!(+x.qty > 0)) return; const l = doc.lines.find(y => y[key] === x[key]); if (!l) throw new Error('Rechnungsposition nicht gefunden.'); const it = g('items', l.itemId), q = r3(+x.qty), rest = r3(l.qty - (l.credited || 0));
      if (q > rest + 1e-9) throw new Error('Gutschriftsmenge von ' + it.no + ' übersteigt die noch nicht gutgeschriebene Rechnungsmenge (' + rest + ').');
      const net = r2(q * l.price); lines.push({ [key]: l[key], itemId: it.id, qty: q, price: l.price, poPrice: l.poPrice, vat: l.vat, net, dnRefs: l.dnRefs || [], grRefs: l.grRefs || [] }); l.credited = r3((l.credited || 0) + q);
      if (K) { const pl = g('po', l.poId).lines.find(z => z.id === l.poLineId); pl.inv = r3(pl.inv - q); } else { const sl = g('so', doc.soId).lines.find(z => z.id === l.soLineId); sl.inv = r3(sl.inv - q); }
    });
    const freight = K ? r2(f.full ? (doc.freight || 0) - (doc.freightCredited || 0) : +f.freight || 0) : 0; if (K && freight > r2((doc.freight || 0) - (doc.freightCredited || 0)) + 0.004) throw new Error('Fracht-Gutschrift übersteigt die berechnete Fracht.');
    if (!lines.length && !(freight > 0)) throw new Error('Keine Gutschriftspositionen.'); if (K && freight > 0) doc.freightCredited = r2((doc.freightCredited || 0) + freight);
    const t = totals(lines), cn = { id: uid('cn'), no: nextNo('GS-', 'cn', 5), kind: f.kind, type: f.full ? 'Storno' : 'Gutschrift', docId: doc.id, docNo: doc.no, partnerId: K ? doc.vendorId : doc.customerId, customerId: K ? undefined : doc.customerId, soNo: doc.soNo, date, due: date, serviceDate: date, reason: f.reason.trim(), lines, isCN: true, status: 'Gebucht', by: CUR, freight, cc: doc.cc || '' };
    let gls; const vby = taxBreak(lines, K ? freight : 0); cn.vatBy = vby;
    if (K) { const grir = r2(lines.reduce((a, l) => a + l.qty * l.poPrice, 0)), lineNet = t.net, diff = r2(lineNet - grir); cn.net = r2(lineNet + freight); cn.vat = vatSum(vby); cn.gross = r2(cn.net + cn.vat); cn.grir = grir; cn.diff = diff;
      gls = [{ acc: mx('ap'), d: cn.gross, c: 0 }, { acc: mx('grir'), d: 0, c: grir }, diff > 0 ? { acc: mx('ppv'), d: 0, c: diff } : { acc: mx('ppv'), d: -diff, c: 0 }, { acc: mx('freight'), d: 0, c: freight }]; Object.keys(vby).forEach(k => { if (vby[k].vat) gls.push({ acc: taxCode(k).inp, d: 0, c: vby[k].vat }); }); }
    else { cn.net = t.net; cn.vat = t.vat; cn.gross = t.gross; gls = []; Object.keys(vby).forEach(k => { const tc = taxCode(k); gls.push({ acc: tc.rev, d: vby[k].net, c: 0 }); if (vby[k].vat) gls.push({ acc: tc.out, d: vby[k].vat, c: 0 }); }); gls.push({ acc: mx('ar'), d: 0, c: t.gross }); }
    cn.glNo = glPost(date, (cn.type === 'Storno' ? 'Storno ' : 'Gutschrift ') + (K ? 'Lieferant ' : 'Kunde ') + doc.no + ': ' + cn.reason, gls, cn.no, cn.cc);
    const open = r2(doc.gross - doc.paid), ap_ = Math.max(0, Math.min(open, cn.gross)); doc.paid = r2(doc.paid + ap_); cn.applied = ap_; cn.refundOpen = r2(cn.gross - ap_); cn.refunded = 0;
    if (f.full) doc.cancelled = cn.no; (S.cn = S.cn || []).push(cn);
    audit(cn.type === 'Storno' ? 'Rechnung storniert (Gutschrift)' : 'Gutschrift gebucht', K ? 'Lieferantengutschrift' : 'Gutschrift', cn.no, doc.no + ' · ' + cn.gross.toFixed(2) + ' EUR · ' + cn.reason + (cn.refundOpen > 0 ? ' · Erstattung offen ' + cn.refundOpen.toFixed(2) + ' EUR' : '')); return cn.id;
  });
}
const cancelDoc = (kind, docId, reason, date) => createCN({ kind, docId, full: true, reason, date });
/* Erstattung eines Gutschriftguthabens (Auszahlung an Kunden bzw. Eingang vom Lieferanten) */
function refundCN(cnId, date, ref) {
  return tx(() => {
    const cn = g('cn', cnId); need(cn.kind === 'K' ? 'pay.in' : 'pay.out'); if (!(cn.refundOpen > 0.004)) throw new Error('Kein offenes Guthaben.'); const d = date || today(); chkDate(d, cn.date, 'Erstattung', 'dem Gutschriftsdatum'); const a = cn.refundOpen;
    const glNo = glPost(d, 'Erstattung ' + cn.no + (ref ? ' · ' + ref : ''), cn.kind === 'K' ? [{ acc: mx('bank'), d: a, c: 0 }, { acc: mx('ap'), d: 0, c: a }] : [{ acc: mx('ar'), d: a, c: 0 }, { acc: mx('bank'), d: 0, c: a }], cn.no);
    cn.refunds = (cn.refunds || []).concat([{ date: d, amount: a, glNo, ref: ref || '', by: CUR }]); cn.refunded = r2(cn.refunded + a); cn.refundOpen = 0; audit('Gutschrift erstattet', cn.kind === 'K' ? 'Lieferantengutschrift' : 'Gutschrift', cn.no, a.toFixed(2) + ' EUR');
  });
}
const cnOpenBalance = kind => r2((S.cn || []).filter(c => c.kind === kind).reduce((a, c) => a + c.refundOpen, 0));
/* Retoure vom Kunden (RT, zu Lieferschein) – Rückware kommt als neue Charge in Quarantäne.
   Rücklieferung an Lieferanten (RL, zu Wareneingang) – Ware verlässt das Lager. Reihenfolge: erst Gutschrift (falls berechnet), dann Ware. */
function postReturn(f) {
  return tx(() => {
    need('ret.post'); const RT = f.kind === 'RT', doc = g(RT ? 'dn' : 'gr', f.docId); if (doc.status !== 'Gebucht') throw new Error('Beleg ist nicht gebucht (Status ' + doc.status + ').');
    if (!f.reason || !f.reason.trim()) throw new Error('Bitte einen Grund angeben.'); const date = f.date || today(); chkDate(date, doc.date, RT ? 'Retoure' : 'Rücklieferung', RT ? 'dem Lieferdatum' : 'dem Wareneingangsdatum');
    const no = nextNo(RT ? 'RT-' : 'RL-', 'ret', 5), gl = {}, gc = {}, out = []; let total = 0;
    (f.lines || []).forEach(x => {
      const q = r3(+x.qty); if (!(q > 0)) return; const l = doc.lines[+x.idx]; if (!l) throw new Error('Belegposition nicht gefunden.'); const it = g('items', l.itemId), b = g('batches', l.batchId), rest = r3(l.qty - (l.returned || 0));
      if (q > rest + 1e-9) throw new Error('Rückgabemenge von ' + it.no + ' übersteigt die noch nicht zurückgegebene Menge (' + rest + ').');
      if (RT) {
        const so = g('so', doc.soId), sl = so.lines.find(z => z.id === l.soLineId); if (r3(sl.del - q) < sl.inv - 1e-9) throw new Error('Zu ' + it.no + ' ist die Menge bereits berechnet – bitte zuerst die Gutschrift zur Ausgangsrechnung buchen.');
        const dl = x.locId ? { loc: x.locId, bin: x.binId } : defLoc('recv'), lp = chkLoc(dl.loc, dl.bin, 'Retoure ' + it.no), val = r2((l.cost || 0) * q / l.qty);
        const nb = { id: uid('b'), no: chargeNo(), itemId: it.id, vendorLot: b.vendorLot, origin: b.origin, src: 'RT', srcNo: no, parent: b.id, date, expiry: b.expiry, thcDecl: b.thc ?? b.thcDecl, cbdDecl: b.cbd ?? b.cbdDecl, thc: null, cbd: null, qtyIn: q, qty: q, value: val, status: 'Quarantäne', createdBy: CUR, qc: null, pos: [{ loc: lp.loc, bin: lp.bin, qty: q }] };
        S.batches.push(nb); pushILE('Retoure (Zugang)', nb, q, val, no, date, lp.loc, lp.bin); sl.del = r3(sl.del - q); gl[invAcc(it)] = r2((gl[invAcc(it)] || 0) + val); gc[cogsAcc(it)] = r2((gc[cogsAcc(it)] || 0) + val); total = r2(total + val); out.push({ idx: +x.idx, itemId: it.id, batchId: nb.id, batchNo: nb.no, fromBatchNo: b.no, qty: q, value: val });
      } else {
        const po = g('po', doc.poId), pl = po.lines.find(z => z.id === l.poLineId); if (r3(pl.recv - q) < pl.inv - 1e-9) throw new Error('Zu ' + it.no + ' ist die Menge bereits berechnet – bitte zuerst die Lieferantengutschrift zur Eingangsrechnung buchen.');
        if (q > b.qty + 1e-9) throw new Error('Charge ' + b.no + ': nur noch ' + b.qty + ' im Bestand (Rest wurde bereits verbraucht/geliefert).');
        const val = issueILE('Rücklieferung', b, q, no, date, 'any'); pl.recv = r3(pl.recv - q); gl[invAcc(it)] = r2((gl[invAcc(it)] || 0) + val); total = r2(total + val); out.push({ idx: +x.idx, itemId: it.id, batchId: b.id, batchNo: b.no, qty: q, value: val });
      }
      l.returned = r3((l.returned || 0) + q);
    });
    if (!out.length) throw new Error('Keine Rückgabemenge erfasst.');
    const gls = RT ? [...Object.keys(gl).map(a => ({ acc: a, d: gl[a], c: 0 })), ...Object.keys(gc).map(a => ({ acc: a, d: 0, c: gc[a] }))] : [{ acc: mx('grir'), d: total, c: 0 }, ...Object.keys(gl).map(a => ({ acc: a, d: 0, c: gl[a] }))];
    const r = { id: uid('rt'), no, kind: f.kind, docId: doc.id, docNo: doc.no, partnerId: doc.customerId || doc.vendorId, date, reason: f.reason.trim(), lines: out, total, status: 'Gebucht', by: CUR, ts: new Date().toISOString() };
    r.glNo = glPost(date, (RT ? 'Retoure ' : 'Rücklieferung ') + no + ' zu ' + doc.no, gls, no); (S.ret = S.ret || []).push(r);
    audit(RT ? 'Retoure gebucht (Rückware in Quarantäne)' : 'Rücklieferung gebucht', RT ? 'Retoure' : 'Rücklieferung', no, doc.no + ' · ' + out.length + ' Position(en) · ' + r.reason); return r.id;
  });
}
/* Storno eines Wareneingangs (nur unberührte Chargen in Quarantäne) bzw. einer Lieferung (Ware zurück in die Ursprungspositionen) */
function cancelMovement(kind, docId, reason) {
  return tx(() => {
    need('ret.post'); const GRk = kind === 'gr', doc = g(kind, docId); if (doc.status !== 'Gebucht') throw new Error('Beleg ist nicht gebucht (Status ' + doc.status + ').'); if (!reason || !reason.trim()) throw new Error('Bitte einen Stornogrund angeben.');
    const no = nextNo('ST-', 'st', 5), date = today(), gl = {}, gc = {}; let total = 0;
    if (doc.lines.some(l => (l.returned || 0) > 0)) throw new Error('Zu diesem Beleg gibt es Retouren/Rücklieferungen – Storno nicht möglich.');
    doc.lines.forEach(l => {
      const it = g('items', l.itemId), b = g('batches', l.batchId);
      if (GRk) {
        const pl = g('po', doc.poId).lines.find(z => z.id === l.poLineId); if (b.qty !== b.qtyIn || b.status !== 'Quarantäne' || b.qc) throw new Error('Charge ' + b.no + ' wurde bereits bewegt oder von der QS bearbeitet – bitte Rücklieferung statt Storno verwenden.');
        if (r3(pl.recv - l.qty) < pl.inv - 1e-9) throw new Error('Zu ' + it.no + ' ist die Menge bereits berechnet – zuerst die Lieferantengutschrift buchen.');
        const val = issueILE('Storno Wareneingang', b, l.qty, no, date, 'any'); pl.recv = r3(pl.recv - l.qty); b.cancelled = { date, no }; gl[invAcc(it)] = r2((gl[invAcc(it)] || 0) + val); total = r2(total + val);
      } else {
        const sl = g('so', doc.soId).lines.find(z => z.id === l.soLineId); if (r3(sl.del - l.qty) < sl.inv - 1e-9) throw new Error('Zu ' + it.no + ' ist die Menge bereits berechnet – zuerst die Gutschrift/Storno der Ausgangsrechnung buchen.');
        const tk = l.taken && l.taken.length ? l.taken : [{ loc: '', bin: '', qty: l.qty }]; let rest = l.cost;
        tk.forEach((t, i) => { const v = i === tk.length - 1 ? rest : r2(l.cost * t.qty / l.qty); rest = r2(rest - v); posAdd(b, t.loc, t.bin, t.qty); pushILE('Storno Lieferung', b, t.qty, v, no, date, t.loc, t.bin); });
        b.qty = r3(b.qty + l.qty); b.value = r2(b.value + l.cost); sl.del = r3(sl.del - l.qty); sl.dnRefs = sl.dnRefs.filter(x => x !== doc.no); gl[invAcc(it)] = r2((gl[invAcc(it)] || 0) + l.cost); gc[cogsAcc(it)] = r2((gc[cogsAcc(it)] || 0) + l.cost); total = r2(total + l.cost);
      }
    });
    const gls = GRk ? [{ acc: mx('grir'), d: total, c: 0 }, ...Object.keys(gl).map(a => ({ acc: a, d: 0, c: gl[a] }))] : [...Object.keys(gl).map(a => ({ acc: a, d: gl[a], c: 0 })), ...Object.keys(gc).map(a => ({ acc: a, d: 0, c: gc[a] }))];
    doc.stornoGlNo = glPost(date, 'Storno ' + (GRk ? 'Wareneingang ' : 'Lieferung ') + doc.no + ': ' + reason.trim(), gls, no); doc.status = 'Storniert'; doc.storno = { no, by: CUR, name: me().name, at: new Date().toISOString(), reason: reason.trim() };
    audit(GRk ? 'Wareneingang storniert' : 'Lieferung storniert', GRk ? 'Wareneingang' : 'Lieferung', doc.no, no + ' · ' + reason.trim());
  });
}
/* Chargenteilung für Teilfreigabe: Teilmenge wird zu eigener Charge, Rest bleibt in Quarantäne */
function splitBatch(b, q) {
  const no = nextNo('CT-', 'split', 5), date = today(), cost = issueILE('Chargenteilung', b, q, no, date, 'any'), tk = LAST_TAKEN.map(t => ({ loc: t.loc, bin: t.bin, qty: t.qty }));
  const nb = Object.assign(JSON.parse(JSON.stringify(b)), { id: uid('b'), no: chargeNo(), qtyIn: q, qty: q, value: cost, qc: null, src: 'TL', srcNo: b.no, parent: b.id, pos: tk.map(t => ({ ...t })), destroyed: undefined, cancelled: undefined }); delete nb.destroyed; delete nb.cancelled;
  S.batches.push(nb); let rest = cost; tk.forEach((t, i) => { const v = i === tk.length - 1 ? rest : r2(cost * t.qty / q); rest = r2(rest - v); pushILE('Chargenteilung', nb, t.qty, v, no, date, t.loc, t.bin); });
  audit('Charge geteilt (Teilentscheidung)', 'Charge', b.no, q + ' → neue Charge ' + nb.no + ' · Rest ' + b.qty + ' bleibt in Quarantäne'); return nb;
}

/* ---------- Manuelle Buchung ---------- */
function postManual(f) {
  return tx(() => {
    need('gl.manual'); if (!f.text || !f.text.trim()) throw new Error('Buchungstext fehlt.'); const ls = (f.lines || []).filter(l => l.acc && (+l.d > 0 || +l.c > 0)).map(l => ({ acc: l.acc, d: r2(+l.d || 0), c: r2(+l.c || 0), cc: l.cc || '' }));
    if (ls.length < 2) throw new Error('Mindestens zwei Buchungszeilen.'); ls.forEach(l => { if (!accOf(l.acc)) throw new Error('Konto ' + l.acc + ' unbekannt.'); if (controlAccs().includes(l.acc)) throw new Error('Konto ' + l.acc + ' ist ein Abstimmkonto und nicht manuell bebuchbar.'); if (l.d > 0 && l.c > 0) throw new Error('Pro Zeile entweder Soll oder Haben.'); });
    ls.forEach(l => { if (l.cc && !(S.costCenters || []).some(k => k.no === l.cc && k.active !== false)) throw new Error('Kostenstelle ' + l.cc + ' ist unbekannt oder gesperrt.'); });
    return glPost(f.date || today(), f.text.trim(), ls, 'manuell');
  });
}

/* ---------- Administration ---------- */
function activeAdmins(users) { return users.filter(u => u.active && !u.locked && (S.roles.find(r => r.id === u.roleId) || { perms: [] }).perms.includes('admin.users')); }
function saveUser(f) {
  return tx(() => {
    need('admin.users'); if (!f.name || !f.name.trim()) throw new Error('Name fehlt.'); g('roles', f.roleId);
    if (f.id) {
      const u = g('users', f.id); const o = { name: f.name.trim(), roleId: f.roleId, active: !!f.active }; const ch = diffObj(u, o); const copy = S.users.map(x => x.id === u.id ? { ...x, ...o } : x);
      if (!activeAdmins(copy).length) throw new Error('Es muss mindestens ein aktiver Benutzer mit Benutzerverwaltung bestehen bleiben.'); if (u.id === CUR && !o.active) throw new Error('Sie können sich nicht selbst deaktivieren.');
      Object.assign(u, o); audit('Benutzer geändert', 'Benutzer', u.login, u.name, ch); return u.id;
    }
    const lg = (f.login || '').trim().toLowerCase(); if (!/^[a-z0-9._-]{3,}$/.test(lg)) throw new Error('Login: mindestens 3 Zeichen (a–z, 0–9, . _ -).'); if (S.users.some(x => x.login === lg)) throw new Error('Login existiert bereits.'); pwPolicy(f.password);
    const u = { id: uid('u'), login: lg, name: f.name.trim(), roleId: f.roleId, active: true, pw: mkPw(f.password), mustChange: true, failed: 0, locked: false }; S.users.push(u); audit('Benutzer angelegt', 'Benutzer', u.login, u.name + ' · Rolle ' + g('roles', u.roleId).name); return u.id;
  });
}
function adminSetPw(id, pw) { return tx(() => { need('admin.users'); pwPolicy(pw); const u = g('users', id); u.pw = mkPw(pw); u.mustChange = true; u.failed = 0; u.locked = false; audit('Passwort zurückgesetzt', 'Benutzer', u.login, 'Änderung beim nächsten Login erforderlich'); }); }
function unlockUser(id) { return tx(() => { need('admin.users'); const u = g('users', id); u.locked = false; u.failed = 0; audit('Benutzer entsperrt', 'Benutzer', u.login, ''); }); }
function saveRole(f) {
  return tx(() => {
    need('admin.roles'); if (!f.name || !f.name.trim()) throw new Error('Rollenname fehlt.'); const perms = (f.perms || []).filter(p => PERMS.some(x => x[0] === p));
    if (f.id) {
      const r = g('roles', f.id); if (r.system) throw new Error('Die Systemrolle Administrator ist nicht änderbar.');
      const add = perms.filter(p => !r.perms.includes(p)), rem = r.perms.filter(p => !perms.includes(p)); const ch = []; if (r.name !== f.name.trim()) ch.push({ f: 'Name', old: r.name, new: f.name.trim() });
      if (add.length) ch.push({ f: 'Rechte +', old: '', new: add.join(', ') }); if (rem.length) ch.push({ f: 'Rechte −', old: rem.join(', '), new: '' });
      r.name = f.name.trim(); r.perms = perms; audit('Rolle geändert', 'Rolle', r.id, r.name, ch); return r.id;
    }
    let id = f.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'rolle'; if (S.roles.some(r => r.id === id)) id += '_' + (S.roles.length + 1);
    S.roles.push({ id, name: f.name.trim(), perms }); audit('Rolle angelegt', 'Rolle', id, f.name.trim() + ' · ' + perms.length + ' Rechte'); return id;
  });
}
function deleteRole(id) { return tx(() => { need('admin.roles'); const r = g('roles', id); if (r.system) throw new Error('Systemrolle nicht löschbar.'); if (S.users.some(u => u.roleId === id)) throw new Error('Rolle ist noch Benutzern zugeordnet.'); S.roles = S.roles.filter(x => x.id !== id); audit('Rolle gelöscht', 'Rolle', id, r.name); }); }
function saveSettings(f) {
  return tx(() => {
    need('admin.settings'); const st = S.settings, ch = [];
    const num = (k, min, max) => { const v = +f[k]; if (isNaN(v) || v < min || v > max) throw new Error('Wert „' + k + '“ außerhalb ' + min + '–' + max + '.'); return v; };
    const nw = { fourEyes: !!f.fourEyes, eSign: !!f.eSign, demoMode: !!f.demoMode, poLimit: num('poLimit', 0, 1e9), piTol: num('piTol', 0, 100), tolerance: num('tolerance', 0, 100), vatStd: num('vatStd', 0, 30), expiryWarn: num('expiryWarn', 0, 3650), sessionMin: num('sessionMin', 1, 480), maxFail: num('maxFail', 1, 20), lockedUntil: f.lockedUntil || '' };
    const ap = {}; ['po', 'pi', 'so', 'mo', 'partner'].forEach(k => { ap[k] = !(f.appr && f.appr[k] === false); if (ap[k] !== apprOn(k)) ch.push({ f: 'Freigabe-Workflow.' + k, old: apprOn(k) ? 'an' : 'aus', new: ap[k] ? 'an' : 'aus' }); }); st.appr = ap;
    Object.keys(nw).forEach(k => { if (st[k] !== nw[k]) ch.push({ f: k, old: fmtV(st[k]), new: fmtV(nw[k]) }); }); Object.assign(st, nw);
    const co = {}; Object.keys(st.co).forEach(k => { co[k] = (f.co && f.co[k] != null ? String(f.co[k]) : st.co[k]).trim(); if (co[k] !== st.co[k]) ch.push({ f: 'Firma.' + k, old: st.co[k], new: co[k] }); }); st.co = co;
    if (!co.name) throw new Error('Firmenname fehlt.'); audit('Einstellungen geändert', 'System', 'Einstellungen', ch.length + ' Änderung(en)', ch);
  });
}
/* ---------- Mail- und E-Rechnungs-Einrichtung ---------- */
const MAIL_KEY = 'phytops.standalone.mailsecret';
const getMailSecret = () => { try { return NS().getItem(MAIL_KEY) || ''; } catch (e) { return ''; } };
const emailOK = x => /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]{2,}$/.test(String(x || '').trim());
/* ---------- Leitweg-ID (Aufbau: Grobadressierung[-Feinadressierung]-Prüfziffer, Prüfziffer nach ISO 7064 MOD 97-10) ---------- */
const ibanOK = v => { const s = String(v || '').replace(/\s+/g, '').toUpperCase(); if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(s)) return false; const t = s.slice(4) + s.slice(0, 4); let r = 0; for (const ch of t) { const v2 = ch >= 'A' ? ch.charCodeAt(0) - 55 : +ch; r = (r * (v2 > 9 ? 100 : 10) + v2) % 97; } return r === 1; };
const lwPZ = base => { const t = (String(base).replace(/-/g, '') + '00').toUpperCase(); let r = 0; for (const ch of t) { const v = ch >= 'A' ? ch.charCodeAt(0) - 55 : +ch; r = (r * (v > 9 ? 100 : 10) + v) % 97; } return String(98 - r).padStart(2, '0'); };
function leitwegCheck(id) {
  const s = String(id || '').trim(); if (!s) return { ok: false, msg: 'Leer.' };
  const m = /^(\d{2,12})(?:-([A-Za-z0-9]{1,30}))?-(\d{2})$/.exec(s);
  if (!m) return { ok: false, msg: 'Format: Grobadressierung (2–12 Ziffern), optional „-“ + Feinadressierung (1–30 Zeichen A–Z/0–9), „-“ und 2-stellige Prüfziffer.' };
  const base = m[1] + (m[2] ? '-' + m[2] : ''), pz = lwPZ(base);
  return pz === m[3] ? { ok: true, msg: 'Gültig. Grob: ' + m[1] + (m[2] ? ' · Fein: ' + m[2] : '') + ' · Prüfziffer ' + m[3] + '.', grob: m[1], fein: m[2] || '' } : { ok: false, msg: 'Prüfziffer falsch: erwartet ' + pz + ', angegeben ' + m[3] + '.' };
}
function leitwegGen(grob, fein) {
  const g = String(grob || '').trim(), f = String(fein || '').trim();
  if (!/^\d{2,12}$/.test(g)) throw new Error('Grobadressierung: 2–12 Ziffern.'); if (f && !/^[A-Za-z0-9]{1,30}$/.test(f)) throw new Error('Feinadressierung: 1–30 Zeichen (A–Z, 0–9).');
  const base = g + (f ? '-' + f : ''); return base + '-' + lwPZ(base);
}
function saveMailCfg(f) {
  return tx(() => {
    need('admin.settings'); const o = { enabled: !!f.enabled, host: (f.host || '').trim(), port: Math.round(+f.port) || 587, security: ['starttls', 'ssl', 'none'].includes(f.security) ? f.security : 'starttls', user: (f.user || '').trim(), from: (f.from || '').trim(), fromName: (f.fromName || '').trim(), replyTo: (f.replyTo || '').trim(), bcc: (f.bcc || '').trim(), allowSelfSigned: !!f.allowSelfSigned };
    if (o.enabled) { if (!o.host) throw new Error('SMTP-Server fehlt.'); if (!emailOK(o.from)) throw new Error('Absenderadresse ungültig.'); if (o.port < 1 || o.port > 65535) throw new Error('Port ungültig.'); }
    if (o.replyTo && !emailOK(o.replyTo)) throw new Error('Antwortadresse ungültig.'); if (o.bcc && !o.bcc.split(/[;,]\s*/).every(emailOK)) throw new Error('BCC-Adresse ungültig.');
    if (f.pw) NS().setItem(MAIL_KEY, String(f.pw)); else if (f.clearPw) NS().removeItem(MAIL_KEY);
    const ch = []; Object.keys(o).forEach(k => { if (S.settings.mail[k] !== o[k]) ch.push({ f: 'Mail.' + k, old: fmtV(S.settings.mail[k]), new: fmtV(o[k]) }); });
    S.settings.mail = o; audit('Mailversand konfiguriert', 'System', 'Mail', (o.enabled ? 'aktiv ' : 'inaktiv ') + o.host + ':' + o.port + ' ' + o.security + (f.pw ? ' · Kennwort neu gesetzt' : ''), ch);
  });
}
function saveEinvCfg(f) {
  return tx(() => {
    need('admin.settings'); const e = S.settings.einv, o = {}; Object.keys(defEinv()).forEach(k => { o[k] = typeof defEinv()[k] === 'boolean' ? !!f[k] : String(f[k] != null ? f[k] : e[k]).trim(); });
    if (o.enabled) { if (!o.contactName || !o.contactPhone || !emailOK(o.contactEmail)) throw new Error('Verkäufer-Kontakt (Name, Telefon, E-Mail) ist für XRechnung Pflicht (BR-DE-2/5/6).'); if (!o.endpointId) throw new Error('Elektronische Adresse des Verkäufers (BT-34) fehlt.'); }
    const ch = []; Object.keys(o).forEach(k => { if (e[k] !== o[k]) ch.push({ f: 'E-Rechnung.' + k, old: fmtV(e[k]), new: fmtV(o[k]) }); });
    S.settings.einv = o; audit('E-Rechnung-Einrichtung geändert', 'System', 'E-Rechnung', (o.enabled ? 'aktiv' : 'inaktiv') + ' · ' + ch.length + ' Änderung(en)', ch);
  });
}
/* Postausgang (ohne Inhalt/Anhänge) + Revisionsspur */
function logMail(m) {
  return tx(() => { const id = uid('ml'); S.mails.push({ id, at: new Date().toISOString(), by: CUR, to: m.to, subject: m.subject, docNo: m.docNo || '', attachments: m.attachments || [], status: m.status, error: m.error || '', mode: m.mode || '' }); audit('Mail ' + m.status, 'Mail', m.docNo || m.subject, m.to + ' · ' + (m.attachments || []).join(', ') + (m.error ? ' · ' + m.error : '')); return id; });
}
function recordEinv(siId, r) {
  return tx(() => { need('si.einvoice'); const si = S.si.find(x => x.id === siId) || g('cn', siId); (si.einv = si.einv || []).push(Object.assign({ at: new Date().toISOString(), by: CUR }, r)); audit('E-Rechnung ' + r.action, 'Ausgangsrechnung', si.no, r.formatName + ' · ' + r.files.join(', ') + (r.to ? ' · an ' + r.to : '')); });
}
function getAI() { try { return Object.assign({ enabled: false, model: 'claude-sonnet-5-5', key: '' }, JSON.parse(NS().getItem(AI_KEY) || '{}')); } catch (e) { return { enabled: false, model: 'claude-sonnet-5-5', key: '' }; } }
function saveAI(f) { need('admin.settings'); const o = { enabled: !!f.enabled, model: (f.model || 'claude-sonnet-5-5').trim(), key: (f.key || '').trim() }; NS().setItem(AI_KEY, JSON.stringify(o)); tx(() => audit('KI-Assistent konfiguriert', 'System', 'KI', (o.enabled ? 'aktiv' : 'inaktiv') + ' · Modell ' + o.model + ' · Schlüssel ' + (o.key ? 'hinterlegt' : 'leer'))); }
/* Protokolleintrag aus der Oberfläche (Druck, Export, Prüfung …) – im Serverbetrieb wird er auf dem Server geschrieben */
function logEvent(action, objType, objId, details) { return tx(() => { if (!me()) throw new Error('Nicht angemeldet.'); audit(String(action).slice(0, 80), String(objType).slice(0, 60), String(objId || '').slice(0, 120), String(details || '').slice(0, 400)); }); }
function setArchiveMode(m) { return tx(() => { need('admin.settings'); S.settings.archiveMode = m === 'done' ? 'done' : 'posted'; audit('Einstellung geändert', 'System', 'Archiv', 'Archivregel: ' + S.settings.archiveMode); }); }
function exportJSON() { need('admin.data'); tx(() => audit('Datensicherung exportiert', 'System', 'Backup', S.audit.length + ' Audit-Einträge')); return JSON.stringify(S); }
function importJSON(text) {
  return tx(() => {
    need('admin.data'); let d; try { d = JSON.parse(text); } catch (e) { throw new Error('Datei ist kein gültiges Backup.'); }
    if (!d || d.v !== 1 || !Array.isArray(d.audit) || !Array.isArray(d.users) || !Array.isArray(d.roles) || !d.settings) throw new Error('Backup-Format nicht erkannt.');
    const my = me().login; S = d; migrate(); if (!S.users.some(u => u.login === my && u.active)) { CUR = null; sess.set(null); } else CUR = S.users.find(u => u.login === my).id;
    const chk = verifyAudit(); audit('Backup importiert', 'System', 'Backup', 'Audit-Kette ' + (chk.ok ? 'intakt' : 'NICHT intakt ab #' + chk.seq), null, CUR ? undefined : { id: '-', name: '(System)', roleId: '-' });
  });
}
const TESTDATA = () => typeof window === 'undefined' || !!window.__TESTDATA; /* nur für automatische Tests */
function resetAll(demo) {
  need('admin.data'); demo = !!demo && TESTDATA(); const who = me().login; S = blank(demo); CUR = 'u_admin'; sess.set({ uid: 'u_admin', ts: Date.now() });
  audit('System zurückgesetzt', 'System', 'Reset', demo ? 'mit Demo-Daten' : 'leer (nur Administrator)', null, { id: 'u_admin', login: who, name: 'Administrator', roleId: 'admin' }); save();
  if (demo) seedDemo(); CUR = 'u_admin'; sess.set({ uid: 'u_admin', ts: Date.now() }); save();
}

/* Testdaten löschen: Bewegungs- und Stammdaten (Artikel, Partner, Belege, Chargen, Buchungen, Audit Trail, Dokumente …) werden entfernt.
   Erhalten bleiben die Einrichtung: Benutzer, Rollen, Einstellungen, Stammdatentabellen, Kostenstellen, Webhooks und (optional) Lagerorte/-plätze.
   Nummernkreise beginnen wieder bei 1. Vorher wird eine Kopie des Datenstands gesichert (Schlüssel *.vor-leeren). */
function clearData(opts) {
  need('admin.data'); opts = opts || {}; const old = S, me_ = me(), cnt = { items: old.items.length, partners: old.partners.length, batches: old.batches.length, gl: old.gl.length, audit: old.audit.length };
  const shas = (old.dms || []).map(d => ({ sha: d.sha, id: d.id })); let saved = true;
  try { NS().setItem(STORE_KEY + '.vor-leeren', JSON.stringify(old)); } catch (e) { saved = false; }
  const fresh = blank0(false);
  fresh.procScn = old.procScn || []; fresh.users = old.users; fresh.roles = old.roles; fresh.settings = old.settings; fresh.settings.demoMode = false;
  if (!opts.dropLocations) { fresh.locations = old.locations; fresh.bins = old.bins; } else { fresh.settings.locMap = { recv: '', release: '', block: '' }; }
  ['costCenters', 'hooks'].forEach(k => { if (old[k]) fresh[k] = old[k]; }); MD_ORDER.forEach(k => { fresh[k] = old[k] || []; });
  fresh.meta = { seq: old.meta.seq, cnt: {}, created: old.meta.created, mdSeeded: old.meta.mdSeeded, mdSeedVer: old.meta.mdSeedVer, appVer: old.meta.appVer, clearedAt: new Date().toISOString() };
  S = fresh; migrate();
  audit('Testdaten gelöscht', 'System', 'Leeren', 'Artikel ' + cnt.items + ', Partner ' + cnt.partners + ', Chargen ' + cnt.batches + ', Sachposten ' + cnt.gl + ', Audit-Einträge ' + cnt.audit + ' entfernt; Einrichtung (Benutzer, Rollen, Einstellungen, Tabellen' + (opts.dropLocations ? '' : ', Lagerorte') + ') behalten' + (saved ? '; Sicherung des Vorstands angelegt' : '; Sicherung nicht möglich'), null, { id: me_.id, login: me_.login, name: me_.name, roleId: me_.roleId });
  save(); return { cnt, shas, saved };
}

/* ---------- Auswertungen & Kontrollen ---------- */
function balances() { const m = {}; ACCOUNTS.forEach(a => m[a[0]] = { d: 0, c: 0 }); S.gl.forEach(x => { const e = m[x.acc] || (m[x.acc] = { d: 0, c: 0 }); e.d = r2(e.d + x.d); e.c = r2(e.c + x.c); }); return m; }
function accBal(acc, bal) { const b = (bal || balances())[acc] || { d: 0, c: 0 }, t = (accOf(acc) || ['', '', 'A'])[2]; return r2(t === 'A' || t === 'X' ? b.d - b.c : b.c - b.d); }
function openItems(kind) { return (kind === 'K' ? S.pi : S.si).filter(d => d.status === 'Gebucht' && r2(d.gross - d.paid) > 0.004); }
function stockValue() { return r2(S.batches.reduce((a, b) => a + b.value, 0)); }
function integrity() {
  const bal = balances(), td = r2(S.gl.reduce((a, x) => a + x.d, 0)), tc = r2(S.gl.reduce((a, x) => a + x.c, 0)), sv = stockValue();
  const inv = r2(invAccs().reduce((a, k) => a + accBal(k, bal), 0)), ar = r2(openItems('D').reduce((a, d) => a + d.gross - d.paid, 0)), ap = r2(openItems('K').reduce((a, d) => a + d.gross - d.paid, 0));
  const au = verifyAudit();
  return [
    { n: 'Sachposten: Soll = Haben', ok: td === tc, v: td.toFixed(2) + ' / ' + tc.toFixed(2) },
    { n: 'Lagerbestand (Chargenwert) = Bestandskonten ' + invAccs().join('/'), ok: Math.abs(sv - inv) < 0.005, v: sv.toFixed(2) + ' / ' + inv.toFixed(2) },
    { n: 'Lagerortbestand = Chargenbestand (Mengen je Lagerposition)', ok: S.batches.every(b => Math.abs(r3(posOf(b).reduce((a, p) => a + p.qty, 0)) - b.qty) < 1e-6), v: S.batches.filter(b => Math.abs(r3(posOf(b).reduce((a, p) => a + p.qty, 0)) - b.qty) >= 1e-6).length + ' Abweichung(en)' },
    { n: 'Artikelposten je Lagerposition = Lagerplatzbestand', ok: locIleOK(), v: locIleOK() ? S.locations.length + ' Lagerorte' : 'Abweichung' },
    { n: 'Debitoren-Offene-Posten (abzgl. offene Gutschriftsguthaben) = Konto ' + mx('ar'), ok: Math.abs(ar - cnOpenBalance('D') - accBal(mx('ar'), bal)) < 0.005, v: (ar - cnOpenBalance('D')).toFixed(2) + ' / ' + accBal(mx('ar'), bal).toFixed(2) },
    { n: 'Kreditoren-Offene-Posten (abzgl. offene Gutschriftsguthaben) = Konto ' + mx('ap'), ok: Math.abs(ap - cnOpenBalance('K') - accBal(mx('ap'), bal)) < 0.005, v: (ap - cnOpenBalance('K')).toFixed(2) + ' / ' + accBal(mx('ap'), bal).toFixed(2) },
    { n: 'Audit-Trail-Hashkette unversehrt', ok: au.ok, v: au.ok ? au.n + ' Einträge' : 'Bruch bei #' + au.seq }
  ];
}
function locIleOK() {
  const m = {}; S.ile.forEach(e => { const k = e.batchId + '|' + (e.locId || '') + '|' + (e.binId || ''); m[k] = r3((m[k] || 0) + e.qty); });
  const p = {}; S.batches.forEach(b => posOf(b).forEach(x => { const k = b.id + '|' + x.loc + '|' + (x.bin || ''); p[k] = r3((p[k] || 0) + x.qty); }));
  return Object.keys(m).every(k => Math.abs(m[k] - (p[k] || 0)) < 1e-6) && Object.keys(p).every(k => Math.abs(p[k] - (m[k] || 0)) < 1e-6);
}
function aging(kind) {
  const t = today(); return openItems(kind).map(d => { const open = r2(d.gross - d.paid), od = daysBetween(d.due, t); return { doc: d, open, overdue: od, bucket: od <= 0 ? 'nicht fällig' : od <= 30 ? '1–30 Tage' : od <= 60 ? '31–60 Tage' : '> 60 Tage' }; });
}
function pending() {
  return { partners: S.partners.filter(p => p.status === 'Zur Freigabe'), po: S.po.filter(p => p.status === 'Zur Freigabe'), pi: S.pi.filter(p => p.status === 'Zur Freigabe'), so: S.so.filter(p => p.status === 'Zur Freigabe'), mo: S.mo.filter(p => p.status === 'Zur Freigabe'), batches: S.batches.filter(b => b.status === 'Quarantäne' && b.qty > 0) };
}
/* Aufgabenliste: was ist als Nächstes zu tun – abhängig von Rechten des angemeldeten Benutzers */
function tasks() {
  const T = [], add = (perm, page, text, id, kind) => { if (can(perm)) T.push({ page, text, id, kind }); };
  S.partners.filter(p => p.status === 'Entwurf').forEach(p => add('partner.edit', p.kind === 'D' ? 'customers' : 'vendors', (p.kind === 'D' ? 'Kunde ' : 'Lieferant ') + p.no + ' zur Qualifizierung einreichen', p.id, 'partner'));
  S.partners.filter(p => p.status === 'Zur Freigabe').forEach(p => add('partner.approve', p.kind === 'D' ? 'customers' : 'vendors', (p.kind === 'D' ? 'Kunde ' : 'Lieferant ') + p.no + ' qualifizieren', p.id, 'partner'));
  S.po.forEach(p => { if (p.status === 'Entwurf') add('po.edit', 'po', 'Bestellung ' + p.no + ' einreichen', p.id, 'po'); if (p.status === 'Zur Freigabe') add('po.approve', 'po', 'Bestellung ' + p.no + ' freigeben', p.id, 'po'); if (p.status === 'Freigegeben' && ['Bestellt', 'Teilgeliefert'].includes(poProgress(p))) add('gr.post', 'gr', 'Wareneingang buchen zu ' + p.no, p.id, 'grnew'); });
  S.batches.filter(b => b.status === 'Quarantäne' && b.qty > 0).forEach(b => add('batch.qc', 'batches', 'Charge ' + b.no + ' prüfen und freigeben/sperren', b.id, 'batch'));
  S.po.filter(p => p.status === 'Freigegeben' && p.lines.some(l => l.recv > l.inv + 1e-9)).forEach(p => add('pi.post', 'pi', 'Eingangsrechnung erfassen zu ' + p.no + ' (Ware geliefert, nicht berechnet)', p.id, 'pinew'));
  S.pi.filter(p => p.status === 'Zur Freigabe').forEach(p => add('pi.approve', 'pi', 'Rechnungsabweichung ' + p.no + ' freigeben', p.id, 'pi'));
  aging('K').forEach(a => { if (a.overdue >= -7) add('pay.out', 'ap', 'Zahlung fällig: ' + a.doc.no + ' (' + a.open.toFixed(2) + ' EUR, fällig ' + a.doc.due + ')', a.doc.id, 'pay'); });
  S.mo.forEach(m => { if (m.status === 'Entwurf') add('mo.edit', 'mo', 'Fertigungsauftrag ' + m.no + ' zur QS-Freigabe einreichen', m.id, 'mo'); if (m.status === 'Zur Freigabe') add('mo.release', 'mo', 'Fertigungsauftrag ' + m.no + ' freigeben', m.id, 'mo'); if (m.status === 'Freigegeben') add('mo.complete', 'mo', 'Fertigungsauftrag ' + m.no + ' rückmelden', m.id, 'mo'); });
  S.so.forEach(s => { if (s.status === 'Entwurf') add('so.edit', 'so', 'Auftrag ' + s.no + ' einreichen', s.id, 'so'); if (s.status === 'Zur Freigabe') add('so.approve', 'so', 'Auftrag ' + s.no + ' (Kreditlimit) freigeben', s.id, 'so'); if (s.status === 'Freigegeben' && ['Offen', 'Teilgeliefert'].includes(soProgress(s))) add('dn.post', 'dn', 'Lieferschein erstellen zu ' + s.no, s.id, 'dnnew'); if (s.status === 'Freigegeben' && s.lines.some(l => l.del > l.inv + 1e-9)) add('si.post', 'si', 'Rechnung erstellen zu ' + s.no + ' (geliefert, nicht berechnet)', s.id, 'sinew'); });
  aging('D').forEach(a => add('pay.in', 'ar', 'Zahlungseingang prüfen: ' + a.doc.no + ' (' + a.open.toFixed(2) + ' EUR' + (a.overdue > 0 ? ', ' + a.overdue + ' Tage überfällig' : '') + ')', a.doc.id, 'pay'));
  const warn = today(); S.batches.filter(b => b.qty > 0 && b.status === 'Freigegeben' && b.expiry && daysBetween(warn, b.expiry) <= S.settings.expiryWarn && !isExpired(b)).forEach(b => add('view.lager', 'batches', 'Charge ' + b.no + ' läuft in ' + daysBetween(warn, b.expiry) + ' Tagen ab', b.id, 'batch'));
  S.partners.filter(p => p.status === 'Freigegeben' && !p.erlaubnis).forEach(p => add('partner.edit', p.kind === 'D' ? 'customers' : 'vendors', 'Erlaubnisnummer nachtragen (optional, nicht blockierend): ' + p.no + ' ' + p.name, p.id, 'partner'));
  S.users.filter(u => u.locked).forEach(u => add('admin.users', 'admin', 'Benutzer ' + u.login + ' ist gesperrt – entsperren?', u.id, 'user'));
  return T;
}

/* ---------- Demo-Daten (komplette Prozesskette in verschiedenen Zuständen) ---------- */
function seedDemo() { /* nur Testdaten für die automatischen Tests – wird von der App nie aufgerufen */
  const D = o => addDays(today(), o), P = DEMO_PW;
  S.locations.push({ id: 'loc_hl', no: 'HL', name: 'Hauptlager', type: 'Lager', avail: true, useBins: false, defBin: '', active: true }, { id: 'loc_ql', no: 'QL', name: 'Quarantänelager', type: 'Quarantäne', avail: false, useBins: false, defBin: '', active: true }, { id: 'loc_sl', no: 'SL', name: 'Sperrlager', type: 'Gesperrt', avail: false, useBins: false, defBin: '', active: true });
  S.settings.locMap = { recv: 'loc_ql', release: 'loc_hl', block: 'loc_sl' };
  as('u_ek', () => {
    saveItem({ no: 'A-1001', name: 'Cannabisblüten THC 22 / CBD <1 „Aurora Haze“ (Bulk)', type: 'Rohware', uom: 'g', sorte: 'Aurora Haze', thc: 22, cbd: 0.5, reg: true, vat: 19, stdCost: 2.8, price: 5.2 });
    saveItem({ no: 'A-1002', name: 'Cannabisblüten THC 18 / CBD 1 „Lusa Gold“ (Bulk)', type: 'Rohware', uom: 'g', sorte: 'Lusa Gold', thc: 18, cbd: 1, reg: true, vat: 19, stdCost: 2.4, price: 4.8 });
    saveItem({ no: 'A-1101', name: 'Dosierdose 10 g (Packmittel)', type: 'Verpackung', uom: 'Stk', vat: 19, stdCost: 0.45 });
    saveItem({ no: 'A-1102', name: 'Etikett & Packungsbeilage (Set)', type: 'Verpackung', uom: 'Stk', vat: 19, stdCost: 0.08 });
    const i1 = S.items.find(i => i.no === 'A-1001').id, i3 = S.items.find(i => i.no === 'A-1101').id, i4 = S.items.find(i => i.no === 'A-1102').id;
    saveItem({ no: 'A-2001', name: 'Aurora Haze 10 g Dose (Fertigerzeugnis)', type: 'Fertigerzeugnis', uom: 'Stk', sorte: 'Aurora Haze', thc: 22, cbd: 0.5, reg: true, vat: 19, price: 59, prodCost: 0.6, bom: [{ itemId: i1, qty: 10 }, { itemId: i3, qty: 1 }, { itemId: i4, qty: 1 }] });
    saveItem({ no: 'A-3001', name: 'Lusa Gold 5 g Dose (Handelsware, fertig verpackt)', type: 'Handelsware', uom: 'Stk', sorte: 'Lusa Gold', thc: 18, cbd: 1, reg: true, vat: 19, stdCost: 14.5, price: 29 });
    savePartner({ kind: 'K', name: 'Canopy Medical Supply Inc.', street: '1 Harbour Rd', zip: 'M5V 2T6', city: 'Toronto', country: 'CA', contact: 'Sales Desk', email: 'sales@canopy-medical.example', terms: 30, erlaubnis: '', erlaubnisBis: '' });
    savePartner({ kind: 'K', name: 'Flora Lusitana Cannabis Lda.', street: 'Rua das Flores 12', zip: '1200-195', city: 'Lissabon', country: 'PT', email: 'export@flora-lusitana.example', terms: 21 });
    savePartner({ kind: 'K', name: 'PackPharma GmbH', street: 'Industrieweg 5', zip: '41460', city: 'Neuss', country: 'DE', email: 'info@packpharma.example', terms: 14 });
  });
  as('u_vt', () => {
    savePartner({ kind: 'D', name: 'Apotheke am Dom', street: 'Domplatz 3', zip: '50667', city: 'Köln', country: 'DE', terms: 14, creditLimit: 50000, erlaubnis: '' });
    savePartner({ kind: 'D', name: 'Rhein-Apotheke Düsseldorf', street: 'Rheinufer 20', zip: '40213', city: 'Düsseldorf', country: 'DE', terms: 14, creditLimit: 40000 });
    savePartner({ kind: 'D', name: 'Pharmagroßhandel Nord GmbH', street: 'Hafenstraße 8', zip: '20457', city: 'Hamburg', country: 'DE', terms: 30, creditLimit: 150000 });
  });
  S.partners.filter(p => p.kind === 'K').forEach(p => as('u_ek', () => submitPartner(p.id)));
  S.partners.filter(p => p.kind === 'D').forEach(p => as('u_vt', () => submitPartner(p.id)));
  S.partners.forEach(p => as('u_qs', () => decidePartner(p.id, 'ok', 'Qualifizierung abgeschlossen (Demo)', P)));
  as('u_fb', () => postManual({ date: D(-60), text: 'Kapitaleinlage Gründung', lines: [{ acc: '1200', d: 500000 }, { acc: '0800', c: 500000 }] }));
  const it = n => S.items.find(i => i.no === n), pt = n => S.partners.find(p => p.name.startsWith(n));
  // PO1 Canopy (über Limit → Freigabe durch Leitung)
  let po1; as('u_ek', () => { po1 = savePO({ vendorId: pt('Canopy').id, date: D(-45), lines: [{ itemId: it('A-1001').id, qty: 40000, price: 2.8 }] }); submitPO(po1); });
  as('u_gl', () => decidePO(po1, 'ok', 'Freigabe nach Preisprüfung', P));
  let gr1; as('u_lg', () => { const po = g('po', po1); gr1 = postGR({ poId: po1, date: D(-35), deliveryNote: 'CAN-DN-77412', importRef: '', sealOk: true, tempOk: true, lines: [{ poLineId: po.lines[0].id, qty: 25000, vendorLot: 'CAN-2611-A', expiry: D(540), thc: 22.4, cbd: 0.4 }] }); });
  const b1 = g('gr', gr1).lines[0].batchId; as('u_qs', () => qcDecide(b1, { decision: 'Freigegeben', coa: 'CoA-CAN-2611-A', thc: 22.1, cbd: 0.4, checks: { c1: 1, c2: 1, c3: 1, c4: 1 }, comment: 'Alle Prüfpunkte i. O.', sig: P }));
  let pi1; as('u_fb', () => { const po = g('po', po1); pi1 = savePI({ vendorId: pt('Canopy').id, vendorInvNo: 'INV-88231', date: D(-30), freight: 850, lines: [{ poId: po1, poLineId: po.lines[0].id, qty: 25000, price: 2.8 }] }); payDoc('K', pi1, g('pi', pi1).gross, D(-5), 'Überweisung'); });
  // PO2 Flora (unter Limit) – Charge bleibt in Quarantäne
  let po2; as('u_ek', () => { po2 = savePO({ vendorId: pt('Flora').id, date: D(-10), lines: [{ itemId: it('A-1002').id, qty: 10000, price: 2.4 }] }); submitPO(po2); });
  as('u_lg', () => { const po = g('po', po2); postGR({ poId: po2, date: D(-3), deliveryNote: 'FL-LS-2209', importRef: 'ZOLL-PT-4471', sealOk: true, tempOk: true, lines: [{ poLineId: po.lines[0].id, qty: 10000, vendorLot: 'FLU-0458', expiry: D(600), thc: 18.3, cbd: 1.1 }] }); });
  // PO3 Packmittel
  let po3; as('u_ek', () => { po3 = savePO({ vendorId: pt('PackPharma').id, date: D(-20), lines: [{ itemId: it('A-1101').id, qty: 5000, price: 0.45 }, { itemId: it('A-1102').id, qty: 5000, price: 0.08 }] }); submitPO(po3); });
  let gr3; as('u_lg', () => { const po = g('po', po3); gr3 = postGR({ poId: po3, date: D(-14), deliveryNote: 'PP-1188', sealOk: true, tempOk: true, lines: po.lines.map((l, i) => ({ poLineId: l.id, qty: l.qty, vendorLot: 'PP-L' + (i + 1), expiry: D(900) })) }); });
  g('gr', gr3).lines.forEach(l => as('u_qs', () => qcDecide(l.batchId, { decision: 'Freigegeben', coa: 'PP-CoC', checks: { c1: 1 }, comment: 'Sichtprüfung/Konformität i. O.', sig: P })));
  as('u_fb', () => { const po = g('po', po3); savePI({ vendorId: pt('PackPharma').id, vendorInvNo: 'PP-RE-5531', date: D(-12), lines: po.lines.map(l => ({ poId: po3, poLineId: l.id, qty: l.qty, price: l.price })) }); });
  // PO4: wartet auf Freigabe
  as('u_ek', () => { const p4 = savePO({ vendorId: pt('Flora').id, date: D(-1), lines: [{ itemId: it('A-1002').id, qty: 30000, price: 2.4 }] }); submitPO(p4); });
  // Fertigung
  let mo1; as('u_lg', () => { mo1 = saveMO({ itemId: it('A-2001').id, qty: 1000, date: D(-9) }); submitMO(mo1); }); as('u_qs', () => decideMO(mo1, 'ok', 'Herstellanweisung geprüft', P));
  as('u_lg', () => { const m = g('mo', mo1); const cons = []; m.comp.forEach(c => allocFEFO(c.itemId, c.qty).alloc.forEach(a => cons.push(a))); completeMO({ id: mo1, outQty: 996, date: D(-7), expiry: D(520), cons }); });
  const ob = g('mo', mo1).result.batchId; as('u_qs', () => qcDecide(ob, { decision: 'Freigegeben', coa: 'CoA-FA-00001', thc: 22, cbd: 0.5, checks: { c1: 1, c2: 1, c3: 1, c4: 1 }, comment: 'Fertigware konform', sig: P }));
  // Verkauf
  const c1 = pt('Apotheke am Dom'), c2 = pt('Rhein-Apotheke'); let so1, so2;
  as('u_vt', () => { so1 = saveSO({ customerId: c1.id, date: D(-6), custRef: 'Best. 2026-118', lines: [{ itemId: it('A-2001').id, qty: 300, price: 59 }] }); submitSO(so1); });
  let dn1; as('u_lg', () => { const so = g('so', so1); dn1 = postDN({ soId: so1, date: D(-4), carrier: 'Kurierdienst (temperaturgeführt)', lines: [{ soLineId: so.lines[0].id, allocs: allocFEFO(it('A-2001').id, 300).alloc }] }); });
  as('u_fb', () => { const so = g('so', so1); postSI({ soId: so1, date: D(-4), lines: [{ soLineId: so.lines[0].id, qty: 300 }] }); });
  as('u_vt', () => { so2 = saveSO({ customerId: c2.id, date: D(-2), lines: [{ itemId: it('A-2001').id, qty: 650, price: 59 }] }); submitSO(so2); });
  /* Lagerplätze im Hauptlager (optional) und eine Beispiel-Umlagerung */
  as('u_lg', () => {
    saveBinSeries({ locId: 'loc_hl', prefix: 'A-', from: 1, to: 6, width: 2 }); saveBinSeries({ locId: 'loc_hl', prefix: 'B-', from: 1, to: 4, width: 2 });
    const bs = S.batches.filter(b => b.status === 'Freigegeben' && b.qty >= 100 && posOf(b).length === 1 && posOf(b)[0].loc === 'loc_hl'); const b = bs[bs.length - 1];
    if (b) postTransfer({ date: D(-1), reason: 'Einlagerung auf Regalplatz', lines: [{ batchId: b.id, qty: Math.floor(b.qty / 2), fromLoc: 'loc_hl', fromBin: '', toLoc: 'loc_hl', toBin: S.bins.find(x => x.no === 'A-01').id }] });
  });
  save();
}

/* ---------- Start ---------- */
function loadState(opts) {
  let first = false;
  try { const t = NS().getItem(STORE_KEY); if (t) S = JSON.parse(t); } catch (e) { S = null; }
  if (!S || !S.v) { const demo = !!(opts && opts.demo); S = blank(demo); first = true; audit('System initialisiert', 'System', 'Init', demo ? 'Testdaten' : 'leer (keine Beispieldaten)', null, { id: 'u_admin', login: 'admin', name: 'System', roleId: 'admin' }); save(); if (demo) seedDemo(); CUR = null; sess.set(null); save(); }
  if (!first && S && S.meta && S.meta.appVer !== APP_VERSION) { /* Programm wurde aktualisiert: Sicherung des Vorgängerstands, danach Migration */
    const prev = S.meta.appVer || 'älter als 1.8.0';
    try { const raw = NS().getItem(STORE_KEY); if (raw) NS().setItem(STORE_KEY + '.vor-update', raw); S.meta.preUpdate = { from: prev, at: new Date().toISOString() }; } catch (e) { S.meta.preUpdate = { from: prev, at: new Date().toISOString(), failed: true }; }
    migrate(); S.meta.appVer = APP_VERSION; audit('Programmversion aktualisiert', 'System', APP_VERSION, 'von ' + prev + ' auf ' + APP_VERSION + (S.meta.preUpdate.failed ? ' (Sicherung des Vorgängerstands nicht möglich)' : ' (Sicherung des Vorgängerstands angelegt)'), null, { id: 'u_admin', login: 'system', name: 'System', roleId: 'admin' }); save(); return first;
  }
  migrate(); if (S.meta && !S.meta.appVer) S.meta.appVer = APP_VERSION; return first;
}
if (typeof module !== 'undefined') module.exports = { };

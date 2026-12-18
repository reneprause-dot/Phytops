'use strict';
/* Phytops ERP – Rapid-Start-Dienste: Stapelimport und -export von Stamm- und Bestandsdaten (CSV und Excel .xlsx).
   Logik ohne Oberfläche (läuft auch in den Node-Tests). Jeder Import läuft zuerst als Trockenlauf (Vorschau mit Zeilenmeldungen),
   wird erst nach Bestätigung gebucht und ist atomar: bei einem Fehler wird nichts übernommen. */

const RS_BOOL = { ja: true, j: true, yes: true, y: true, true: true, '1': true, x: true, wahr: true, nein: false, n: false, no: false, false: false, '0': false, falsch: false };
const RS_STATUS = ['Quarantäne', 'Freigegeben', 'Gesperrt'];
const RC = (k, h, o) => Object.assign({ k, h, t: 'str', req: false, d: '' }, o || {});
const PARTNER_COLS = [RC('no', 'Nummer', { d: 'leer = neu mit automatischer Nummer; vorhandene Nummer = ändern' }), RC('name', 'Name', { req: true }), RC('street', 'Straße'), RC('zip', 'PLZ'), RC('city', 'Ort'), RC('country', 'Land', { d: 'ISO-Code, z. B. DE' }), RC('contact', 'Ansprechpartner'), RC('email', 'E-Mail'), RC('phone', 'Telefon'), RC('vatId', 'USt-IdNr.'), RC('taxNo', 'Steuernummer'), RC('regNo', 'Handelsregister'),
  RC('erlaubnisArt', 'Erlaubnisart', { d: 'z. B. BtM-Erlaubnis (optional)' }), RC('erlaubnis', 'Erlaubnisnummer', { d: 'optional' }), RC('erlaubnisBis', 'Erlaubnis gültig bis', { t: 'date' }), RC('terms', 'Zahlungsziel (Tage)', { t: 'num' }),
  RC('iban', 'IBAN'), RC('bic', 'BIC'), RC('buyerRef', 'Leitweg-ID / Käuferreferenz'), RC('einvFormat', 'E-Rechnung Format'), RC('einvTransport', 'E-Rechnung Übertragung'), RC('einvEmail', 'E-Rechnung E-Mail'), RC('endpointScheme', 'Endpunkt-Schema', { d: 'Code aus Tabelle Adress-Schemata, z. B. EM, 0204' }), RC('endpointId', 'Endpunkt-ID'),
  RC('name2', 'Name 2'), RC('street2', 'Adresszusatz'), RC('region', 'Region'), RC('mobile', 'Mobil'), RC('web', 'Webseite'), RC('payTerm', 'Zahlungsbedingung', { d: 'Code aus Tabelle Zahlungsbedingungen' }), RC('payMeans', 'Zahlungsform', { d: 'Code aus Tabelle Zahlungsformen' }), RC('shipTerms', 'Lieferbedingung', { d: 'Incoterm-Code' }), RC('shipMethod', 'Versandart')];
const RS = {
  items: { label: 'Artikel', perm: 'item.edit', key: 'no', cols: [RC('no', 'Artikel-Nr.', { d: 'leer = neu mit automatischer Nummer; vorhandene Nummer = ändern' }), RC('name', 'Bezeichnung', { req: true }), RC('type', 'Typ', { t: 'enum', en: TYPES, req: true }), RC('uom', 'ME', { d: 'Mengeneinheit, z. B. g, Stk' }), RC('sorte', 'Sorte'), RC('thc', 'THC %', { t: 'num' }), RC('cbd', 'CBD %', { t: 'num' }),
    RC('reg', 'Betäubungsmittel/erlaubnispflichtig', { t: 'bool', d: 'Ja/Nein' }), RC('vat', 'USt %', { t: 'num' }), RC('stdCost', 'Standardkosten', { t: 'num' }), RC('price', 'Verkaufspreis', { t: 'num' }), RC('prodCost', 'Fertigungskosten', { t: 'num' }), RC('blocked', 'Gesperrt', { t: 'bool' }), RC('bom', 'Stückliste', { d: 'nur Fertigerzeugnis: Artikel-Nr.:Menge;Artikel-Nr.:Menge' }),
    RC('name2', 'Bezeichnung 2'), RC('cat', 'Artikelkategorie', { d: 'Code aus Tabelle Artikelkategorien' }), RC('gtin', 'GTIN/EAN'), RC('vatGroup', 'MwSt.-Produktbuchungsgruppe', { d: 'Code aus Tabelle; bestimmt den Steuersatz' }), RC('postGroup', 'Lagerbuchungsgruppe'), RC('hsCode', 'Zolltarifnummer'), RC('origin', 'Ursprungsland', { d: 'ISO-Code' }), RC('strain', 'Sorte (Code)', { d: 'Code aus Tabelle Sorten' }), RC('form', 'Darreichungsform (Code)'), RC('pzn', 'PZN'),
    RC('thcMin', 'Spez. THC % von', { t: 'num' }), RC('thcMax', 'Spez. THC % bis', { t: 'num' }), RC('cbdMin', 'Spez. CBD % von', { t: 'num' }), RC('cbdMax', 'Spez. CBD % bis', { t: 'num' }), RC('reorder', 'Meldebestand', { t: 'num' }), RC('safety', 'Sicherheitsbestand', { t: 'num' }), RC('maxStock', 'Maximalbestand', { t: 'num' }), RC('leadDays', 'Wiederbeschaffung (Tage)', { t: 'num' }), RC('btmStatus', 'BtM-/Rechtsstatus')] },
  vendors: { label: 'Lieferanten (Kreditoren)', perm: 'partner.edit', key: 'no', kind: 'K', cols: PARTNER_COLS },
  customers: { label: 'Kunden (Debitoren)', perm: 'partner.edit', key: 'no', kind: 'D', cols: PARTNER_COLS.concat([RC('creditLimit', 'Kreditlimit', { t: 'num' })]) },
  locations: { label: 'Lagerorte', perm: 'loc.edit', key: 'no', keyReq: ['no'], cols: [RC('no', 'Lagerort', { req: true, d: 'Kürzel, z. B. HL, KL1' }), RC('name', 'Bezeichnung', { req: true }), RC('type', 'Typ', { t: 'enum', en: LOC_TYPES, req: true }), RC('avail', 'Lieferfähig', { t: 'bool', d: 'nur Typ Lager/Versand' }), RC('useBins', 'Mit Lagerplätzen', { t: 'bool' }), RC('active', 'Aktiv', { t: 'bool' })] },
  bins: { label: 'Lagerplätze', perm: 'loc.edit', key: 'locNo+no', keyReq: ['locNo', 'no'], cols: [RC('locNo', 'Lagerort', { req: true }), RC('no', 'Lagerplatz', { req: true, d: 'z. B. A-01-02' }), RC('name', 'Bezeichnung'), RC('active', 'Aktiv', { t: 'bool' })] },
  opening: { label: 'Anfangsbestand (Chargen mit Lagerort)', perm: 'gl.manual', key: '', opening: true, cols: [RC('itemNo', 'Artikel-Nr.', { req: true }), RC('vendorLot', 'Herstellercharge', { req: true }), RC('batchNo', 'Chargennummer', { d: 'leer = automatisch vergeben' }), RC('qty', 'Menge', { t: 'num', req: true }), RC('value', 'Gesamtwert', { t: 'num', d: 'Einstandswert der Menge in EUR (oder Einstand je ME)' }), RC('unitCost', 'Einstand je ME', { t: 'num' }),
    RC('expiry', 'Verfallsdatum', { t: 'date', req: true }), RC('status', 'Status', { t: 'enum', en: RS_STATUS, d: 'leer = Quarantäne. Freigegeben/Gesperrt nur mit Recht „Chargen prüfen“' }), RC('locNo', 'Lagerort', { d: 'leer = Standardlagerort nach Status' }), RC('binNo', 'Lagerplatz'), RC('origin', 'Herkunftsland'), RC('date', 'Eingangsdatum', { t: 'date' }),
    RC('thc', 'THC % (Prüfergebnis)', { t: 'num' }), RC('cbd', 'CBD % (Prüfergebnis)', { t: 'num' }), RC('coa', 'CoA-Nr.')] }
};
const RS_ORDER = ['items', 'vendors', 'customers', 'locations', 'bins', 'opening'];
const RS_VIEW = { items: 'view.stamm', vendors: 'view.stamm', customers: 'view.stamm', locations: 'view.lager', bins: 'view.lager', opening: 'view.lager' };
if (typeof MD !== 'undefined') MD_ORDER.forEach(c => { const T = MD[c]; RS['md_' + c] = { label: 'Tabelle: ' + T.label, perm: 'md.edit', key: 'code', keyReq: ['code'], md: c, cols: T.cols.map(col => RC(col.k, col.h, { t: col.t === 'enum' ? 'enum' : col.t, en: col.en, req: !!col.req, d: col.d || '' })) }; RS_ORDER.push('md_' + c); RS_VIEW['md_' + c] = 'view.stamm'; });
/* Nur-Lese-Exporte (kein Import) */
const RSX = {
  stock: { label: 'Bestandsliste (je Charge und Lagerplatz)', perm: 'view.lager' }, batches: { label: 'Chargenstamm', perm: 'view.lager' }, ile: { label: 'Artikelposten', perm: 'view.lager' },
  gl: { label: 'Sachposten (Hauptbuch)', perm: 'view.finanzen' }, transfers: { label: 'Umlagerungen', perm: 'view.lager' }, audit: { label: 'Audit Trail', perm: 'view.audit' }
};

/* ---------- Wertumwandlung ---------- */
function rsNum(v) {
  if (typeof v === 'number') return v; let s = String(v).trim().replace(/\s/g, '').replace(/€/g, ''); if (s === '') return null;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.'); else if ((s.match(/\./g) || []).length > 1) s = s.replace(/\./g, '');
  if (/^[+-]?\d{1,3}\.\d{3}$/.test(s)) return NaN; /* mehrdeutig: Tausenderpunkt oder Dezimalpunkt */
  if (!/^[+-]?\d*\.?\d+(e[+-]?\d+)?$/i.test(s)) return NaN; return +s;
}
function rsDate(v) {
  if (typeof v === 'number') { const d = new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 86400000); return d.toISOString().slice(0, 10); }
  const s = String(v).trim(); if (!s) return ''; let m;
  if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/))) return m[1] + '-' + pad2(m[2]) + '-' + pad2(m[3]);
  if ((m = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/))) return m[3] + '-' + pad2(m[2]) + '-' + pad2(m[1]);
  if (/^\d{5}$/.test(s)) return rsDate(+s); return null;
}
function rsNorm(T, raw) {
  const out = {}, errs = [], miss = [];
  T.cols.forEach(c => {
    let v = raw[c.k]; if (v === undefined || v === null || (typeof v === 'string' && v.trim() === '')) { if (c.req) miss.push(c.h + ' fehlt'); return; }
    if (c.t === 'num') { const n = rsNum(v); if (n === null) return; if (isNaN(n)) { errs.push(c.h + ': „' + v + '“ ist keine eindeutige Zahl (Dezimalkomma verwenden, z. B. 1000 oder 1,5)'); return; } out[c.k] = n; }
    else if (c.t === 'bool') { const b = RS_BOOL[String(v).trim().toLowerCase()]; if (b === undefined) errs.push(c.h + ': „' + v + '“ ist weder Ja noch Nein'); else out[c.k] = b; }
    else if (c.t === 'date') { const d = rsDate(v); if (d === null || !/^\d{4}-\d{2}-\d{2}$/.test(d) || isNaN(new Date(d))) errs.push(c.h + ': „' + v + '“ ist kein Datum (TT.MM.JJJJ oder JJJJ-MM-TT)'); else out[c.k] = d; }
    else if (c.t === 'enum') { const e = c.en.find(x => x.toLowerCase() === String(v).trim().toLowerCase()); if (!e) errs.push(c.h + ': „' + v + '“ nicht zulässig (' + c.en.join(', ') + ')'); else out[c.k] = e; }
    else out[c.k] = String(typeof v === 'number' ? (Number.isInteger(v) ? v : r4(v)) : v).trim();
  });
  return { vals: out, errs, miss };
}
/* Existiert das Objekt der Zeile bereits (→ Änderung, Pflichtfelder nur bei Neuanlage)? */
function rsExists(key, v) {
  if (RS[key].md) return !!(v.code && mdGet(RS[key].md, v.code));
  if (key === 'items') return !!(v.no && S.items.some(i => i.no === v.no)); if (RS[key].kind) return !!(v.no && S.partners.some(p => p.no === v.no));
  if (key === 'locations') return !!(v.no && S.locations.some(l => l.no === v.no.toUpperCase())); if (key === 'bins') return !!(v.locNo && v.no && S.locations.some(l => l.no === v.locNo.toUpperCase() && S.bins.some(x => x.locId === l.id && x.no === v.no.toUpperCase().replace(/\s+/g, '-'))));
  return false;
}

/* ---------- Dateien lesen: CSV ---------- */
function rsParseCSV(text) {
  text = String(text).replace(/^\ufeff/, ''); const first = text.split(/\r?\n/)[0] || ''; let q = false, cnt = { ';': 0, ',': 0, '\t': 0 };
  for (const ch of first) { if (ch === '"') q = !q; else if (!q && cnt[ch] !== undefined) cnt[ch]++; }
  const del = cnt[';'] >= cnt[','] && cnt[';'] >= cnt['\t'] ? ';' : cnt['\t'] > cnt[','] ? '\t' : ','; const rows = []; let row = [], cur = '', inq = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inq) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else inq = false; } else cur += ch; }
    else if (ch === '"') inq = true; else if (ch === del) { row.push(cur); cur = ''; } else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cur); cur = ''; rows.push(row); row = []; } else cur += ch;
  }
  if (cur !== '' || row.length) { row.push(cur); rows.push(row); } return rows.filter(r => r.some(c => String(c).trim() !== ''));
}
/* ---------- Dateien lesen/schreiben: XLSX (ZIP) ---------- */
const RS_CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const rsCrc = u8 => { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = RS_CRC[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
const rsU8 = s => new TextEncoder().encode(s);
function rsZip(files) {
  const parts = [], cd = []; let off = 0; const u16 = n => [n & 255, (n >> 8) & 255], u32 = n => [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255];
  files.forEach(f => {
    const nm = rsU8(f.name), crc = rsCrc(f.data), hd = new Uint8Array([0x50, 0x4b, 3, 4, 20, 0, 0, 8, 0, 0, 0, 0, 0x21, 0, ...u32(crc), ...u32(f.data.length), ...u32(f.data.length), ...u16(nm.length), 0, 0]);
    parts.push(hd, nm, f.data); cd.push({ nm, crc, size: f.data.length, off }); off += hd.length + nm.length + f.data.length;
  });
  const cdStart = off; cd.forEach(e => { const h = new Uint8Array([0x50, 0x4b, 1, 2, 20, 0, 20, 0, 0, 8, 0, 0, 0, 0, 0x21, 0, ...u32(e.crc), ...u32(e.size), ...u32(e.size), ...u16(e.nm.length), 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, ...u32(e.off)]); parts.push(h, e.nm); off += h.length + e.nm.length; });
  parts.push(new Uint8Array([0x50, 0x4b, 5, 6, 0, 0, 0, 0, ...u16(cd.length), ...u16(cd.length), ...u32(off - cdStart), ...u32(cdStart), 0, 0]));
  const out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0)); let o = 0; parts.forEach(p => { out.set(p, o); o += p.length; }); return out;
}
async function rsInflate(u8) { const ds = new DecompressionStream('deflate-raw'), w = ds.writable.getWriter(); w.write(u8); w.close(); return new Uint8Array(await new Response(ds.readable).arrayBuffer()); }
async function rsUnzip(buf) {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf), dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength); let e = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 66000); i--) if (dv.getUint32(i, true) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new Error('Keine gültige Excel-Datei (.xlsx).'); const n = dv.getUint16(e + 10, true); let p = dv.getUint32(e + 16, true); const files = {};
  for (let i = 0; i < n; i++) {
    if (dv.getUint32(p, true) !== 0x02014b50) throw new Error('Excel-Datei beschädigt.'); const method = dv.getUint16(p + 10, true), cs = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), lo = dv.getUint32(p + 42, true);
    const name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nl)), ln = dv.getUint16(lo + 26, true), lx = dv.getUint16(lo + 28, true), data = u8.subarray(lo + 30 + ln + lx, lo + 30 + ln + lx + cs);
    files[name] = { method, data }; p += 46 + nl + xl + cl;
  }
  const get = async nm => { const f = files[nm]; if (!f) return null; const d = f.method === 0 ? f.data : f.method === 8 ? await rsInflate(f.data) : null; if (!d) throw new Error('Komprimierungsverfahren der Excel-Datei wird nicht unterstützt.'); return new TextDecoder().decode(d); };
  return { names: Object.keys(files), get };
}
const rsUnesc = s => String(s).replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d)).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
const rsEsc = s => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const rsColL = i => { let s = ''; for (i++; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; };
const rsColN = ref => { let n = 0; for (const ch of ref.replace(/\d+/g, '')) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
async function rsParseXLSX(buf) {
  const z = await rsUnzip(buf); if (!z.names.includes('xl/workbook.xml')) throw new Error('Keine gültige Excel-Datei (.xlsx).');
  const wb = await z.get('xl/workbook.xml'), rels = (await z.get('xl/_rels/workbook.xml.rels')) || ''; let target = 'worksheets/sheet1.xml';
  const sh = wb.match(/<sheet\b[^>]*>/); if (sh) { const rid = (sh[0].match(/r:id="([^"]+)"/) || [])[1]; const rl = rid && rels.match(new RegExp('<Relationship\\b[^>]*Id="' + rid + '"[^>]*>')); if (rl) { const t = (rl[0].match(/Target="([^"]+)"/) || [])[1]; if (t) target = t.replace(/^\/?(xl\/)?/, ''); } }
  const sst = []; const sx = await z.get('xl/sharedStrings.xml'); if (sx) for (const m of sx.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)) sst.push(rsUnesc([...m[1].matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map(x => x[1]).join('')));
  const xml = await z.get('xl/' + target); if (!xml) throw new Error('Arbeitsblatt nicht gefunden.'); const rows = [];
  for (const rm of xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    const row = [];
    for (const cm of rm[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const at = cm[1], ref = (at.match(/\br="([A-Z]+\d+)"/) || [])[1], t = (at.match(/\bt="([^"]+)"/) || [])[1], body = cm[2] || ''; let v = '';
      if (t === 'inlineStr') v = rsUnesc([...body.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map(x => x[1]).join('')); else { const vm = body.match(/<v>([\s\S]*?)<\/v>/); if (vm) v = t === 's' ? (sst[+vm[1]] ?? '') : t === 'str' || t === 'e' ? rsUnesc(vm[1]) : t === 'b' ? (vm[1] === '1' ? 'Ja' : 'Nein') : +vm[1]; }
      row[ref ? rsColN(ref) : row.length] = v;
    }
    rows.push(Array.from(row, x => x === undefined ? '' : x));
  }
  return rows.filter(r => r.some(c => String(c).trim() !== ''));
}
function rsBuildXLSX(sheetName, head, rows) {
  const cell = (v, ri, ci, hd) => { const ref = rsColL(ci) + (ri + 1); if (typeof v === 'number' && isFinite(v)) return `<c r="${ref}"><v>${v}</v></c>`; if (v === '' || v == null) return ''; return `<c r="${ref}" t="inlineStr"${hd ? ' s="1"' : ''}><is><t xml:space="preserve">${rsEsc(v)}</t></is></c>`; };
  const all = [head, ...rows], widths = head.map((h, i) => Math.min(40, Math.max(String(h).length + 2, ...rows.slice(0, 200).map(r => String(r[i] ?? '').length + 1), 10)));
  const sheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${all.map((r, ri) => `<row r="${ri + 1}">${r.map((v, ci) => cell(v, ri, ci, ri === 0)).join('')}</row>`).join('')}</sheetData></worksheet>`;
  const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  return rsZip([
    { name: '[Content_Types].xml', data: rsU8(X + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>') },
    { name: '_rels/.rels', data: rsU8(X + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>') },
    { name: 'xl/workbook.xml', data: rsU8(X + `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${rsEsc(String(sheetName).replace(/[\\\/?*\[\]:]/g, ' ').slice(0, 31))}" sheetId="1" r:id="rId1"/></sheets></workbook>`) },
    { name: 'xl/_rels/workbook.xml.rels', data: rsU8(X + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>') },
    { name: 'xl/styles.xml', data: rsU8(X + '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs></styleSheet>') },
    { name: 'xl/worksheets/sheet1.xml', data: rsU8(sheet) }]);
}
/* Textdatei dekodieren: UTF-8, sonst Windows-1252 (ältere Excel-CSV) */
function rsDecode(u8) { try { return new TextDecoder('utf-8', { fatal: true }).decode(u8); } catch (e) { return new TextDecoder('windows-1252').decode(u8); } }
/* Datei (Name + Inhalt) → Tabelle aus Kopfzeile und Datenzeilen */
async function rsReadFile(name, content) {
  const isX = /\.xlsx$/i.test(name) || (content instanceof Uint8Array && content[0] === 0x50 && content[1] === 0x4b);
  const grid = isX ? await rsParseXLSX(content) : rsParseCSV(content instanceof Uint8Array ? rsDecode(content) : content);
  if (grid.length < 1) throw new Error('Die Datei enthält keine Daten.'); return { head: grid[0].map(h => String(h).trim()), rows: grid.slice(1) };
}
/* Kopfzeile den Spalten zuordnen → Zeilenobjekte mit Schlüsseln */
function rsMap(T, file) {
  const idx = {}, unknown = [];
  file.head.forEach((h, i) => { const hl = h.toLowerCase(), c = T.cols.find(c => c.h.toLowerCase() === hl || c.k.toLowerCase() === hl); if (c && idx[c.k] === undefined) idx[c.k] = i; else if (h) unknown.push(h); });
  const miss = T.cols.filter(c => c.req && idx[c.k] === undefined).map(c => c.h); if (miss.length) throw new Error('Pflichtspalte(n) fehlen in der Datei: ' + miss.join(', ') + '. Bitte die Vorlage verwenden.');
  return { rows: file.rows.map(r => { const o = {}; Object.keys(idx).forEach(k => { o[k] = r[idx[k]]; }); return o; }), unknown };
}
const rsTemplate = key => ({ head: RS[key].cols.map(c => c.h), rows: [] });

/* ---------- Import: Anwender je Tabelle ---------- */
function rsBom(str, own) {
  return String(str).split(';').map(x => x.trim()).filter(Boolean).map(x => { const m = x.match(/^(.+?)\s*[:=]\s*([\d.,]+)$/); if (!m) throw new Error('Stückliste: „' + x + '“ – erwartet Artikel-Nr.:Menge'); const it = S.items.find(i => i.no === m[1].trim()); if (!it) throw new Error('Stückliste: Artikel ' + m[1] + ' nicht gefunden'); return { itemId: it.id, qty: rsNum(m[2]) }; });
}
const RSAPPLY = {
  items(v) {
    const ex = v.no ? S.items.find(i => i.no === v.no) : null; const f = ex ? Object.assign({}, ex, v, { id: ex.id, no: ex.no }) : Object.assign({ uom: 'g' }, v);
    if (v.vat !== undefined && v.vatGroup === undefined) f.vatGroup = ''; if (!f.units) f.units = [];
    if (v.bom !== undefined) f.bom = rsBom(v.bom); else if (ex) f.bom = ex.bom; if (!ex && !v.type) throw new Error('Typ fehlt'); const id = saveItem(f); return { id, mode: ex ? 'aktualisiert' : 'neu', ref: g('items', id).no };
  },
  partner(v, T) {
    const ex = v.no ? S.partners.find(p => p.no === v.no) : null; if (ex && ex.kind !== T.kind) throw new Error('Nummer ' + v.no + ' gehört zu ' + (ex.kind === 'K' ? 'einem Lieferanten' : 'einem Kunden'));
    if (!ex && v.no && S.partners.some(p => p.no === v.no)) throw new Error('Nummer ' + v.no + ' ist bereits vergeben');
    const f = ex ? Object.assign({}, ex, v, { id: ex.id, kind: T.kind }) : Object.assign({}, v, { kind: T.kind });
    if (v.terms !== undefined && v.payTerm === undefined) { const pt = (S.payTerms || []).find(t => t.days === +v.terms && !t.skPct && t.active !== false); f.payTerm = pt ? pt.code : ''; }
    if (v.iban !== undefined) { f.banks = v.iban ? [{ name: '', iban: v.iban, bic: v.bic || '', def: true }] : []; }
    const id = savePartner(f); const p = g('partners', id);
    if (!ex && v.no) p.no = v.no; return { id, mode: ex ? 'aktualisiert' : 'neu', ref: p.no };
  },
  md(v, T) { const ex = mdGet(T.md, v.code); const f = ex ? Object.assign({}, ex, v, { id: ex.id }) : Object.assign({ active: true }, v); const id = saveMD(T.md, f); return { id, mode: ex ? 'aktualisiert' : 'neu', ref: (S[T.md].find(x => x.id === id) || {}).code }; },
  locations(v) { const ex = S.locations.find(l => l.no === v.no.toUpperCase()); const f = ex ? Object.assign({}, ex, v, { id: ex.id }) : Object.assign({ avail: false, useBins: false, active: true }, v); const id = saveLoc(f); return { id, mode: ex ? 'aktualisiert' : 'neu', ref: locOf(id).no }; },
  bins(v) {
    const l = S.locations.find(x => x.no === v.locNo.toUpperCase()); if (!l) throw new Error('Lagerort ' + v.locNo + ' nicht gefunden'); const no = v.no.toUpperCase().replace(/\s+/g, '-'), ex = S.bins.find(x => x.locId === l.id && x.no === no);
    const id = saveBin(ex ? Object.assign({}, ex, { name: v.name ?? ex.name, active: v.active ?? ex.active, id: ex.id }) : { locId: l.id, no, name: v.name || '', active: true }); return { id, mode: ex ? 'aktualisiert' : 'neu', ref: l.no + '/' + no };
  },
  opening(v, T, ctx) {
    const it = S.items.find(i => i.no === v.itemNo); if (!it) throw new Error('Artikel ' + v.itemNo + ' nicht gefunden'); if (it.blocked) throw new Error('Artikel ' + it.no + ' ist gesperrt');
    const st = v.status || 'Quarantäne', q = r3(v.qty); if (!(q > 0)) throw new Error('Menge muss größer 0 sein'); if (st !== 'Quarantäne') need('batch.qc');
    if (v.value == null && v.unitCost == null) throw new Error('Gesamtwert oder Einstand je ME fehlt'); const val = r2(v.value != null ? v.value : v.unitCost * q); if (val < 0) throw new Error('Wert darf nicht negativ sein');
    const date = v.date || ctx.date; if (date > ctx.date) throw new Error('Eingangsdatum liegt nach dem Eröffnungsdatum ' + ctx.date); if (v.expiry <= ctx.date) throw new Error('Verfallsdatum liegt vor/auf dem Eröffnungsdatum (abgelaufene Ware bitte nicht übernehmen)');
    if (S.batches.some(b => b.itemId === it.id && b.vendorLot === v.vendorLot)) throw new Error('Charge ' + v.vendorLot + ' zu ' + it.no + ' existiert bereits (Doppelimport?)');
    if (v.batchNo && S.batches.some(b => b.no === v.batchNo)) throw new Error('Chargennummer ' + v.batchNo + ' ist bereits vergeben');
    let lp; if (v.locNo) { const l = S.locations.find(x => x.no === v.locNo.toUpperCase()); if (!l) throw new Error('Lagerort ' + v.locNo + ' nicht gefunden'); const bn = v.binNo ? S.bins.find(x => x.locId === l.id && x.no === v.binNo.toUpperCase()) : null; if (v.binNo && !bn) throw new Error('Lagerplatz ' + v.binNo + ' auf ' + l.no + ' nicht gefunden'); lp = chkLoc(l.id, bn ? bn.id : '', 'Anfangsbestand'); }
    else { const d = defLoc(st === 'Freigegeben' ? 'release' : st === 'Gesperrt' ? 'block' : 'recv'); if (!d.loc) throw new Error('Kein Lagerort angegeben und kein Standardlagerort für Status ' + st + ' festgelegt'); lp = chkLoc(d.loc, d.bin, 'Anfangsbestand'); }
    if (isAvail(lp.loc) && st !== 'Freigegeben') throw new Error('Nicht freigegebene Ware darf nicht in den lieferfähigen Lagerort ' + locOf(lp.loc).no);
    if (st === 'Freigegeben' && it.type !== 'Verpackung' && (v.thc == null || v.cbd == null)) throw new Error('Freigegebene Charge: THC- und CBD-Prüfergebnis erforderlich'); if (st === 'Freigegeben' && !v.coa) throw new Error('Freigegebene Charge: CoA-Nr. erforderlich');
    const b = { id: uid('b'), no: v.batchNo || chargeNo(), itemId: it.id, vendorLot: v.vendorLot, origin: (v.origin || 'DE').toUpperCase(), src: 'ER', srcNo: 'Anfangsbestand', date, expiry: v.expiry, thcDecl: v.thc || 0, cbdDecl: v.cbd || 0, thc: null, cbd: null, qtyIn: q, qty: q, value: val, status: 'Quarantäne', createdBy: CUR, qc: null, pos: [{ loc: lp.loc, bin: lp.bin, qty: q }] };
    S.batches.push(b); pushILE('Anfangsbestand', b, q, val, ctx.docNo, ctx.date, lp.loc, lp.bin); ctx.gl[invAcc(it)] = r2((ctx.gl[invAcc(it)] || 0) + val);
    if (st !== 'Quarantäne') { b.status = st; if (st === 'Freigegeben' && it.type !== 'Verpackung') { b.thc = v.thc; b.cbd = v.cbd; } b.qc = { by: CUR, name: me().name, at: new Date().toISOString(), decision: st, coa: v.coa || '', thc: b.thc, cbd: b.cbd, checks: {}, comment: 'Anfangsbestand-Übernahme', imported: true }; audit('Chargenentscheidung: ' + st, 'Charge', b.no, 'Anfangsbestand-Übernahme (Stapelimport ' + ctx.docNo + ')', [{ f: 'status', old: 'Quarantäne', new: st }]); }
    audit('Anfangsbestand übernommen', 'Charge', b.no, it.no + ' · ' + q + ' ' + it.uom + ' · ' + eurTxt(val) + ' · ' + locName(lp.loc, lp.bin) + ' · ' + st); return { id: b.id, mode: 'neu', ref: b.no };
  }
};
const eurTxt = n => n.toFixed(2).replace('.', ',') + ' EUR';
/* Stapelimport. rows: Zeilenobjekte (roh, nach rsMap). o: { commit, skipErrors, date, pw, fileName }
   Ergebnis: { results:[{n, status:'neu'|'aktualisiert'|'Fehler', ref, msg}], created, updated, errors, committed } */
function rsRun(key, rows, o) {
  o = o || {}; const T = RS[key]; if (!T) throw new Error('Unbekannte Tabelle.'); need('data.import'); need(T.perm);
  const ctx = { date: o.date || today(), gl: {}, docNo: 'IMP-' + (S.meta.cnt.imp ? S.meta.cnt.imp + 1 : 1) };
  if (T.opening && ctx.date > today()) throw new Error('Das Eröffnungsdatum darf nicht in der Zukunft liegen.');
  const apply = (skip) => {
    const res = []; rows.forEach((raw, i) => {
      const n = i + 2; if (skip && skip.has(i)) { res.push({ n, status: 'Fehler', msg: skip.get(i) }); return; }
      const nm = rsNorm(T, raw); if (nm.miss.length && !(rsExists(key, nm.vals) && !(T.keyReq || []).some(k => !nm.vals[k]))) nm.errs.unshift(...nm.miss); if (nm.errs.length) { res.push({ n, status: 'Fehler', msg: nm.errs.join('; ') }); return; }
      try { const f = T.opening ? RSAPPLY.opening : T.kind ? (v, T2) => RSAPPLY.partner(v, T2) : T.md ? RSAPPLY.md : RSAPPLY[key]; const r = f(nm.vals, T, ctx); res.push({ n, status: r.mode, ref: r.ref }); } catch (e) { res.push({ n, status: 'Fehler', msg: e.message }); }
    }); return res;
  };
  const snap = JSON.stringify(S); let res, committed = false;
  const run = (skip) => { ctx.gl = {}; TX_BULK = true; try { return apply(skip); } finally { TX_BULK = false; } };
  const restore = () => { S = JSON.parse(snap); };
  try {
    res = run(); let errs = res.filter(r => r.status === 'Fehler');
    if (o.commit) {
      if (T.opening) { need('gl.manual'); signCheck(o.pw); }
      if (errs.length && !o.skipErrors) { restore(); save(); return { results: res, created: 0, updated: 0, errors: errs.length, committed: false, msg: 'Nichts übernommen: ' + errs.length + ' fehlerhafte Zeile(n). Bitte korrigieren oder „Fehlerzeilen überspringen“ wählen.' }; }
      restore(); const skip = new Map(errs.map(r => [r.n - 2, r.msg])); res = run(skip); errs = res.filter(r => r.status === 'Fehler');
      if (errs.length > skip.size) { restore(); save(); return { results: res, created: 0, updated: 0, errors: errs.length, committed: false, msg: 'Nichts übernommen: beim Buchen traten weitere Fehler auf.' }; }
      const ok = res.filter(r => r.status !== 'Fehler').length;
      if (ok) {
        S.meta.cnt.imp = (S.meta.cnt.imp || 0) + 1; const gk = Object.keys(ctx.gl);
        if (T.opening && gk.length) { const tot = r2(gk.reduce((a, k) => a + ctx.gl[k], 0)); glPost(ctx.date, 'Anfangsbestand-Übernahme ' + ctx.docNo, [...gk.map(k => ({ acc: k, d: ctx.gl[k], c: 0 })), { acc: mx('opening'), d: 0, c: tot }], ctx.docNo); }
        audit('Stapelimport', 'Import', ctx.docNo, T.label + ' · ' + (o.fileName || 'Datei') + ' · ' + res.filter(r => r.status === 'neu').length + ' neu, ' + res.filter(r => r.status === 'aktualisiert').length + ' geändert, ' + errs.length + ' übersprungen'); save(); committed = true;
      } else { restore(); save(); }
    } else { restore(); save(); }
  } catch (e) { S = JSON.parse(snap); save(); throw e; }
  return { results: res, created: res.filter(r => r.status === 'neu').length, updated: res.filter(r => r.status === 'aktualisiert').length, errors: res.filter(r => r.status === 'Fehler').length, committed };
}

/* ---------- Export ---------- */
function rsExport(key) {
  need('data.export'); const T = RS[key], X = RSX[key]; if (!T && !X) throw new Error('Unbekannte Tabelle.'); need(T ? RS_VIEW[key] : X.perm); let head, rows;
  if (T) {
    head = T.cols.map(c => c.h);
    const val = (c, o) => { const v = o[c.k]; if (v === undefined || v === null) return ''; if (c.t === 'bool') return v ? 'Ja' : 'Nein'; return v; };
    if (key === 'items') rows = S.items.map(i => T.cols.map(c => c.k === 'bom' ? (i.bom || []).map(b => (S.items.find(x => x.id === b.itemId) || {}).no + ':' + b.qty).join(';') : val(c, i)));
    else if (T.kind) rows = S.partners.filter(p => p.kind === T.kind).map(p => T.cols.map(c => val(c, p)));
    else if (T.md) rows = (S[T.md] || []).map(r => T.cols.map(c => val(c, r)));
    else if (key === 'locations') rows = S.locations.map(l => T.cols.map(c => val(c, l)));
    else if (key === 'bins') rows = S.bins.map(x => T.cols.map(c => c.k === 'locNo' ? (locOf(x.locId) || {}).no : val(c, x)));
    else { /* Anfangsbestand: aktueller Bestand im Importformat */
      rows = []; stockPosRows({}).forEach(r => rows.push([r.it.no, r.b.vendorLot, r.b.no, r.qty, r.value, r.qty > 0 ? r2(r.value / r.qty) : '', r.b.expiry || '', r.state === 'Abgelaufen' ? r.b.status : r.state, (locOf(r.loc) || {}).no || '', r.bin ? (binOf(r.bin) || {}).no : '', r.b.origin || '', r.b.date, r.b.thc ?? r.b.thcDecl ?? '', r.b.cbd ?? r.b.cbdDecl ?? '', (r.b.qc || {}).coa || '']));
    }
  } else if (key === 'stock') {
    head = ['Artikel-Nr.', 'Artikel', 'Charge', 'Herstellercharge', 'Status', 'Lagerort', 'Lagerplatz', 'Verfall', 'Menge', 'ME', 'Wert (EUR)']; rows = stockPosRows({}).map(r => [r.it.no, r.it.name, r.b.no, r.b.vendorLot, r.state, (locOf(r.loc) || {}).no || '', r.bin ? (binOf(r.bin) || {}).no : '', r.b.expiry || '', r.qty, r.it.uom, r.value]);
  } else if (key === 'batches') {
    head = ['Charge', 'Artikel-Nr.', 'Herstellercharge', 'Herkunft', 'Quelle', 'Eingang', 'Verfall', 'THC % (Deklaration)', 'CBD % (Deklaration)', 'THC % (Prüfung)', 'CBD % (Prüfung)', 'Menge Eingang', 'Menge aktuell', 'Wert', 'Status', 'CoA']; rows = S.batches.map(b => [b.no, (S.items.find(i => i.id === b.itemId) || {}).no, b.vendorLot, b.origin, b.src + ' ' + b.srcNo, b.date, b.expiry || '', b.thcDecl, b.cbdDecl, b.thc ?? '', b.cbd ?? '', b.qtyIn, b.qty, b.value, batchState(b), (b.qc || {}).coa || '']);
  } else if (key === 'ile') {
    head = ['Lfd. Nr.', 'Datum', 'Art', 'Artikel-Nr.', 'Charge', 'Lagerort', 'Lagerplatz', 'Menge', 'Wert', 'Beleg']; rows = S.ile.map(e => [e.no, e.date, e.type, (S.items.find(i => i.id === e.itemId) || {}).no, e.batchNo, (locOf(e.locId) || {}).no || '', e.binId ? (binOf(e.binId) || {}).no : '', e.qty, e.value, e.docNo || '']);
  } else if (key === 'gl') {
    head = ['Buchung', 'Datum', 'Konto', 'Kontenname', 'Soll', 'Haben', 'Text', 'Beleg']; rows = S.gl.map(x => [x.no, x.date, x.acc, (accOf(x.acc) || [])[1] || '', x.d, x.c, x.text, x.src]);
  } else if (key === 'transfers') {
    head = ['Umlagerung', 'Datum', 'Charge', 'Artikel-Nr.', 'Menge', 'Von', 'Nach', 'Grund']; rows = []; S.tr.forEach(t => t.lines.forEach(l => rows.push([t.no, t.date, l.batchNo, (S.items.find(i => i.id === l.itemId) || {}).no, l.qty, locName(l.fromLoc, l.fromBin), locName(l.toLoc, l.toBin), t.reason])));
  } else { head = ['Nr.', 'Zeit', 'Benutzer', 'Aktion', 'Objekt', 'Objekt-ID', 'Details', 'Hash']; rows = S.audit.map(e => [e.seq, e.ts, e.userName, e.action, e.objType, e.objId, e.details, e.hash]); }
  return { head, rows };
}
const rsCsvText = (head, rows) => '\ufeff' + [head, ...rows].map(r => r.map(c => '"' + String(typeof c === 'number' ? String(c).replace('.', ',') : c ?? '').replace(/"/g, '""') + '"').join(';')).join('\r\n');

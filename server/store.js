'use strict';
/* Phytops Server – relationale Ablage des Datenbestands.
   Je Sammlung (Artikel, Partner, Bestellungen …) eine Tabelle ph_<name> mit Spalten, Schlüsseln und Fremdschlüsseln,
   Positionen in Untertabellen (ph_po_lines …). Maßgeblich beim Laden ist die Spalte „doc“ (vollständiger Datensatz als JSON),
   damit nichts verloren geht, wenn die Anwendung neue Felder bekommt; die Spalten dienen Abfragen, Berichten und der Integrität. */
const RESERVED = new Set(['doc', '_ord', '_pid', '_idx']);
const KEYISH = new Set(['no', 'status', 'kind', 'type', 'date', 'code', 'uom', 'sha', 'login']);
const safe = s => String(s).replace(/[^A-Za-z0-9_]/g, '_');
const jstr = v => JSON.stringify(v);
class Store {
  constructor(db, schema) { this.db = db; this.defs = schema.tables.map(t => ({ ...t, cols: t.cols.filter(c => !RESERVED.has(c.n)), children: t.children.map(c => ({ ...c, cols: c.cols.filter(x => !RESERVED.has(x.n)) })) })); this.scalars = schema.scalars; this.generics = []; this.snap = null; }
  def(coll) { return this.defs.find(d => d.coll === coll); }
  colType(c, isKey) { const t = this.db.types; if (c.t === 'num') return t.num; if (c.t === 'bool') return t.bool; return (isKey || c.fk || KEYISH.has(c.n) || /Id$/.test(c.n)) ? t.key : t.str; }
  ddl(name, cols, extra) { const body = cols.concat(extra || []).join(', '); return this.db.dialect === 'mssql' ? `IF OBJECT_ID(N'${name}','U') IS NULL CREATE TABLE ${name} (${body})` : `CREATE TABLE IF NOT EXISTS ${name} (${body})`; }
  fkOK(c, idx) { if (!c.fk) return null; const j = this.defs.findIndex(d => d.coll === c.fk); return j >= 0 && j < idx && this.defs[j].key === 'id' ? this.defs[j].table : null; }
  tableSql(d, idx) {
    const t = this.db.types, cols = [`[${d.key}] ${t.key} NOT NULL PRIMARY KEY`, `[_ord] ${t.int} NOT NULL`, `[doc] ${t.doc} NOT NULL`], fk = [];
    d.cols.forEach(c => { cols.push(`[${c.n}] ${this.colType(c)} NULL`); const f = this.fkOK(c, idx); if (f) fk.push(`FOREIGN KEY ([${c.n}]) REFERENCES ${f}([id])`); });
    const out = [this.ddl(d.table, cols, fk)];
    d.children.forEach(ch => { const cc = [`[_pid] ${t.key} NOT NULL`, `[_idx] ${t.int} NOT NULL`], cf = [`PRIMARY KEY ([_pid],[_idx])`, `FOREIGN KEY ([_pid]) REFERENCES ${d.table}([${d.key}]) ON DELETE CASCADE`];
      ch.cols.forEach(c => { cc.push(`[${c.n}] ${this.colType(c)} NULL`); const f = this.fkOK(c, idx); if (f) cf.push(`FOREIGN KEY ([${c.n}]) REFERENCES ${f}([id])`); }); out.push(this.ddl(ch.table, cc, cf)); });
    return out;
  }
  async cols(table) { const r = this.db.dialect === 'mssql' ? await this.db.exec(`SELECT COLUMN_NAME AS name FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME=?`, [table]) : await this.db.exec(`PRAGMA table_info(${table})`); return new Set(r.rows.map(x => String(x.name).toLowerCase())); }
  async init() {
    const t = this.db.types;
    await this.db.exec(this.ddl('ph_scalar', [`[k] ${t.key} NOT NULL PRIMARY KEY`, `[doc] ${t.doc} NOT NULL`]));
    await this.db.exec(this.ddl('ph_kv', [`[k] ${t.key} NOT NULL PRIMARY KEY`, `[v] ${t.doc} NULL`]));
    await this.db.exec(this.ddl('ph_blob', [`[k] ${t.key} NOT NULL PRIMARY KEY`, `[data] ${t.bin} NULL`]));
    await this.db.exec(this.ddl('ph_info', [`[k] ${t.key} NOT NULL PRIMARY KEY`, `[v] ${t.doc} NULL`]));
    const g = await this.db.exec(`SELECT v FROM ph_info WHERE k='generics'`); (g.rows[0] ? JSON.parse(g.rows[0].v) : []).forEach(c => this.addGeneric(c));
    for (let i = 0; i < this.defs.length; i++) { for (const s of this.tableSql(this.defs[i], i)) await this.db.exec(s); await this.migrateCols(this.defs[i]); }
  }
  async migrateCols(d) { /* neue Spalten in bestehenden Tabellen nachziehen (ohne Fremdschlüssel) */
    for (const [tbl, cols] of [[d.table, d.cols], ...d.children.map(c => [c.table, c.cols])]) { const have = await this.cols(tbl); for (const c of cols) if (!have.has(c.n.toLowerCase())) await this.db.exec(`ALTER TABLE ${tbl} ADD [${c.n}] ${this.colType(c)} NULL`); }
  }
  addGeneric(coll) { if (this.def(coll)) return this.def(coll); const d = { coll, table: 'ph_' + safe(coll), key: 'id', cols: [], children: [], generic: true }; this.defs.push(d); this.generics.push(coll); return d; }
  async loadAll() {
    const sc = await this.db.exec('SELECT k, doc FROM ph_scalar'); if (!sc.rows.some(r => r.k === 'v')) return null; const S = {};
    sc.rows.forEach(r => { S[r.k] = JSON.parse(r.doc); });
    for (const d of this.defs) { const r = await this.db.exec(`SELECT doc FROM ${d.table} ORDER BY _ord`); S[d.coll] = r.rows.map(x => JSON.parse(x.doc)); }
    return S;
  }
  keyOf(d, row, i) { const k = row && row[d.key]; return String(k === undefined || k === null ? 'i' + i : k); }
  buildSnap(S) { const snap = { t: {}, s: {} }; for (const k of this.scalars) if (S[k] !== undefined) snap.s[k] = jstr(S[k]);
    for (const d of this.defs) { const m = new Map(), arr = S[d.coll] || []; arr.forEach((r, i) => m.set(this.keyOf(d, r, i), { j: jstr(r), o: i })); snap.t[d.coll] = { m, n: arr.length }; } this.snap = snap; }
  /* Änderungen gegenüber dem zuletzt gespeicherten Stand ermitteln (ohne zu speichern) */
  diff(S) {
    if (!this.snap) this.buildSnap({});
    const dif = { up: {}, del: {}, s: {}, count: 0, newTables: [] };
    for (const k of this.scalars) { if (S[k] === undefined) continue; const j = jstr(S[k]); if (this.snap.s[k] !== j) { dif.s[k] = S[k]; dif.count++; } }
    for (const coll of Object.keys(S)) if (Array.isArray(S[coll]) && !this.def(coll)) { this.addGeneric(coll); dif.newTables.push(coll); }
    for (const d of this.defs) {
      const arr = S[d.coll] || [], sn = this.snap.t[d.coll] || (this.snap.t[d.coll] = { m: new Map(), n: 0 }), up = [], seen = new Set();
      const start = d.append && arr.length >= sn.n ? sn.n : 0;
      if (start > 0) { for (let i = start; i < arr.length; i++) { const k = this.keyOf(d, arr[i], i); up.push({ key: k, ord: i, row: arr[i], j: jstr(arr[i]) }); } }
      else { arr.forEach((r, i) => { const k = this.keyOf(d, r, i), j = jstr(r), o = sn.m.get(k); seen.add(k); if (!o || o.j !== j || o.o !== i) up.push({ key: k, ord: i, row: r, j }); }); }
      let del = [];
      if (start === 0) { for (const k of sn.m.keys()) if (!seen.has(k)) del.push(k); }
      if (up.length) dif.up[d.coll] = up; if (del.length) dif.del[d.coll] = del; dif.count += up.length + del.length;
    }
    return dif;
  }
  cv(v, t) { if (v === undefined || v === null) return null; if (t === 'num') { const n = typeof v === 'number' ? v : Number(v); return Number.isFinite(n) ? n : null; } if (t === 'bool') return v ? 1 : 0; if (typeof v === 'object') return jstr(v); if (typeof v === 'boolean') return v ? 'true' : 'false'; return String(v); }
  async putRow(x, d, u) {
    const vals = d.cols.map(c => this.cv(u.row[c.n], c.t)), set = d.cols.map(c => `[${c.n}]=?`).concat(['[_ord]=?', '[doc]=?']).join(', ');
    const r = await x.exec(`UPDATE ${d.table} SET ${set} WHERE [${d.key}]=?`, [...vals, u.ord, u.j, u.key]);
    if (!r.changes) await x.exec(`INSERT INTO ${d.table} ([${d.key}], [_ord], [doc]${d.cols.map(c => ', [' + c.n + ']').join('')}) VALUES (?, ?, ?${d.cols.map(() => ', ?').join('')})`, [u.key, u.ord, u.j, ...vals]);
    for (const ch of d.children) {
      await x.exec(`DELETE FROM ${ch.table} WHERE [_pid]=?`, [u.key]); const lines = Array.isArray(u.row[ch.field]) ? u.row[ch.field] : [];
      for (let i = 0; i < lines.length; i++) { const l = lines[i]; if (!l || typeof l !== 'object') continue; await x.exec(`INSERT INTO ${ch.table} ([_pid], [_idx]${ch.cols.map(c => ', [' + c.n + ']').join('')}) VALUES (?, ?${ch.cols.map(() => ', ?').join('')})`, [u.key, i, ...ch.cols.map(c => this.cv(l[c.n], c.t))]); }
    }
  }
  /* Änderungen in einer Datenbanktransaktion schreiben; kv = geänderte Zusatzschlüssel */
  async commit(dif, kv) {
    await this.db.tx(async x => {
      for (const coll of dif.newTables) { const i = this.defs.findIndex(d => d.coll === coll); for (const s of this.tableSql(this.defs[i], i)) await x.exec(s); }
      if (dif.newTables.length) { const g = JSON.stringify(this.generics); const u = await x.exec(`UPDATE ph_info SET v=? WHERE k='generics'`, [g]); if (!u.changes) await x.exec(`INSERT INTO ph_info (k, v) VALUES ('generics', ?)`, [g]); }
      for (const k of Object.keys(dif.s)) { const j = jstr(dif.s[k]), u = await x.exec('UPDATE ph_scalar SET doc=? WHERE k=?', [j, k]); if (!u.changes) await x.exec('INSERT INTO ph_scalar (k, doc) VALUES (?, ?)', [k, j]); }
      for (let i = this.defs.length - 1; i >= 0; i--) { const d = this.defs[i], del = dif.del[d.coll]; if (del) for (const k of del) await x.exec(`DELETE FROM ${d.table} WHERE [${d.key}]=?`, [k]); }
      for (const d of this.defs) { const up = dif.up[d.coll]; if (up) for (const u of up) await this.putRow(x, d, u); }
      for (const [k, v] of Object.entries(kv || {})) { if (v === null) await x.exec('DELETE FROM ph_kv WHERE k=?', [k]); else { const u = await x.exec('UPDATE ph_kv SET v=? WHERE k=?', [v, k]); if (!u.changes) await x.exec('INSERT INTO ph_kv (k, v) VALUES (?, ?)', [k, v]); } }
    });
    /* Abbild fortschreiben */
    for (const k of Object.keys(dif.s)) this.snap.s[k] = jstr(dif.s[k]);
    for (const d of this.defs) { const sn = this.snap.t[d.coll] || (this.snap.t[d.coll] = { m: new Map(), n: 0 }); (dif.del[d.coll] || []).forEach(k => sn.m.delete(k)); (dif.up[d.coll] || []).forEach(u => sn.m.set(u.key, { j: u.j, o: u.ord })); if (dif.up[d.coll] || dif.del[d.coll]) sn.n = this.lenAfter(d, sn, dif); }
  }
  lenAfter(d, sn, dif) { let n = sn.n; if (d.append && !(dif.del[d.coll])) { const mx = Math.max(-1, ...(dif.up[d.coll] || []).map(u => u.ord)); return Math.max(n, mx + 1); } return sn.m.size; }
  async kvAll() { const r = await this.db.exec('SELECT k, v FROM ph_kv'); const o = {}; r.rows.forEach(x => { o[x.k] = x.v; }); return o; }
  async blobPut(k, buf) { await this.db.tx(async x => { const u = await x.exec('UPDATE ph_blob SET data=? WHERE k=?', [buf, k]); if (!u.changes) await x.exec('INSERT INTO ph_blob (k, data) VALUES (?, ?)', [k, buf]); }); }
  async blobGet(k) { const r = await this.db.exec('SELECT data FROM ph_blob WHERE k=?', [k]); return r.rows[0] && r.rows[0].data ? Buffer.from(r.rows[0].data) : null; }
  async blobDel(k) { await this.db.exec('DELETE FROM ph_blob WHERE k=?', [k]); }
}
module.exports = { Store };

'use strict';
/* Phytops Server – führt dieselbe Geschäftslogik wie die Desktop-App (app/js/*.js) serverseitig aus.
   Befehle der Clients werden nacheinander (Warteschlange) verarbeitet, danach wird die Änderung relational gespeichert
   und als Delta an alle Clients verteilt. Rechte, Vier-Augen-Prinzip und E-Signatur werden hier geprüft – nicht im Client. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const APP = path.join(__dirname, '..', 'app', 'js');
const LOGIC = ['skr03.js', 'core.js', 'fibu.js', 'md.js', 'rapid.js', 'procauto.js'];
const EXTRA_REMOTE = ['changePw', 'clearData', 'resetAll', 'exportJson', 'exportJSON', 'importJSON', 'rsRun', 'paRun', 'logEvent', 'setArchiveMode', 'paSaveScn', 'paDelScn'];
const NEVER = new Set(['tx', 'save', 'audit', 'loadState', 'seedDemo', 'login', 'logout', 'quickSwitch', 'glPost', 'splitBatch', 'postPI', 'taFresh', 'sendOutbox', 'dmsZip']);
const STORE_KEY = 'phytops.standalone.v1';
/* Zu einem Befehl gehörende Funktionen automatisch aus dem Quelltext bestimmen (alle, die über tx() Daten ändern) */
function remoteFns() {
  const out = new Map();
  for (const f of LOGIC) { const t = fs.readFileSync(path.join(APP, f), 'utf8'), re = /^(async )?function ([A-Za-z0-9_]+)\(/gm, idx = []; let m; while ((m = re.exec(t))) idx.push([m[2], m.index, !!m[1]]);
    idx.forEach(([n, s, a], i) => { const b = t.slice(s, i + 1 < idx.length ? idx[i + 1][1] : t.length); if (NEVER.has(n)) return; if (/\btx\(/.test(b) || EXTRA_REMOTE.includes(n)) out.set(n, a); }); }
  return [...out.entries()].map(([n, a]) => ({ n, a }));
}
const u8b64 = u => Buffer.from(u.buffer, u.byteOffset, u.byteLength).toString('base64');
const enc = v => JSON.stringify(v, (k, x) => (x && ArrayBuffer.isView(x)) ? { __u8: u8b64(x) } : x);
class Engine {
  constructor(store, opts) { this.store = store; this.opts = opts || {}; this.sessions = new Map(); this.seq = 0; this.log = []; this.chain = Promise.resolve(); this.kv = {}; this.kvDirty = {}; this.fns = remoteFns(); this.names = new Set(this.fns.map(f => f.n)); }
  async start() {
    this.kv = await this.store.kvAll(); const self = this;
    const stub = { getItem: k => (k in self.kv ? self.kv[k] : null), setItem: (k, v) => { if (String(k).startsWith(STORE_KEY)) return; self.kv[k] = String(v); self.kvDirty[k] = String(v); }, removeItem: k => { if (k in self.kv) { delete self.kv[k]; self.kvDirty[k] = null; } } };
    const mem = {}; const sess = { getItem: k => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); }, removeItem: k => { delete mem[k]; } };
    const blobs = { put: async (k, b) => { await this.store.blobPut(k, Buffer.from(b)); }, get: async k => this.store.blobGet(k), del: async k => this.store.blobDel(k) };
    const ctx = vm.createContext({ localStorage: stub, sessionStorage: sess, TextEncoder, TextDecoder, console, setTimeout, clearTimeout, __blobs: blobs, __B64: (s) => Buffer.from(s, 'base64') });
    this.ctx = ctx;
    const existing = await this.store.loadAll(); if (existing) this.kv[STORE_KEY] = JSON.stringify(existing);
    vm.runInContext(`const BLOBS = { async put(k, u8) { await __blobs.put(k, u8); }, async get(k) { const b = await __blobs.get(k); return b ? new Uint8Array(b) : null; }, async del(k) { await __blobs.del(k); }, async has(k) { return !!(await this.get(k)); } };`, ctx);
    for (const f of LOGIC) {
      let src = fs.readFileSync(path.join(APP, f), 'utf8').replace(/if \(typeof module[^\n]*\n?/g, '');
      if (f === 'core.js') { const a = "const TESTDATA = () => typeof window === 'undefined' ||"; if (!src.includes(a)) throw new Error('core.js: TESTDATA-Zeile nicht gefunden'); src = src.replace(a, "const TESTDATA = () => false ||"); }
      if (f === 'fibu.js') { const a = 'const BLOBS = (() => {'; if (!src.includes(a)) throw new Error('fibu.js: BLOBS nicht gefunden'); src = src.replace(a, 'const BLOBS_LOCAL = (() => {'); }
      vm.runInContext(src, ctx, { filename: f });
    }
    vm.runInContext(`function __call(n, a, uid) { CUR = uid; try { if (typeof globalThis[n] !== 'function') throw new Error('Unbekannte Funktion ' + n); return globalThis[n](...a); } finally { CUR = null; } }
      function __login(l, p) { try { return login(l, p); } finally { CUR = null; } }`, ctx);
    this.run(`loadState({})`); delete this.kvDirty[STORE_KEY];
    this.store.buildSnap(existing || {}); const d = this.store.diff(this.S()); if (d.count || d.newTables.length) await this.store.commit(d, this.kvDirty); this.kvDirty = {};
    this.S0 = null;
  }
  run(code) { return vm.runInContext(code, this.ctx); }
  S() { return this.run('S'); }
  revive(v) { return JSON.parse(JSON.stringify(v), (k, x) => x && typeof x === 'object' && x.__u8 !== undefined ? this.mkU8(x.__u8) : x); }
  mkU8(b64) { this.ctx.__tmp = b64; return this.run('new Uint8Array(__B64(__tmp))'); }
  /* Anonymisierte Sicht für Clients (Kennwort-Hashes verlassen den Server nie) */
  sanitize(coll, row) { if (coll === 'users') return { ...row, pw: null }; return row; }
  clientState() { const S = this.S(), o = {}; for (const k of Object.keys(S)) o[k] = k === 'users' ? S.users.map(u => this.sanitize('users', u)) : S[k]; return o; }
  queue(fn) { const r = this.chain.then(fn, fn); this.chain = r.catch(() => { }); return r; }
  /* Einen Schritt ausführen, danach IMMER Änderungen speichern (auch bei Fehlern, z. B. Fehlversuche bei der Anmeldung) */
  async exec(job) {
    let res, err;
    try { res = await job(); } catch (e) { err = e; }
    try { await this.persist(); } catch (e) { await this.reload(); throw new Error('Speichern in der Datenbank fehlgeschlagen: ' + e.message); }
    if (err) throw err; return res;
  }
  async persist() {
    const S = this.S(), d = this.store.diff(S); const kv = this.kvDirty; this.kvDirty = {};
    if (!d.count && !d.newTables.length && !Object.keys(kv).length) return;
    await this.store.commit(d, kv);
    if (!d.count) return; this.seq++;
    const delta = { seq: this.seq, t: {}, s: d.s };
    for (const c of Object.keys(d.up)) (delta.t[c] = delta.t[c] || {}).up = d.up[c].map(u => [u.ord, this.sanitize(c, u.row)]);
    for (const c of Object.keys(d.del)) (delta.t[c] = delta.t[c] || {}).del = d.del[c];
    if (d.count > 3000) { delete delta.t; delete delta.s; delta.resync = true; }
    this.log.push(delta); while (this.log.length > 300) this.log.shift();
    if (d.s.settings || d.s.meta) { /* nichts weiter */ }
  }
  async reload() { const S = await this.store.loadAll(); if (S) { this.ctx.__S = S; this.run('S = __S'); this.store.buildSnap(S); } this.seq++; this.log.push({ seq: this.seq, resync: true }); }
  changesSince(since) { if (since >= this.seq) return { seq: this.seq, changes: [] }; const first = this.log.length ? this.log[0].seq : this.seq + 1; if (since + 1 < first || this.log.some(l => l.seq > since && l.resync)) return { seq: this.seq, resync: true }; return { seq: this.seq, changes: this.log.filter(l => l.seq > since) }; }
  /* ---------- Sitzungen ---------- */
  newToken(uid) { const t = require('crypto').randomBytes(24).toString('hex'); this.sessions.set(t, { uid, last: Date.now() }); return t; }
  session(token, touch) { const s = this.sessions.get(token); if (!s) return null; const S = this.S(), lim = ((S.settings && S.settings.sessionMin) || 30) * 60000 + 60000; if (Date.now() - s.last > lim) { this.sessions.delete(token); return null; } const u = S.users.find(x => x.id === s.uid); if (!u || !u.active || u.locked) { this.sessions.delete(token); return null; } if (touch !== false) s.last = Date.now(); return s; }
  login(lg, pw) { return this.queue(() => this.exec(async () => { this.ctx.__l = lg; this.ctx.__p = pw; const u = this.run('__login(__l, __p)'); return { token: this.newToken(u.id), uid: u.id }; })); }
  call(token, fn, args, since) {
    return this.queue(async () => {
      const s = this.session(token); if (!s) { const e = new Error('Sitzung abgelaufen – bitte erneut anmelden.'); e.code = 401; throw e; }
      { const u = this.S().users.find(x => x.id === s.uid); if (u && u.mustChange && fn !== 'changePw') { const e = new Error('Bitte zuerst das Startkennwort ändern.'); e.code = 403; throw e; } }
      if (!this.names.has(fn)) { const e = new Error('Unbekannter oder nicht erlaubter Befehl: ' + fn); e.code = 400; throw e; }
      let res, err; try { res = await this.exec(async () => { this.ctx.__a = this.revive(args || []); return await this.run(`__call(${JSON.stringify(fn)}, __a, ${JSON.stringify(s.uid)})`); }); } catch (e) { err = e; }
      if (fn === 'logout') this.sessions.delete(token);
      const r = { ok: !err, ...this.changesSince(since || 0) }; if (err) r.err = err.message; else r.res = res === undefined ? null : JSON.parse(enc(res)); return r;
    });
  }
  logout(token, reason) { return this.queue(() => this.exec(async () => { const s = this.sessions.get(token); if (s) { this.ctx.__r = reason || ''; this.run(`__call('logout', [__r], ${JSON.stringify(s.uid)})`); this.sessions.delete(token); } })); }
}
module.exports = { Engine, remoteFns, enc };

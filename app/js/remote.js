'use strict';
/* Phytops ERP – Serverbetrieb (ab Version 1.10.0)
   Einzelplatz: Daten lokal auf diesem Rechner (wie bisher). Server: Alle Änderungen laufen über den Phytops-Server
   (SQL-Datenbank, mehrere Clients gleichzeitig). Die Oberfläche arbeitet weiter mit einem lokalen Abbild S; jede Änderung
   (savePO, postGR …) wird zum Server geschickt, dort geprüft/gebucht, und die Änderungen aller Clients kommen als Deltas zurück. */
const REMOTE = { on: false, base: '', token: null, seq: 0, fns: [], serverVer: '', err: '' };
const CONN_KEY = 'phytops.conn', TOK_KEY = 'phytops.token';
function connCfg() { try { return JSON.parse(localStorage.getItem(CONN_KEY) || 'null'); } catch (e) { return null; } }
function xhr(method, path, body, noAuth) {
  const x = new XMLHttpRequest(); x.open(method, REMOTE.base + path, false); if (REMOTE.token && !noAuth) x.setRequestHeader('Authorization', 'Bearer ' + REMOTE.token); if (body !== undefined) x.setRequestHeader('Content-Type', 'application/json');
  try { x.send(body); } catch (e) { throw new Error('Der Phytops-Server ist nicht erreichbar (' + (REMOTE.base || location.origin) + ').'); }
  if (x.status === 0) throw new Error('Der Phytops-Server ist nicht erreichbar (' + (REMOTE.base || location.origin) + ').');
  let j = null; try { j = JSON.parse(x.responseText); } catch (e) { } return { st: x.status, j };
}
const u8enc = v => JSON.stringify(v, (k, x) => { if (x && ArrayBuffer.isView(x)) { let s = ''; const b = new Uint8Array(x.buffer, x.byteOffset, x.byteLength); for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, i + 8192)); return { __u8: btoa(s) }; } return x; });
const u8rev = v => v && typeof v === 'object' ? JSON.parse(JSON.stringify(v), (k, x) => { if (x && typeof x === 'object' && x.__u8 !== undefined) { const s = atob(x.__u8), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; } return x; }) : v;
function remoteExpired() { if (!CUR && !REMOTE.token) return; REMOTE.token = null; try { sessionStorage.removeItem(TOK_KEY); } catch (e) { } CUR = null; sess.set(null); UI.modal = null; setTimeout(() => { S = blank(false); render(); toast('Sitzung am Server abgelaufen – bitte neu anmelden.', 'err'); }, 0); }
function remoteLoadState() {
  const r = xhr('GET', '/api/state'); if (r.st === 401) { remoteExpired(); throw new Error('Sitzung abgelaufen.'); } if (!r.j || !r.j.S) throw new Error('Datenbestand konnte nicht geladen werden.');
  S = r.j.S; REMOTE.seq = r.j.seq;
}
function remoteApply(list, seq) {
  for (const d of list || []) {
    if (d.resync || d.seq !== REMOTE.seq + 1) { remoteLoadState(); return true; }
    for (const k of Object.keys(d.s || {})) S[k] = d.s[k];
    for (const coll of Object.keys(d.t || {})) {
      const key = coll === 'audit' ? 'seq' : 'id', a = S[coll] || (S[coll] = []), kf = (r, i) => String(r && r[key] != null ? r[key] : 'i' + i), t = d.t[coll];
      (t.del || []).forEach(k => { const i = a.findIndex((r, j) => kf(r, j) === k); if (i >= 0) a.splice(i, 1); });
      (t.up || []).slice().sort((x, y) => x[0] - y[0]).forEach(([ord, row]) => { const k = kf(row, ord), i = a.findIndex((r, j) => kf(r, j) === k); if (i >= 0) a.splice(i, 1); a.splice(Math.min(ord, a.length), 0, row); });
    }
    REMOTE.seq = d.seq;
  }
  return false;
}
function remoteResult(r) { /* gemeinsame Auswertung der Serverantwort */
  const j = r.j || {}; if (r.st === 401 || j.expired) { remoteExpired(); throw new Error(j.err || 'Sitzung abgelaufen – bitte erneut anmelden.'); }
  if (j.changes || j.resync) remoteApply(j.resync ? [{ resync: true }] : j.changes);
  if (!j.ok) throw new Error(j.err || 'Serverfehler (' + r.st + ')'); return u8rev(j.res);
}
function rcall(n, args) { return remoteResult(xhr('POST', '/api/cmd', u8enc({ fn: n, args, since: REMOTE.seq }))); }
async function rcallAsync(n, args) {
  let resp; try { resp = await fetch(REMOTE.base + '/api/cmd', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + REMOTE.token }, body: u8enc({ fn: n, args, since: REMOTE.seq }) }); } catch (e) { throw new Error('Der Phytops-Server ist nicht erreichbar.'); }
  return remoteResult({ st: resp.status, j: await resp.json().catch(() => null) });
}
function remoteInit() {
  const c = connCfg(); let base = '';
  if (c && c.url) base = c.url.replace(/\/+$/, '');
  else if (c && c.mode === 'local') return false;
  else if (/^https?:$/.test(location.protocol)) base = '';
  else return false;
  REMOTE.base = base; let m; try { m = xhr('GET', '/api/meta', undefined, true); } catch (e) { if (c && c.url) { REMOTE.err = e.message; REMOTE.on = true; return true; } return false; }
  if (!m.j || !m.j.server) { if (c && c.url) { REMOTE.err = 'Unter dieser Adresse läuft kein Phytops-Server.'; REMOTE.on = true; return true; } return false; }
  REMOTE.on = true; REMOTE.fns = m.j.fns; REMOTE.serverVer = m.j.appVer; try { REMOTE.token = sessionStorage.getItem(TOK_KEY); } catch (e) { }
  if (m.j.appVer !== APP_VERSION) REMOTE.err = 'Programmversion passt nicht zum Server (Client ' + APP_VERSION + ', Server ' + m.j.appVer + '). Bitte Client aktualisieren.';
  /* Speichern ist Sache des Servers */
  save = function () { };
  REMOTE.fns.forEach(f => { const orig = window[f.n]; if (typeof orig !== 'function') return;
    window[f.n] = f.a ? function (...a) { return (!REMOTE.on || SANDBOX) ? orig.apply(this, a) : rcallAsync(f.n, a); } : function (...a) { return (!REMOTE.on || SANDBOX) ? orig.apply(this, a) : rcall(f.n, a); }; });
  loadState = function () { if (REMOTE.token && !REMOTE.err) { try { remoteLoadState(); return; } catch (e) { REMOTE.token = null; } } S = blank(false); CUR = null; };
  login = function (lg, pw) {
    if (REMOTE.err) throw new Error(REMOTE.err); const r = xhr('POST', '/api/login', JSON.stringify({ login: lg, password: pw }), true);
    if (!r.j || !r.j.ok) throw new Error((r.j && r.j.err) || 'Anmeldung fehlgeschlagen.'); REMOTE.token = r.j.token; try { sessionStorage.setItem(TOK_KEY, r.j.token); } catch (e) { }
    remoteLoadState(); CUR = r.j.uid; sess.set({ uid: CUR, ts: Date.now() }); return me();
  };
  logout = function () { if (REMOTE.token) { try { xhr('POST', '/api/logout', '{}'); } catch (e) { } } REMOTE.token = null; try { sessionStorage.removeItem(TOK_KEY); } catch (e) { } CUR = null; sess.set(null); S = blank(false); };
  quickSwitch = function () { throw new Error('Im Serverbetrieb nicht verfügbar.'); };
  const t0 = touch, ping = { t: 0 };
  touch = function () { t0(); if (REMOTE.token && Date.now() - ping.t > 60000) { ping.t = Date.now(); fetch(REMOTE.base + '/api/ping', { headers: { Authorization: 'Bearer ' + REMOTE.token } }).then(r => { if (r.status === 401) remoteExpired(); }).catch(() => { }); } };
  /* Dokumente/Bilder liegen auf dem Server */
  const H = () => ({ Authorization: 'Bearer ' + REMOTE.token }), bu = k => REMOTE.base + '/api/blob/' + encodeURIComponent(k);
  BLOBS.put = async (k, u8) => { await fetch(bu(k), { method: 'PUT', headers: H(), body: u8 }); };
  BLOBS.get = async k => { const r = await fetch(bu(k), { headers: H() }); return r.ok ? new Uint8Array(await r.arrayBuffer()) : null; };
  BLOBS.del = async k => { await fetch(bu(k), { method: 'DELETE', headers: H() }); };
  BLOBS.has = async k => !!(await BLOBS.get(k));
  /* Änderungen anderer Anwender laufend übernehmen */
  setInterval(async () => {
    if (!REMOTE.token || !CUR || document.hidden) return;
    try { const r = await fetch(REMOTE.base + '/api/changes?since=' + REMOTE.seq, { headers: H() }); if (r.status === 401) return remoteExpired(); const j = await r.json(); if (j.resync) { remoteLoadState(); REMOTE.dirty = true; } else if (j.changes && j.changes.length) { remoteApply(j.changes, j.seq); REMOTE.dirty = true; } } catch (e) { return; }
    if (REMOTE.dirty && !UI.modal && !/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || '')) { REMOTE.dirty = false; render(); }
  }, 3000);
  return true;
}
const connLabel = () => REMOTE.on ? 'Server' + (REMOTE.base ? ' (' + REMOTE.base + ')' : ' (dieser Server)') : 'Einzelplatz (lokal)';
Object.assign(A, { conn() {
  const c = connCfg(), cur = c && c.url ? c.url : '', v = prompt('Betriebsart wählen:\n\n• Server-Adresse eingeben, z. B. https://erp-server:8443\n• Leer lassen = Einzelplatz (Daten lokal auf diesem Rechner)', cur); if (v === null) return;
  try { if (v.trim()) localStorage.setItem(CONN_KEY, JSON.stringify({ url: v.trim() })); else localStorage.setItem(CONN_KEY, JSON.stringify({ mode: 'local' })); } catch (e) { }
  location.reload(); } });
remoteInit();

'use strict';
/* Phytops Server – HTTP(S)-Dienst: liefert die Web-App aus und nimmt Befehle der Clients entgegen.
   Start:  node server/server.js [Pfad/zu/server-config.json]      (siehe server/server-config.example.json) */
const http = require('http'), https = require('https'), fs = require('fs'), path = require('path'), zlib = require('zlib');
const { Store } = require('./store'), { Engine, enc } = require('./engine'), dbm = require('./db');
const APPDIR = path.join(__dirname, '..', 'app'), MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };
function loadConfig(file) { const c = file && fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {}; return Object.assign({ port: 8443, db: { type: 'sqlite', file: path.join(process.cwd(), 'phytops.db') }, tls: null, serveApp: true, maxBodyMB: 60 }, c); }
async function createServer(cfg) {
  const db = cfg.db.type === 'mssql' ? dbm.mssqlDb(cfg.db.options) : dbm.sqliteDb(cfg.db.file);
  const store = new Store(db, JSON.parse(fs.readFileSync(path.join(__dirname, 'schema.json'), 'utf8'))); await store.init();
  const eng = new Engine(store, cfg); await eng.start();
  const send = (res, code, body, type, req) => { const buf = Buffer.isBuffer(body) ? body : Buffer.from(typeof body === 'string' ? body : enc(body)); const h = { 'Content-Type': type || 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS' };
    if (buf.length > 2048 && req && /gzip/.test(req.headers['accept-encoding'] || '')) { h['Content-Encoding'] = 'gzip'; res.writeHead(code, h); res.end(zlib.gzipSync(buf)); } else { res.writeHead(code, h); res.end(buf); } };
  const body = req => new Promise((ok, no) => { const ch = []; let n = 0; req.on('data', d => { n += d.length; if (n > cfg.maxBodyMB * 1048576) { no(new Error('Anfrage zu groß')); req.destroy(); } else ch.push(d); }); req.on('end', () => ok(Buffer.concat(ch))); req.on('error', no); });
  const tok = req => { const a = req.headers.authorization || ''; return a.startsWith('Bearer ') ? a.slice(7) : ''; };
  const handler = async (req, res) => {
    const url = new URL(req.url, 'http://x'), p = url.pathname;
    try {
      if (req.method === 'OPTIONS') return send(res, 204, '', 'text/plain');
      if (p === '/api/meta') return send(res, 200, { server: true, appVer: eng.run('APP_VERSION'), fns: eng.fns, seq: eng.seq }, null, req);
      if (p === '/api/login' && req.method === 'POST') { const b = JSON.parse((await body(req)).toString() || '{}'); try { const r = await eng.login(String(b.login || ''), String(b.password || '')); return send(res, 200, { ok: true, ...r, seq: eng.seq }, null, req); } catch (e) { return send(res, 200, { ok: false, err: e.message }, null, req); } }
      if (p.startsWith('/api/')) {
        const t = tok(req); if (!eng.session(t, p === '/api/ping')) return send(res, 401, { ok: false, err: 'Sitzung abgelaufen – bitte erneut anmelden.', expired: true }, null, req);
        if (p === '/api/ping') return send(res, 200, { ok: true, seq: eng.seq }, null, req);
        if (p === '/api/state') return send(res, 200, { seq: eng.seq, S: eng.clientState() }, null, req);
        if (p === '/api/changes') return send(res, 200, eng.changesSince(+url.searchParams.get('since') || 0), null, req);
        if (p === '/api/cmd' && req.method === 'POST') { const b = JSON.parse((await body(req)).toString()); try { const r = await eng.call(t, String(b.fn), b.args, +b.since || 0); return send(res, 200, r, null, req); } catch (e) { return send(res, e.code || 500, { ok: false, err: e.message, expired: e.code === 401 }, null, req); } }
        if (p === '/api/logout' && req.method === 'POST') { const b = JSON.parse((await body(req)).toString() || '{}'); await eng.logout(t, b.reason); return send(res, 200, { ok: true }, null, req); }
        if (p.startsWith('/api/blob/')) { const k = decodeURIComponent(p.slice(10));
          if (req.method === 'GET') { const b = await store.blobGet(k); return b ? send(res, 200, b, 'application/octet-stream') : send(res, 404, { ok: false }); }
          if (req.method === 'PUT') { await store.blobPut(k, await body(req)); return send(res, 200, { ok: true }); }
          if (req.method === 'DELETE') { await store.blobDel(k); return send(res, 200, { ok: true }); } }
        return send(res, 404, { ok: false, err: 'Unbekannte Adresse' }, null, req);
      }
      if (!cfg.serveApp) return send(res, 404, 'nicht gefunden', 'text/plain');
      let f = path.normalize(path.join(APPDIR, p === '/' ? 'index.html' : p)); if (!f.startsWith(APPDIR) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return send(res, 404, 'nicht gefunden', 'text/plain');
      const buf = fs.readFileSync(f); res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-cache' }); res.end(buf);
    } catch (e) { try { send(res, 500, { ok: false, err: String(e.message || e) }); } catch (_) { } }
  };
  const srv = cfg.tls ? https.createServer(cfg.tls.pfx ? { pfx: fs.readFileSync(cfg.tls.pfx), passphrase: cfg.tls.passphrase || '' } : { cert: fs.readFileSync(cfg.tls.cert), key: fs.readFileSync(cfg.tls.key) }, handler) : http.createServer(handler);
  return { srv, eng, store, db, listen: () => new Promise(r => srv.listen(cfg.port, cfg.host || '0.0.0.0', () => r(srv.address().port))), close: async () => { await new Promise(r => srv.close(r)); await db.close(); } };
}
module.exports = { createServer, loadConfig };
if (require.main === module) {
  const cfg = loadConfig(process.argv[2] || path.join(process.cwd(), 'server-config.json'));
  createServer(cfg).then(async s => { const port = await s.listen(); console.log(`Phytops Server ${s.eng.run('APP_VERSION')} läuft auf ${cfg.tls ? 'https' : 'http'}://<Servername>:${port}  (Datenbank: ${cfg.db.type})`); if (!cfg.tls) console.log('HINWEIS: Ohne TLS werden Kennwörter unverschlüsselt übertragen – nur im geschützten Netz verwenden oder "tls" konfigurieren.'); })
    .catch(e => { console.error('Start fehlgeschlagen:', e.message); process.exit(1); });
}

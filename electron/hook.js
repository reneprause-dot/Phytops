'use strict';
/* Webhook-Versand (läuft im Hauptprozess der Windows-App): nur HTTPS, Zeitlimit, keine Weiterleitungen, HMAC-SHA-256-Signatur. */
const https = require('https'), crypto = require('crypto'), { URL } = require('url');
function postJson(url, body, secret, opts) {
  opts = opts || {};
  return new Promise(resolve => {
    let u; try { u = new URL(url); } catch (e) { return resolve({ ok: false, error: 'Ungültige Adresse' }); }
    if (u.protocol !== 'https:') return resolve({ ok: false, error: 'Nur https:// ist erlaubt' });
    if (u.username || u.password) return resolve({ ok: false, error: 'Zugangsdaten in der Adresse sind nicht erlaubt' });
    const data = Buffer.from(String(body), 'utf8'); if (data.length > 1048576) return resolve({ ok: false, error: 'Nachricht zu groß' });
    const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': data.length, 'User-Agent': 'Phytops-ERP-Webhook/1' };
    if (secret) headers['X-Phytops-Signature'] = 'sha256=' + crypto.createHmac('sha256', String(secret)).update(data).digest('hex');
    let done = false; const fin = r => { if (!done) { done = true; resolve(r); } };
    const req = https.request({ method: 'POST', hostname: u.hostname, port: u.port || 443, path: u.pathname + u.search, headers, timeout: opts.timeout || 15000, rejectUnauthorized: opts.rejectUnauthorized !== false }, res => {
      let n = 0; res.on('data', c => { n += c.length; if (n > 65536) res.destroy(); }); res.on('end', () => fin({ ok: res.statusCode >= 200 && res.statusCode < 300, status: res.statusCode, error: res.statusCode >= 200 && res.statusCode < 300 ? '' : 'HTTP ' + res.statusCode })); res.on('error', e => fin({ ok: false, error: String(e.message) })); res.on('close', () => fin({ ok: res.statusCode >= 200 && res.statusCode < 300, status: res.statusCode }));
    });
    req.on('timeout', () => { req.destroy(); fin({ ok: false, error: 'Zeitüberschreitung' }); }); req.on('error', e => fin({ ok: false, error: String(e.message || e) }));
    req.write(data); req.end();
  });
}
module.exports = { postJson };

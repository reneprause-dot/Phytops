'use strict';
/* Minimaler SMTP-Client (ohne Fremdpakete): Implicit-TLS (465), STARTTLS (587), unverschlüsselt (nur interne Relays). AUTH PLAIN/LOGIN. */
const net = require('net'), tls = require('tls');

function sendRaw(cfg, raw, from, rcpts) {
  return new Promise((resolve, reject) => {
    const timeoutMs = cfg.timeout || 30000;
    let sock, buf = '', waiter = null, done = false, lines = [];
    const fail = e => { if (done) return; done = true; try { sock && sock.destroy(); } catch (x) { } reject(e instanceof Error ? e : new Error(String(e))); };
    const timer = setTimeout(() => fail(new Error('Zeitüberschreitung bei der Verbindung zum Mailserver.')), timeoutMs);
    const onData = d => {
      buf += d.toString('utf8'); let i;
      while ((i = buf.indexOf('\r\n')) >= 0) { lines.push(buf.slice(0, i)); buf = buf.slice(i + 2); }
      pump();
    };
    function pump() { /* komplette Antwort = letzte Zeile "NNN " */
      if (!waiter) return; const last = lines[lines.length - 1]; if (last && /^\d{3} /.test(last)) { const w = waiter; waiter = null; const r = { code: +last.slice(0, 3), text: lines.join('\n') }; lines = []; w(r); }
    }
    const read = () => new Promise(r => { waiter = r; pump(); });
    const cmd = async (c, ok, hide) => { sock.write(c + '\r\n'); const r = await read(); if (!ok.includes(r.code)) throw new Error('Mailserver: ' + (hide ? c.split(' ')[0] : c.split(' ')[0]) + ' abgelehnt – ' + r.text.replace(/\n/g, ' ').slice(0, 200)); return r; };
    const tlsOpts = () => ({ host: cfg.host, servername: net.isIP(cfg.host) ? undefined : cfg.host, rejectUnauthorized: !cfg.allowSelfSigned });
    const attach = s => { sock = s; sock.on('data', onData); sock.on('error', fail); sock.on('close', () => { if (!done && waiter) fail(new Error('Verbindung vom Mailserver geschlossen.')); }); };
    (async () => {
      try {
        if (cfg.security === 'ssl') { await new Promise((res, rej) => { const s = tls.connect({ ...tlsOpts(), port: cfg.port }, res); s.once('error', rej); attach(s); }); }
        else { await new Promise((res, rej) => { const s = net.connect({ host: cfg.host, port: cfg.port }, res); s.once('error', rej); attach(s); }); }
        let r = await read(); if (r.code !== 220) throw new Error('Mailserver meldet sich nicht korrekt: ' + r.text);
        const me = cfg.clientName || 'phytops.local';
        let ehlo = await cmd('EHLO ' + me, [250]);
        if (cfg.security === 'starttls') {
          if (!/STARTTLS/i.test(ehlo.text)) throw new Error('Der Server bietet kein STARTTLS an (Verschlüsselung nicht möglich).');
          await cmd('STARTTLS', [220]); sock.removeListener('data', onData);
          const s2 = await new Promise((res, rej) => { const s = tls.connect({ ...tlsOpts(), socket: sock }, () => res(s)); s.once('error', rej); });
          attach(s2); buf = ''; lines = []; ehlo = await cmd('EHLO ' + me, [250]);
        }
        if (cfg.user) {
          if (cfg.security === 'none' && !cfg.allowPlainAuth) throw new Error('Anmeldung ohne Verschlüsselung ist nicht erlaubt.');
          const pl = Buffer.from('\0' + cfg.user + '\0' + (cfg.pass || '')).toString('base64');
          if (/AUTH[^\n]*PLAIN/i.test(ehlo.text)) await cmd('AUTH PLAIN ' + pl, [235], true);
          else if (/AUTH[^\n]*LOGIN/i.test(ehlo.text)) { await cmd('AUTH LOGIN', [334]); await cmd(Buffer.from(cfg.user).toString('base64'), [334]); await cmd(Buffer.from(cfg.pass || '').toString('base64'), [235], true); }
          else throw new Error('Der Server bietet kein unterstütztes Anmeldeverfahren (PLAIN/LOGIN) an.');
        }
        await cmd('MAIL FROM:<' + from + '>', [250]);
        for (const rc of rcpts) await cmd('RCPT TO:<' + rc + '>', [250, 251]);
        await cmd('DATA', [354]);
        sock.write(raw.replace(/\r?\n/g, '\r\n').replace(/^\./gm, '..') + (raw.endsWith('\n') ? '' : '\r\n') + '.\r\n');
        const fin = await read(); if (fin.code !== 250) throw new Error('Mailserver hat die Nachricht abgelehnt: ' + fin.text.replace(/\n/g, ' ').slice(0, 200));
        try { sock.write('QUIT\r\n'); } catch (e) { }
        done = true; clearTimeout(timer); sock.end(); resolve({ ok: true, response: fin.text });
      } catch (e) { clearTimeout(timer); fail(e); }
    })();
  });
}
module.exports = { sendRaw };

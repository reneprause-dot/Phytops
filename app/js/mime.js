'use strict';
/* Phytops ERP – MIME-Aufbau (E-Mail mit Anhängen). Wird in der App (.eml-Export) und im Desktop-Hauptprozess (SMTP) genutzt. */
(function (root) {
  const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  function toBytes(x) { if (typeof x === 'string') return new TextEncoder().encode(x); return x; }
  function b64(bytes) {
    let o = ''; const n = bytes.length;
    for (let i = 0; i < n; i += 3) {
      const a = bytes[i], b = i + 1 < n ? bytes[i + 1] : 0, c = i + 2 < n ? bytes[i + 2] : 0;
      o += B64[a >> 2] + B64[((a & 3) << 4) | (b >> 4)] + (i + 1 < n ? B64[((b & 15) << 2) | (c >> 6)] : '=') + (i + 2 < n ? B64[c & 63] : '=');
    }
    return o;
  }
  const wrap = s => s.replace(/(.{76})/g, '$1\r\n').replace(/\r\n$/, '');
  const encWord = s => /^[\x20-\x7e]*$/.test(s) ? s : '=?UTF-8?B?' + b64(toBytes(s)) + '?=';
  const addr = (mail, name) => name ? encWord(name).replace(/[<>"]/g, '') + ' <' + mail + '>' : mail;
  const list = x => (Array.isArray(x) ? x : String(x || '').split(/[;,]\s*/)).map(s => s.trim()).filter(Boolean);
  const safeName = n => String(n).replace(/[^\w.\- äöüÄÖÜß]/g, '_');
  /* m: {from, fromName, to, cc, bcc, replyTo, subject, text, attachments:[{name, mime, bytes}], host} */
  function buildMime(m) {
    const bnd = '=_MC_' + Math.random().toString(36).slice(2) + Date.now().toString(36);
    const id = '<' + Date.now().toString(36) + '.' + Math.random().toString(36).slice(2) + '@' + ((m.from || 'x@localhost').split('@')[1] || 'localhost') + '>';
    const h = [];
    h.push('Date: ' + (m.date || new Date()).toUTCString().replace('GMT', '+0000'));
    h.push('From: ' + addr(m.from, m.fromName)); h.push('To: ' + list(m.to).join(', '));
    if (list(m.cc).length) h.push('Cc: ' + list(m.cc).join(', '));
    if (m.replyTo) h.push('Reply-To: ' + m.replyTo);
    h.push('Subject: ' + encWord(String(m.subject || '').replace(/[\r\n]+/g, ' ')));
    h.push('Message-ID: ' + id); h.push('MIME-Version: 1.0'); h.push('X-Mailer: Phytops ERP');
    const att = m.attachments || [];
    const text = wrap(b64(toBytes(String(m.text || '').replace(/\r?\n/g, '\r\n'))));
    let body;
    if (!att.length) { h.push('Content-Type: text/plain; charset=UTF-8'); h.push('Content-Transfer-Encoding: base64'); body = text; }
    else {
      h.push('Content-Type: multipart/mixed; boundary="' + bnd + '"');
      body = '--' + bnd + '\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n' + text + '\r\n';
      att.forEach(a => { const n = safeName(a.name); body += '--' + bnd + '\r\nContent-Type: ' + (a.mime || 'application/octet-stream') + '; name="' + n + '"\r\nContent-Transfer-Encoding: base64\r\nContent-Disposition: attachment; filename="' + n + '"\r\n\r\n' + wrap(b64(toBytes(a.bytes))) + '\r\n'; });
      body += '--' + bnd + '--';
    }
    return { raw: h.join('\r\n') + '\r\n\r\n' + body + '\r\n', messageId: id, recipients: [...list(m.to), ...list(m.cc), ...list(m.bcc)] };
  }
  const api = { buildMime, b64 };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.MIME = api;
})(typeof window !== 'undefined' ? window : globalThis);

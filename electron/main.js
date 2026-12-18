'use strict';
/* Phytops ERP – Desktop-Hülle. Daten liegen pro Windows-Benutzer verschlüsselt (DPAPI via safeStorage) in %APPDATA%. */
const { app, BrowserWindow, ipcMain, safeStorage, shell, Menu } = require('electron');
const path = require('path'), fs = require('fs');

if (!app.requestSingleInstanceLock()) app.quit();
Menu.setApplicationMenu(null);

const dir = () => path.join(app.getPath('userData'), 'data');
const file = k => path.join(dir(), Buffer.from(k).toString('hex') + '.bin');
const canEnc = () => { try { return safeStorage.isEncryptionAvailable(); } catch (e) { return false; } };

ipcMain.on('store:enc', e => { e.returnValue = canEnc(); });
ipcMain.on('store:get', (e, k) => {
  try {
    const f = file(k); if (!fs.existsSync(f)) { e.returnValue = null; return; }
    const b = fs.readFileSync(f);
    e.returnValue = b[0] === 1 ? safeStorage.decryptString(b.subarray(1)) : b.subarray(1).toString('utf8');
  } catch (err) { e.returnValue = null; }
});
ipcMain.on('store:set', (e, k, v) => {
  try {
    fs.mkdirSync(dir(), { recursive: true });
    const enc = canEnc();
    const body = enc ? safeStorage.encryptString(v) : Buffer.from(v, 'utf8');
    const tmp = file(k) + '.tmp';
    fs.writeFileSync(tmp, Buffer.concat([Buffer.from([enc ? 1 : 0]), body]));
    fs.renameSync(tmp, file(k)); e.returnValue = true;
  } catch (err) { e.returnValue = false; }
});
ipcMain.on('store:remove', (e, k) => { try { fs.rmSync(file(k), { force: true }); } catch (err) { } e.returnValue = true; });

ipcMain.handle('mail:send', async (e, cfg, msg) => {
  try {
    const { buildMime } = require('../app/js/mime.js'); const { sendRaw } = require('./smtp.js');
    const m = buildMime({ ...msg, attachments: (msg.attachments || []).map(a => ({ name: a.name, mime: a.mime, bytes: Buffer.from(a.b64, 'base64') })) });
    const r = await sendRaw({ host: cfg.host, port: cfg.port, security: cfg.security, user: cfg.user, pass: cfg.pass, allowSelfSigned: !!cfg.allowSelfSigned }, m.raw, msg.from, m.recipients);
    return { ok: true, response: r.response };
  } catch (err) { return { ok: false, error: String(err && err.message || err) }; }
});

ipcMain.handle('hook:send', async (e, url, body, secret) => { try { return await require('./hook.js').postJson(String(url), String(body), String(secret || '')); } catch (err) { return { ok: false, error: String(err && err.message || err) }; } });

/* ---- KoSIT-Validator (optional, wird von der Pipeline beigelegt) ---- */
const os = require('os'), kosit = require('./kosit.js');
const koDir = () => app.isPackaged ? path.join(process.resourcesPath, 'kosit') : path.join(__dirname, '..', 'kosit');
ipcMain.handle('kosit:status', () => { const i = kosit.koInfo(koDir()); return { available: !!(i.jar && i.scenarios), bundledJre: i.bundledJre }; });
ipcMain.handle('kosit:validate', (e, name, b64) => kosit.validate(koDir(), name, Buffer.from(b64, 'base64')));
ipcMain.handle('kosit:open', (e, p) => { if (typeof p === 'string' && p.startsWith(os.tmpdir()) && p.endsWith('.html')) return shell.openPath(p); return 'abgelehnt'; });

let win;
function create() {
  win = new BrowserWindow({
    width: 1400, height: 900, minWidth: 900, minHeight: 600, title: 'Phytops ERP', backgroundColor: '#07211b',
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  win.loadFile(path.join(__dirname, '..', 'app', 'index.html'));
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (ev, url) => { if (!url.startsWith('file://')) ev.preventDefault(); });
}
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.whenReady().then(create);
app.on('window-all-closed', () => app.quit());

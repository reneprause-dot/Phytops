/* Phytops ERP – Service Worker (Offline-Fähigkeit, App-Shell-Cache) */
const VERSION = 'phytops-v1.11.0';
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'css/app.css', 'js/skr03.js', 'js/core.js', 'js/md.js', 'js/fibu.js', 'js/docs.js', 'js/mime.js', 'js/einvoice.js', 'js/evalidate.js', 'js/assistant.js', 'js/ui.js', 'js/forms.js', 'js/stock.js', 'js/locui.js', 'js/rapid.js', 'js/rapidui.js', 'js/mdui.js', 'js/fibuui.js', 'js/archive.js', 'js/procauto.js', 'js/procautoui.js', 'js/testauto.js', 'js/remote.js', 'icons/icon.svg', 'icons/logo.svg', 'img/bg.jpg', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  e.respondWith(fetch(r).then(res => { const cp = res.clone(); caches.open(VERSION).then(c => c.put(r, cp)); return res; }).catch(() => caches.match(r).then(m => m || caches.match('index.html'))));
});

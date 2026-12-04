// Service worker: permite instalar o app na tela inicial (PWA) e abrir a última versão sem internet.
const VERSAO = 'registro-compras-v2';
const ESSENCIAIS = ['./', './index.html', './admin.html', './css/app.css', './js/config.js', './js/util.js', './js/backend.js', './js/publico.js', './img/icon-192.png'];

self.addEventListener('install', e => { e.waitUntil(caches.open(VERSAO).then(c => c.addAll(ESSENCIAIS)).catch(() => {})); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSAO).map(k => caches.delete(k)))).then(() => self.clients.claim())); });

// Rede primeiro (dados sempre atualizados); cache só como reserva quando estiver sem internet
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(VERSAO).then(k => k.put(e.request, c)); } return r; }).catch(() => caches.match(e.request)));
});

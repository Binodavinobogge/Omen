// Service worker: tiene in cache l'interfaccia, i dati arrivano sempre dalla rete.
const CACHE = 'omen-v6';
const SHELL = ['./', 'index.html', 'css/app.css', 'manifest.webmanifest', 'js/app.js', 'js/scene.js', 'js/people.js',
  'js/data.js', 'js/pets.js', 'js/training-ui.js', 'js/layout-store.js', 'editor.html', 'css/editor.css', 'js/editor.js', 'js/house.js', 'js/textures.js', 'js/furniture.js', 'js/vendor-orbit.js', 'js/vendor/three.module.js',
  'js/vendor/three.core.js', 'icons/icon-192.png'];

self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (url.pathname.includes('/api/') || e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request).then((r) => {
    const copy = r.clone();
    caches.open(CACHE).then((c) => c.put(e.request, copy));
    return r;
  }).catch(() => caches.match(e.request)));
});

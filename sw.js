/* Application disponible sans réseau. Changer VERSION à chaque mise à jour. */
const VERSION = 'nour-app-5', TEXTES = 'nour-textes-2';
const APP = ['./', 'index.html', 'app.css', 'app.js', 'adhan.umd.js', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png', ...['amiri-quran', 'messiri', 'messiri-ext', 'sans-400', 'sans-400-ext', 'sans-600', 'sans-600-ext'].map(f => `f/${f}.woff2`)];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(APP.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('nour-') && n !== VERSION && n !== TEXTES).map(n => caches.delete(n)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request).then(n => {
    if (n.ok && u.pathname.includes('/d/')) { const c = n.clone(); caches.open(TEXTES).then(x => x.put(e.request, c)); }
    return n;
  })));
});

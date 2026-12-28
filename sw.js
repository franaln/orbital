/* Permite jugar sin internet. Con conexión siempre se busca la última versión, así que
   después de un push no hay que cambiar nada acá; la copia guardada es solo el respaldo. */
const CACHE = 'orbital-2';
const FILES = ['./', 'style.css', 'lang.js', 'universe.js', 'physics.js', 'game.js', 'manifest.webmanifest', 'img/icono-192.png', 'img/icono-512.png', 'img/icono-180.png'];
const FONTS = 'https://fonts.googleapis.com/css2?family=Barlow:wght@500;700&family=Righteous&display=swap';

async function fonts(cache) { // las letras son opcionales: si fallan, el juego usa las del teléfono
  const res = await fetch(FONTS), css = await res.clone().text();
  await cache.put(FONTS, res);
  await cache.addAll([...css.matchAll(/\/\* latin \*\/[^}]*?url\(([^)]+)\)/g)].map(m => m[1]));
}
self.addEventListener('install', e => e.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  await cache.addAll(FILES.map(f => new Request(f, { cache: 'reload' })));
  await fonts(cache).catch(() => {});
  await self.skipWaiting();
})()));
self.addEventListener('activate', e => e.waitUntil((async () => {
  // El dominio se comparte con otras páginas: solo se borran copias viejas de este juego.
  for (const k of await caches.keys()) if (k.startsWith('orbital-') && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET') return;
  const saved = () => caches.open(CACHE).then(c => c.match(req, { ignoreVary: true, ignoreSearch: url.origin === location.origin }));
  if (/^fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) { e.respondWith(saved().then(r => r || fetch(req))); return; }
  if (url.origin !== location.origin) return;
  e.respondWith((async () => {
    const stop = new AbortController(), wait = setTimeout(() => stop.abort(), 4000); // con mala señal no se espera más que esto
    try {
      const res = await fetch(req.url, { cache: 'no-cache', signal: stop.signal });
      if (res.ok) { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(req.url.split('?')[0], copy)).catch(() => {})); }
      return res;
    } catch { return (await saved()) || Response.error(); }
    finally { clearTimeout(wait); }
  })());
});

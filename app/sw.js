// Deixa o app abrir sem internet. Com internet, sempre busca a versão mais nova.
const CACHE = 'tempero-app-3';
const ARQUIVOS = ['./', 'app.js', 'loja.js', 'datas.js', 'interpretar.js', 'motor.js', 'exemplo.js', 'manifest.webmanifest', 'icone-192.png', 'icone-512.png'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARQUIVOS)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('tempero-app-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const r = await fetch(e.request, { cache: 'no-cache' });
      if (r.ok) await cache.put(e.request, r.clone());
      return r;
    } catch (erro) {
      const guardado = await cache.match(e.request, { ignoreSearch: true });
      if (guardado) return guardado;
      throw erro;
    }
  })());
});

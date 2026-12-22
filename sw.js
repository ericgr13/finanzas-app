const CACHE = 'finanzas-v27';
const ASSETS = [
  './',
  'index.html',
  'manifest.json',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'css/base.css',
  'css/layout.css',
  'css/components.css',
  'js/app.js',
  'js/tema-inicial.js',
  'js/router.js',
  'js/nav.js',
  'js/store.js',
  'js/calculos.js',
  'js/mes.js',
  'js/format.js',
  'js/ui.js',
  'js/settings.js',
  'js/importar.js',
  'js/config.js',
  'js/auth.js',
  'js/sync.js',
  'js/atajo.js',
  'js/ajustes-atajo.js',
  'js/cuenta.js',
  'js/iconos.js',
  'js/tema.js',
  'js/views/nomina.js',
  'js/views/fijos.js',
  'js/views/resumen.js',
  'js/views/queda.js',
  'js/views/gastos.js',
  'js/views/objetivos.js',
  'js/views/cuentas.js',
  'js/views/transferencias.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS.map((u) => new Request(u, { cache: 'no-cache' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Red primero (para recibir cambios), caché si no hay conexión.
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    // no-cache: pregunta siempre al servidor si hay versión nueva (evita mezclar archivos viejos y nuevos)
    fetch(req, { cache: 'no-cache' })
      .then((res) => {
        if (res.ok) {
          const copia = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copia));
        }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || caches.match('index.html')))
  );
});

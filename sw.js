/* Wizness Web: einfacher Service Worker für Offline-Ansehen (Kian 14.12.: "erstmal 1" –
   nur die Oberfläche selbst offline verfügbar machen, keine Hintergrund-Synchronisation).
   Cache-Name trägt die Build-Version, damit bei jedem Update die alte Version sauber ersetzt wird. */
const CACHE = 'wizness-1.65.0';
const CORE = ['./', 'index.html', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).catch(() => {}));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))));
  self.clients.claim();
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return; // POST/PUT (Cloud-Anbieter-Zugriffe) nie über den Cache
  const url = new URL(req.url);
  if (url.origin !== location.origin) return; // nur eigene Dateien cachen, nie pCloud/Google/Microsoft-Aufrufe

  if (req.mode === 'navigate') {
    // Seite selbst: immer die neueste Version versuchen, bei fehlender Verbindung die zwischengespeicherte zeigen
    e.respondWith(
      fetch(req).then(res => { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); return res; })
        .catch(() => caches.match(req).then(r => r || caches.match('./')))
    );
    return;
  }

  // Bibliotheken/Icons: sofort aus dem Cache (falls vorhanden), im Hintergrund aktualisieren
  e.respondWith(
    caches.match(req).then(cached => {
      const fetchPromise = fetch(req).then(res => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
        return res;
      }).catch(() => cached);
      return cached || fetchPromise;
    })
  );
});

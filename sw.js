/* Wizness Web: einfacher Service Worker für Offline-Ansehen (Kian 14.12.: "erstmal 1" –
   nur die Oberfläche selbst offline verfügbar machen, keine Hintergrund-Synchronisation).
   Cache-Name trägt die Build-Version, damit bei jedem Update die alte Version sauber ersetzt wird. */
const CACHE = 'wizness-1.70.5';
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

  // access.json (individuelle Zugangscodes, 15.12.-Fix): NIE per Cache-first ausliefern. gate.js ruft diese
  // Datei bewusst mit {cache:'no-store'} ab, weil sie sich jederzeit widerrufbar/änderbar sein soll (s. Kommentar
  // dort) – das greift aber nicht, wenn der Service Worker den fetch-Request vorher abfängt und aus seinem
  // eigenen Cache beantwortet (das ignoriert den Cache-Mode des ursprünglichen Requests komplett). Vorher lief
  // access.json über denselben Cache-first-Zweig wie Icons/Bibliotheken unten – ein frisch angelegter oder
  // geänderter Zugangscode wurde dadurch auf einem Gerät, das die Seite schon einmal geladen hatte, u. U. erst
  // nach einem zweiten Reload (Hintergrund-Aktualisierung) erkannt, nicht sofort. Immer Netzwerk zuerst versuchen,
  // nur bei fehlender Verbindung auf eine zwischengespeicherte Kopie zurückfallen (Offline-Ansehen bleibt erhalten).
  if (url.pathname.endsWith('/access.json') || url.pathname === '/access.json') {
    e.respondWith(
      fetch(req).then(res => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); } return res; })
        .catch(() => caches.match(req))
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

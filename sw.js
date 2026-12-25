// Von web_bauen.py erzeugt, nicht von Hand ändern.
const FASSUNG = "puzzle-86760d665412";
const DATEIEN = ["./", "icons/icon-180.png", "icons/icon-192.png", "icons/icon-512.png", "index.html", "js/app.js", "js/baumeister.js", "js/logik.js", "js/motive.js", "js/muster.js", "js/puzzle.js", "js/speicher.js", "js/tausch.js", "manifest.webmanifest", "motive/Ballonnacht.jpg", "motive/Ballons.jpg", "motive/Bergsee.jpg", "motive/Buntglas.jpg", "motive/Drache.jpg", "motive/Herbstwald.jpg", "motive/Kaffeehaus.jpg", "motive/Leuchtturm.jpg", "motive/mini/Ballonnacht.jpg", "motive/mini/Ballons.jpg", "motive/mini/Bergsee.jpg", "motive/mini/Buntglas.jpg", "motive/mini/Drache.jpg", "motive/mini/Herbstwald.jpg", "motive/mini/Kaffeehaus.jpg", "motive/mini/Leuchtturm.jpg", "motive/mini/Nachtstadt.jpg", "motive/mini/Obstmarkt.jpg", "motive/mini/Papageien.jpg", "motive/mini/Schmetterlinge.jpg", "motive/mini/Unterwasser.jpg", "motive/mini/Weltall.jpg", "motive/Nachtstadt.jpg", "motive/Obstmarkt.jpg", "motive/Papageien.jpg", "motive/Schmetterlinge.jpg", "motive/Unterwasser.jpg", "motive/Weltall.jpg", "style.css"];
self.addEventListener("install", e => e.waitUntil(caches.open(FASSUNG).then(c => c.addAll(DATEIEN.map(d => new Request(d, { cache: "reload" })))).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(l => Promise.all(l.filter(n => n.startsWith("puzzle-") && n !== FASSUNG).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(FASSUNG).then(c => c.match(e.request, { ignoreSearch: true })).then(a => a || fetch(e.request)));
});

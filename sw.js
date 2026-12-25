// Von web_bauen.py erzeugt, nicht von Hand ändern.
const FASSUNG = "puzzle-20261225-f22b9e";
const DATEIEN = ["./", "manifest.webmanifest", "icons/icon-180.png", "icons/icon-192.png", "icons/icon-512.png", "motive/Ballonnacht.jpg", "motive/Ballons.jpg", "motive/Bergsee.jpg", "motive/Buntglas.jpg", "motive/Drache.jpg", "motive/Herbstwald.jpg", "motive/Kaffeehaus.jpg", "motive/Leuchtturm.jpg", "motive/Nachtstadt.jpg", "motive/Obstmarkt.jpg", "motive/Papageien.jpg", "motive/Schmetterlinge.jpg", "motive/Unterwasser.jpg", "motive/Weltall.jpg", "motive/mini/Ballonnacht.jpg", "motive/mini/Ballons.jpg", "motive/mini/Bergsee.jpg", "motive/mini/Buntglas.jpg", "motive/mini/Drache.jpg", "motive/mini/Herbstwald.jpg", "motive/mini/Kaffeehaus.jpg", "motive/mini/Leuchtturm.jpg", "motive/mini/Nachtstadt.jpg", "motive/mini/Obstmarkt.jpg", "motive/mini/Papageien.jpg", "motive/mini/Schmetterlinge.jpg", "motive/mini/Unterwasser.jpg", "motive/mini/Weltall.jpg"];
// Eine Antwort nach Umleitung lehnt Safari für Seitenaufrufe ab, deshalb als neue Antwort ablegen.
const rein = a => a.redirected ? a.blob().then(b => new Response(b, { status: 200, headers: { "Content-Type": a.headers.get("Content-Type") || "" } })) : Promise.resolve(a);
const lege = (c, d, a) => rein(a).then(r => c.put(d, r)).catch(() => {});
self.addEventListener("install", e => {
  self.skipWaiting();
  e.waitUntil(caches.open(FASSUNG).then(c => Promise.all(DATEIEN.map(d => fetch(new Request(d, { cache: "reload" })).then(a => a.ok ? lege(c, d, a) : null).catch(() => null)))));
});
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(l => Promise.all(l.filter(n => n.startsWith("puzzle-") && n !== FASSUNG).map(n => caches.delete(n)))).then(() => self.clients.claim())));
// Mit Netz kommt immer die aktuelle Fassung, ohne Netz die gespeicherte. Bilder zuerst vom Gerät.
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin || u.pathname.endsWith("/neu.html")) return;
  const seite = e.request.mode === "navigate", gespeichert = () => caches.match(seite ? "./" : e.request, { ignoreSearch: true });
  const netz = () => fetch(e.request).then(a => { if (a.ok && !a.redirected) { const k = a.clone(); caches.open(FASSUNG).then(c => c.put(seite ? "./" : u.pathname, k)).catch(() => {}); } return a; });
  if (/\/(motive|icons)\//.test(u.pathname)) { e.respondWith(gespeichert().then(a => a || netz())); return; }
  e.respondWith(new Promise((ja, nein) => {
    const uhr = setTimeout(() => gespeichert().then(a => a && ja(a)), 4000);
    netz().then(a => { clearTimeout(uhr); ja(a); }, f => { clearTimeout(uhr); gespeichert().then(a => a ? ja(a) : nein(f), nein); });
  }));
});

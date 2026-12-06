/* =====================================================================
   sw.js – Service Worker (Stufe 6): macht PokéKompass offline nutzbar
   ---------------------------------------------------------------------
   Läuft nur über https oder localhost, nicht per Doppelklick (file://).
   - App-Dateien: erst das Netz (dann ist jede neue Version sofort da),
     ohne Netz oder bei langsamem Netz aus dem Speicher.
   - Schriften und Pokémon-Bilder: aus dem Speicher, sonst einmal laden und merken.
   - PokéAPI-Daten speichert die App selbst (js/api.js, IndexedDB).
   Neue Datei in index.html? Dann auch unten in APP_FILES eintragen
   (ein Logik-Test prüft das).
   ===================================================================== */
const APP_CACHE = "pk-app-v7";
const SPRITE_CACHE = "pk-sprites-v1";
const FONT_CACHE = "pk-fonts-v1";
const FONT_CSS = "https://fonts.googleapis.com/css2?family=Tiny5&family=VT323&display=swap";
const NET_WAIT = 3000;   // so lange aufs Netz warten, dann den Speicher nehmen

const APP_FILES = [
  "./", "index.html", "manifest.webmanifest",
  "css/tokens.css", "css/style.css",
  "data/pokemon.js", "data/places.js", "data/maps.js", "data/extras.js",
  "js/rules.js", "js/icons.js", "js/api.js", "js/profile.js", "js/team.js", "js/coach.js",
  "js/evolution.js", "js/advisor.js", "js/places.js", "js/offline.js", "js/vendor/qrcode.js", "js/sprites.js", "js/app.js",
  "img/favicon.svg", "img/icon-180.png", "img/icon-192.png", "img/icon-512.png",
];

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const app = await caches.open(APP_CACHE);
    await app.addAll(APP_FILES);
    // Schriften gleich mitnehmen: erst die CSS-Datei, dann die Schriftdateien darin
    try {
      const fonts = await caches.open(FONT_CACHE);
      const css = await fetch(FONT_CSS, { mode: "cors" });
      if (css.ok) {
        await fonts.put(FONT_CSS, css.clone());
        const urls = [...(await css.text()).matchAll(/url\((https:[^)]+)\)/g)].map(m => m[1]);
        await Promise.all(urls.map(u => fonts.add(new Request(u, { mode: "cors" })).catch(() => {})));
      }
    } catch { /* ohne Netz beim Installieren: Schriften kommen beim nächsten Laden */ }
    self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  const keep = [APP_CACHE, SPRITE_CACHE, FONT_CACHE];
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (!keep.includes(key)) await caches.delete(key);
    await self.clients.claim();
  })());
});

// Erst das Netz, nach NET_WAIT oder ohne Netz der Speicher
async function networkFirst(request) {
  const cache = await caches.open(APP_CACHE);
  // "no-cache": beim Server nachfragen, ob es eine neue Version gibt (sonst liefert der Browser-Zwischenspeicher alte Dateien)
  const fromNet = fetch(request, { cache: "no-cache" }).then(resp => {
    if (resp.ok) cache.put(request, resp.clone());
    return resp;
  });
  const timeout = new Promise(done => setTimeout(done, NET_WAIT));
  try {
    const first = await Promise.race([fromNet, timeout]);
    if (first) return first;
  } catch { /* kein Netz */ }
  const cached = await cache.match(request, { ignoreSearch: true });
  return cached || fromNet;
}

// Erst der Speicher, sonst laden und merken
async function cacheFirst(cacheName, request) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) return cached;
  const resp = await fetch(request);
  if (resp.ok || resp.type === "opaque") cache.put(request, resp.clone());
  return resp;
}

self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin) event.respondWith(networkFirst(req));
  else if (url.hostname === "raw.githubusercontent.com") event.respondWith(cacheFirst(SPRITE_CACHE, req));
  else if (url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com") event.respondWith(cacheFirst(FONT_CACHE, req));
  // alles andere (PokéAPI) geht normal ans Netz
});

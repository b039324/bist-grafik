// BIST Mobil service worker: önce ağ, olmazsa önbellek.
// Sadece kendi sitenin dosyalarını önbelleğe alır. Worker (veri) istekleri
// şifre içerdiği için önbelleğe ALINMAZ.
const CACHE = "bist-mobil-v19"; // her pakette bir artır: telefon eski dosyaları temizler
const ASSETS = ["./", "./index.html", "./mobil.css?v=19", "./mobil.js?v=19", "./manifest.json", "./icon-192.png", "./icon-512.png"];

self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).catch(() => {}));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const u = new URL(req.url);
  if (u.origin !== self.location.origin) return; // farkli origin veri istekleri gecsin
  if (u.pathname.startsWith("/api/") || u.pathname.includes("/api/")) return; // ayni-origin API istekleri ASLA onbellege alinmaz
  e.respondWith(
    fetch(req, { cache: "no-cache" }) // tarayıcı HTTP önbelleğini atla: her seferinde sunucuya sor
      .then((res) => {
        if (res && res.status === 200) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
        return res;
      })
      .catch(() => caches.match(req))
  );
});

// Service worker do FinOS: funciona offline e pega a versão nova quando houver internet.
// Só mexe nos caches "finos-*" — o app do iPhone (mesmo domínio) usa outro cache e não é afetado.
const CACHE = "finos-v3";
const FILES = ["./", "./index.html", "./site.css", "./motor.js", "./ia.js", "./fx.js", "./nuvem.js", "./config.js", "./site.js", "./manifest.webmanifest",
  "./logo.svg", "./icon-192.png", "./icon-512.png", "./icon-maskable-512.png", "./apple-touch-icon.png"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x.startsWith("finos-") && x !== CACHE).map((x) => caches.delete(x))))); self.clients.claim(); });
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);   // guarda o site e a biblioteca do Supabase (CDN); a API de dados nunca é guardada
  if (e.request.method !== "GET" || (u.origin !== location.origin && u.host !== "cdn.jsdelivr.net")) return;
  e.respondWith(fetch(e.request).then((res) => { const cp = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, cp)); return res; })
    .catch(() => caches.match(e.request, { ignoreSearch: true })));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(clients.matchAll({ type: "window" }).then((l) => (l.length ? l[0].focus() : clients.openWindow("./index.html"))));
});

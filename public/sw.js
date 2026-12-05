// UrbanCuts · service worker
// Hace que la app instalada abra rápido y muestre un aviso si no hay internet.
// Nunca guarda en caché páginas con datos (turnos, panel): siempre se piden al servidor.

const VERSION = "uc-v2";
const STATIC = `${VERSION}-static`;
const OFFLINE = "/offline";

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(STATIC).then((c) => c.addAll([OFFLINE, "/icons/icon-192.png"])));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k))))
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return; // reservas, login y acciones: siempre directo al servidor
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Archivos del sitio con nombre versionado (JS, CSS, fuentes): caché primero.
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) caches.open(STATIC).then((c) => c.put(req, res.clone()));
            return res;
          })
      )
    );
    return;
  }

  // Páginas: siempre de internet; si no hay conexión, la pantalla de "sin conexión".
  if (req.mode === "navigate") {
    event.respondWith(fetch(req).catch(() => caches.match(OFFLINE)));
  }
});

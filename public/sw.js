// UrbanCuts · service worker
// Hace que la app instalada abra rápido y muestre un aviso si no hay internet.
// Nunca guarda en caché páginas con datos (turnos, panel): siempre se piden al servidor.

const VERSION = "uc-v5";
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

// ---------- Notificaciones push (dueño y barberos) ----------
self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = { title: "UrbanCuts", body: event.data ? event.data.text() : "" }; }
  const title = data.title || "UrbanCuts";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || "",
      icon: "/icons/icon-192.png",
      badge: "/icons/badge-96.png",
      tag: data.tag || undefined,
      renotify: Boolean(data.tag),
      data: { url: data.url || "/panel" },
      vibrate: [120, 60, 120],
    })
  );
});

// Al tocar el aviso: abre (o trae al frente) la app en la agenda de ese día.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL((event.notification.data && event.notification.data.url) || "/panel", self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((wins) => {
      for (const w of wins) {
        if (new URL(w.url).origin === self.location.origin && "focus" in w) {
          return w.focus().then((f) => (f && "navigate" in f ? f.navigate(url) : f));
        }
      }
      return self.clients.openWindow(url);
    })
  );
});

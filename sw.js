// Service worker do app: abre offline com o que já foi visto.
// Estratégia: rede primeiro (sempre atualizado) e, sem internet, usa o que está guardado.
const VERSAO = "sinal-push-v62-departamentos";
const SO_CACHE_ESTATICO = /^https:\/\/www\.gstatic\.com\/firebasejs\//; // versões fixas → cache primeiro

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSAO).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // nunca guarda funções do servidor nem a API do Firestore/Auth (o SDK tem cache próprio)
  if (url.pathname.startsWith("/.netlify/")) return;
  if (url.origin !== location.origin && !SO_CACHE_ESTATICO.test(req.url)) return;

  if (SO_CACHE_ESTATICO.test(req.url)) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((r) => {
      const copia = r.clone(); caches.open(VERSAO).then((c) => c.put(req, copia)); return r;
    })));
    return;
  }

  e.respondWith(
    fetch(req).then((r) => {
      if (r.ok) { const copia = r.clone(); caches.open(VERSAO).then((c) => c.put(req, copia)); }
      return r;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || caches.match("inicio.html","inscricao.html")))
  );
});

// Toque numa notificação mostrada pelo app aberto: abre/foca o app na página certa.
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const destino = new URL((e.notification.data && e.notification.data.url) || "/dashboard.html", self.location.origin).href;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((lista) => {
    for (const c of lista) { if (c.url.startsWith(self.location.origin) && "focus" in c) { c.navigate && c.navigate(destino); return c.focus(); } }
    return self.clients.openWindow(destino);
  }));
});

/* The Bible Companion service worker. Bump V on every release. */
const V = "bc-v12-2026-12-19";
/* Media cache survives app updates: voice clips and music are cached the first time they play. */
const MEDIA = "bc-media-v1";
/* Whole translations downloaded from the Bible tab live in their own cache, written by the page; it also survives updates. */
const BIBLE = "bc-bible-v1";
const FILES = [
  "/", "/index.html", "/privacy.html", "/about.html", "/404.html", "/manifest.json",
  "/css/app.css?v=12", "/js/theme.js?v=12", "/js/data.js?v=12", "/js/devotionals.js?v=12", "/js/lines.js?v=12", "/js/premium.js?v=12", "/js/study.js?v=12", "/js/app.js?v=12", "/js/i18n.js?v=12", "/js/lang/es.js?v=12", "/js/lang/pt.js?v=12", "/js/lang/ru.js?v=12", "/js/lang/fr.js?v=12", "/css/about.css?v=12",
  "/fonts/playfair.woff2", "/fonts/playfair-italic.woff2", "/fonts/jost.woff2", "/fonts/roboto.woff2",
  "/icons/icon-192.png", "/icons/icon-512.png", "/icons/maskable-512.png", "/icons/apple-touch-icon.png",
  "/img/hero-sunrise.webp", "/img/bible-light.webp", "/img/calm-water.webp", "/img/forest-path.webp",
  "/img/og-share.jpg", "/img/grief-tree.webp", "/img/hope-field.webp", "/img/peace-shore.webp", "/img/pray-candle.webp", "/img/sleep-night.webp",
  "/audio/manifest.json", "/music/twilight.m4a"
];
self.addEventListener("install", e => {
  e.waitUntil(caches.open(V).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== V && x !== MEDIA && x !== BIBLE).map(x => caches.delete(x)))).then(() => self.clients.claim()));
});
/* Media elements ask for byte ranges; answer them from the cached file. */
async function ranged(req, res) {
  const m = /bytes=(\d*)-(\d*)/.exec(req.headers.get("range") || "");
  if (!m || !res) return res;
  const buf = await res.arrayBuffer(), size = buf.byteLength;
  const start = m[1] ? +m[1] : Math.max(0, size - +m[2]);
  const end = m[1] && m[2] ? Math.min(+m[2], size - 1) : size - 1;
  return new Response(buf.slice(start, end + 1), { status: 206, headers: {
    "Content-Type": res.headers.get("Content-Type") || "audio/mpeg", "Content-Range": `bytes ${start}-${end}/${size}`,
    "Content-Length": String(end - start + 1), "Accept-Ranges": "bytes" } });
}
self.addEventListener("fetch", e => {
  const r = e.request, u = new URL(r.url);
  /* Never touch the API routes (they include no audio; voices are pre-recorded files). */
  if (r.method !== "GET" || u.origin !== location.origin || u.pathname.startsWith("/api/")) return;
  /* Offline Bible books are fetched once by the download and stored in BIBLE by the page; don't copy them into V too. */
  if (u.pathname.startsWith("/bible/")) return;
  if (r.mode === "navigate") {
    e.respondWith(fetch(r).then(n => {
      if (n.ok) { const c = n.clone(); caches.open(V).then(x => x.put(r, c)); }
      return n;
    }).catch(() => caches.match(r, { ignoreSearch: true }).then(m => m || caches.match("/index.html"))));
    return;
  }
  /* Voice manifest: network first so new recordings appear, cache when offline. */
  if (u.pathname === "/audio/manifest.json") {
    e.respondWith(fetch(r).then(n => { if (n.ok) { const c = n.clone(); caches.open(V).then(x => x.put("/audio/manifest.json", c)); } return n; })
      .catch(() => caches.match("/audio/manifest.json")));
    return;
  }
  /* Voice clips, music and the on-device voice engine: cache on first use. */
  if (u.pathname.startsWith("/audio/") || u.pathname.startsWith("/music/") || u.pathname.startsWith("/vendor/")) {
    const key = new Request(u.pathname);
    e.respondWith(caches.match(key).then(async m => {
      if (!m) {
        const n = await fetch(key).catch(() => null);
        if (!n || !n.ok) return r.headers.has("range") ? fetch(r) : (n || Response.error());
        const c = n.clone(); (await caches.open(MEDIA)).put(key, c);
        m = n;
      }
      return r.headers.has("range") ? ranged(r, m) : m;
    }));
    return;
  }
  e.respondWith(caches.match(r).then(m => m || fetch(r).then(n => {
    if (n.ok && n.type === "basic") { const c = n.clone(); caches.open(V).then(x => x.put(r, c)); }
    return n;
  })));
});

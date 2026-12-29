// Only Ludo's static files have an offline fallback. Always try the server
// first. Never cache logins, API replies, links or other game sessions.
const cacheName = "pocket-ludo-v6";
const shell = "/ludo-offline.html";
const files = [
  shell,
  "/ludo-offline.js",
  "/ludo.css",
  "/ludo-board.js",
  "/ludo-ui.js",
  "/ludo.js",
  "/ludo.webp",
  "/art.js",
  "/arena-art.js",
  "/arena.css",
  "/lobby.js",
  "/lobby.css",
  "/style.css",
  "/prizes.webp",
  "/outfit.woff2",
  "/vazirmatn.woff2",
  "/room-client.js",
  "/nobat-client.js",
  "/room-chat.js",
  "/match-settings.js",
  "/backgammon-sound.js",
  "/bg-place-a.mp3",
  "/bg-place-b.mp3",
  "/bg-hit.mp3",
  "/bg-throw-a.mp3",
  "/bg-throw-b.mp3",
  "/bg-tray.mp3",
];
self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(cacheName).then((cache) => cache.addAll(files)));
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        if (name.startsWith("pocket-ludo-") && name !== cacheName)
          await caches.delete(name);
      }
      await self.clients.claim();
    })(),
  );
});
self.addEventListener("fetch", (event) => {
  const request = event.request;
  const { origin, pathname } = new URL(request.url);
  if (request.method !== "GET" || origin !== self.location.origin) return;
  const home =
    request.mode === "navigate" && ["/", "/index.html"].includes(pathname);
  if (!home && !files.includes(pathname)) return;
  event.respondWith(
    fetch(request).catch(async () => {
      const cache = await caches.open(cacheName);
      return (await cache.match(home ? shell : pathname)) || Response.error();
    }),
  );
});

// Keeps the large, unchanging files (people, motions, places) on the device after the first download.
// src/preload.js removes the ones that change between versions.
const STORE = 'studio-media', BIG = /\/(assets\/(characters|anims|places|props|hdri|textures|thumbs)|decoders)\//;
addEventListener('install', () => skipWaiting());
addEventListener('activate', (e) => e.waitUntil(clients.claim()));
addEventListener('fetch', (e) => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || !BIG.test(u.pathname)) return;
  e.respondWith((async () => { const c = await caches.open(STORE); const have = await c.match(u.pathname); if (have) return have; const r = await fetch(e.request); if (r.status === 200) e.waitUntil(c.put(u.pathname, r.clone()).catch(() => {})); return r; })());
});

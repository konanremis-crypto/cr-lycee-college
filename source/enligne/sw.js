/* ouverture immédiate avec la dernière version gardée ; la nouvelle est cherchée en même temps et l'application se met à jour seule */
const C = 'cr-lycee-college-1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET') return;
  const cdn = /^(www\.gstatic\.com|fonts\.(googleapis|gstatic)\.com|cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com)$/.test(u.hostname);
  if ((u.origin !== location.origin && !cdn) || u.pathname.endsWith('/version.json')) return;
  const page = u.origin === location.origin && u.pathname.endsWith('/'), cle = page ? u.origin + u.pathname : e.request, fixe = cdn || u.searchParams.has('v');
  e.respondWith((async () => {
    const c = await caches.open(C), k = await c.match(cle); if (fixe && k) return k;
    const neuf = async () => { const r = await fetch(page ? new Request(u.origin + u.pathname, { cache: 'no-cache' }) : e.request); if (r.ok || r.type === 'opaque') await c.put(cle, r.clone()); return r; };
    if (page && e.request.mode === 'navigate' && k) { e.waitUntil(neuf().catch(() => {})); return k; }
    try { return await neuf(); } catch (x) { if (k) return k; throw x; }
  })());
});

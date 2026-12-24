const destination = 'https://americanreligioushistory.com';

const migrationServiceWorker = `
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;

  event.respondWith((async () => {
    try {
      return await fetch(request);
    } catch {
      const cached = await caches.match(request, { ignoreSearch: true });
      if (cached || request.mode !== 'navigate') return cached || Response.error();
      return (await caches.match(self.registration.scope)) || Response.error();
    }
  })());
});
`.trimStart();

export default {
  fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === '/sw.js') {
      // Browsers update installed service workers from the original origin.
      return new Response(request.method === 'HEAD' ? null : migrationServiceWorker, {
        headers: {
          'Content-Type': 'text/javascript; charset=utf-8',
          'Cache-Control': 'no-cache',
          'Service-Worker-Allowed': '/'
        }
      });
    }

    return new Response(null, {
      status: 301,
      headers: {
        Location: destination + url.pathname + url.search,
        'Cache-Control': 'public, max-age=300'
      }
    });
  }
};

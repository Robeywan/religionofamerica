'use strict';

const shellPrefix = 'religion-of-america-shell-';
const shellCache = shellPrefix + 'v3';
const indexCache = 'religion-of-america-yearly-index';
const scope = self.registration.scope;
const resource = path => new URL(path, scope).href;
const home = resource('./');
const pages = new Set([home, resource('index.html')]);
const indexData = resource('assets/events.json');
const shell = new Set([
  resource('app.js'),
  resource('offline-research.js'),
  resource('styles.css'),
  resource('theme.css'),
  resource('manifest.webmanifest'),
  resource('assets/emblem.svg'),
  resource('assets/app-icon-192.png'),
  resource('assets/app-icon-512.png'),
  resource('assets/christ-the-redeemer-rio.jpg'),
]);

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const application = await caches.open(shellCache);
    await application.addAll([home, ...shell].map(url => new Request(url, {cache: 'reload'})));
    const index = await caches.open(indexCache);
    await index.add(new Request(indexData, {cache: 'reload'}));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const obsolete = (await caches.keys()).filter(key => key.startsWith(shellPrefix) && key !== shellCache);
    await Promise.all(obsolete.map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

async function latestAvailable(request, cacheName, key) {
  const cache = await caches.open(cacheName).catch(() => null);
  let response;
  try {
    response = await fetch(request);
    if (response.ok) {
      if (cache) await cache.put(key, response.clone()).catch(() => {});
      return response;
    }
  } catch {
    // Use the most recent local copy when the connection is unavailable.
  }
  return (await cache?.match(key).catch(() => null)) || response || Response.error();
}

self.addEventListener('fetch', event => {
  const {request} = event;
  if (request.method !== 'GET' || request.headers.has('range')) return;
  const url = new URL(request.url);
  url.search = '';
  url.hash = '';
  const address = url.href;

  if (request.mode === 'navigate' && pages.has(address)) {
    event.respondWith(latestAvailable(request, shellCache, home));
  } else if (address === indexData) {
    event.respondWith(latestAvailable(request, indexCache, indexData));
  } else if (shell.has(address)) {
    event.respondWith(latestAvailable(request, shellCache, address));
  }
});

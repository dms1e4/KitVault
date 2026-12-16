/// <reference lib="webworker" />
import { precacheAndRoute, cleanupOutdatedCaches } from 'workbox-precaching';
import { registerRoute } from 'workbox-routing';
import { CacheFirst } from 'workbox-strategies';
import { CacheExpiration, ExpirationPlugin } from 'workbox-expiration';
import { CacheableResponsePlugin } from 'workbox-cacheable-response';
import { CLEAR_MEDIA_CACHE_MESSAGE, MEDIA_CACHE_NAME } from './lib/pwa-cache';

declare let self: ServiceWorkerGlobalScope & { __WB_MANIFEST: Parameters<typeof precacheAndRoute>[0] };

const MEDIA_MAX_ENTRIES = 80;
const MEDIA_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;
const mediaCacheExpiration = new CacheExpiration(MEDIA_CACHE_NAME, {
  maxEntries: MEDIA_MAX_ENTRIES,
  maxAgeSeconds: MEDIA_MAX_AGE_SECONDS,
});

precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();

self.addEventListener('install', () => {
  void self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('message', (event) => {
  const data = event.data as { type?: unknown } | null;
  if (!data || data.type !== CLEAR_MEDIA_CACHE_MESSAGE) return;
  event.waitUntil(
    (async () => {
      await Promise.allSettled([caches.delete(MEDIA_CACHE_NAME), mediaCacheExpiration.delete()]);
    })(),
  );
});

// Navigazioni: rete prima, poi app shell in cache, infine pagina offline dedicata.
self.addEventListener('fetch', (event) => {
  if (event.request.mode !== 'navigate') return;
  event.respondWith(
    (async () => {
      try {
        const response = await fetch(event.request);
        if (response.ok) {
          const cache = await caches.open('kitvault-pages');
          void cache.put(event.request, response.clone());
        }
        return response;
      } catch {
        const cachedPage = await caches.match(event.request);
        if (cachedPage) return cachedPage;
        const offlinePage = await caches.match('/offline.html');
        if (offlinePage) return offlinePage;
        return new Response(
          '<!doctype html><html lang="it"><body style="font-family:sans-serif;padding:2rem"><h1>Server non raggiungibile</h1><p>KitVault non è al momento raggiungibile.</p></body></html>',
          { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
        );
      }
    })(),
  );
});

registerRoute(
  ({ url }) =>
    url.origin === self.location.origin &&
    url.pathname.startsWith('/media/') &&
    !/-original\.[^/]+$/i.test(url.pathname),
  new CacheFirst({
    cacheName: MEDIA_CACHE_NAME,
    plugins: [
      new CacheableResponsePlugin({ statuses: [200] }),
      new ExpirationPlugin({
        maxEntries: MEDIA_MAX_ENTRIES,
        maxAgeSeconds: MEDIA_MAX_AGE_SECONDS,
      }),
    ],
  }),
);

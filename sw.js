const CACHE_NAME = 'roots-mankind-v5';
const ASSETS = ['./', './index.html', './styles.css', './app.js', './manifest.json'];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache =>
      Promise.allSettled(ASSETS.map(asset => cache.add(asset)))
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys =>
        Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);
  if (url.hostname.includes('script.google.com')) return;
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(event.request)
      .then(response => {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(event.request, copy)).catch(() => {});
        }
        return response;
      })
      .catch(async () => {
        const cached = await caches.match(event.request);
        if (cached) return cached;
        if (event.request.mode === 'navigate') {
          return caches.match('./index.html');
        }
        return Response.error();
      })
  );
});



// const CACHE_NAME = 'roots-mankind-v4';
// const ASSETS = ['./', './index.html', './styles.css', './app.js', './manifest.json'];

// self.addEventListener('install', event => {
//   event.waitUntil(
//     caches.open(CACHE_NAME).then(cache =>
//       Promise.allSettled(ASSETS.map(asset => cache.add(asset)))
//     )
//   );
//   self.skipWaiting();
// });

// self.addEventListener('activate', event => {
//   event.waitUntil(
//     caches.keys()
//       .then(keys =>
//         Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
//       )
//       .then(() => self.clients.claim())
//   );
// });

// self.addEventListener('fetch', event => {
//   if (event.request.method !== 'GET') return;

//   const url = new URL(event.request.url);
//   if (url.hostname.includes('script.google.com')) return;
//   if (url.origin !== self.location.origin) return;

//   event.respondWith(
//     fetch(event.request)
//       .then(response => {
//         if (response && response.ok) {
//           const copy = response.clone();
//           caches.open(CACHE_NAME).then(cache => cache.put(event.request, copy)).catch(() => {});
//         }
//         return response;
//       })
//       .catch(async () => {
//         const cached = await caches.match(event.request);
//         if (cached) return cached;
//         if (event.request.mode === 'navigate') {
//           return caches.match('./index.html');
//         }
//         return Response.error();
//       })
//   );
// });



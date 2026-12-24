/* ClearNote — PWA preview service worker.
   Scope: this folder only (preview/pwa/). It can never control the real site.

   What it caches: the preview's own static files under preview/pwa/ —
   the eight HTML pages, styles.css, shared.js, css/*, js/*, the icons,
   logo.png, favicon.ico, manifest.webmanifest and offline.html.
   What it never caches: anything cross-origin (Firebase Auth and Firestore,
   the Firebase SDK on gstatic, Google Fonts, Font Awesome, the YouTube API),
   any non-GET request, and any request outside preview/pwa/. */
'use strict';

var VERSION = '2026-12-24.2';
var CACHE = 'clearnote-pwa-' + VERSION;
var SCOPE = new URL('./', self.location.href).pathname;

var SHELL = [
  './index.html', './app.html', './profile.html', './chat.html',
  './subscription.html', './search.html', './support.html', './about.html',
  './offline.html', './styles.css', './shared.js', './pwa.js',
  './manifest.webmanifest', './logo.png', './favicon.ico',
  './css/ui.css', './css/polish.css', './css/motion.css', './css/chat-shared.css',
  './js/ui.js', './js/polish.js', './js/motion.js', './js/notify.js', './js/nav-back.js',
  './js/chat-nav.js', './js/chat-core.js', './js/chat-ui.js', './js/chat-media.js',
  './js/chat-sound.js', './js/chat-settings.js', './js/chat-files.js', './js/chat-select.js',
  './icons/icon-192.png', './icons/icon-512.png',
  './icons/maskable-192.png', './icons/maskable-512.png',
  './icons/apple-touch-icon.png', './icons/favicon-32.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      return Promise.all(SHELL.map(function (path) {
        return cache.add(new Request(path, { cache: 'reload' })).catch(function () { return null; });
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        if (key.indexOf('clearnote-pwa-') === 0 && key !== CACHE) return caches.delete(key);
        return null;
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

function inScope(url) {
  return url.origin === self.location.origin && url.pathname.indexOf(SCOPE) === 0;
}

function fresh(request) {
  /* GitHub Pages serves files with max-age=600; a plain fetch could hand back
     a stale copy from the HTTP cache and freeze updates. Always revalidate. */
  try { return new Request(request, { cache: 'reload' }); } catch (e) { return request; }
}

function save(request, response) {
  if (!response || !response.ok) return response;
  var copy = response.clone();
  caches.open(CACHE).then(function (cache) { cache.put(request, copy); }).catch(function () {});
  return response;
}

self.addEventListener('fetch', function (event) {
  var request = event.request;
  if (request.method !== 'GET') return;                     // writes are never cached
  if (request.headers.get('range')) return;                  // media ranges pass through
  var url;
  try { url = new URL(request.url); } catch (e) { return; }
  if (!inScope(url)) return;                                 // Firebase, fonts, CDNs, real site: untouched

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(fresh(request)).then(function (response) { return save(request, response); })
        .catch(function () {
          return caches.match(request, { ignoreSearch: true }).then(function (hit) {
            return hit || caches.match('./offline.html');
          });
        })
    );
    return;
  }

  var isCode = /\.(?:js|css|webmanifest)$/.test(url.pathname);
  if (isCode) {
    event.respondWith(
      fetch(fresh(request)).then(function (response) { return save(request, response); })
        .catch(function () {
          return caches.match(request).then(function (hit) {
            return hit || caches.match(request, { ignoreSearch: true }) || Response.error();
          });
        })
    );
    return;
  }

  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then(function (hit) {
      var network = fetch(request).then(function (response) { return save(request, response); })
        .catch(function () { return null; });
      return hit || network.then(function (response) { return response || Response.error(); });
    })
  );
});

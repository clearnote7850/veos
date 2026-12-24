/* ClearNote — PWA preview registration.
   Lives only in preview/pwa/. Registers the preview's own service worker
   (scope = this folder) and reports installability for the preview check. */
(function () {
  'use strict';
  var BUILD = '2026-12-24.3';

  var meta = document.querySelector('meta[name="clearnote-pwa-build"]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.setAttribute('name', 'clearnote-pwa-build');
    document.head.appendChild(meta);
  }
  meta.setAttribute('content', BUILD);

  window.__cnPwaBuild = BUILD;

  window.addEventListener('beforeinstallprompt', function () {
    window.__cnInstallable = true;
    document.documentElement.setAttribute('data-cn-installable', 'yes');
  });
  window.addEventListener('appinstalled', function () {
    window.__cnInstalled = true;
    document.documentElement.setAttribute('data-cn-installed', 'yes');
  });

  if (!('serviceWorker' in navigator)) return;
  window.addEventListener('load', function () {
    navigator.serviceWorker.register('sw.js', { scope: './' }).then(function (reg) {
      try { reg.update(); } catch (e) { /* ignore */ }
    }).catch(function () { /* registration failure must never break the page */ });
  });
})();

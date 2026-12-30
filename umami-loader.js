(function () {
  'use strict';

  var isNative = window.Capacitor
    && typeof window.Capacitor.isNativePlatform === 'function'
    && window.Capacitor.isNativePlatform();
  var isElectron = typeof window.electronAPI !== 'undefined' && window.electronAPI !== null;

  if (isNative || isElectron || navigator.onLine === false) {
    return;
  }

  var UMAMI_URL  = 'https://cloud.umami.is/script.js';
  var UMAMI_ID   = 'ef869392-6032-419f-a819-5d05801f5f42';
  var UMAMI_HOST = 'https://cloud.umami.is';

  function inject(src, hostUrl) {
    var s = document.createElement('script');
    s.async = true;
    s.src = src;
    s.setAttribute('data-website-id', UMAMI_ID);
    if (hostUrl) s.setAttribute('data-host-url', hostUrl);
    s.onerror = function () {
      console.warn('Ошибка загрузки скрипта Umami');
    };
    document.head.appendChild(s);
  }

  if (typeof fetch !== 'function') {
    inject(UMAMI_URL, UMAMI_HOST);
    return;
  }

  fetch(UMAMI_URL, { cache: 'no-store' })
    .then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.text();
    })
    .then(function (code) {
      if (!code || /^\s*</.test(code)) {
        throw new Error('Umami вернул HTML вместо JS');
      }
      var blobUrl = URL.createObjectURL(new Blob([code], { type: 'application/javascript' }));
      inject(blobUrl, UMAMI_HOST);
    })
    .catch(function (e) {
      if (e && e.name === 'TypeError') {
        inject(UMAMI_URL, UMAMI_HOST);
      }
      console.warn('Umami пропущено:', (e && e.message) ? e.message : e);
    });
})();

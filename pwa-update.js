(function (global) {
  const DEFAULTS = {
    swUrl: './service-worker.js',
    scope: './',
    checkIntervalMs: 60 * 1000,
    checkOnVisible: true,
    autoReload: false,
    canReload: () => true,
    onUpdateAvailable: null,
    onUpdateReady: null,
    onUpdateApplied: null,
    debug: false,
  };

  const state = {
    registration: null,
    waitingWorker: null,
    reloading: false,
    pendingReload: false,
    applying: false,
    intervalId: null,
    fallbackTimerId: null,
    initialized: false,
    options: { ...DEFAULTS },
  };

  function log(...args) {
    if (state.options.debug) console.log('[pwa-update]', ...args);
  }

  function initPwaAutoUpdate(options = {}) {
    state.options = { ...DEFAULTS, ...options };

    const isCapacitor =
      !!window.Capacitor &&
      typeof window.Capacitor.isNativePlatform === 'function' &&
      window.Capacitor.isNativePlatform();

    const isElectron =
      typeof window.electronAPI !== 'undefined' &&
      window.electronAPI !== null;

    if (isCapacitor || isElectron) {
      log('Обнаружена нативная среда — автоматическое обновление PWA отключено');
      return api;
    }

    if (!('serviceWorker' in navigator)) {
      return api;
    }
    if (state.initialized) {
      return api;
    }
    state.initialized = true;

    if (document.readyState === 'complete') {
      register();
    } else {
      window.addEventListener('load', register, { once: true });
    }

    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (state.reloading) return;

      clearFallbackTimer();

      if (state.applying || (state.options.autoReload && state.options.canReload())) {
        doReload();
      } else {
        state.pendingReload = true;
        state.options.onUpdateReady?.();
      }
    });

    if (state.options.checkOnVisible) {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          checkForUpdate().catch(() => {});
        }
      });
    }

    window.addEventListener('pwa:safe-point', () => {
      if (state.pendingReload && state.options.autoReload) {
        if (state.options.canReload()) doReload();
      }
    });

    state.intervalId = setInterval(() => {
      checkForUpdate().catch(() => {});
    }, state.options.checkIntervalMs);

    return api;
  }

  async function register() {
    try {
      const reg = await navigator.serviceWorker.register(state.options.swUrl, {
        scope: state.options.scope,
        updateViaCache: 'none',
      });
      state.registration = reg;

      if (reg.waiting && navigator.serviceWorker.controller) {
        state.waitingWorker = reg.waiting;
        state.options.onUpdateAvailable?.(reg.waiting);
        state.options.onUpdateReady?.();
      }

      reg.addEventListener('updatefound', () => {
        const newWorker = reg.installing;
        if (!newWorker) return;

        newWorker.addEventListener('statechange', () => {
          if (
            newWorker.state === 'installed' &&
            navigator.serviceWorker.controller
          ) {
            state.waitingWorker = newWorker;
            state.options.onUpdateAvailable?.(newWorker);
            state.options.onUpdateReady?.();
          }
        });
      });
    } catch (e) {
      console.error('[pwa-update]', e);
    }
  }

  async function checkForUpdate() {
    if (!state.registration) return false;
    try {
      await state.registration.update();
      return true;
    } catch (err) {
      return false;
    }
  }

  function clearFallbackTimer() {
    if (state.fallbackTimerId !== null) {
      clearTimeout(state.fallbackTimerId);
      state.fallbackTimerId = null;
    }
  }

  function applyUpdate() {
    if (state.reloading || state.applying) return false;

    const worker = state.waitingWorker || state.registration?.waiting;

    if (!worker) {
      if (state.pendingReload) doReload();
      return false;
    }

    state.applying = true;
    state.options.onUpdateApplied?.();

    try {
      worker.postMessage({ type: 'SKIP_WAITING' });
    } catch (e) {}

    clearFallbackTimer();
    state.fallbackTimerId = setTimeout(() => {
      state.fallbackTimerId = null;
      if (!state.reloading) {
        doReload();
      }
    }, 5000);

    return true;
  }

  function tryApplyPending() {
    if (state.pendingReload && state.options.canReload()) {
      doReload();
      return true;
    }
    return false;
  }

  function doReload() {
    if (state.reloading) return;
    state.reloading = true;
    clearFallbackTimer();
    window.location.reload();
  }

  const api = {
    initPwaAutoUpdate,
    checkForUpdate,
    applyUpdate,
    tryApplyPending,
    getState: () => ({ ...state }),
  };

  global.PWAUpdate = api;
})(window);

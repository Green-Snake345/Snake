(function () {
    'use strict';

    const Cap = window.Capacitor;
    const isCapacitor =
        !!Cap &&
        typeof Cap.isNativePlatform === 'function' &&
        Cap.isNativePlatform();

    if (!isCapacitor) {
        return;
    }

    function getPlugin(name) {
        try {
            if (typeof Cap.registerPlugin === 'function') {
                return Cap.registerPlugin(name);
            }
        } catch (_) {}
        try {
            return Cap.Plugins && Cap.Plugins[name];
        } catch (_) {
            return null;
        }
    }

    const App = getPlugin('App');
    const ScreenOrientation = getPlugin('ScreenOrientation');

    const WakeLock = (() => {
        let lock = null;

        async function request() {
            try {
                if ('wakeLock' in navigator && lock === null) {
                    lock = await navigator.wakeLock.request('screen');
                    lock.addEventListener('release', () => {
                        lock = null;
                    });
                }
            } catch (e) {}
        }

        async function release() {
            try {
                if (lock) {
                    await lock.release();
                    lock = null;
                }
            } catch (e) {}
        }

        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') {
                request();
            }
        });

        return { request, release };
    })();

    const hide = (el) => {
        if (el) el.style.setProperty('display', 'none', 'important');
    };
    const click = (id) => {
        const el = document.getElementById(id);
        if (el) el.click();
        return !!el;
    };

    hide(document.getElementById('btn-install-pwa'));
    hide(document.getElementById('pwa-toast'));

    const isGameActive = () => {
        const gameScreen = document.getElementById('game-screen');
        const pauseOverlay = document.getElementById('pause-overlay');
        const gameOverOverlay = document.getElementById('game-over-overlay');

        return (
            gameScreen &&
            !gameScreen.classList.contains('hidden') &&
            !(pauseOverlay && !pauseOverlay.classList.contains('hidden')) &&
            !(gameOverOverlay && !gameOverOverlay.classList.contains('hidden'))
        );
    };

    const startGameWakeLock = () => {
        if (isGameActive()) {
            WakeLock.request();
        }
    };

    const stopGameWakeLock = () => {
        if (!isGameActive()) {
            WakeLock.release();
        }
    };

    setInterval(() => {
        if (isGameActive()) {
            WakeLock.request();
        } else {
            WakeLock.release();
        }
    }, 500);

    startGameWakeLock();

    const exitYes = document.getElementById('btn-exit-yes');
    if (exitYes) {
        exitYes.addEventListener(
            'click',
            async (e) => {
                if (!App || typeof App.exitApp !== 'function') {
                    return;
                }
                e.preventDefault();
                e.stopImmediatePropagation();
                try {
                    await App.exitApp();
                } catch (err) {
                    click('btn-exit-no');
                }
            },
            true
        );
    }

    if (App && typeof App.addListener === 'function') {
        App.addListener('backButton', () => {
            const menuActive = (id) => {
                const el = document.getElementById(id);
                return !!el && el.classList.contains('active');
            };
            const overlayVisible = (id) => {
                const el = document.getElementById(id);
                return !!el && !el.classList.contains('hidden');
            };

            if (menuActive('exit-confirm')) {
                click('btn-exit-no');
                stopGameWakeLock();
                return;
            }

            if (overlayVisible('game-over-overlay')) {
                if (click('btn-back-to-menu')) {
                    stopGameWakeLock();
                    return;
                }
            }

            if (overlayVisible('pause-overlay')) {
                if (click('btn-pause-to-menu')) {
                    stopGameWakeLock();
                    return;
                }
            }

            if (overlayVisible('game-screen')) {
                if (click('btn-pause')) {
                    stopGameWakeLock();
                    return;
                }
            }

            const otherScreen = document.querySelector('.menu-screen.active:not(#main-menu)');
            if (otherScreen) {
                const backBtn = otherScreen.querySelector('[id^="btn-back-from-"]');
                if (backBtn) {
                    backBtn.click();
                    stopGameWakeLock();
                    return;
                }
            }

            if (menuActive('main-menu')) {
                if (click('btn-exit')) {
                    stopGameWakeLock();
                    return;
                }
            }

            if (typeof App.exitApp === 'function') {
                App.exitApp().catch(() => {});
            }
        });
    }

    if (ScreenOrientation && typeof ScreenOrientation.lock === 'function') {
        ScreenOrientation.lock({ orientation: 'portrait' }).catch(() => {});
    }
})();

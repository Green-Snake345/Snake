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
                    console.warn('[capacitor-bridge] exitApp failed:', err);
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
                return;
            }

            if (overlayVisible('game-over-overlay')) {
                if (click('btn-back-to-menu')) return;
            }

            if (overlayVisible('pause-overlay')) {
                if (click('btn-pause-to-menu')) return;
            }

            if (overlayVisible('game-screen')) {
                if (click('btn-pause')) return;
            }

            const otherScreen = document.querySelector('.menu-screen.active:not(#main-menu)');
            if (otherScreen) {
                const backBtn = otherScreen.querySelector('[id^="btn-back-from-"]');
                if (backBtn) {
                    backBtn.click();
                    return;
                }
            }

            if (menuActive('main-menu')) {
                if (click('btn-exit')) return;
            }

            if (typeof App.exitApp === 'function') {
                App.exitApp().catch(() => {});
            }
        });
    } else {
        console.warn('[capacitor-bridge] App plugin недоступен — backButton и exitApp отключены');
    }

    if (ScreenOrientation && typeof ScreenOrientation.lock === 'function') {
        ScreenOrientation.lock({ orientation: 'portrait' }).catch((err) => {
            console.warn('[capacitor-bridge] ScreenOrientation.lock failed:', err);
        });
    }
})();

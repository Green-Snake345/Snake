(function () {
    const isCapacitor =
        !!window.Capacitor &&
        typeof window.Capacitor.isNativePlatform === 'function' &&
        window.Capacitor.isNativePlatform();

    if (!isCapacitor) {
        return;
    }

    console.log('Capacitor: нативное окружение обнаружено');

    const hide = (el) => {
        if (el) el.style.setProperty('display', 'none', 'important');
    };

    hide(document.getElementById('btn-install-pwa'));
    hide(document.getElementById('pwa-toast'));

    const exitYes = document.getElementById('btn-exit-yes');
    if (exitYes) {
        exitYes.addEventListener(
            'click',
            async (e) => {
                try {
                    e.preventDefault();
                    e.stopImmediatePropagation();
                    const { App } = window.Capacitor.Plugins;
                    await App.exitApp();
                } catch (err) {
                    console.warn('exitApp failed', err);
                }
            },
            true
        );
    }

    try {
        const { App } = window.Capacitor.Plugins;
        App.addListener('backButton', () => {
            const gameScreen = document.getElementById('game-screen');
            const inGame = gameScreen && !gameScreen.classList.contains('hidden');
            if (inGame) {
                const pauseBtn = document.getElementById('btn-pause');
                if (pauseBtn) pauseBtn.click();
            } else {
                App.exitApp();
            }
        });
    } catch (e) {
        console.warn('Ошибка прослушивателя кнопки «Назад»', e);
    }
})();

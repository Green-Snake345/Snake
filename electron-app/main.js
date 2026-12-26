const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const { autoUpdater } = require('electron-updater');

const APP_URL = 'https://green-snake345.github.io/Snake/';
const SAVE_FILE = 'savegame.json';

app.setPath('userData', path.join(app.getPath('appData'), 'Snake'));

autoUpdater.autoDownload = false;

function registerIpc() {
  ipcMain.on('app-quit', () => app.quit());

  ipcMain.on('toggle-fullscreen', () => {
    const win = BrowserWindow.getFocusedWindow();
    if (win) win.setFullScreen(!win.isFullScreen());
  });

  ipcMain.handle('app-version', () => app.getVersion());

  const savePath = path.join(app.getPath('userData'), SAVE_FILE);

  ipcMain.on('load-save-sync', (event) => {
    try {
      event.returnValue = fs.existsSync(savePath)
        ? fs.readFileSync(savePath, 'utf-8')
        : null;
    } catch (e) {
      console.error('Ошибка чтения сохранения:', e);
      event.returnValue = null;
    }
  });

  ipcMain.on('save-game-data', (_event, data) => {
    try {
      const text = typeof data === 'string' ? data : JSON.stringify(data);
      if (typeof text !== 'string') return;
      fs.writeFileSync(savePath, text, 'utf-8');
    } catch (e) {
      console.error('Ошибка записи сохранения:', e);
    }
  });

  ipcMain.handle('save-file-dialog', async (_event, defaultName, content) => {
    const { canceled, filePath } = await dialog.showSaveDialog({
      defaultPath: defaultName,
      filters: [{ name: 'JSON', extensions: ['json'] }],
    });
    if (canceled || !filePath) return { ok: false };
    try {
      fs.writeFileSync(filePath, content, 'utf-8');
      return { ok: true, filePath };
    } catch (e) {
      return { ok: false, error: String(e) };
    }
  });
}

function showErrorPage(win, code, desc) {
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Змейка</title></head>
<body style="margin:0;height:100vh;display:flex;align-items:center;justify-content:center;
background:#1b1b1f;color:#eee;font-family:system-ui;text-align:center">
<div>
  <h2>Не удалось загрузить игру</h2>
  <p>Проверьте подключение к интернету и перезапустите приложение</p>
  <p style="color:#888;font-size:12px">${desc} (${code})</p>
</div></body></html>`;
  win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1200,
    height: 800,
    title: 'Змейка',
    icon: path.join(__dirname, 'build', 'icon.png'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  win.on('page-title-updated', (e) => e.preventDefault());

  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith(APP_URL)) e.preventDefault();
  });

  win.webContents.on('did-fail-load', (_e, code, desc, _url, isMainFrame) => {
    if (isMainFrame === false) return;
    if (code === -3) return;
    showErrorPage(win, code, desc);
  });

  win.loadURL(APP_URL);
  return win;
}

app.whenReady().then(() => {
  registerIpc();
  createWindow();

  if (app.isPackaged) {
    setTimeout(() => {
      autoUpdater.checkForUpdates().catch(err => {
        console.log('Ошибка проверки обновлений:', err?.message || err);
      });
    }, 3000);
  }
});

function showDialog(options) {
  const win = BrowserWindow.getFocusedWindow();
  return win
    ? dialog.showMessageBox(win, options)
    : dialog.showMessageBox(options);
}

autoUpdater.on('update-available', (info) => {
  showDialog({
    type: 'info',
    title: 'Доступно обновление',
    message: `Найдена новая версия ${info.version}!`,
    detail: 'Хотите скачать и установить обновление?',
    buttons: ['Скачать', 'Позже'],
    defaultId: 0,
    cancelId: 1,
  }).then((result) => {
    if (result.response === 0) autoUpdater.downloadUpdate();
  });
});

autoUpdater.on('update-downloaded', () => {
  showDialog({
    type: 'info',
    title: 'Обновление готово',
    message: 'Обновление скачано и будет установлено после перезапуска',
    detail: 'Перезапустить игру сейчас?',
    buttons: ['Перезапустить', 'Позже'],
    defaultId: 0,
    cancelId: 1,
  }).then((result) => {
    if (result.response === 0) autoUpdater.quitAndInstall();
  });
});

autoUpdater.on('error', (err) => {
  console.log('Ошибка автообновления:', err?.message || err);
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});

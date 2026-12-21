const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const WWW  = path.resolve(__dirname, '..', 'www');

const FILES = [
  'index.html',
  'index.js',
  'style.css',
  'store.json',
  'icon-192.png',
  'icon-512.png',
  'favicon.ico',
  'analytics.js',
  'track.js',
  'version.json',
];

const STUBS = {
  'block.js':          '// geopolitics disabled on mobile\n',
  'register-sw.js':    '// SW disabled on mobile\n',
  'service-worker.js': '// SW disabled on mobile\n',
  'pwa-toast.js':      '// PWA toast disabled on mobile\n',
  'pwa-toast.css':     '/* PWA toast disabled on mobile */\n',
  'pwa-update.js':     '// PWA update disabled on mobile\n',
  'manifest.json':     '{}',
};

fs.rmSync(WWW, { recursive: true, force: true });
fs.mkdirSync(WWW, { recursive: true });

let copied = 0;
for (const f of FILES) {
  const src = path.join(ROOT, f);
  if (!fs.existsSync(src)) {
    console.warn('skip (not found):', f);
    continue;
  }
  fs.copyFileSync(src, path.join(WWW, f));
  copied++;
}

for (const [name, content] of Object.entries(STUBS)) {
  if (FILES.includes(name)) continue;
  fs.writeFileSync(path.join(WWW, name), content);
}

console.log(`Copied ${copied}/${FILES.length} files + ${Object.keys(STUBS).length} stubs → ${WWW}`);

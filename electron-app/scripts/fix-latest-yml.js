const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DIST_DIR = process.argv[2] || 'dist';

function sha512Base64(file) {
  return crypto.createHash('sha512').update(fs.readFileSync(file)).digest('base64');
}

function fixYml(ymlName) {
  const ymlPath = path.join(DIST_DIR, ymlName);
  if (!fs.existsSync(ymlPath)) {
    console.log(`[fix-latest-yml] ${ymlName}: not found, skip`);
    return;
  }

  const original = fs.readFileSync(ymlPath, 'utf8');
  let text = original;

  text = text.replace(
    /(url:\s*)([^\s]+\.(?:exe|zip|AppImage|dmg|tar\.gz))(\s*\n\s*sha512:\s*)([A-Za-z0-9+/=]+)(\s*\n\s*size:\s*)(\d+)/g,
    (m, p1, url, p2, _oldSha, p3, _oldSize) => {
      const f = path.join(DIST_DIR, url);
      if (!fs.existsSync(f)) return m;
      return `${p1}${url}${p2}${sha512Base64(f)}${p3}${fs.statSync(f).size}`;
    }
  );

  text = text.replace(
    /(path:\s*)([^\s]+\.(?:exe|zip|AppImage|dmg|tar\.gz))(\s*\nsha512:\s*)([A-Za-z0-9+/=]+)/g,
    (m, p1, file, p2, _oldSha) => {
      const f = path.join(DIST_DIR, file);
      if (!fs.existsSync(f)) return m;
      return `${p1}${file}${p2}${sha512Base64(f)}`;
    }
  );

  if (text !== original) {
    fs.writeFileSync(ymlPath, text, 'utf8');
    console.log(`[fix-latest-yml] ${ymlName}: updated`);
  } else {
    console.log(`[fix-latest-yml] ${ymlName}: no changes`);
  }
}

['latest.yml', 'latest-linux.yml', 'latest-mac.yml'].forEach(fixYml);

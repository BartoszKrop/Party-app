'use strict';
// Buduje folder dist/ ze stroną do postawienia na darmowym hostingu plików (osobno od serwera gry).
// Użycie: PARTY_SERVER=https://twoj-serwer.onrender.com npm run static
const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const server = String(process.env.PARTY_SERVER || '').replace(/\/$/, '');
if (!/^https?:\/\/[^/]+$/.test(server)) { console.error('Podaj adres serwera, np. PARTY_SERVER=https://twoj-serwer.onrender.com npm run static'); process.exit(1); }
const src = path.join(__dirname, '..', 'public'); const out = path.join(__dirname, '..', 'dist');
fs.rmSync(out, { recursive: true, force: true });
fs.cpSync(src, out, { recursive: true });
fs.writeFileSync(path.join(out, 'config.js'), `'use strict';\nwindow.PARTY_SERVER = ${JSON.stringify(server)};\n`);
const hash = crypto.createHash('sha1');
for (const f of fs.readdirSync(out, { recursive: true }).sort()) { const p = path.join(out, f); if (fs.statSync(p).isFile()) hash.update(fs.readFileSync(p)); }
const version = hash.digest('hex').slice(0, 10);
for (const name of ['index.html', 'sw.js']) {
  let text = fs.readFileSync(path.join(out, name), 'utf8').replace(/__V__/g, version);
  if (name === 'sw.js') text = text.replace(" || !r.headers.get('X-Party')", ''); // zwykły hosting nie ma tego nagłówka
  fs.writeFileSync(path.join(out, name), text);
}
fs.copyFileSync(path.join(out, 'index.html'), path.join(out, 'tv.html')); // adres /tv
console.log('Gotowe: dist/ (serwer: ' + server + ')');

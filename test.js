'use strict';
// Uruchamia testy z test/*.js. Wszystkie: npm test. Wybrane: npm test -- makao (fragment nazwy pliku albo testu).
process.env.WOLF_THINK_MS = '300';
process.env.OSZUST_MS = '0';
const fs = require('fs');
const path = require('path');
const { server, rooms } = require('./server');

const filters = process.argv.slice(2).map((x) => x.toLowerCase());
const dir = path.join(__dirname, 'test');
const tests = fs.readdirSync(dir).filter((f) => f !== 'helpers.js').flatMap((f) => Object.entries(require(path.join(dir, f))).map(([name, fn]) => ({ name: f.replace('.js', '') + ' › ' + name, fn })))
  .filter((t) => !filters.length || filters.some((x) => t.name.toLowerCase().includes(x)));

(async () => {
  await new Promise((r) => server.listen(0, r));
  if (!tests.length) throw new Error('Nie ma testu pasującego do: ' + filters.join(', '));
  let failed = 0;
  for (const { name, fn } of tests) {
    try { await fn(server.address().port); console.log('  ok  ' + name); } catch (e) { failed += 1; console.error('BLAD  ' + name + '\n', e); }
    for (const r of rooms.values()) for (const p of r.players) if (p.ws) p.ws.close();
  }
  console.log(failed ? 'NIEUDANE TESTY: ' + failed : 'WSZYSTKIE TESTY OK (' + tests.length + ')');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error('BLAD:', e.message); process.exit(1); });

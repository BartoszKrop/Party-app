'use strict';
// Test end-to-end: 5 graczy, runda pytan, glosowanie, wynik, runda slow, rejoin.
const assert = require('assert');
const WebSocket = require('ws');
const { server } = require('./server');

function client(port) {
  const ws = new WebSocket('ws://localhost:' + port);
  const c = { ws, state: null, me: null, token: null, code: null, errors: [] };
  c.send = (o) => ws.send(JSON.stringify(o));
  ws.on('message', (d) => {
    const m = JSON.parse(d);
    if (m.t === 'state') { c.state = m.room; c.me = m.me; }
    if (m.t === 'joined') { c.token = m.token; c.code = m.code; }
    if (m.t === 'error') c.errors.push(m.msg);
  });
  c.open = new Promise((r) => ws.on('open', r));
  return c;
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  await new Promise((r) => server.listen(0, r));
  const port = server.address().port;
  const names = ['Ala', 'Bob', 'Cezary', 'Dora', 'Edek'];
  const cs = names.map(() => client(port));
  await Promise.all(cs.map((c) => c.open));

  cs[0].send({ t: 'create', name: 'Ala' }); await wait(80);
  const code = cs[0].code; assert(code && code.length === 4, 'kod pokoju');
  for (let i = 1; i < 5; i++) { cs[i].send({ t: 'join', code, name: names[i] }); await wait(30); }
  await wait(80);
  assert.strictEqual(cs[0].state.players.length, 5);

  // nie-host nie moze startowac
  cs[1].send({ t: 'start' }); await wait(60);
  assert.strictEqual(cs[0].state.phase, 'lobby', 'nie-host nie startuje');

  // duplikat imienia
  const dup = client(port); await dup.open; dup.send({ t: 'join', code, name: 'ala' }); await wait(60);
  assert(dup.errors.length, 'duplikat imienia odrzucony');

  // --- pytania ---
  cs[0].send({ t: 'settings', game: 'pytania', impostors: 'auto', impostorKnows: true });
  cs[0].send({ t: 'start' }); await wait(100);
  assert.strictEqual(cs[0].state.phase, 'play');
  assert.strictEqual(cs[0].state.nImp, 1, '1 impostor przy 5 graczach');
  const texts = cs.map((c) => c.state.card.text);
  const uniq = new Set(texts); assert.strictEqual(uniq.size, 2, 'dwa rozne pytania');
  const knows = cs.filter((c) => c.state.card.knows).length; assert.strictEqual(knows, 1, 'impostor wie');
  // przed koncem nikt nie widzi rol
  assert(cs.every((c) => c.state.players.every((p) => p.imp === undefined)), 'role ukryte');

  // 3 z 5 gotowych -> glosowanie
  for (let i = 0; i < 3; i++) { cs[i].send({ t: 'ready' }); await wait(30); }
  await wait(60);
  assert.strictEqual(cs[0].state.phase, 'vote', 'wiekszosc gotowa -> vote');

  // wszyscy glosuja na impostora (poza nim samym)
  const impIdx = cs.findIndex((c) => c.state.card.knows);
  const impId = cs[impIdx].me;
  for (let i = 0; i < 5; i++) {
    const target = i === impIdx ? cs[(i + 1) % 5].me : impId;
    cs[i].send({ t: 'vote', target }); await wait(20);
  }
  await wait(80);
  assert.strictEqual(cs[0].state.phase, 'result');
  assert.strictEqual(cs[0].state.result.caught, true);
  assert.deepStrictEqual(cs[0].state.result.impIds, [impId]);
  const impPlayer = cs[0].state.players.find((p) => p.id === impId);
  assert.strictEqual(impPlayer.imp, true);
  assert.strictEqual(cs[0].state.players.find((p) => p.id === cs[(impIdx + 1) % 5].me).score >= 0, true);
  const crewScore = cs[(impIdx + 1) % 5].state.players.find((p) => p.id === cs[(impIdx + 1) % 5].me).score;
  assert.strictEqual(crewScore, 1, 'zaloga +1 za trafiony glos');

  // --- slowa, rejoin w trakcie ---
  cs[0].send({ t: 'next' }); await wait(80);
  assert.strictEqual(cs[0].state.round, 2);
  cs[0].send({ t: 'lobby' }); await wait(50);
  cs[0].send({ t: 'settings', game: 'slowa', impostors: 2 }); await wait(50);
  cs[0].send({ t: 'start' }); await wait(80);
  assert.strictEqual(cs[0].state.phase, 'play');
  assert.strictEqual(cs[0].state.nImp, 2);
  const withHint = cs.filter((c) => c.state.card.hint).length; assert.strictEqual(withHint, 2, 'impostorzy maja podpowiedz w 1. rundzie');
  cs[0].send({ t: 'nextspeak' }); await wait(60);
  assert(cs.every((c) => !c.state.card.hint), 'podpowiedz znika w 2. rundzie mowienia');

  // rozlaczenie i powrot tokenem
  const old = cs[3]; const tok = old.token; const id = old.me;
  old.ws.close(); await wait(100);
  assert.strictEqual(cs[0].state.players.find((p) => p.id === id).connected, false);
  const back = client(port); await back.open;
  back.send({ t: 'rejoin', code, token: tok }); await wait(80);
  assert.strictEqual(back.me, id, 'ten sam gracz po rejoin');
  assert(back.state.card, 'karta zachowana po rejoin');

  // remis = nikt nie wylatuje
  cs[0].send({ t: 'forcevote' }); await wait(50);
  const alive = [cs[0], cs[1], cs[2], cs[4], back];
  const ids = alive.map((c) => c.me);
  alive.forEach((c, i) => c.send({ t: 'vote', target: ids[(i + 1) % 5] }));
  await wait(120);
  assert.strictEqual(cs[0].state.phase, 'result');
  assert.strictEqual(cs[0].state.result.ejected, null, 'remis');

  // --- wilkolak: 6 graczy (Ala..Edek + Fela) ---
  cs[0].send({ t: 'lobby' }); await wait(50);
  const f = client(port); await f.open; f.send({ t: 'join', code, name: 'Fela' });
  await wait(80);
  cs[0].send({ t: 'settings', game: 'wilkolak', impostors: 1, seer: true, doctor: true }); await wait(50);
  const all = [cs[0], cs[1], cs[2], back, cs[4], f];
  all.forEach((c) => { if (!c.state) c.state = {}; });
  // rejoin 'back' zmienil polaczenie Dory: cs[3] jest martwe, uzywamy 'back'
  cs[0].send({ t: 'start' }); await wait(120);
  assert.strictEqual(cs[0].state.phase, 'night', 'noc po starcie');
  const role = (c) => c.state.w.role;
  const by = (r) => all.filter((c) => role(c) === r);
  assert.strictEqual(by('wilk').length, 1); assert.strictEqual(by('widzaca').length, 1);
  assert.strictEqual(by('lekarz').length, 1); assert.strictEqual(by('wies').length, 3);
  assert(all.every((c) => c.state.w.roles === undefined), 'role ukryte dla zywych');
  const wolf = by('wilk')[0], seer = by('widzaca')[0], doc = by('lekarz')[0];
  const vill = by('wies');
  // noc 1: wilk je wies[0], lekarz chroni wies[0] -> nikt nie ginie
  wolf.send({ t: 'wact', target: vill[0].me });
  seer.send({ t: 'wact', target: wolf.me });
  doc.send({ t: 'wact', target: vill[0].me });
  vill.forEach((v) => v.send({ t: 'wact', target: seer.me }));
  await wait(120);
  assert.strictEqual(cs[0].state.phase, 'day');
  assert.strictEqual(cs[0].state.w.deaths.length, 0, 'lekarz uratowal');
  assert.deepStrictEqual(seer.state.w.seer, { target: wolf.me, wolf: true }, 'widzaca widzi wilka');
  assert.strictEqual(wolf.state.w.seer, null, 'tylko widzaca widzi wynik');
  // dzien -> glosowanie na wilka
  all.slice(0, 4).forEach((c) => c.send({ t: 'wready' })); await wait(120);
  assert.strictEqual(cs[0].state.phase, 'wvote');
  all.forEach((c) => c.send({ t: 'wvote', target: c === wolf ? vill[0].me : wolf.me })); await wait(150);
  assert.strictEqual(cs[0].state.phase, 'wend', 'wioska wygrywa po powieszeniu wilka');
  assert.strictEqual(cs[0].state.w.winner, 'wies');
  assert(cs[0].state.w.roles, 'role ujawnione na koncu');

  console.log('WSZYSTKIE TESTY OK');
  process.exit(0);
})().catch((e) => { console.error('BLAD:', e); process.exit(1); });

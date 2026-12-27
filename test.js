'use strict';
process.env.WOLF_THINK_MS = '300';
process.env.BOT_MS = '30';
process.env.OSZUST_MS = '0';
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
    if (m.t === 'state') { c.state = m.room; c.me = m.me; if (m.room.s && m.room.s.find) c.send({ t: 'p', a: 'found', n: m.room.s.find.n, list: fakeDeezer(m.room.s.find) }); }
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
  wolf.send({ t: 'wact', target: vill[0].me }); await wait(60);
  assert(!wolf.state.w.acted, 'w czasie na zastanowienie nikt nie klika');
  // ktos dochodzi w trakcie: oglada, nie zna rol i nie blokuje nocy
  const late = client(port); await late.open; late.send({ t: 'join', code, name: 'Gosia' }); await wait(80);
  assert.strictEqual(late.state.watching, true);
  assert.strictEqual(late.state.w.roles, undefined, 'dochodzacy nie widzi rol');
  assert(!late.state.w.dead || late.state.w.out);
  await wait(250);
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
  assert.strictEqual(cs[0].state.players.find((p) => p.id === late.me).score, 0, 'widz bez punktu');
  late.send({ t: 'leave' }); await wait(50);

  // --- narrator w kieszeni: 5 zywych graczy (Ala, Bob, Cezary, Dora/back, Fela) ---
  const live = [cs[0], cs[1], cs[2], back, cs[4], f];
  const host = cs[0];
  const startGame = async (g) => {
    host.send({ t: 'lobby' }); await wait(60);
    host.send({ t: 'settings', game: g }); await wait(60);
    host.send({ t: 'start' }); await wait(100);
    assert.strictEqual(host.state.phase, 'show', g + ': faza show');
  };

  // czarne historie: rozwiazanie widzi tylko wskazana osoba
  await startGame('czarne');
  const holder = live.find((c) => c.state.s.solution);
  assert(holder && live.filter((c) => c.state.s.solution).length === 1, 'tylko jedna osoba widzi rozwiazanie');
  assert.strictEqual(holder.me, host.state.s.holderId);
  const other = live.find((c) => c !== holder && c !== host);
  other.send({ t: 'sreveal' }); await wait(60);
  assert(!other.state.s.revealed, 'zwykly gracz nie odkryje');
  holder.send({ t: 'sreveal' }); await wait(60);
  assert(live.every((c) => c.state.s.solution), 'po ujawnieniu widza wszyscy');
  const before = host.state.s.riddle;
  other.send({ t: 'snext' }); await wait(60);
  assert.strictEqual(host.state.s.riddle, before, 'zwykly gracz nie zmieni zagadki');
  holder.send({ t: 'snext' }); await wait(80);
  assert(!host.state.s.revealed, 'nowa zagadka po snext');

  const rid = host.state.s.riddle; const hid = host.state.s.holderId; live.find((c) => c.me === hid).send({ t: 'sknow' }); await wait(50);
  assert.notStrictEqual(host.state.s.riddle, rid, 'znam to: inna zagadka'); assert.strictEqual(host.state.s.holderId, hid, 'ta sama osoba');

  // kalambury: haslo tylko dla pokazujacego, rotacja
  await startGame('kalambury');
  assert.strictEqual(live.filter((c) => c.state.s.options).length, 1, 'hasla widzi tylko pokazujacy');
  assert.strictEqual(live.filter((c) => c.state.s.word).length, 0);
  const p1 = host.state.s.performerId;
  host.send({ t: 'snext' }); await wait(80);
  assert.notStrictEqual(host.state.s.performerId, p1, 'rotacja pokazujacego');

  // zegar rusza po odkryciu hasla, punkt dla zgadujacego i pokazujacego
  assert.strictEqual(host.state.s.ageMs, null, 'zegar czeka');
  const perf = live.find((c) => c.me === host.state.s.performerId); const lucky = live.find((c) => c !== perf);
  lucky.send({ t: 'kpick', i: 0 }); await wait(40); assert.strictEqual(host.state.s.ageMs, null);
  assert.strictEqual(perf.state.s.options.length, 3, 'trzy hasla do wyboru');
  perf.send({ t: 'kpick', i: 0 }); await wait(40); assert(host.state.s.ageMs !== null, 'zegar ruszyl');
  const pts = (c) => host.state.players.find((p) => p.id === c.me).score; const was = pts(perf); const gp = (c) => host.state.s.pts[c.me] || 0;
  lucky.send({ t: 'kguess', id: lucky.me }); await wait(40); assert(!host.state.s.revealed, 'zglasza tylko pokazujacy');
  perf.send({ t: 'kguess', id: lucky.me }); perf.send({ t: 'kguess', id: lucky.me }); await wait(60);
  assert.deepStrictEqual([gp(perf), gp(lucky), pts(perf)], [1, 1, was], 'punkty w grze, nie wieczoru');
  for (let k = host.state.s.no; k < host.state.s.total; k++) { host.send({ t: 'snext' }); await wait(30); }
  assert(!host.state.s.over); host.send({ t: 'snext' }); await wait(40);
  assert(host.state.s.over && host.state.s.revealed, 'koniec partii po ostatnim'); assert.deepStrictEqual([pts(perf), pts(lucky)].map((v) => v > 0), [true, true]);
  assert.strictEqual(pts(perf), was + 1, 'wygrana partia = 1 punkt'); host.send({ t: 'snext' }); await wait(40);
  assert.strictEqual(host.state.s.no, 1); assert.deepStrictEqual(host.state.s.pts, {});

  // ranking: ranker uklada, zatwierdza, nikt inny nie widzi kolejnosci przed pokazaniem
  await startGame('ranking');
  const ranker = live.find((c) => c.me === host.state.s.rankerId);
  assert(ranker.state.s.order, 'ranker widzi kolejnosc');
  assert(live.filter((c) => c !== ranker).every((c) => c.state.s.order === undefined), 'inni nie widza');
  const n = ranker.state.s.items.length;
  ranker.send({ t: 'rorder', order: [...Array(n).keys()].reverse() }); await wait(60);
  assert.deepStrictEqual(ranker.state.s.order, [...Array(n).keys()].reverse());
  ranker.send({ t: 'rorder', order: [0, 0, 0, 0, 0] }); await wait(40);
  assert.deepStrictEqual(ranker.state.s.order, [...Array(n).keys()].reverse(), 'zla permutacja odrzucona');
  ranker.send({ t: 'sreveal' }); await wait(40);
  assert(!ranker.state.s.revealed, 'nie mozna pokazac przed zatwierdzeniem');
  ranker.send({ t: 'rconfirm' }); await wait(40);
  ranker.send({ t: 'rorder', order: [0, 1, 2, 3, 4] }); await wait(40);
  assert.deepStrictEqual(ranker.state.s.order, [...Array(n).keys()].reverse(), 'zatwierdzony nie zmienia sie');
  ranker.send({ t: 'rconfirm' }); await wait(40);
  ranker.send({ t: 'rorder', order: [0, 1, 2, 3, 4] }); await wait(40);
  assert.deepStrictEqual(ranker.state.s.order, [0, 1, 2, 3, 4], 'po odblokowaniu mozna zmienic');
  ranker.send({ t: 'rconfirm' }); ranker.send({ t: 'sreveal' }); await wait(80);
  assert(live.every((c) => c.state.s.order), 'wszyscy widza po pokazaniu');

  // --- Okragly Stol: 6 graczy ---
  await startGame('stol');
  const st = () => host.state.s;
  const who = (id) => live.find((c) => c.me === id);
  const evil = (c) => ['zabojca', 'morgana', 'slugus'].includes(c.state.s.role);
  assert.strictEqual(live.filter(evil).length, 2, '2 zlych przy 6');
  assert.strictEqual(live.find((c) => c.state.s.role === 'merlin').state.s.sees.length, 2);
  assert(live.filter((c) => c.state.s.role === 'rycerz').every((c) => !c.state.s.sees.length), 'rycerz nic nie widzi');
  assert.strictEqual(st().roles, undefined, 'role ukryte');
  const goods = live.filter((c) => !evil(c));
  for (let q = 0; q < 3; q++) {
    const size = st().sizes[q];
    const lead = who(st().leaderId);
    const team = goods.slice(0, size);
    for (const c of team) { lead.send({ t: 'apick', id: c.me }); await wait(30); }
    lead.send({ t: 'asend' }); await wait(50);
    assert.strictEqual(st().stage, 'quest');
    team[0].send({ t: 'acard', ok: false }); await wait(40);
    assert.strictEqual(st().played.length, 0, 'dobry nie sabotuje');
    for (const c of team) { c.send({ t: 'acard', ok: true }); await wait(30); }
    await wait(40);
  }
  assert.strictEqual(st().stage, 'assassin');
  const killer = live.find((c) => c.state.s.role === 'zabojca');
  killer.send({ t: 'akill', id: live.find((c) => c.state.s.role === 'merlin').me }); await wait(60);
  assert.strictEqual(st().winner, 'zli');
  assert(st().roles, 'role po grze');

  // --- przeglad 24.12: wyjscie wilka, zastepca kapitana, powrot bez klucza, slowa bez powtorek ---
  {
    const mk = async (n) => {
      const l = [];
      for (let i = 0; i < n; i++) { const c = client(port); await c.open; c.send(i ? { t: 'join', code: l[0].code, name: 'G' + i } : { t: 'create', name: 'G0' }); await wait(40); l.push(c); }
      return l;
    };
    const run = async (l, game, o) => { l[0].send({ t: 'settings', game, ...o }); await wait(30); l[0].send({ t: 'start' }); await wait(60); };
    let l = await mk(7);
    l[0].send({ t: 'settings', game: 'wilkolak', impostors: 'auto' }); await wait(40);
    assert.strictEqual(l[0].state.impostorsNow, 1, '7 osob: 1 wilk');
    await run(l, 'wilkolak');
    const wolf = l.find((c) => c.state.w.role === 'wilk'); const vil = l.filter((c) => c !== wolf);
    vil[6 - 1].send({ t: 'leave' }); await wait(60);
    assert.strictEqual(wolf.state.phase, 'night', 'wyjscie wiesniaka nie konczy gry');
    assert.strictEqual(wolf.state.w.alive.length, 6);
    wolf.send({ t: 'leave' }); await wait(60);
    assert.strictEqual(vil[0].state.phase, 'wend'); assert.strictEqual(vil[0].state.w.winner, 'wies', 'wilk wyszedl: wygrywa wioska');

    l = await mk(6); const seen = new Set();
    for (let k = 0; k < 5; k++) {
      await run(l, 'agenci'); l[0].state.s.words.forEach((w) => { assert(!seen.has(w), 'powtorka: ' + w); seen.add(w); });
      if (k < 4) { l[0].send({ t: 'lobby' }); await wait(30); }
    }
    let s = l[0].state.s; const t = s.turn; const team = l.filter((c) => s.teams[c.me] === t);
    const cap = team.find((c) => s.caps[t] === c.me); const ops = team.filter((c) => c !== cap);
    ops[0].send({ t: 'gopen', i: cap.state.s.key.indexOf(t) }); await wait(40);
    ops[0].send({ t: 'gcap' }); await wait(40);
    assert.strictEqual(cap.state.s.caps[t], cap.me, 'obecnego kapitana nie mozna zastapic');
    cap.ws.close(); await wait(60);
    assert(ops[0].state.s.canCap); ops[0].send({ t: 'gcap' }); await wait(40);
    assert(ops[0].state.s.key && !ops[0].state.s.can, 'zastepca widzi klucz i nie zgaduje');
    assert(ops[1].state.s.can && !ops[1].state.s.canCap && !ops[1].state.s.key, 'drugi dalej zgaduje');
    const back = client(port); await back.open; back.send({ t: 'rejoin', code: cap.code, token: cap.token }); await wait(60);
    assert(!back.state.s.can && back.state.s.exCap, 'byly kapitan nie zgaduje');

    l = await mk(4); await run(l, 'slowa');
    l[2].ws.close(); await wait(50);
    const x = client(port); await x.open; x.send({ t: 'join', code: l[0].code, name: 'g2' }); await wait(50);
    assert(!x.state && x.errors.length, 'bez zgody nic nie widac');
    assert.strictEqual(l[0].state.knocks.length, 1); assert.strictEqual(l[1].state.knocks.length, 0);
    l[1].send({ t: 'letin', id: l[2].me, ok: true }); await wait(40); assert(!x.state, 'tylko gospodarz wpuszcza');
    l[0].send({ t: 'letin', id: l[2].me, ok: false }); await wait(40); assert(!x.state && x.errors.length === 2);
    x.send({ t: 'join', code: l[0].code, name: 'g2' }); await wait(40);
    l[0].send({ t: 'letin', id: l[2].me, ok: true }); await wait(60);
    assert.strictEqual(x.me, l[2].me); assert(x.state.card); assert.strictEqual(l[0].state.knocks.length, 0);
    const o = client(port); await o.open; o.send({ t: 'rejoin', code: l[0].code, token: l[2].token }); await wait(40); assert(!o.state, 'stary klucz niewazny');
    // wlasny klucz wpuszcza od razu; rezygnacja kasuje prosbe
    l[1].ws.close(); await wait(40);
    const y = client(port); await y.open; y.send({ t: 'join', code: l[0].code, name: 'G1' }); await wait(40); assert.strictEqual(l[0].state.knocks.length, 1);
    y.ws.close(); await wait(50); assert.strictEqual(l[0].state.knocks.length, 0);
    const z = client(port); await z.open; z.send({ t: 'rejoin', code: l[0].code, token: l[1].token }); await wait(50); assert.strictEqual(z.me, l[1].me);
    console.log('  poprawki z przegladu OK');
  }

  // --- Tajni agenci ---
  await startGame('agenci');
  const caps = live.filter((c) => c.state.s.key);
  assert.strictEqual(caps.length, 2, 'klucz widza tylko kapitanowie');
  const turn = st().turn;
  const key = caps[0].state.s.key;
  assert.strictEqual(key.filter((k) => k === turn).length, 9);
  assert.strictEqual(key.filter((k) => k === 'x').length, 1);
  const op = live.find((c) => c.state.s.teams[c.me] === turn && c.state.s.caps[turn] !== c.me);
  who(st().caps[turn]).send({ t: 'gopen', i: 0 }); await wait(40);
  assert(!st().open[0], 'kapitan nie zgaduje');
  op.send({ t: 'gopen', i: key.indexOf('n') }); await wait(50);
  assert.notStrictEqual(st().turn, turn, 'neutralne konczy ture');
  const op2 = live.find((c) => c.state.s.teams[c.me] === st().turn && c.state.s.caps[c.state.s.turn] !== c.me);
  op2.send({ t: 'gopen', i: key.indexOf('x') }); await wait(50);
  assert.strictEqual(st().winner, turn, 'zamachowiec = przegrana');

  // --- samotny gracz: kazda gra da sie wystartowac ---
  const solo = client(port); await solo.open;
  solo.send({ t: 'create', name: 'Solo' }); await wait(80);
  for (const g of ['pytania', 'slowa', 'wilkolak', 'czarne', 'kalambury', 'ranking', 'stol', 'agenci', 'makao', 'pan', 'oszust', 'piotrus', 'kent', 'duren', 'list', 'fala', 'milion', 'zdanie', 'czolko', 'panstwa', 'nuta']) {
    solo.send({ t: 'lobby' }); await wait(40);
    solo.send({ t: 'settings', game: g }); await wait(40);
    solo.send({ t: 'start' }); await wait(80);
    assert.notStrictEqual(solo.state.phase, 'lobby', g + ': start dla 1 gracza');
    assert(!solo.errors.length, g + ': bez bledu ' + solo.errors);
  }
  // wilkolak solo: jedyny gracz moze wykonac noc bez zawieszenia
  solo.send({ t: 'lobby' }); await wait(40);
  solo.send({ t: 'settings', game: 'wilkolak' }); await wait(40);
  solo.send({ t: 'start' }); await wait(80);
  await wait(300); solo.send({ t: 'wact', target: solo.me }); await wait(80);
  assert.notStrictEqual(solo.state.phase, 'night', 'noc sie konczy');

  // --- karciane: przez serwer widac tylko wlasne karty ---
  for (const c of cs) c.ws.close();
  solo.send({ t: 'leave' });
  const trio = [client(port), client(port), client(port)];
  await Promise.all(trio.map((c) => c.open));
  trio[0].send({ t: 'create', name: 'X' }); await wait(80);
  for (const [i, n] of [[1, 'Y'], [2, 'Z']]) { trio[i].send({ t: 'join', code: trio[0].code, name: n }); await wait(50); }
  trio[0].send({ t: 'settings', game: 'makao' }); await wait(40);
  trio[0].send({ t: 'start' }); await wait(100);
  const hands = trio.map((c) => c.state.s.hand);
  assert(hands.every((h) => h.length === 5), 'po 5 kart');
  assert.strictEqual(new Set(hands.flat()).size, 15, 'kazdy widzi inne karty');
  const cur = trio.find((c) => c.me === c.state.s.turnId);
  cur.send({ t: 'k', a: 'draw' }); await wait(60);
  assert.strictEqual(cur.state.s.hand.length, 6, 'dobranie karty');
  trio[0].send({ t: 'snext' }); await wait(60);
  assert.strictEqual(trio[0].state.round, 1, 'nie da sie rozdac w trakcie partii');

  // wyjscie w trakcie gry: imie zostaje na liscie do nastepnego rozdania
  trio[2].send({ t: 'leave' }); await wait(60);
  assert.strictEqual(trio[0].state.players.length, 3, 'wychodzacy zostaje na liscie');
  assert.strictEqual(trio[0].state.players.filter((p) => p.connected).length, 2);
  trio[0].send({ t: 'lobby' }); await wait(60);
  assert.strictEqual(trio[0].state.players.length, 2, 'po powrocie do lobby znika');

  await lateAndHost(port);
  await badRequests(port);
  await botsPlay(port);
  await remoteAndFixes(port);
  await languages(port);
  await songs(port);
  timedRules();
  oszustRules();
  listRules();
  makaoKings();
  kentRules();
  durenRules();
  partyRules();
  fuzzCards();

  console.log('WSZYSTKIE TESTY OK');
  process.exit(0);
})().catch((e) => { console.error('BLAD:', e); process.exit(1); });

// Krol pik atakuje poprzednia osobe, kier nastepna; 2 i 3 w tym samym kolorze bronia.
function makaoKings() {
  const cards = require('./cards');
  const deal = () => {
    const s = cards.start('makao', ['a', 'b', 'c', 'd']);
    s.pile = ['9S'];
    s.seats.forEach((id) => { s.hands[id] = ['5C', '6C', '7C']; });
    return s;
  };
  const at = (s, i) => s.seats[i];
  let s = deal();
  s.turn = 1; s.hands[at(s, 1)].push('KS');
  assert.strictEqual(cards.action(s, at(s, 1), false, { a: 'play', cards: ['KS'] }), null);
  assert.strictEqual(s.turn, 0, 'krol pik -> poprzedni'); assert.strictEqual(s.pendDraw, 5);
  cards.action(s, at(s, 0), false, { a: 'take' });
  assert.strictEqual(s.hands[at(s, 0)].length, 8, 'bierze 5');
  assert.strictEqual(s.turn, 2, 'gra wraca za osobe z krolem');

  s = deal();
  s.turn = 1; s.hands[at(s, 1)].push('KS'); s.hands[at(s, 0)].push('2S', '2H', '3H');
  cards.action(s, at(s, 1), false, { a: 'play', cards: ['KS'] });
  assert(cards.action(s, at(s, 0), false, { a: 'play', cards: ['3H'] }), 'inny kolor nie broni');
  assert.strictEqual(cards.action(s, at(s, 0), false, { a: 'play', cards: ['2S'] }), null);
  assert.strictEqual(s.pendDraw, 7); assert.strictEqual(s.turn, 1, 'obrona idzie na nastepnego');

  s = deal(); s.pile = ['9H'];
  s.turn = 1; s.hands[at(s, 1)].push('KH');
  cards.action(s, at(s, 1), false, { a: 'play', cards: ['KH'] });
  assert.strictEqual(s.turn, 2, 'krol kier -> nastepny');
  s = deal(); s.pile = ['9C'];
  s.turn = 1; s.hands[at(s, 1)].push('KC');
  cards.action(s, at(s, 1), false, { a: 'play', cards: ['KC'] });
  assert.strictEqual(s.pendDraw, 0, 'krol trefl zwykly');
  // dwie osoby: poprzedni = nastepny, po wzieciu gra druga osoba
  s = cards.start('makao', ['a', 'b']); s.pile = ['9S']; s.turn = 0;
  s.hands[at(s, 0)] = ['KS', '5C', '6C'];
  cards.action(s, at(s, 0), false, { a: 'play', cards: ['KS'] });
  assert.strictEqual(s.turn, 1);
  cards.action(s, at(s, 1), false, { a: 'take' });
  assert.strictEqual(s.turn, 0);
}
function listRules() {
  const cards = require('./cards');
  const s = cards.start('list', ['a', 'b', 'c']); const [x, y, z] = s.seats;
  const set = (hx, hy, hz) => { Object.assign(s, { turn: 0, stage: 'play', out: [], safe: [], deck: ['L1', 'L1', 'L1'] }); s.hands = { [x]: hx, [y]: [hy], [z]: [hz] }; };
  const play = (m) => cards.action(s, x, false, { a: 'play', ...m });
  set(['L7', 'L5'], 'L2', 'L3');
  assert(play({ card: 'L5', target: y }), 'list: Hrabina jest obowiazkowa');
  set(['L1', 'L2'], 'L8', 'L3');
  assert(play({ card: 'L1', target: y }), 'list: Strazniczka wymaga zgadywanej karty');
  assert.strictEqual(play({ card: 'L1', target: y, guess: 8 }), null);
  assert(s.out.includes(y), 'list: trafione zgadniecie eliminuje');
  set(['L2', 'L4'], 'L6', 'L3');
  assert.strictEqual(play({ card: 'L2', target: y }), null);
  const v = {}; cards.view(s, x, v); const w = {}; cards.view(s, z, w);
  assert.strictEqual(v.seen.theirs, 'L6', 'list: Kaplan pokazuje karte');
  assert.strictEqual(w.seen, null, 'list: inni jej nie widza');
  set(['L5', 'L2'], 'L8', 'L3');
  assert.strictEqual(play({ card: 'L5', target: y }), null);
  assert(s.out.includes(y), 'list: wyrzucona Ksiezniczka');
  console.log('  list milosny: zasady OK');
}

function oszustRules() {
  const cards = require('./cards');
  const s = cards.start('oszust', ['a', 'b', 'c']); const [x, y, z] = s.seats; s.turn = 0;
  cards.action(s, x, false, { a: 'play', cards: [s.hands[x][0]], rank: 'Q' });
  s.holdUntil = Date.now() + 5000;
  const c = [s.hands[y][0]];
  assert(cards.action(s, y, false, { a: 'play', cards: c, rank: 'Q' }), 'najpierw czas na sprawdzenie');
  s.holdUntil = 0;
  assert(cards.action(s, y, false, { a: 'play', cards: c, rank: 'A' }), 'za daleko');
  assert.strictEqual(cards.action(s, y, false, { a: 'play', cards: c, rank: 'K' }), null); assert.strictEqual(s.claim, 'K');
  s.holdUntil = Date.now() + 5000;
  cards.action(s, x, false, { a: 'check', n: s.moves }); assert(s.reveal && s.reveal.claim === 'K', 'sprawdzac mozna od razu');
  s.turn = s.seats.indexOf(z); s.claim = null; s.last = null; s.hands[z] = ['5S'];
  cards.action(s, z, false, { a: 'play', cards: ['5S'], rank: '5' }); s.holdUntil = Date.now() + 5000;
  assert(cards.action(s, x, false, { a: 'let' }) && !s.over, 'nie mozna od razu puscic'); s.holdUntil = 0;
  cards.action(s, s.seats[s.turn], false, { a: 'let' }); assert.strictEqual(s.winner, z);
}
// Tryb zdalny, ostatnia szansa impostora, Lekarz, „nikogo nie wieszamy”.
async function remoteAndFixes(port) {
  const l = [];
  for (let i = 0; i < 6; i++) { const c = client(port); await c.open; c.send(i ? { t: 'join', code: l[0].code, name: 'R' + i } : { t: 'create', name: 'R0' }); await wait(40); l.push(c); }
  const h = l[0]; const S = () => h.state.s; const by = (id) => l.find((c) => c.me === id);
  const run = async (game, o) => { h.send({ t: 'lobby' }); h.send({ t: 'settings', game, ...o }); h.send({ t: 'start' }); await wait(70); };
  const score = (c) => h.state.players.find((p) => p.id === c.me).score;
  // slowa: zlapany impostor zgaduje
  for (const ok of [true, false]) {
    await run('slowa', { impostors: 1 }); const imp = l.find((c) => c.state.card.hint); const crew = l.filter((c) => c !== imp); const was = l.map(score);
    h.send({ t: 'forcevote' }); await wait(30); l.forEach((c) => c.send({ t: 'vote', target: c === imp ? crew[0].me : imp.me })); await wait(60);
    const r = h.state.result; assert(r.pending && !r.crewText && h.state.players.every((p) => p.imp === undefined), 'slowa jeszcze ukryte');
    imp.send({ t: 'iguess', ok: true }); await wait(30); assert(h.state.result.pending, 'impostor sam nie ocenia');
    h.send({ t: 'next' }); await wait(30); assert.strictEqual(h.state.phase, 'result');
    crew[1].send({ t: 'iguess', ok }); await wait(40); assert.strictEqual(h.state.result.stolen, ok); assert(h.state.result.crewText);
    l.forEach((c, i) => assert.strictEqual(score(c) - was[i], (c === imp) === ok ? 1 : 0));
  }
  // wilkolak: pierwsza noc bez ofiar, lekarz nie powtarza, glos na nikogo
  await run('wilkolak', { impostors: 1, seer: true, doctor: true });
  const role = (x) => l.find((c) => c.state.w.role === x); const wolf = role('wilk'); const doc = role('lekarz'); const vic = role('wies');
  const night = async (heal) => { await wait(320); l.forEach((c) => c.send({ t: 'wact', target: c === doc ? heal.me : c === wolf ? vic.me : doc.me })); await wait(60); };
  await night(doc); assert.strictEqual(h.state.phase, 'day'); assert.strictEqual(h.state.w.deaths.length, 0, 'pierwsza noc');
  const day = async () => { l.forEach((c) => c.send({ t: 'wready' })); await wait(60); l.forEach((c) => c.send({ t: 'wvote', target: 'nikt' })); await wait(60); };
  await day(); assert.strictEqual(h.state.phase, 'wlynch'); assert(h.state.w.lynch.nobody && h.state.w.alive.length === 6);
  h.send({ t: 'wnext' }); await wait(30); await night(vic); assert.strictEqual(h.state.w.deaths.length, 0, 'uratowany');
  await day(); h.send({ t: 'wnext' }); await wait(30); assert.strictEqual(doc.state.w.lastHeal, vic.me); assert.strictEqual(wolf.state.w.lastHeal, undefined);
  await night(vic); assert.strictEqual(h.state.phase, 'night', 'lekarz musi zmienic osobe');
  doc.send({ t: 'wact', target: doc.me }); await wait(50); assert.strictEqual(h.state.w.deaths[0].id, vic.me);
  // Tajni agenci zdalnie: podpowiedz, limit
  await run('agenci', { remote: true }); let t = S().turn; const cap = by(S().caps[t]); const op = l.find((c) => c.state.s.teams[c.me] === t && c !== cap);
  const mine = cap.state.s.key.map((k, i) => (k === t ? i : -1)).filter((i) => i >= 0);
  op.send({ t: 'gopen', i: mine[0] }); await wait(30); assert(!S().open[mine[0]], 'najpierw podpowiedz');
  op.send({ t: 'gclue', word: 'lato', n: 1 }); cap.send({ t: 'gclue', word: 'dwa slowa', n: 1 }); cap.send({ t: 'gclue', word: S().words[0], n: 1 }); await wait(40); assert(!S().clue);
  cap.send({ t: 'gclue', word: 'lato', n: 1 }); await wait(30); assert.deepStrictEqual(S().clue, { word: 'lato', n: 1, left: 2, lang: 'pl' });
  op.send({ t: 'gopen', i: mine[0] }); await wait(30); assert.strictEqual(S().turn, t);
  op.send({ t: 'gopen', i: mine[1] }); await wait(30); assert.notStrictEqual(S().turn, t, 'liczba + 1'); assert(!S().clue);
  const c2 = by(S().caps[S().turn]); c2.ws.close(); await wait(40);
  assert(l.some((c) => c !== c2 && c.state.s.can), 'bez kapitana gra sie nie zatrzymuje');
  const nc = client(port); await nc.open; nc.send({ t: 'rejoin', code: h.code || l[1].code, token: c2.token }); await wait(50); l[l.indexOf(c2)] = nc;
  const H = () => l.find((c) => c.state.hostId === c.me);
  const run2 = async (game) => { H().send({ t: 'lobby' }); await wait(30); H().send({ t: 'settings', game }); H().send({ t: 'start' }); await wait(60); };
  // Okragly Stol zdalnie: glosowanie w apce
  await run2('stol'); const st = () => l[1].state.s;
  for (const [yes, stage] of [[3, 'pick'], [4, 'quest']]) {
    const lead = by(st().leaderId); st().seats.slice(0, st().sizes[0]).forEach((id) => lead.send({ t: 'apick', id })); lead.send({ t: 'asend' }); await wait(40);
    assert.strictEqual(st().stage, 'vote'); l.slice(0, 5).forEach((c, i) => c.send({ t: 'avote', ok: i < yes })); await wait(30);
    assert.strictEqual(st().stage, 'vote'); assert(!st().lastVote || st().lastVote.ok === false, 'glosy ukryte do konca');
    l[5].send({ t: 'avote', ok: false }); await wait(30); assert.strictEqual(st().stage, stage); assert.strictEqual(st().lastVote.ok, yes > 3);
  }
  assert.strictEqual(st().rejects, 1);
  // Ranking zdalnie: wspolny typ; Czolko tylko u reszty
  await run2('ranking'); const rk = by(st().rankerId); const o1 = l.find((c) => c !== rk); const g = st().guess.slice();
  rk.send({ t: 'rgmove', x: g[0], d: 1 }); o1.send({ t: 'rgmove', x: g[0], d: -1 }); await wait(30); assert.deepStrictEqual(st().guess, g);
  o1.send({ t: 'rgmove', x: g[0], d: 1 }); await wait(30); assert.deepStrictEqual(st().guess.slice(0, 2), [g[1], g[0]]);
  await run2('czolko'); assert.strictEqual(st().mode, 'reszta');
  for (const c of l) c.ws.close();
  console.log('  tryb zdalny i naprawy OK');
}
function kentRules() {
  const cards = require('./cards');
  const s = cards.start('kent', ['a', 'b', 'c', 'd']);
  assert.strictEqual(s.teams.length, 2);
  cards.action(s, 'a', true, { a: 'deal' });
  const [x, y] = s.teams[0]; const [z] = s.teams[1];
  const give = s.hands[x][0]; const take = s.table[0];
  cards.action(s, x, false, { a: 'swap', give, take });
  assert(s.hands[x].includes(take) && s.table.includes(give), 'wymiana');
  assert(cards.action(s, z, false, { a: 'swap', give: s.hands[z][0], take }), 'karta juz zabrana');
  const old = s.table.slice();
  for (const id of s.seats) cards.action(s, id, false, { a: 'pass' });
  assert.notDeepStrictEqual(s.table, old, 'nowe karty na stole');
  s.hands[x] = ['7S', '7H', '7D', '7C']; s.hands[y] = ['2S', '3S', '4S', '5S']; s.hands[z] = ['2H', '3H', '4H', '5H'];
  s.hands[s.teams[1][1]] = ['2D', '3D', '4D', '5D']; s.table = ['9S', '9H', 'JD', 'KC'];
  const v = {}; cards.view(s, z, v);
  assert(!JSON.stringify(v).includes('7S'), 'nie widac cudzej reki');
  cards.action(s, y, false, { a: 'kent' });
  assert.deepStrictEqual(s.letters, [0, 1], 'kent trafiony');
  for (const [who, a, want] of [[x, 'kent', [1, 1]], [z, 'kontra', [2, 1]]]) {
    cards.action(s, 'a', true, { a: 'deal' });
    s.seats.forEach((id, i) => { s.hands[id] = ['2', '3', '4', '5'].map((r) => r + 'SHDC'[i]); });
    s.hands[x] = ['7S', '7H', '7D', '7C'];
    cards.action(s, who, false, { a, team: 0 });
    assert.deepStrictEqual(s.letters, want, a);
  }
  assert.deepStrictEqual(cards.start('kent', ['a', 'b', 'c', 'd', 'e']).teams.map((t) => t.length), [2, 3]);
}
function durenRules() {
  const cards = require('./cards');
  const s = cards.start('duren', ['a', 'b', 'c']);
  const [a, b, c] = s.seats;
  Object.assign(s, { attacker: 0, defender: 1, turn: 0, trumpCard: '6H' });
  s.deck = [];
  s.hands[a] = ['7S', '7D', 'KS']; s.hands[b] = ['9S', '6H', 'QC']; s.hands[c] = ['9D', '8C'];
  const live = new Set(s.seats);
  assert.strictEqual(cards.action(s, a, false, { a: 'play', cards: ['7S', '7D'] }, live), null);
  assert(cards.action(s, b, false, { a: 'play', cards: ['QC'], on: '7S' }, live), 'zly kolor nie bije');
  cards.action(s, b, false, { a: 'play', cards: ['9S'], on: '7S' }, live);
  cards.action(s, b, false, { a: 'play', cards: ['6H'], on: '7D' }, live); // atut
  cards.action(s, a, false, { a: 'pass' }, live);
  assert.strictEqual(s.table.length, 2, 'czekamy na c');
  cards.action(s, c, false, { a: 'play', cards: ['9D'] }, live);
  cards.action(s, b, false, { a: 'take' }, live);
  assert.strictEqual(s.hands[b].length, 6, 'broniacy wzial 5 kart');
  assert.strictEqual(s.seats[s.attacker], c, 'atakuje osoba po broniacym');
}

// Losowe partie: gry sie koncza, karty nie gina i nie dubluja sie.
function fuzzCards() {
  const cards = require('./cards');
  const R = (n) => Math.floor(Math.random() * n);
  const one = (a) => a[R(a.length)];
  const total = { makao: 52, pan: 24, oszust: 52, piotrus: 53, kent: 52, duren: 36, list: 16, tysiac: 24 };
  const sizes = { makao: [1, 2, 5, 8], pan: [1, 2, 3, 4], oszust: [1, 2, 4, 8], piotrus: [2, 3, 8], kent: [1, 4, 7, 10], duren: [1, 2, 4, 6], list: [1, 2, 3, 4], tysiac: [3] };
  for (const kind of cards.CARD_GAMES) {
    for (const n of sizes[kind]) {
      let finished = 0;
      for (let g = 0; g < 150; g++) {
        const ids = Array.from({ length: n }, (_, i) => 'p' + i);
        const s = cards.start(kind, ids);
        for (let step = 0; step < 4000 && !s.over; step++) {
          const id = s.seats[s.turn];
          const v = {}; cards.view(s, id, v);
          const hand = s.hands[id];
          if (kind === 'makao') {
            if (s.catchable && R(2)) cards.action(s, one(ids), false, { a: R(2) ? 'makao' : 'catch' });
            if (s.over || s.seats[s.turn] !== id) continue;
            const before = s.moves + JSON.stringify([s.turn, s.drew, s.pile.length, hand.length, s.skips]);
            if (v.legal.length && R(5)) {
              const c = one(v.legal);
              const same = s.drew ? [] : hand.filter((x) => x !== c && x.slice(0, -1) === c.slice(0, -1));
              assert.strictEqual(cards.action(s, id, false, { a: 'play', cards: [c, ...same.slice(0, R(same.length + 1))], suit: one(['S', 'H', 'D', 'C']), rank: one(['5', '7', '10', null]) }), null);
            } else cards.action(s, id, false, { a: s.drew ? 'pass' : s.pendDraw ? 'take' : s.pendSkip ? 'wait' : 'draw' });
            assert.notStrictEqual(before, s.moves + JSON.stringify([s.turn, s.drew, s.pile.length, hand.length, s.skips]) + (n === 1 ? step : ''), 'makao: ruch cos zmienia');
          } else if (kind === 'pan') {
            if (v.legal.length && (R(8) || s.pile.length < 2)) {
              // zwykle najnizsza pasujaca (tak graja ludzie), czasem losowa
              const c = !s.pile.length ? '9H' : R(4) ? v.hand.find((x) => v.legal.includes(x)) : one(v.legal);
              assert.strictEqual(cards.action(s, id, false, { a: 'play', cards: [c] }), null);
            } else {
              assert(s.pile.length > 1, 'pan: zawsze jest ruch');
              cards.action(s, id, false, { a: 'take' });
            }
          } else if (kind === 'oszust') {
            const checker = one(ids);
            if (s.last && R(4) === 0) cards.action(s, checker, false, { a: 'check', n: s.moves });
            else if (s.pendingWin) cards.action(s, id, false, { a: 'let' });
            else cards.action(s, id, false, { a: 'play', cards: hand.slice(0, 1 + R(Math.min(4, hand.length))), rank: 'Q' });
          } else if (kind === 'kent') {
            const p = one(ids); const h = s.hands[p];
            if (s.stage !== 'play') cards.action(s, p, true, { a: 'deal' });
            else if (R(60) === 0) cards.action(s, p, false, { a: one(['kent', 'kontra']), team: R(s.teams.length) });
            else cards.action(s, p, false, R(3) ? { a: 'swap', give: one(h), take: one(s.table) } : { a: 'pass' });
            if (s.stage === 'setup') continue;
          } else if (kind === 'duren') {
            const p = one(ids); const w = {}; cards.view(s, p, w);
            if (w.defending) {
              const c = w.legal[0];
              if (c && R(6)) assert.strictEqual(cards.action(s, p, false, { a: 'play', cards: [c], on: w.beats[c][0] }), null);
              else cards.action(s, p, false, { a: 'take' });
            } else if (w.legal.length && R(3)) assert.strictEqual(cards.action(s, p, false, { a: 'play', cards: [w.legal[0]] }), null);
            else cards.action(s, p, false, { a: R(200) ? 'pass' : 'skip' });
            if (R(300) === 0) cards.action(s, p, true, { a: 'skip' });
          } else if (kind === 'tysiac') {
            if (s.stage === 'point') cards.action(s, id, true, { a: 'deal' });
            else if (R(30) === 0) cards.action(s, id, true, { a: 'skip' });
            else if (s.stage === 'bid') cards.action(s, id, false, { a: v.canBid && R(3) ? 'bid' : 'fold' });
            else if (s.stage === 'give') cards.action(s, id, false, { a: 'give', card: one(v.hand), to: one(v.giveTo) });
            else if (s.stage === 'declare') assert.strictEqual(cards.action(s, id, false, { a: 'declare', v: v.bid }), null);
            else {
              const c = one(v.legal);
              assert.strictEqual(cards.action(s, id, false, { a: 'play', cards: [c], meld: v.meldable.includes(c) }), null);
            }
          } else if (kind === 'list') {
            if (s.stage === 'point') cards.action(s, id, true, { a: 'deal' });
            else {
              const c = one(v.legal);
              assert.strictEqual(cards.action(s, id, false, { a: 'play', card: c, target: v.targets[c].length ? one(v.targets[c]) : null, guess: 2 + R(7) }), null);
              if (R(50) === 0) cards.action(s, id, true, { a: 'skip' });
            }
          } else {
            cards.action(s, id, false, { a: 'pick', i: R(v.targetN) });
          }
          const all = Object.values(s.hands).flat()
            .concat(s.kind === 'makao' ? s.pile.concat(s.deck) : s.pile || [])
            .concat(kind === 'kent' ? s.table.concat(s.deck, s.discard) : [])
            .concat(kind === 'list' ? s.deck.concat(s.open, s.burned || [], Object.values(s.discards).flat()) : [])
            .concat(kind === 'duren' ? s.deck.concat(s.table.flatMap((t) => (t.d ? [t.a, t.d] : [t.a]))) : [])
            .concat(kind === 'tysiac' ? s.trick.map((p) => p.c).concat(s.stage === 'bid' ? s.musik : []) : []);
          if (kind !== 'list') assert.strictEqual(new Set(all).size, all.length, kind + ': duplikat karty'); // w Liście miłosnym karty się powtarzają
          if (kind !== 'piotrus') assert.strictEqual(all.length + (kind === 'list' ? 0 : kind === 'tysiac' ? s.tricks * 3 : s.out || 0), total[kind], kind + ': karta zginela');
          else assert(all.filter((c) => c === 'JK').length === 1, 'jest jeden Piotrus');
        }
        if (s.over) finished++;
      }
      assert(finished > 0, kind + ' ' + n + ': zadna partia sie nie konczy');
      console.log('  ' + kind + ' x' + n + ': skonczone ' + finished + '/150');
    }
  }
}

function partyRules() {
  const party = require('./party');
  const ids = ['a', 'b', 'c', 'd'];
  const live = new Set(ids);
  const look = (s, id) => { const v = {}; party.view(s, id, v); return v; };
  const act = (s, id, o, host) => party.action(s, id, !!host, o, live);
  // fala: tylko podpowiadajacy widzi pole, punkty wg odleglosci
  let s = party.start('fala', ids, {}, {});
  let hero = look(s, 'a').heroId; let rest = ids.filter((x) => x !== hero);
  s.target = 50;
  assert.strictEqual(look(s, hero).target, 50);
  assert(rest.every((x) => look(s, x).target === undefined), 'pole ukryte');
  act(s, hero, { a: 'ans', v: 50 }); assert.strictEqual(look(s, hero).done.length, 0, 'podpowiadajacy nie celuje');
  [[0, 50], [1, 60], [2, 90]].forEach(([i, v]) => act(s, rest[i], { a: 'ans', v }));
  assert.strictEqual(s.stage, 'reveal');
  assert.deepStrictEqual(rest.map((x) => s.pts[x]).concat(s.pts[hero]), [4, 3, 0, 2]);
  // milion
  for (const [mode, real, tips, want] of [['milion', 1, [1, 0, 1], [1, 0, 1]], ['dycha', 5, [5, 6, 9], [2, 1, 0]]]) {
    s = party.start('milion', ids, {}, { milionMode: mode });
    hero = look(s, 'a').heroId; rest = ids.filter((x) => x !== hero);
    rest.forEach((x, i) => act(s, x, { a: 'ans', v: tips[i] }));
    assert(!look(s, rest[0]).all, 'typy ukryte');
    act(s, hero, { a: 'ans', v: real });
    assert.deepStrictEqual(rest.map((x) => s.pts[x]), want, mode);
  }
  // talia Cards Against Humanity: biale i czerwone z cah.json
  {
    for (const [deck, file] of [['pl', 'cah-pl'], ['en', 'cah']]) {
    const cah = require(`./data/${file}.json`);
    const c = party.start('zdanie', ['a', 'b', 'c'], {}, { zdanieDeck: deck });
    assert(cah.zdania.includes(c.text) && c.need === c.text.split('____').length - 1, 'zdanie z talii CAH');
    assert(Object.values(c.hands).flat().every((x) => cah.odpowiedzi.includes(x)), 'karty z talii CAH');
    }
  }

  // bingo: plansze, zakreślanie i wygrana linia
  {
    const nuta = require('./nuta');
    const b = party.start('nuta', ['a', 'b'], {}, { nutaMode: 'bingo' });
    assert([0, 1, 2, 3, 4].every((c) => b.boards.a.filter((x) => x === c).length === 5), 'po piec pol w kolorze');
    const live = new Set(['a', 'b']); const color = b.color; const type = nuta.COLORS[color].types[0];
    Object.assign(b, { stage: 'answer', played: true, q: { type, year: 2000, range: 4 }, song: { artist: 'Abba', title: 'Waterloo', year: 1974 } });
    const good = { przed: 0, przod: 1971, zakres: 1976, wykonawca: 'abba', tytul: 'waterloo' }[type];
    const bad = { przed: 1, przod: 1975, zakres: 1990, wykonawca: 'xyz', tytul: 'xyz' }[type];
    nuta.action(b, 'a', true, { a: 'ans', v: good }, live, () => {});
    nuta.action(b, 'b', false, { a: 'ans', v: bad }, live, () => {});
    assert(b.stage === 'reveal' && b.pts.a === 1 && b.pts.b === 0, 'pole za dobra odpowiedz');
    const other = b.boards.a.findIndex((c, i) => c === color && !b.marks.a[i]);
    nuta.action(b, 'a', true, { a: 'mark', i: other }, live, () => {});
    assert(b.marks.a[other] && b.pts.a === 1, 'znaczek przeniesiony');
    nuta.action(b, 'b', false, { a: 'mark', i: 0 }, live, () => {});
    assert(b.pts.b === 0, 'bez dobrej odpowiedzi nie ma pola');
    [0, 1, 2, 3, 4].forEach((i) => { b.marks.a[i] = true; });
    nuta.action(b, 'a', true, { a: 'next' }, live, () => assert.fail('po linii koniec'));
    assert(b.over && b.winners.join() === 'a', 'wygrywa linia');
  }

  // bingo: rok +4 tylko w przód, a „przed czy po” dzieli piosenki mniej więcej na pół
  {
    const nuta = require('./nuta');
    const at = (v) => nuta.score({ q: { type: 'przod' }, song: { year: 1984 } }, v);
    assert.deepStrictEqual([at(1979), at(1980), at(1984), at(1985)], [0, 1, 1, 0]);
    for (const nutaEra of ['mix', 'stare', 'srednie', 'nowe']) {
      const songs = nuta.songsFor({ nutaEra });
      for (let i = 0; i < 20; i++) {
        const y = nuta.pivot(songs); const share = songs.filter((x) => x[2] < y).length / songs.length;
        assert(share > 0.35 && share < 0.65, nutaEra + ': ' + y + ' dzieli ' + share);
      }
    }
  }

  // zdanie: autorzy tajni do wyboru
  s = party.start('zdanie', ids, {}, {});
  hero = look(s, 'a').heroId; rest = ids.filter((x) => x !== hero);
  rest.forEach((x) => act(s, x, { a: 'ans', cards: look(s, x).hand.slice(0, s.need) }));
  assert.strictEqual(s.stage, 'judge');
  assert(look(s, hero).entries.every((e) => !e.id), 'autorzy ukryci');
  act(s, rest[0], { a: 'pick', i: 0 }); assert.strictEqual(s.stage, 'judge', 'wybiera tylko sedzia');
  act(s, hero, { a: 'pick', i: s.entries.findIndex((e) => e.id) }); assert.strictEqual(s.entries.length, 4, 'trzy osoby i los'); assert.strictEqual(Object.values(s.pts).reduce((a, b) => a + b), 1);
  // rozlaczony nie blokuje
  s = party.start('fala', ids, {}, {}); hero = look(s, 'a').heroId; rest = ids.filter((x) => x !== hero);
  act(s, rest[0], { a: 'ans', v: 1 }); act(s, rest[1], { a: 'ans', v: 1 });
  party.settle(s, new Set([hero, rest[0], rest[1]])); assert.strictEqual(s.stage, 'reveal');
  // cale losowe partie
  const R = (n) => Math.floor(Math.random() * n);
  for (const kind of ['fala', 'milion', 'zdanie']) for (const n of [1, 2, 3, 10]) for (let g = 0; g < 40; g++) {
    const who = Array.from({ length: n }, (_, i) => 'p' + i); const lv = new Set(who);
    const x = party.start(kind, who, {}, { milionMode: 'mix' });
    let k = 0;
    for (; k < 9000 && !x.over; k++) {
      const id = who[R(n)]; const v = look(x, id);
      const o = v.stage === 'reveal' ? { a: 'next' } : v.stage === 'judge' ? { a: 'pick', i: R(v.entries.length) }
        : R(12) === 0 ? { a: 'swap' } : R(12) === 0 ? { a: 'reroll' } : kind === 'zdanie' ? { a: 'ans', cards: v.hand.slice(0, v.need) } : { a: 'ans', v: R(kind === 'fala' ? 101 : v.type === 'milion' ? 2 : 11) };
      party.action(x, id, id === 'p0', o, lv);
      if (kind === 'zdanie') {
        const c = Object.values(x.hands).flat().concat(x.deck, x.discard);
        assert.strictEqual(new Set(c).size, c.length, 'karty sie nie dubluja');
        assert.strictEqual(c.length, require('./data/cah-pl.json').odpowiedzi.length, 'karty nie gina');
      }
    }
    assert(x.over, kind + ' x' + n + ': gra sie konczy');
  }
  console.log('  gry rundowe OK');
}

// Dolaczanie w trakcie, korona po powrocie, glosowanie bez zawieszonego gracza.
async function lateAndHost(port) {
  const c = ['A', 'B', 'C', 'D'].map(() => client(port)); await Promise.all(c.map((x) => x.open));
  c[0].send({ t: 'create', name: 'A' }); await wait(60); const code = c[0].code;
  for (const i of [1, 2]) { c[i].send({ t: 'join', code, name: 'ABC'[i] }); await wait(30); }
  c[0].send({ t: 'settings', game: 'pytania' }); c[0].send({ t: 'start' }); await wait(60);
  c[3].send({ t: 'join', code, name: 'D' }); await wait(60);
  assert(c[3].state.watching && !c[3].state.card, 'oglada bez karty');
  c[0].send({ t: 'ready' }); c[1].send({ t: 'ready' }); await wait(60);
  assert.strictEqual(c[0].state.phase, 'vote', 'widz nie liczy sie do wiekszosci');
  c[0].send({ t: 'vote', target: c[1].me }); c[1].send({ t: 'vote', target: c[0].me }); c[2].send({ t: 'vote', target: c[0].me }); await wait(80);
  assert.strictEqual(c[0].state.phase, 'result', 'widz nie blokuje glosowania');
  c[0].send({ t: 'next' }); await wait(60); assert(c[3].state.card, 'w nastepnej rundzie gra');
  c[0].send({ t: 'forcevote' }); await wait(40);
  c[1].send({ t: 'endvote' }); await wait(40); assert.strictEqual(c[0].state.phase, 'vote');
  c[0].send({ t: 'endvote' }); await wait(40); assert.strictEqual(c[0].state.phase, 'result', 'gospodarz konczy glosowanie');
  // korona wraca
  const { token, me } = c[0]; c[0].ws.close(); await wait(60);
  assert.notStrictEqual(c[1].state.hostId, me);
  c[0] = client(port); await c[0].open; c[0].send({ t: 'rejoin', code, token }); await wait(60);
  assert.strictEqual(c[1].state.hostId, me, 'korona wraca do gospodarza');
  // dochodzacy od razu gra w grach rundowych i Tajnych agentach, w kartach oglada
  const go = async (game) => {
    c[3].send({ t: 'leave' }); await wait(30); c[0].send({ t: 'lobby' }); await wait(30);
    c[0].send({ t: 'settings', game }); c[0].send({ t: 'start' }); await wait(50);
    c[3] = client(port); await c[3].open; c[3].send({ t: 'join', code, name: 'D' }); await wait(60);
    return c[3].state;
  };
  for (const g of ['fala', 'milion', 'zdanie', 'czolko', 'panstwa', 'agenci']) assert(!(await go(g)).watching, g + ': gra od razu');
  for (const g of ['makao', 'pan', 'kent', 'oszust', 'duren', 'piotrus', 'list', 'stol']) assert((await go(g)).watching, g + ': oglada');
  // panstwa: wpisywanie nie odswieza innych
  await go('panstwa'); const { letter, no } = c[1].state.s; const seen = c[0].state;
  c[1].send({ t: 'p', a: 'draft', i: 0, v: letter + 'x', no, l: letter }); await wait(50);
  assert.strictEqual(c[0].state, seen, 'bez odswiezania');
  for (const x of c) x.ws.close();
}
// Jeden człowiek i boty: każda gra karciana dochodzi dalej, błędów brak, po wyjściu pokój znika.
async function botsPlay(port) {
  const { rooms } = require('./server');
  const h = client(port); await h.open; h.send({ t: 'create', name: 'Tester' }); await wait(60);
  h.send({ t: 'settings', game: 'tysiac' }); await wait(40);
  h.send({ t: 'addbot', n: 2 }); await wait(250);
  assert.strictEqual(h.state.players.length, 3, 'boty dolaczyly');
  h.send({ t: 'start' });
  const { move } = require('./bots'); const mem = {};
  const room = rooms.get(h.code);
  for (let i = 0; i < 300 && !(room.s && room.s.stage === 'point'); i++) {
    const m = h.state.phase === 'show' && move(h.state, h.me, mem, 60000, { bots: room.botIds });
    if (m) h.send(m);
    await wait(30);
  }
  assert.strictEqual(room.s.stage, 'point', 'rozdanie z botami dochodzi do konca');
  for (const g of ['makao', 'pan', 'oszust', 'duren', 'piotrus', 'list', 'kent', 'zdanie', 'fala', 'milion', 'czolko', 'panstwa', 'kalambury', 'ranking', 'stol', 'agenci', 'wilkolak', 'slowa']) {
    h.send({ t: 'lobby' }); await wait(30);
    h.send({ t: 'settings', game: g }); h.send({ t: 'start' }); await wait(g === 'wilkolak' ? 600 : 150);
    assert.notStrictEqual(h.state.phase, 'lobby', g + ': start z botami');
  }
  h.send({ t: 'leave' }); await wait(400);
  assert(!rooms.has(h.code), 'boty wychodza za czlowiekiem');
  h.ws.close();
}
async function badRequests(port) {
  const http = require('http');
  const get = (path, headers) => new Promise((res, rej) => http.get({ port, path, headers }, (r) => { let n = 0; r.on('data', (d) => { n += d.length; }); r.on('end', () => res({ code: r.statusCode, h: r.headers, n })); }).on('error', rej));
  assert.strictEqual((await get('/%')).code, 400);
  assert.strictEqual((await get('/%00')).code, 404);
  assert.strictEqual((await get('/..%2fserver.js')).code, 404);
  const big = client(port); await big.open; big.ws.on('error', () => {}); big.ws.send('x'.repeat(9000)); await wait(80);
  const raw = await get('/app.js'); const br = await get('/app.js', { 'accept-encoding': 'gzip, br' });
  assert.strictEqual(raw.code, 200, 'serwer zyje'); assert(br.n < raw.n / 2, 'kompresja');
  assert.strictEqual((await get('/app.js', { 'accept-encoding': 'br', 'if-none-match': br.h.etag })).code, 304);
}
function timedRules() {
  const party = require('./party');
  const ids = ['a', 'b', 'c', 'd']; const live = new Set(ids);
  const look = (s, id) => { const v = {}; party.view(s, id, v); return v; };
  const act = (s, id, o, host) => party.action(s, id, !!host, o, live);
  // Czolko
  let s = party.start('czolko', ids, {}, { czolkoMode: 'reszta' });
  for (let k = 0; k < 4; k++) {
    const hero = look(s, 'a').heroId; const o = ids.find((x) => x !== hero);
    act(s, o, { a: 'go' }); assert.strictEqual(s.stage, 'ready', 'startuje zgadujacy');
    act(s, hero, { a: 'go' });
    act(s, o, { a: 'word', ok: true, n: 0 }); assert.strictEqual(s.words.length, 0, 'nie w czasie odliczania');
    s.endAt = Date.now() + 1000;
    assert.strictEqual(look(s, hero).word, undefined, 'zgadujacy nie widzi hasla'); assert(look(s, o).word);
    act(s, hero, { a: 'word', ok: true, n: 0 }); assert.strictEqual(s.words.length, 0, 'sam sobie nie zalicza');
    act(s, o, { a: 'word', ok: true, n: 0 }); act(s, o, { a: 'word', ok: true, n: 0 }); assert.strictEqual(s.words.length, 1, 'podwojny klik');
    act(s, hero, { a: 'word', ok: false, n: 1 }); assert.strictEqual(s.words.length, 1, 'to samo haslo z dwoch telefonow');
    s.lastAt = 0; act(s, hero, { a: 'word', ok: false, n: 1 }); assert.strictEqual(s.words.length, 2);
    party.expire(s); assert.strictEqual(s.pts[hero], 1);
    assert(s.words[2].late && !s.over, 'ostatnie haslo na liscie, wynik do poprawki');
    act(s, o, { a: 'fix', i: 2 }); assert.strictEqual(s.pts[hero], 2); act(s, o, { a: 'fix', i: 2 }); act(s, o, { a: 'fix', i: 99 }); assert.strictEqual(s.pts[hero], 1);
    act(s, hero, { a: 'next' });
  }
  assert(s.over, 'kazdy zgadywal raz');
  s = party.start('czolko', ids, {}, { czolkoMode: 'czolo' });
  const h = look(s, 'a').heroId; act(s, h, { a: 'go', tilt: true }); s.endAt = Date.now() + 1000;
  act(s, h, { a: 'word', ok: true, n: 0 }); assert(s.words[0].ok && look(s, 'a').tilt, 'kiwniecie zalicza');
  // Panstwa-miasta
  s = party.start('panstwa', ids, {}, { panstwaMode: 'klasyk' }); s.letter = 'S';
  const put = (id, list) => list.forEach((v, i) => act(s, id, { a: 'draft', i, v, no: s.no, l: s.letter }));
  put('a', ['Szwecja', 'Sopot', 'Świat', 'Słoń', 'Sosna', '']);
  act(s, 'a', { a: 'stop' }); assert(!s.fin.length && s.endAt - Date.now() > 100000, 'STOP dopiero z kompletem, limit 2 min');
  put('a', ['Szwecja', 'Sopot', 'Świat', 'Słoń', 'Sosna', 'Stół']);
  put('b', ['szwecja ', 'Suwałki', 'Łódź', '', '', 'Sxx']);
  act(s, 'a', { a: 'stop' }); assert(s.endAt > Date.now() && s.endAt < Date.now() + 11000);
  assert(!look(s, 'b').table, 'odpowiedzi ukryte'); party.expire(s); assert.strictEqual(s.stage, 'check');
  act(s, 'b', { a: 'bad', i: 5, key: 'sxx' }); assert.strictEqual(s.bad['5:sxx'], undefined, 'swojej nie skreslam');
  act(s, 'c', { a: 'bad', i: 5, key: 'sxx' }); assert(look(s, 'a').table[5].find((g) => g.key === 'sxx').ok, '1 z 3 to za malo');
  act(s, 'd', { a: 'bad', i: 5, key: 'sxx' });
  act(s, 'b', { a: 'next' }); assert.strictEqual(s.stage, 'check', 'zatwierdza gospodarz');
  for (let k = 0; k < s.cats.length; k++) act(s, 'a', { a: 'next' }, true);
  assert.deepStrictEqual([s.pts.a, s.pts.b, s.pts.c], [5 + 10 + 15 + 15 + 15 + 15, 5 + 10, 0]);
  for (let k = 0; k < 4; k++) { act(s, 'a', { a: 'next' }, true); act(s, 'a', { a: 'skip' }, true); for (let i = 0; i < s.cats.length; i++) act(s, 'a', { a: 'next' }, true); }
  assert(s.over, '5 rund'); assert.deepStrictEqual(look(s, 'a').win, ['a']);
  console.log('  Czolko i Panstwa-miasta OK');
}

// Języki: każda treść ma tłumaczenie, a każdy gracz dostaje ją w swoim
async function languages(port) {
  const D = (f) => require('./data/' + f + '.json'); const T = (f) => D('i18n/' + f);
  const all = {
    questions: D('questions').flatMap((x) => [x.topic, x.q, x.fake]), words: D('words').flatMap((x) => [x.cat, x.crew, x.imp, ...x.hints]),
    riddles: D('riddles').flatMap((x) => [x.riddle, x.solution]), rankings: D('rankings').flatMap((x) => [x.title, ...x.items]),
    kalambury: D('kalambury').flatMap((x) => [x.cat, ...x.w]), agenci: D('agenci'), fala: D('fala').flat(),
    milion: [...D('milion').milion, ...D('milion').dycha], panstwa: Object.values(D('panstwa')).flat(),
  };
  const holes = (t) => t.split('____').length;
  for (const [f, list] of Object.entries(all)) for (const t of list) {
    const x = T(f)[t]; assert(x && x[0] && x[1], `brak tlumaczenia (${f}): ${t}`);
    assert(holes(t) === holes(x[0]) && holes(t) === holes(x[1]), 'luki: ' + t);
  }
  for (const k of [0, 1]) assert.strictEqual(new Set(D('agenci').map((w) => T('agenci')[w][k])).size, D('agenci').length, 'slowa na planszy bez powtorek');

  const l = [client(port), client(port), client(port)]; await Promise.all(l.map((c) => c.open));
  l[0].send({ t: 'create', name: 'Ola', lang: 'pl' }); await wait(50);
  l[1].send({ t: 'join', code: l[0].code, name: 'Ben', lang: 'en' }); l[2].send({ t: 'join', code: l[0].code, name: 'Uwe', lang: 'de' }); await wait(50);
  l[0].send({ t: 'settings', game: 'agenci', remote: true }); l[0].send({ t: 'start' }); await wait(60);
  const w = l[0].state.s.words[0];
  assert.strictEqual(l[0].state.tr, undefined); assert.strictEqual(l[1].state.tr[w], T('agenci')[w][0]); assert.strictEqual(l[2].state.tr[w], T('agenci')[w][1]);
  l[2].send({ t: 'lang', lang: 'en' }); await wait(40); assert.strictEqual(l[2].state.tr[w], T('agenci')[w][0], 'zmiana jezyka w trakcie');
  l[2].send({ t: 'lang', lang: 'xx' }); await wait(40); assert.strictEqual(l[0].state.players[2].lang, 'en');
  // tajne rzeczy nie wyciekaja przez tlumaczenia
  l[0].send({ t: 'lobby' }); l[0].send({ t: 'settings', game: 'czarne' }); l[0].send({ t: 'start' }); await wait(60);
  for (const c of l.slice(1)) assert.strictEqual(Object.keys(c.state.tr).length, c.state.s.holderId === c.me ? 2 : 1);

  // Panstwa-miasta: to samo slowo w dwoch jezykach to powtorka
  const party = require('./party'); const ids = ['a', 'b', 'c']; const live = new Set(ids);
  const s = party.start('panstwa', ids, {}, { panstwaMode: 'klasyk', plOnly: false }); s.letter = 'P';
  const act = (id, m, host) => party.action(s, id, !!host, m, live);
  const put = (id, v, lang) => act(id, { a: 'draft', i: 0, v, no: 1, l: 'P', lang });
  put('a', 'Polska', 'pl'); put('b', 'Poland', 'en'); put('c', 'Polnisch', 'de'); act('a', { a: 'skip' }, true);
  act('c', { a: 'bad', i: 0, key: 'poland' });
  act('a', { a: 'same', i: 0, k1: 'polska', k2: 'brak' }); act('b', { a: 'same', i: 0, k1: 'polska', k2: 'poland' });
  const out = {}; party.view(s, 'a', out); const g = out.table[0].find((x) => x.key === 'polska');
  assert.deepStrictEqual([out.table[0].length, g.ids.length, g.pts, g.texts.length, g.votes], [2, 2, 0, 2, ['c']], 'glosy przechodza na polaczona odpowiedz');
  act('c', { a: 'bad', i: 0, key: 'polska' }); const o2 = {}; party.view(s, 'a', o2); assert.strictEqual(o2.table[0].find((x) => x.key === 'polska').pts, 5);
  for (let k = 0; k < 30; k++) { const r = party.start('panstwa', ids, {}, { plOnly: false }); assert.notStrictEqual(r.letter, 'Ł'); }
  console.log('  jezyki OK');
}

// ---------- Co to leci? ----------
// udawany telefon gospodarza: oddaje najpierw cover, koncert i obcy adres, potem wlasciwe nagranie
let deezerDown = false;
function fakeDeezer({ artist, title }) {
  if (deezerDown) return null;
  const t = (name, tt, n, host = 'cdnt-preview.dzcdn.net') => ({ title: tt, title_short: tt, link: 'https://www.deezer.com/track/' + n, preview: `https://${host}/${n}.mp3`, artist: { name }, album: { title: 'A', cover_medium: 'https://cdn-images.dzcdn.net/c.jpg' } });
  return [t('Karaoke Band', title, 1), t(artist, title + ' (Live)', 2), t(artist, title, 3, 'zly-dzcdn.net'), { ...t(artist, title, 5), preview: '' }, t(artist, title + ' (Remastered 2011)', 4)];
}
async function songs(port) {
  const nuta = require('./nuta');
  // dane
  for (const [k, list] of Object.entries(nuta.SONGS)) {
    assert.strictEqual(new Set(list.map((x) => x[0] + x[1])).size, list.length, 'powtorki: ' + k);
    for (const [a, t, y, g] of list) assert(nuta.STYLES.includes(g) && a && t && Number.isInteger(y) && y > 1950 && y <= new Date().getFullYear(), a + t);
  }
  // wpisywane nazwy
  const is = (type, said, artist, title) => nuta.sameText(type, said, { artist, title });
  assert(is('wykonawca', 'acdc', 'AC/DC', '') && is('wykonawca', 'ac dc', 'AC/DC', '') && is('wykonawca', 'cranberries', 'The Cranberries', '') && is('wykonawca', 'guns and roses', "Guns N' Roses", ''));
  assert(is('wykonawca', 'podsiadlo', 'Dawid Podsiadło', '') && is('wykonawca', 'Micheal Jackson', 'Michael Jackson', '') && !is('wykonawca', 'Janet', 'Michael Jackson', '') && !is('wykonawca', 'U3', 'U2', '') && !is('wykonawca', '!!', 'U2', ''));
  assert(is('tytul', 'satisfaction', '', "Satisfaction (I Can't)") && is('tytul', 'mniej niz zero', '', 'Mniej niż zero') && !is('tytul', 'zero', '', 'Mniej niż zero') && !is('tytul', '', '', 'Halo'));
  // punkty
  const pts = (q, v, year, thanYear) => nuta.score({ q, song: { year, artist: 'Queen', title: 'X' }, thanYear }, v);
  assert.deepStrictEqual([1984, 1985, 1986].map((v) => pts({ type: 'rok' }, v, 1984)), [4, 2, 0]);
  assert.deepStrictEqual([1984, 1981, 1980].map((v) => pts({ type: 'zakres', range: 3 }, v, 1984)), [3, 2, 0]);
  assert.deepStrictEqual([pts({ type: 'dekada' }, 1980, 1989), pts({ type: 'dekada' }, 1990, 1989)], [2, 0]);
  assert.deepStrictEqual([pts({ type: 'przed', year: 1984 }, 1, 1984), pts({ type: 'przed', year: 1985 }, 0, 1984), pts({ type: 'przed', year: 1985 }, 1, 1984)], [1, 1, 0]);
  assert.deepStrictEqual([pts({ type: 'starsza' }, 0, 1984, 1990), pts({ type: 'starsza' }, 0, 1984, 1980)], [1, 0]);

  // cala partia przez serwer
  const c = [client(port), client(port), client(port)]; await Promise.all(c.map((x) => x.open));
  c[0].send({ t: 'create', name: 'A' }); await wait(50);
  for (const [i, n] of [[1, 'B'], [2, 'C']]) { c[i].send({ t: 'join', code: c[0].code, name: n }); await wait(30); }
  c[0].send({ t: 'settings', game: 'nuta', nutaMode: 'mix', nutaPool: 'pl' }); c[0].send({ t: 'start' }); await wait(120);
  const S = (i) => c[i].state.s; const p = async (i, o) => { c[i].send({ t: 'p', ...o }); await wait(30); };
  const seen = new Set();
  for (let r = 1; r <= 10; r++) {
    assert.strictEqual(S(0).stage, 'answer'); assert.strictEqual(S(0).no, r);
    assert(S(0).audio.url.endsWith('/4.mp3') && S(0).audio.to - S(0).audio.from === 10 && S(0).audio.to <= 29, 'dobre nagranie, 10 sekund');
    assert(!S(1).audio && !S(1).find && !S(1).song && !S(0).song && !S(0).all, 'nic nie wycieka');
    const { type } = S(0).q; seen.add(type);
    const v = type === 'wykonawca' || type === 'tytul' ? 'xyz' : type === 'dekada' ? 1980 : type === 'przed' || type === 'starsza' ? 0 : 1990;
    await p(1, { a: 'ans', v }); assert.strictEqual(S(0).done.length, 0, 'najpierw piosenka');
    await p(1, { a: 'played' }); assert(!S(0).played, 'puszcza gospodarz');
    if (r === 1) { const n = S(0).audio; await p(0, { a: 'reroll' }); await wait(60); assert(S(0).audio && S(0).no === 1 && S(0).q.type && n); }
    await p(0, { a: 'played' });
    const w = S(0).q.type === type ? v : { wykonawca: 'xyz', tytul: 'xyz', dekada: 1980, przed: 0, starsza: 0 }[S(0).q.type] ?? 1990;
    await p(1, { a: 'ans', v: { x: 1 } }); assert.strictEqual(S(0).done.length, 0, 'zla odpowiedz odrzucona');
    await p(0, { a: 'ans', v: w }); await p(1, { a: 'ans', v: w }); assert(!S(2).all && S(2).done.length === 2);
    if (r === 2) {
      const id = c[2].me; c[2].ws.close(); await wait(60);
      assert.strictEqual(S(0).stage, 'answer', 'czekamy na decyzje gospodarza'); assert.deepStrictEqual(c[0].state.hold.map((h) => h.id), [id]);
      c[0].send({ t: 'goon', id }); await wait(60);
    } else if (r === 1) await p(2, { a: 'ans', v: w });
    assert.strictEqual(S(0).stage, 'reveal', 'wszyscy odpowiedzieli'); assert(S(1).song.year && S(1).all[c[0].me] === w);
    if (typeof w === 'string') {
      const was = S(0).pts[c[1].me];
      await p(1, { a: 'fix', id: c[1].me }); assert.strictEqual(S(0).pts[c[1].me], was, 'poprawia gospodarz');
      await p(0, { a: 'fix', id: c[1].me }); assert.strictEqual(S(0).pts[c[1].me], was + 2);
      await p(0, { a: 'fix', id: c[1].me }); assert.strictEqual(S(0).pts[c[1].me], was);
    }
    await p(1, { a: 'next' }); assert.strictEqual(S(0).stage, 'reveal');
    await p(0, { a: 'next' }); await wait(40);
  }
  assert(S(0).over, 'koniec po 10 piosenkach'); assert(seen.size >= 6, 'rozne pytania');
  // kategorie: kazdy rok trafia do jednej epoki, za maly zestaw nie rusza
  const n = (o) => nuta.songsFor(o).length;
  for (const nutaPool of ['mix', 'pl', 'swiat']) {
    assert.strictEqual(n({ nutaPool }), ['stare', 'srednie', 'nowe'].reduce((k, nutaEra) => k + n({ nutaPool, nutaEra }), 0));
    for (const nutaEra of ['mix', 'stare', 'srednie', 'nowe']) assert(n({ nutaPool, nutaEra }) >= 10, nutaPool + nutaEra);
    for (const nutaStyle of ['rock', 'taniec', 'pop']) assert(n({ nutaPool, nutaStyle }) >= 10, nutaPool + nutaStyle);
  }
  c[0].send({ t: 'lobby' }); c[0].send({ t: 'settings', nutaPool: 'pl', nutaEra: 'stare', nutaStyle: 'taniec' }); c[0].send({ t: 'start' }); await wait(80);
  assert(c[0].state.phase === 'lobby' && c[0].state.songs < 10 && c[0].errors.length, 'za maly zestaw');
  c[0].send({ t: 'settings', nutaEra: 'nowe', nutaStyle: 'mix' }); c[0].send({ t: 'start' }); await wait(120);
  await p(0, { a: 'played' }); await p(0, { a: 'skip' }); assert(S(0).song.year >= 2010);
  // zdalnie: kazdy ma dzwiek; Deezer nie dziala: komunikat, ponowienie, koniec
  deezerDown = true;
  c[0].send({ t: 'lobby' }); c[0].send({ t: 'settings', remote: true }); c[0].send({ t: 'start' }); await wait(120);
  assert.strictEqual(S(0).stage, 'fail'); assert(S(1).offline && !S(1).find); deezerDown = false;
  await p(1, { a: 'retry' }); assert.strictEqual(S(0).stage, 'fail'); await p(0, { a: 'retry' }); await wait(60);
  assert(S(0).stage === 'answer' && S(1).audio); await p(1, { a: 'played' }); assert(S(0).played);
  for (const x of c) x.ws.close();
  console.log('  Co to leci? OK');
}

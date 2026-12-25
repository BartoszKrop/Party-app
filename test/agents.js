'use strict';
// Tajni agenci.
const assert = require('assert');
const { client, wait, room, start } = require('./helpers');

module.exports = {
  async 'agenci: plansza i tury'(port) {
    const live = await room(port, 6); const host = live[0]; const startGame = (g) => start(live, g);
    const st = () => host.state.s; const who = (id) => live.find((c) => c.me === id);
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
  },

  async 'agenci: slowa bez powtorek, zastepca kapitana'(port) {
    const l = await room(port, 6); const seen = new Set();
    for (let k = 0; k < 5; k++) {
      await start(l, 'agenci'); l[0].state.s.words.forEach((w) => { assert(!seen.has(w), 'powtorka: ' + w); seen.add(w); });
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
  },

  async 'agenci zdalnie: podpowiedz i limit'(port) {
    const l = await room(port, 6); const h = l[0]; const S = () => h.state.s; const by = (id) => l.find((c) => c.me === id);
    const run = (game, o) => start(l, game, o);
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
  },
};

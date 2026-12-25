'use strict';
// Czarne historie, Kalambury, Ranking.
const assert = require('assert');
const { wait, room, start } = require('./helpers');

module.exports = {
  async 'czarne'(port) {
    const live = await room(port, 6); const host = live[0]; const startGame = (g) => start(live, g);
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
  },

  async 'kalambury'(port) {
    const live = await room(port, 6); const host = live[0]; const startGame = (g) => start(live, g);
    // kalambury: haslo tylko dla pokazujacego, rotacja
    await startGame('kalambury');
    assert.strictEqual(live.filter((c) => c.state.s.word).length, 1, 'haslo widzi tylko pokazujacy');
    const p1 = host.state.s.performerId;
    host.send({ t: 'snext' }); await wait(80);
    assert.notStrictEqual(host.state.s.performerId, p1, 'rotacja pokazujacego');
    // zegar rusza po odkryciu hasla, punkt dla zgadujacego i pokazujacego
    assert.strictEqual(host.state.s.ageMs, null, 'zegar czeka');
    const perf = live.find((c) => c.me === host.state.s.performerId); const lucky = live.find((c) => c !== perf);
    lucky.send({ t: 'kstart' }); await wait(40); assert.strictEqual(host.state.s.ageMs, null);
    perf.send({ t: 'kstart' }); await wait(40); assert(host.state.s.ageMs !== null, 'zegar ruszyl');
    const pts = (c) => host.state.players.find((p) => p.id === c.me).score; const was = pts(perf); const gp = (c) => host.state.s.pts[c.me] || 0;
    lucky.send({ t: 'kguess', id: lucky.me }); await wait(40); assert(!host.state.s.revealed, 'zglasza tylko pokazujacy');
    perf.send({ t: 'kguess', id: lucky.me }); perf.send({ t: 'kguess', id: lucky.me }); await wait(60);
    assert.deepStrictEqual([gp(perf), gp(lucky), pts(perf)], [1, 1, was], 'punkty w grze, nie wieczoru');
    for (let k = host.state.s.no; k < host.state.s.total; k++) { host.send({ t: 'snext' }); await wait(30); }
    assert(!host.state.s.over); host.send({ t: 'snext' }); await wait(40);
    assert(host.state.s.over && host.state.s.revealed, 'koniec partii po ostatnim'); assert.deepStrictEqual([pts(perf), pts(lucky)].map((v) => v > 0), [true, true]);
    assert.strictEqual(pts(perf), was + 1, 'wygrana partia = 1 punkt'); host.send({ t: 'snext' }); await wait(40);
    assert.strictEqual(host.state.s.no, 1); assert.deepStrictEqual(host.state.s.pts, {});
  },

  async 'ranking'(port) {
    const live = await room(port, 6); const host = live[0]; const startGame = (g) => start(live, g);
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
  },

  async 'ranking zdalnie: wspolny typ'(port) {
    const l = await room(port, 6); const h = l[0]; const S = () => h.state.s; const by = (id) => l.find((c) => c.me === id);
    const run = (game, o) => start(l, game, o);
    await run('ranking', { remote: true }); const rk = by(S().rankerId); const o1 = l.find((c) => c !== rk); const g = S().guess.slice();
    rk.send({ t: 'rgmove', x: g[0], d: 1 }); o1.send({ t: 'rgmove', x: g[0], d: -1 }); await wait(30); assert.deepStrictEqual(S().guess, g);
    o1.send({ t: 'rgmove', x: g[0], d: 1 }); await wait(30); assert.deepStrictEqual(S().guess.slice(0, 2), [g[1], g[0]]);
  },
};

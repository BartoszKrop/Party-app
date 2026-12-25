'use strict';
// Gry rundowe. Zasady testujemy wprost na games/party.js, bez serwera.
const assert = require('assert');
const { wait, room, start } = require('./helpers');

module.exports = {
  async 'fala milion zdanie: punkty i losowe partie'() {
    const party = require('../games/party');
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
          assert.strictEqual(c.length, require('../data/zdania.json').odpowiedzi.length, 'karty nie gina');
        }
      }
      assert(x.over, kind + ' x' + n + ': gra sie konczy');
    }
  },

  async 'czolko: zasady'() {
    const party = require('../games/party');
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
  },

  async 'panstwa: zasady'() {
    const party = require('../games/party');
    const ids = ['a', 'b', 'c', 'd']; const live = new Set(ids);
    const look = (s, id) => { const v = {}; party.view(s, id, v); return v; };
    const act = (s, id, o, host) => party.action(s, id, !!host, o, live);
    const s = party.start('panstwa', ids, {}, { panstwaMode: 'klasyk' }); s.letter = 'S';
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
    act(s, 'a', { a: 'next' }, true);
    assert.deepStrictEqual([s.pts.a, s.pts.b, s.pts.c], [5 + 10 + 15 + 15 + 15 + 15, 5 + 10, 0]);
    for (let k = 0; k < 4; k++) { act(s, 'a', { a: 'next' }, true); act(s, 'a', { a: 'skip' }, true); act(s, 'a', { a: 'next' }, true); }
    assert(s.over, '5 rund'); assert.deepStrictEqual(look(s, 'a').win, ['a']);
  },

  async 'panstwa: wpisywanie nie odswieza innych'(port) {
    const c = await room(port, 3); await start(c, 'panstwa');
    const { letter, no } = c[1].state.s; const seen = c[0].state;
    c[1].send({ t: 'p', a: 'draft', i: 0, v: letter + 'x', no, l: letter }); await wait(50);
    assert.strictEqual(c[0].state, seen, 'bez odswiezania');
  },

  async 'czolko zdalnie: haslo tylko u reszty'(port) {
    const l = await room(port, 3); await start(l, 'czolko', { remote: true }); assert.strictEqual(l[0].state.s.mode, 'reszta');
  },
};

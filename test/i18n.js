'use strict';
// Języki: każda treść ma tłumaczenie, a każdy gracz dostaje ją w swoim.
const assert = require('assert');
const { client, wait } = require('./helpers');

module.exports = {
  async 'jezyki: tresci, tlumaczenia, powtorki miedzy jezykami'(port) {
    const D = (f) => require('../data/' + f + '.json'); const T = (f) => D('i18n/' + f);
    const all = {
      questions: D('questions').flatMap((x) => [x.topic, x.q, x.fake]), words: D('words').flatMap((x) => [x.cat, x.crew, x.imp, ...x.hints]),
      riddles: D('riddles').flatMap((x) => [x.riddle, x.solution]), rankings: D('rankings').flatMap((x) => [x.title, ...x.items]),
      kalambury: D('kalambury').flatMap((x) => [x.cat, ...x.w]), agenci: D('agenci'), fala: D('fala').flat(),
      milion: [...D('milion').milion, ...D('milion').dycha], zdania: [...D('zdania').zdania, ...D('zdania').odpowiedzi], panstwa: Object.values(D('panstwa')).flat(),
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
    const party = require('../games/party'); const ids = ['a', 'b', 'c']; const live = new Set(ids);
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
  },
};

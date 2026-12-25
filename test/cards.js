'use strict';
// Gry karciane. Zasady testujemy wprost na games/cards.js, bez serwera.
const assert = require('assert');
const { wait, room } = require('./helpers');

module.exports = {
  async 'przez serwer widac tylko wlasne karty'(port) {
    const trio = await room(port, 3);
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
  },

  async 'oszust: zasady'() {
    const cards = require('../games/cards');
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
  },

  async 'makao: krole'() {
    const cards = require('../games/cards');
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
  },

  async 'kent: zasady'() {
    const cards = require('../games/cards');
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
  },

  async 'duren: zasady'() {
    const cards = require('../games/cards');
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
  },

  // gry się kończą, karty nie giną i nie dublują się
  async 'losowe partie: makao pan kent oszust duren piotrus'() {
    const cards = require('../games/cards');
    const R = (n) => Math.floor(Math.random() * n);
    const one = (a) => a[R(a.length)];
    const total = { makao: 52, pan: 24, oszust: 52, piotrus: 53, kent: 52, duren: 36 };
    const sizes = { makao: [1, 2, 5, 8], pan: [1, 2, 3, 4], oszust: [1, 2, 4, 8], piotrus: [2, 3, 8], kent: [1, 4, 7, 10], duren: [1, 2, 4, 6] };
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
            } else {
              cards.action(s, id, false, { a: 'pick', i: R(v.targetN) });
            }
            const all = Object.values(s.hands).flat()
              .concat(s.kind === 'makao' ? s.pile.concat(s.deck) : s.pile || [])
              .concat(kind === 'kent' ? s.table.concat(s.deck, s.discard) : [])
              .concat(kind === 'duren' ? s.deck.concat(s.table.flatMap((t) => (t.d ? [t.a, t.d] : [t.a]))) : []);
            assert.strictEqual(new Set(all).size, all.length, kind + ': duplikat karty');
            if (kind !== 'piotrus') assert.strictEqual(all.length + (s.out || 0), total[kind], kind + ': karta zginela');
            else assert(all.filter((c) => c === 'JK').length === 1, 'jest jeden Piotrus');
          }
          if (s.over) finished++;
        }
        assert(finished > 0, kind + ' ' + n + ': zadna partia sie nie konczy');
        console.log('  ' + kind + ' x' + n + ': skonczone ' + finished + '/150');
      }
    }
  },
};

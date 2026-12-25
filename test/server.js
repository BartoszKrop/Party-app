'use strict';
// Pokój, wchodzenie, wychodzenie, gospodarz, pliki strony.
const assert = require('assert');
const { client, wait, room, start } = require('./helpers');
const { PLAYABLE } = require('../public/games');

module.exports = {
  async 'lobby: start tylko gospodarz, imiona bez powtorek'(port) {
    const cs = await room(port, 5); const { code } = cs[0]; assert(code && code.length === 4, 'kod pokoju');
    await wait(80);
    assert.strictEqual(cs[0].state.players.length, 5);
    // nie-host nie moze startowac
    cs[1].send({ t: 'start' }); await wait(60);
    assert.strictEqual(cs[0].state.phase, 'lobby', 'nie-host nie startuje');
    // duplikat imienia
    const dup = client(port); await dup.open; dup.send({ t: 'join', code, name: 'g0' }); await wait(60);
    assert(dup.errors.length, 'duplikat imienia odrzucony');
  },

  async 'kazda gra startuje dla 1 gracza'(port) {
    const solo = client(port); await solo.open;
    solo.send({ t: 'create', name: 'Solo' }); await wait(80);
    for (const g of PLAYABLE) {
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
  },

  async 'wyjscie w trakcie: imie zostaje do nastepnego rozdania'(port) {
    const trio = await room(port, 3); await start(trio, 'makao');
    trio[2].send({ t: 'leave' }); await wait(60);
    assert.strictEqual(trio[0].state.players.length, 3, 'wychodzacy zostaje na liscie');
    assert.strictEqual(trio[0].state.players.filter((p) => p.connected).length, 2);
    trio[0].send({ t: 'lobby' }); await wait(60);
    assert.strictEqual(trio[0].state.players.length, 2, 'po powrocie do lobby znika');
  },

  async 'powrot bez klucza za zgoda gospodarza'(port) {
    const l = await room(port, 4); await start(l, 'slowa');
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
  },

  async 'dolaczanie w trakcie, korona, glosowanie bez zawieszonego'(port) {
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
    for (const g of ['makao', 'pan', 'kent', 'oszust', 'duren', 'piotrus', 'stol']) assert((await go(g)).watching, g + ': oglada');
  },

  async 'zle zapytania, kompresja, cache'(port) {
    const http = require('http');
    const get = (path, headers) => new Promise((res, rej) => http.get({ port, path, headers }, (r) => { let n = 0; r.on('data', (d) => { n += d.length; }); r.on('end', () => res({ code: r.statusCode, h: r.headers, n })); }).on('error', rej));
    assert.strictEqual((await get('/%')).code, 400);
    assert.strictEqual((await get('/%00')).code, 404);
    assert.strictEqual((await get('/..%2fserver.js')).code, 404);
    const big = client(port); await big.open; big.ws.on('error', () => {}); big.ws.send('x'.repeat(9000)); await wait(80);
    const raw = await get('/app.js'); const br = await get('/app.js', { 'accept-encoding': 'gzip, br' });
    assert.strictEqual(raw.code, 200, 'serwer zyje'); assert(br.n < raw.n / 2, 'kompresja');
    assert.strictEqual((await get('/app.js', { 'accept-encoding': 'br', 'if-none-match': br.h.etag })).code, 304);
  },
};

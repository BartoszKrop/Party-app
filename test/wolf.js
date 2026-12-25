'use strict';
// Wilkołak.
const assert = require('assert');
const { client, wait, room, start } = require('./helpers');

module.exports = {
  async 'pelna gra, widz w trakcie'(port) {
    const all = await room(port, 6); const cs = all; const { code } = cs[0];
    cs[0].send({ t: 'settings', game: 'wilkolak', impostors: 1, seer: true, doctor: true }); await wait(50);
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
  },

  async 'wyjscie gracza w trakcie'(port) {
    const l = await room(port, 7);
    l[0].send({ t: 'settings', game: 'wilkolak', impostors: 'auto' }); await wait(40);
    assert.strictEqual(l[0].state.impostorsNow, 1, '7 osob: 1 wilk');
    l[0].send({ t: 'start' }); await wait(60);
    const wolf = l.find((c) => c.state.w.role === 'wilk'); const vil = l.filter((c) => c !== wolf);
    vil[6 - 1].send({ t: 'leave' }); await wait(60);
    assert.strictEqual(wolf.state.phase, 'night', 'wyjscie wiesniaka nie konczy gry');
    assert.strictEqual(wolf.state.w.alive.length, 6);
    wolf.send({ t: 'leave' }); await wait(60);
    assert.strictEqual(vil[0].state.phase, 'wend'); assert.strictEqual(vil[0].state.w.winner, 'wies', 'wilk wyszedl: wygrywa wioska');
  },

  async 'pierwsza noc, lekarz, nikogo nie wieszamy'(port) {
    const l = await room(port, 6); const h = l[0]; const run = (game, o) => start(l, game, o);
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
  },
};

'use strict';
// Impostor: pytania i słowa.
const assert = require('assert');
const { client, wait, room, start } = require('./helpers');

module.exports = {
  async 'pytania: runda od kart do wyniku'(port) {
    const cs = await room(port, 5);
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
    cs[0].send({ t: 'next' }); await wait(80); assert.strictEqual(cs[0].state.round, 2);
  },

  async 'slowa: skojarzenia, powrot tokenem, remis'(port) {
    const cs = await room(port, 5); const { code } = cs[0];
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
  },

  async 'slowa: zlapany impostor zgaduje'(port) {
    const l = await room(port, 6); const h = l[0]; const run = (game, o) => start(l, game, o);
    const score = (c) => h.state.players.find((p) => p.id === c.me).score;
    for (const ok of [true, false]) {
      await run('slowa', { impostors: 1 }); const imp = l.find((c) => c.state.card.hint); const crew = l.filter((c) => c !== imp); const was = l.map(score);
      h.send({ t: 'forcevote' }); await wait(30); l.forEach((c) => c.send({ t: 'vote', target: c === imp ? crew[0].me : imp.me })); await wait(60);
      const r = h.state.result; assert(r.pending && !r.crewText && h.state.players.every((p) => p.imp === undefined), 'slowa jeszcze ukryte');
      imp.send({ t: 'iguess', ok: true }); await wait(30); assert(h.state.result.pending, 'impostor sam nie ocenia');
      h.send({ t: 'next' }); await wait(30); assert.strictEqual(h.state.phase, 'result');
      crew[1].send({ t: 'iguess', ok }); await wait(40); assert.strictEqual(h.state.result.stolen, ok); assert(h.state.result.crewText);
      l.forEach((c, i) => assert.strictEqual(score(c) - was[i], (c === imp) === ok ? 1 : 0));
    }
  },
};

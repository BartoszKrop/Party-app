'use strict';
// Okrągły Stół.
const assert = require('assert');
const { wait, room, start } = require('./helpers');

module.exports = {
  async 'stol: pelna gra'(port) {
    const live = await room(port, 6); const host = live[0]; const startGame = (g) => start(live, g);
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
  },

  async 'stol zdalnie: glosowanie w apce'(port) {
    const l = await room(port, 6); const h = l[0]; const by = (id) => l.find((c) => c.me === id);
    const run = (game, o) => start(l, game, o);
    await run('stol', { remote: true }); const st = () => l[1].state.s;
    for (const [yes, stage] of [[3, 'pick'], [4, 'quest']]) {
      const lead = by(st().leaderId); st().seats.slice(0, st().sizes[0]).forEach((id) => lead.send({ t: 'apick', id })); lead.send({ t: 'asend' }); await wait(40);
      assert.strictEqual(st().stage, 'vote'); l.slice(0, 5).forEach((c, i) => c.send({ t: 'avote', ok: i < yes })); await wait(30);
      assert.strictEqual(st().stage, 'vote'); assert(!st().lastVote || st().lastVote.ok === false, 'glosy ukryte do konca');
      l[5].send({ t: 'avote', ok: false }); await wait(30); assert.strictEqual(st().stage, stage); assert.strictEqual(st().lastVote.ok, yes > 3);
    }
    assert.strictEqual(st().rejects, 1);
  },
};

'use strict';
// Boty do testów: udają telefony. Łączą się z serwerem jak zwykli gracze, dostają ten sam widok
// i klikają cokolwiek dozwolonego. Gospodarzem zostaje człowiek, więc to on startuje i idzie dalej.
const crypto = require('crypto');
const WebSocket = require('ws');

const TICK = Number(process.env.BOT_MS || 1300); // co tyle bot się zastanawia
const ALONE_MS = 10 * 60 * 1000; // tyle czekają na rozłączonego człowieka
const NAMES = ['Ada', 'Olek', 'Zosia', 'Franek', 'Hela', 'Kuba', 'Mela', 'Tymek', 'Iga', 'Leon', 'Nina', 'Staś', 'Lila', 'Bruno', 'Pola'];
const KEY = crypto.randomBytes(12).toString('hex'); // tylko boty tego serwera mogą wejść jako boty
const all = new Set();
const MAX_ALL = 60;

const R = (n) => Math.floor(Math.random() * n);
const one = (a) => a[R(a.length)];
const chance = (p) => Math.random() < p;

// ruch w grze karcianej albo null (czeka)
function cardMove(s, me, mem, age) {
  const k = (a, extra) => ({ t: 'k', a, ...extra });
  if (s.over || !s.seats.includes(me)) return null;
  const mine = s.turnId === me;
  if (s.kind === 'makao') {
    if (s.catchable === me) return k('makao');
    if (!mine) return null;
    if (s.legal.length) {
      const c = one(s.legal);
      return k('play', { cards: [c], suit: one(['S', 'H', 'D', 'C']), rank: null });
    }
    return k(s.drew ? 'pass' : s.pendDraw ? 'take' : s.pendSkip ? 'wait' : 'draw');
  }
  if (s.kind === 'pan') {
    if (!mine) return null;
    return s.legal.length && (chance(0.8) || s.pileN < 2) ? k('play', { cards: [s.legal.includes('9H') && !s.pileN ? '9H' : s.legal[0]] }) : k('take');
  }
  if (s.kind === 'oszust') {
    if (s.last && s.last.id !== me && mem.checked !== s.moves) {
      mem.checked = s.moves; // zastanawia się tylko raz nad każdym zagraniem
      if (chance(0.15)) return k('check', { n: s.moves });
    }
    if (!mine || age < (s.holdMs || 0)) return null;
    if (s.pendingWin) return k('let');
    const c = one(s.hand);
    return k('play', { cards: [c], rank: s.claim ? one(s.near) : c.slice(0, -1) });
  }
  if (s.kind === 'piotrus') return mine && s.targetN ? k('pick', { i: R(s.targetN) }) : null;
  if (s.kind === 'duren') {
    if (s.defending) {
      const c = s.legal.find((x) => (s.beats[x] || []).length);
      return c ? k('play', { cards: [c], on: s.beats[c][0] }) : k('take');
    }
    if (s.legal.length && (!s.table.length || chance(0.4))) return k('play', { cards: [s.legal[0]] });
    return s.canPass ? k('pass') : null;
  }
  if (s.kind === 'list') {
    if (s.stage !== 'play' || !mine) return null;
    const card = one(s.legal);
    const targets = s.targets[card] || [];
    return k('play', { card, target: targets.length ? one(targets) : null, guess: 2 + R(7) });
  }
  if (s.kind === 'kent') {
    if (s.stage !== 'play' || s.four || s.passed.includes(me) || chance(0.6)) return null;
    // wymienia, gdy na stole leży ranga, której ma już najwięcej; inaczej prosi o nowe karty
    const count = (c) => s.hand.filter((x) => x.slice(0, -1) === c.slice(0, -1)).length;
    const take = s.table.slice().sort((a, b) => count(b) - count(a))[0];
    const give = s.hand.slice().sort((a, b) => count(a) - count(b))[0];
    return take && count(take) >= count(give) && chance(0.5) ? k('swap', { give, take }) : k('pass');
  }
  if (s.kind === 'tysiac') {
    if (!mine) return null;
    if (s.stage === 'bid') return k(s.canBid && chance(0.3) ? 'bid' : 'fold');
    if (s.stage === 'give') return k('give', { card: one(s.hand), to: s.giveTo[0] });
    if (s.stage === 'declare') return k('declare', { v: s.bid });
    if (s.stage === 'play') { const c = one(s.legal); return k('play', { cards: [c], meld: s.meldable.includes(c) }); }
  }
  return null;
}

// ruch w grze rundowej
function roundMove(s, me, mem, age) {
  const p = (a, extra) => ({ t: 'p', a, ...extra });
  if (s.over || !s.seats || !s.seats.includes(me)) return null;
  const hero = s.heroId === me;
  if (s.kind === 'czolko') {
    if (s.stage === 'ready' && hero) return p('go');
    return s.stage === 'go' && hero && chance(0.3) ? p('word', { ok: chance(0.6), n: s.words.length }) : null;
  }
  if (s.kind === 'panstwa') {
    if (s.stage !== 'answer' || s.done.includes(me)) return null;
    const i = s.cats.findIndex((_, n) => !(mem.drafts || {})[s.no + ':' + n]);
    if (i >= 0) {
      mem.drafts = mem.drafts || {}; mem.drafts[s.no + ':' + i] = true;
      return p('draft', { i, v: s.letter + one(['ola', 'ana', 'uba', 'eko', 'ino']), no: s.no, l: s.letter });
    }
    return age > 20000 ? p('stop') : null; // człowiek ma czas, żeby coś wpisać
  }
  if (s.kind === 'nuta') {
    if (s.stage !== 'answer' || !s.q || (s.done || []).includes(me)) return null;
    return p('ans', { v: ['artist', 'title'].includes(s.q.type) ? 'nie wiem' : s.q.options ? one(s.q.options.map((_, i) => i)) : 1970 + R(55) });
  }
  if (s.stage === 'judge') return hero && s.entries && s.entries.length && age > 4000 ? p('pick', { i: R(s.entries.length) }) : null;
  if (!s.answers) return null;
  if (s.stage === 'side') return p('side', { v: one([1, -1]) });
  if (s.stage !== 'answer' || (s.mine !== null && s.mine !== undefined)) return null;
  if (s.kind === 'zdanie') return s.hand.length ? p('ans', { cards: s.hand.slice(0, s.need) }) : null;
  return p('ans', { v: R(s.kind === 'fala' ? 101 : s.type === 'milion' ? 2 : 11) });
}

function move(room, me, mem, age, human) {
  const st = room.settings;
  const my = room.players.find((p) => p.id === me);
  if (!my) return null;
  const others = (list) => list.filter((id) => id !== me);
  // Impostor: bot zgłasza gotowość dopiero po człowieku, żeby ten zdążył przeczytać kartę
  if (room.phase === 'play') return room.inRound && !my.ready && room.players.some((p) => !human.bots.has(p.id) && p.ready) ? { t: 'ready' } : null;
  if (room.phase === 'vote') return room.inRound && !room.myVote ? { t: 'vote', target: one(others(room.order)) } : null;
  if (room.phase === 'result') return room.result && room.result.pending && room.result.judge && age > 6000 ? { t: 'iguess', ok: false } : null;
  const w = room.w;
  if (w) {
    if (w.dead || w.out) return null;
    if (room.phase === 'night') {
      if (w.acted || age < w.thinkMs) return null;
      const free = w.alive.filter((id) => !(w.role === 'wilk' && (w.mates || []).includes(id)) && id !== w.lastHeal);
      return { t: 'wact', target: one(free.length ? free : w.alive) };
    }
    const humansAlive = room.players.filter((p) => !human.bots.has(p.id) && p.alive);
    if (room.phase === 'day') return !my.ready && (humansAlive.some((p) => p.ready) || (!humansAlive.length && age > 5000)) ? { t: 'wready' } : null;
    if (room.phase === 'wvote') return w.myVote ? null : { t: 'wvote', target: one(others(w.alive)) || 'nikt' };
    return null;
  }
  const s = room.phase === 'show' && room.s;
  if (!s) return null;
  if (s.over && s.kind !== 'kalambury') return null;
  if (s.kind === 'kalambury') {
    if (s.performerId !== me || s.revealed) return null;
    if (!s.cat) return { t: 'kpick', i: R(3) };
    return age > 12000 ? { t: 'sreveal' } : null;
  }
  if (s.kind === 'czarne') return s.holderId === me && !s.revealed && age > 30000 ? { t: 'sreveal' } : null;
  if (s.kind === 'ranking') {
    if (s.rankerId !== me || s.revealed) return null;
    if (!s.confirmed) return { t: 'rconfirm' };
    return age > 15000 ? { t: 'sreveal' } : null;
  }
  if (s.kind === 'stol') {
    if (s.stage === 'pick' && s.leaderId === me) {
      const need = s.sizes[s.quest];
      if (s.team.length < need) return { t: 'apick', id: one(s.seats.filter((id) => !s.team.includes(id))) };
      return { t: 'asend' };
    }
    if (s.stage === 'vote' && s.seats.includes(me) && s.myTeamVote === null) return { t: 'avote', ok: chance(0.75) };
    if (s.stage === 'quest' && s.team.includes(me) && !s.myCard) return { t: 'acard', ok: !['zabojca', 'morgana', 'mordred', 'oberon', 'slugus'].includes(s.role) || chance(0.4) };
    if (s.stage === 'assassin' && s.killer) return { t: 'akill', id: one(s.seats.filter((id) => id !== me && !s.sees.includes(id))) };
    return null;
  }
  if (s.kind === 'agenci') {
    if (s.winner) return null;
    if (s.giveClue) return age > 3000 ? { t: 'gclue', word: 'test', n: 1 } : null;
    if (!s.can || age < 4000) return null;
    const free = s.open.map((o, i) => (o ? -1 : i)).filter((i) => i >= 0);
    return chance(0.7) ? { t: 'gopen', i: one(free) } : { t: 'gend' };
  }
  if (s.seats && s.hand && ['makao', 'pan', 'kent', 'oszust', 'duren', 'piotrus', 'list', 'tysiac'].includes(s.kind)) return cardMove(s, me, mem, age);
  return roundMove(s, me, mem, age);
}

function spawn(port, code, taken, bots) {
  const name = NAMES.map((n) => 'Bot ' + n).find((n) => !taken.has(n.toLowerCase()));
  if (!name || all.size >= MAX_ALL) return false;
  taken.add(name.toLowerCase());
  const ws = new WebSocket('ws://127.0.0.1:' + port);
  all.add(ws);
  const mem = {};
  let me = null; let room = null; let timer = null;
  let stageKey = ''; let since = Date.now(); let alone = 0;
  const send = (o) => { if (ws.readyState === 1) ws.send(JSON.stringify(o)); };
  const quit = () => { send({ t: 'leave' }); setTimeout(() => ws.close(), 100); };
  ws.on('open', () => {
    send({ t: 'join', code, name, bot: KEY, av: R(24), col: R(8), lang: 'pl' });
    timer = setInterval(() => {
      if (!room || !me) return;
      const humans = room.players.filter((p) => !bots.has(p.id));
      if (!humans.length) return quit();
      if (humans.some((p) => p.connected)) alone = 0;
      else if (!alone) alone = Date.now();
      else if (Date.now() - alone > ALONE_MS) return quit();
      const m = move(room, me, mem, Date.now() - since, { bots });
      if (m) send(m);
    }, TICK + R(Math.ceil(TICK / 2)));
  });
  ws.on('message', (d) => {
    const m = JSON.parse(d);
    if (m.t === 'gone') return ws.close();
    if (m.t !== 'state') return;
    me = m.me; room = m.room; bots.add(me);
    // od kiedy trwa ten etap (bot czeka chwilę, zanim coś skończy za wszystkich)
    const s = room.s || {};
    const key = [room.phase, room.round, s.stage, s.no, s.turn, s.turnId, s.moves, s.revealed, s.confirmed, s.clue ? 1 : 0, room.w && room.w.night].join();
    if (key !== stageKey) { stageKey = key; since = Date.now(); }
  });
  ws.on('error', () => {});
  ws.on('close', () => { clearInterval(timer); all.delete(ws); });
  return true;
}

module.exports = { spawn, KEY, move };

'use strict';
// Tajni agenci: dwie drużyny ('r', 'b'), plansza 25 słów, klucz widzą kapitanowie. Stan: room.s.
const { pick, shuffle, connected } = require('../lib/util');
const { TR } = require('../lib/i18n');
const AGENT_WORDS = require('../data/agenci.json');

function start(room, ids) {
  // 25 słów, których w tym pokoju jeszcze nie było
  if (!room.agentPool || room.agentPool.length < 25) room.agentPool = shuffle(AGENT_WORDS);
  const words = room.agentPool.splice(0, 25);
  const mixed = shuffle(ids);
  const teams = {};
  mixed.forEach((id, i) => { teams[id] = i % 2 ? 'b' : 'r'; });
  const first = pick(['r', 'b']);
  const second = first === 'r' ? 'b' : 'r';
  const key = shuffle([...Array(9).fill(first), ...Array(8).fill(second), ...Array(7).fill('n'), 'x']);
  return { kind: 'agenci', remote: !!room.settings.remote, clue: null, clues: [], words, exCaps: [], key, open: Array(25).fill(false),
    teams, caps: { r: mixed.find((id) => teams[id] === 'r') || null, b: mixed.find((id) => teams[id] === 'b') || null },
    turn: first, winner: null, reason: '', revealed: false };
}
const begun = (s) => s.open.some(Boolean) || s.clues.length > 0;
function passTurn(s) { s.turn = other(s.turn); s.clue = null; }
const other = (t) => (t === 'r' ? 'b' : 'r');
function endAgents(s, winner, reason) { s.winner = winner; s.reason = reason; s.revealed = true; }
// kto może zgadywać: połączeni z drużyny, bez kapitana i bez tych, co już widzieli klucz
const guessersOf = (room, s, t) => connected(room).filter((p) => s.teams[p.id] === t && s.caps[t] !== p.id && !s.exCaps.includes(p.id));
// Kapitan zniknął w trakcie: zastąpi go ktoś z drużyny, o ile zostanie jeszcze ktoś do zgadywania.
function canReplaceCap(room, s, id) {
  const t = s.teams[id];
  if (!t || s.winner || !begun(s) || connected(room).some((p) => p.id === s.caps[t])) return false;
  const free = guessersOf(room, s, t);
  return free.length >= 2 && free.some((p) => p.id === id);
}
// Zgaduje czlonek druzyny (nie kapitan). Gdy druzyna nie ma takiej osoby (testy), kapitan lub host.
function canGuess(room, s, player) {
  if (s.winner) return false;
  // zdalnie najpierw podpowiedź; bez połączonego kapitana gra się nie zatrzymuje
  if (s.remote && !s.clue && connected(room).some((p) => p.id === s.caps[s.turn])) return false;
  const ops = guessersOf(room, s, s.turn);
  if (ops.length) return ops.some((p) => p.id === player.id);
  return player.id === s.caps[s.turn] || room.hostId === player.id;
}
function action(room, s, player, m) {
  if (s.revealed) return;
  const started = begun(s);
  if (m.t === 'gclue' && s.remote && !s.clue && s.caps[s.turn] === player.id) {
    const word = String(m.word || '').trim().slice(0, 30);
    if (!word || /\s/.test(word)) return 'Podpowiedź to jedno słowo.';
    if (s.words.some((w, i) => !s.open[i] && [w, ...(TR.agenci[w] || [])].some((x) => x.toLowerCase() === word.toLowerCase()))) return 'To słowo leży na planszy.';
    if (!Number.isInteger(m.n) || m.n < 1 || m.n > 9) return 'Wybierz liczbę od 1 do 9.';
    s.clue = { word, n: m.n, left: m.n + 1, lang: player.lang || 'pl' };
    s.clues.push({ t: s.turn, word, n: m.n, lang: player.lang || 'pl' });
  } else if (m.t === 'gopen' && Number.isInteger(m.i) && m.i >= 0 && m.i < 25 && !s.open[m.i] && canGuess(room, s, player)) {
    s.open[m.i] = true;
    const k = s.key[m.i];
    if (k === 'x') return endAgents(s, other(s.turn), 'Trafiony zamachowiec.');
    for (const t of ['r', 'b']) {
      if (s.key.every((x, i) => x !== t || s.open[i])) return endAgents(s, t, 'Wszyscy agenci odnalezieni.');
    }
    if (k !== s.turn || (s.clue && --s.clue.left <= 0)) passTurn(s); // najwyżej o 1 więcej niż liczba
  } else if (m.t === 'gend' && canGuess(room, s, player)) {
    passTurn(s);
  } else if (m.t === 'gteam' && !started && s.teams[player.id]) {
    const from = s.teams[player.id];
    s.teams[player.id] = other(from);
    if (s.caps[from] === player.id) s.caps[from] = Object.keys(s.teams).find((id) => s.teams[id] === from) || null;
    if (!s.caps[other(from)]) s.caps[other(from)] = player.id;
  } else if (m.t === 'gcap' && !started && s.teams[player.id]) {
    s.caps[s.teams[player.id]] = player.id;
  } else if (m.t === 'gcap' && canReplaceCap(room, s, player.id)) {
    const t = s.teams[player.id];
    if (s.caps[t]) s.exCaps.push(s.caps[t]);
    s.caps[t] = player.id;
  }
}
function view(room, s, me, out) {
  const cap = s.caps.r === me.id || s.caps.b === me.id;
  Object.assign(out, {
    words: s.words, teams: s.teams, caps: s.caps, turn: s.turn, winner: s.winner, reason: s.reason, cap,
    can: canGuess(room, s, me), canCap: canReplaceCap(room, s, me.id), exCap: s.exCaps.includes(me.id) && !cap,
    started: begun(s), remote: s.remote, clue: s.clue, clues: s.clues, giveClue: s.remote && !s.winner && !s.clue && s.caps[s.turn] === me.id,
    colors: s.key.map((k, i) => (s.open[i] || s.revealed ? k : null)), open: s.open,
    key: cap || s.revealed ? s.key : undefined,
    left: { r: s.key.filter((k, i) => k === 'r' && !s.open[i]).length, b: s.key.filter((k, i) => k === 'b' && !s.open[i]).length },
  });
}

// ktoś doszedł w trakcie: trafia do mniejszej drużyny
function join(room, s, id) {
  if (s.winner || s.teams[id]) return;
  const n = (t) => Object.values(s.teams).filter((x) => x === t).length;
  const t = n('r') <= n('b') ? 'r' : 'b';
  s.teams[id] = t;
  if (!s.caps[t]) s.caps[t] = id;
}

function result(s) {
  const ids = Object.keys(s.teams);
  if (!s.winner || ids.length < 2) return null;
  return { win: ids.filter((id) => s.teams[id] === s.winner), lose: [] };
}

const messages = {};
// podpowiedź zdalna, odkryj słowo, koniec tury, zmień drużynę, zostań kapitanem
for (const t of ['gclue', 'gopen', 'gend', 'gteam', 'gcap']) {
  messages[t] = ({ room, player }, m) => {
    if (room.phase !== 'show' || !room.s || room.s.kind !== 'agenci') return false;
    const err = action(room, room.s, player, m);
    return typeof err === 'string' ? err : undefined;
  };
}

module.exports = { start, view, join, result, messages };

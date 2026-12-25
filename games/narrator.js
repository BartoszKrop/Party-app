'use strict';
// Gry, w których telefon zastępuje narratora: Czarne historie, Kalambury, Ranking. Stan: room.s.
// Wspólne ruchy „Dalej”, „Pokaż”, „Znam to” (snext, sreveal, sknow) są w lib/room.js.
const { shuffle, nextIn, fresh } = require('../lib/util');
const { drawWord } = require('./party');
const RIDDLES = require('../data/riddles.json');
const RANKINGS = require('../data/rankings.json');

function start(room, ids) {
  const kind = room.settings.game;
  if (kind === 'czarne') {
    const item = fresh(room, 'czarne', RIDDLES);
    return { kind, riddle: item.riddle, solution: item.solution, holderId: nextIn(room, 'holdIdx', ids), revealed: false };
  }
  if (kind === 'kalambury') {
    room.mem = room.mem || {};
    const item = drawWord(room.mem); // wspólna pula z Czółkiem
    // partia: każdy pokazuje raz (do 4 osób dwa razy), potem 1 punkt wieczoru dla zwycięzcy
    const on = room.s && room.s.kind === kind && !room.s.over ? room.s : null;
    // zegar rusza dopiero, gdy pokazujący odkryje hasło
    return { kind, cat: item.cat, word: item.word, performerId: nextIn(room, 'perfIdx', ids), startedAt: null, guessed: null, revealed: false,
      no: on ? on.no + 1 : 1, total: on ? on.total : ids.length * (ids.length <= 4 ? 2 : 1), pts: on ? on.pts : {}, over: false };
  }
  const item = fresh(room, 'rank', RANKINGS);
  const mixed = () => shuffle(item.items.map((_, i) => i));
  return { kind, title: item.title, items: item.items.slice(), rankerId: nextIn(room, 'rankIdx', ids),
    order: mixed(), confirmed: false, revealed: false,
    guess: room.settings.remote && ids.length > 1 ? mixed() : null }; // zdalnie: wspólny typ grupy
}

function view(room, s, me, out) {
  if (s.kind === 'czarne') {
    out.riddle = s.riddle; out.holderId = s.holderId;
    if (me.id === s.holderId || s.revealed) out.solution = s.solution;
  } else if (s.kind === 'kalambury') {
    out.cat = s.cat; out.performerId = s.performerId; out.ageMs = s.startedAt ? Date.now() - s.startedAt : null; out.guessed = s.guessed;
    out.no = s.no; out.total = s.total; out.pts = s.pts; out.over = s.over;
    if (me.id === s.performerId || s.revealed) out.word = s.word;
  } else if (s.kind === 'ranking') {
    out.title = s.title; out.items = s.items; out.rankerId = s.rankerId; out.confirmed = s.confirmed;
    if (me.id === s.rankerId || s.revealed) out.order = s.order;
    out.guess = s.guess;
  }
}

function result(s) {
  if (s.kind !== 'kalambury' || !s.over) return null;
  const top = Math.max(0, ...Object.values(s.pts));
  return { win: top ? Object.keys(s.pts).filter((id) => s.pts[id] === top) : [], lose: [] };
}

// stan trwającej gry danego rodzaju albo null
const now = (room, kind) => (room.phase === 'show' && room.s && room.s.kind === kind ? room.s : null);

const messages = {
  kstart({ room, player }) { // Kalambury: pokazujący odkrył hasło, rusza zegar
    const s = now(room, 'kalambury');
    if (!s || s.performerId !== player.id || s.startedAt) return false;
    s.startedAt = Date.now();
  },
  kguess({ room, player }, m) { // kto zgadł: punkt dla niego i dla pokazującego
    const s = now(room, 'kalambury');
    if (!s || s.revealed || s.performerId !== player.id) return false;
    const who = room.players.find((p) => p.id === m.id && p.id !== player.id);
    if (!who) return false;
    s.guessed = who.id; s.revealed = true;
    for (const id of [who.id, player.id]) s.pts[id] = (s.pts[id] || 0) + 1;
    if (s.no >= s.total) s.over = true;
  },
  rorder({ room, player }, m) { // Ranking: nowa kolejność
    const s = now(room, 'ranking');
    if (!s || s.rankerId !== player.id || s.confirmed || s.revealed) return false;
    const o = m.order;
    if (!Array.isArray(o) || o.length !== s.items.length) return false;
    if (![...o].sort((a, b) => a - b).every((x, i) => x === i)) return false;
    s.order = o.slice();
  },
  rconfirm({ room, player }) {
    const s = now(room, 'ranking');
    if (!s || s.rankerId !== player.id || s.revealed) return false;
    s.confirmed = !s.confirmed;
  },
  rgmove({ room, player }, m) { // zdalnie: grupa układa wspólny typ
    const s = now(room, 'ranking');
    if (!s || !s.guess || s.revealed || s.rankerId === player.id) return false;
    const i = s.guess.indexOf(m.x); const j = i + (m.d === -1 ? -1 : 1);
    if (i < 0 || j < 0 || j >= s.guess.length) return false;
    [s.guess[i], s.guess[j]] = [s.guess[j], s.guess[i]];
  },
};

module.exports = { start, view, result, messages };

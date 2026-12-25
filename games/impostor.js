'use strict';
// Impostor: pytania i Impostor: słowa. Stan: room.cur, fazy: play → vote → result.
const { shuffle, connected, fresh } = require('../lib/util');
const QUESTIONS = require('../data/questions.json');
const WORDS = require('../data/words.json');

function autoImpostors(n) {
  if (n <= 6) return 1;
  if (n <= 10) return 2;
  return 3;
}
function impostorCount(room) {
  const n = connected(room).length;
  const want = room.settings.impostors === 'auto' ? autoImpostors(n) : room.settings.impostors;
  return Math.max(1, Math.min(want, Math.floor((n - 1) / 2) || 1));
}

function start(room) {
  room.w = null;
  const players = connected(room);
  const game = room.settings.game;
  const pool = game === 'pytania' ? QUESTIONS : WORDS;
  const item = fresh(room, game, pool);

  const nImp = impostorCount(room);
  const impIds = shuffle(players.map((p) => p.id)).slice(0, nImp);
  const cards = {};
  const hintPool = game === 'slowa' ? shuffle(item.hints) : [];
  let hi = 0;
  for (const p of players) {
    const imp = impIds.includes(p.id);
    if (game === 'pytania') {
      cards[p.id] = {
        game, label: item.topic,
        text: imp ? item.fake : item.q,
        knows: imp && room.settings.impostorKnows,
      };
    } else {
      cards[p.id] = {
        game, label: item.cat,
        text: imp ? item.imp : item.crew,
        hint: imp ? hintPool[hi++ % hintPool.length] : null,
      };
    }
  }
  room.round += 1;
  room.cur = {
    game, item, impIds, cards,
    order: shuffle(players.map((p) => p.id)),
    speakRound: 1,
    ready: new Set(),
    votes: {},
    result: null,
  };
  room.phase = 'play';
  return null;
}

function maybeAdvance(room) {
  const c = room.cur;
  if (!c) return;
  const alive = connected(room).filter((p) => c.cards[p.id]); // bez tych, co doszli w trakcie
  if (room.phase === 'play') {
    if (alive.length && c.ready.size > alive.length / 2) toVote(room);
  } else if (room.phase === 'vote') {
    if (alive.length && alive.every((p) => c.votes[p.id])) finishVote(room);
  }
}
function toVote(room) {
  room.phase = 'vote';
  room.cur.votes = {};
}

function finishVote(room) {
  const c = room.cur;
  const tally = {};
  for (const [, t] of Object.entries(c.votes)) tally[t] = (tally[t] || 0) + 1;
  let max = 0;
  for (const v of Object.values(tally)) max = Math.max(max, v);
  const top = Object.keys(tally).filter((k) => tally[k] === max);
  const ejected = top.length === 1 ? top[0] : null;
  const caught = ejected && c.impIds.includes(ejected);
  c.result = { tally, ejected, caught: !!caught, gains: {}, stolen: false };
  room.phase = 'result';
  // Słowa: złapany impostor może jeszcze odgadnąć słowo załogi, punkty dopiero potem
  c.pending = !!caught && c.game === 'slowa';
  if (!c.pending) impostorPoints(room);
}
// Wieczór: 1 punkt za wygraną rundę, dla całej strony.
function impostorPoints(room) {
  const c = room.cur;
  c.pending = false;
  const crew = c.result.caught && !c.result.stolen;
  for (const p of room.players) {
    if (!c.cards[p.id] || c.impIds.includes(p.id) === crew) continue;
    c.result.gains[p.id] = 1; p.score += 1;
  }
}
// ocenia ktoś z załogi (bo zna słowo); gdy nikogo nie ma, gospodarz
function canJudge(room, id) {
  const c = room.cur;
  if (!c || !c.pending) return false;
  const crew = connected(room).filter((p) => c.cards[p.id] && !c.impIds.includes(p.id));
  return crew.length ? crew.some((p) => p.id === id) : room.hostId === id;
}

function view(room, me, v) {
  const c = room.cur;
  if (!c) return v;
  if (c.cards[me.id]) {
    const card = { ...c.cards[me.id] };
    if (card.hint && c.speakRound !== 1) card.hint = null;
    v.card = card;
    v.order = c.order;
    v.nImp = c.impIds.length;
    v.speakRound = c.speakRound;
    v.myVote = c.votes[me.id] || null;
    v.inRound = true;
  }
  if (room.phase === 'result') {
    const g = c.game;
    if (c.pending) v.result = { ejected: c.result.ejected, caught: true, pending: true, judge: canJudge(room, me.id), impIds: [], game: g, label: c.item.cat };
    else v.result = {
      ...c.result,
      impIds: c.impIds,
      game: g,
      crewText: g === 'pytania' ? c.item.q : c.item.crew,
      impText: g === 'pytania' ? c.item.fake : c.item.imp,
      label: g === 'pytania' ? c.item.topic : c.item.cat,
    };
  }
  return v;
}

// ktoś się rozłączył albo wyszedł: może brakowało już tylko jego głosu
function settle(room) {
  if (room.phase === 'play' || room.phase === 'vote') maybeAdvance(room);
}

const messages = {
  ready({ room, player }) {
    const c = room.cur;
    if (room.phase !== 'play' || !c || !c.cards[player.id]) return false;
    if (c.ready.has(player.id)) c.ready.delete(player.id); else c.ready.add(player.id);
    maybeAdvance(room);
  },
  nextspeak({ room, isHost }) { // kolejna runda mówienia
    const c = room.cur;
    if (room.phase !== 'play' || !c || !isHost) return false;
    c.speakRound += 1;
    c.ready.clear();
    c.order = shuffle(c.order);
  },
  forcevote({ room, isHost }) {
    if (room.phase !== 'play' || !room.cur || !isHost) return false;
    toVote(room);
  },
  vote({ room, player }, m) {
    const c = room.cur;
    if (room.phase !== 'vote' || !c || !c.cards[player.id]) return false;
    if (m.target === player.id || !c.cards[m.target]) return false;
    c.votes[player.id] = m.target;
    maybeAdvance(room);
  },
  endvote({ room, isHost }) {
    if (!isHost || room.phase !== 'vote' || !room.cur) return false;
    finishVote(room);
  },
  iguess({ room, player }, m) { // czy złapany impostor odgadł słowo załogi
    if (room.phase !== 'result' || !canJudge(room, player.id) || typeof m.ok !== 'boolean') return false;
    room.cur.result.stolen = m.ok;
    impostorPoints(room);
  },
};

module.exports = { start, view, settle, messages, count: impostorCount };

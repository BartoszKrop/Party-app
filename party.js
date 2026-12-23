'use strict';
// Gry rundowe z punktami: Na jednej fali, Milion ale…, Dokończ zdanie.
// Wspólny schemat: co rundę inna osoba jest „bohaterem” (hero), reszta odpowiada w tajemnicy.

const crypto = require('crypto');
const SCALES = require('./data/fala.json');
const DEALS = require('./data/milion.json');
const TEXT = require('./data/zdania.json');

const PARTY_GAMES = ['fala', 'milion', 'zdanie'];
const HAND = 7;
const GOAL = 5; // tyle wygranych zdań kończy grę
const MAX = { fala: 16, milion: 16, zdanie: 10 };

function shuffle(a) {
  a = a.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
// losowanie bez powtórek, pamiętane w pokoju przez cały wieczór
function draw(mem, key, list) {
  if (!mem[key] || !mem[key].length) mem[key] = shuffle(list.map((_, i) => i));
  return list[mem[key].pop()];
}
const gaps = (t) => Math.max(1, t.split('____').length - 1);

function start(kind, ids, mem, settings) {
  if (ids.length > MAX[kind]) return 'Ta gra jest dla najwyżej ' + MAX[kind] + ' osób.';
  const seats = shuffle(ids);
  const s = { kind, seats, mem, mode: settings.milionMode, heroIdx: -1, no: 0, total: null, over: false,
    pts: Object.fromEntries(seats.map((id) => [id, 0])) };
  if (kind === 'zdanie') {
    s.deck = shuffle(TEXT.odpowiedzi); s.discard = []; s.swapped = [];
    s.hands = Object.fromEntries(seats.map((id) => [id, []]));
  } else s.total = seats.length <= 4 ? seats.length * 2 : seats.length;
  nextRound(s);
  return s;
}
const heroId = (s) => s.seats[s.heroIdx];
// kto odpowiada: wszyscy poza bohaterem (przy jednym graczu, do testów, także on)
const guessers = (s) => (s.seats.length === 1 ? s.seats : s.seats.filter((id) => id !== heroId(s)));
const answering = (s) => (s.kind === 'milion' ? s.seats : guessers(s));

function newCard(s) {
  if (s.kind === 'fala') {
    s.scale = draw(s.mem, 'fala', SCALES);
    s.target = 8 + crypto.randomInt(85);
  } else if (s.kind === 'milion') {
    s.type = s.mode === 'milion' || s.mode === 'dycha' ? s.mode : (s.no % 2 ? 'milion' : 'dycha');
    s.text = draw(s.mem, s.type, DEALS[s.type]);
  } else {
    s.text = draw(s.mem, 'zdania', TEXT.zdania);
    s.need = gaps(s.text);
  }
}
function refill(s) {
  for (const id of s.seats) {
    while (s.hands[id].length < HAND) {
      if (!s.deck.length) { s.deck = shuffle(s.discard); s.discard = []; }
      if (!s.deck.length) return;
      s.hands[id].push(s.deck.pop());
    }
  }
}
function nextRound(s, live) {
  // bohaterem nie zostaje ktoś rozłączony, jeśli jest ktoś inny
  for (let k = 0; k < s.seats.length; k++) {
    s.heroIdx = (s.heroIdx + 1) % s.seats.length;
    if (!live || live.has(heroId(s))) break;
  }
  s.no += 1;
  Object.assign(s, { stage: 'answer', ans: {}, gain: {}, entries: null, pick: null });
  if (s.kind === 'zdanie') refill(s);
  newCard(s);
}
function gainPts(s, id, n) { if (n) { s.gain[id] = n; s.pts[id] += n; } }

function reveal(s) {
  if (s.kind === 'fala') {
    const got = [];
    for (const [id, v] of Object.entries(s.ans)) {
      const d = Math.abs(v - s.target);
      const n = d <= 4 ? 4 : d <= 11 ? 3 : d <= 18 ? 2 : 0;
      got.push(n); gainPts(s, id, n);
    }
    // podpowiadający dostaje średnią, więc opłaca mu się dobre skojarzenie
    if (got.length && s.seats.length > 1) gainPts(s, heroId(s), Math.round(got.reduce((a, b) => a + b, 0) / got.length));
  } else if (s.kind === 'milion') {
    const real = s.ans[heroId(s)];
    if (real !== undefined) {
      for (const id of guessers(s)) {
        if (s.ans[id] === undefined || id === heroId(s)) continue;
        const d = Math.abs(s.ans[id] - real);
        gainPts(s, id, s.type === 'milion' ? (d === 0 ? 1 : 0) : (d === 0 ? 2 : d === 1 ? 1 : 0));
      }
    }
  } else {
    s.entries = shuffle(Object.entries(s.ans).map(([id, cards]) => ({ id, cards })));
    s.stage = 'judge';
    if (!s.entries.length) nextRound(s);
    return;
  }
  s.stage = 'reveal';
  if (s.no >= s.total) s.over = true;
}
// czy wszyscy połączeni już odpowiedzieli
function settle(s, live) {
  if (s.over || s.stage !== 'answer' || !Object.keys(s.ans).length) return;
  // w „Milionie” bez odpowiedzi bohatera nie ma czego sprawdzać; wtedy gospodarz pomija rundę
  if (s.kind === 'milion' && s.ans[heroId(s)] === undefined) return;
  if (answering(s).every((id) => s.ans[id] !== undefined || !live.has(id))) reveal(s);
}

function action(s, id, isHost, m, live) {
  if (s.over || !s.seats.includes(id)) return null;
  const hero = heroId(s) === id;
  if (m.a === 'skip') {
    if (!isHost) return null;
    const canReveal = s.stage === 'answer' && Object.keys(s.ans).length && (s.kind !== 'milion' || s.ans[heroId(s)] !== undefined);
    if (canReveal) reveal(s);
    else if (s.total && s.no >= s.total) s.over = true;
    else nextRound(s, live);
  } else if (m.a === 'next') {
    if (s.stage === 'reveal' && (isHost || hero)) nextRound(s, live);
  } else if (m.a === 'reroll') {
    if (s.stage === 'answer' && hero && !Object.keys(s.ans).length) newCard(s);
  } else if (m.a === 'ans' && s.stage === 'answer' && answering(s).includes(id)) {
    if (s.kind === 'zdanie') {
      if (s.ans[id]) return null;
      const c = m.cards;
      if (!Array.isArray(c) || c.length !== s.need || new Set(c).size !== c.length || !c.every((x) => s.hands[id].includes(x))) return 'Wybierz karty: ' + s.need + '.';
      s.hands[id] = s.hands[id].filter((x) => !c.includes(x));
      s.discard.push(...c);
      s.ans[id] = c.slice();
    } else {
      const max = s.kind === 'fala' ? 100 : s.type === 'milion' ? 1 : 10;
      if (!Number.isInteger(m.v) || m.v < 0 || m.v > max) return null;
      s.ans[id] = m.v;
    }
    settle(s, live);
  } else if (m.a === 'undo' && s.stage === 'answer' && s.kind !== 'zdanie') {
    delete s.ans[id];
  } else if (m.a === 'swap' && s.kind === 'zdanie' && s.stage === 'answer' && !s.ans[id] && !s.swapped.includes(id)) {
    s.swapped.push(id);
    const old = s.hands[id];
    s.hands[id] = [];
    refill(s);
    s.discard.push(...old);
    refill(s);
  } else if (m.a === 'pick' && s.stage === 'judge' && hero && s.entries[m.i]) {
    s.pick = m.i;
    const who = s.entries[m.i].id;
    gainPts(s, who, 1);
    s.stage = 'reveal';
    if (s.pts[who] >= GOAL) s.over = true;
  }
  return null;
}

function result(s) {
  const top = Math.max(...Object.values(s.pts));
  if (!s.over || s.seats.length < 2 || top <= 0) return { win: [], lose: [] };
  return { win: s.seats.filter((id) => s.pts[id] === top), lose: [] };
}

function view(s, me, out) {
  const hero = heroId(s) === me;
  const shown = s.stage === 'reveal';
  const mine = s.ans[me] === undefined ? null : s.ans[me];
  const inGame = s.seats.includes(me);
  Object.assign(out, {
    seats: s.seats, heroId: heroId(s), stage: s.stage, no: s.no, total: s.total, goal: GOAL, pts: s.pts, gain: shown ? s.gain : {},
    over: s.over, win: s.over ? result(s).win : [], done: Object.keys(s.ans), need: s.need, mine, inGame,
    answers: inGame && s.stage === 'answer' && answering(s).includes(me),
    todo: inGame && !s.over && (s.stage === 'answer' ? (s.kind === 'fala' && hero) || (answering(s).includes(me) && mine === null) : s.stage === 'judge' && hero),
    canReroll: hero && s.stage === 'answer' && !Object.keys(s.ans).length,
  });
  if (s.kind === 'fala') {
    out.scale = s.scale;
    if (hero || shown) out.target = s.target;
    if (shown) out.all = s.ans;
  } else if (s.kind === 'milion') {
    out.type = s.type; out.text = s.text;
    if (shown) out.all = s.ans;
  } else {
    out.text = s.text;
    out.hand = s.hands[me] || [];
    out.canSwap = !s.swapped.includes(me) && !s.ans[me] && s.stage === 'answer';
    // autorzy odpowiedzi są tajni aż do wyboru
    if (s.entries) out.entries = s.entries.map((e) => (shown ? e : { cards: e.cards }));
    out.pick = s.pick;
  }
}

module.exports = { PARTY_GAMES, start, action, view, result, settle };

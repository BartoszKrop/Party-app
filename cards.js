'use strict';
// Gry karciane: Makao, Pan, Oszust, Piotruś.
// Karta to napis "<ranga><kolor>", np. "10H", "QS". Joker (Piotruś) to "JK".
// Każdy gracz dostaje w widoku tylko własne karty, o reszcie zna liczbę.

const crypto = require('crypto');

const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
const SUITS = ['S', 'H', 'D', 'C'];
const ASKABLE = ['5', '6', '7', '8', '9', '10'];
const MAX = { makao: 8, pan: 4, oszust: 8, piotrus: 8 };
const NAMES = { makao: 'Makao', pan: 'Pan', oszust: 'Oszust', piotrus: 'Piotruś' };
const CARD_GAMES = Object.keys(MAX);

const rank = (c) => c.slice(0, -1);
const suit = (c) => c.slice(-1);
const value = (c) => (c === 'JK' ? 99 : RANKS.indexOf(rank(c)));
const sortHand = (h) => h.slice().sort((a, b) => value(a) - value(b) || SUITS.indexOf(suit(a)) - SUITS.indexOf(suit(b)));

function shuffle(a) {
  a = a.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const deck = (ranks = RANKS) => ranks.flatMap((r) => SUITS.map((s) => r + s));

// ---------- wspólne ----------
const turnId = (s) => s.seats[s.turn];
function log(s, id, txt) {
  s.log.push({ id, txt });
  if (s.log.length > 4) s.log.shift();
}
function remove(hand, cards) {
  for (const c of cards) hand.splice(hand.indexOf(c), 1);
}
// czy lista to niepowtarzające się karty z ręki, wszystkie tej samej rangi (gdy same = true)
function owned(hand, cards, max, same) {
  if (!Array.isArray(cards) || !cards.length || cards.length > max) return false;
  if (new Set(cards).size !== cards.length) return false;
  if (!cards.every((c) => typeof c === 'string' && hand.includes(c))) return false;
  return !same || cards.every((c) => rank(c) === rank(cards[0]));
}
// następny gracz, który ma karty (od miejsca "from", bez niego)
function nextWithCards(s, from) {
  for (let k = 1; k <= s.seats.length; k++) {
    const i = (from + k) % s.seats.length;
    if (s.hands[s.seats[i]].length) return i;
  }
  return from;
}

function start(kind, ids) {
  if (ids.length > MAX[kind]) return NAMES[kind] + ': maks. ' + MAX[kind] + ' graczy.';
  const seats = shuffle(ids);
  const s = { kind, seats, turn: 0, hands: {}, log: [], over: false, winner: null, loser: null, moves: 0 };
  for (const id of seats) s.hands[id] = [];

  if (kind === 'makao') {
    const d = shuffle(deck());
    for (const id of seats) s.hands[id] = d.splice(0, 5);
    const first = d.findIndex((c) => ASKABLE.includes(rank(c)));
    Object.assign(s, {
      pile: d.splice(first, 1), deck: d, pendDraw: 0, pendSkip: 0, suit: null, ask: null,
      skips: {}, drew: null, catchable: null,
    });
  } else if (kind === 'pan') {
    const d = shuffle(deck(['9', '10', 'J', 'Q', 'K', 'A']));
    d.forEach((c, i) => s.hands[seats[i % seats.length]].push(c));
    s.pile = [];
    s.turn = seats.findIndex((id) => s.hands[id].includes('9H'));
  } else if (kind === 'oszust') {
    const d = shuffle(deck());
    d.forEach((c, i) => s.hands[seats[i % seats.length]].push(c));
    Object.assign(s, { pile: [], claim: null, last: null, pendingWin: null, reveal: null });
  } else if (kind === 'piotrus') {
    const d = shuffle(deck().concat('JK'));
    d.forEach((c, i) => s.hands[seats[i % seats.length]].push(c));
    for (const id of seats) s.hands[id] = shuffle(dropPairs(s.hands[id]));
    s.got = null;
    s.turn = s.hands[seats[0]].length ? 0 : nextWithCards(s, 0);
    checkPiotrusEnd(s);
  }
  return s;
}

// ---------- Makao ----------
const isBattleKing = (c) => rank(c) === 'K' && (suit(c) === 'H' || suit(c) === 'S');
const isAttack = (c) => rank(c) === '2' || rank(c) === '3' || isBattleKing(c);

function makaoLegal(s, c) {
  const top = s.pile[s.pile.length - 1];
  if (s.drew && c !== s.drew) return false;
  if (s.pendDraw) return isAttack(c) && (suit(c) === suit(top) || rank(c) === rank(top));
  if (s.pendSkip) return rank(c) === '4';
  if (s.ask) return rank(c) === s.ask.rank || rank(c) === 'J';
  if (s.suit) return suit(c) === s.suit || rank(c) === 'A';
  return rank(c) === rank(top) || suit(c) === suit(top) || rank(c) === 'Q' || rank(top) === 'Q';
}
function drawCards(s, id, n) {
  const got = [];
  for (let i = 0; i < n; i++) {
    if (!s.deck.length) {
      if (s.pile.length < 2) break;
      const top = s.pile.pop();
      s.deck = shuffle(s.pile);
      s.pile = [top];
    }
    got.push(s.deck.pop());
  }
  s.hands[id].push(...got);
  return got;
}
// koniec tury: odlicza żądanie waleta i pomija graczy, którzy czekają po czwórce
function makaoNext(s, keepAsk) {
  const tick = () => {
    if (s.ask && --s.ask.left <= 0) s.ask = null;
  };
  s.drew = null;
  if (!keepAsk) tick();
  s.turn = (s.turn + 1) % s.seats.length;
  while (s.skips[turnId(s)] > 0) {
    s.skips[turnId(s)] -= 1;
    log(s, turnId(s), 'czeka kolejkę');
    tick();
    s.turn = (s.turn + 1) % s.seats.length;
  }
}
function makaoAction(s, id, m) {
  // „Makao!” i łapanie działają także poza swoją turą
  if (m.a === 'makao') {
    if (s.catchable === id) { s.catchable = null; log(s, id, 'mówi: MAKAO!'); }
    return null;
  }
  if (m.a === 'catch') {
    if (s.catchable && s.catchable !== id) {
      const who = s.catchable;
      s.catchable = null;
      drawCards(s, who, 5);
      log(s, who, 'nie powiedział(a) „Makao” i bierze 5 kart');
    }
    return null;
  }
  if (turnId(s) !== id) return null;
  const hand = s.hands[id];
  if (m.a === 'play') {
    if (!owned(hand, m.cards, s.drew ? 1 : 4, true) || !makaoLegal(s, m.cards[0])) return 'Tej karty nie można teraz zagrać.';
    const r = rank(m.cards[0]);
    const n = m.cards.length;
    if (r === 'A' && !SUITS.includes(m.suit)) return 'Wybierz kolor.';
    if (r === 'J' && m.rank !== null && !ASKABLE.includes(m.rank)) return 'Wybierz, czego żądasz.';
    remove(hand, m.cards);
    s.pile.push(...m.cards);
    s.catchable = null;
    s.suit = null;
    log(s, id, 'kładzie ' + m.cards.join(' '));
    if (r === '2') s.pendDraw += 2 * n;
    if (r === '3') s.pendDraw += 3 * n;
    if (r === 'K') s.pendDraw += 5 * m.cards.filter(isBattleKing).length;
    if (r === '4') s.pendSkip += n;
    if (r === 'A') s.suit = m.suit;
    if (r === 'J') s.ask = m.rank ? { rank: m.rank, left: s.seats.length } : null;
    if (!hand.length) { s.over = true; s.winner = id; return null; }
    if (hand.length === 1) s.catchable = id;
    makaoNext(s, r === 'J');
  } else if (m.a === 'draw' && !s.drew && !s.pendDraw && !s.pendSkip) {
    s.catchable = null;
    const [c] = drawCards(s, id, 1);
    log(s, id, 'dobiera kartę');
    if (c && makaoLegal(s, c)) s.drew = c;
    else makaoNext(s);
  } else if (m.a === 'pass' && s.drew) {
    makaoNext(s);
  } else if (m.a === 'take' && s.pendDraw) {
    s.catchable = null;
    log(s, id, 'bierze karty: ' + s.pendDraw);
    drawCards(s, id, s.pendDraw);
    s.pendDraw = 0;
    makaoNext(s);
  } else if (m.a === 'wait' && s.pendSkip) {
    s.catchable = null;
    log(s, id, 'czeka kolejki: ' + s.pendSkip);
    s.skips[id] = s.pendSkip - 1;
    s.pendSkip = 0;
    makaoNext(s);
  }
  return null;
}

// ---------- Pan ----------
function panAdvance(s) {
  const left = s.seats.filter((id) => s.hands[id].length);
  if (left.length === 0 || (left.length === 1 && s.seats.length > 1)) {
    s.over = true;
    s.loser = left[0] || null;
    return;
  }
  s.turn = nextWithCards(s, s.turn);
}
function panAction(s, id, m) {
  if (turnId(s) !== id) return null;
  const hand = s.hands[id];
  if (m.a === 'play') {
    if (!owned(hand, m.cards, 4, true) || m.cards.length === 2) return 'Kładziesz 1 kartę albo 3 lub 4 takie same.';
    if (!s.pile.length) {
      const fourNines = m.cards.length === 4 && rank(m.cards[0]) === '9';
      if (!(fourNines || (m.cards.length === 1 && m.cards[0] === '9H'))) return 'Grę otwiera 9♥ (albo cztery dziewiątki).';
    } else if (value(m.cards[0]) < value(s.pile[s.pile.length - 1])) {
      return 'Karta musi być taka sama lub wyższa.';
    }
    const cards = m.cards.includes('9H') ? ['9H', ...m.cards.filter((c) => c !== '9H')] : m.cards.slice(); // 9♥ zawsze na spód
    remove(hand, cards);
    s.pile.push(...cards);
    log(s, id, 'kładzie ' + cards.join(' '));
    if (!hand.length) log(s, id, 'pozbył(a) się wszystkich kart');
    panAdvance(s);
  } else if (m.a === 'take' && s.pile.length > 1) {
    const got = s.pile.splice(-Math.min(3, s.pile.length - 1));
    hand.push(...got);
    log(s, id, 'bierze karty: ' + got.length);
    panAdvance(s);
  }
  return null;
}

// ---------- Oszust ----------
function oszustWin(s, id) { s.over = true; s.winner = id; }
function oszustAction(s, id, m) {
  if (m.a === 'check') {
    // numer ruchu chroni przed sprawdzeniem nowszego zagrania, niż gracz widział
    if (!s.last || s.last.id === id || m.n !== s.moves || !s.hands[id]) return null;
    const who = s.last.id;
    const lied = s.last.cards.some((c) => rank(c) !== s.claim);
    const taker = lied ? who : id;
    s.reveal = { by: id, who, cards: s.last.cards, claim: s.claim, lied, taker, count: s.pile.length };
    s.hands[taker].push(...s.pile);
    Object.assign(s, { pile: [], last: null, claim: null, pendingWin: null });
    log(s, id, 'sprawdza');
    if (!lied && !s.hands[who].length) return oszustWin(s, who), null;
    s.turn = s.seats.indexOf(lied ? id : who);
    return null;
  }
  if (turnId(s) !== id) return null;
  const hand = s.hands[id];
  if (m.a === 'play') {
    if (s.pendingWin === id) return null;
    if (!owned(hand, m.cards, 4, false)) return 'Wybierz od 1 do 4 kart.';
    if (!s.claim && !RANKS.includes(m.rank)) return 'Wybierz, jaką wartość zgłaszasz.';
    if (s.pendingWin) return oszustWin(s, s.pendingWin), null; // dołożenie kart = puszczam
    if (!s.claim) s.claim = m.rank;
    remove(hand, m.cards);
    s.pile.push(...m.cards);
    s.last = { id, cards: m.cards.slice() };
    s.reveal = null;
    s.moves += 1;
    if (!hand.length) s.pendingWin = id;
    log(s, id, 'kładzie ' + m.cards.length + ' × „' + s.claim + '”');
    s.turn = nextWithCards(s, s.turn);
  } else if (m.a === 'let' && s.pendingWin) {
    oszustWin(s, s.pendingWin);
  }
  return null;
}

// ---------- Piotruś ----------
function dropPairs(hand) {
  const out = [];
  for (const c of sortHand(hand)) {
    const i = out.findIndex((x) => c !== 'JK' && x !== 'JK' && rank(x) === rank(c));
    if (i >= 0) out.splice(i, 1);
    else out.push(c);
  }
  return out;
}
function checkPiotrusEnd(s) {
  const left = s.seats.filter((id) => s.hands[id].length);
  const onlyPeter = s.seats.reduce((n, id) => n + s.hands[id].length, 0) === 1;
  if (left.length <= 1 || onlyPeter) { s.over = true; s.loser = left[0] || null; }
}
function piotrusAction(s, id, m) {
  if (turnId(s) !== id || m.a !== 'pick') return null;
  const from = nextWithCards(s, s.turn);
  const target = s.seats[from];
  if (target === id || !Number.isInteger(m.i) || m.i < 0 || m.i >= s.hands[target].length) return null;
  const [c] = s.hands[target].splice(m.i, 1);
  const before = s.hands[id].length;
  s.hands[id] = shuffle(dropPairs(s.hands[id].concat(c)));
  const paired = s.hands[id].length < before;
  s.hands[target] = shuffle(s.hands[target]);
  s.got = { id, card: c, paired };
  log(s, id, 'ciągnie kartę' + (paired ? ' i odkłada parę' : ''));
  checkPiotrusEnd(s);
  if (!s.over) s.turn = s.hands[target].length ? from : nextWithCards(s, from);
  return null;
}

// ---------- wejście ----------
function skip(s) {
  if (s.kind === 'makao') makaoNext(s);
  else if (s.kind === 'pan') {
    if (!s.pile.length) { // ktoś musi otworzyć: 9♥ trafia na stół automatycznie
      remove(s.hands[turnId(s)], ['9H']);
      s.pile.push('9H');
    }
    panAdvance(s);
  } else if (s.kind === 'oszust' && s.pendingWin) oszustWin(s, s.pendingWin);
  else s.turn = nextWithCards(s, s.turn);
  log(s, null, 'Gospodarz pominął turę.');
}

// Zwraca komunikat błędu albo null.
function action(s, id, isHost, m) {
  if (s.over) return null;
  if (m.a === 'skip') { if (isHost) skip(s); return null; }
  if (!s.hands[id]) return null;
  if (s.kind === 'makao') return makaoAction(s, id, m);
  if (s.kind === 'pan') return panAction(s, id, m);
  if (s.kind === 'oszust') return oszustAction(s, id, m);
  return piotrusAction(s, id, m);
}

function view(s, id, out) {
  const hand = s.hands[id] || [];
  const myTurn = !s.over && turnId(s) === id;
  Object.assign(out, {
    seats: s.seats, turnId: turnId(s), over: s.over, winner: s.winner, loser: s.loser, log: s.log,
    counts: Object.fromEntries(s.seats.map((p) => [p, s.hands[p].length])),
    hand: sortHand(hand),
  });
  if (s.kind === 'makao') {
    Object.assign(out, {
      top: s.pile[s.pile.length - 1], deckN: s.deck.length, pendDraw: s.pendDraw, pendSkip: s.pendSkip,
      suit: s.suit, ask: s.ask && s.ask.rank, drew: myTurn ? s.drew : null, catchable: s.catchable,
      legal: myTurn ? hand.filter((c) => makaoLegal(s, c)) : [],
    });
  } else if (s.kind === 'pan') {
    const top = s.pile[s.pile.length - 1];
    Object.assign(out, {
      pile: s.pile.slice(-4), pileN: s.pile.length,
      legal: !myTurn ? [] : hand.filter((c) => (top ? value(c) >= value(top) : rank(c) === '9' && hand.includes('9H'))),
    });
  } else if (s.kind === 'oszust') {
    Object.assign(out, {
      claim: s.claim, pileN: s.pile.length, moves: s.moves, pendingWin: s.pendingWin, reveal: s.reveal,
      last: s.last && { id: s.last.id, n: s.last.cards.length },
    });
  } else if (s.kind === 'piotrus') {
    const target = s.seats[nextWithCards(s, s.turn)];
    Object.assign(out, {
      targetId: target, targetN: s.hands[target].length,
      got: s.got && s.got.id === id ? s.got : null,
    });
  }
}

module.exports = { CARD_GAMES, start, action, view, _: { makaoLegal, dropPairs } };

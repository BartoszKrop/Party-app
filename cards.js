'use strict';
// Gry karciane: Makao, Pan, Kent, Oszust, Dureń, Piotruś, List miłosny.
// Karta to napis "<ranga><kolor>", np. "10H", "QS". Joker (Piotruś) to "JK".
// Każdy gracz dostaje w widoku tylko własne karty, o reszcie zna liczbę.

const crypto = require('crypto');

const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
const SUITS = ['S', 'H', 'D', 'C'];
const ASKABLE = ['5', '6', '7', '8', '9', '10'];
const MAX = { makao: 8, pan: 4, kent: 10, oszust: 8, duren: 6, piotrus: 8, list: 4, tysiac: 3 };
const NAMES = { makao: 'Makao', pan: 'Pan', kent: 'Kent', oszust: 'Oszust', duren: 'Dureń', piotrus: 'Piotruś', list: 'List miłosny', tysiac: 'Tysiąc' };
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

function start(kind, ids, house) {
  if (ids.length > MAX[kind]) return NAMES[kind] + ': maks. ' + MAX[kind] + ' graczy.';
  if (kind === 'tysiac' && ids.length !== 3) return 'Tysiąc na telefonach: dokładnie 3 graczy.';
  const seats = shuffle(ids);
  const s = { kind, seats, turn: 0, hands: {}, log: [], over: false, winner: null, loser: null, moves: 0 };
  for (const id of seats) s.hands[id] = [];
  // domowe zasady z lobby (domyślnie klasyczne)
  const h = house || {};
  if (kind === 'makao') s.rules = { queen: h.makaoQueen !== false, jack: h.makaoJack !== false, kings: h.makaoKings !== false };
  if (kind === 'pan') s.rules = { takeAll: !!h.panTakeAll };

  if (kind === 'makao') {
    const d = shuffle(deck());
    for (const id of seats) s.hands[id] = d.splice(0, 5);
    const first = d.findIndex((c) => ASKABLE.includes(rank(c)));
    Object.assign(s, {
      pile: d.splice(first, 1), deck: d, pendDraw: 0, pendSkip: 0, suit: null, ask: null,
      skips: {}, drew: null, catchable: null, resume: null,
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
  } else if (kind === 'kent') {
    startKent(s);
  } else if (kind === 'duren') {
    startDuren(s);
  } else if (kind === 'tysiac') {
    startTysiac(s, h);
  } else if (kind === 'list') {
    startList(s);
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
const isAttack = (s, c) => rank(c) === '2' || rank(c) === '3' || (s.rules.kings && isBattleKing(c));

function makaoLegal(s, c) {
  const top = s.pile[s.pile.length - 1];
  if (s.drew && c !== s.drew) return false;
  if (s.pendDraw) return isAttack(s, c) && (suit(c) === suit(top) || rank(c) === rank(top));
  if (s.pendSkip) return rank(c) === '4';
  if (s.ask) return rank(c) === s.ask.rank || rank(c) === 'J';
  if (s.suit) return suit(c) === s.suit || rank(c) === 'A';
  return rank(c) === rank(top) || suit(c) === suit(top) || (s.rules.queen && (rank(c) === 'Q' || rank(top) === 'Q'));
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
  if (s.resume !== null) { // po królu ♠: gra wraca za osobę, która go położyła
    if (s.resume !== s.turn) s.turn = (s.resume - 1 + s.seats.length) % s.seats.length;
    s.resume = null;
  }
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
    if (r === 'J' && s.rules.jack && m.rank !== null && !ASKABLE.includes(m.rank)) return 'Wybierz, czego żądasz.';
    remove(hand, m.cards);
    s.pile.push(...m.cards);
    s.catchable = null;
    s.suit = null;
    s.resume = null;
    log(s, id, 'kładzie ' + m.cards.join(' '));
    if (r === '2') s.pendDraw += 2 * n;
    if (r === '3') s.pendDraw += 3 * n;
    if (r === 'K' && s.rules.kings) s.pendDraw += 5 * m.cards.filter(isBattleKing).length;
    if (r === '4') s.pendSkip += n;
    if (r === 'A') s.suit = m.suit;
    if (r === 'J') s.ask = s.rules.jack && m.rank ? { rank: m.rank, left: s.seats.length } : null;
    if (!hand.length) { s.over = true; s.winner = id; return null; }
    if (hand.length === 1) s.catchable = id;
    const king = s.rules.kings && m.cards.filter(isBattleKing).pop();
    if (king === 'KS') { // król ♠ atakuje poprzednią osobę
      const n2 = s.seats.length;
      s.drew = null;
      s.resume = (s.turn + 1) % n2;
      s.turn = (s.turn - 1 + n2) % n2;
      return null;
    }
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
    const got = s.pile.splice(-(s.rules.takeAll ? s.pile.length - 1 : Math.min(3, s.pile.length - 1)));
    hand.push(...got);
    log(s, id, 'bierze karty: ' + got.length);
    panAdvance(s);
  }
  return null;
}

// ---------- Oszust ----------
const CHECK_MS = Number(process.env.OSZUST_MS || 3000); // tyle reszta ma na sprawdzenie, zanim ktoś dołoży karty
const LAST_MS = CHECK_MS && CHECK_MS + 2000; // po ostatniej karcie trochę dłużej
// zgłosić można tę samą wartość albo sąsiednią
const near = (r) => RANKS.filter((_, i) => Math.abs(i - RANKS.indexOf(r)) <= 1);
// przy dwóch osobach sprawdzić może tylko ta, której jest tura, więc nie ma na co czekać
const oszustHold = (s) => (s.last && s.seats.length > 2 ? Math.max(0, s.holdUntil - Date.now()) : 0);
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
    if (oszustHold(s)) return 'Chwila, inni mogą jeszcze sprawdzić.';
    if (!owned(hand, m.cards, 4, false)) return 'Wybierz od 1 do 4 kart.';
    if (!s.claim && !RANKS.includes(m.rank)) return 'Wybierz, jaką wartość zgłaszasz.';
    if (s.pendingWin) return oszustWin(s, s.pendingWin), null; // dołożenie kart = puszczam
    const claim = m.rank === undefined ? s.claim : m.rank;
    if (s.claim && !near(s.claim).includes(claim)) return 'Zgłoś tę samą wartość albo o 1 wyższą lub niższą.';
    s.claim = claim;
    remove(hand, m.cards);
    s.pile.push(...m.cards);
    s.last = { id, cards: m.cards.slice() };
    s.reveal = null;
    s.moves += 1;
    if (!hand.length) s.pendingWin = id;
    s.holdUntil = Date.now() + (hand.length ? CHECK_MS : LAST_MS);
    log(s, id, 'kładzie ' + m.cards.length + ' × „' + s.claim + '”');
    s.turn = nextWithCards(s, s.turn);
  } else if (m.a === 'let' && s.pendingWin) {
    if (oszustHold(s)) return 'Chwila, inni mogą jeszcze sprawdzić.';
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

// ---------- Kent ----------
const LETTERS = 'KENT';
const fourOf = (h) => h.length === 4 && h.every((c) => rank(c) === rank(h[0]));
const teamOf = (s, id) => s.teams.findIndex((t) => t.includes(id));
function makeTeams(ids) {
  const teams = [];
  ids = shuffle(ids);
  while (ids.length > 3 || ids.length === 2) teams.push(ids.splice(0, 2));
  if (ids.length) teams.push(ids); // nieparzysta liczba: jedna drużyna 3-osobowa
  return teams;
}
function startKent(s) {
  Object.assign(s, { teams: makeTeams(s.seats), stage: 'setup', table: [], deck: [], discard: [], passed: [], reveal: null, losers: [] });
  s.letters = s.teams.map(() => 0);
}
function kentDeal(s) {
  const d = shuffle(deck());
  for (const id of s.seats) s.hands[id] = d.splice(0, 4);
  Object.assign(s, { table: d.splice(0, 4), deck: d, discard: [], passed: [], reveal: null, stage: 'play', log: [] });
}
function kentRefresh(s) {
  s.discard.push(...s.table);
  if (s.deck.length < 4) { s.deck = shuffle(s.deck.concat(s.discard)); s.discard = []; }
  s.table = s.deck.splice(0, 4);
  s.passed = [];
  log(s, null, 'Nowe karty na stole.');
}
function kentScore(s, reveal, hit) {
  for (const t of hit) s.letters[t] += 1;
  s.reveal = Object.assign(reveal, { hit });
  s.stage = 'point';
  if (s.letters.some((n) => n >= LETTERS.length)) {
    s.over = true;
    s.losers = s.teams.filter((_, i) => s.letters[i] >= LETTERS.length).flat();
  }
}
function kentAction(s, id, isHost, m, live) {
  if (s.stage !== 'play') {
    if (m.a === 'mix' && isHost && s.stage === 'setup') s.teams = makeTeams(s.seats);
    else if (m.a === 'deal' && isHost) kentDeal(s);
    return null;
  }
  const hand = s.hands[id];
  const mine = teamOf(s, id);
  if (m.a === 'swap') {
    if (!hand.includes(m.give)) return null;
    const i = s.table.indexOf(m.take);
    if (i < 0) return 'Ktoś był szybszy!';
    s.table[i] = m.give;
    hand[hand.indexOf(m.give)] = m.take;
    s.passed = [];
  } else if (m.a === 'pass') {
    s.passed = s.passed.includes(id) ? s.passed.filter((x) => x !== id) : s.passed.concat(id);
    if (s.seats.every((x) => s.passed.includes(x) || !live.has(x))) kentRefresh(s);
  } else if (m.a === 'kent') {
    const team = s.teams[mine];
    const who = team.find((x) => (x !== id || team.length === 1) && fourOf(s.hands[x]));
    const others = s.teams.map((_, i) => i).filter((i) => i !== mine);
    kentScore(s, { type: 'kent', by: id, ok: !!who, who: who || null, cards: who ? s.hands[who] : null }, who ? others : [mine]);
  } else if (m.a === 'kontra' && s.teams[m.team] && m.team !== mine) {
    const who = s.teams[m.team].find((x) => fourOf(s.hands[x]));
    kentScore(s, { type: 'kontra', by: id, team: m.team, ok: !!who, who: who || null, cards: who ? s.hands[who] : null }, [who ? m.team : mine]);
  }
  return null;
}

// ---------- Dureń ----------
function startDuren(s) {
  const d = shuffle(deck(RANKS.slice(4)));
  Object.assign(s, { trumpCard: d[0], deck: d, table: [], passed: [], out: 0 });
  for (let k = 0; k < 6; k++) for (const id of s.seats) s.hands[id].push(d.pop());
  const trump = suit(s.trumpCard);
  const low = Object.values(s.hands).flat().filter((c) => suit(c) === trump).sort((a, b) => value(a) - value(b))[0];
  s.attacker = Math.max(0, s.seats.findIndex((id) => s.hands[id].includes(low)));
  s.defender = nextWithCards(s, s.attacker);
  s.turn = s.attacker;
}
const beats = (s, a, d) => (suit(a) === suit(d) ? value(d) > value(a) : suit(d) === suit(s.trumpCard));
const openPairs = (s) => s.table.filter((p) => !p.d);
const isDefender = (s, id) => s.seats[s.defender] === id;
function durenLegal(s, id) {
  const hand = s.hands[id];
  const solo = s.seats.length === 1;
  const open = openPairs(s);
  if (isDefender(s, id) && !(solo && !open.length)) return hand.filter((c) => open.some((p) => beats(s, p.a, c)));
  if (!s.table.length) return s.seats[s.attacker] === id ? hand.slice() : [];
  if (s.table.length >= 6 || open.length >= s.hands[s.seats[s.defender]].length) return [];
  const ranks = new Set(s.table.flatMap((p) => (p.d ? [p.a, p.d] : [p.a])).map(rank));
  return hand.filter((c) => ranks.has(rank(c)));
}
function endBout(s, took) {
  const n = s.seats.length;
  const def = s.seats[s.defender];
  const cards = s.table.flatMap((p) => (p.d ? [p.a, p.d] : [p.a]));
  if (took) s.hands[def].push(...cards); else s.out += cards.length;
  log(s, def, took ? 'bierze karty: ' + cards.length : 'obronił(a) się');
  s.table = [];
  s.passed = [];
  // dobieranie do 6: atakujący, reszta po kolei, broniący na końcu
  const order = s.seats.map((_, k) => (s.attacker + k) % n).filter((i) => i !== s.defender).concat(s.defender);
  for (const i of order) while (s.hands[s.seats[i]].length < 6 && s.deck.length) s.hands[s.seats[i]].push(s.deck.pop());
  const left = s.seats.filter((id) => s.hands[id].length);
  if (!left.length || (left.length === 1 && n > 1)) { s.over = true; s.loser = left[0] || null; return; }
  s.attacker = took || !s.hands[def].length ? nextWithCards(s, s.defender) : s.defender;
  s.defender = nextWithCards(s, s.attacker);
  s.turn = s.attacker;
}
// po każdym ruchu: czy starcie już się skończyło i czyja jest kolej
function durenSettle(s, live) {
  if (openPairs(s).length) { s.turn = s.defender; return; }
  const def = s.seats[s.defender];
  const canAdd = s.seats.filter((id) => id !== def && s.hands[id].length && live.has(id));
  if (!s.hands[def].length || s.table.length >= 6 || canAdd.every((id) => s.passed.includes(id))) return endBout(s, false);
  s.turn = s.attacker;
}
function durenAction(s, id, m, live) {
  const hand = s.hands[id];
  if (m.a === 'play') {
    const legal = durenLegal(s, id);
    if (isDefender(s, id) && openPairs(s).length) {
      const p = s.table.find((x) => x.a === m.on && !x.d);
      if (!p || !owned(hand, m.cards, 1, true) || !beats(s, p.a, m.cards[0])) return 'Ta karta tego nie bije.';
      remove(hand, m.cards);
      p.d = m.cards[0];
      s.passed = [];
      log(s, id, 'bije ' + p.a + ' kartą ' + p.d);
    } else {
      if (!owned(hand, m.cards, 4, !s.table.length) || !m.cards.every((c) => legal.includes(c))) return 'Tych kart nie można teraz dołożyć.';
      const room = Math.min(6 - s.table.length, s.hands[s.seats[s.defender]].length - openPairs(s).length);
      if (m.cards.length > room) return 'Za dużo kart. Możesz dołożyć najwyżej: ' + room + '.';
      remove(hand, m.cards);
      for (const a of m.cards) s.table.push({ a, d: null });
      log(s, id, 'atakuje ' + m.cards.join(' '));
    }
    durenSettle(s, live);
  } else if (m.a === 'take' && isDefender(s, id) && openPairs(s).length) {
    endBout(s, true);
  } else if (m.a === 'pass' && !isDefender(s, id) && s.table.length && !openPairs(s).length) {
    if (!s.passed.includes(id)) s.passed.push(id);
    durenSettle(s, live);
  }
  return null;
}

// ---------- List miłosny ----------
// Karta to "L<siła>". Każdy ma jedną, w swojej turze dobiera drugą i jedną z nich zagrywa.
const LIST_COUNT = [0, 5, 2, 2, 2, 2, 1, 1, 1];
const LIST_NAMES = ['', 'Strażniczka', 'Kapłan', 'Baron', 'Służąca', 'Książę', 'Król', 'Hrabina', 'Księżniczka'];
const power = (c) => Number(c.slice(1));
const listNeed = (n) => (n <= 2 ? 7 : n === 3 ? 5 : 4); // tyle listów daje zwycięstwo

function startList(s) {
  s.points = Object.fromEntries(s.seats.map((id) => [id, 0]));
  s.need = listNeed(s.seats.length);
  s.round = 0;
  listDeal(s, 0);
}
function listDeal(s, first) {
  const d = shuffle(LIST_COUNT.flatMap((n, v) => Array(n).fill('L' + v)));
  Object.assign(s, { stage: 'play', deck: d, burned: d.pop(), open: s.seats.length === 2 ? d.splice(0, 3) : [],
    discards: {}, out: [], safe: [], seen: {}, why: {}, last: null, reveal: null, log: [] });
  s.round++;
  for (const id of s.seats) { s.hands[id] = [d.pop()]; s.discards[id] = []; }
  listTurn(s, first);
}
function listTurn(s, i) {
  s.turn = i;
  const id = turnId(s);
  s.safe = s.safe.filter((x) => x !== id);
  s.hands[id].push(s.deck.pop());
  s.moves++;
}
function listLog(s, id, txt, who) {
  s.log.push({ id, txt, who: who || null });
  if (s.log.length > 6) s.log.shift();
}
// „why” mówi przegranej osobie, czemu odpadła (widzi to tylko ona), „last” to ostatni ruch dla wszystkich
function listOut(s, id, why) {
  if (why) s.why[id] = why;
  if (s.last) s.last.out.push(id);
  s.discards[id].push(...s.hands[id].splice(0));
  s.out.push(id);
  listLog(s, id, 'odpada z rundy');
}
// kogo można wskazać daną kartą (Książę pozwala też wskazać siebie)
function listTargets(s, id, card) {
  const v = power(card);
  if (![1, 2, 3, 5, 6].includes(v)) return [];
  return s.seats.filter((p) => !s.out.includes(p) && !s.safe.includes(p) && (p !== id || v === 5));
}
// Hrabiny trzeba się pozbyć, gdy w ręce jest też Król albo Książę
const listLegal = (hand) => (hand.includes('L7') && hand.some((c) => c === 'L5' || c === 'L6') ? ['L7'] : hand.slice());

function listEnd(s) {
  const alive = s.seats.filter((p) => !s.out.includes(p));
  // w pojedynkę (próba) runda kończy się też, gdy jedyna osoba odpadnie
  if (!alive.length || (s.seats.length > 1 && alive.length === 1)) return listScore(s, alive);
  if (s.deck.length) return false;
  const sum = (p) => s.discards[p].reduce((n, c) => n + power(c), 0);
  const best = (list, f) => { const top = Math.max(...list.map(f)); return list.filter((p) => f(p) === top); };
  return listScore(s, best(best(alive, (p) => power(s.hands[p][0])), sum));
}
function listScore(s, winners) {
  s.reveal = { winners, hands: Object.fromEntries(s.seats.filter((p) => s.hands[p].length).map((p) => [p, s.hands[p][0]])) };
  for (const p of winners) s.points[p]++;
  s.stage = 'point';
  const done = winners.filter((p) => s.points[p] >= s.need);
  if (done.length === 1) { s.over = true; s.winner = done[0]; } // przy remisie gramy dalej
  return true;
}
function listNext(s) {
  if (listEnd(s)) return;
  let i = s.turn;
  do i = (i + 1) % s.seats.length; while (s.out.includes(s.seats[i]));
  listTurn(s, i);
}

function listAction(s, id, isHost, m) {
  if (s.stage === 'point') {
    if (m.a === 'deal' && isHost) listDeal(s, Math.max(0, s.seats.indexOf(s.reveal.winners[0])));
    return null;
  }
  if (turnId(s) !== id || m.a !== 'play') return null;
  const hand = s.hands[id];
  const card = m.card;
  if (typeof card !== 'string' || !hand.includes(card)) return 'Nie masz takiej karty.';
  if (!listLegal(hand).includes(card)) return 'Masz Hrabinę i Króla albo Księcia: musisz zagrać Hrabinę.';
  const v = power(card);
  const targets = listTargets(s, id, card);
  if (targets.length && !targets.includes(m.target)) return 'Wskaż osobę.';
  const t = targets.length ? m.target : null;
  if (v === 1 && t && !(Number.isInteger(m.guess) && m.guess >= 2 && m.guess <= 8)) return 'Zgadnij kartę.';
  delete s.seen[id];
  remove(hand, [card]);
  s.discards[id].push(card);
  listLog(s, id, 'zagrywa: ' + LIST_NAMES[v], t);
  s.last = { n: s.moves, by: id, card, target: t, guess: v === 1 && t ? m.guess : null, dropped: null, out: [] };
  if (v === 8) listOut(s, id, { t: 'princess' });
  else if (v === 4) s.safe.push(id);
  else if (!t) { if (v !== 7) listLog(s, null, 'Nie ma kogo wskazać, karta nic nie robi.'); }
  else if (v === 1) {
    listLog(s, id, 'zgaduje: ' + LIST_NAMES[m.guess]);
    if (power(s.hands[t][0]) === m.guess) listOut(s, t, { t: 'guard', by: id, card: s.hands[t][0] });
    else listLog(s, null, 'Pudło.');
  } else if (v === 2) {
    s.seen[id] = { type: 'look', who: t, theirs: s.hands[t][0] };
  } else if (v === 3) {
    const a = hand[0]; const b = s.hands[t][0];
    s.seen[id] = { type: 'duel', who: t, mine: a, theirs: b };
    s.seen[t] = { type: 'duel', who: id, mine: b, theirs: a };
    if (power(a) > power(b)) listOut(s, t, { t: 'duel', by: id, mine: b, theirs: a });
    else if (power(b) > power(a)) listOut(s, id, { t: 'duel', by: t, mine: a, theirs: b });
    else listLog(s, null, 'Remis, nikt nie odpada.');
  } else if (v === 5) {
    s.last.dropped = s.hands[t][0];
    if (s.hands[t][0] === 'L8') listOut(s, t, { t: 'prince', by: id });
    else {
      s.discards[t].push(s.hands[t].pop());
      delete s.seen[t];
      if (s.deck.length) s.hands[t].push(s.deck.pop());
      else { s.hands[t].push(s.burned); s.burned = null; }
    }
  } else if (v === 6) {
    [s.hands[id], s.hands[t]] = [s.hands[t], s.hands[id]];
    delete s.seen[t];
  }
  listNext(s);
  return null;
}
// gospodarz pomija zawieszoną osobę: odpada jej najsłabsza dozwolona karta, bez działania
function listSkip(s) {
  if (s.stage !== 'play') return;
  const id = turnId(s);
  const card = listLegal(s.hands[id]).sort((a, b) => power(a) - power(b))[0];
  remove(s.hands[id], [card]);
  s.discards[id].push(card);
  listLog(s, null, 'Gospodarz pominął turę.');
  s.last = null;
  listNext(s);
}

// ---------- Tysiąc (3 osoby) ----------
const T_RANKS = ['9', 'J', 'Q', 'K', '10', 'A']; // od najsłabszej
const T_PTS = { 9: 0, J: 2, Q: 3, K: 4, 10: 10, A: 11 };
const MELD = { H: 100, D: 80, C: 60, S: 40 };
const tPower = (c) => T_RANKS.indexOf(rank(c));
const tSort = (h) => h.slice().sort((a, b) => SUITS.indexOf(suit(a)) - SUITS.indexOf(suit(b)) || tPower(a) - tPower(b));
const melds = (hand) => SUITS.filter((x) => hand.includes('K' + x) && hand.includes('Q' + x));
// powyżej 120 wolno licytować tylko z meldunkiem w ręce
const bidMax = (hand) => 120 + melds(hand).reduce((n, x) => n + MELD[x], 0);

function startTysiac(s, house) {
  s.barrel = [0, 800, 880].includes(house.tysiacBarrel) ? house.tysiacBarrel : 800;
  s.points = Object.fromEntries(s.seats.map((id) => [id, 0]));
  s.dealer = s.seats.length - 1;
  s.round = 0;
  tysiacDeal(s);
}
function tysiacDeal(s) {
  const d = shuffle(deck(T_RANKS));
  for (const id of s.seats) s.hands[id] = d.splice(0, 7);
  const first = (s.dealer + 1) % s.seats.length; // on ma „musowe” 100
  Object.assign(s, { stage: 'bid', musik: d, musikShown: false, bid: 100, high: first, passed: [], turn: (first + 1) % s.seats.length,
    given: {}, trump: null, trick: [], lastTrick: null, taken: Object.fromEntries(s.seats.map((id) => [id, 0])),
    melded: Object.fromEntries(s.seats.map((id) => [id, 0])), tricks: 0, summary: null, log: [] });
  s.round += 1;
}
function bidNext(s) {
  const n = s.seats.length;
  if (s.passed.length >= n - 1) { // koniec licytacji: musik dla wygranego
    s.turn = s.high;
    s.hands[turnId(s)].push(...s.musik);
    s.musikShown = true;
    s.stage = 'give';
    log(s, turnId(s), 'wygrywa licytację: ' + s.bid);
    return;
  }
  do s.turn = (s.turn + 1) % n; while (s.passed.includes(s.seats[s.turn]) || s.turn === s.high);
}
// karty, które wolno teraz położyć: do koloru z przebiciem, bez koloru atut (z przebiciem)
function tysiacLegal(s, id) {
  const hand = s.hands[id];
  if (!s.trick.length) return hand.slice();
  const lead = suit(s.trick[0].c);
  const top = (su) => Math.max(-1, ...s.trick.filter((p) => suit(p.c) === su).map((p) => tPower(p.c)));
  const follow = hand.filter((c) => suit(c) === lead);
  if (follow.length) {
    const trumped = lead !== s.trump && s.trick.some((p) => suit(p.c) === s.trump);
    const higher = follow.filter((c) => tPower(c) > top(lead));
    return !trumped && higher.length ? higher : follow;
  }
  const trumps = s.trump ? hand.filter((c) => suit(c) === s.trump) : [];
  if (!trumps.length) return hand.slice();
  const over = trumps.filter((c) => tPower(c) > top(s.trump));
  return over.length ? over : trumps;
}
function trickWinner(s) {
  const trumps = s.trick.filter((p) => suit(p.c) === s.trump);
  const lead = suit(s.trick[0].c);
  const pool = trumps.length ? trumps : s.trick.filter((p) => suit(p.c) === lead);
  return pool.sort((a, b) => tPower(b.c) - tPower(a.c))[0].id;
}
// meldunek: tylko wychodząc królem albo damą z pary, nie w pierwszej lewie
const canMeld = (s, id, c) => !s.trick.length && s.tricks > 0 && ['K', 'Q'].includes(rank(c)) && melds(s.hands[id]).includes(suit(c));

function tysiacScore(s) {
  const decl = s.seats[s.high];
  const rows = {};
  for (const id of s.seats) {
    const got = s.taken[id] + s.melded[id];
    const before = s.points[id];
    if (id === decl) s.points[id] += got >= s.bid ? s.bid : -s.bid;
    else if (!s.barrel || before < s.barrel) { // na beczce punkty zdobywa się tylko grając
      s.points[id] += Math.round(got / 10) * 10;
      if (s.barrel) s.points[id] = Math.min(s.points[id], s.barrel);
    }
    rows[id] = { got, diff: s.points[id] - before };
  }
  s.summary = { decl, bid: s.bid, made: s.taken[decl] + s.melded[decl] >= s.bid, rows };
  s.stage = 'point';
  if (s.points[decl] >= 1000) { s.over = true; s.winner = decl; }
}
function tysiacAction(s, id, isHost, m) {
  if (s.stage === 'point') {
    if (m.a === 'deal' && isHost) { s.dealer = (s.dealer + 1) % s.seats.length; tysiacDeal(s); }
    return null;
  }
  if (turnId(s) !== id) return null;
  const hand = s.hands[id];
  if (s.stage === 'bid') {
    if (m.a === 'bid') {
      const v = s.bid + 10;
      if (v > bidMax(hand)) return 'Powyżej 120 możesz licytować tylko z meldunkiem w ręce.';
      s.bid = v; s.high = s.turn;
      log(s, id, 'licytuje ' + v);
      bidNext(s);
    } else if (m.a === 'fold') {
      s.passed.push(id);
      log(s, id, 'pasuje');
      bidNext(s);
    }
  } else if (s.stage === 'give') {
    // po jednej karcie dla każdego przeciwnika
    if (m.a !== 'give') return null;
    if (!hand.includes(m.card) || !s.seats.includes(m.to) || m.to === id || s.given[m.to]) return null;
    remove(hand, [m.card]);
    s.hands[m.to].push(m.card);
    s.given[m.to] = m.card;
    if (Object.keys(s.given).length === s.seats.length - 1) s.stage = 'declare';
  } else if (s.stage === 'declare') {
    if (m.a !== 'declare') return null;
    const v = Number(m.v);
    if (!Number.isInteger(v) || v % 10 || v < s.bid || v > Math.max(s.bid, bidMax(hand))) return 'Takiej wartości nie możesz teraz zadeklarować.';
    s.bid = v; s.stage = 'play';
    log(s, id, 'gra za ' + v);
  } else if (s.stage === 'play') {
    if (m.a !== 'play') return null;
    const c = Array.isArray(m.cards) && m.cards.length === 1 ? m.cards[0] : null;
    if (!c || !tysiacLegal(s, id).includes(c)) return 'Tej karty nie można teraz zagrać.';
    if (m.meld) {
      if (!canMeld(s, id, c)) return 'Teraz nie można zameldować.';
      s.trump = suit(c);
      s.melded[id] += MELD[s.trump];
      log(s, id, 'melduje ' + MELD[s.trump]);
    }
    if (!s.trick.length) s.lastTrick = null;
    remove(hand, [c]);
    s.trick.push({ id, c });
    if (s.trick.length < s.seats.length) { s.turn = (s.turn + 1) % s.seats.length; return null; }
    const w = trickWinner(s);
    s.taken[w] += s.trick.reduce((n, p) => n + T_PTS[rank(p.c)], 0);
    s.lastTrick = { winner: w, cards: s.trick };
    s.trick = [];
    s.tricks += 1;
    s.turn = s.seats.indexOf(w);
    if (s.seats.every((p) => !s.hands[p].length)) tysiacScore(s);
  }
  return null;
}
// gospodarz pomija zawieszoną osobę: najprostszy dozwolony ruch
function tysiacSkip(s) {
  if (s.stage === 'point') return;
  const id = turnId(s);
  const low = () => tSort(s.hands[id]).sort((a, b) => tPower(a) - tPower(b));
  if (s.stage === 'bid') tysiacAction(s, id, false, { a: 'fold' });
  else if (s.stage === 'give') for (const to of s.seats.filter((p) => p !== id && !s.given[p])) tysiacAction(s, id, false, { a: 'give', to, card: low()[0] });
  else if (s.stage === 'declare') tysiacAction(s, id, false, { a: 'declare', v: s.bid });
  else tysiacAction(s, id, false, { a: 'play', cards: [low().find((c) => tysiacLegal(s, id).includes(c))] });
  log(s, null, 'Gospodarz pominął turę.');
}

// ---------- wejście ----------
function skip(s) {
  if (s.kind === 'tysiac') return tysiacSkip(s);
  if (s.kind === 'list') return listSkip(s);
  if (s.kind === 'kent') { if (s.stage === 'play') kentRefresh(s); return; }
  if (s.kind === 'duren') {
    if (openPairs(s).length) endBout(s, true);
    else if (s.table.length) endBout(s, false);
    else {
      const id = turnId(s);
      durenAction(s, id, { a: 'play', cards: [sortHand(s.hands[id])[0]] }, new Set());
    }
  } else if (s.kind === 'makao') {
    if (s.pendDraw) makaoAction(s, turnId(s), { a: 'take' });
    else if (s.pendSkip) makaoAction(s, turnId(s), { a: 'wait' });
    else makaoNext(s);
  }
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

// Zwraca komunikat błędu albo null. live = zbiór id połączonych graczy.
function action(s, id, isHost, m, live) {
  live = live || new Set(s.seats);
  if (s.over) return null;
  if (m.a === 'skip') { if (isHost) skip(s); return null; }
  if (!s.hands[id]) return null;
  if (s.kind === 'makao') return makaoAction(s, id, m);
  if (s.kind === 'pan') return panAction(s, id, m);
  if (s.kind === 'kent') return kentAction(s, id, isHost, m, live);
  if (s.kind === 'duren') return durenAction(s, id, m, live);
  if (s.kind === 'list') return listAction(s, id, isHost, m);
  if (s.kind === 'tysiac') return tysiacAction(s, id, isHost, m);
  if (s.kind === 'oszust') return oszustAction(s, id, m);
  return piotrusAction(s, id, m);
}

// Kto wygrał, a kto przegrał (do wyników wieczoru).
function result(s) {
  if (!s.over || s.seats.length < 2) return { win: [], lose: [] };
  if (s.winner) return { win: [s.winner], lose: [] };
  const lose = s.losers || (s.loser ? [s.loser] : []);
  return { win: lose.length ? s.seats.filter((id) => !lose.includes(id)) : [], lose };
}

function view(s, id, out) {
  const hand = s.hands[id] || [];
  const myTurn = !s.over && turnId(s) === id;
  Object.assign(out, {
    seats: s.seats, turnId: turnId(s), over: s.over, winner: s.winner, loser: s.loser, log: s.log,
    counts: Object.fromEntries(s.seats.map((p) => [p, s.hands[p].length])),
    hand: sortHand(hand),
  });
  if (s.kind === 'tysiac') {
    const declarer = s.seats[s.high];
    Object.assign(out, {
      turnId: s.stage === 'point' ? null : turnId(s), hand: tSort(hand), stage: s.stage, points: s.points, barrel: s.barrel, bid: s.bid, declarer, passed: s.passed,
      musik: s.musikShown ? s.musik : null, trump: s.trump, trick: s.trick, lastTrick: s.lastTrick, summary: s.summary,
      taken: s.taken, melded: s.melded, canBid: myTurn && s.stage === 'bid' && s.bid + 10 <= bidMax(hand),
      maxDeclare: myTurn && s.stage === 'declare' ? Math.max(s.bid, bidMax(hand)) : null,
      giveTo: myTurn && s.stage === 'give' ? s.seats.filter((p) => p !== id && !s.given[p]) : [],
      legal: myTurn && s.stage === 'play' ? tysiacLegal(s, id) : myTurn && s.stage === 'give' ? hand.slice() : [],
      meldable: myTurn && s.stage === 'play' ? hand.filter((c) => canMeld(s, id, c)) : [],
    });
  } else if (s.kind === 'makao') {
    Object.assign(out, {
      top: s.pile[s.pile.length - 1], deckN: s.deck.length, pendDraw: s.pendDraw, pendSkip: s.pendSkip,
      rules: s.rules, suit: s.suit, ask: s.ask && s.ask.rank, drew: myTurn ? s.drew : null, catchable: s.catchable,
      legal: myTurn ? hand.filter((c) => makaoLegal(s, c)) : [],
    });
  } else if (s.kind === 'pan') {
    const top = s.pile[s.pile.length - 1];
    Object.assign(out, {
      rules: s.rules, pile: s.pile.slice(-4), pileN: s.pile.length,
      legal: !myTurn ? [] : hand.filter((c) => (top ? value(c) >= value(top) : rank(c) === '9' && hand.includes('9H'))),
    });
  } else if (s.kind === 'oszust') {
    Object.assign(out, {
      claim: s.claim, near: s.claim ? near(s.claim) : [], holdMs: s.over ? 0 : oszustHold(s), pileN: s.pile.length, moves: s.moves, pendingWin: s.pendingWin, reveal: s.reveal,
      last: s.last && { id: s.last.id, n: s.last.cards.length },
    });
  } else if (s.kind === 'kent') {
    Object.assign(out, {
      turnId: null, hand: hand.slice(), stage: s.stage, teams: s.teams, letters: s.letters, table: s.table,
      passed: s.passed, reveal: s.reveal, losers: s.losers, four: hand.length ? fourOf(hand) : false,
    });
  } else if (s.kind === 'duren') {
    const legal = s.over || !s.hands[id] ? [] : durenLegal(s, id);
    const open = openPairs(s);
    const defending = isDefender(s, id) && open.length > 0;
    Object.assign(out, {
      trumpCard: s.trumpCard, deckN: s.deck.length, table: s.table, legal,
      attackerId: s.seats[s.attacker], defenderId: s.seats[s.defender], defending,
      beats: defending ? Object.fromEntries(legal.map((c) => [c, open.filter((p) => beats(s, p.a, c)).map((p) => p.a)])) : {},
      canPass: !s.over && hand.length > 0 && !isDefender(s, id) && s.table.length > 0 && !open.length && !s.passed.includes(id),
    });
  } else if (s.kind === 'list') {
    const turn = s.stage === 'play' && !s.over;
    Object.assign(out, {
      turnId: turn ? turnId(s) : null, stage: s.stage, round: s.round, points: s.points, need: s.need,
      deckN: s.deck.length, open: s.open, discards: s.discards, out: s.out, safe: s.safe, reveal: s.reveal,
      seen: s.seen[id] || null, why: s.why[id] || null, last: s.last,
      legal: turn && myTurn ? listLegal(hand) : [],
      targets: turn && myTurn ? Object.fromEntries(hand.map((c) => [c, listTargets(s, id, c)])) : {},
    });
  } else if (s.kind === 'piotrus') {
    const target = s.seats[nextWithCards(s, s.turn)];
    Object.assign(out, {
      targetId: target, targetN: s.hands[target].length,
      got: s.got && s.got.id === id ? s.got : null,
    });
  }
}

module.exports = { CARD_GAMES, start, action, view, result };

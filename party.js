'use strict';
// Gry rundowe z punktami: Na jednej fali, Milion ale…, Dokończ zdanie, Czółko, Państwa-miasta.
// Wspólny schemat: co rundę inna osoba jest „bohaterem” (hero), reszta odpowiada w tajemnicy.

const crypto = require('crypto');
const nuta = require('./nuta');
const SCALES = require('./data/fala.json');
const DEALS = require('./data/milion.json');
// Cards Against Humanity po polsku i po angielsku (CC BY-NC-SA 4.0), bez tłumaczenia w telefonie
const DECKS = { pl: require('./data/cah-pl.json'), en: require('./data/cah.json') };
const cardsOf = (s) => DECKS[s.deckName];
const CATS = require('./data/panstwa.json');
// Czółko korzysta z haseł do kalamburów (bez powtórek między kategoriami)
const LEVELS = require('./data/levels.json');
const levelOf = (w) => (LEVELS.easy.includes(w) ? 1 : LEVELS.hard.includes(w) ? 3 : 2);
const WORDS = [...new Map(require('./data/kalambury.json').flatMap((c) => c.w.map((word) => [word, { cat: c.cat, word, level: levelOf(word) }]))).values()];
const WORD_CATS = [...new Set(WORDS.map((w) => w.cat))];
const SPIN_MS = 3000; // bęben z literą w Państwach-miastach

const PARTY_GAMES = ['fala', 'milion', 'zdanie', 'czolko', 'panstwa', 'nuta'];
const LETTERS = [...'ABCDEFGHIJKLŁMNOPRSTUWZ'];
const COUNT_MS = 3000; // „3, 2, 1” przed Czółkiem
const GUESS_MS = 60000;
const LIMIT_MS = 120000; // Państwa-miasta: najdłuższa runda, nawet bez STOP
const STOP_MS = 10000; // tyle mają pozostali po pierwszym STOP
const ECHO_MS = 1200; // kiwnięcie i kliknięcie za to samo hasło liczą się raz
const GRACE_MS = 600; // zapas na dosłanie ostatnich liter
const HAND = 7;
const GOAL = 5; // tyle wygranych zdań kończy grę
const MAX = { fala: 16, milion: 16, zdanie: 10, czolko: 16, panstwa: 10, nuta: 16 };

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
// wspólna pula Czółka i Kalamburów; cat i level zawężają ('' / 0 = wszystko)
function drawWord(mem, cat, level) {
  const list = WORDS.filter((w) => (!cat || w.cat === cat) && (!level || w.level === level));
  return draw(mem, 'czolko:' + (cat || '') + (level || ''), list.length ? list : WORDS);
}
const gaps = (t) => Math.max(1, t.split('____').length - 1);

function start(kind, ids, mem, settings) {
  if (ids.length > MAX[kind]) return 'Ta gra jest dla najwyżej ' + MAX[kind] + ' osób.';
  const seats = shuffle(ids);
  const s = { kind, seats, mem, pl: settings.plOnly !== false, langs: {}, same: {}, mode: { milion: settings.milionMode, czolko: settings.remote ? 'reszta' : settings.czolkoMode, panstwa: settings.panstwaMode }[kind], endAt: null, heroIdx: -1, no: 0, total: null, over: false,
    pts: Object.fromEntries(seats.map((id) => [id, 0])) };
  if (kind === 'zdanie') {
    s.deckName = DECKS[settings.zdanieDeck] ? settings.zdanieDeck : 'pl'; s.deck = shuffle(cardsOf(s).odpowiedzi); s.discard = []; s.swapped = [];
    s.hands = Object.fromEntries(seats.map((id) => [id, []]));
  } else if (kind === 'panstwa') {
    s.total = [3, 5, 8].includes(settings.panstwaRounds) ? settings.panstwaRounds : 5;
    s.extra = (settings.panstwaCats || []).slice(0, 6);
  }
  else if (kind === 'nuta') { const err = nuta.setup(s, settings); if (err) return err; }
  else if (kind === 'fala' && settings.falaMode === 'teams' && seats.length >= 4) {
    // drużyny: miejsca na przemian, więc podpowiadają raz jedni, raz drudzy
    s.teams = Object.fromEntries(seats.map((id, i) => [id, i % 2 ? 'b' : 'a']));
    s.teamPts = { a: 0, b: 0 };
    s.total = Math.max(6, seats.length + (seats.length % 2));
  } else {
    s.each = kind !== 'czolko' && seats.length <= 4 ? 2 : 1;
    s.total = seats.length * s.each;
  }
  if (kind === 'czolko') {
    s.time = [30, 60, 90].includes(settings.czolkoTime) ? settings.czolkoTime * 1000 : GUESS_MS;
    s.cat = WORD_CATS.includes(settings.czolkoCat) ? settings.czolkoCat : '';
    s.level = [1, 2, 3].includes(settings.level) ? settings.level : 0;
  }
  nextRound(s);
  return s;
}
// ktoś doszedł w trakcie partii
function addSeat(s, id) {
  if (s.over || s.seats.includes(id) || s.seats.length >= MAX[s.kind]) return;
  s.seats.push(id);
  s.pts[id] = 0;
  if (s.teams) {
    const n = (t) => Object.values(s.teams).filter((x) => x === t).length;
    s.teams[id] = n('a') <= n('b') ? 'a' : 'b';
    s.pts[id] = s.teamPts[s.teams[id]];
  }
  if (s.each) s.total += s.each;
  if (s.kind === 'zdanie') { s.hands[id] = []; refill(s); }
  if (s.kind === 'nuta') nuta.join(s, id);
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
  } else if (s.kind === 'czolko') {
    s.words = []; s.word = drawWord(s.mem, s.cat, s.level); s.lastAt = 0; s.lastBy = null; s.tilt = false;
  } else if (s.kind === 'panstwa') {
    do s.letter = draw(s.mem, 'litera', LETTERS); while (s.letter === 'Ł' && !s.pl); // Ł tylko, gdy wszyscy grają po polsku
    s.cats = [...(CATS[s.mode] || CATS.klasyk), ...(s.extra || [])];
    s.texts = {}; s.fin = []; s.bad = {}; s.same = {}; s.ci = 0; s.endAt = Date.now() + SPIN_MS + LIMIT_MS + GRACE_MS;
  } else {
    s.text = draw(s.mem, 'zdania-' + s.deckName, cardsOf(s).zdania);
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
  if (s.teams) s.side = null;
  // bohaterem nie zostaje ktoś rozłączony, jeśli jest ktoś inny
  for (let k = 0; k < s.seats.length; k++) {
    s.heroIdx = (s.heroIdx + 1) % s.seats.length;
    if (!live || live.has(heroId(s))) break;
  }
  s.no += 1;
  Object.assign(s, { stage: s.kind === 'czolko' ? 'ready' : 'answer', ans: {}, gain: {}, entries: null, pick: null, endAt: null });
  if (s.kind === 'nuta') return nuta.newRound(s);
  if (s.kind === 'zdanie') refill(s);
  newCard(s);
}
function gainPts(s, id, n) { if (n) { s.gain[id] = n; s.pts[id] += n; } }

// drużynowa fala: nasi celują jedną wskazówką, przeciwnicy obstawiają stronę
function revealTeams(s) {
  const t = s.teams[heroId(s)]; const o = t === 'a' ? 'b' : 'a';
  const v = s.ans.team;
  const d = Math.abs(v - s.target);
  const n = d <= 4 ? 4 : d <= 11 ? 3 : d <= 18 ? 2 : 0;
  const bonus = n < 4 && s.side && (s.side === 1 ? s.target > v : s.target < v) ? 1 : 0;
  s.teamPts[t] += n; s.teamPts[o] += bonus;
  for (const id of s.seats) {
    const got = s.teams[id] === t ? n : bonus;
    if (got) s.gain[id] = got;
    s.pts[id] = s.teamPts[s.teams[id]];
  }
  s.stage = 'reveal';
  if (s.no >= s.total) s.over = true;
}
function reveal(s) {
  if (s.teams) return revealTeams(s);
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
    else if (s.seats.length <= 4) { // mała grupa: dochodzi losowa odpowiedź od nikogo
      if (s.deck.length < s.need) { s.deck = shuffle(s.deck.concat(s.discard)); s.discard = []; }
      const cards = s.deck.splice(-s.need);
      s.discard.push(...cards);
      s.entries = shuffle([...s.entries, { id: null, cards }]);
    }
    return;
  }
  s.stage = 'reveal';
  if (s.no >= s.total) s.over = true;
}
// ---------- Czółko ----------
function endGuessing(s) {
  // hasło przerwane przez zegar też trafia na listę, bo ktoś mógł zdążyć w ostatniej chwili
  if (s.endAt - Date.now() <= s.time) s.words.push({ word: s.word.word, ok: false, late: true });
  s.endAt = null;
  s.stage = 'reveal';
  gainPts(s, heroId(s), s.words.filter((w) => w.ok).length);
}
// poprawka po rundzie: pomyłkowe kiwnięcie albo kliknięcie
function fixWord(s, i) {
  const w = Number.isInteger(i) && s.words[i];
  if (!w) return;
  w.ok = !w.ok;
  const h = heroId(s); const n = s.words.filter((v) => v.ok).length;
  s.pts[h] += n - (s.gain[h] || 0);
  if (n) s.gain[h] = n; else delete s.gain[h];
}
function czolko(s, id, isHost, m, live) {
  const hero = heroId(s) === id;
  // kategorię można zmienić tuż przed rundą
  if (m.a === 'cat' && s.stage === 'ready' && (hero || isHost) && (m.v === '' || WORD_CATS.includes(m.v))) {
    s.cat = m.v; s.word = drawWord(s.mem, s.cat, s.level);
  } else if (m.a === 'go' && s.stage === 'ready' && hero) {
    s.stage = 'go'; s.tilt = m.tilt === true && s.mode !== 'reszta';
    s.endAt = Date.now() + COUNT_MS + s.time;
  } else if (m.a === 'word' && s.stage === 'go' && typeof m.ok === 'boolean') {
    // n chroni przed podwójnym zaliczeniem, gdy dwie osoby klikną naraz
    if (m.n !== s.words.length || s.endAt - Date.now() > s.time) return null;
    // zgadujący sam zalicza tylko kiwnięciem telefonu przy czole
    if (hero && m.ok && s.seats.length > 1 && s.mode === 'reszta') return null;
    if (s.lastBy && s.lastBy !== id && Date.now() - s.lastAt < ECHO_MS) return null;
    s.lastBy = id; s.lastAt = Date.now();
    s.words.push({ word: s.word.word, ok: m.ok });
    s.word = drawWord(s.mem, s.cat, s.level);
  } else if (m.a === 'end' && s.stage === 'go' && (hero || isHost)) endGuessing(s);
  else if (m.a === 'skip' && isHost) {
    if (s.stage === 'go') endGuessing(s);
    else if (s.stage === 'ready') { if (s.no >= s.total) s.over = true; else nextRound(s, live); }
  } else if (m.a === 'fix' && s.stage === 'reveal') fixWord(s, m.i);
  else if (m.a === 'next' && s.stage === 'reveal' && (isHost || hero)) {
    if (s.no >= s.total) s.over = true; else nextRound(s, live);
  }
  return null;
}

// ---------- Państwa-miasta ----------
const norm = (t) => String(t || '').toLowerCase().replace(/\s+/g, ' ').trim();
// „Świnia” pasuje do S, ale „Łódź” nie pasuje do L
const bare = (t) => norm(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N} ]+/gu, ' ').replace(/\s+/g, ' ').trim();
const firstLetter = (t) => bare(t).charAt(0).toUpperCase();
// klucz porównania: bez ogonków, kropek i myślników („Świnia” = „swinia.”)
const same = (t) => bare(t).replace(/ł/g, 'l').replace(/ß/g, 'ss');
const anyText = (s) => Object.values(s.texts).some((a) => a.some((t) => norm(t)));
function toCheck(s) { s.endAt = null; s.stage = 'check'; s.ci = 0; }
// odpowiedzi pogrupowane po treści, z punktami 15 / 10 / 5 / 0
function groups(s, i) {
  const by = new Map();
  for (const id of s.seats) {
    const text = (s.texts[id] || [])[i]; let k = same(text); const own = k;
    if (!k) continue;
    while (s.same[i + ':' + k]) k = s.same[i + ':' + k]; // to samo słowo w innym języku
    if (!by.has(k)) by.set(k, { key: k, text: text.trim(), ids: [], texts: [] });
    const g = by.get(k); g.ids.push(id);
    if (!g.texts.some((t) => same(t.text) === own)) g.texts.push({ text: text.trim(), lang: s.langs[id] || 'pl' });
  }
  const list = [...by.values()];
  for (const g of list) {
    g.votes = [...(s.bad[i + ':' + g.key] || [])];
    const judges = s.seats.length - g.ids.length;
    g.letter = firstLetter(g.text) === s.letter;
    g.ok = g.letter && !(judges > 0 && g.votes.length > judges / 2);
  }
  const good = list.filter((g) => g.ok).reduce((n, g) => n + g.ids.length, 0);
  for (const g of list) g.pts = !g.ok ? 0 : g.ids.length > 1 ? 5 : good === 1 && s.seats.length > 1 ? 15 : 10;
  return list;
}
function panstwa(s, id, isHost, m, live) {
  const i = m.i;
  const okCat = Number.isInteger(i) && i >= 0 && i < s.cats.length;
  if (m.a === 'draft' && s.stage === 'answer' && okCat && m.no === s.no && m.l === s.letter) {
    s.texts[id] = s.texts[id] || s.cats.map(() => '');
    s.texts[id][i] = String(m.v || '').slice(0, 40);
    s.langs[id] = m.lang || 'pl';
  } else if (m.a === 'stop' && s.stage === 'answer' && !s.fin.includes(id)) {
    const full = s.cats.every((_, k) => norm((s.texts[id] || [])[k]));
    if (!s.fin.length && !full) return 'STOP dopiero, gdy wypełnisz wszystkie pola.';
    s.fin.push(id);
    if (s.fin.length === 1) s.endAt = Math.min(s.endAt, Date.now() + STOP_MS + GRACE_MS);
    settle(s, live);
  } else if (m.a === 'bad' && s.stage === 'check' && okCat) {
    const g = groups(s, i).find((x) => x.key === m.key);
    if (!g || g.ids.includes(id)) return null;
    const k = i + ':' + g.key;
    s.bad[k] = g.votes.includes(id) ? g.votes.filter((x) => x !== id) : [...g.votes, id];
  } else if (m.a === 'same' && s.stage === 'check' && okCat) {
    const list = groups(s, i); const [g, h] = [m.k1, m.k2].map((k) => list.find((x) => x.key === k));
    // łączymy tylko odpowiedzi z różnych języków, obie na dobrą literę
    if (!g || !h || g === h || !g.letter || !h.letter || g.texts.some((t) => h.texts.some((u) => u.lang === t.lang))) return null;
    s.same[i + ':' + h.key] = g.key;
    s.bad[i + ':' + g.key] = [...new Set([...g.votes, ...h.votes])].filter((x) => !g.ids.includes(x) && !h.ids.includes(x));
  } else if (!isHost) return null;
  else if (m.a === 'next' && s.stage === 'check' && s.ci < s.cats.length - 1) s.ci += 1;
  else if (m.a === 'next' && s.stage === 'check') {
    for (const p of s.seats) gainPts(s, p, s.cats.reduce((n, _, k) => n + groups(s, k).filter((g) => g.ids.includes(p)).reduce((a, g) => a + g.pts, 0), 0));
    s.stage = 'reveal';
    if (s.no >= s.total) s.over = true;
  } else if (m.a === 'next' && s.stage === 'reveal') nextRound(s, live);
  else if (m.a === 'reroll' && s.stage === 'answer' && !s.fin.length && !anyText(s)) newCard(s);
  else if (m.a === 'skip' && s.stage === 'answer') toCheck(s);
  return null;
}
// minął czas etapu
function expire(s) {
  if (s.over || !s.endAt) return;
  if (s.kind === 'czolko' && s.stage === 'go') endGuessing(s);
  else if (s.kind === 'panstwa' && s.stage === 'answer') toCheck(s);
  else s.endAt = null;
}

// czy gra czeka na ruch tej osoby
function awaits(s, id) {
  if (s.over || !s.seats.includes(id)) return false;
  if (s.kind === 'nuta') return s.stage === 'answer' && s.ans[id] === undefined;
  if (s.kind === 'czolko') return s.stage === 'ready' && heroId(s) === id;
  if (s.kind === 'panstwa') return s.stage === 'answer' && !s.fin.includes(id);
  if (s.stage === 'judge') return heroId(s) === id;
  if (s.teams) return (s.stage === 'answer' && s.teams[id] === s.teams[heroId(s)] && s.ans.team === undefined) || (s.stage === 'side' && s.teams[id] !== s.teams[heroId(s)]);
  return s.stage === 'answer' && answering(s).includes(id) && s.ans[id] === undefined;
}
// czy wszyscy połączeni już odpowiedzieli
function settle(s, live) {
  if (s.kind === 'nuta') return nuta.settle(s, live);
  if (s.teams) {
    // nikt od przeciwników nie jest połączony: nie ma kto obstawiać
    if (s.stage === 'side' && !s.seats.some((id) => s.teams[id] !== s.teams[heroId(s)] && live.has(id))) reveal(s);
    return;
  }
  if (s.kind === 'czolko') return;
  if (s.kind === 'panstwa') {
    if (s.stage === 'answer' && s.fin.length && s.seats.every((id) => s.fin.includes(id) || !live.has(id))) toCheck(s);
    return;
  }
  if (s.over || s.stage !== 'answer' || !Object.keys(s.ans).length) return;
  // w „Milionie” bez odpowiedzi bohatera nie ma czego sprawdzać; wtedy gospodarz pomija rundę
  if (s.kind === 'milion' && s.ans[heroId(s)] === undefined) return;
  if (answering(s).every((id) => s.ans[id] !== undefined || !live.has(id))) reveal(s);
}

function action(s, id, isHost, m, live) {
  if (s.over || !s.seats.includes(id)) return null;
  if (s.kind === 'czolko') return czolko(s, id, isHost, m, live);
  if (s.kind === 'panstwa') return panstwa(s, id, isHost, m, live);
  if (s.kind === 'nuta') return nuta.action(s, id, isHost, m, live, () => nextRound(s, live));
  const hero = heroId(s) === id;
  if (s.teams && ['ans', 'side', 'skip'].includes(m.a)) {
    const mate = s.teams[id] === s.teams[heroId(s)];
    if (m.a === 'ans' && s.stage === 'answer' && mate && !hero && Number.isInteger(m.v) && m.v >= 0 && m.v <= 100) {
      s.ans.team = m.v; s.stage = 'side'; settle(s, live);
    } else if (m.a === 'side' && s.stage === 'side' && !mate && (m.v === 1 || m.v === -1)) { s.side = m.v; reveal(s); }
    else if (m.a === 'skip' && isHost) {
      if (s.stage === 'side') reveal(s); else if (s.no >= s.total) s.over = true; else nextRound(s, live);
    }
    return null;
  }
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
    if (who) gainPts(s, who, 1);
    s.stage = 'reveal';
    if (who && s.pts[who] >= GOAL) s.over = true;
  }
  return null;
}

function result(s) {
  if (s.winners && s.winners.length && s.seats.length > 1) return { win: s.winners, lose: [] };
  const top = Math.max(...Object.values(s.pts));
  if (!s.over || s.seats.length < 2 || top <= 0) return { win: [], lose: [] };
  return { win: s.seats.filter((id) => s.pts[id] === top), lose: [] };
}

function view(s, me, out) {
  if (s.kind === 'nuta') return nuta.view(s, me, out, result(s).win);
  if (s.kind === 'czolko' || s.kind === 'panstwa') return viewTimed(s, me, out);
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
    if (s.teams) {
      const mate = s.teams[me] === s.teams[heroId(s)];
      Object.assign(out, { teams: s.teams, teamPts: s.teamPts, side: s.side,
        answers: inGame && ((s.stage === 'answer' && mate && !hero) || (s.stage === 'side' && !mate)),
        aim: s.ans.team === undefined || (s.stage !== 'side' && !shown) ? null : s.ans.team,
        todo: inGame && !s.over && ((s.stage === 'answer' && mate) || (s.stage === 'side' && !mate)) });
      if (shown) out.all = {};
    }
  } else if (s.kind === 'milion') {
    out.type = s.type; out.text = s.text;
    if (shown) out.all = s.ans;
  } else {
    out.text = s.text;
    out.raw = true; // oficjalne karty: telefon ich nie tłumaczy
    out.hand = s.hands[me] || [];
    out.canSwap = !s.swapped.includes(me) && !s.ans[me] && s.stage === 'answer';
    // autorzy odpowiedzi są tajni aż do wyboru
    if (s.entries) out.entries = s.entries.map((e) => (shown ? e : { cards: e.cards }));
    out.pick = s.pick;
  }
}

function viewTimed(s, me, out) {
  const inGame = s.seats.includes(me);
  Object.assign(out, { seats: s.seats, stage: s.stage, no: s.no, total: s.total, pts: s.pts, gain: s.stage === 'reveal' ? s.gain : {},
    over: s.over, win: s.over ? result(s).win : [], inGame, mode: s.mode, done: [] });
  if (s.kind === 'czolko') {
    const hero = heroId(s) === me;
    out.heroId = heroId(s);
    out.words = s.words; out.tilt = s.tilt; out.time = s.time;
    if (s.stage === 'ready') { out.pickCat = s.cat; out.allCats = WORD_CATS; }
    if (s.endAt) out.leftMs = s.endAt - Date.now();
    if (s.stage === 'go') { out.cat = s.word.cat; if (me !== 'tv' && (!hero || s.mode !== 'reszta' || s.seats.length === 1)) out.word = s.word.word; }
    out.todo = !s.over && s.stage === 'ready' && hero;
    return;
  }
  out.heroId = null;
  Object.assign(out, { letter: s.letter, cats: s.cats, ci: s.ci, done: s.fin, mine: s.texts[me] || [] });
  if (s.endAt) out.leftMs = s.endAt - Date.now() - GRACE_MS;
  out.canReroll = s.stage === 'answer' && !s.fin.length && !anyText(s);
  out.todo = inGame && !s.over && s.stage === 'answer' && !s.fin.includes(me);
  if (s.stage !== 'answer') out.table = s.cats.map((_, i) => groups(s, i));
}

module.exports = { PARTY_GAMES, WORD_CATS, drawWord, start, action, view, result, settle, addSeat, expire, awaits };

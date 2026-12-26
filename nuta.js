'use strict';
// Co to leci?: 10 sekund losowego fragmentu znanej piosenki i pytanie o rok, wykonawcę albo tytuł.
// Piosenki i lata są w data/piosenki.json, dźwięk (30-sekundowe zapowiedzi) na bieżąco z Deezera.
// Stan jest taki jak w innych grach rundowych (party.js), tylko bez „bohatera”: odpowiadają wszyscy.

const crypto = require('crypto');
const SONGS = require('./data/piosenki.json');

const CLIP = 10; // tyle sekund słychać
const PREVIEW = 29; // zapowiedź trwa ok. 30 s, zostawiamy zapas na końcu
const ROUNDS = 10;
const TRIES = 6; // tyle piosenek próbujemy, zanim powiemy, że się nie da
const TYPES = { lata: ['rok', 'zakres', 'dekada', 'przed', 'starsza'], kto: ['wykonawca', 'tytul'] };
TYPES.mix = [...TYPES.lata, ...TYPES.kto];
// Bingo jak w Hitsterze: każdy ma planszę 5×5 w pięciu kolorach, koło losuje kolor (czyli pytanie),
// a za dobrą odpowiedź zakreśla się pole w tym kolorze. Wygrywa pierwsza linia z pięciu.
// Pierwszy kolor to pytanie 50/50, raz takie, raz takie.
const COLORS = [{ types: ['przed', 'przed', 'starsza'] }, { types: ['przod'] }, { types: ['zakres'] }, { types: ['wykonawca'] }, { types: ['tytul'] }];
const AHEAD = 4; // „rok +4”: piosenka wyszła w podanym roku albo do 4 lat później
// „przed czy po”: taki rok, żeby z wybranych piosenek mniej więcej połowa była wcześniej
function pivot(songs) {
  const share = (y) => Math.abs(songs.filter((x) => x[2] < y).length / songs.length - 0.5);
  const years = [...new Set(songs.map((x) => x[2]))];
  const best = Math.min(...years.map(share));
  return pick(years.filter((y) => share(y) <= Math.max(best, 0.1)));
}
const LINES = [];
for (let i = 0; i < 5; i++) LINES.push([0, 1, 2, 3, 4].map((k) => i * 5 + k), [0, 1, 2, 3, 4].map((k) => k * 5 + i));
LINES.push([0, 6, 12, 18, 24], [4, 8, 12, 16, 20]);
const hasLine = (marks) => LINES.some((l) => l.every((i) => marks[i]));
function newBoard() {
  const cells = Array.from({ length: 25 }, (_, i) => i % 5);
  for (let i = 24; i > 0; i--) { const j = crypto.randomInt(i + 1); [cells[i], cells[j]] = [cells[j], cells[i]]; }
  return cells;
}
function join(s, id) {
  if (s.mode === 'bingo') { s.boards[id] = newBoard(); s.marks[id] = Array(25).fill(false); }
}
// wolne pole w kolorze, najlepiej w linii, w której jest już najwięcej zakreślonych
function bestCell(s, id) {
  const m = s.marks[id];
  const worth = (i) => Math.max(...LINES.filter((l) => l.includes(i)).map((l) => l.filter((k) => m[k]).length));
  return s.boards[id].map((c, i) => i).filter((i) => s.boards[id][i] === s.color && !m[i]).sort((a, b) => worth(b) - worth(a))[0];
}
function place(s, id, i) { // zakreślone w tej rundzie pole można przestawić, dopóki nie ma następnej
  const old = s.placed[id];
  if (old !== undefined) { s.marks[id][old] = false; delete s.placed[id]; }
  if (i !== undefined) { s.marks[id][i] = true; s.placed[id] = i; }
  s.pts[id] = s.marks[id].filter(Boolean).length;
}

// kategorie, które można łączyć: skąd, z jakich lat, jaki styl
const POOLS = { swiat: SONGS.swiat, pl: SONGS.pl, mix: [...SONGS.swiat, ...SONGS.pl], bajki: SONGS.bajki, seriale: SONGS.seriale, tiktok: SONGS.tiktok };
const ERAS = { mix: [0, 9999], stare: [0, 1989], srednie: [1990, 2009], nowe: [2010, 9999] };
const STYLES = ['mix', 'rock', 'taniec', 'pop'];
function songsFor(o) {
  const [from, to] = ERAS[o.nutaEra] || ERAS.mix;
  return (POOLS[o.nutaPool] || POOLS.mix).filter((x) => x[2] >= from && x[2] <= to && (!STYLES.includes(o.nutaStyle) || o.nutaStyle === 'mix' || x[3] === o.nutaStyle));
}
const THIS_YEAR = () => new Date().getFullYear();
const pick = (list) => list[crypto.randomInt(list.length)];

// ---------- porównywanie wpisanych nazw ----------
const plain = (t) => String(t || '').toLowerCase().replace(/ł/g, 'l').replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/&/g, ' and ').replace(/['’`.]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const noBrackets = (t) => String(t).replace(/\([^)]*\)|\[[^\]]*\]/g, ' ');
const tidy = (t) => plain(t).replace(/^(the|a) /, '').replace(/ (and|i|und) /g, ' ').replace(/ /g, '');
function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}
// jedna literówka od 5 liter, dwie od 9
const near = (a, b) => !!a && (a === b || distance(a, b) <= (b.length >= 9 ? 2 : b.length >= 5 ? 1 : 0));
function sameText(type, said, song) {
  const got = tidy(said);
  if (type === 'tytul') return [song.title, noBrackets(song.title)].some((t) => near(got, tidy(t)));
  const words = plain(song.artist).split(' '); const last = words[words.length - 1];
  // samo nazwisko też wystarczy
  return near(got, tidy(song.artist)) || (words.length === 2 && last.length >= 5 && near(got, last));
}

// ---------- Deezer ----------
const OTHER = /\b(live|karaoke|remix|cover|tribute|instrumental|acoustic|sped|slowed|medley|mix|na zywo|koncert)\b/;
function choose(list, song) { // właściwe nagranie, a nie cover czy koncert
  const artist = tidy(song.artist); const title = tidy(noBrackets(song.title));
  const ok = (Array.isArray(list) ? list : []).filter((t) => t && /^https:\/\//.test(t.preview || '') && t.artist && tidy(t.artist.name) === artist
    && (tidy(noBrackets(t.title)) === title || tidy(t.title_short) === title || tidy(noBrackets(t.title)).startsWith(title)));
  return ok.find((t) => !OTHER.test(plain(t.title)) && !OTHER.test(plain(t.album && t.album.title))) || ok.find((t) => !OTHER.test(plain(t.title))) || null;
}
// Deezer odrzuca serwery Rendera (403), więc pyta go telefon gospodarza (public/nutaui.js), a my wybieramy z tego nagranie.
// Adresy z telefonu przyjmujemy tylko z serwerów Deezera.
const from = (u, host) => { try { const x = new URL(u); return x.protocol === 'https:' && (x.hostname === host || x.hostname.endsWith('.' + host)) ? x.href : null; } catch (e) { return null; } };
function hitOf(list, song) {
  const t = choose((Array.isArray(list) ? list : []).filter((x) => x && from(x.preview, 'dzcdn.net')), song);
  return t && { url: from(t.preview, 'dzcdn.net'), cover: from(t.album && t.album.cover_medium, 'dzcdn.net'), link: from(t.link, 'deezer.com') };
}

// ---------- przebieg ----------
function draw(mem, list) { // bez powtórek przez cały wieczór, także po zmianie kategorii
  const used = mem.nuta = mem.nuta || new Set();
  let left = list.filter((x) => !used.has(x));
  if (!left.length) { list.forEach((x) => used.delete(x)); left = list; }
  const x = pick(left); used.add(x);
  return x;
}
function setup(s, settings) {
  s.mode = settings.nutaMode === 'bingo' || TYPES[settings.nutaMode] ? settings.nutaMode : 'mix';
  s.total = s.mode === 'bingo' ? null : ROUNDS; // bingo trwa, aż ktoś ułoży linię
  if (s.mode === 'bingo') {
    s.colors = []; s.boards = {}; s.marks = {}; s.winners = [];
    s.seats.forEach((id) => join(s, id));
  }
  s.songs = songsFor(settings);
  if (s.songs.length < ROUNDS) return `W tym zestawie jest za mało piosenek: ${s.songs.length}. Zmień lata albo styl.`;
  s.remote = !!settings.remote;
  s.bag = [];
  return null;
}
function newRound(s) {
  let type;
  if (s.mode === 'bingo') { // kolory z worka, po dwa każdego, żeby żaden nie wypadał za często ani za rzadko
    if (!s.colors.length) s.colors = COLORS.flatMap((c, i) => [i, i]);
    s.color = s.colors.splice(crypto.randomInt(s.colors.length), 1)[0]; s.placed = {}; type = pick(COLORS[s.color].types);
  }
  else {
    if (!s.bag.length) s.bag = TYPES[s.mode].slice();
    type = s.bag.splice(crypto.randomInt(s.bag.length), 1)[0];
  }
  Object.assign(s, { stage: 'load', q: { type }, song: null, audio: null, thanYear: null, played: false, misses: 0, down: 0, offline: false });
  const pre = s.pre; s.pre = null;
  if (pre && pre.hit) { s.find = null; return ready(s, pre.song, pre.hit); } // piosenka znaleziona w tle
  if (!(pre && s.find)) look(s); // szukanie w tle jeszcze trwa: czekamy na nie
}
// następnej piosenki szukamy już w czasie oglądania wyników
function prefetch(s) {
  if (s.over || (s.mode !== 'bingo' && s.no >= s.total)) return;
  s.misses = 0; s.down = 0; s.pre = {}; look(s);
}
function nextSong(s) {
  const [artist, title, year] = draw(s.mem, s.songs);
  return { artist, title, year };
}
function ready(s, song, hit) {
  s.song = { ...song, cover: hit.cover, link: hit.link };
  const at = crypto.randomInt(PREVIEW - CLIP + 1);
  s.audio = { url: hit.url, from: at, to: at + CLIP };
  const q = { type: s.q.type };
  if (q.type === 'zakres') q.range = pick([2, 3, 5]);
  if (q.type === 'przed') { // rok graniczny blisko, ale nie zawsze po tej samej stronie
    const d = 1 + crypto.randomInt(8); const min = song.year - d + 1;
    q.year = crypto.randomInt(2) && song.year + d <= THIS_YEAR() ? song.year + d : min;
  }
  if (s.mode === 'bingo') {
    if (q.type === 'zakres') q.range = 2;
    if (q.type === 'przed') q.year = pivot(s.songs);
  }
  if (q.type === 'starsza') {
    const other = (gap) => s.songs.filter((x) => { const n = Math.abs(x[2] - song.year); return n >= 1 && n <= gap; });
    const [artist, title, year] = pick([12, 100].map(other).find((l) => l.length) || POOLS.mix.filter((x) => x[2] !== song.year));
    q.than = { artist, title }; s.thanYear = year;
  }
  s.q = q; s.stage = 'answer';
}
function look(s) { s.find = { ...nextSong(s), n: (s.finds = (s.finds || 0) + 1) }; }
// odpowiedź telefonu gospodarza na pytanie numer n
function found(s, m) {
  if (!s.find || m.n !== s.find.n) return;
  const { n, ...song } = s.find; const hit = m.list ? hitOf(m.list, song) : null;
  if (s.stage === 'reveal') { // szukanie w tle: nieudane zostawiamy na zwykłą rundę
    s.find = null; s.pre = hit ? { song, hit } : null;
    return;
  }
  if (hit) { s.find = null; return ready(s, song, hit); }
  if (m.list) s.misses += 1; else s.down += 1;
  if (s.misses >= TRIES || s.down >= 2) { s.find = null; s.stage = 'fail'; s.offline = s.down > 0; } else look(s);
}

const isText = (type) => type === 'wykonawca' || type === 'tytul';
function truth(s) {
  const y = s.song.year;
  return { rok: y, zakres: y, dekada: Math.floor(y / 10) * 10, przed: y < s.q.year ? 0 : 1, starsza: y < s.thanYear ? 0 : 1 }[s.q.type];
}
function score(s, v) {
  const { type } = s.q;
  if (isText(type)) return sameText(type, v, s.song) ? 2 : 0;
  if (type === 'przod') return s.song.year >= v && s.song.year - v <= AHEAD ? 1 : 0;
  const d = Math.abs(v - truth(s));
  if (type === 'rok') return d === 0 ? 4 : d === 1 ? 2 : 0;
  if (type === 'zakres') return d === 0 ? 3 : d <= s.q.range ? 2 : 0;
  return d === 0 ? (type === 'dekada' ? 2 : 1) : 0;
}
function valid(s, v) {
  const { type } = s.q;
  if (isText(type)) return typeof v === 'string' && v.trim() ? v.replace(/\s+/g, ' ').trim().slice(0, 60) : null;
  if (!Number.isInteger(v)) return null;
  if (type === 'przed' || type === 'starsza') return v === 0 || v === 1 ? v : null;
  if (type === 'dekada') return v % 10 === 0 && v >= 1950 && v <= THIS_YEAR() ? v : null;
  return v >= 1900 && v <= THIS_YEAR() ? v : null;
}
function setPts(s, id, n) {
  if (s.mode === 'bingo') {
    place(s, id, n ? bestCell(s, id) : undefined);
    if (n) s.gain[id] = 1; else delete s.gain[id];
    return;
  }
  s.pts[id] += n - (s.gain[id] || 0);
  if (n) s.gain[id] = n; else delete s.gain[id];
}
function reveal(s) {
  for (const [id, v] of Object.entries(s.ans)) setPts(s, id, score(s, v));
  s.stage = 'reveal';
  prefetch(s);
}
function settle(s, live) {
  if (s.over || s.stage !== 'answer' || !Object.keys(s.ans).length) return;
  if (s.seats.every((id) => s.ans[id] !== undefined || !live.has(id))) reveal(s);
}
// next: funkcja z party.js zaczynająca kolejną rundę
function action(s, id, isHost, m, live, next) {
  const answer = s.stage === 'answer';
  if (m.a === 'played' && answer && (isHost || s.remote)) s.played = true;
  else if (m.a === 'ans' && answer && s.played) {
    const v = valid(s, m.v);
    if (v === null) return isText(s.q.type) ? 'Wpisz odpowiedź.' : 'Wpisz rok, np. 1987.';
    s.ans[id] = v;
    settle(s, live);
  } else if (m.a === 'undo' && answer) delete s.ans[id];
  else if (m.a === 'mark' && s.mode === 'bingo' && s.stage === 'reveal' && !s.over && s.gain[id]) {
    if (s.boards[id][m.i] === s.color && (!s.marks[id][m.i] || s.placed[id] === m.i)) place(s, id, m.i);
  } else if (!isHost) return null;
  else if (m.a === 'found' && (s.stage === 'load' || s.stage === 'reveal')) found(s, m);
  else if (m.a === 'retry' && s.stage === 'fail') { Object.assign(s, { stage: 'load', misses: 0, down: 0, offline: false }); look(s); }
  else if (m.a === 'reroll' && answer && !Object.keys(s.ans).length) {
    if (s.mode === 'bingo') { Object.assign(s, { stage: 'load', q: { type: s.q.type }, song: null, audio: null, played: false, misses: 0, down: 0 }); look(s); } // kolor zostaje
    else { s.bag.push(s.q.type); newRound(s); }
  } // zły fragment albo cisza
  else if (m.a === 'skip' && answer) reveal(s);
  else if (m.a === 'skip' && s.stage === 'fail') { s.stage = 'reveal'; s.over = true; }
  else if (m.a === 'fix' && s.stage === 'reveal' && isText(s.q.type) && s.ans[m.id] !== undefined) setPts(s, m.id, s.gain[m.id] ? 0 : 2);
  else if (m.a === 'next' && s.stage === 'reveal') {
    if (s.mode === 'bingo') s.winners = s.seats.filter((x) => hasLine(s.marks[x]));
    if (s.mode === 'bingo' ? s.winners.length : s.no >= s.total) s.over = true; else next();
  }
  return null;
}
function view(s, me, out, win) {
  const shown = s.stage === 'reveal'; const inGame = s.seats.includes(me);
  Object.assign(out, { heroId: null, seats: s.seats, stage: s.stage, no: s.no, total: s.total, pts: s.pts, gain: shown ? s.gain : {}, over: s.over, win: s.over ? win : [],
    done: Object.keys(s.ans), mine: s.ans[me] === undefined ? null : s.ans[me], inGame, q: s.q, played: s.played, offline: s.offline, remote: s.remote, clip: CLIP,
    canReroll: s.stage === 'answer' && !Object.keys(s.ans).length,
    todo: false }); // bez dzwonka „twoja kolej”, bo zagłuszałby piosenkę
  if (s.mode === 'bingo') {
    out.bingo = { color: s.color, board: s.boards[me] || null, marks: s.marks[me] || null, placed: shown && s.placed[me] !== undefined ? s.placed[me] : null,
      lines: s.seats.filter((id) => hasLine(s.marks[id])) };
  }
  if (shown) { out.song = s.song; out.all = s.ans; if (s.thanYear && s.q.type === 'starsza') out.thanYear = s.thanYear; }
}

module.exports = { setup, newRound, settle, action, view, score, choose, sameText, songsFor, SONGS, TYPES, POOLS, ERAS, STYLES, COLORS, pivot, join, hasLine };

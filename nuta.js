'use strict';
// Co to leci?: 10 sekund losowego fragmentu znanej piosenki i pytanie o rok, wykonawcę albo tytuł.
// Piosenki i lata są w data/piosenki.json, dźwięk (30-sekundowe zapowiedzi) daje na bieżąco Deezer.
// Stan jest taki jak w innych grach rundowych (party.js), tylko bez „bohatera”: odpowiadają wszyscy.

const crypto = require('crypto');
const SONGS = require('./data/piosenki.json');

const API = () => process.env.DEEZER_URL || 'https://api.deezer.com';
const CLIP = 10; // tyle sekund słychać
const PREVIEW = 29; // zapowiedź trwa ok. 30 s, zostawiamy zapas na końcu
const ROUNDS = 10;
const TRIES = 6; // tyle piosenek próbujemy, zanim powiemy, że się nie da
const TYPES = { lata: ['rok', 'zakres', 'dekada', 'przed', 'starsza'], kto: ['wykonawca', 'tytul'] };
TYPES.mix = [...TYPES.lata, ...TYPES.kto];
// kategorie, które można łączyć: skąd, z jakich lat, jaki styl
const POOLS = { swiat: SONGS.swiat, pl: SONGS.pl, mix: [...SONGS.swiat, ...SONGS.pl] };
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
async function find(song) {
  const word = (t) => t.replace(/"/g, ' ');
  const q = `artist:"${word(song.artist)}" track:"${word(noBrackets(song.title)).trim()}"`;
  const r = await fetch(`${API()}/search?limit=25&q=${encodeURIComponent(q)}`, { signal: AbortSignal.timeout(6000) });
  if (!r.ok) throw new Error('Deezer ' + r.status);
  const j = await r.json();
  if (j.error) throw new Error('Deezer: ' + j.error.message);
  const t = choose(j.data, song);
  if (!t) return null;
  const web = (u) => (/^https:\/\//.test(u || '') ? u : null);
  return { url: t.preview, cover: web(t.album && t.album.cover_medium), link: web(t.link) };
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
  s.total = ROUNDS;
  s.mode = TYPES[settings.nutaMode] ? settings.nutaMode : 'mix';
  s.songs = songsFor(settings);
  if (s.songs.length < ROUNDS) return `W tym zestawie jest za mało piosenek: ${s.songs.length}. Zmień lata albo styl.`;
  s.remote = !!settings.remote;
  s.bag = [];
  return null;
}
function newRound(s) {
  if (!s.bag.length) s.bag = TYPES[s.mode].slice();
  Object.assign(s, { stage: 'load', q: { type: s.bag.splice(crypto.randomInt(s.bag.length), 1)[0] }, song: null, audio: null, thanYear: null, played: false });
}
function nextSong(s) {
  const [artist, title, year] = draw(s.mem, s.songs);
  return { artist, title, year };
}
function ready(s, song, hit) {
  s.song = { ...song, cover: hit.cover, link: hit.link };
  const from = crypto.randomInt(PREVIEW - CLIP + 1);
  s.audio = { url: hit.url, from, to: from + CLIP };
  const q = { type: s.q.type };
  if (q.type === 'zakres') q.range = pick([2, 3, 5]);
  if (q.type === 'przed') { // rok graniczny blisko, ale nie zawsze po tej samej stronie
    const d = 1 + crypto.randomInt(8); const min = song.year - d + 1;
    q.year = crypto.randomInt(2) && song.year + d <= THIS_YEAR() ? song.year + d : min;
  }
  if (q.type === 'starsza') {
    const other = (gap) => s.songs.filter((x) => { const n = Math.abs(x[2] - song.year); return n >= 1 && n <= gap; });
    const [artist, title, year] = pick([12, 100].map(other).find((l) => l.length) || POOLS.mix.filter((x) => x[2] !== song.year));
    q.than = { artist, title }; s.thanYear = year;
  }
  s.q = q; s.stage = 'answer';
}
// Szuka piosenki, do której Deezer ma zapowiedź. alive() mówi, czy ta runda jeszcze trwa.
async function load(s, alive) {
  if (s.stage !== 'load' || s.loading) return false;
  s.loading = true;
  let down = 0;
  try {
    for (let k = 0; k < TRIES && down < 2; k++) {
      const song = nextSong(s); let hit = null;
      try { hit = await find(song); } catch (e) { down += 1; console.error('nuta:', e.message); }
      if (!alive()) return false;
      if (hit) { ready(s, song, hit); return true; }
    }
    s.stage = 'fail';
    return true;
  } finally { s.loading = false; }
}

const isText = (type) => type === 'wykonawca' || type === 'tytul';
function truth(s) {
  const y = s.song.year;
  return { rok: y, zakres: y, dekada: Math.floor(y / 10) * 10, przed: y < s.q.year ? 0 : 1, starsza: y < s.thanYear ? 0 : 1 }[s.q.type];
}
function score(s, v) {
  const { type } = s.q;
  if (isText(type)) return sameText(type, v, s.song) ? 2 : 0;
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
  s.pts[id] += n - (s.gain[id] || 0);
  if (n) s.gain[id] = n; else delete s.gain[id];
}
function reveal(s) {
  for (const [id, v] of Object.entries(s.ans)) setPts(s, id, score(s, v));
  s.stage = 'reveal';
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
  else if (!isHost) return null;
  else if (m.a === 'retry' && s.stage === 'fail') s.stage = 'load';
  else if (m.a === 'reroll' && answer && !Object.keys(s.ans).length) { s.bag.push(s.q.type); newRound(s); } // zły fragment albo cisza
  else if (m.a === 'skip' && answer) reveal(s);
  else if (m.a === 'skip' && s.stage === 'fail') { s.stage = 'reveal'; s.over = true; }
  else if (m.a === 'fix' && s.stage === 'reveal' && isText(s.q.type) && s.ans[m.id] !== undefined) setPts(s, m.id, s.gain[m.id] ? 0 : 2);
  else if (m.a === 'next' && s.stage === 'reveal') { if (s.no >= s.total) s.over = true; else next(); }
  return null;
}
function view(s, me, out, win) {
  const shown = s.stage === 'reveal'; const inGame = s.seats.includes(me);
  Object.assign(out, { heroId: null, seats: s.seats, stage: s.stage, no: s.no, total: s.total, pts: s.pts, gain: shown ? s.gain : {}, over: s.over, win: s.over ? win : [],
    done: Object.keys(s.ans), mine: s.ans[me] === undefined ? null : s.ans[me], inGame, q: s.q, played: s.played, remote: s.remote, clip: CLIP,
    canReroll: s.stage === 'answer' && !Object.keys(s.ans).length,
    todo: false }); // bez dzwonka „twoja kolej”, bo zagłuszałby piosenkę
  if (shown) { out.song = s.song; out.all = s.ans; if (s.thanYear && s.q.type === 'starsza') out.thanYear = s.thanYear; }
}

module.exports = { setup, newRound, load, ready, settle, action, view, score, choose, sameText, songsFor, SONGS, TYPES, POOLS, ERAS, STYLES };

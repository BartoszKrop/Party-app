'use strict';
// Party-app: serwer gier imprezowych (Impostor pytania / Impostor slowa).
// Jedyna zaleznosc: ws. Stan pokoi trzymany w pamieci.

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const zlib = require('zlib');
const { WebSocketServer } = require('ws');

const cards = require('./cards');
const party = require('./party');
const nuta = require('./nuta');
const bots = require('./bots');

const PORT = process.env.PORT || 3000;
const QUESTIONS = require('./data/questions.json');
const WORDS = require('./data/words.json');
const RIDDLES = require('./data/riddles.json');
const RANKINGS = require('./data/rankings.json');
const AGENT_WORDS = require('./data/agenci.json');
const AGENT_EMOJI = require('./data/emoji.json');
// w tych grach każdy ma tajne karty, więc druga osoba na tym samym telefonie nie gra
const NOSHARE = new Set(['pytania', 'slowa', 'wilkolak', 'stol', 'zdanie', ...cards.CARD_GAMES]);
const sha = (t) => crypto.createHash('sha256').update(String(t)).digest('hex');

// Treści po angielsku i niemiecku: { polski tekst: [en, de] }, osobno dla każdej gry, bo „zamek” znaczy różne rzeczy.
const TR = {};
for (const [kind, file] of Object.entries({ pytania: 'questions', slowa: 'words', czarne: 'riddles', ranking: 'rankings', kalambury: 'kalambury', czolko: 'kalambury', agenci: 'agenci', fala: 'fala', milion: 'milion', panstwa: 'panstwa' })) TR[kind] = require(`./data/i18n/${file}.json`);
const LANGS = ['pl', 'en', 'de'];
// tłumaczenia tekstów, które ta osoba i tak widzi
function withLang(v, lang) {
  const set = TR[v.settings.game]; const n = LANGS.indexOf(lang) - 1;
  if (n < 0 || !set) return v;
  const tr = {};
  (function walk(x) {
    if (typeof x === 'string') { if (Object.prototype.hasOwnProperty.call(set, x)) tr[x] = set[x][n]; } else if (x && typeof x === 'object') Object.values(x).forEach(walk);
  })([v.s, v.card, v.result]);
  v.tr = tr;
  return v;
}

const PUBLIC = path.join(__dirname, 'public');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

// Pliki strony trzymamy w pamięci, spakowane. Przeglądarka za każdym razem pyta, czy ma aktualną
// wersję (ETag), więc po wdrożeniu nikt nie widzi starej, a niezmienione pliki nie lecą drugi raz.
const FILES = new Map();
// minifikacja przy starcie, jeśli jest esbuild (opcjonalny); bez niego pliki lecą jak są
let esbuild = null;
try { esbuild = require('esbuild'); } catch (e) { /* bez minifikacji */ }
function minify(raw, ext) {
  if (!esbuild || (ext !== '.js' && ext !== '.css')) return raw;
  try { return Buffer.from(esbuild.transformSync(raw.toString('utf8'), { loader: ext.slice(1), minify: true, charset: 'utf8' }).code); } catch (e) { return raw; }
}
function entry(raw, ext) {
  const packed = ['.html', '.js', '.css', '.svg', '.json'].includes(ext);
  return { raw, gz: packed ? zlib.gzipSync(raw, { level: 9 }) : null, br: packed ? zlib.brotliCompressSync(raw) : null,
    tag: crypto.createHash('sha1').update(raw).digest('hex').slice(0, 16), type: MIME[ext] || 'application/octet-stream' };
}
(function load(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, e.name);
    if (e.isDirectory()) { load(file); continue; }
    const ext = path.extname(file);
    const raw = fs.readFileSync(file);
    const name = '/' + path.relative(PUBLIC, file).split(path.sep).join('/');
    FILES.set(name, entry(name.startsWith('/vendor/') ? raw : minify(raw, ext), ext));
  }
})(PUBLIC);
// Jedna wersja całej strony: adresy z ?v=… można trzymać w telefonie rok, bo po wdrożeniu są już inne.
const VERSION = crypto.createHash('sha1').update([...FILES].map(([k, f]) => k + f.tag).sort().join()).digest('hex').slice(0, 10);
for (const [name, ext] of [['/index.html', '.html'], ['/sw.js', '.js']]) {
  const f = FILES.get(name);
  if (!f) continue;
  const text = f.raw.toString('utf8').replace(/__V__/g, VERSION);
  FILES.set(name, entry(Buffer.from(text), ext));
}

const server = http.createServer((req, res) => {
  let urlPath;
  const [rawPath, query] = String(req.url || '/').split('?');
  try { urlPath = decodeURIComponent(rawPath); } catch (e) { res.writeHead(400); return res.end('400'); }
  if (urlPath === '/health') { res.writeHead(200); return res.end('ok'); }
  const f = FILES.get(urlPath === '/' || urlPath === '/tv' ? '/index.html' : urlPath);
  if (!f) { res.writeHead(404); return res.end('404'); }
  const accept = String(req.headers['accept-encoding'] || '');
  const enc = f.br && /\bbr\b/.test(accept) ? 'br' : f.gz && /\bgzip\b/.test(accept) ? 'gzip' : '';
  const etag = `"${f.tag}${enc && '-' + enc}"`;
  const forever = query === 'v=' + VERSION || urlPath.endsWith('.woff2');
  const head = { 'Content-Type': f.type, 'Cache-Control': forever ? 'public, max-age=31536000, immutable' : 'no-cache', ETag: etag, Vary: 'Accept-Encoding', 'X-Party': '1' };
  if (String(req.headers['if-none-match'] || '').includes(f.tag)) { res.writeHead(304, head); return res.end(); }
  if (enc) head['Content-Encoding'] = enc;
  const body = enc === 'br' ? f.br : enc ? f.gz : f.raw;
  head['Content-Length'] = body.length;
  res.writeHead(200, head);
  res.end(req.method === 'HEAD' ? undefined : body);
});

const wss = new WebSocketServer({ server, maxPayload: 32768 });

// ---------- helpers ----------
const rooms = new Map();
const MAX_PLAYERS = 16;
const KAL_MS = 60000; // Kalambury: czas na pokazanie
const isOrder = (o, n) => Array.isArray(o) && o.length === n && [...o].sort((a, b) => a - b).every((x, i) => x === i);
const MIN_PLAYERS = 1;
const THINK_MS = Number(process.env.WOLF_THINK_MS || 10000); // Wilkołak: czas na zastanowienie w nocy

const rid = () => crypto.randomBytes(6).toString('hex');
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
function shuffle(a) {
  a = a.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function newCode() {
  const letters = 'ABCDEFGHJKLMNPRSTUWXYZ'; // bez mylacych I, O, Q, V
  for (let n = 0; n < 200; n++) {
    let c = '';
    for (let i = 0; i < 4; i++) c += letters[Math.floor(Math.random() * letters.length)];
    if (!rooms.has(c)) return c;
  }
  return null;
}
const cleanName = (s) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, 18);
// awatar: numer obrazka i koloru z listy w public/app.js
function setLang(p, m) { if (LANGS.includes(m.lang)) p.lang = m.lang; }
function setAvatar(p, m, others) {
  setLang(p, m);
  const ok = (x, n) => Number.isInteger(x) && x >= 0 && x < n;
  if (ok(m.av, 24)) p.av = m.av;
  if (ok(m.col, 8)) p.col = m.col;
  // zajęty kolor dostaje ktoś pierwszy; kolejna osoba losowy wolny
  const rest = (others || []).filter((x) => x !== p && !x.left);
  const taken = new Set(rest.map((x) => x.col));
  const free = [0, 1, 2, 3, 4, 5, 6, 7].filter((c) => !taken.has(c));
  if (taken.has(p.col) && free.length) p.col = pick(free);
  while (rest.some((x) => x.col === p.col && x.av === p.av)) p.av = (p.av + 1) % 24;
}
// Kto wyszedł w trakcie gry, zostaje na liście (żeby gra znała jego imię) do następnego rozdania.
function dropLeft(room) { room.players = room.players.filter((p) => !p.left); }
// wyniki wieczoru: wygrana +1 pkt, przegrana +1 czaszka
function award(room, win, lose) {
  for (const p of room.players) {
    if (win.includes(p.id)) p.score += 1;
    if (lose.includes(p.id)) p.fails += 1;
  }
}
function awardShow(room) {
  const s = room.s;
  if (!s || s.awarded) return;
  let r = null;
  if (cards.CARD_GAMES.includes(s.kind)) { if (s.over) r = cards.result(s); }
  else if (party.PARTY_GAMES.includes(s.kind)) { if (s.over) r = party.result(s); }
  else if (s.kind === 'kalambury' && s.over) {
    const top = Math.max(0, ...Object.values(s.pts));
    r = { win: top ? Object.keys(s.pts).filter((id) => s.pts[id] === top) : [], lose: [] };
  } else if (s.kind === 'stol' && s.winner) {
    const ids = Object.keys(s.roles);
    if (ids.length > 1) r = { win: ids.filter((id) => isEvil(s.roles[id]) === (s.winner === 'zli')), lose: [] };
  } else if (s.kind === 'agenci' && s.winner) {
    const ids = Object.keys(s.teams);
    if (ids.length > 1) r = { win: ids.filter((id) => s.teams[id] === s.winner), lose: [] };
  }
  if (!r) return;
  s.awarded = true;
  award(room, r.win, r.lose);
}
const connected = (room) => room.players.filter((p) => p.connected);
// obecny w grze: połączony albo taki, na którego gospodarz kazał jeszcze czekać
const active = (room) => room.players.filter((p) => p.connected || (room.hold && room.hold.has(p.id)));
const seatable = (room) => connected(room).filter((p) => !p.guest || !NOSHARE.has(room.settings.game));
const hostView = (room, me) => room.hostId === (me.owner || me.id);
// czy gra czeka teraz na ruch tej osoby
function awaits(room, id) {
  const c = room.cur; const w = room.w; const s = room.s;
  if (room.phase === 'play') return !!(c && c.cards[id] && !c.ready.has(id));
  if (room.phase === 'vote') return !!(c && c.cards[id] && !c.votes[id]);
  if (room.phase === 'night') return !!(w && w.alive.has(id) && !w.acts[id]);
  if (room.phase === 'day') return !!(w && w.alive.has(id) && !w.ready.has(id));
  if (room.phase === 'wvote') return !!(w && w.alive.has(id) && !w.votes[id]);
  if (room.phase !== 'show' || !s) return false;
  if (s.kind === 'stol') return (s.stage === 'vote' && s.seats.includes(id) && s.votes[id] === undefined) || (s.stage === 'quest' && s.team.includes(id) && !s.cards[id]) || (s.stage === 'assassin' && killer(s) === id) || (s.stage === 'pick' && s.seats[s.leader] === id);
  if (party.PARTY_GAMES.includes(s.kind)) return party.awaits(s, id);
  return false;
}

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

const liveIds = (room) => new Set(active(room).map((p) => p.id));
const isRounds = (k) => cards.CARD_GAMES.includes(k) || party.PARTY_GAMES.includes(k);
// ktoś się rozłączył: może brakowało już tylko jego odpowiedzi
function partySettle(room) {
  if (room.phase === 'show' && room.s && room.s.kind === 'stol') { tableSettle(room, room.s); awardShow(room); }
  if (room.phase === 'show' && room.s && party.PARTY_GAMES.includes(room.s.kind)) { party.settle(room.s, liveIds(room)); awardShow(room); }
}

// Ktoś wszedł w trakcie: gdzie się da, gra od razu, w reszcie ogląda do następnego rozdania.
function joinRunning(room, id) {
  const s = room.phase === 'show' && room.s;
  if (!s) return;
  if (party.PARTY_GAMES.includes(s.kind)) party.addSeat(s, id);
  else if (s.kind === 'agenci' && !s.winner && !s.teams[id]) {
    const n = (t) => Object.values(s.teams).filter((x) => x === t).length;
    const t = n('r') <= n('b') ? 'r' : 'b';
    s.teams[id] = t;
    if (!s.caps[t]) s.caps[t] = id;
  }
}
function watching(room, id) {
  const s = room.s;
  if (room.phase === 'play' || room.phase === 'vote') return !room.cur.cards[id];
  if (['night', 'day', 'wvote', 'wlynch'].includes(room.phase)) return !room.w.roles[id];
  if (room.phase !== 'show' || !s) return false;
  if (s.seats) return !s.seats.includes(id);
  return !!s.teams && !s.teams[id];
}

// ---------- rooms ----------
function createRoom(host, wanted) {
  const code = wanted || newCode();
  if (!code) return null;
  const room = {
    code,
    hostId: host.id,
    ownerId: host.id, // komu oddać koronę, gdy wróci po zerwaniu połączenia
    phase: 'lobby', // lobby | play | vote | result
    hold: new Set(), screens: new Set(), bad: new Set(), rates: {},
    settings: { game: 'pytania', remote: false, // remote: gracie na odległość, przez rozmowę
       czolkoTime: 60, czolkoCat: '', level: 0, falaMode: 'solo', panstwaRounds: 5, panstwaCats: [], kalDraw: false, agentsMode: 'words',
       mordred: false, oberon: false, tysiacBarrel: 800, makaoQueen: true, makaoJack: true, makaoKings: true, panTakeAll: false,
       impostors: 'auto', impostorKnows: true, seer: true, doctor: true, percival: true, milionMode: 'mix', czolkoMode: 'czolo', panstwaMode: 'klasyk', zdanieDeck: 'pl', nutaMode: 'mix', nutaPool: 'mix', nutaEra: 'mix', nutaStyle: 'mix' },
    players: [host],
    round: 0,
    usedQ: new Set(),
    usedW: new Set(),
    cur: null,
    knocks: new Map(), // kto prosi o wpuszczenie na miejsce rozłączonego gracza
    lastActive: Date.now(),
  };
  rooms.set(code, room);
  return room;
}

function startRound(room) {
  dropLeft(room);
  if (room.settings.game === 'wilkolak') return startWolf(room);
  if (isShow(room.settings.game)) return startShow(room);
  room.w = null;
  const players = seatable(room);
  if (players.length < MIN_PLAYERS) return 'Potrzeba min. ' + MIN_PLAYERS + ' graczy.';
  const game = room.settings.game;
  const pool = game === 'pytania' ? QUESTIONS : WORDS;
  const used = game === 'pytania' ? room.usedQ : room.usedW;
  const good = (i) => !room.bad.has(pairKey(game, pool[i]));
  let idxs = pool.map((_, i) => i).filter((i) => !used.has(i) && good(i));
  if (!idxs.length) { used.clear(); idxs = pool.map((_, i) => i).filter(good); }
  if (!idxs.length) idxs = pool.map((_, i) => i);
  const idx = pick(idxs);
  used.add(idx);
  const item = pool[idx];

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

const pairKey = (game, item) => game + ':' + (game === 'pytania' ? item.q : item.crew + '/' + item.imp);
function maybeAdvance(room) {
  const c = room.cur;
  if (!c) return;
  const alive = active(room).filter((p) => c.cards[p.id]); // bez tych, co doszli w trakcie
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
  c.result = { tally, ejected, caught: !!caught, gains: {}, stolen: false, votes: { ...c.votes } };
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

// ---------- Wilkolak ----------
const WOLF_MIN = 1;
function wolfCount(room) {
  const n = connected(room).length;
  const auto = n <= 7 ? 1 : n <= 11 ? 2 : 3;
  const want = room.settings.impostors === 'auto' ? auto : room.settings.impostors;
  return Math.max(1, Math.min(want, Math.floor((n - 1) / 2)));
}
function startWolf(room) {
  const players = seatable(room);
  const n = players.length;
  if (n < WOLF_MIN) return 'Wilkołak wymaga min. ' + WOLF_MIN + ' graczy.';
  const ids = shuffle(players.map((p) => p.id));
  const roles = {};
  let k = 0;
  const nW = wolfCount(room);
  for (let i = 0; i < nW; i++) roles[ids[k++]] = 'wilk';
  if (room.settings.seer && k < ids.length) roles[ids[k++]] = 'widzaca';
  if (room.settings.doctor && n >= 6 && k < ids.length) roles[ids[k++]] = 'lekarz';
  while (k < ids.length) roles[ids[k++]] = 'wies';
  room.round += 1;
  room.cur = null;
  room.w = {
    roles, alive: new Set(ids), night: 1, acts: {}, seerResult: null,
    deaths: [], ready: new Set(), votes: {}, lynch: null, winner: null, thinkUntil: Date.now() + THINK_MS, log: [],
  };
  room.phase = 'night';
  return null;
}
// Kto wyszedł z gry, znika z wioski; bez tego jego głos i parzystość blokowałyby koniec.
function wolfLeave(room, id) {
  const w = room.w;
  if (!w || !['night', 'day', 'wvote', 'wlynch'].includes(room.phase) || !w.alive.delete(id)) return;
  for (const map of [w.acts, w.votes]) {
    delete map[id];
    for (const k of Object.keys(map)) if (map[k] === id) delete map[k];
  }
  w.ready.delete(id);
  wolfFinish(room);
}
const wAlive = (room) => room.players.filter((p) => room.w.alive.has(p.id));
const wAliveConn = (room) => active(room).filter((p) => room.w.alive.has(p.id));
function wolfWinner(room) {
  const w = room.w;
  let wolves = 0, rest = 0;
  for (const id of w.alive) { if (w.roles[id] === 'wilk') wolves++; else rest++; }
  if (wolves === 0) return 'wies';
  if (wolves >= rest) return 'wilk';
  return null;
}
function wolfFinish(room) {
  const w = room.w;
  w.winner = wolfWinner(room);
  if (w.winner) {
    for (const p of room.players) {
      if (!w.roles[p.id]) continue;
      const isW = w.roles[p.id] === 'wilk';
      if ((w.winner === 'wilk') === isW) p.score += 1;
    }
    room.phase = 'wend';
  }
  return !!w.winner;
}
function resolveNight(room) {
  const w = room.w;
  const tally = {};
  for (const [id, t] of Object.entries(w.acts)) {
    if (w.roles[id] === 'wilk' && w.alive.has(id)) tally[t] = (tally[t] || 0) + 1;
  }
  let victim = null;
  const max = Math.max(0, ...Object.values(tally));
  const top = Object.keys(tally).filter((k) => tally[k] === max);
  if (top.length) victim = pick(top);
  let protectedId = null, seerId = null;
  for (const id of w.alive) {
    if (w.roles[id] === 'lekarz' && w.night > 1) protectedId = w.acts[id] || null;
    if (w.roles[id] === 'widzaca') seerId = id;
  }
  w.seerResult = null;
  if (seerId && w.acts[seerId]) {
    const t = w.acts[seerId];
    w.seerResult = { target: t, wolf: w.roles[t] === 'wilk' };
  }
  w.deaths = [];
  w.lastHeal = protectedId;
  if (victim && victim !== protectedId && w.night > 1) { // pierwszej nocy nikt nie ginie
    w.alive.delete(victim);
    w.deaths.push({ id: victim, role: w.roles[victim] });
  }
  w.log.push({ night: w.night, victim, saved: !!victim && victim === protectedId, died: w.deaths.length ? victim : null, seer: w.seerResult, heal: protectedId });
  w.ready.clear(); w.votes = {};
  room.phase = 'day';
  wolfFinish(room);
}
const NOBODY = 'nikt'; // głos za tym, żeby nikogo nie wieszać
function resolveLynch(room) {
  const w = room.w;
  const tally = {};
  for (const t of Object.values(w.votes)) tally[t] = (tally[t] || 0) + 1;
  const max = Math.max(0, ...Object.values(tally));
  const top = Object.keys(tally).filter((k) => tally[k] === max);
  let ejected = null;
  if (top.length === 1 && top[0] !== NOBODY) {
    ejected = top[0];
    w.alive.delete(ejected);
  }
  w.lynch = { ejected, role: ejected ? w.roles[ejected] : null, nobody: top.length === 1 && top[0] === NOBODY, tally, votes: { ...w.votes } };
  const entry = w.log[w.log.length - 1];
  if (entry) entry.lynch = { ejected, votes: { ...w.votes } };
  room.phase = 'wlynch';
  wolfFinish(room);
  // jesli gra sie skonczyla, wolfFinish ustawil 'wend'; lynch zostaje do pokazania
}
function wolfProgress(room) {
  const w = room.w;
  if (!w) return;
  const alive = wAliveConn(room);
  if (!alive.length) return;
  if (room.phase === 'night') {
    if (alive.every((p) => w.acts[p.id])) resolveNight(room);
  } else if (room.phase === 'day') {
    if (w.ready.size > alive.length / 2) { room.phase = 'wvote'; w.votes = {}; }
  } else if (room.phase === 'wvote') {
    if (alive.every((p) => w.votes[p.id])) resolveLynch(room);
  }
}
function wolfView(room, me, v) {
  const w = room.w;
  const myRole = w.roles[me.id];
  const out = !myRole; // doszedł w trakcie: ogląda, ale ról nie widzi
  const dead = !w.alive.has(me.id);
  const showAll = (dead && !out) || room.phase === 'wend';
  v.w = {
    role: myRole,
    dead, out,
    thinkMs: room.phase === 'night' ? Math.max(0, w.thinkUntil - Date.now()) : 0,
    night: w.night,
    alive: [...w.alive],
    acted: !!w.acts[me.id],
    myTarget: w.acts[me.id] || null,
    nWolves: Object.values(w.roles).filter((r) => r === 'wilk').length,
    deaths: w.deaths,
    lynch: w.lynch,
    winner: w.winner,
    log: room.phase === 'wend' ? w.log : undefined,
    roles: showAll ? w.roles : undefined,
    mates: myRole === 'wilk' ? Object.keys(w.roles).filter((id) => w.roles[id] === 'wilk') : undefined,
    matePicks: myRole === 'wilk' && room.phase === 'night'
      ? Object.fromEntries(Object.entries(w.acts).filter(([id]) => w.roles[id] === 'wilk')) : undefined,
    seer: myRole === 'widzaca' && w.seerResult && (room.phase === 'day' || room.phase === 'wvote' || room.phase === 'wlynch') ? w.seerResult : null,
    myVote: w.votes[me.id] || null,
    lastHeal: myRole === 'lekarz' ? w.lastHeal || null : undefined,
  };
  v.players.forEach((p) => {
    p.alive = w.alive.has(p.id);
    p.out = !w.roles[p.id];
    p.done = room.phase === 'night' ? !!w.acts[p.id] : undefined;
    p.ready = room.phase === 'day' ? w.ready.has(p.id) : false;
    p.voted = room.phase === 'wvote' ? !!w.votes[p.id] : false;
    p.imp = undefined;
  });
  v.minPlayers = WOLF_MIN;
  return v;
}

// ---------- Narzedzia narratora (czarne, kalambury, ranking) ----------
const SHOW_MIN = { czarne: 1, kalambury: 1, ranking: 1, stol: 1, agenci: 1, makao: 1, pan: 1, oszust: 1, piotrus: 1, kent: 1, duren: 1, list: 1, tysiac: 3, fala: 1, milion: 1, zdanie: 1, czolko: 1, panstwa: 1, nuta: 1 };
const isShow = (g) => Object.prototype.hasOwnProperty.call(SHOW_MIN, g);
function minFor(game) {
  if (game === 'wilkolak') return WOLF_MIN;
  if (isShow(game)) return SHOW_MIN[game];
  return MIN_PLAYERS;
}
function nextIn(room, key, ids) { // rotacja po graczach, bez powtorzen z rzedu
  const i = (room[key] === undefined ? -1 : room[key]) + 1;
  room[key] = i % ids.length;
  return ids[room[key]];
}
function startShow(room) {
  const prev = room.s;
  dropLeft(room);
  const game = room.settings.game;
  const players = seatable(room);
  if (players.length < SHOW_MIN[game]) return 'Potrzeba min. ' + SHOW_MIN[game] + ' graczy.';
  const ids = players.map((p) => p.id);
  room.used = room.used || {};
  const fresh = (key, arr) => {
    room.used[key] = room.used[key] || new Set();
    let idx = arr.map((_, i) => i).filter((i) => !room.used[key].has(i));
    if (!idx.length) { room.used[key].clear(); idx = arr.map((_, i) => i); }
    const k = pick(idx); room.used[key].add(k); return k;
  };
  let s;
  if (cards.CARD_GAMES.includes(game)) {
    s = cards.start(game, ids, room.settings);
    if (typeof s === 'string') return s;
  } else if (party.PARTY_GAMES.includes(game)) {
    room.mem = room.mem || {};
    s = party.start(game, ids, room.mem, { ...room.settings, plOnly: players.every((p) => (p.lang || 'pl') === 'pl') });
    if (typeof s === 'string') return s;
  } else if (game === 'stol') {
    if (players.length > 10) return 'Okrągły Stół: maks. 10 graczy.';
    s = startTable(room, ids);
  } else if (game === 'agenci') {
    // 25 słów, których w tym pokoju jeszcze nie było
    const emoji = room.settings.agentsMode === 'emoji';
    if (!room.agentPool || room.agentPool.length < 25 || room.agentEmoji !== emoji) { room.agentPool = shuffle(emoji ? AGENT_EMOJI : AGENT_WORDS); room.agentEmoji = emoji; }
    s = startAgents(ids, room.agentPool.splice(0, 25), room.settings.remote);
    s.emoji = emoji;
  } else if (game === 'czarne') {
    const item = RIDDLES[fresh('czarne', RIDDLES)];
    s = { kind: game, riddle: item.riddle, solution: item.solution, holderId: nextIn(room, 'holdIdx', ids), revealed: false };
  } else if (game === 'kalambury') {
    room.mem = room.mem || {};
    // trzy hasła do wyboru: łatwe (1 pkt), średnie (2), trudne (3); pula wspólna z Czółkiem
    const options = [1, 2, 3].map((level) => party.drawWord(room.mem, '', level));
    // partia: każdy pokazuje raz (do 4 osób dwa razy), potem 1 punkt wieczoru dla zwycięzcy
    const on = prev && prev.kind === 'kalambury' && !prev.over ? prev : null;
    // zegar rusza dopiero, gdy pokazujący odkryje hasło
    s = { kind: game, cat: null, word: null, level: 0, options, draw: !!(room.settings.remote && room.settings.kalDraw), strokes: [], endAt: null,
      performerId: nextIn(room, 'perfIdx', ids), startedAt: null, guessed: null, revealed: false,
      no: on ? on.no + 1 : 1, total: on ? on.total : ids.length * (ids.length <= 4 ? 2 : 1), pts: on ? on.pts : {}, over: false };
  } else if (game === 'ranking') {
    const item = RANKINGS[fresh('rank', RANKINGS)];
    s = { kind: game, title: item.title, items: item.items.slice(), rankerId: nextIn(room, 'rankIdx', ids),
      order: shuffle(item.items.map((_, i) => i)), confirmed: false, revealed: false,
      guess: room.settings.remote && ids.length > 1 ? shuffle(item.items.map((_, i) => i)) : null };
  }
  room.round += 1;
  room.cur = null; room.w = null;
  room.s = s;
  room.phase = 'show';
  return null;
}
function showView(room, me, v) {
  const s = room.s;
  const out = { kind: s.kind, revealed: s.revealed };
  if (cards.CARD_GAMES.includes(s.kind)) cards.view(s, me.id, out);
  else if (party.PARTY_GAMES.includes(s.kind)) {
    party.view(s, me.id, out);
    // obok siebie gra tylko telefon gospodarza, zdalnie każdy słucha u siebie
    if (s.kind === 'nuta' && me.id !== 'tv' && (s.remote || hostView(room, me))) out.audio = s.audio;
    if (s.kind === 'nuta' && hostView(room, me)) out.find = s.find; // jego telefon szuka piosenki w Deezerze
  }
  else if (s.kind === 'stol') tableView(s, me, out);
  else if (s.kind === 'agenci') agentsView(room, s, me, out);
  else if (s.kind === 'czarne') {
    out.riddle = s.riddle; out.holderId = s.holderId;
    if (me.id === s.holderId || s.revealed) out.solution = s.solution;
  } else if (s.kind === 'kalambury') {
    out.cat = s.cat; out.performerId = s.performerId; out.ageMs = s.startedAt ? Date.now() - s.startedAt : null; out.guessed = s.guessed;
    out.no = s.no; out.total = s.total; out.pts = s.pts; out.over = s.over;
    out.level = s.level; out.draw = s.draw;
    out.leftMs = s.endAt ? Math.max(0, s.endAt - Date.now()) : undefined;
    if (s.draw) out.strokes = s.strokes;
    if (me.id === s.performerId && !s.word) out.options = s.options;
    if (me.id === s.performerId || s.revealed) out.word = s.word;
  } else if (s.kind === 'ranking') {
    out.title = s.title; out.items = s.items; out.rankerId = s.rankerId; out.confirmed = s.confirmed;
    if (me.id === s.rankerId || s.revealed) out.order = s.order;
    out.guess = s.guess;
  }
  v.s = out;
  v.minPlayers = minFor(room.settings.game);
  return v;
}

// ---------- Okragly Stol (ukryte role i misje) ----------
const TEAM_SIZES = { 5: [2, 3, 2, 3, 3], 6: [2, 3, 4, 3, 4], 7: [2, 3, 3, 4, 4], 8: [3, 4, 4, 5, 5], 9: [3, 4, 4, 5, 5], 10: [3, 4, 4, 5, 5] };
const EVIL = { 1: 0, 2: 1, 3: 1, 4: 1, 5: 2, 6: 2, 7: 3, 8: 3, 9: 3, 10: 4 };
function startTable(room, ids) {
  const n = ids.length;
  const nEvil = EVIL[n];
  const mixed = shuffle(ids);
  const evil = mixed.slice(0, nEvil);
  const good = mixed.slice(nEvil);
  const extra = room.settings.percival !== false && nEvil >= 2 && good.length >= 2;
  const bad = ['zabojca', extra && 'morgana', room.settings.mordred && 'mordred', room.settings.oberon && 'oberon'].filter(Boolean);
  const roles = {};
  good.forEach((id, i) => { roles[id] = i === 0 ? 'merlin' : (i === 1 && extra ? 'percival' : 'rycerz'); });
  evil.forEach((id, i) => { roles[id] = bad[i] || 'slugus'; });
  return { kind: 'stol', roles, seats: shuffle(ids), leader: 0, quest: 0, results: [], rejects: 0,
    sizes: (TEAM_SIZES[n] || TEAM_SIZES[5]).map((x) => Math.min(x, n)),
    stage: 'pick', team: [], cards: {}, winner: null, reason: '', revealed: false,
    remote: !!room.settings.remote, votes: {}, lastVote: null };
}
const isEvil = (r) => r === 'zabojca' || r === 'morgana' || r === 'slugus' || r === 'mordred' || r === 'oberon';
// kto strzela w Merlina: zabójca albo, gdy go zabrakło, inny zły
const killer = (s) => s.killer || Object.keys(s.roles).find((id) => s.roles[id] === 'zabojca');
function replaceKiller(room, s) {
  if (!s || s.kind !== 'stol' || s.stage !== 'assassin') return;
  const here = liveIds(room);
  if (here.has(killer(s))) return;
  const next = Object.keys(s.roles).find((id) => isEvil(s.roles[id]) && here.has(id));
  if (next) s.killer = next; else endTable(s, 'dobrzy', 'Trzy udane misje.');
}
const failsNeeded = (s) => (s.seats.length >= 7 && s.quest === 3 ? 2 : 1);
function endTable(s, winner, reason) { s.stage = 'end'; s.winner = winner; s.reason = reason; s.revealed = true; }
function nextLeader(s) { s.leader = (s.leader + 1) % s.seats.length; s.team = []; s.cards = {}; s.votes = {}; s.stage = 'pick'; }
function rejectTeam(s) {
  s.rejects += 1;
  if (s.rejects >= 5) endTable(s, 'zli', 'Pięć odrzuconych składów z rzędu.');
  else nextLeader(s);
}
// zdalnie: głosy nad składem liczy apka, gdy oddadzą je wszyscy połączeni
function tableSettle(room, s) {
  if (s.stage !== 'vote' || !Object.keys(s.votes).length) return;
  const live = liveIds(room);
  if (!s.seats.every((id) => s.votes[id] !== undefined || !live.has(id))) return;
  const all = Object.values(s.votes); const yes = all.filter(Boolean).length;
  s.lastVote = { ok: yes > all.length / 2, votes: s.votes, team: s.team.slice() };
  if (s.lastVote.ok) { s.stage = 'quest'; s.cards = {}; } else rejectTeam(s);
}
function tableAction(room, s, player, isHost, m) {
  const leader = s.seats[s.leader];
  const lead = player.id === leader || isHost;
  if (m.t === 'apick' && s.stage === 'pick' && lead && s.seats.includes(m.id)) {
    const i = s.team.indexOf(m.id);
    if (i >= 0) s.team.splice(i, 1);
    else if (s.team.length < s.sizes[s.quest]) s.team.push(m.id);
  } else if (m.t === 'asend' && s.stage === 'pick' && lead && s.team.length === s.sizes[s.quest]) {
    s.stage = s.remote ? 'vote' : 'quest'; s.cards = {}; s.votes = {};
  } else if (m.t === 'avote' && s.stage === 'vote' && s.seats.includes(player.id) && typeof m.ok === 'boolean') {
    s.votes[player.id] = m.ok;
    tableSettle(room, s);
  } else if (m.t === 'areject' && s.stage === 'pick' && lead && !s.remote) {
    rejectTeam(s);
  } else if (m.t === 'aback' && (s.stage === 'quest' || s.stage === 'vote') && lead) {
    s.stage = 'pick'; s.cards = {};
  } else if (m.t === 'acard' && s.stage === 'quest' && s.team.includes(player.id) && typeof m.ok === 'boolean') {
    if (!m.ok && !isEvil(s.roles[player.id])) return;
    s.cards[player.id] = m.ok ? 'ok' : 'fail';
    if (s.team.every((id) => s.cards[id])) {
      const fails = s.team.filter((id) => s.cards[id] === 'fail').length;
      s.results.push({ success: fails < failsNeeded(s), fails });
      s.rejects = 0;
      const won = s.results.filter((r) => r.success).length;
      if (s.results.length - won >= 3) return endTable(s, 'zli', 'Trzy sabotowane misje.');
      if (won >= 3) {
        s.team = []; s.cards = {};
        if (Object.values(s.roles).includes('zabojca')) { s.stage = 'assassin'; replaceKiller(room, s); }
        else endTable(s, 'dobrzy', 'Trzy udane misje.');
        return;
      }
      s.quest += 1;
      nextLeader(s);
    }
  } else if (m.t === 'akill' && s.stage === 'assassin' && killer(s) === player.id && s.roles[m.id] && !isEvil(s.roles[m.id])) {
    if (s.roles[m.id] === 'merlin') endTable(s, 'zli', 'Zabójca trafił Merlina.');
    else endTable(s, 'dobrzy', 'Zabójca nie trafił Merlina.');
  }
}
function tableView(s, me, out) {
  const role = s.roles[me.id] || null;
  const ids = Object.keys(s.roles);
  let sees = [];
  if (role === 'merlin') sees = ids.filter((id) => isEvil(s.roles[id]) && s.roles[id] !== 'mordred');
  else if (role === 'percival') sees = ids.filter((id) => s.roles[id] === 'merlin' || s.roles[id] === 'morgana');
  else if (role && isEvil(role) && role !== 'oberon') sees = ids.filter((id) => id !== me.id && isEvil(s.roles[id]) && s.roles[id] !== 'oberon');
  Object.assign(out, {
    role, sees, seats: s.seats, leaderId: s.seats[s.leader], quest: s.quest, sizes: s.sizes, results: s.results,
    remote: s.remote, voted: Object.keys(s.votes), myTeamVote: s.votes[me.id] === undefined ? null : s.votes[me.id], lastVote: s.lastVote,
    rejects: s.rejects, stage: s.stage, team: s.team, played: Object.keys(s.cards), myCard: s.cards[me.id] || null,
    need: failsNeeded(s), nEvil: ids.filter((id) => isEvil(s.roles[id])).length, inGame: [...new Set(Object.values(s.roles))],
    winner: s.winner, reason: s.reason, roles: s.revealed ? s.roles : undefined,
    killer: s.stage === 'assassin' && killer(s) === me.id,
  });
}

// ---------- Tajni agenci (dwie druzyny, plansza 25 slow) ----------
function startAgents(ids, words, remote) {
  const mixed = shuffle(ids);
  const teams = {};
  mixed.forEach((id, i) => { teams[id] = i % 2 ? 'b' : 'r'; });
  const first = pick(['r', 'b']);
  const second = first === 'r' ? 'b' : 'r';
  const key = shuffle([...Array(9).fill(first), ...Array(8).fill(second), ...Array(7).fill('n'), 'x']);
  return { kind: 'agenci', remote: !!remote, clue: null, clues: [], words, exCaps: [], key, open: Array(25).fill(false),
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
function agentsAction(room, s, player, m) {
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
function agentsView(room, s, me, out) {
  const cap = s.caps.r === me.id || s.caps.b === me.id;
  Object.assign(out, {
    words: s.words, teams: s.teams, caps: s.caps, turn: s.turn, winner: s.winner, reason: s.reason, cap,
    can: canGuess(room, s, me), canCap: canReplaceCap(room, s, me.id), exCap: s.exCaps.includes(me.id) && !cap,
    started: begun(s), emoji: !!s.emoji, remote: s.remote, clue: s.clue, clues: s.clues, giveClue: s.remote && !s.winner && !s.clue && s.caps[s.turn] === me.id,
    colors: s.key.map((k, i) => (s.open[i] || s.revealed ? k : null)), open: s.open,
    key: cap || s.revealed ? s.key : undefined,
    left: { r: s.key.filter((k, i) => k === 'r' && !s.open[i]).length, b: s.key.filter((k, i) => k === 'b' && !s.open[i]).length },
  });
}

// ---------- state views ----------
function view(room, me) {
  const c = room.cur;
  const showRoles = room.phase === 'result';
  const v = {
    code: room.code,
    phase: room.phase,
    hostId: room.hostId,
    settings: room.settings,
    round: room.round,
    watching: me.id !== 'tv' && watching(room, me.id),
    minPlayers: minFor(room.settings.game),
    players: room.players.map((p) => ({
      id: p.id, name: p.name, connected: p.connected, score: p.score, fails: p.fails, av: p.av, col: p.col, lang: p.lang || 'pl', guest: p.guest || undefined,
      ready: !!(c && room.phase === 'play' && c.ready.has(p.id)),
      voted: !!(c && room.phase === 'vote' && c.votes[p.id]),
      imp: showRoles && c && !c.pending ? c.impIds.includes(p.id) : undefined,
    })),
    hold: hostView(room, me) ? [...room.hold].map((id) => room.players.find((p) => p.id === id)).filter(Boolean).map((p) => ({ id: p.id, name: p.name })) : [],
    knocks: hostView(room, me) ? [...room.knocks.keys()].map((id) => room.players.find((p) => p.id === id && !p.connected)).filter(Boolean).map((p) => ({ id: p.id, name: p.name })) : [],
    songs: room.settings.game === 'nuta' ? nuta.songsFor(room.settings).length : undefined,
    wordCats: room.settings.game === 'czolko' ? party.WORD_CATS : undefined,
    impostorsNow: room.settings.game === 'wilkolak' ? wolfCount(room) : impostorCount(room),
  };
  if (room.settings.game === 'wilkolak' && room.w && room.phase !== 'lobby') return wolfView(room, me, v);
  if (isShow(room.settings.game) && room.s && room.phase === 'show') return showView(room, me, v);
  if (c && room.phase !== 'lobby' && c.cards[me.id]) {
    const card = { ...c.cards[me.id] };
    if (card.hint && c.speakRound !== 1) card.hint = null;
    v.card = card;
    v.order = c.order;
    v.nImp = c.impIds.length;
    v.speakRound = c.speakRound;
    v.myVote = c.votes[me.id] || null;
    v.inRound = true;
  }
  if (c && room.phase === 'result') {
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
    v.myRate = ((room.rates[pairKey(g, c.item)] || {})[me.id]) || 0;
  }
  return v;
}
// kopia pokoju dla telefonu gospodarza: po restarcie serwera można z niej odtworzyć graczy i wyniki
function backup(room) {
  return { code: room.code, round: room.round, hostId: room.ownerId, settings: room.settings, bad: [...room.bad].slice(-200),
    players: room.players.filter((p) => !p.left && !p.bot).map((p) => ({ id: p.id, name: p.name, av: p.av, col: p.col, score: p.score, fails: p.fails, lang: p.lang, owner: p.owner, guest: p.guest, th: p.th || sha(p.token) })) };
}
function restore(data, token) {
  const d = data || {};
  if (typeof d.code !== 'string' || !/^[A-Z]{4}$/.test(d.code) || rooms.has(d.code) || !Array.isArray(d.players) || d.players.length > MAX_PLAYERS) return null;
  const int = (x, max) => (Number.isInteger(x) && x >= 0 && x <= max ? x : 0);
  const players = d.players.filter((p) => p && typeof p.id === 'string' && typeof p.th === 'string' && cleanName(p.name)).map((p) => ({
    id: p.id.slice(0, 24), th: p.th.slice(0, 64), token: rid() + rid(), name: cleanName(p.name), ws: null, connected: false,
    score: int(p.score, 999), fails: int(p.fails, 999), av: int(p.av, 23), col: int(p.col, 7), lang: LANGS.includes(p.lang) ? p.lang : 'pl',
    owner: p.guest && typeof p.owner === 'string' ? p.owner : undefined, guest: !!p.guest || undefined }));
  const host = players.find((p) => p.th === sha(token) && !p.guest);
  if (!host) return null;
  const room = createRoom(host, d.code);
  room.players = players; room.round = int(d.round, 9999);
  if (Array.isArray(d.bad)) for (const k of d.bad.slice(0, 200)) if (typeof k === 'string') room.bad.add(k.slice(0, 300));
  applySettings(room, d.settings || {});
  return { room, host };
}
function applySettings(room, m) {
  const s = room.settings;
  if (['pytania', 'slowa', 'wilkolak', 'czarne', 'kalambury', 'ranking', 'stol', 'agenci', ...cards.CARD_GAMES, ...party.PARTY_GAMES].includes(m.game)) s.game = m.game;
  if (['mix', 'milion', 'dycha'].includes(m.milionMode)) s.milionMode = m.milionMode;
  if (['czolo', 'reszta'].includes(m.czolkoMode)) s.czolkoMode = m.czolkoMode;
  if ([30, 60, 90].includes(m.czolkoTime)) s.czolkoTime = m.czolkoTime;
  if (m.czolkoCat === '' || party.WORD_CATS.includes(m.czolkoCat)) s.czolkoCat = m.czolkoCat;
  if ([0, 1, 2, 3].includes(m.level)) s.level = m.level;
  if (['solo', 'teams'].includes(m.falaMode)) s.falaMode = m.falaMode;
  if (['klasyk', 'impreza'].includes(m.panstwaMode)) s.panstwaMode = m.panstwaMode;
  if ([3, 5, 8].includes(m.panstwaRounds)) s.panstwaRounds = m.panstwaRounds;
  if (Array.isArray(m.panstwaCats)) s.panstwaCats = [...new Set(m.panstwaCats.map((x) => String(x || '').replace(/\s+/g, ' ').trim().slice(0, 30)).filter(Boolean))].slice(0, 6);
  if ([0, 800, 880].includes(m.tysiacBarrel)) s.tysiacBarrel = m.tysiacBarrel;
  if (['pl', 'en'].includes(m.zdanieDeck)) s.zdanieDeck = m.zdanieDeck;
  if (['words', 'emoji'].includes(m.agentsMode)) s.agentsMode = m.agentsMode;
  if (['mix', 'lata', 'kto', 'bingo'].includes(m.nutaMode)) s.nutaMode = m.nutaMode;
  if (Object.keys(nuta.POOLS).includes(m.nutaPool)) s.nutaPool = m.nutaPool;
  if (Object.keys(nuta.ERAS).includes(m.nutaEra)) s.nutaEra = m.nutaEra;
  if (nuta.STYLES.includes(m.nutaStyle)) s.nutaStyle = m.nutaStyle;
  for (const k of ['remote', 'percival', 'seer', 'doctor', 'impostorKnows', 'kalDraw', 'mordred', 'oberon', 'makaoQueen', 'makaoJack', 'makaoKings', 'panTakeAll']) if (typeof m[k] === 'boolean') s[k] = m[k];
  if (m.impostors === 'auto' || [1, 2, 3].includes(m.impostors)) s.impostors = m.impostors;
}

function send(ws, obj) {
  if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj));
}
// Gry z zegarem: serwer sam kończy etap, gdy minie czas.
function schedule(room) {
  clearTimeout(room.timer);
  const s = room.phase === 'show' && room.s;
  if (!s || !s.endAt) return;
  room.timer = setTimeout(() => {
    if (room.s !== s || room.phase !== 'show' || !s.endAt) return;
    if (s.kind === 'kalambury') { // koniec czasu: hasło się odsłania, punktów brak
      s.endAt = null; s.revealed = true;
      if (s.no >= s.total) s.over = true;
    } else party.expire(s);
    awardShow(room);
    broadcast(room);
  }, Math.max(0, s.endAt - Date.now()));
}
function broadcast(room) {
  schedule(room);
  room.lastActive = Date.now();
  for (const id of room.hold) if (!awaits(room, id)) room.hold.delete(id);
  for (const p of room.players) {
    if (!p.connected || !p.ws) continue;
    const local = room.players.filter((x) => x.owner === p.id);
    const as = local.find((x) => x.id === p.acting) || p;
    const v = view(room, as);
    v.hostSelf = room.hostId === p.id;
    if (local.length) v.local = [p, ...local].map((x) => ({ id: x.id, name: x.name, av: x.av, col: x.col }));
    if (v.hostSelf) v.backup = backup(room);
    send(p.ws, { t: 'state', me: as.id, room: withLang(v, p.lang) });
  }
  for (const ws of room.screens) send(ws, { t: 'state', me: 'tv', room: withLang({ ...view(room, { id: 'tv' }), tv: true }, 'pl') });
}
// po zmianie obecności: może brakowało już tylko tej osoby
function resettle(r) {
  if (r.cur && (r.phase === 'play' || r.phase === 'vote')) maybeAdvance(r);
  if (r.w) wolfProgress(r);
  replaceKiller(r, r.phase === 'show' && r.s);
  partySettle(r);
}

// ---------- connections ----------
wss.on('connection', (ws) => {
  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });
  ws.on('error', () => { /* zła lub za duża wiadomość: bez tego padłby cały serwer */ });
  let player = null;
  let room = null;

  const fail = (msg) => send(ws, { t: 'error', msg });

  let knocking = null; // pokój, w którym czekam na zgodę gospodarza
  let watched = null; // pokój oglądany na dużym ekranie
  function unknock() {
    if (!knocking) return;
    const r = knocking; knocking = null;
    for (const [id, k] of r.knocks) if (k.ws === ws) r.knocks.delete(id);
    if (rooms.has(r.code)) broadcast(r);
  }
  function attach(p, r) {
    r.knocks.delete(p.id);
    if (p.ws && p.ws !== ws) { try { p.ws.close(); } catch (e) { /* ignore */ } }
    p.ws = ws; p.connected = true; p.left = false; player = p; room = r;
    r.hold.delete(p.id);
    for (const g of r.players) if (g.owner === p.id) { g.connected = true; r.hold.delete(g.id); }
    if (r.ownerId === p.id) r.hostId = p.id;
    send(ws, { t: 'joined', token: p.token, code: r.code });
  }

  // błąd w jednej grze nie może wyłączyć serwera i skasować wszystkich pokoi
  ws.on('message', (raw) => {
    try { handle(raw); } catch (e) { console.error('blad obslugi wiadomosci:', e); }
  });
  function handle(raw) {
    let m;
    try { m = JSON.parse(raw); } catch (e) { return; }
    if (!m || typeof m.t !== 'string') return;

    if (m.t === 'ping') return send(ws, { t: 'pong' }); // telefon sprawdza po wybudzeniu, czy łącze żyje
    if (m.t === 'tv') { // duży ekran: ogląda, niczego tajnego nie dostaje
      const r = rooms.get(String(m.code || '').toUpperCase().trim());
      if (!r) return fail('Nie ma takiego pokoju.');
      if (watched) watched.screens.delete(ws);
      watched = r; r.screens.add(ws);
      return broadcast(r);
    }
    if (m.t === 'create' || m.t === 'join' || m.t === 'rejoin' || m.t === 'restore') unknock();
    if (m.t === 'restore') {
      const got = restore(m.data, m.token);
      if (!got) {
        const r = rooms.get(String((m.data || {}).code || ''));
        const p = r && r.players.find((x) => x.token === m.token || x.th === sha(m.token));
        if (!p) return send(ws, { t: 'gone' });
        attach(p, r);
        return broadcast(r);
      }
      got.host.token = m.token;
      attach(got.host, got.room);
      return broadcast(got.room);
    }
    if (m.t === 'create') {
      const name = cleanName(m.name);
      if (!name) return fail('Wpisz imię.');
      const p = { id: rid(), token: rid() + rid(), name, ws: null, connected: true, score: 0, fails: 0, av: 0, col: 0 };
      setAvatar(p, m);
      const r = createRoom(p);
      if (r && Array.isArray(m.bad)) for (const k of m.bad.slice(0, 200)) if (typeof k === 'string') r.bad.add(k.slice(0, 300));
      if (!r) return fail('Nie udało się utworzyć pokoju.');
      attach(p, r);
      return broadcast(r);
    }

    if (m.t === 'join') {
      const r = rooms.get(String(m.code || '').toUpperCase().trim());
      if (!r) return fail('Nie ma takiego pokoju.');
      const name = cleanName(m.name);
      if (!name) return fail('Wpisz imię.');
      const same = r.players.find((p) => p.name.toLowerCase() === name.toLowerCase());
      if (same) {
        if (same.connected) return fail('Ktoś o tym imieniu już jest w pokoju.');
        const enter = () => {
          setAvatar(same, m);
          same.token = rid() + rid();
          attach(same, r); // powrot po rozlaczeniu
          broadcast(r);
        };
        // W trakcie partii to miejsce ma tajne karty, więc bez własnego klucza wpuszcza dopiero gospodarz.
        if (r.phase === 'lobby' || !connected(r).length) return enter();
        const old = r.knocks.get(same.id);
        if (old && old.ws !== ws && old.ws.readyState === 1) return fail('Ktoś już prosi o wejście pod tym imieniem.');
        r.knocks.set(same.id, { ws, enter: () => { knocking = null; enter(); }, deny: () => { knocking = null; fail('Gospodarz cię nie wpuścił. Wpisz inne imię.'); } });
        knocking = r;
        fail('To imię ma rozłączony gracz. Jeśli to ty, poczekaj: gospodarz musi cię wpuścić.');
        return broadcast(r);
      }
      if (r.players.filter((p) => !p.left).length >= MAX_PLAYERS) return fail('Pokój jest pełny.');
      const p = { id: rid(), token: rid() + rid(), name, ws: null, connected: true, score: 0, fails: 0, av: 0, col: 0 };
      setAvatar(p, m, r.players);
      if (m.bot === bots.KEY) p.bot = true;
      r.players.push(p);
      attach(p, r);
      joinRunning(r, p.id);
      return broadcast(r);
    }

    if (m.t === 'rejoin') {
      const r = rooms.get(String(m.code || '').toUpperCase());
      const p = r && r.players.find((x) => !x.guest && (x.token === m.token || x.th === sha(m.token)));
      if (!p) return send(ws, { t: 'gone', noroom: !r });
      p.token = m.token;
      setLang(p, m);
      attach(p, r);
      return broadcast(r);
    }

    if (!player || !room) return;
    const primary = player;
    const isHost = room.hostId === primary.id;
    const c = room.cur;

    // na jednym telefonie może grać kilka osób: ruch idzie od tej, która jest teraz wybrana
    const actor = room.players.find((p) => p.owner === primary.id && p.id === primary.acting) || primary;
    act(m, actor, isHost, c);
  }
  function act(m, player, isHost, c) {
    const primary = room.players.find((p) => p.id === (player.owner || player.id)) || player;
    switch (m.t) {
      case 'lang': setLang(primary, m); break;
      case 'as': {
        primary.acting = room.players.some((p) => p.id === m.id && p.owner === primary.id) ? m.id : null;
        break;
      }
      case 'addguest': { // ktoś bez telefonu gra na tym
        if (room.phase !== 'lobby') return;
        const name = cleanName(m.name);
        if (!name) return fail('Wpisz imię.');
        if (room.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) return fail('Ktoś o tym imieniu już jest w pokoju.');
        if (room.players.length >= MAX_PLAYERS) return fail('Pokój jest pełny.');
        const g = { id: rid(), token: rid() + rid(), name, ws: null, connected: true, score: 0, fails: 0, av: pick([...Array(24).keys()]), col: pick([...Array(8).keys()]), owner: primary.id, guest: true, lang: primary.lang };
        setAvatar(g, {}, room.players);
        room.players.push(g);
        break;
      }
      case 'addbot': { // testowanie w pojedynkę: gracze, którzy klikają cokolwiek
        if (!isHost || room.phase !== 'lobby') return;
        const free = MAX_PLAYERS - room.players.filter((p) => !p.left).length;
        const n = Math.min(Number.isInteger(m.n) && m.n > 0 ? m.n : 1, free);
        if (n <= 0) return fail('Pokój jest pełny.');
        const taken = new Set(room.players.map((p) => p.name.toLowerCase()));
        room.botIds = room.botIds || new Set(room.players.filter((p) => p.bot).map((p) => p.id));
        for (let i = 0; i < n; i++) if (!bots.spawn(server.address().port, room.code, taken, room.botIds)) return fail('Za dużo botów na serwerze.');
        return;
      }
      case 'goon': { // gospodarz: gramy dalej bez rozłączonej osoby
        if (!isHost || !room.hold.delete(m.id)) return;
        resettle(room);
        break;
      }
      case 'rate': { // czy para pytań / słów była dobra; słabe wypadają
        if (room.phase !== 'result' || !c || !c.cards[player.id] || typeof m.ok !== 'boolean') return;
        const key = pairKey(c.game, c.item);
        room.rates[key] = room.rates[key] || {};
        room.rates[key][player.id] = m.ok ? 1 : -1;
        if (Object.values(room.rates[key]).reduce((a, b) => a + b, 0) < 0) room.bad.add(key); else room.bad.delete(key);
        break;
      }
      case 'draw': { // rysowane Kalambury
        const sh = room.s;
        if (room.phase !== 'show' || !sh || sh.kind !== 'kalambury' || !sh.draw || sh.revealed || sh.performerId !== player.id) return;
        let msg;
        if (m.clear === true) { sh.strokes = []; msg = { t: 'draw', clear: true }; }
        else {
          const pts = Array.isArray(m.pts) && m.pts.length <= 200 && m.pts.every((n) => Number.isInteger(n) && n >= 0 && n <= 1000) ? m.pts : null;
          if (!pts || sh.strokes.reduce((n, x) => n + x.length, 0) > 12000) return;
          if (m.start === true || !sh.strokes.length) sh.strokes.push([]);
          sh.strokes[sh.strokes.length - 1].push(...pts);
          msg = { t: 'draw', pts, start: m.start === true };
        }
        for (const p of room.players) if (p.ws && p.ws !== ws && p.connected) send(p.ws, msg);
        for (const sc of room.screens) send(sc, msg);
        return;
      }
      case 'kpick': {
        const sh = room.s;
        if (room.phase !== 'show' || !sh || sh.kind !== 'kalambury' || sh.performerId !== player.id || sh.word || sh.revealed) return;
        const o = sh.options[m.i];
        if (!o) return;
        Object.assign(sh, { word: o.word, cat: o.cat, level: o.level, startedAt: Date.now(), endAt: Date.now() + KAL_MS });
        break;
      }
      case 'rgorder': {
        const sh = room.s;
        if (room.phase !== 'show' || !sh || sh.kind !== 'ranking' || !sh.guess || sh.revealed || sh.rankerId === player.id) return;
        if (!isOrder(m.order, sh.items.length)) return;
        sh.guess = m.order.slice();
        break;
      }
      case 'settings': {
        if (!isHost || room.phase !== 'lobby') return;
        applySettings(room, m);
        break;
      }
      case 'letin': { // zgoda na powrót gracza bez jego klucza
        const k = isHost && room.knocks.get(m.id);
        if (!k) return;
        room.knocks.delete(m.id);
        const p = room.players.find((x) => x.id === m.id);
        if (m.ok === true && p && !p.connected && k.ws.readyState === 1) { k.enter(); return; }
        k.deny();
        break;
      }
      case 'start': {
        if (!isHost || room.phase !== 'lobby') return;
        const err = startRound(room);
        if (err) return fail(err);
        break;
      }
      case 'next': {
        if (!isHost || (room.phase !== 'result' && room.phase !== 'wend') || (room.phase === 'result' && c && c.pending)) return;
        const err = startRound(room);
        if (err) return fail(err);
        break;
      }
      case 'lobby': {
        if (!isHost) return;
        room.phase = 'lobby'; room.cur = null; room.w = null; room.s = null;
        dropLeft(room);
        break;
      }
      case 'apick': case 'avote': case 'asend': case 'areject': case 'aback': case 'acard': case 'akill': {
        if (room.phase !== 'show' || !room.s || room.s.kind !== 'stol') return;
        tableAction(room, room.s, player, isHost, m);
        break;
      }
      case 'gclue': case 'gopen': case 'gend': case 'gteam': case 'gcap': {
        if (room.phase !== 'show' || !room.s || room.s.kind !== 'agenci') return;
        const err = agentsAction(room, room.s, player, m);
        if (typeof err === 'string') return fail(err);
        break;
      }
      case 'p': { // ruch w grze rundowej
        if (room.phase !== 'show' || !room.s || !party.PARTY_GAMES.includes(room.s.kind)) return;
        m.lang = primary.lang;
        const err = party.action(room.s, player.id, isHost, m, liveIds(room));
        if (err) return fail(err);
        if (m.a === 'draft') return; // wpisywanie nie odświeża ekranu innym
        break;
      }
      case 'k': { // ruch w grze karcianej
        if (room.phase !== 'show' || !room.s || !cards.CARD_GAMES.includes(room.s.kind)) return;
        const err = cards.action(room.s, player.id, isHost, m, liveIds(room));
        if (err) return fail(err);
        break;
      }
      case 'snext': {
        const sh = room.s;
        if (room.phase !== 'show' || !sh) return;
        const active = sh.holderId || sh.performerId || sh.rankerId;
        if (!isHost && player.id !== active) return;
        // nowe rozdanie dopiero po końcu partii, żeby nie skasować jej przypadkiem
        if (isRounds(sh.kind) && !sh.over) return;
        // ostatnia runda Kalamburów bez odsłonięcia: najpierw wynik partii
        if (sh.kind === 'kalambury' && !sh.over && sh.no >= sh.total) { sh.revealed = true; sh.over = true; break; }
        const err = startShow(room);
        if (err) return fail(err);
        break;
      }
      case 'sknow': { // Czarne historie: ktoś zna zagadkę, więc losujemy inną dla tej samej osoby
        const sh = room.s;
        if (room.phase !== 'show' || !sh || sh.kind !== 'czarne' || sh.revealed) return;
        room.holdIdx -= 1;
        const err = startShow(room);
        if (err) return fail(err);
        break;
      }
      case 'rgmove': { // zdalnie: grupa układa wspólny typ
        const sh = room.s;
        if (room.phase !== 'show' || !sh || sh.kind !== 'ranking' || !sh.guess || sh.revealed || sh.rankerId === player.id) return;
        const i = sh.guess.indexOf(m.x); const j = i + (m.d === -1 ? -1 : 1);
        if (i < 0 || j < 0 || j >= sh.guess.length) return;
        [sh.guess[i], sh.guess[j]] = [sh.guess[j], sh.guess[i]];
        break;
      }
      case 'sreveal': {
        const sh = room.s;
        if (room.phase !== 'show' || !sh || sh.revealed || isRounds(sh.kind)) return;
        const active = sh.holderId || sh.performerId || sh.rankerId;
        if (player.id !== active && !isHost) return;
        if (sh.kind === 'ranking' && !sh.confirmed) return fail('Najpierw zatwierdź ranking.');
        sh.revealed = true;
        if (sh.kind === 'kalambury') { sh.endAt = null; sh.word = sh.word || sh.options[1].word; sh.cat = sh.cat || sh.options[1].cat; }
        if (sh.kind === 'kalambury' && sh.no >= sh.total) sh.over = true;
        break;
      }
      case 'kguess': { // kto zgadł: punkt dla niego i dla pokazującego
        const sh = room.s;
        if (room.phase !== 'show' || !sh || sh.kind !== 'kalambury' || sh.revealed || sh.performerId !== player.id) return;
        const who = room.players.find((p) => p.id === m.id && p.id !== player.id);
        if (!who) return;
        if (!sh.word || Date.now() > sh.endAt) return; // po czasie punktów nie ma
        sh.guessed = who.id; sh.revealed = true; sh.endAt = null;
        for (const id of [who.id, player.id]) sh.pts[id] = (sh.pts[id] || 0) + sh.level;
        if (sh.no >= sh.total) sh.over = true;
        break;
      }
      case 'rorder': {
        const sh = room.s;
        if (room.phase !== 'show' || !sh || sh.kind !== 'ranking' || sh.rankerId !== player.id || sh.confirmed || sh.revealed) return;
        if (!isOrder(m.order, sh.items.length)) return;
        sh.order = m.order.slice();
        break;
      }
      case 'rconfirm': {
        const sh = room.s;
        if (room.phase !== 'show' || !sh || sh.kind !== 'ranking' || sh.rankerId !== player.id || sh.revealed) return;
        sh.confirmed = !sh.confirmed;
        break;
      }
      case 'wact': {
        const w = room.w;
        if (room.phase !== 'night' || !w || !w.alive.has(player.id)) return;
        if (Date.now() < w.thinkUntil) return; // wszyscy klikają dopiero po czasie na zastanowienie
        if (!w.alive.has(m.target)) return;
        const hasOther = [...w.alive].some((id) => w.roles[id] !== 'wilk');
        if (hasOther && w.roles[player.id] === 'wilk' && w.roles[m.target] === 'wilk') return fail('Wilkołaki nie jedzą swoich.');
        if (w.roles[player.id] === 'lekarz' && m.target === w.lastHeal && w.alive.size > 1) return fail('Tej osoby pilnowałeś poprzedniej nocy. Wybierz kogoś innego.');
        w.acts[player.id] = m.target;
        wolfProgress(room);
        break;
      }
      case 'wready': {
        const w = room.w;
        if (room.phase !== 'day' || !w || !w.alive.has(player.id)) return;
        if (w.ready.has(player.id)) w.ready.delete(player.id); else w.ready.add(player.id);
        wolfProgress(room);
        break;
      }
      case 'wforce': {
        const w = room.w;
        if (!isHost || room.phase !== 'day' || !w) return;
        room.phase = 'wvote'; w.votes = {};
        break;
      }
      case 'wskip': { // gospodarz nie czeka na kogoś, kto się zawiesił
        const w = room.w;
        if (!isHost || !w) return;
        if (room.phase === 'night' && Date.now() >= w.thinkUntil) resolveNight(room);
        else if (room.phase === 'wvote') resolveLynch(room);
        else return;
        break;
      }
      case 'iguess': { // czy złapany impostor odgadł słowo załogi
        if (room.phase !== 'result' || !canJudge(room, player.id) || typeof m.ok !== 'boolean') return;
        c.result.stolen = m.ok;
        impostorPoints(room);
        break;
      }
      case 'endvote': {
        if (!isHost || room.phase !== 'vote' || !c) return;
        finishVote(room);
        break;
      }
      case 'wvote': {
        const w = room.w;
        if (room.phase !== 'wvote' || !w || !w.alive.has(player.id)) return;
        if (m.target !== NOBODY && (m.target === player.id || !w.alive.has(m.target))) return;
        w.votes[player.id] = m.target;
        wolfProgress(room);
        break;
      }
      case 'wnext': { // po pokazaniu wyniku glosowania -> noc
        const w = room.w;
        if (!isHost || room.phase !== 'wlynch' || !w) return;
        w.night += 1; w.acts = {}; w.seerResult = null; w.deaths = [];
        w.thinkUntil = Date.now() + THINK_MS;
        room.phase = 'night';
        break;
      }
      case 'ready': {
        if (room.phase !== 'play' || !c || !c.cards[player.id]) return;
        if (c.ready.has(player.id)) c.ready.delete(player.id); else c.ready.add(player.id);
        maybeAdvance(room);
        break;
      }
      case 'nextspeak': { // kolejna runda mowienia
        if (room.phase !== 'play' || !c || !isHost) return;
        c.speakRound += 1;
        c.ready.clear();
        c.order = shuffle(c.order);
        break;
      }
      case 'forcevote': {
        if (room.phase !== 'play' || !c || !isHost) return;
        toVote(room);
        break;
      }
      case 'vote': {
        if (room.phase !== 'vote' || !c || !c.cards[player.id]) return;
        if (m.target === player.id || !c.cards[m.target]) return;
        c.votes[player.id] = m.target;
        maybeAdvance(room);
        break;
      }
      case 'kick': {
        if (!isHost || room.phase !== 'lobby') return;
        const i = room.players.findIndex((p) => p.id === m.id && p.id !== player.id);
        if (i < 0) return;
        const [k] = room.players.splice(i, 1);
        send(k.ws, { t: 'gone' });
        room.players = room.players.filter((p) => p.owner !== k.id);
        break;
      }
      case 'leave': {
        if (player.guest) { // wychodzi tylko osoba „na doczepkę”
          if (room.phase === 'lobby') room.players.splice(room.players.indexOf(player), 1); else { player.left = true; player.connected = false; }
          primary.acting = null;
          resettle(room);
          break;
        }
        for (const g of room.players.filter((p) => p.owner === player.id)) {
          if (room.phase === 'lobby') room.players.splice(room.players.indexOf(g), 1); else { g.left = true; g.connected = false; }
        }
        const i = room.players.indexOf(player);
        player.connected = false;
        if (i >= 0 && room.phase === 'lobby') room.players.splice(i, 1);
        else { player.left = true; player.ws = null; }
        if (room.hostId === player.id) {
          const next = room.players.find((p) => p.connected && !p.bot);
          if (next) room.hostId = next.id;
        }
        if (room.ownerId === player.id) room.ownerId = room.hostId;
        send(ws, { t: 'gone' });
        const r = room; const gone = primary.id; room = null; leave();
        if (r.players.every((p) => p.left || p.bot)) { // same boty nie trzymają pokoju
          rooms.delete(r.code);
          for (const p of r.players) if (p.bot) send(p.ws, { t: 'gone' });
          return;
        }
        r.hold.delete(gone);
        wolfLeave(r, gone);
        resettle(r);
        broadcast(r);
        return;
      }
      default: return;
    }
    awardShow(room);
    broadcast(room);
  }

  function leave() { player = null; room = null; }
  ws.on('close', () => {
    unknock();
    if (watched) watched.screens.delete(ws);
    if (!player || !room) return;
    const r = room;
    if (player.ws === ws) {
      player.connected = false;
      // gra stoi i czeka: o tym, czy grać bez tej osoby, decyduje gospodarz
      for (const p of r.players) if (p === player || p.owner === player.id) { p.connected = false; if (awaits(r, p.id)) r.hold.add(p.id); }
    }
    if (r.hostId === player.id) {
      const next = r.players.find((p) => p.connected && !p.bot);
      if (next) r.hostId = next.id;
    }
    resettle(r);
    broadcast(r);
  });
});

// keepalive + sprzatanie starych pokoi
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) { ws.terminate(); continue; }
    ws.isAlive = false;
    ws.ping();
  }
  const now = Date.now();
  for (const [code, r] of rooms) {
    if (!connected(r).length && now - r.lastActive > 30 * 60 * 1000) rooms.delete(code);
    else if (now - r.lastActive > 6 * 3600 * 1000) rooms.delete(code);
  }
}, 25000);

if (require.main === module) {
  server.listen(PORT, () => console.log('party-app na porcie ' + PORT));
}
module.exports = { server, rooms, withLang };

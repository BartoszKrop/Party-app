'use strict';
// Party-app: serwer gier imprezowych (Impostor pytania / Impostor slowa).
// Jedyna zaleznosc: ws. Stan pokoi trzymany w pamieci.

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 3000;
const QUESTIONS = require('./data/questions.json');
const WORDS = require('./data/words.json');

const PUBLIC = path.join(__dirname, 'public');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

const server = http.createServer((req, res) => {
  let urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
  if (urlPath === '/health') { res.writeHead(200); return res.end('ok'); }
  if (urlPath === '/') urlPath = '/index.html';
  const file = path.normalize(path.join(PUBLIC, urlPath));
  if (!file.startsWith(PUBLIC)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('404'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
    res.end(data);
  });
});

const wss = new WebSocketServer({ server, maxPayload: 4096 });

// ---------- helpers ----------
const rooms = new Map();
const MAX_PLAYERS = 16;
const MIN_PLAYERS = 3;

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
const connected = (room) => room.players.filter((p) => p.connected);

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

// ---------- rooms ----------
function createRoom(host) {
  const code = newCode();
  if (!code) return null;
  const room = {
    code,
    hostId: host.id,
    phase: 'lobby', // lobby | play | vote | result
    settings: { game: 'pytania', impostors: 'auto', impostorKnows: true },
    players: [host],
    round: 0,
    usedQ: new Set(),
    usedW: new Set(),
    cur: null,
    lastActive: Date.now(),
  };
  rooms.set(code, room);
  return room;
}

function startRound(room) {
  const players = connected(room);
  if (players.length < MIN_PLAYERS) return 'Potrzeba min. ' + MIN_PLAYERS + ' graczy.';
  const game = room.settings.game;
  const pool = game === 'pytania' ? QUESTIONS : WORDS;
  const used = game === 'pytania' ? room.usedQ : room.usedW;
  let idxs = pool.map((_, i) => i).filter((i) => !used.has(i));
  if (!idxs.length) { used.clear(); idxs = pool.map((_, i) => i); }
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

function maybeAdvance(room) {
  const c = room.cur;
  if (!c) return;
  const alive = connected(room);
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
  const gains = {};
  const add = (id, n) => { gains[id] = (gains[id] || 0) + n; };
  for (const [voter, target] of Object.entries(c.votes)) {
    if (c.impIds.includes(target) && !c.impIds.includes(voter)) add(voter, 1);
  }
  for (const id of c.impIds) if (id !== ejected) add(id, 2);
  for (const p of room.players) if (gains[p.id]) p.score += gains[p.id];
  c.result = { tally, ejected, caught: !!caught, gains };
  room.phase = 'result';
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
    minPlayers: MIN_PLAYERS,
    players: room.players.map((p) => ({
      id: p.id, name: p.name, connected: p.connected, score: p.score,
      ready: !!(c && room.phase === 'play' && c.ready.has(p.id)),
      voted: !!(c && room.phase === 'vote' && c.votes[p.id]),
      imp: showRoles && c ? c.impIds.includes(p.id) : undefined,
    })),
    impostorsNow: impostorCount(room),
  };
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
    v.result = {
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

function send(ws, obj) {
  if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj));
}
function broadcast(room) {
  room.lastActive = Date.now();
  for (const p of room.players) {
    if (p.connected && p.ws) send(p.ws, { t: 'state', me: p.id, room: view(room, p) });
  }
}

// ---------- connections ----------
wss.on('connection', (ws) => {
  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });
  let player = null;
  let room = null;

  const fail = (msg) => send(ws, { t: 'error', msg });

  function attach(p, r) {
    if (p.ws && p.ws !== ws) { try { p.ws.close(); } catch (e) { /* ignore */ } }
    p.ws = ws; p.connected = true; player = p; room = r;
    send(ws, { t: 'joined', token: p.token, code: r.code });
  }

  ws.on('message', (raw) => {
    let m;
    try { m = JSON.parse(raw); } catch (e) { return; }
    if (!m || typeof m.t !== 'string') return;

    if (m.t === 'create') {
      const name = cleanName(m.name);
      if (!name) return fail('Wpisz imię.');
      const p = { id: rid(), token: rid() + rid(), name, ws: null, connected: true, score: 0 };
      const r = createRoom(p);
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
        attach(same, r); // powrot po rozlaczeniu
        return broadcast(r);
      }
      if (r.phase !== 'lobby') return fail('Gra już trwa. Poczekaj na koniec rundy.');
      if (r.players.length >= MAX_PLAYERS) return fail('Pokój jest pełny.');
      const p = { id: rid(), token: rid() + rid(), name, ws: null, connected: true, score: 0 };
      r.players.push(p);
      attach(p, r);
      return broadcast(r);
    }

    if (m.t === 'rejoin') {
      const r = rooms.get(String(m.code || '').toUpperCase());
      const p = r && r.players.find((x) => x.token === m.token);
      if (!p) return send(ws, { t: 'gone' });
      attach(p, r);
      return broadcast(r);
    }

    if (!player || !room) return;
    const isHost = room.hostId === player.id;
    const c = room.cur;

    switch (m.t) {
      case 'settings': {
        if (!isHost || room.phase !== 'lobby') return;
        const s = room.settings;
        if (m.game === 'pytania' || m.game === 'slowa') s.game = m.game;
        if (m.impostors === 'auto' || [1, 2, 3].includes(m.impostors)) s.impostors = m.impostors;
        if (typeof m.impostorKnows === 'boolean') s.impostorKnows = m.impostorKnows;
        break;
      }
      case 'start': {
        if (!isHost || room.phase !== 'lobby') return;
        const err = startRound(room);
        if (err) return fail(err);
        break;
      }
      case 'next': {
        if (!isHost || room.phase !== 'result') return;
        const err = startRound(room);
        if (err) return fail(err);
        break;
      }
      case 'lobby': {
        if (!isHost) return;
        room.phase = 'lobby'; room.cur = null;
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
        break;
      }
      case 'leave': {
        const i = room.players.indexOf(player);
        if (i >= 0) room.players.splice(i, 1);
        if (room.hostId === player.id) {
          const next = room.players.find((p) => p.connected);
          if (next) room.hostId = next.id;
        }
        send(ws, { t: 'gone' });
        const r = room; player = null; room = null;
        if (!r.players.length) rooms.delete(r.code); else broadcast(r);
        return;
      }
      default: return;
    }
    broadcast(room);
  });

  ws.on('close', () => {
    if (!player || !room) return;
    if (player.ws === ws) player.connected = false;
    const r = room;
    if (r.hostId === player.id) {
      const next = r.players.find((p) => p.connected);
      if (next) r.hostId = next.id;
    }
    // po rozlaczeniu moze to byc ostatni brakujacy glos / gotowosc
    if (r.cur && (r.phase === 'play' || r.phase === 'vote')) maybeAdvance(r);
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
module.exports = { server, rooms };

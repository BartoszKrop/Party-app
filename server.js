'use strict';
// Serwer „Gierek imprezowych”: połączenia, wejście do pokoju, lobby. Jedyna zależność: ws. Stan jest w pamięci.
// Mapa kodu i spis wiadomości: CLAUDE.md. Gry: games/, pokój: lib/room.js, pliki strony: lib/static.js.
const { WebSocketServer } = require('ws');
const { rid, connected } = require('./lib/util');
const { LANGS, withLang } = require('./lib/i18n');
const { server } = require('./lib/static');
const { rooms, createRoom, startRound, toLobby, awardShow, joinRunning, settle, view, MESSAGES } = require('./lib/room');
const party = require('./games/party');
const { PLAYABLE } = require('./public/games');

const PORT = process.env.PORT || 3000;
const MAX_PLAYERS = 16;
const wss = new WebSocketServer({ server, maxPayload: 4096 });

// ---------- gracz ----------
const cleanName = (s) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, 18);
function setLang(p, m) { if (LANGS.includes(m.lang)) p.lang = m.lang; }
// awatar: numer obrazka i koloru z list AV i COL w public/ui.js
function setAvatar(p, m) {
  setLang(p, m);
  const ok = (x, n) => Number.isInteger(x) && x >= 0 && x < n;
  if (ok(m.av, 24)) p.av = m.av;
  if (ok(m.col, 8)) p.col = m.col;
}
function newPlayer(m) {
  const p = { id: rid(), token: rid() + rid(), name: cleanName(m.name), ws: null, connected: true, score: 0, fails: 0, av: 0, col: 0 };
  setAvatar(p, m);
  return p;
}
// korona przechodzi na kogoś połączonego
function passCrown(room, player) {
  if (room.hostId !== player.id) return;
  const next = room.players.find((p) => p.connected);
  if (next) room.hostId = next.id;
}

// ---------- wysyłanie ----------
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
    party.expire(s);
    awardShow(room);
    broadcast(room);
  }, Math.max(0, s.endAt - Date.now()));
}
function broadcast(room) {
  schedule(room);
  room.lastActive = Date.now();
  for (const p of room.players) {
    if (p.connected && p.ws) send(p.ws, { t: 'state', me: p.id, room: withLang(view(room, p), p.lang) });
  }
}

// ---------- wiadomości lobby ----------
// Ustawienia gospodarza: nazwa → czy wartość jest dozwolona. Domyślne wartości: createRoom w lib/room.js.
const oneOf = (...list) => (v) => list.includes(v);
const flag = (v) => typeof v === 'boolean';
const SETTINGS = {
  game: oneOf(...PLAYABLE),
  remote: flag, // gracie zdalnie, przez rozmowę
  impostors: oneOf('auto', 1, 2, 3), // także liczba wilkołaków
  impostorKnows: flag, seer: flag, doctor: flag, percival: flag,
  milionMode: oneOf('mix', 'milion', 'dycha'),
  czolkoMode: oneOf('czolo', 'reszta'),
  panstwaMode: oneOf('klasyk', 'impreza'),
};
// Wynik jak w MESSAGES (lib/room.js): undefined = odśwież wszystkim, false = zignoruj, tekst = błąd.
const LOBBY = {
  lang({ player }, m) { setLang(player, m); },
  settings({ room, isHost }, m) {
    if (!isHost || room.phase !== 'lobby') return false;
    for (const [k, ok] of Object.entries(SETTINGS)) if (ok(m[k])) room.settings[k] = m[k];
  },
  start({ room, isHost }) {
    if (!isHost || room.phase !== 'lobby') return false;
    return startRound(room) || undefined;
  },
  next({ room, isHost }) { // następna runda Impostora albo Wilkołaka
    if (!isHost || (room.phase !== 'result' && room.phase !== 'wend')) return false;
    if (room.phase === 'result' && room.cur && room.cur.pending) return false;
    return startRound(room) || undefined;
  },
  lobby({ room, isHost }) {
    if (!isHost) return false;
    toLobby(room);
  },
  letin({ room, isHost }, m) { // zgoda na powrót gracza bez jego klucza
    const k = isHost && room.knocks.get(m.id);
    if (!k) return false;
    room.knocks.delete(m.id);
    const p = room.players.find((x) => x.id === m.id);
    if (m.ok === true && p && !p.connected && k.ws.readyState === 1) { k.enter(); return false; }
    k.deny();
  },
  kick({ room, player, isHost }, m) {
    if (!isHost || room.phase !== 'lobby') return false;
    const i = room.players.findIndex((p) => p.id === m.id && p.id !== player.id);
    if (i < 0) return false;
    const [k] = room.players.splice(i, 1);
    send(k.ws, { t: 'gone' });
  },
};
const HANDLERS = new Map(Object.entries({ ...LOBBY, ...MESSAGES }));

// ---------- połączenia ----------
wss.on('connection', (ws) => {
  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });
  ws.on('error', () => { /* zła lub za duża wiadomość: bez tego padłby cały serwer */ });
  let player = null;
  let room = null;

  const fail = (msg) => send(ws, { t: 'error', msg });

  let knocking = null; // pokój, w którym czekam na zgodę gospodarza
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

    if (m.t === 'create' || m.t === 'join' || m.t === 'rejoin') unknock();
    // wejście do pokoju; reszta wiadomości działa dopiero w pokoju, przez HANDLERS
    if (m.t === 'create') {
      const name = cleanName(m.name);
      if (!name) return fail('Wpisz imię.');
      const p = newPlayer(m);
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
      const p = newPlayer(m);
      r.players.push(p);
      attach(p, r);
      joinRunning(r, p.id);
      return broadcast(r);
    }

    if (m.t === 'rejoin') {
      const r = rooms.get(String(m.code || '').toUpperCase());
      const p = r && r.players.find((x) => x.token === m.token);
      if (!p) return send(ws, { t: 'gone' });
      setLang(p, m);
      attach(p, r);
      return broadcast(r);
    }

    if (!player || !room) return;
    if (m.t === 'leave') return leave();
    const handler = HANDLERS.get(m.t);
    if (!handler) return;
    const out = handler({ room, player, isHost: room.hostId === player.id }, m);
    if (typeof out === 'string') return fail(out);
    if (out === false) return;
    awardShow(room);
    broadcast(room);
  }

  function leave() {
    const i = room.players.indexOf(player);
    player.connected = false;
    if (i >= 0 && room.phase === 'lobby') room.players.splice(i, 1);
    else { player.left = true; player.ws = null; }
    passCrown(room, player);
    if (room.ownerId === player.id) room.ownerId = room.hostId;
    send(ws, { t: 'gone' });
    const r = room; const gone = player.id; player = null; room = null;
    if (r.players.every((p) => p.left)) { rooms.delete(r.code); return; }
    settle(r, gone);
    broadcast(r);
  }

  ws.on('close', () => {
    unknock();
    if (!player || !room) return;
    if (player.ws === ws) player.connected = false;
    const r = room;
    passCrown(r, player);
    settle(r);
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
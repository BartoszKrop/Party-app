'use strict';
// Pokój: tworzenie, rozdanie, widok dla gracza, punkty wieczoru. Same zasady gier są w games/.
// Pokój ma jeden z trzech stanów gry: room.cur (Impostor), room.w (Wilkołak), room.s (wszystkie z listy SHOW).
const { connected, liveIds } = require('./util');
const { GAMES, SHOW } = require('../public/games');
const impostor = require('../games/impostor');
const wolf = require('../games/wolf');
const narrator = require('../games/narrator');
const table = require('../games/table');
const agents = require('../games/agents');
const party = require('../games/party');
const cards = require('../games/cards');

const rooms = new Map();
const MIN_PLAYERS = 1; // do testów; zalecana liczba osób (min) jest w public/games.js

// Moduły gier z room.s. Każdy ma:
//   start(room, ids) → stan albo tekst błędu; view(room, s, me, out) dopisuje do out tylko to, co `me` może widzieć;
//   result(s) → { win, lose } po końcu partii albo null; opcjonalnie join(room, s, id), settle(room, s), messages.
// cards.js i party.js nie znają pokoju (testy wołają je wprost), więc dostają tu przejściówki.
const MODULES = {
  narrator, table, agents,
  cards: {
    start: (room, ids) => cards.start(room.settings.game, ids),
    view: (room, s, me, out) => cards.view(s, me.id, out),
    result: (s) => (s.over ? cards.result(s) : null),
    messages: {
      k({ room, player, isHost }, m) { // ruch w grze karcianej, m.a = rodzaj ruchu
        if (room.phase !== 'show' || !room.s || GAMES[room.s.kind].group !== 'cards') return false;
        return cards.action(room.s, player.id, isHost, m, liveIds(room)) || undefined;
      },
    },
  },
  party: {
    start(room, ids) {
      room.mem = room.mem || {};
      const plOnly = connected(room).every((p) => (p.lang || 'pl') === 'pl');
      return party.start(room.settings.game, ids, room.mem, { ...room.settings, plOnly });
    },
    view: (room, s, me, out) => party.view(s, me.id, out),
    result: (s) => (s.over ? party.result(s) : null),
    join: (room, s, id) => party.addSeat(s, id),
    settle: (room, s) => party.settle(s, liveIds(room)),
    messages: {
      p({ room, player, isHost }, m) { // ruch w grze rundowej, m.a = rodzaj ruchu
        if (room.phase !== 'show' || !room.s || GAMES[room.s.kind].group !== 'party') return false;
        m.lang = player.lang;
        const err = party.action(room.s, player.id, isHost, m, liveIds(room));
        if (err) return err;
        if (m.a === 'draft') return false; // wpisywanie nie odświeża ekranu innym
      },
    },
  },
};
const moduleOf = (s) => MODULES[GAMES[s.kind].group];

function newCode() {
  const letters = 'ABCDEFGHJKLMNPRSTUWXYZ'; // bez mylacych I, O, Q, V
  for (let n = 0; n < 200; n++) {
    let c = '';
    for (let i = 0; i < 4; i++) c += letters[Math.floor(Math.random() * letters.length)];
    if (!rooms.has(c)) return c;
  }
  return null;
}
function createRoom(host) {
  const code = newCode();
  if (!code) return null;
  const room = {
    code,
    hostId: host.id,
    ownerId: host.id, // komu oddać koronę, gdy wróci po zerwaniu połączenia
    phase: 'lobby', // lobby | play, vote, result (Impostor) | night, day, wvote, wlynch, wend (Wilkołak) | show (reszta)
    settings: { game: 'pytania', remote: false, // remote: gracie na odległość, przez rozmowę
       impostors: 'auto', impostorKnows: true, seer: true, doctor: true, percival: true, milionMode: 'mix', czolkoMode: 'czolo', panstwaMode: 'klasyk' },
    players: [host],
    round: 0,
    used: {}, // treści, które już były, osobno dla każdej gry
    cur: null, w: null, s: null,
    knocks: new Map(), // kto prosi o wpuszczenie na miejsce rozłączonego gracza
    lastActive: Date.now(),
  };
  rooms.set(code, room);
  return room;
}

// ---------- rozdanie ----------
// Kto wyszedł w trakcie gry, zostaje na liście (żeby gra znała jego imię) do następnego rozdania.
function dropLeft(room) { room.players = room.players.filter((p) => !p.left); }
function startRound(room) { // zwraca tekst błędu albo null
  dropLeft(room);
  if (connected(room).length < MIN_PLAYERS) return 'Potrzeba min. ' + MIN_PLAYERS + ' graczy.';
  const { game } = room.settings;
  if (game === 'wilkolak') return wolf.start(room);
  if (!SHOW.includes(game)) return impostor.start(room);
  const s = MODULES[GAMES[game].group].start(room, connected(room).map((p) => p.id));
  if (typeof s === 'string') return s;
  room.round += 1;
  room.cur = null; room.w = null;
  room.s = s;
  room.phase = 'show';
  return null;
}
function toLobby(room) {
  room.phase = 'lobby'; room.cur = null; room.w = null; room.s = null;
  dropLeft(room);
}

// ---------- punkty wieczoru: wygrana +1 pkt, przegrana +1 czaszka ----------
// (Impostor i Wilkołak liczą swoje same, bo nie mają room.s)
function awardShow(room) {
  const s = room.s;
  const r = s && !s.awarded && moduleOf(s).result(s);
  if (!r) return;
  s.awarded = true;
  for (const p of room.players) {
    if (r.win.includes(p.id)) p.score += 1;
    if (r.lose.includes(p.id)) p.fails += 1;
  }
}

// ---------- gracze wchodzą i wychodzą w trakcie ----------
// Kto doszedł: gdzie się da, gra od razu, w reszcie ogląda do następnego rozdania.
function joinRunning(room, id) {
  const s = room.phase === 'show' && room.s;
  if (s && moduleOf(s).join) moduleOf(s).join(room, s, id);
}
// Kogoś ubyło: może brakowało już tylko jego głosu, ruchu albo odpowiedzi.
function settle(room, leftId) {
  impostor.settle(room);
  if (leftId) wolf.leave(room, leftId);
  wolf.settle(room);
  if (room.phase !== 'show' || !room.s || !moduleOf(room.s).settle) return;
  moduleOf(room.s).settle(room, room.s);
  awardShow(room);
}
function watching(room, id) {
  const s = room.s;
  if (room.phase === 'play' || room.phase === 'vote') return !room.cur.cards[id];
  if (['night', 'day', 'wvote', 'wlynch'].includes(room.phase)) return !room.w.roles[id];
  if (room.phase !== 'show' || !s) return false;
  if (s.seats) return !s.seats.includes(id);
  return !!s.teams && !s.teams[id];
}

// ---------- widok pokoju dla jednego gracza ----------
function view(room, me) {
  const c = room.cur;
  const showRoles = room.phase === 'result';
  const v = {
    code: room.code,
    phase: room.phase,
    hostId: room.hostId,
    settings: room.settings,
    round: room.round,
    watching: watching(room, me.id),
    minPlayers: MIN_PLAYERS,
    players: room.players.map((p) => ({
      id: p.id, name: p.name, connected: p.connected, score: p.score, fails: p.fails, av: p.av, col: p.col, lang: p.lang || 'pl',
      ready: !!(c && room.phase === 'play' && c.ready.has(p.id)),
      voted: !!(c && room.phase === 'vote' && c.votes[p.id]),
      imp: showRoles && c && !c.pending ? c.impIds.includes(p.id) : undefined,
    })),
    knocks: room.hostId === me.id ? [...room.knocks.keys()].map((id) => room.players.find((p) => p.id === id && !p.connected)).filter(Boolean).map((p) => ({ id: p.id, name: p.name })) : [],
    impostorsNow: (room.settings.game === 'wilkolak' ? wolf : impostor).count(room),
  };
  if (room.phase === 'show') {
    v.s = { kind: room.s.kind, revealed: room.s.revealed };
    moduleOf(room.s).view(room, room.s, me, v.s);
    return v;
  }
  if (room.phase === 'lobby') return v;
  return room.w ? wolf.view(room, me, v) : impostor.view(room, me, v);
}

// ---------- ruchy wspólne dla gier z room.s ----------
const messages = {
  snext({ room, player, isHost }) { // następna runda albo „Jeszcze raz”
    const s = room.phase === 'show' && room.s;
    if (!s || (!isHost && player.id !== activeId(s))) return false;
    // nowe rozdanie dopiero po końcu partii, żeby nie skasować jej przypadkiem
    if (['cards', 'party'].includes(GAMES[s.kind].group) && !s.over) return false;
    // ostatnia runda Kalamburów bez odsłonięcia: najpierw wynik partii
    if (s.kind === 'kalambury' && !s.over && s.no >= s.total) { s.revealed = true; s.over = true; return; }
    return startRound(room) || undefined;
  },
  sreveal({ room, player, isHost }) { // pokaż wszystkim rozwiązanie, hasło albo ranking
    const s = room.phase === 'show' && room.s;
    if (!s || s.revealed || ['cards', 'party'].includes(GAMES[s.kind].group)) return false;
    if (player.id !== activeId(s) && !isHost) return false;
    if (s.kind === 'ranking' && !s.confirmed) return 'Najpierw zatwierdź ranking.';
    s.revealed = true;
    if (s.kind === 'kalambury' && s.no >= s.total) s.over = true;
  },
  sknow({ room }) { // Czarne historie: ktoś zna zagadkę, więc losujemy inną dla tej samej osoby
    const s = room.phase === 'show' && room.s;
    if (!s || s.kind !== 'czarne' || s.revealed) return false;
    room.holdIdx -= 1;
    return startRound(room) || undefined;
  },
};
const activeId = (s) => s.holderId || s.performerId || s.rankerId; // kto prowadzi rundę w grach narratora

// Wszystkie wiadomości z gier: { typ: (ctx, m) => wynik }, ctx = { room, player, isHost }.
// Wynik: undefined = odśwież wszystkim, false = zignoruj, tekst = błąd dla tego gracza.
const MESSAGES = Object.assign({}, messages, impostor.messages, wolf.messages, ...Object.values(MODULES).map((x) => x.messages));

module.exports = { rooms, createRoom, startRound, toLobby, awardShow, joinRunning, settle, view, MESSAGES };

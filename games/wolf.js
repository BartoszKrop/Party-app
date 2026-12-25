'use strict';
// Wilkołak. Stan: room.w, fazy: night → day → wvote → wlynch → night…, koniec: wend.
const { pick, shuffle, connected } = require('../lib/util');

const THINK_MS = Number(process.env.WOLF_THINK_MS || 10000); // czas na zastanowienie w nocy

function wolfCount(room) {
  const n = connected(room).length;
  const auto = n <= 7 ? 1 : n <= 11 ? 2 : 3;
  const want = room.settings.impostors === 'auto' ? auto : room.settings.impostors;
  return Math.max(1, Math.min(want, Math.floor((n - 1) / 2)));
}
function start(room) {
  const players = connected(room);
  const n = players.length;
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
    deaths: [], ready: new Set(), votes: {}, lynch: null, winner: null, thinkUntil: Date.now() + THINK_MS,
  };
  room.phase = 'night';
  return null;
}
// Kto wyszedł z gry, znika z wioski; bez tego jego głos i parzystość blokowałyby koniec.
function leave(room, id) {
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
const wAliveConn = (room) => wAlive(room).filter((p) => p.connected);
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
  w.lynch = { ejected, role: ejected ? w.roles[ejected] : null, nobody: top.length === 1 && top[0] === NOBODY, tally };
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
function view(room, me, v) {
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
  return v;
}

const messages = {
  wact({ room, player }, m) {
    const w = room.w;
    if (room.phase !== 'night' || !w || !w.alive.has(player.id)) return false;
    if (Date.now() < w.thinkUntil) return false; // wszyscy klikają dopiero po czasie na zastanowienie
    if (!w.alive.has(m.target)) return false;
    const hasOther = [...w.alive].some((id) => w.roles[id] !== 'wilk');
    if (hasOther && w.roles[player.id] === 'wilk' && w.roles[m.target] === 'wilk') return 'Wilkołaki nie jedzą swoich.';
    if (w.roles[player.id] === 'lekarz' && m.target === w.lastHeal && w.alive.size > 1) return 'Tej osoby pilnowałeś poprzedniej nocy. Wybierz kogoś innego.';
    w.acts[player.id] = m.target;
    wolfProgress(room);
  },
  wready({ room, player }) {
    const w = room.w;
    if (room.phase !== 'day' || !w || !w.alive.has(player.id)) return false;
    if (w.ready.has(player.id)) w.ready.delete(player.id); else w.ready.add(player.id);
    wolfProgress(room);
  },
  wforce({ room, isHost }) {
    if (!isHost || room.phase !== 'day' || !room.w) return false;
    room.phase = 'wvote'; room.w.votes = {};
  },
  wskip({ room, isHost }) { // gospodarz nie czeka na kogoś, kto się zawiesił
    const w = room.w;
    if (!isHost || !w) return false;
    if (room.phase === 'night' && Date.now() >= w.thinkUntil) resolveNight(room);
    else if (room.phase === 'wvote') resolveLynch(room);
    else return false;
  },
  wvote({ room, player }, m) {
    const w = room.w;
    if (room.phase !== 'wvote' || !w || !w.alive.has(player.id)) return false;
    if (m.target !== NOBODY && (m.target === player.id || !w.alive.has(m.target))) return false;
    w.votes[player.id] = m.target;
    wolfProgress(room);
  },
  wnext({ room, isHost }) { // po pokazaniu wyniku głosowania -> noc
    const w = room.w;
    if (!isHost || room.phase !== 'wlynch' || !w) return false;
    w.night += 1; w.acts = {}; w.seerResult = null; w.deaths = [];
    w.thinkUntil = Date.now() + THINK_MS;
    room.phase = 'night';
  },
};

module.exports = { start, view, leave, settle: wolfProgress, messages, count: wolfCount };

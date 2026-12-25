'use strict';
// Okrągły Stół: ukryte role, misje i sabotaż. Stan: room.s, etapy: pick → (vote, tylko zdalnie) → quest → … → assassin → end.
const { shuffle, liveIds } = require('../lib/util');
const { GAMES } = require('../public/games');

const MAX = GAMES.stol.max;
const TEAM_SIZES = { 5: [2, 3, 2, 3, 3], 6: [2, 3, 4, 3, 4], 7: [2, 3, 3, 4, 4], 8: [3, 4, 4, 5, 5], 9: [3, 4, 4, 5, 5], 10: [3, 4, 4, 5, 5] };
const EVIL = { 1: 0, 2: 1, 3: 1, 4: 1, 5: 2, 6: 2, 7: 3, 8: 3, 9: 3, 10: 4 };
function start(room, ids) {
  const n = ids.length;
  if (n > MAX) return 'Okrągły Stół: maks. ' + MAX + ' graczy.';
  const nEvil = EVIL[n];
  const mixed = shuffle(ids);
  const evil = mixed.slice(0, nEvil);
  const good = mixed.slice(nEvil);
  const extra = room.settings.percival !== false && nEvil >= 2 && good.length >= 2;
  const roles = {};
  good.forEach((id, i) => { roles[id] = i === 0 ? 'merlin' : (i === 1 && extra ? 'percival' : 'rycerz'); });
  evil.forEach((id, i) => { roles[id] = i === 0 ? 'zabojca' : (i === 1 && extra ? 'morgana' : 'slugus'); });
  return { kind: 'stol', roles, seats: shuffle(ids), leader: 0, quest: 0, results: [], rejects: 0,
    sizes: (TEAM_SIZES[n] || TEAM_SIZES[5]).map((x) => Math.min(x, n)),
    stage: 'pick', team: [], cards: {}, winner: null, reason: '', revealed: false,
    remote: !!room.settings.remote, votes: {}, lastVote: null };
}
const isEvil = (r) => r === 'zabojca' || r === 'morgana' || r === 'slugus';
const failsNeeded = (s) => (s.seats.length >= 7 && s.quest === 3 ? 2 : 1);
function endTable(s, winner, reason) { s.stage = 'end'; s.winner = winner; s.reason = reason; s.revealed = true; }
function nextLeader(s) { s.leader = (s.leader + 1) % s.seats.length; s.team = []; s.cards = {}; s.votes = {}; s.stage = 'pick'; }
function rejectTeam(s) {
  s.rejects += 1;
  if (s.rejects >= 5) endTable(s, 'zli', 'Pięć odrzuconych składów z rzędu.');
  else nextLeader(s);
}
// zdalnie: głosy nad składem liczy apka, gdy oddadzą je wszyscy połączeni
function settle(room, s) {
  if (s.stage !== 'vote' || !Object.keys(s.votes).length) return;
  const live = liveIds(room);
  if (!s.seats.every((id) => s.votes[id] !== undefined || !live.has(id))) return;
  const all = Object.values(s.votes); const yes = all.filter(Boolean).length;
  s.lastVote = { ok: yes > all.length / 2, votes: s.votes, team: s.team.slice() };
  if (s.lastVote.ok) { s.stage = 'quest'; s.cards = {}; } else rejectTeam(s);
}
function action(room, s, player, isHost, m) {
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
    settle(room, s);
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
        if (Object.values(s.roles).includes('zabojca')) s.stage = 'assassin';
        else endTable(s, 'dobrzy', 'Trzy udane misje.');
        return;
      }
      s.quest += 1;
      nextLeader(s);
    }
  } else if (m.t === 'akill' && s.stage === 'assassin' && s.roles[player.id] === 'zabojca' && s.roles[m.id] && !isEvil(s.roles[m.id])) {
    if (s.roles[m.id] === 'merlin') endTable(s, 'zli', 'Zabójca trafił Merlina.');
    else endTable(s, 'dobrzy', 'Zabójca nie trafił Merlina.');
  }
}
function view(room, s, me, out) {
  const role = s.roles[me.id] || null;
  const ids = Object.keys(s.roles);
  let sees = [];
  if (role === 'merlin') sees = ids.filter((id) => isEvil(s.roles[id]));
  else if (role === 'percival') sees = ids.filter((id) => s.roles[id] === 'merlin' || s.roles[id] === 'morgana');
  else if (role && isEvil(role)) sees = ids.filter((id) => id !== me.id && isEvil(s.roles[id]));
  Object.assign(out, {
    role, sees, seats: s.seats, leaderId: s.seats[s.leader], quest: s.quest, sizes: s.sizes, results: s.results,
    remote: s.remote, voted: Object.keys(s.votes), myTeamVote: s.votes[me.id] === undefined ? null : s.votes[me.id], lastVote: s.lastVote,
    rejects: s.rejects, stage: s.stage, team: s.team, played: Object.keys(s.cards), myCard: s.cards[me.id] || null,
    need: failsNeeded(s), nEvil: ids.filter((id) => isEvil(s.roles[id])).length, inGame: [...new Set(Object.values(s.roles))],
    winner: s.winner, reason: s.reason, roles: s.revealed ? s.roles : undefined,
  });
}

function result(s) {
  const ids = Object.keys(s.roles);
  if (!s.winner || ids.length < 2) return null;
  return { win: ids.filter((id) => isEvil(s.roles[id]) === (s.winner === 'zli')), lose: [] };
}

const messages = {};
// skład: wybierz, głos zdalny, wyślij, odrzuć, cofnij; karta misji; strzał w Merlina
for (const t of ['apick', 'avote', 'asend', 'areject', 'aback', 'acard', 'akill']) {
  messages[t] = ({ room, player, isHost }, m) => {
    if (room.phase !== 'show' || !room.s || room.s.kind !== 'stol') return false;
    action(room, room.s, player, isHost, m);
  };
}

module.exports = { start, view, settle, result, messages };

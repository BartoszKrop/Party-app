'use strict';
// Drobiazgi wspólne dla serwera i gier.
const crypto = require('crypto');

const rid = () => crypto.randomBytes(6).toString('hex');
const pick = (arr) => arr[crypto.randomInt(arr.length)];
function shuffle(a) {
  a = a.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const connected = (room) => room.players.filter((p) => p.connected);
const liveIds = (room) => new Set(connected(room).map((p) => p.id));

// rotacja po graczach, bez powtórzeń z rzędu; key to nazwa licznika w pokoju
function nextIn(room, key, ids) {
  const i = (room[key] === undefined ? -1 : room[key]) + 1;
  room[key] = i % ids.length;
  return ids[room[key]];
}
// losowy element listy, którego w tym pokoju jeszcze nie było (po wyczerpaniu od nowa)
function fresh(room, key, list) {
  room.used = room.used || {};
  const used = room.used[key] = room.used[key] || new Set();
  let idx = list.map((_, i) => i).filter((i) => !used.has(i));
  if (!idx.length) { used.clear(); idx = list.map((_, i) => i); }
  const k = pick(idx); used.add(k);
  return list[k];
}

module.exports = { rid, pick, shuffle, connected, liveIds, nextIn, fresh };

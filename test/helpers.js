'use strict';
// Sztuczni gracze do testów przez prawdziwy serwer.
const WebSocket = require('ws');

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// c.send({ t, … }) wysyła, c.state to ostatni widok pokoju tego gracza, c.errors to komunikaty błędów
function client(port) {
  const ws = new WebSocket('ws://localhost:' + port);
  const c = { ws, state: null, me: null, token: null, code: null, errors: [] };
  c.send = (o) => ws.send(JSON.stringify(o));
  ws.on('message', (d) => {
    const m = JSON.parse(d);
    if (m.t === 'state') { c.state = m.room; c.me = m.me; }
    if (m.t === 'joined') { c.token = m.token; c.code = m.code; }
    if (m.t === 'error') c.errors.push(m.msg);
  });
  c.open = new Promise((r) => ws.on('open', r));
  return c;
}
// pokój z n graczami G0, G1…; gospodarzem jest pierwszy
async function room(port, n) {
  const l = [];
  for (let i = 0; i < n; i++) {
    const c = client(port); await c.open;
    c.send(i ? { t: 'join', code: l[0].code, name: 'G' + i } : { t: 'create', name: 'G0' });
    await wait(40); l.push(c);
  }
  return l;
}
// z dowolnego miejsca: do lobby, ustaw grę i zacznij
async function start(l, game, settings) {
  l[0].send({ t: 'lobby' }); l[0].send({ t: 'settings', game, ...settings }); l[0].send({ t: 'start' });
  await wait(70);
}

module.exports = { client, wait, room, start };

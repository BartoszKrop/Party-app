'use strict';
// Widok gier narratora: Czarne historie, Kalambury, Ranking. Serwer: games/narrator.js.
(function () {
  const A = window.App; const UI = window.UI;
  const { esc, nameOf, header, footer, secretBox, on, each } = A;

  function kalPoints(s) {
    const list = A.state.players.filter((p) => s.pts[p.id]).sort((x, y) => s.pts[y.id] - s.pts[x.id]);
    const top = list.length ? s.pts[list[0].id] : 0; const win = list.filter((p) => s.pts[p.id] === top);
    return `${s.over ? `<div class="res"><div class="em">🏆</div><h2>${win.length ? (win.length > 1 ? 'Wygrywają: ' : 'Wygrywa: ') + win.map((p) => esc(p.name)).join(', ') : 'Koniec gry!'}</h2></div>` : ''}
      ${list.length ? `<div class="card"><b>Punkty w tej grze</b><ol class="board">${list.map((p) => `<li>${UI.avatar(p)}<span class="pn">${esc(p.name)}</span><span class="sc">${s.pts[p.id]}</span></li>`).join('')}</ol></div>` : ''}`;
  }
  function czarne(s) {
    const mine = s.holderId === A.me;
    return `${header()}
      <div class="card"><div class="lbl">Zagadka</div><div class="big" style="font-size:20px;font-weight:700;line-height:1.35">${esc(s.riddle)}</div></div>
      ${s.revealed ? `<div class="card"><div class="lbl">Rozwiązanie</div><div>${esc(s.solution)}</div></div>`
        : mine ? secretBox('Ty znasz rozwiązanie', `<div class="big" style="font-size:18px">${esc(s.solution)}</div><div class="warn">Odpowiadaj tylko: tak, nie albo nieistotne.</div>`)
        : `<div class="card" style="text-align:center">Rozwiązanie zna: <b>${esc(nameOf(s.holderId))}</b>.<br>Zadawajcie mu pytania na „tak/nie”.</div><button class="btn ghost" id="sknow">Znam tę zagadkę, dajcie inną</button>`}
      ${mine && !s.revealed ? '<button class="btn red" id="sreveal">Pokaż rozwiązanie wszystkim</button>' : ''}
      ${footer(s.holderId)}`;
  }
  function kalambury(s) {
    const mine = s.performerId === A.me;
    return `${header()}
      <div class="card" style="text-align:center"><div class="lbl">Teraz pokazuje · runda ${Math.min(s.no, s.total)} z ${s.total}</div><div class="big" style="font-size:26px;font-weight:800">${esc(nameOf(s.performerId))}${mine ? ' (ty)' : ''}</div><p>Kategoria: <b>${esc(s.cat)}</b></p>${s.revealed ? '' : `<div id="timer" style="font-size:34px;font-weight:800;margin-top:6px">60</div>${A.timerBase === null ? '<small style="color:var(--mut)">Czas ruszy, gdy pokazujący odkryje hasło.</small>' : ''}`}</div>
      ${s.revealed ? `<div class="card" style="text-align:center"><div class="lbl">Hasło</div><div class="big" style="font-size:26px;font-weight:800">${esc(s.word)}</div><p>${s.guessed ? `Punkt dla: <b>${esc(nameOf(s.guessed))}</b> i <b>${esc(nameOf(s.performerId))}</b>` : 'Tym razem bez punktów.'}</p></div>${kalPoints(s)}`
        : mine ? secretBox('Twoje hasło', `<div class="big">${esc(s.word)}</div><div class="warn">Pokazuj bez mówienia.</div>`) : ''}
      ${mine && !s.revealed && A.timerBase !== null ? `<div class="lbl">Kto zgadł?</div><div class="whos">${A.state.players.filter((p) => p.id !== A.me && p.connected).map((p) => `<button data-kguess="${esc(p.id)}">${UI.avatar(p)}<span>${esc(p.name)}</span></button>`).join('')}</div><button class="btn ghost" id="sreveal">Nikt nie zgadł, pokaż hasło</button>` : ''}
      ${footer(s.performerId)}`;
  }
  function ranking(s) {
    const mine = s.rankerId === A.me;
    const ordered = s.order ? s.order.map((i) => s.items[i]) : null;
    let body;
    if (s.revealed) {
      const hits = s.guess ? s.guess.filter((x, i) => x === s.order[i]).length : 0;
      body = `${s.guess ? `<div class="res"><p>Grupa trafiła miejsc:</p><h2 class="huge">${hits}/${s.items.length}</h2></div>` : ''}<div class="card"><div class="lbl">Ranking ${esc(nameOf(s.rankerId))}</div><ol class="order">${ordered.map((x, i) => `<li><span style="flex:1">${esc(x)}${s.guess && s.guess[i] !== s.order[i] ? `<small style="display:block;color:var(--mut)">wasz typ: ${esc(s.items[s.guess[i]])}</small>` : ''}</span>${s.guess ? `<span class="${s.guess[i] === s.order[i] ? 'gain' : 'fl'}">${s.guess[i] === s.order[i] ? '✔' : '✖'}</span>` : ''}</li>`).join('')}</ol></div>`;
    } else if (mine) {
      body = `<div class="card"><div class="lbl">Ułóż po swojemu (tylko ty to widzisz)</div>
        <ol class="order">${ordered.map((x, i) => `<li style="justify-content:space-between"><span style="flex:1">${esc(x)}</span>${s.confirmed ? '' : `<span><button class="arr" aria-label="Wyżej" data-rmove="${i}:-1">▲</button><button class="arr" aria-label="Niżej" data-rmove="${i}:1">▼</button></span>`}</li>`).join('')}</ol></div>
        <button class="btn ${s.confirmed ? 'ghost' : 'red'}" id="rconfirm">${s.confirmed ? '✎ Jeszcze zmieniam' : 'Zatwierdź ranking'}</button>
        ${s.confirmed ? `${s.guess ? '<p style="text-align:center">Pokaż dopiero, gdy grupa powie, że jej typ jest gotowy.</p>' : ''}<button class="btn red" id="sreveal">Pokaż ranking wszystkim</button>` : ''}`;
    } else if (s.guess) {
      body = `<div class="card" style="text-align:center">${s.confirmed ? '✔ ' + esc(nameOf(s.rankerId)) + ' ma już gotowy ranking.' : esc(nameOf(s.rankerId)) + ' układa swój ranking…'}</div>
        <div class="card"><div class="lbl">Wasz wspólny typ (układacie razem, każdy może zmieniać)</div>
        <ol class="order">${s.guess.map((k, i) => `<li><span style="flex:1">${esc(s.items[k])}</span>${A.state.watching ? '' : `<span><button class="arr" aria-label="Wyżej" data-rgmove="${k}:-1">▲</button><button class="arr" aria-label="Niżej" data-rgmove="${k}:1">▼</button></span>`}</li>`).join('')}</ol></div>`;
    } else {
      body = `<div class="card"><div class="lbl">Elementy do ułożenia (w losowej kolejności)</div><ul class="players">${s.items.map((x) => `<li><span class="pn">${esc(x)}</span></li>`).join('')}</ul></div>
        <div class="card" style="text-align:center">${s.confirmed ? '✔ ' + esc(nameOf(s.rankerId)) + ' ułożył(a) ranking.' : esc(nameOf(s.rankerId)) + ' układa swój ranking…'}<br><small style="color:var(--mut)">Ustalcie razem na głos, jak według was go ułożył(a).</small></div>`;
    }
    return `${header()}
      <div class="card"><div class="lbl">Czyj ranking</div><div style="font-size:22px;font-weight:800">${esc(nameOf(s.rankerId))}${mine ? ' (ty)' : ''}</div><p>${esc(s.title)}</p></div>
      ${body}${footer(s.rankerId)}`;
  }

  const html = ({ s }) => ({ czarne, kalambury, ranking }[s.kind](s));
  function bind() {
    on('sknow', () => { if (A.confirm('Wylosować inną zagadkę?')) A.send({ t: 'sknow' }); });
    on('sreveal', () => A.send({ t: 'sreveal' }));
    each('kguess', (id) => A.send({ t: 'kguess', id }));
    on('rconfirm', () => A.send({ t: 'rconfirm' }));
    each('rmove', (v) => {
      const [i, d] = v.split(':').map(Number);
      const order = A.state.s.order.slice(); const j = i + d;
      if (j < 0 || j >= order.length) return;
      [order[i], order[j]] = [order[j], order[i]];
      A.send({ t: 'rorder', order });
    });
    each('rgmove', (v) => { const [x, d] = v.split(':').map(Number); A.send({ t: 'rgmove', x, d }); });
  }
  // Kalambury: pierwsze odkrycie hasła przez pokazującego uruchamia zegar
  function onreveal() {
    const { s } = A.state;
    if (s.kind === 'kalambury' && s.performerId === A.me && A.timerBase === null && !s.revealed) A.send({ t: 'kstart' });
  }
  function todo(s, me) {
    if (s.kind === 'kalambury') return s.performerId === me && !s.revealed;
    return s.kind === 'ranking' && s.rankerId === me && !s.confirmed && !s.revealed;
  }

  window.VIEWS.narrator = { html, bind, todo, onreveal };
})();

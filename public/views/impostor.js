'use strict';
// Widok Impostora (pytania i słowa): fazy play, vote, result. Serwer: games/impostor.js.
(function () {
  const A = window.App; const UI = window.UI;
  const { esc, ava, nameOf, isHost, header, playersList, flipCls, on, each } = A;

  function secretCard() {
    const c = A.state.card;
    if (!A.revealed) {
      return `<div class="secret shut ${flipCls()}" id="secret"><div class="lab">Twoja karta</div><div class="hid">Dotknij, żeby zobaczyć<br><small>Upewnij się, że nikt nie patrzy</small></div></div>`;
    }
    const isQ = c.game === 'pytania';
    return `<div class="secret ${flipCls()}" id="secret">
      <div class="lab">${esc(c.label)}</div>
      <div class="big">${esc(c.text)}</div>
      ${c.knows ? '<div class="warn">⚠ Jesteś IMPOSTOREM. Ta wersja różni się od reszty, udawaj, że pasuje.</div>' : ''}
      ${c.hint ? `<div class="hint">💡 Jesteś impostorem. Na 1. rundę powiedz skojarzenie: <b>${esc(c.hint)}</b></div>` : ''}
      <div class="lab" style="margin-top:6px">${isQ ? 'Dotknij, żeby ukryć' : 'Dotknij, żeby ukryć'}</div>
    </div>`;
  }

  function play() {
    const host = isHost();
    const readyN = A.state.players.filter((p) => p.ready).length;
    const mine = A.state.players.find((p) => p.id === A.me);
    const isQ = A.state.settings.game === 'pytania';
    const sr = A.state.speakRound || 1;
    if (!A.state.inRound) return header() + '';
    return `
      ${header()}
      ${secretCard()}
      <div class="card">
        <b>${isQ ? 'Kolejność odpowiedzi' : 'Kolejność skojarzeń'} · runda mówienia ${sr}</b>
        <p>${isQ ? 'Każdy odpowiada na głos na swoje pytanie.' : 'Każdy mówi na głos jedno słowo-skojarzenie.'} Impostorów w grze: <b>${A.state.nImp}</b>.</p>
        <ol class="order">${A.state.order.map((id) => `<li class="${id === A.me ? 'me' : ''}">${ava(id)}${esc(nameOf(id))}${id === A.me ? ' (ty)' : ''}</li>`).join('')}</ol>
      </div>
      <button class="btn red" id="ready">${mine && mine.ready ? '✔ Gotowy do głosowania (cofnij)' : 'Gotowy do głosowania'}</button>
      <p style="text-align:center">Gotowych: ${readyN}/${A.state.order.filter((id) => (A.state.players.find((p) => p.id === id) || {}).connected).length}. Głosowanie rusza, gdy więcej niż połowa jest gotowa.</p>
      ${host ? `<div class="row"><button class="btn ghost" id="nextspeak">Kolejna runda mówienia</button><button class="btn ghost" id="forcevote">Głosujemy teraz</button></div>` : ''}`;
  }

  function votePhase() {
    const mine = A.state.myVote;
    return `
      ${header()}
      <h2>Kto jest impostorem?</h2>
      <p>Impostorów w grze: <b>${A.state.nImp}</b>. Wyleci osoba z największą liczbą głosów. Remis = nikt.</p>
      ${A.state.inRound ? A.state.players.filter((p) => p.id !== A.me && p.connected && A.state.order.includes(p.id)).map((p) => `
        <button class="vote ${mine === p.id ? 'sel' : ''}" data-vote="${esc(p.id)}">${UI.avatar(p)}${esc(p.name)}${p.voted ? '<span class="v">✔ zagłosował</span>' : ''}</button>`).join('') : ''}
      <p style="text-align:center">Zagłosowało: ${A.state.players.filter((p) => p.voted).length}/${A.state.order ? A.state.players.filter((p) => p.connected && A.state.order.includes(p.id)).length : A.state.players.filter((p) => p.connected).length}. Głos można zmienić do końca głosowania.</p>
      ${isHost() ? '<button class="back" id="endvote">⏭ Nie czekaj na resztę (gdy ktoś się zawiesił)</button>' : ''}`;
  }

  function resultPhase() {
    const r = A.state.result;
    if (!r) return '';
    const host = isHost();
    if (r.pending) {
      const mine = r.ejected === A.me;
      return `${header()}
        <div class="res"><div class="em">🎯</div><h2>${esc(nameOf(r.ejected))} to impostor!</h2><p>Ale ma jeszcze ostatnią szansę.</p></div>
        <div class="card" style="text-align:center"><b>${mine ? 'Powiedz na głos, jakie słowo miała załoga.' : `${esc(nameOf(r.ejected))} zgaduje na głos słowo załogi.`}</b><p>Jedna próba. Kategoria: <b>${esc(r.label)}</b>. Jeśli trafi, rundę wygrywają impostorzy.</p>
        ${r.judge ? '<p>Znasz słowo, więc oceń:</p><div class="row"><button class="btn ghost" data-iguess="0">Pudło</button><button class="btn okb" data-iguess="1">Trafił</button></div>' : ''}</div>
        ${host ? '<button class="back" id="tolobby">Wróć do lobby</button>' : ''}`;
    }
    const em = r.ejected ? (r.caught ? '🎯' : '😈') : '🤷';
    const title = r.ejected
      ? (r.caught ? esc(nameOf(r.ejected)) + ' to impostor!' : esc(nameOf(r.ejected)) + ' był niewinny!')
      : 'Remis: nikt nie wyleciał';
    const sub = r.stolen ? 'Ale odgadł słowo, więc rundę wygrywają impostorzy.' : r.caught ? 'Załoga wygrywa rundę.' : 'Impostorzy wygrywają rundę.';
    return `
      ${header()}
      <div class="res"><div class="em">${em}</div><h2>${title}</h2><p>${sub}</p></div>
      <div class="card">
        <b>Impostorzy:</b> ${r.impIds.map((id) => esc(nameOf(id))).join(', ')}
        <div class="qq"><small>${r.game === 'pytania' ? 'Pytanie załogi' : 'Słowo załogi'} · ${esc(r.label)}</small>${esc(r.crewText)}</div>
        <div class="qq"><small>${r.game === 'pytania' ? 'Pytanie impostorów' : 'Słowo impostorów'}</small>${esc(r.impText)}</div>
      </div>
      <div class="card"><b>Punkty</b>${playersList({ roles: true })}</div>
      ${host ? `<button class="btn red" id="next">Następna runda</button><button class="btn ghost" id="tolobby">Wróć do lobby</button>` : '<p style="text-align:center">Czekamy na decyzję gospodarza…</p>'}`;
  }

  const html = () => ({ play, vote: votePhase, result: resultPhase }[A.state.phase]());
  function bind() {
    for (const t of ['ready', 'nextspeak', 'forcevote']) on(t, () => A.send({ t }));
    each('vote', (target) => A.send({ t: 'vote', target }));
    each('iguess', (v) => A.send({ t: 'iguess', ok: v === '1' }));
    on('endvote', () => { if (A.confirm('Zakończyć głosowanie bez reszty głosów?')) A.send({ t: 'endvote' }); });
  }

  window.VIEWS.impostor = { html, bind };
})();

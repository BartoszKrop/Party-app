'use strict';
// Widok Okrągłego Stołu. Serwer: games/table.js.
(function () {
  const A = window.App;
  const { esc, ava, nameOf, isHost, header, footer, secretBox, on, each } = A;

  const KNIGHT = {
    merlin: ['🧙', 'Merlin', 'Znasz złych. Pomagaj tak, żeby zabójca cię nie rozpoznał.', 'Źli'],
    percival: ['🛡️', 'Parsifal', 'Jedna z tych osób to Merlin, druga to Morgana.', 'Merlin albo Morgana'],
    rycerz: ['⚔️', 'Rycerz', 'Jesteś dobry. Na misji możesz tylko pomóc.', ''],
    zabojca: ['🗡️', 'Zabójca (zły)', 'Po trzech udanych misjach wskazujesz Merlina.', 'Twoi'],
    morgana: ['🦹', 'Morgana (zła)', 'Parsifal widzi cię jak Merlina. Udawaj go.', 'Twoi'],
    slugus: ['😈', 'Sługus (zły)', 'Sabotuj misje i nie daj się złapać.', 'Twoi'],
  };
  function tableView(s) {
    const R = KNIGHT[s.role];
    const lead = s.leaderId === A.me || isHost();
    const size = s.sizes[s.quest];
    const track = s.sizes.map((n, i) => { const r = s.results[i]; return `<span class="q ${r ? (r.success ? 'ok' : 'bad') : (i === s.quest ? 'now' : '')}">${r ? (r.success ? '✔' : '✖') : n}</span>`; }).join('');
    const card = R ? secretBox('Twoja rola', `<div class="big">${R[0]} ${R[1]}</div><div style="color:var(--mut);font-size:14px">${R[2]}</div>${R[3] ? `<div class="hint">${R[3]}: <b>${s.sees.length ? s.sees.map((i) => esc(nameOf(i))).join(', ') : 'nikt'}</b></div>` : ''}`) : '';
    const last = s.results[s.results.length - 1];
    let body = '';
    if (s.stage === 'pick') {
      body = `<div class="card"><b>Lider: ${esc(nameOf(s.leaderId))}</b><p>Wybiera ${size} os. na misję. ${s.remote ? 'Potem wszyscy głosują na skład w apce.' : 'Potem wszyscy głosują na skład na głos (kciuk w górę albo w dół).'}</p>
        ${s.seats.map((id) => `<button class="vote ${s.team.includes(id) ? 'sel' : ''}" ${lead ? `data-apick="${esc(id)}"` : 'disabled'}>${ava(id)}${esc(nameOf(id))}${s.team.includes(id) ? '<span class="v">w składzie</span>' : ''}</button>`).join('')}
        ${lead ? `<button class="btn red" id="asend" ${s.team.length === size ? '' : 'disabled'}>${s.remote ? 'Głosujemy nad tym składem' : 'Skład przyjęty, ruszamy'}</button>${s.remote ? `<p>Odrzucone składy z rzędu: ${s.rejects}/5</p>` : `<button class="btn ghost" id="areject">Skład odrzucony (${s.rejects}/5)</button>`}` : `<p>Odrzucone składy z rzędu: ${s.rejects}/5</p>`}</div>`;
    } else if (s.stage === 'vote') {
      const inGame = s.seats.includes(A.me);
      body = `<div class="card" style="text-align:center"><b>Kto idzie: ${s.team.map((i) => esc(nameOf(i))).join(', ')}</b><p>Zgadzasz się na ten skład? Głosy odsłonią się razem. Odrzucone z rzędu: ${s.rejects}/5.</p>
        ${inGame ? `<div class="row"><button class="btn ${s.myTeamVote === false ? 'red' : 'ghost'}" data-avote="0">👎 Nie</button><button class="btn ${s.myTeamVote === true ? 'okb' : 'ghost'}" data-avote="1">👍 Tak</button></div>` : ''}
        <p>Zagłosowało: ${s.voted.length}/${s.seats.length}</p>${lead ? '<button class="back" id="aback">Cofnij do wyboru składu</button>' : ''}</div>`;
    } else if (s.stage === 'quest') {
      const mine = s.team.includes(A.me);
      const evil = ['zabojca', 'morgana', 'slugus'].includes(s.role);
      body = `<div class="card" style="text-align:center"><b>Misja: ${s.team.map((i) => esc(nameOf(i))).join(', ')}</b><p>Zagrane karty: ${s.played.length}/${s.team.length}</p>
        ${mine ? (s.myCard ? '<p>✔ Karta zagrana.</p>' : `<p>Wybierz po cichu.</p><div class="row"><button class="btn" data-acard="1">Pomagam</button><button class="btn ${evil ? 'red' : 'ghost'}" data-acard="0" ${evil ? '' : 'disabled'}>Sabotuję</button></div>`) : ''}
        ${lead ? '<button class="back" id="aback">Cofnij do wyboru składu</button>' : ''}</div>`;
    } else if (s.stage === 'assassin') {
      body = s.role === 'zabojca'
        ? `<div class="card"><b>Kto jest Merlinem?</b>${s.seats.filter((id) => id !== A.me && !s.sees.includes(id)).map((id) => `<button class="vote" data-akill="${esc(id)}">${ava(id)}${esc(nameOf(id))}</button>`).join('')}</div>`
        : '<div class="card" style="text-align:center"><b>Trzy misje udane!</b><p>Źli mają ostatnią szansę: zabójca wskazuje Merlina.</p></div>';
    } else {
      body = `<div class="res"><div class="em">${s.winner === 'zli' ? '😈' : '🏰'}</div><h2>${s.winner === 'zli' ? 'Źli wygrywają!' : 'Dobrzy wygrywają!'}</h2><p>${esc(s.reason)}</p></div>`;
    }
    const roles = s.roles ? `<div class="card"><b>Role</b><ul class="players">${s.seats.map((id) => `<li><span class="pn">${esc(nameOf(id))}</span><span>${KNIGHT[s.roles[id]][0]} ${KNIGHT[s.roles[id]][1]}</span></li>`).join('')}</ul></div>` : '';
    return `${header()}
      <div class="card" style="text-align:center"><div class="track">${track}</div>
        ${s.lastVote && s.stage !== 'end' ? `<p>Głosowanie: skład <b>${s.lastVote.ok ? 'przyjęty' : 'odrzucony'}</b><br>👍 ${s.seats.filter((i) => s.lastVote.votes[i] === true).map((i) => esc(nameOf(i))).join(', ') || 'nikt'}<br>👎 ${s.seats.filter((i) => s.lastVote.votes[i] === false).map((i) => esc(nameOf(i))).join(', ') || 'nikt'}</p>` : ''}
        ${last ? `<p>Ostatnia misja: ${last.success ? 'udana' : 'nieudana'} (sabotaży: ${last.fails})</p>` : ''}
        ${s.need === 2 && s.stage !== 'end' ? '<p>Ta misja pada dopiero przy 2 sabotażach.</p>' : ''}
        <p>Złych w grze: <b>${s.nEvil}</b></p></div>
      ${card}${body}${roles}${footer(null)}`;
  }

  const html = ({ s }) => tableView(s);
  function bind() {
    each('apick', (id) => A.send({ t: 'apick', id }));
    for (const t of ['asend', 'areject', 'aback']) on(t, () => A.send({ t }));
    each('avote', (v) => A.send({ t: 'avote', ok: v === '1' }));
    each('acard', (v) => A.send({ t: 'acard', ok: v === '1' }));
    each('akill', (id) => { if (A.confirm('Na pewno? To rozstrzyga grę.')) A.send({ t: 'akill', id }); });
  }
  const todo = (s, me) => (s.stage === 'pick' && s.leaderId === me) || (s.stage === 'vote' && s.seats.includes(me) && s.myTeamVote === null)
    || (s.stage === 'quest' && s.team.includes(me) && !s.myCard);

  window.VIEWS.table = { html, bind, todo };
})();

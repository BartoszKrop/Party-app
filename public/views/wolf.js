'use strict';
// Widok Wilkołaka: fazy night, day, wvote, wlynch, wend. Serwer: games/wolf.js.
(function () {
  const A = window.App; const UI = window.UI;
  const { esc, nameOf, isHost, header, playersList, evening, flipCls, on, each } = A;

  const ROLES = {
    wilk: ['🐺', 'Wilkołak', 'Co noc wspólnie z innymi wilkołakami wybieracie ofiarę. W dzień udajesz niewinnego.'],
    wies: ['🧑‍🌾', 'Wieśniak', 'Nie masz mocy. Obserwuj i głosuj mądrze. Nocą dotknij kogokolwiek, żeby nikt nie wiedział, że nic nie robisz.'],
    widzaca: ['🔮', 'Widząca', 'Co noc sprawdzasz jedną osobę: dowiesz się rano, czy jest wilkołakiem.'],
    lekarz: ['🩺', 'Lekarz', 'Od drugiej nocy chronisz jedną osobę (także siebie) przed zjedzeniem. Nie możesz dwa razy z rzędu tej samej.'],
  };

  function roleLine(id) { const r = A.state.w.roles && A.state.w.roles[id]; return r ? ' ' + ROLES[r][0] + ' ' + ROLES[r][1] : ''; }
  function wSecret() {
    const w = A.state.w; const R = ROLES[w.role];
    if (!A.revealed) return `<div class="secret shut ${flipCls()}" id="secret"><div class="lab">Twoja rola</div><div class="hid">Dotknij, żeby zobaczyć<br><small>Upewnij się, że nikt nie patrzy</small></div></div>`;
    let extra = '';
    if (w.mates && w.mates.length > 1) extra += `<div class="hint">Twoja wataha: ${w.mates.filter((i) => i !== A.me).map((i) => esc(nameOf(i))).join(', ')}</div>`;
    if (w.matePicks && Object.keys(w.matePicks).length) extra += `<div class="hint">Wybory wilków: ${Object.entries(w.matePicks).map(([i, t]) => esc(nameOf(i)) + ' → ' + esc(nameOf(t))).join(', ')}</div>`;
    if (w.seer) extra += `<div class="hint">🔮 Sprawdziłeś ${esc(nameOf(w.seer.target))}: ${w.seer.wolf ? '<b>TO WILKOŁAK</b>' : 'nie jest wilkołakiem'}</div>`;
    return `<div class="secret ${flipCls()}" id="secret"><div class="lab">Twoja rola</div><div class="big">${R[0]} ${R[1]}</div><div style="color:var(--mut);font-size:14px">${R[2]}</div>${extra}<div class="lab" style="margin-top:6px">Dotknij, żeby ukryć</div></div>`;
  }
  function wSpectator() {
    const w = A.state.w;
    if (w.out) return `<div class="card"><b>Gracze</b><ul class="players">${A.state.players.filter((p) => !p.out).map((p) => `<li>${UI.avatar(p)}<span class="pn" style="${p.alive ? '' : 'text-decoration:line-through;opacity:.6'}">${esc(p.name)}</span></li>`).join('')}</ul></div>`;
    return `<div class="card"><b>👻 Nie żyjesz. Obserwujesz.</b><p>Widzisz wszystkie role, ale nie możesz nic zdradzić.</p>
      <ul class="players">${A.state.players.filter((p) => !p.out).map((p) => `<li><span class="dot ${p.alive ? '' : 'off'}"></span><span class="pn" style="${p.alive ? '' : 'text-decoration:line-through;opacity:.6'}">${esc(p.name)}</span><span>${roleLine(p.id)}</span></li>`).join('')}</ul></div>`;
  }
  const skipBtn = '<button class="back" id="wskip">⏭ Nie czekaj na resztę (gdy ktoś się zawiesił)</button>';
  function wNight() {
    const w = A.state.w; const doneN = A.state.players.filter((p) => p.done).length; const aliveN = A.state.players.filter((p) => p.alive && p.connected).length;
    if (w.dead) return `${header()}<h2>🌙 Noc ${w.night}</h2>${wSpectator()}${isHost() ? skipBtn : ''}`;
    let targets = A.state.players.filter((p) => p.alive && !(w.role === 'wilk' && w.mates.includes(p.id)));
    if (!targets.length) targets = A.state.players.filter((p) => p.alive);
    const left = Math.ceil((A.thinkEnd - Date.now()) / 1000);
    const think = left > 0;
    return `${header()}<h2>🌙 Noc ${w.night}</h2>
      ${w.night === 1 ? '<div class="note">Pierwszej nocy <b>nikt nie ginie</b>. Wilki się poznają, Widząca sprawdza, a reszta (także Lekarz) klika na niby.</div>' : ''}
      <div class="card thinkbox"><b id="think">${think ? left : 'Teraz!'}</b><p>${think ? 'Sprawdź rolę i zastanów się. Potem <b>wszyscy naraz</b> klikają.' : '<b>Każdy</b> musi teraz kogoś dotknąć, także wieśniacy.'}</p></div>${wSecret()}
      ${w.acted ? `<div class="card" style="text-align:center">✔ Wybrałeś: <b>${esc(nameOf(w.myTarget))}</b>. Czekamy na resztę (${doneN}/${aliveN}).<br><small style="color:var(--mut)">Możesz zmienić wybór, dopóki wszyscy nie skończą.</small></div>` : `<div class="lbl">Wybierz osobę${think ? ' (za chwilę)' : ' (każdy musi coś wybrać)'}</div>`}
      ${targets.map((p) => `<button class="vote ${think ? 'wait' : ''} ${w.myTarget === p.id ? 'sel' : ''}" ${think || p.id === w.lastHeal ? 'disabled' : `data-wact="${esc(p.id)}"`}>${UI.avatar(p)}${esc(p.name)}${p.id === A.me ? ' (ty)' : ''}${p.id === w.lastHeal ? '<span class="v">wczoraj pod opieką</span>' : ''}</button>`).join('')}
      ${isHost() && !think ? skipBtn : ''}`;
  }
  function wDay() {
    const w = A.state.w; const host = isHost();
    const readyN = A.state.players.filter((p) => p.ready).length; const aliveN = A.state.players.filter((p) => p.alive && p.connected).length;
    const mine = A.state.players.find((p) => p.id === A.me);
    const dead = w.deaths.length ? w.deaths.map((d) => `💀 <b>${esc(nameOf(d.id))}</b> (${ROLES[d.role][0]} ${ROLES[d.role][1]})`).join('<br>') : 'Nikt nie zginął tej nocy.';
    return `${header()}<h2>☀️ Dzień ${w.night}</h2>
      <div class="card" style="text-align:center">${dead}</div>
      ${w.dead ? wSpectator() : wSecret()}
      <div class="card"><b>Żywi</b>${playersList({ ready: true })}</div>
      ${w.dead ? '' : `<button class="btn red" id="wready">${mine && mine.ready ? '✔ Gotowy do głosowania (cofnij)' : 'Gotowy do głosowania'}</button>`}
      <p style="text-align:center">Gotowych: ${readyN}/${aliveN}. Dyskutujcie na głos. Głosowanie rusza po zgodzie większości.</p>
      ${host ? '<button class="btn ghost" id="wforce">Głosujemy teraz</button>' : ''}`;
  }
  function wVote() {
    const w = A.state.w;
    return `${header()}<h2>🗳️ Kogo wieszamy?</h2><p>Wilkołaków w grze: <b>${w.nWolves}</b>. Remis = nikt nie ginie.</p>
      ${w.dead ? wSpectator() : `<button class="vote ${w.myVote === 'nikt' ? 'sel' : ''}" data-wvote="nikt">🕊️ Nikogo nie wieszamy</button>` + A.state.players.filter((p) => p.alive && p.id !== A.me).map((p) => `<button class="vote ${w.myVote === p.id ? 'sel' : ''}" data-wvote="${esc(p.id)}">${UI.avatar(p)}${esc(p.name)}${p.voted ? '<span class="v">✔</span>' : ''}</button>`).join('')}
      <p style="text-align:center">Zagłosowało: ${A.state.players.filter((p) => p.voted).length}/${A.state.players.filter((p) => p.alive && p.connected).length}</p>${isHost() ? skipBtn : ''}`;
  }
  function wLynch() {
    const w = A.state.w; const l = w.lynch; const host = isHost();
    const body = l.ejected ? `<div class="res"><div class="em">⚖️</div><h2>${esc(nameOf(l.ejected))} zostaje powieszony</h2><p>Był: ${ROLES[l.role][0]} ${ROLES[l.role][1]}</p></div>` : `<div class="res"><div class="em">🤷</div><h2>${l.nobody ? 'Wioska nikogo nie wiesza' : 'Remis, nikt nie ginie'}</h2></div>`;
    return `${header()}${body}${host ? '<button class="btn red" id="wnext">Dalej: nadchodzi noc</button>' : '<p style="text-align:center">Czekamy na gospodarza…</p>'}`;
  }
  function wEnd() {
    const w = A.state.w; const host = isHost();
    const won = w.winner === 'wilk';
    return `${header()}<div class="res"><div class="em">${won ? '🐺' : '🏡'}</div><h2>${won ? 'Wilkołaki wygrywają!' : 'Wioska wygrywa!'}</h2></div>
      <div class="card"><b>Role</b><ul class="players">${A.state.players.filter((p) => !p.out).map((p) => `<li><span class="dot ${p.alive ? '' : 'off'}"></span><span class="pn">${esc(p.name)}${p.id === A.me ? ' <small>(ty)</small>' : ''}</span><span>${roleLine(p.id)}</span></li>`).join('')}</ul></div>
      ${evening()}${host ? '<button class="btn red" id="next">Następna gra</button><button class="btn ghost" id="tolobby">Wróć do lobby</button>' : '<p style="text-align:center">Czekamy na decyzję gospodarza…</p>'}`;
  }

  const html = () => ({ night: wNight, day: wDay, wvote: wVote, wlynch: wLynch, wend: wEnd }[A.state.phase]());
  function bind() {
    for (const t of ['wready', 'wforce', 'wnext']) on(t, () => A.send({ t }));
    each('wact', (target) => A.send({ t: 'wact', target }));
    each('wvote', (target) => A.send({ t: 'wvote', target }));
    on('wskip', () => { if (A.confirm('Przejść dalej bez czekania na resztę?')) A.send({ t: 'wskip' }); });
  }

  window.VIEWS.wolf = { html, bind };
})();

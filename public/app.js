'use strict';
(function () {
  const $app = document.getElementById('app');
  const $conn = document.getElementById('conn');
  const LS = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } },
  };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const GAMES = {
    pytania: { name: 'Impostor: pytania', desc: 'Prawie wszyscy dostają to samo pytanie, impostorzy podobne. Odpowiadacie na głos i szukacie, kto kręci.' },
    slowa: { name: 'Impostor: słowa', desc: 'Impostor ma inne słowo niż reszta. Mówicie skojarzenia i wykrywacie, kto nie pasuje.' },
  };

  let ws = null;
  let state = null;     // ostatni stan pokoju z serwera
  let me = null;        // moje id
  let screen = 'hub';   // hub | join | rules  (poza pokojem)
  let pickedGame = 'pytania';
  let err = '';
  let revealed = false;
  let lastRoundKey = '';
  let pendingGameOnCreate = null;
  let retry = 0;

  // ---------- połączenie ----------
  function connect() {
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    ws = new WebSocket(proto + '://' + location.host);
    ws.onopen = () => {
      retry = 0;
      $conn.classList.add('hidden');
      const tok = LS.get('pa_token'), code = LS.get('pa_code');
      if (tok && code) send({ t: 'rejoin', token: tok, code });
    };
    ws.onmessage = (e) => {
      let m; try { m = JSON.parse(e.data); } catch (x) { return; }
      if (m.t === 'joined') {
        LS.set('pa_token', m.token); LS.set('pa_code', m.code);
        err = '';
        if (pendingGameOnCreate) { send({ t: 'settings', game: pendingGameOnCreate }); pendingGameOnCreate = null; }
      } else if (m.t === 'state') {
        me = m.me; state = m.room;
        const key = state.code + ':' + state.round;
        if (key !== lastRoundKey) { revealed = false; lastRoundKey = key; }
        err = '';
        render();
      } else if (m.t === 'error') {
        err = m.msg; render();
      } else if (m.t === 'gone') {
        LS.del('pa_token'); LS.del('pa_code');
        state = null; me = null; screen = 'hub'; render();
      }
    };
    ws.onclose = () => {
      $conn.classList.remove('hidden');
      retry = Math.min(retry + 1, 6);
      setTimeout(connect, 600 * retry);
    };
  }
  function send(o) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); }

  // ---------- widoki poza pokojem ----------
  function hub() {
    return `
      <h1>🎉 Party-app</h1>
      <p class="sub">Gry na imprezę. Każdy gra na swoim telefonie.</p>
      <button class="tile" data-go="join" data-game="pytania"><b>🕵️ Impostor: pytania</b><span>${GAMES.pytania.desc}</span></button>
      <button class="tile" data-go="join" data-game="slowa"><b>🔤 Impostor: słowa</b><span>${GAMES.slowa.desc}</span></button>
      <button class="tile" data-go="rules"><b>🤝 Kontakt <span class="tag">tylko zasady</span></b><span>Zgadujecie słowo po literach i skojarzeniach. Gra bez aplikacji.</span></button>`;
  }

  function join() {
    const url = new URL(location.href);
    const prefill = (url.searchParams.get('kod') || LS.get('pa_lastcode') || '').toUpperCase();
    const g = GAMES[pickedGame];
    return `
      <button class="back" data-go="hub">← Wróć</button>
      <h1>${esc(g.name)}</h1>
      <p class="sub">${esc(g.desc)}</p>
      <div class="card">
        <div class="lbl">Twoje imię</div>
        <input id="name" maxlength="18" placeholder="np. Bartek" value="${esc(LS.get('pa_name') || '')}" autocomplete="off">
        <div class="err">${esc(err)}</div>
        <button class="btn" id="create">Stwórz pokój</button>
      </div>
      <div class="card">
        <div class="lbl">Albo dołącz kodem</div>
        <input id="code" class="code" maxlength="4" placeholder="KOD" value="${esc(prefill)}" autocomplete="off">
        <button class="btn ghost" id="join">Dołącz</button>
      </div>`;
  }

  function rules() {
    return `
      <button class="back" data-go="hub">← Wróć</button>
      <h1>🤝 Kontakt</h1>
      <p class="sub">Gra słowna bez aplikacji. Najlepiej w 4+ osoby.</p>
      <div class="card rules">
        <h3>Przygotowanie</h3>
        <ul>
          <li>Jedna osoba (<b>właściciel hasła</b>) wymyśla tajne hasło, np. „metro”.</li>
          <li>Mówi tylko pierwszą literę: <b>M</b>.</li>
        </ul>
        <h3>Przebieg</h3>
        <ol>
          <li>Ktoś z reszty graczy (nazwijmy go <b>opisującym</b>) wymyśla w głowie dowolne słowo zaczynające się na ujawnione litery i mówi <b>tylko jego kategorię lub opis</b>, np. „środek transportu pod ziemią”.</li>
          <li>Ktoś inny, kto domyśla się, o jakie słowo chodzi, mówi: <b>„Kontakt!”</b>.</li>
          <li>Opisujący <b>odlicza do 5</b>. Na końcu odliczania opisujący i osoba, która zawołała kontakt, <b>jednocześnie mówią swoje słowo na głos</b>.</li>
          <li>Jeśli to <b>to samo słowo</b>, kontakt się udał, a właściciel hasła <b>podaje kolejną literę</b> (M → Me…).</li>
          <li>Jeśli słowa się różnią, nic się nie dzieje. Następna osoba daje swój opis.</li>
        </ol>
        <h3>Zbijanie przez właściciela hasła</h3>
        <ul>
          <li>Właściciel hasła też słucha opisów i może spróbować <b>zbić kontakt</b>: zanim skończy się odliczanie, mówi na głos słowo, które jego zdaniem ma na myśli opisujący (np. „metro!”).</li>
          <li>Jeśli trafił, kontakt jest zbity i nie ma kolejnej litery. Jeśli nie trafił, odliczanie toczy się dalej.</li>
        </ul>
        <h3>Koniec gry</h3>
        <ul>
          <li>Gra kończy się, gdy ktoś odgadnie całe hasło.</li>
        </ul>
        <p>Wskazówka: dobre opisy są wąskie, ale nie za proste. „Zwierzę” to za mało, „zwierzę, które śpi na drzewie i je eukaliptus” da kontakt.</p>
      </div>`;
  }

  // ---------- widoki w pokoju ----------
  const isHost = () => state && state.hostId === me;
  const nameOf = (id) => { const p = state.players.find((x) => x.id === id); return p ? p.name : '?'; };

  function header() {
    return `<div class="row" style="align-items:center"><div><b>${esc(GAMES[state.settings.game].name)}</b><div style="color:var(--mut);font-size:13px">Pokój ${esc(state.code)}${state.round ? ' · runda ' + state.round : ''}</div></div><button class="back" style="flex:none" id="leave">Wyjdź</button></div>`;
  }

  function playersList(opts) {
    opts = opts || {};
    return '<ul class="players">' + state.players.map((p) => `
      <li><span class="dot ${p.connected ? '' : 'off'}"></span>
        <span class="pn">${esc(p.name)}${p.id === me ? ' <small>(ty)</small>' : ''}${p.id === state.hostId ? ' <small>👑</small>' : ''}${opts.roles && p.imp ? '<span class="pill">IMPOSTOR</span>' : ''}</span>
        ${opts.ready && p.ready ? '<span style="color:var(--ok)">✔ gotowy</span>' : ''}
        ${opts.voted && p.voted ? '<span style="color:var(--ok)">✔ zagłosował</span>' : ''}
        ${p.score ? '<span class="sc">' + p.score + ' pkt</span>' : ''}
        ${opts.kick && p.id !== me ? `<button class="back" data-kick="${esc(p.id)}">✕</button>` : ''}
      </li>`).join('') + '</ul>';
  }

  function lobby() {
    const s = state.settings;
    const link = location.origin + '/?kod=' + state.code;
    const host = isHost();
    const impLabel = s.impostors === 'auto' ? 'auto (' + state.impostorsNow + ')' : s.impostors;
    return `
      ${header()}
      <div class="card">
        <div class="lbl" style="text-align:center">Kod pokoju</div>
        <div class="code-big">${esc(state.code)}</div>
        <div class="link">${esc(link)}</div>
        <button class="btn ghost" id="copy">Skopiuj link</button>
      </div>
      <div class="card"><b>Gracze (${state.players.filter((p) => p.connected).length})</b>${playersList({ kick: host })}</div>
      ${host ? `
      <div class="card">
        <div class="lbl">Gra</div>
        <div class="seg">
          <button data-game="pytania" class="${s.game === 'pytania' ? 'sel' : ''}">Pytania</button>
          <button data-game="slowa" class="${s.game === 'slowa' ? 'sel' : ''}">Słowa</button>
        </div>
        <div class="lbl">Liczba impostorów: ${esc(impLabel)}</div>
        <div class="seg">
          ${['auto', 1, 2, 3].map((v) => `<button data-imp="${v}" class="${s.impostors === v ? 'sel' : ''}">${v === 'auto' ? 'Auto' : v}</button>`).join('')}
        </div>
        ${s.game === 'pytania' ? `
        <div class="lbl">Czy impostor wie, że jest impostorem?</div>
        <div class="seg">
          <button data-knows="1" class="${s.impostorKnows ? 'sel' : ''}">Tak</button>
          <button data-knows="0" class="${!s.impostorKnows ? 'sel' : ''}">Nie</button>
        </div>` : ''}
        <div class="err">${esc(err)}</div>
        <button class="btn red" id="start" ${state.players.filter((p) => p.connected).length < state.minPlayers ? 'disabled' : ''}>Start</button>
        ${state.players.filter((p) => p.connected).length < state.minPlayers ? `<p>Potrzeba min. ${state.minPlayers} graczy.</p>` : ''}
      </div>` : `<p style="text-align:center">Czekamy, aż ${esc(nameOf(state.hostId))} zacznie grę…</p>`}`;
  }

  function secretCard() {
    const c = state.card;
    if (!revealed) {
      return `<div class="secret" id="secret"><div class="lab">Twoja karta</div><div class="hid">👆 Dotknij, żeby zobaczyć<br><small>(upewnij się, że nikt nie patrzy)</small></div></div>`;
    }
    const isQ = c.game === 'pytania';
    return `<div class="secret" id="secret">
      <div class="lab">${esc(c.label)}</div>
      <div class="big">${esc(c.text)}</div>
      ${c.knows ? '<div class="warn">⚠ Jesteś IMPOSTOREM. Ta wersja różni się od reszty, udawaj, że pasuje.</div>' : ''}
      ${c.hint ? `<div class="hint">💡 Jesteś impostorem. Na 1. rundę powiedz skojarzenie: <b>${esc(c.hint)}</b></div>` : ''}
      <div class="lab" style="margin-top:6px">${isQ ? 'Dotknij, żeby ukryć' : 'Dotknij, żeby ukryć'}</div>
    </div>`;
  }

  function play() {
    const host = isHost();
    const readyN = state.players.filter((p) => p.ready).length;
    const aliveN = state.players.filter((p) => p.connected).length;
    const mine = state.players.find((p) => p.id === me);
    const isQ = state.settings.game === 'pytania';
    const sr = state.speakRound || 1;
    if (!state.inRound) return header() + '<p>Runda trwa. Dołączysz w następnej.</p>';
    return `
      ${header()}
      ${secretCard()}
      <div class="card">
        <b>${isQ ? 'Kolejność odpowiedzi' : 'Kolejność skojarzeń'} · runda mówienia ${sr}</b>
        <p>${isQ ? 'Każdy odpowiada na głos na swoje pytanie.' : 'Każdy mówi na głos jedno słowo-skojarzenie.'} Impostorów w grze: <b>${state.nImp}</b>.</p>
        <ol class="order">${state.order.map((id) => `<li class="${id === me ? 'me' : ''}">${esc(nameOf(id))}${id === me ? ' (ty)' : ''}</li>`).join('')}</ol>
      </div>
      <button class="btn red" id="ready">${mine && mine.ready ? '✔ Gotowy do głosowania (cofnij)' : 'Gotowy do głosowania'}</button>
      <p style="text-align:center">Gotowych: ${readyN}/${aliveN}. Głosowanie rusza, gdy więcej niż połowa jest gotowa.</p>
      ${host ? `<div class="row"><button class="btn ghost" id="nextspeak">Kolejna runda mówienia</button><button class="btn ghost" id="forcevote">Głosujemy teraz</button></div>` : ''}`;
  }

  function votePhase() {
    const mine = state.myVote;
    return `
      ${header()}
      <h2>Kto jest impostorem?</h2>
      <p>Impostorów w grze: <b>${state.nImp}</b>. Wyleci osoba z największą liczbą głosów. Remis = nikt.</p>
      ${state.inRound ? state.players.filter((p) => p.id !== me && p.connected).map((p) => `
        <button class="vote ${mine === p.id ? 'sel' : ''}" data-vote="${esc(p.id)}">${esc(p.name)}${p.voted ? '<span class="v">✔ zagłosował</span>' : ''}</button>`).join('') : '<p>Runda trwa. Dołączysz w następnej.</p>'}
      <p style="text-align:center">Zagłosowało: ${state.players.filter((p) => p.voted).length}/${state.players.filter((p) => p.connected).length}. Głos można zmienić do końca głosowania.</p>`;
  }

  function resultPhase() {
    const r = state.result;
    if (!r) return '';
    const host = isHost();
    const em = r.ejected ? (r.caught ? '🎯' : '😈') : '🤷';
    const title = r.ejected
      ? (r.caught ? esc(nameOf(r.ejected)) + ' to impostor!' : esc(nameOf(r.ejected)) + ' był niewinny!')
      : 'Remis: nikt nie wyleciał';
    const sub = r.caught ? 'Załoga trafiła.' : 'Impostorzy wygrywają rundę.';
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

  // ---------- render ----------
  function render() {
    const active = document.activeElement;
    if (active && active.tagName === 'INPUT' && !state) return; // nie psuj pisania
    let html;
    if (state) {
      html = { lobby, play, vote: votePhase, result: resultPhase }[state.phase]();
    } else {
      html = { hub, join, rules }[screen]();
    }
    $app.innerHTML = html;
    bind();
  }

  function bind() {
    $app.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => {
      screen = b.dataset.go; if (b.dataset.game) pickedGame = b.dataset.game; err = ''; render();
    }));
    const on = (id, fn) => { const el = document.getElementById(id); if (el) el.addEventListener('click', fn); };
    const nameVal = () => {
      const v = document.getElementById('name').value.trim();
      if (v) LS.set('pa_name', v);
      return v;
    };
    on('create', () => { const n = nameVal(); if (!n) { err = 'Wpisz imię.'; return render(); } pendingGameOnCreate = pickedGame; send({ t: 'create', name: n }); });
    on('join', () => {
      const n = nameVal(); const c = document.getElementById('code').value.trim().toUpperCase();
      if (!n) { err = 'Wpisz imię.'; return render(); }
      if (c.length !== 4) { err = 'Kod ma 4 litery.'; return render(); }
      LS.set('pa_lastcode', c); send({ t: 'join', name: n, code: c });
    });
    on('leave', () => { LS.del('pa_token'); LS.del('pa_code'); send({ t: 'leave' }); });
    on('copy', () => {
      const link = location.origin + '/?kod=' + state.code;
      if (navigator.clipboard) navigator.clipboard.writeText(link).catch(() => {});
      const b = document.getElementById('copy'); if (b) b.textContent = 'Skopiowano ✔';
    });
    on('start', () => send({ t: 'start' }));
    on('next', () => send({ t: 'next' }));
    on('tolobby', () => send({ t: 'lobby' }));
    on('ready', () => send({ t: 'ready' }));
    on('nextspeak', () => send({ t: 'nextspeak' }));
    on('forcevote', () => send({ t: 'forcevote' }));
    on('secret', () => { revealed = !revealed; render(); });
    $app.querySelectorAll('[data-game]').forEach((b) => { if (state) b.addEventListener('click', () => send({ t: 'settings', game: b.dataset.game })); });
    $app.querySelectorAll('[data-imp]').forEach((b) => b.addEventListener('click', () => send({ t: 'settings', impostors: b.dataset.imp === 'auto' ? 'auto' : Number(b.dataset.imp) })));
    $app.querySelectorAll('[data-knows]').forEach((b) => b.addEventListener('click', () => send({ t: 'settings', impostorKnows: b.dataset.knows === '1' })));
    $app.querySelectorAll('[data-vote]').forEach((b) => b.addEventListener('click', () => send({ t: 'vote', target: b.dataset.vote })));
    $app.querySelectorAll('[data-kick]').forEach((b) => b.addEventListener('click', () => send({ t: 'kick', id: b.dataset.kick })));
  }

  // wejscie z linku ?kod=XXXX od razu na ekran dolaczania
  if (new URL(location.href).searchParams.get('kod')) screen = 'join';
  render();
  connect();
})();

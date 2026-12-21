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
    wilkolak: { name: 'Wilkołak', desc: 'Nocą wilkołaki zjadają mieszkańców, w dzień wioska szuka winnych. Telefon jest narratorem, nikt nie odpada z zabawy.' },
  };
  Object.assign(GAMES, {
    czarne: { name: 'Czarne historie', desc: 'Jedna osoba zna rozwiązanie zagadki, reszta zadaje jej pytania na „tak/nie”.', short: 'Czarne historie' },
    detektyw: { name: 'Detektyw', desc: 'Każdy dostaje swoją kartę z alibi. Porównujcie je na głos, bo jeden z was jest mordercą.', short: 'Detektyw' },
    kalambury: { name: 'Kalambury', desc: 'Telefon losuje hasło tylko dla pokazującego. Kolejka zmienia się sama.', short: 'Kalambury' },
    ranking: { name: 'Ranking', desc: 'Jedna osoba układa ranking po cichu, reszta zgaduje wspólnie, jak go ułożyła.', short: 'Ranking' },
  });
  GAMES.pytania.short = 'Pytania'; GAMES.slowa.short = 'Słowa'; GAMES.wilkolak.short = 'Wilkołak';
  const SHOW = ['czarne', 'detektyw', 'kalambury', 'ranking'];
  const ROLES = {
    wilk: ['🐺', 'Wilkołak', 'Co noc wspólnie z innymi wilkołakami wybieracie ofiarę. W dzień udajesz niewinnego.'],
    wies: ['🧑‍🌾', 'Wieśniak', 'Nie masz mocy. Obserwuj i głosuj mądrze. Nocą dotknij kogokolwiek, żeby nikt nie wiedział, że nic nie robisz.'],
    widzaca: ['🔮', 'Widząca', 'Co noc sprawdzasz jedną osobę: dowiesz się rano, czy jest wilkołakiem.'],
    lekarz: ['🩺', 'Lekarz', 'Co noc chronisz jedną osobę (także siebie) przed zjedzeniem.'],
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
        timerBase = Date.now() - ((state.s && state.s.ageMs) || 0);
        const key = state.code + ':' + state.round + (state.settings.game === 'wilkolak' ? ':' + state.phase : '');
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
      <button class="tile" data-go="join" data-game="wilkolak"><b>🐺 Wilkołak</b><span>${GAMES.wilkolak.desc}</span></button>
      <h2>Narrator w kieszeni</h2>
      <p class="sub" style="margin-bottom:4px">Aplikacja tylko pokazuje wszystkim to, co mają zobaczyć. Nic nie liczy.</p>
      <button class="tile" data-go="join" data-game="czarne"><b>🕯️ Czarne historie</b><span>${GAMES.czarne.desc}</span></button>
      <button class="tile" data-go="join" data-game="detektyw"><b>🔍 Detektyw</b><span>${GAMES.detektyw.desc}</span></button>
      <button class="tile" data-go="join" data-game="kalambury"><b>🎭 Kalambury</b><span>${GAMES.kalambury.desc}</span></button>
      <button class="tile" data-go="join" data-game="ranking"><b>📊 Ranking</b><span>${GAMES.ranking.desc}</span></button>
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
    return `<div class="row" style="align-items:center"><div><b>${esc(GAMES[state.settings.game].name)}</b><div style="color:var(--mut);font-size:13px">Pokój ${esc(state.code)}${state.round ? ' · runda ' + state.round : ''}</div></div>${isHost() && state.phase !== 'lobby' ? '<button class="back" style="flex:none" id="hlobby">Lobby</button>' : ''}<button class="back" style="flex:none" id="leave">Wyjdź</button></div>`;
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
        <div class="seg wrap">
          ${Object.keys(GAMES).map((g) => `<button data-game="${g}" class="${s.game === g ? 'sel' : ''}">${esc(GAMES[g].short)}</button>`).join('')}
        </div>
        ${SHOW.includes(s.game) ? `<p>${esc(GAMES[s.game].desc)}</p>` : `        <div class="lbl">Liczba ${s.game === 'wilkolak' ? 'wilkołaków' : 'impostorów'}: ${esc(impLabel)}</div>
        <div class="seg">
          ${['auto', 1, 2, 3].map((v) => `<button data-imp="${v}" class="${s.impostors === v ? 'sel' : ''}">${v === 'auto' ? 'Auto' : v}</button>`).join('')}
        </div>
        ${s.game === 'wilkolak' ? `
        <div class="lbl">Widząca</div>
        <div class="seg"><button data-seer="1" class="${s.seer ? 'sel' : ''}">Tak</button><button data-seer="0" class="${!s.seer ? 'sel' : ''}">Nie</button></div>
        <div class="lbl">Lekarz (od 6 graczy)</div>
        <div class="seg"><button data-doc="1" class="${s.doctor ? 'sel' : ''}">Tak</button><button data-doc="0" class="${!s.doctor ? 'sel' : ''}">Nie</button></div>` : ''}
        ${s.game === 'pytania' ? `
        <div class="lbl">Czy impostor wie, że jest impostorem?</div>
        <div class="seg">
          <button data-knows="1" class="${s.impostorKnows ? 'sel' : ''}">Tak</button>
          <button data-knows="0" class="${!s.impostorKnows ? 'sel' : ''}">Nie</button>
        </div>` : ''}
 `}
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


  // ---------- Wilkołak ----------
  const wn = (id) => nameOf(id);
  function roleLine(id) { const r = state.w.roles && state.w.roles[id]; return r ? ' ' + ROLES[r][0] + ' ' + ROLES[r][1] : ''; }
  function wSecret() {
    const w = state.w; const R = ROLES[w.role];
    if (!revealed) return `<div class="secret" id="secret"><div class="lab">Twoja rola</div><div class="hid">👆 Dotknij, żeby zobaczyć<br><small>(upewnij się, że nikt nie patrzy)</small></div></div>`;
    let extra = '';
    if (w.mates && w.mates.length > 1) extra += `<div class="hint">Twoja wataha: ${w.mates.filter((i) => i !== me).map((i) => esc(wn(i))).join(', ')}</div>`;
    if (w.matePicks && Object.keys(w.matePicks).length) extra += `<div class="hint">Wybory wilków: ${Object.entries(w.matePicks).map(([i, t]) => esc(wn(i)) + ' → ' + esc(wn(t))).join(', ')}</div>`;
    if (w.seer) extra += `<div class="hint">🔮 Sprawdziłeś ${esc(wn(w.seer.target))}: ${w.seer.wolf ? '<b>TO WILKOŁAK</b>' : 'nie jest wilkołakiem'}</div>`;
    return `<div class="secret" id="secret"><div class="lab">Twoja rola</div><div class="big">${R[0]} ${R[1]}</div><div style="color:var(--mut);font-size:14px">${R[2]}</div>${extra}<div class="lab" style="margin-top:6px">Dotknij, żeby ukryć</div></div>`;
  }
  function wSpectator() {
    const w = state.w;
    return `<div class="card"><b>👻 Nie żyjesz. Obserwujesz.</b><p>Widzisz wszystkie role, ale nie możesz nic zdradzić.</p>
      <ul class="players">${state.players.map((p) => `<li><span class="dot ${p.alive ? '' : 'off'}"></span><span class="pn" style="${p.alive ? '' : 'text-decoration:line-through;opacity:.6'}">${esc(p.name)}</span><span>${roleLine(p.id)}</span></li>`).join('')}</ul></div>`;
  }
  function wNight() {
    const w = state.w; const doneN = state.players.filter((p) => p.done).length; const aliveN = state.players.filter((p) => p.alive && p.connected).length;
    if (w.dead) return `${header()}<h2>🌙 Noc ${w.night}</h2>${wSpectator()}`;
    let targets = state.players.filter((p) => p.alive && !(w.role === 'wilk' && w.mates.includes(p.id)));
    if (!targets.length) targets = state.players.filter((p) => p.alive);
    return `${header()}<h2>🌙 Noc ${w.night}</h2><p>Wszyscy wybierają po cichu. Nie pokazuj ekranu.</p>${wSecret()}
      ${w.acted ? `<div class="card" style="text-align:center">✔ Wybrałeś: <b>${esc(wn(w.myTarget))}</b>. Czekamy na resztę (${doneN}/${aliveN}).<br><small style="color:var(--mut)">Możesz zmienić wybór, dopóki wszyscy nie skończą.</small></div>` : '<div class="lbl">Wybierz osobę (każdy musi coś wybrać)</div>'}
      ${targets.map((p) => `<button class="vote ${w.myTarget === p.id ? 'sel' : ''}" data-wact="${esc(p.id)}">${esc(p.name)}${p.id === me ? ' (ty)' : ''}</button>`).join('')}`;
  }
  function wDay() {
    const w = state.w; const host = isHost();
    const readyN = state.players.filter((p) => p.ready).length; const aliveN = state.players.filter((p) => p.alive && p.connected).length;
    const mine = state.players.find((p) => p.id === me);
    const dead = w.deaths.length ? w.deaths.map((d) => `💀 <b>${esc(wn(d.id))}</b> (${ROLES[d.role][0]} ${ROLES[d.role][1]})`).join('<br>') : 'Nikt nie zginął tej nocy.';
    return `${header()}<h2>☀️ Dzień ${w.night}</h2>
      <div class="card" style="text-align:center">${dead}</div>
      ${w.dead ? wSpectator() : wSecret()}
      <div class="card"><b>Żywi</b>${playersList({ ready: true })}</div>
      ${w.dead ? '' : `<button class="btn red" id="wready">${mine && mine.ready ? '✔ Gotowy do głosowania (cofnij)' : 'Gotowy do głosowania'}</button>`}
      <p style="text-align:center">Gotowych: ${readyN}/${aliveN}. Dyskutujcie na głos. Głosowanie rusza po zgodzie większości.</p>
      ${host ? '<button class="btn ghost" id="wforce">Głosujemy teraz</button>' : ''}`;
  }
  function wVote() {
    const w = state.w;
    return `${header()}<h2>🗳️ Kogo wieszamy?</h2><p>Wilkołaków w grze: <b>${w.nWolves}</b>. Remis = nikt nie ginie.</p>
      ${w.dead ? wSpectator() : state.players.filter((p) => p.alive && p.id !== me).map((p) => `<button class="vote ${w.myVote === p.id ? 'sel' : ''}" data-wvote="${esc(p.id)}">${esc(p.name)}${p.voted ? '<span class="v">✔</span>' : ''}</button>`).join('')}
      <p style="text-align:center">Zagłosowało: ${state.players.filter((p) => p.voted).length}/${state.players.filter((p) => p.alive && p.connected).length}</p>`;
  }
  function wLynch() {
    const w = state.w; const l = w.lynch; const host = isHost();
    const body = l.ejected ? `<div class="res"><div class="em">⚖️</div><h2>${esc(wn(l.ejected))} zostaje powieszony</h2><p>Był: ${ROLES[l.role][0]} ${ROLES[l.role][1]}</p></div>` : `<div class="res"><div class="em">🤷</div><h2>Remis, nikt nie ginie</h2></div>`;
    return `${header()}${body}${host ? '<button class="btn red" id="wnext">Dalej: nadchodzi noc</button>' : '<p style="text-align:center">Czekamy na gospodarza…</p>'}`;
  }
  function wEnd() {
    const w = state.w; const host = isHost();
    const won = w.winner === 'wilk';
    return `${header()}<div class="res"><div class="em">${won ? '🐺' : '🏡'}</div><h2>${won ? 'Wilkołaki wygrywają!' : 'Wioska wygrywa!'}</h2></div>
      ${w.lynch && w.lynch.ejected && w.deaths.length === 0 ? '' : ''}
      <div class="card"><b>Role</b><ul class="players">${state.players.map((p) => `<li><span class="dot ${p.alive ? '' : 'off'}"></span><span class="pn">${esc(p.name)}${p.id === me ? ' <small>(ty)</small>' : ''}</span><span>${roleLine(p.id)}</span>${p.score ? `<span class="sc">${p.score} pkt</span>` : ''}</li>`).join('')}</ul></div>
      ${host ? '<button class="btn red" id="next">Następna gra</button><button class="btn ghost" id="tolobby">Wróć do lobby</button>' : '<p style="text-align:center">Czekamy na decyzję gospodarza…</p>'}`;
  }


  // ---------- Narrator w kieszeni ----------
  let timerBase = 0;
  function showFooter(activeId) {
    const can = isHost() || me === activeId;
    return `${can ? '<button class="btn ghost" id="snext">Dalej: następna runda</button>' : ''}${isHost() ? '<button class="back" id="tolobby">Wróć do lobby</button>' : ''}`;
  }
  function secretBox(label, html) {
    if (!revealed) return `<div class="secret" id="secret"><div class="lab">${esc(label)}</div><div class="hid">👆 Dotknij, żeby zobaczyć<br><small>(upewnij się, że nikt nie patrzy)</small></div></div>`;
    return `<div class="secret" id="secret"><div class="lab">${esc(label)}</div>${html}<div class="lab" style="margin-top:6px">Dotknij, żeby ukryć</div></div>`;
  }
  function showPhase() {
    const s = state.s;
    if (!s) return header() + '<p>Czekamy…</p>';
    if (s.kind === 'czarne') {
      const mine = s.holderId === me;
      return `${header()}
        <div class="card"><div class="lbl">Zagadka</div><div class="big" style="font-size:20px;font-weight:700;line-height:1.35">${esc(s.riddle)}</div></div>
        ${s.revealed ? `<div class="card"><div class="lbl">Rozwiązanie</div><div>${esc(s.solution)}</div></div>`
          : mine ? secretBox('Ty znasz rozwiązanie', `<div class="big" style="font-size:18px">${esc(s.solution)}</div><div class="warn">Odpowiadaj tylko: tak, nie albo nieistotne.</div>`)
          : `<div class="card" style="text-align:center">Rozwiązanie zna: <b>${esc(nameOf(s.holderId))}</b>.<br>Zadawajcie mu pytania na „tak/nie”.</div>`}
        ${mine && !s.revealed ? '<button class="btn red" id="sreveal">Pokaż rozwiązanie wszystkim</button>' : ''}
        ${showFooter(s.holderId)}`;
    }
    if (s.kind === 'kalambury') {
      const mine = s.performerId === me;
      return `${header()}
        <div class="card" style="text-align:center"><div class="lbl">Teraz pokazuje</div><div class="big" style="font-size:26px;font-weight:800">${esc(nameOf(s.performerId))}${mine ? ' (ty)' : ''}</div><p>Kategoria: <b>${esc(s.cat)}</b></p><div id="timer" style="font-size:34px;font-weight:800;margin-top:6px">60</div></div>
        ${s.revealed ? `<div class="card" style="text-align:center"><div class="lbl">Hasło</div><div class="big" style="font-size:26px;font-weight:800">${esc(s.word)}</div></div>`
          : mine ? secretBox('Twoje hasło', `<div class="big">${esc(s.word)}</div><div class="warn">Pokazuj bez mówienia.</div>`) : ''}
        ${mine && !s.revealed ? '<button class="btn red" id="sreveal">Pokaż hasło wszystkim</button>' : ''}
        ${showFooter(s.performerId)}`;
    }
    if (s.kind === 'ranking') return rankingView(s);
    if (s.kind === 'detektyw') return detectiveView(s);
    return '';
  }
  function rankingView(s) {
    const mine = s.rankerId === me;
    const ordered = s.order ? s.order.map((i) => s.items[i]) : null;
    let body;
    if (s.revealed) {
      body = `<div class="card"><div class="lbl">Ranking ${esc(nameOf(s.rankerId))}</div><ol class="order">${ordered.map((x) => `<li>${esc(x)}</li>`).join('')}</ol></div>`;
    } else if (mine) {
      body = `<div class="card"><div class="lbl">Ułóż po swojemu (tylko ty to widzisz)</div>
        <ol class="order">${ordered.map((x, i) => `<li style="justify-content:space-between"><span style="flex:1">${esc(x)}</span>${s.confirmed ? '' : `<span><button class="back" data-rmove="${i}:-1">▲</button><button class="back" data-rmove="${i}:1">▼</button></span>`}</li>`).join('')}</ol></div>
        <button class="btn ${s.confirmed ? 'ghost' : 'red'}" id="rconfirm">${s.confirmed ? '✎ Jeszcze zmieniam' : 'Zatwierdź ranking'}</button>
        ${s.confirmed ? '<button class="btn red" id="sreveal">Pokaż ranking wszystkim</button>' : ''}`;
    } else {
      body = `<div class="card"><div class="lbl">Elementy do ułożenia (w losowej kolejności)</div><ul class="players">${s.items.map((x) => `<li><span class="pn">${esc(x)}</span></li>`).join('')}</ul></div>
        <div class="card" style="text-align:center">${s.confirmed ? '✔ ' + esc(nameOf(s.rankerId)) + ' ułożył(a) ranking.' : esc(nameOf(s.rankerId)) + ' układa swój ranking…'}<br><small style="color:var(--mut)">Ustalcie razem na głos, jak według was go ułożył(a).</small></div>`;
    }
    return `${header()}
      <div class="card"><div class="lbl">Czyj ranking</div><div style="font-size:22px;font-weight:800">${esc(nameOf(s.rankerId))}${mine ? ' (ty)' : ''}</div><p>${esc(s.title)}</p></div>
      ${body}${showFooter(s.rankerId)}`;
  }
  function detectiveView(s) {
    const c = s.card;
    let card = '';
    if (c) {
      const html = c.role === 'morderca'
        ? `<div class="big">🔪 Jesteś MORDERCĄ</div><div style="font-size:15px;color:var(--mut)">Jesteś ${esc(c.character)}. O ${esc(s.time)} zabiłeś ${esc(s.victim)} w miejscu: <b>${esc(c.room)}</b>. Byłeś tam sam.</div><div class="hint">Twoje kłamstwo: byłeś w <b>${esc(c.fakeRoom)}</b> i widziałeś tam: ${c.fakeSeen.length ? c.fakeSeen.map(esc).join(', ') : 'nikogo'}. Kłam przekonująco.</div>`
        : `<div class="big">${esc(c.character)}</div><div style="font-size:15px;color:var(--mut)">O ${esc(s.time)} byłeś w miejscu: <b>${esc(c.room)}</b>.<br>Widziałeś tam: ${c.seen.length ? c.seen.map(esc).join(', ') : '<b>nikogo</b>'}.</div><div class="hint">Mówisz prawdę. Szukaj niespójności w cudzych alibi.</div>`;
      card = secretBox('Twoja karta', html);
    }
    return `${header()}
      <div class="card"><b>${esc(s.name)}</b><p>${esc(s.intro)}</p><p><b>Ofiara:</b> ${esc(s.victim)}<br><b>Miejsce zbrodni:</b> ${esc(s.murderRoom)}<br><b>Godzina:</b> ${esc(s.time)}<br><b>Inne miejsca:</b> ${s.rooms.map(esc).join(', ')}</p></div>
      ${card}
      <div class="card"><b>Kto jest kim</b><ul class="players">${s.cast.map((x) => `<li><span class="pn">${esc(nameOf(x.id))}${x.id === me ? ' <small>(ty)</small>' : ''}</span><span>${esc(x.character)}${s.murdererId === x.id ? '<span class="pill">MORDERCA</span>' : ''}</span></li>`).join('')}</ul></div>
      <p style="text-align:center">Mówcie na głos, gdzie byliście i kogo widzieliście. Jedna osoba kłamie.</p>
      ${isHost() && !s.revealed ? '<button class="btn red" id="sreveal">Ujawnij mordercę</button>' : ''}
      ${showFooter(null)}`;
  }

  // ---------- render ----------
  function render() {
    const active = document.activeElement;
    if (active && active.tagName === 'INPUT' && !state) return; // nie psuj pisania
    let html;
    if (state) {
      html = { lobby, play, vote: votePhase, result: resultPhase, night: wNight, day: wDay, wvote: wVote, wlynch: wLynch, wend: wEnd, show: showPhase }[state.phase]();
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
    on('hlobby', () => send({ t: 'lobby' }));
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
    on('wready', () => send({ t: 'wready' }));
    on('snext', () => send({ t: 'snext' }));
    on('sreveal', () => send({ t: 'sreveal' }));
    on('rconfirm', () => send({ t: 'rconfirm' }));
    $app.querySelectorAll('[data-rmove]').forEach((b) => b.addEventListener('click', () => {
      const [i, d] = b.dataset.rmove.split(':').map(Number);
      const o = state.s.order.slice(); const j = i + d;
      if (j < 0 || j >= o.length) return;
      [o[i], o[j]] = [o[j], o[i]];
      send({ t: 'rorder', order: o });
    }));
    on('wforce', () => send({ t: 'wforce' }));
    on('wnext', () => send({ t: 'wnext' }));
    on('nextspeak', () => send({ t: 'nextspeak' }));
    on('forcevote', () => send({ t: 'forcevote' }));
    on('secret', () => { revealed = !revealed; render(); });
    $app.querySelectorAll('[data-game]').forEach((b) => { if (state) b.addEventListener('click', () => send({ t: 'settings', game: b.dataset.game })); });
    $app.querySelectorAll('[data-imp]').forEach((b) => b.addEventListener('click', () => send({ t: 'settings', impostors: b.dataset.imp === 'auto' ? 'auto' : Number(b.dataset.imp) })));
    $app.querySelectorAll('[data-knows]').forEach((b) => b.addEventListener('click', () => send({ t: 'settings', impostorKnows: b.dataset.knows === '1' })));
    $app.querySelectorAll('[data-wact]').forEach((b) => b.addEventListener('click', () => send({ t: 'wact', target: b.dataset.wact })));
    $app.querySelectorAll('[data-wvote]').forEach((b) => b.addEventListener('click', () => send({ t: 'wvote', target: b.dataset.wvote })));
    $app.querySelectorAll('[data-seer]').forEach((b) => b.addEventListener('click', () => send({ t: 'settings', seer: b.dataset.seer === '1' })));
    $app.querySelectorAll('[data-doc]').forEach((b) => b.addEventListener('click', () => send({ t: 'settings', doctor: b.dataset.doc === '1' })));
    $app.querySelectorAll('[data-vote]').forEach((b) => b.addEventListener('click', () => send({ t: 'vote', target: b.dataset.vote })));
    $app.querySelectorAll('[data-kick]').forEach((b) => b.addEventListener('click', () => send({ t: 'kick', id: b.dataset.kick })));
  }

  // wejscie z linku ?kod=XXXX od razu na ekran dolaczania
  if (new URL(location.href).searchParams.get('kod')) screen = 'join';
  setInterval(() => {
    const el = document.getElementById('timer');
    if (!el || !state || !state.s) return;
    const left = Math.max(0, 60 - Math.floor((Date.now() - timerBase) / 1000));
    el.textContent = left > 0 ? String(left) : '⏰ Czas!';
  }, 500);
  render();
  connect();
})();

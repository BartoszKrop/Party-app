'use strict';
// Rdzeń strony: połączenie z serwerem, ekrany poza pokojem (hub, dołączanie, zasady), rysowanie i zegary.
// Ekrany w pokoju są w views/, wspólne klocki w common.js, spis gier w games.js.
(function () {
  const A = window.App; const UI = window.UI; const L = window.I18N; const { VIEWS } = window;
  const { GAMES } = window.Games;
  const { LS, esc, confirm, isCard, metaLine, tint, rulesBtn, on, each, toast, running, leaveFullscreen } = A;
  const $app = document.getElementById('app');
  const $conn = document.getElementById('conn');

  let ws = null;
  let raw = null;       // A.state prosto z serwera, przed tłumaczeniem
  let screen = 'hub';   // hub | join (poza pokojem)
  let pickedGame = 'pytania';
  let joinOnly = false; // wejście z kodem: bez wyboru gry
  let lastRoundKey = '';
  let pendingGameOnCreate = null;
  let rulesScroll = 0;
  let rulesFor = null;  // otwarta strona zasad (poza i w trakcie gry)
  let retry = 0;

  // widok, który obsługuje to, co dzieje się w pokoju
  const view = () => (A.state.phase === 'lobby' ? VIEWS.lobby : VIEWS[GAMES[A.state.settings.game].group]);

  // ---------- połączenie ----------
  // treści gier w moim języku; imiona i treści oznaczone, żeby słownik ich nie ruszał
  function localize(room) {
    const r = JSON.parse(JSON.stringify(room)); const c = (t) => (typeof t === 'string' ? L.mark(L.content(t, r.tr)) : t);
    for (const p of [...r.players, ...(r.knocks || [])]) p.name = L.mark(p.name);
    for (const o of [r.card, r.result, r.s]) {
      if (!o) continue;
      for (const k of ['label', 'text', 'hint', 'crewText', 'impText', 'riddle', 'solution', 'cat', 'word', 'title']) if (o[k]) o[k] = c(o[k]);
      for (const k of ['items', 'scale', 'cats']) if (o[k]) o[k] = o[k].map(c);
      if (o.words) o.words = o.words.map((w) => (typeof w === 'string' ? c(w) : { ...w, word: c(w.word) }));
    }
    return r;
  }
  L.onready = () => { if (raw && A.state) A.state = localize(raw); render(); };
  L.onlang = (l) => { send({ t: 'lang', lang: l }); L.onready(); };
  function connect() {
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    ws = new WebSocket(proto + '://' + location.host);
    ws.onopen = () => {
      retry = 0;
      $conn.classList.add('hidden');
      const tok = LS.get('pa_token'), code = LS.get('pa_code');
      if (tok && code) send({ t: 'rejoin', token: tok, code, lang: L.lang() });
    };
    ws.onmessage = (e) => {
      let m; try { m = JSON.parse(e.data); } catch (x) { return; }
      if (m.t === 'joined') {
        LS.set('pa_token', m.token); LS.set('pa_code', m.code);
        A.err = '';
        if (pendingGameOnCreate) { send({ t: 'settings', game: pendingGameOnCreate }); pendingGameOnCreate = null; }
      } else if (m.t === 'state') {
        A.me = m.me; raw = m.room; A.state = localize(raw);
        A.timerBase = A.state.s && typeof A.state.s.ageMs === 'number' ? Date.now() - A.state.s.ageMs : null;
        A.endsAt = A.state.s && typeof A.state.s.leftMs === 'number' ? Date.now() + A.state.s.leftMs : null;
        A.holdEnd = Date.now() + ((A.state.s && A.state.s.holdMs) || 0);
        A.thinkEnd = Date.now() + ((A.state.w && A.state.w.thinkMs) || 0);
        const key = A.state.code + ':' + A.state.round + (A.state.settings.game === 'wilkolak' ? ':' + A.state.phase : '');
        if (key !== lastRoundKey) { A.revealed = false; lastRoundKey = key; }
        A.err = '';
        render(); effects();
      } else if (m.t === 'error') {
        if (A.state && A.state.phase !== 'lobby') toast(m.msg);
        else fault(m.msg);
      } else if (m.t === 'gone') {
        LS.del('pa_token'); LS.del('pa_code');
        if (!A.state) return; // stary pokój już nie istnieje: nie ruszaj ekranu, na którym ktoś właśnie pisze
        A.state = null; A.me = null; screen = 'hub'; joinOnly = false; wasMine = wasRunning = false; UI.wake(false); render();
      }
    };
    ws.onclose = () => {
      $conn.classList.remove('hidden');
      retry = Math.min(retry + 1, 6);
      setTimeout(connect, 600 * retry);
    };
  }
  // błąd wpisujemy w gotowe miejsce, żeby nie zgubić tego, co ktoś wpisał
  function fault(msg) {
    A.err = msg = L.text(msg);
    const el = $app.querySelector('.err');
    if (el) { el.textContent = msg; el.scrollIntoView({ block: 'nearest' }); } else render();
  }
  const send = A.send = (o) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); };

  // ---------- ekrany poza pokojem ----------
  let howMany = 0; // filtr „ile was jest”, 0 = bez filtra
  const fits = (g) => !howMany || (howMany >= GAMES[g].min && howMany <= GAMES[g].max);
  const tile = (g) => `<button class="gt ${isCard(g) ? 'c-card' : 'c-party'}" style="--c:${tint(g)}" ${GAMES[g].group === 'rules' ? `data-rules="${g}"` : `data-go="join" data-game="${g}"`}><span class="ic">${UI.icon(g)}</span><b>${esc(GAMES[g].name)}</b><span class="tl">${esc(GAMES[g].tag)}</span>${metaLine(g)}</button>`;
  function hub() {
    const all = Object.keys(GAMES);
    const sec = (label, list) => { const l = list.filter(fits); return l.length ? `<h2 class="group">${label}</h2><div class="grid2">${l.map(tile).join('')}</div>` : ''; };
    return `
      <h1 class="logo">Gierki<br>imprezowe</h1>
      <p class="sub">Każdy gra na swoim telefonie.</p>
      <button class="btn" id="havecode">Mam kod, dołączam</button>
      <div class="lbl">Ile was jest?</div>
      <div class="chips">${[0, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((n) => `<button data-many="${n}" class="${howMany === n ? 'sel' : ''}">${n === 0 ? 'Wszystkie' : n === 11 ? '11+' : n}</button>`).join('')}</div>
      ${sec('Imprezowe', all.filter((g) => !isCard(g)))}${sec('Karciane', all.filter(isCard))}${L.bar()}`;
  }

  function join() {
    const url = new URL(location.href);
    const prefill = (url.searchParams.get('kod') || LS.get('pa_lastcode') || '').toUpperCase();
    const g = GAMES[pickedGame];
    return `
      <button class="back" data-go="hub">← Wróć</button>
      ${joinOnly ? '<h1>Dołącz do gry</h1><p class="sub">Wpisz imię i kod z telefonu gospodarza.</p>' : `<div class="lid ${isCard(pickedGame) ? 'c-card' : ''}">${UI.icon(pickedGame)}<h1>${esc(g.name)}</h1>
      <p>${esc(g.desc)}</p>${metaLine(pickedGame)}</div>
      ${rulesBtn(pickedGame)}`}
      <div class="card">
        <div class="lbl">Twoje imię i postać</div>
        <div class="namerow"><button id="avbtn" aria-label="Zmień postać">${UI.avatar(UI.mine, 'xl')}</button><input id="name" maxlength="18" placeholder="np. Bartek" value="${esc(LS.get('pa_name') || '')}" autocomplete="off"></div>
        <div id="avpick" class="avpick hidden">
          <div class="avgrid">${UI.AV.map((e, i) => `<button data-av="${i}" class="${UI.mine.av === i ? 'sel' : ''}">${e}</button>`).join('')}</div>
          <div class="avcols">${UI.COL.map((c, i) => `<button data-col="${i}" class="${UI.mine.col === i ? 'sel' : ''}" style="background:${c}" aria-label="Kolor ${i + 1}"></button>`).join('')}</div>
        </div>
        <div class="err" role="alert">${esc(A.err)}</div>
        ${joinOnly ? '' : '<button class="btn" id="create">Stwórz pokój</button>'}
      </div>
      <div class="card">
        <div class="lbl">${joinOnly ? 'Kod pokoju' : 'Albo dołącz kodem'}</div>
        <input id="code" class="code" maxlength="4" placeholder="KOD" value="${esc(prefill)}" autocomplete="off">
        <button class="btn ${joinOnly ? '' : 'ghost'}" id="join">Dołącz</button>
      </div>`;
  }

  function rules() {
    return `
      <button class="back" id="rulesback">← Wróć</button>
      <h1>${esc(GAMES[rulesFor].name)}</h1>
      <p class="sub">Zasady krok po kroku</p>
      <div id="rulesbody"></div>
      <button class="btn ghost" id="rulesback2">Rozumiem, wracam</button>`;
  }

  // ---------- po każdym nowym stanie: dźwięk, konfetti, niegasnący ekran ----------
  let wasMine = false; let wasRunning = false; let guessed = 0; let lastStage = '';
  function needsMe() { // czy gra czeka na mój ruch
    const { state } = A; const v = view();
    return !!(state.phase === 'show' && state.s && v.todo && v.todo(state.s, A.me));
  }
  function effects() { // po każdym nowym stanie z serwera
    const now = needsMe(); const run = running();
    const x = A.state.s;
    if (wasRunning && !run && A.state.phase !== 'lobby' && (!x || x.over || x.winner)) { UI.confetti(); UI.finale(); }
    else if (now && !wasMine) UI.myTurn();
    const n = x && x.kind === 'czolko' && x.stage === 'go' ? x.words.length : 0;
    if (n > guessed) UI.ding(x.words[n - 1].ok);
    guessed = n;
    const stage = x ? x.kind + x.stage : '';
    if ((lastStage === 'czolkogo' && stage === 'czolkoreveal') || (lastStage === 'panstwaanswer' && stage === 'panstwacheck')) UI.buzzer();
    lastStage = stage;
    wasMine = now; wasRunning = run;
    UI.wake(A.state.phase !== 'lobby');
  }

  // ---------- rysowanie ----------
  let wasView = '';
  // ktoś pisze albo przeciąga wskazówkę: przebudowa ekranu by mu przerwała
  const busy = () => VIEWS.agents.busy() || VIEWS.party.busy(A.state);
  function render() {
    const { state } = A;
    if (!rulesFor && busy()) return;
    const inShow = (kind) => !!state && state.phase === 'show' && state.s.kind === kind;
    if (VIEWS.agents.isFull() && !inShow('agenci')) VIEWS.agents.closeFull();
    const html = rulesFor ? rules() : state ? view().html(A.ctx()) : { hub, join }[screen]();

    // plansza agentów i trwające Czółko zajmują cały ekran, reszta z niego wychodzi
    const wide = VIEWS.agents.isFull() || (inShow('czolko') && state.s.stage !== 'reveal');
    if (!wide) leaveFullscreen();
    const shown = rulesFor || (state ? state.settings.game : screen === 'join' && !joinOnly ? pickedGame : '');
    document.body.style.setProperty('--c', shown ? tint(shown) : '#a78bff');
    $app.innerHTML = L.html(html + (state && !rulesFor && !wide ? L.bar() : '')); // tu polski HTML zmienia się w język gracza
    if (rulesFor) document.getElementById('rulesbody').innerHTML = L.rules(rulesFor);

    const viewKey = rulesFor || (state ? state.phase + state.round : screen);
    if (viewKey !== wasView) { // łagodne przejście tylko przy zmianie ekranu
      wasView = viewKey;
      $app.classList.remove('enter'); void $app.offsetWidth; $app.classList.add('enter');
    }
    bindCommon();
    if (rulesFor) return;
    if (!state) bindOutside();
    else view().bind($app, A.ctx());
  }
  A.render = render;

  // przyciski wspólne dla wielu ekranów; przyciski jednej gry podpina jej widok
  function bindCommon() {
    each('rules', (g) => {
      const input = document.getElementById('name');
      if (input && input.value.trim()) LS.set('pa_name', input.value.trim());
      if (document.activeElement) document.activeElement.blur();
      rulesScroll = window.scrollY; rulesFor = g; render(); window.scrollTo(0, 0);
    });
    for (const id of ['rulesback', 'rulesback2']) on(id, () => { rulesFor = null; render(); window.scrollTo(0, rulesScroll); });
    const lg = document.getElementById('lang');
    if (lg) lg.addEventListener('change', () => L.set(lg.value));
    on('sound', () => { UI.toggleSound(); render(); });
    each('knock', (v) => { const [id, ok] = v.split(':'); send({ t: 'letin', id, ok: ok === '1' }); });
    const toLobby = () => { if (!running() || confirm('Przerwać grę dla wszystkich i wrócić do lobby?')) send({ t: 'lobby' }); };
    on('hlobby', toLobby);
    on('tolobby', toLobby);
    on('leave', () => { if (running() && !confirm('Wyjść z trwającej gry?')) return; LS.del('pa_token'); LS.del('pa_code'); send({ t: 'leave' }); });
    on('next', () => send({ t: 'next' }));   // następna runda Impostora i Wilkołaka
    on('snext', () => send({ t: 'snext' })); // następna runda reszty gier
    on('secret', () => { // odkryj albo zakryj moją kartę
      const v = view(); if (v.onreveal) v.onreveal();
      A.revealed = !A.revealed; A.flipAt = Date.now(); render();
    });
  }
  // hub i dołączanie
  function bindOutside() {
    each('go', (to, b) => {
      screen = to; if (b.dataset.game) { pickedGame = b.dataset.game; joinOnly = false; } A.err = ''; render(); window.scrollTo(0, 0);
    });
    on('havecode', () => { joinOnly = true; screen = 'join'; A.err = ''; render(); window.scrollTo(0, 0); });
    each('many', (v, b) => {
      const x = b.parentNode.scrollLeft; howMany = Number(v); render();
      const c = $app.querySelector('.chips'); if (c) c.scrollLeft = x;
    });
    // postać: zmieniamy od razu na stronie, bez odświeżania, żeby nie zgubić wpisanego imienia
    on('avbtn', () => document.getElementById('avpick').classList.toggle('hidden'));
    for (const k of ['av', 'col']) each(k, (v, b) => {
      UI.setMine(k, Number(v));
      $app.querySelectorAll(`[data-${k}]`).forEach((o) => o.classList.toggle('sel', o === b));
      document.getElementById('avbtn').innerHTML = UI.avatar(UI.mine, 'xl');
    });
    const nameVal = () => {
      const v = document.getElementById('name').value.trim();
      if (v) LS.set('pa_name', v);
      return v;
    };
    on('create', () => { const n = nameVal(); if (!n) return fault('Wpisz imię.'); pendingGameOnCreate = pickedGame; send({ t: 'create', name: n, av: UI.mine.av, col: UI.mine.col, lang: L.lang() }); });
    on('join', () => {
      const n = nameVal(); const c = document.getElementById('code').value.trim().toUpperCase();
      if (!n) return fault('Wpisz imię.');
      if (c.length !== 4) return fault('Kod ma 4 litery.');
      LS.set('pa_lastcode', c); send({ t: 'join', name: n, code: c, av: UI.mine.av, col: UI.mine.col, lang: L.lang() });
    });
    const enter = (id, fn) => { const el = document.getElementById(id); if (el) el.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); fn(); } }); };
    const press = (id) => document.getElementById(id).click();
    enter('code', () => press('join'));
    enter('name', () => { if (!joinOnly) press('create'); else if (document.getElementById('code').value.trim().length === 4) press('join'); else document.getElementById('code').focus(); });
  }

  // ---------- start i zegary ----------
  // wejscie z linku ?kod=XXXX od razu na ekran dolaczania
  if (new URL(location.href).searchParams.get('kod')) { screen = 'join'; joinOnly = true; }
  // zegary: co chwilę odświeżamy same cyfry, a cały ekran tylko przy zmianie etapu
  let kalOver = true; let wasThinking = false; let wasCounting = false; let wasHolding = false;
  setInterval(() => {
    if (!A.state) return;
    const el = document.getElementById('timer');
    if (el && A.timerBase !== null) {
      const left = Math.max(0, 60 - Math.floor((Date.now() - A.timerBase) / 1000));
      el.textContent = left > 0 ? String(left) : L.text('⏰ Czas!');
      if (!left && !kalOver) UI.buzzer();
      kalOver = !left;
    } else kalOver = true;

    const thinking = A.state.phase === 'night' && A.thinkEnd > Date.now();
    const th = document.getElementById('think');
    if (thinking && th) th.textContent = String(Math.ceil((A.thinkEnd - Date.now()) / 1000));
    if (wasThinking && !thinking && A.state.phase === 'night') { if (A.state.w && !A.state.w.dead) UI.myTurn(); render(); }
    wasThinking = thinking;

    const holding = A.holdEnd > Date.now(); const hd = document.getElementById('hold');
    if (holding && hd) hd.textContent = String(Math.ceil((A.holdEnd - Date.now()) / 1000));
    if (wasHolding && !holding && A.state.s && A.state.s.kind === 'oszust') render();
    wasHolding = holding;

    const ms = A.endsAt === null ? null : A.endsAt - Date.now();
    VIEWS.party.tick(A.state, ms, send);
    const counting = ms !== null && ms > 60000;
    if (wasCounting && !counting && ms !== null) render();
    wasCounting = counting;
  }, 200);
  render();
  connect();
})();

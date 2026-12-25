'use strict';
(function () {
  const $app = document.getElementById('app');
  const $conn = document.getElementById('conn');
  const LS = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } },
  };
  const L = window.I18N;
  const confirm = L.ask;
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const GAMES = {
    pytania: { name: 'Impostor: pytania', desc: 'Prawie wszyscy dostają to samo pytanie, impostorzy podobne. Odpowiadacie na głos i szukacie, kto kręci.' },
    slowa: { name: 'Impostor: słowa', desc: 'Impostor ma inne słowo niż reszta. Mówicie skojarzenia i wykrywacie, kto nie pasuje.' },
    wilkolak: { name: 'Wilkołak', desc: 'Nocą wilkołaki zjadają mieszkańców, w dzień wioska szuka winnych. Telefon jest narratorem, nikt nie odpada z zabawy.' },
  };
  Object.assign(GAMES, {
    czarne: { name: 'Czarne historie', desc: 'Jedna osoba zna rozwiązanie zagadki, reszta zadaje jej pytania na „tak/nie”.', short: 'Czarne historie' },
    kalambury: { name: 'Kalambury', desc: 'Telefon losuje hasło tylko dla pokazującego. Kolejka zmienia się sama.', short: 'Kalambury' },
    ranking: { name: 'Ranking', desc: 'Jedna osoba układa ranking po cichu, reszta zgaduje wspólnie, jak go ułożyła.', short: 'Ranking' },
  });
  Object.assign(GAMES, {
    stol: { name: 'Okrągły Stół', desc: 'Ukryte drużyny dobrych i złych, misje i sabotaż. Od 5 do 10 osób.', short: 'Okrągły Stół' },
    agenci: { name: 'Tajni agenci', desc: 'Dwie drużyny, 25 słów. Kapitan daje jedno skojarzenie i liczbę, drużyna zgaduje. Od 4 osób.', short: 'Tajni agenci' },
  });
  Object.assign(GAMES, {
    makao: { name: 'Makao', desc: 'Klasyk: dokładasz do koloru lub figury, dobierasz, walczysz i krzyczysz „Makao!”. Do 8 osób.', short: 'Makao' },
    pan: { name: 'Pan', desc: 'Pozbądź się kart, dokładając coraz wyższe. Ostatni zostaje Panem. 2–4 osoby.', short: 'Pan' },
    oszust: { name: 'Oszust', desc: 'Kładziesz karty zakryte i mówisz, co to. Kłamać wolno, byle nie dać się złapać. Do 8 osób.', short: 'Oszust' },
    piotrus: { name: 'Piotruś', desc: 'Ciągniecie od siebie karty i zbieracie pary. Kto zostanie z Piotrusiem? Do 8 osób.', short: 'Piotruś' },
  });
  Object.assign(GAMES, {
    kent: { name: 'Kent', desc: 'W parach zbieracie cztery takie same karty i dajecie partnerowi tajny znak. Wszyscy grają naraz.', short: 'Kent' },
    duren: { name: 'Dureń', desc: 'Atakujesz i bronisz się wyższą kartą albo atutem. Kto zostanie z kartami, jest durniem.', short: 'Dureń' },
  });
  // [od ilu osób, do ilu, ile minut]
  Object.assign(GAMES, {
    fala: { name: 'Na jednej fali', desc: 'Jedna osoba zna ukryty punkt na skali i daje skojarzenie. Reszta celuje wskazówką jak najbliżej.', short: 'Na fali' },
    milion: { name: 'Milion, ale…', desc: 'Milion złotych albo ktoś 10/10, ale jest haczyk. Zgadnijcie, co wybierze dana osoba.', short: 'Milion, ale' },
    zdanie: { name: 'Dokończ zdanie', desc: 'Czerwona karta to zdanie z luką, białe to odpowiedzi. Sędzia wybiera najśmieszniejszą. Humor dla dorosłych.', short: 'Zdanie' },
  });
  Object.assign(GAMES, {
    czolko: { name: 'Czółko', desc: 'Masz hasło na czole i 60 sekund. Reszta tłumaczy, ty zgadujesz, ile zdążysz.', short: 'Czółko' },
    panstwa: { name: 'Państwa-miasta', desc: 'Jedna litera, sześć kategorii. Kto pierwszy wypełni wszystko, woła STOP. Punkty liczą się same.', short: 'Państwa' },
  });
  GAMES.nuta = { name: 'Co to leci?', desc: 'Leci 10 sekund znanej piosenki. Każdy u siebie wpisuje rok, wykonawcę albo tytuł.', short: 'Co to leci?' };
  const ROUNDS = ['fala', 'milion', 'zdanie', 'czolko', 'panstwa', 'nuta'];
  const META = {
    fala: [2, 16, 15], milion: [3, 16, 15], zdanie: [3, 10, 25], czolko: [2, 16, 10], panstwa: [2, 10, 15], nuta: [2, 16, 10],
    pytania: [4, 16, 10], slowa: [4, 16, 10], wilkolak: [6, 16, 20], czarne: [2, 16, 10], kalambury: [3, 16, 15], ranking: [3, 16, 10],
    stol: [5, 10, 30], agenci: [4, 16, 20], kontakt: [3, 10, 15],
    makao: [2, 8, 10], pan: [2, 4, 10], kent: [4, 10, 15], oszust: [3, 8, 15], duren: [2, 6, 15], piotrus: [2, 8, 5],
  };
  const UI = window.UI;
  const people = (g) => META[g][0] + (META[g][1] >= 16 ? '+' : '–' + META[g][1]);
  const metaLine = (g) => `<span class="meta">${UI.icon('people')}${people(g)}${UI.icon('clock')}${META[g][2]} min</span>`;
  const CARDS = ['makao', 'pan', 'kent', 'oszust', 'duren', 'piotrus'];
  GAMES.pytania.short = 'Pytania'; GAMES.slowa.short = 'Słowa'; GAMES.wilkolak.short = 'Wilkołak';
  const SHOW = ['czarne', 'kalambury', 'ranking', 'stol', 'agenci', ...CARDS, ...ROUNDS];
  const ROLES = {
    wilk: ['🐺', 'Wilkołak', 'Co noc wspólnie z innymi wilkołakami wybieracie ofiarę. W dzień udajesz niewinnego.'],
    wies: ['🧑‍🌾', 'Wieśniak', 'Nie masz mocy. Obserwuj i głosuj mądrze. Nocą dotknij kogokolwiek, żeby nikt nie wiedział, że nic nie robisz.'],
    widzaca: ['🔮', 'Widząca', 'Co noc sprawdzasz jedną osobę: dowiesz się rano, czy jest wilkołakiem.'],
    lekarz: ['🩺', 'Lekarz', 'Od drugiej nocy chronisz jedną osobę (także siebie) przed zjedzeniem. Nie możesz dwa razy z rzędu tej samej.'],
  };

  let ws = null;
  let state = null;     // ostatni stan pokoju z serwera, w moim języku
  let raw = null;       // ten sam stan prosto z serwera
  let me = null;        // moje id
  let screen = 'hub';   // hub | join | rules  (poza pokojem)
  let pickedGame = 'pytania';
  let joinOnly = false; // wejście z kodem: bez wyboru gry
  let err = '';
  let revealed = false;
  let lastRoundKey = '';
  let pendingGameOnCreate = null;
  let rulesScroll = 0;
  let rulesFor = null;  // otwarta strona zasad (poza i w trakcie gry)
  let retry = 0;

  // ---------- połączenie ----------
  // treści gier w moim języku; imiona i treści oznaczone, żeby słownik ich nie ruszał
  function localize(room) {
    const r = JSON.parse(JSON.stringify(room)); const c = (t) => (typeof t === 'string' ? L.mark(L.content(t, r.tr)) : t);
    for (const p of [...r.players, ...(r.knocks || [])]) p.name = L.mark(p.name);
    for (const o of [r.card, r.result, r.s]) {
      if (!o) continue;
      if (o.en) { if (o.text) o.text = L.mark(o.text); continue; }
      for (const k of ['label', 'text', 'hint', 'crewText', 'impText', 'riddle', 'solution', 'cat', 'word', 'title']) if (o[k]) o[k] = c(o[k]);
      for (const k of ['items', 'scale', 'cats']) if (o[k]) o[k] = o[k].map(c);
      if (o.words) o.words = o.words.map((w) => (typeof w === 'string' ? c(w) : { ...w, word: c(w.word) }));
    }
    return r;
  }
  L.onready = () => { if (raw && state) state = localize(raw); render(); };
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
        err = '';
        if (pendingGameOnCreate) { send({ t: 'settings', game: pendingGameOnCreate }); pendingGameOnCreate = null; }
      } else if (m.t === 'state') {
        me = m.me; raw = m.room; state = localize(raw);
        timerBase = state.s && typeof state.s.ageMs === 'number' ? Date.now() - state.s.ageMs : null;
        endsAt = state.s && typeof state.s.leftMs === 'number' ? Date.now() + state.s.leftMs : null;
        holdEnd = Date.now() + ((state.s && state.s.holdMs) || 0);
        thinkEnd = Date.now() + ((state.w && state.w.thinkMs) || 0);
        const key = state.code + ':' + state.round + (state.settings.game === 'wilkolak' ? ':' + state.phase : '');
        if (key !== lastRoundKey) { revealed = false; lastRoundKey = key; }
        err = '';
        render(); effects();
      } else if (m.t === 'error') {
        if (state && state.phase !== 'lobby') toast(m.msg);
        else fault(m.msg);
      } else if (m.t === 'gone') {
        LS.del('pa_token'); LS.del('pa_code');
        if (!state) return; // stary pokój już nie istnieje: nie ruszaj ekranu, na którym ktoś właśnie pisze
        state = null; me = null; screen = 'hub'; joinOnly = false; wasMine = wasRunning = false; UI.wake(false); render();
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
    err = msg = L.text(msg);
    const el = $app.querySelector('.err');
    if (el) { el.textContent = msg; el.scrollIntoView({ block: 'nearest' }); } else render();
  }
  function toast(msg) {
    const old = document.querySelector('.toast'); if (old) old.remove();
    const el = document.createElement('div');
    el.className = 'toast'; el.textContent = L.text(msg); el.setAttribute('role', 'alert');
    document.body.appendChild(el); setTimeout(() => el.remove(), 3500);
  }
  function send(o) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); }

  // ---------- widoki poza pokojem ----------
  const PARTY = ['nuta', 'fala', 'zdanie', 'milion', 'czolko', 'panstwa', 'pytania', 'slowa', 'wilkolak', 'czarne', 'kalambury', 'ranking', 'stol', 'agenci', 'kontakt'];
  const TAGLINE = {
    nuta: '10 sekund piosenki i zgadujesz',
    fala: 'Traf w punkt na skali', milion: 'Bierzesz czy nie bierzesz?', zdanie: 'Najgłupsza odpowiedź wygrywa',
    czolko: 'Ile haseł w minutę?', panstwa: 'Jedna litera i STOP!', pytania: 'Kto odpowiada na inne pytanie?', slowa: 'Kto ma inne słowo?', wilkolak: 'Nocą giną, w dzień oskarżają', czarne: 'Zagadki na „tak” i „nie”',
    kalambury: 'Pokaż hasło bez słów', ranking: 'Zgadnij, jak to ułożył', stol: 'Misje, zdrajcy i Merlin', agenci: 'Dwie drużyny, jedno skojarzenie', kontakt: 'Same zasady, bez telefonu',
    makao: 'Klasyk z walką i żądaniami', pan: 'Zrzuć karty, nie zostań Panem', kent: 'Pary i tajne znaki', oszust: 'Kłam albo sprawdzaj', duren: 'Atak, obrona i atut', piotrus: 'Nie zostań z Piotrusiem',
  };
  // każda gra ma swój kolor: kafelek, nagłówek, zakryta karta
  const TINT = { nuta: '#c3e65a', fala: '#3ed6c4', zdanie: '#ff7a70', milion: '#ffd166', czolko: '#ffa24d', panstwa: '#7cb3ff', pytania: '#a78bff', slowa: '#f79be0', wilkolak: '#a9b4e8',
    czarne: '#ff7a70', kalambury: '#6fdc8c', ranking: '#ffd166', stol: '#ffa24d', agenci: '#7cb3ff', kontakt: '#3ed6c4' };
  const tint = (g) => `--c:${TINT[g] || '#5fd6a0'}`;
  let howMany = 0; // filtr „ile was jest”, 0 = bez filtra
  const fits = (g) => !howMany || (howMany >= META[g][0] && (howMany <= META[g][1]));
  const tile = (g) => `<button class="gt ${CARDS.includes(g) ? 'c-card' : 'c-party'}" style="${tint(g)}" ${g === 'kontakt' ? 'data-rules="kontakt"' : `data-go="join" data-game="${g}"`}><span class="ic">${UI.icon(g)}</span><b>${g === 'kontakt' ? 'Kontakt' : esc(GAMES[g].name)}</b><span class="tl">${esc(TAGLINE[g])}</span>${metaLine(g)}</button>`;
  function hub() {
    const sec = (label, list) => { const l = list.filter(fits); return l.length ? `<h2 class="group">${label}</h2><div class="grid2">${l.map(tile).join('')}</div>` : ''; };
    return `
      <h1 class="logo">Gierki<br>imprezowe</h1>
      <p class="sub">Każdy gra na swoim telefonie.</p>
      <button class="btn" id="havecode">Mam kod, dołączam</button>
      <div class="lbl">Ile was jest?</div>
      <div class="chips">${[0, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((n) => `<button data-many="${n}" class="${howMany === n ? 'sel' : ''}">${n === 0 ? 'Wszystkie' : n === 11 ? '11+' : n}</button>`).join('')}</div>
      ${sec('Imprezowe', PARTY)}${sec('Karciane', CARDS)}${L.bar()}`;
  }

  function join() {
    const url = new URL(location.href);
    const prefill = (url.searchParams.get('kod') || LS.get('pa_lastcode') || '').toUpperCase();
    const g = GAMES[pickedGame];
    return `
      <button class="back" data-go="hub">← Wróć</button>
      ${joinOnly ? '<h1>Dołącz do gry</h1><p class="sub">Wpisz imię i kod z telefonu gospodarza.</p>' : `<div class="lid ${CARDS.includes(pickedGame) ? 'c-card' : ''}">${UI.icon(pickedGame)}<h1>${esc(g.name)}</h1>
      <p>${esc(g.desc)}</p>${metaLine(pickedGame)}</div>
      ${rulesBtn(pickedGame)}`}
      <div class="card">
        <div class="lbl">Twoje imię i postać</div>
        <div class="namerow"><button id="avbtn" aria-label="Zmień postać">${UI.avatar(UI.mine, 'xl')}</button><input id="name" maxlength="18" placeholder="np. Bartek" value="${esc(LS.get('pa_name') || '')}" autocomplete="off"></div>
        <div id="avpick" class="avpick hidden">
          <div class="avgrid">${UI.AV.map((e, i) => `<button data-av="${i}" class="${UI.mine.av === i ? 'sel' : ''}">${e}</button>`).join('')}</div>
          <div class="avcols">${UI.COL.map((c, i) => `<button data-col="${i}" class="${UI.mine.col === i ? 'sel' : ''}" style="background:${c}" aria-label="Kolor ${i + 1}"></button>`).join('')}</div>
        </div>
        <div class="err" role="alert">${esc(err)}</div>
        ${joinOnly ? '' : '<button class="btn" id="create">Stwórz pokój</button>'}
      </div>
      <div class="card">
        <div class="lbl">${joinOnly ? 'Kod pokoju' : 'Albo dołącz kodem'}</div>
        <input id="code" class="code" maxlength="4" placeholder="KOD" value="${esc(prefill)}" autocomplete="off">
        <button class="btn ${joinOnly ? '' : 'ghost'}" id="join">Dołącz</button>
      </div>`;
  }

  function rules() {
    const key = rulesFor || 'kontakt';
    const name = key === 'kontakt' ? 'Kontakt' : GAMES[key].name;
    return `
      <button class="back" id="rulesback">← Wróć</button>
      <h1>${esc(name)}</h1>
      <p class="sub">Zasady krok po kroku</p>
      <div id="rulesbody"></div>
      <button class="btn ghost" id="rulesback2">Rozumiem, wracam</button>`;
  }
  const rulesBtn = (g) => `<button class="btn ghost" data-rules="${g}">Jak grać? Pełne zasady</button>`;

  // ---------- widoki w pokoju ----------
  const isHost = () => state && state.hostId === me;
  const ava = (id) => UI.avatar(state.players.find((x) => x.id === id));
  const nameOf = (id) => { const p = state.players.find((x) => x.id === id); return p ? p.name : '?'; };

  // trwa partia, której szkoda byłoby przypadkiem skasować
  function running() {
    if (state && state.phase === 'result' && state.result && state.result.pending) return true;
    if (!state || ['lobby', 'result', 'wend'].includes(state.phase)) return false;
    const x = state.s;
    return !(x && state.phase === 'show' && (x.over || x.winner || x.revealed));
  }
  function header() {
    const g = state.settings.game;
    const b = (id, ic, label, extra) => `<button class="hb" ${id ? `id="${id}"` : ''} ${extra || ''} aria-label="${label}" title="${label}">${UI.icon(ic)}</button>`;
    return `<div class="hd"><div class="ht"><b>${esc(GAMES[g].name)}</b><small>${esc(state.code)}${state.round ? ' · runda ' + state.round : ''}</small></div>${isHost() && state.phase !== 'lobby' ? b('hlobby', 'home', 'Lobby') : ''}${b('', 'book', 'Zasady', `data-rules="${g}"`)}${b('sound', UI.soundOn() ? 'bell' : 'mute', UI.soundOn() ? 'Wyłącz dźwięk' : 'Włącz dźwięk')}${b('leave', 'exit', 'Wyjdź')}</div>${state.watching ? '<div class="note">👀 Oglądasz tę partię. Zagrasz od następnej.</div>' : ''}${(state.knocks || []).map((k) => `<div class="card"><b>${esc(k.name)} chce wrócić do gry</b><p>Z innego telefonu albo przeglądarki. Zobaczy karty tego gracza, więc sprawdź, czy to na pewno ta osoba.</p><div class="row"><button class="btn ghost" data-knock="${esc(k.id)}:0">Nie</button><button class="btn" data-knock="${esc(k.id)}:1">Wpuść</button></div></div>`).join('')}`;
  }

  // wyniki z całego wieczoru
  function evening() {
    const list = state.players.filter((p) => p.score || p.fails);
    if (!list.length) return '';
    const all = state.players.slice().sort((x, y) => y.score - x.score || x.fails - y.fails);
    return `<div class="card"><b>Wyniki wieczoru</b><ol class="board">${all.map((p) => `<li>${UI.avatar(p)}<span class="pn">${esc(p.name)}</span>${p.fails ? `<span class="fl">💀 ${p.fails}</span>` : ''}<span class="sc">${p.score} pkt</span></li>`).join('')}</ol></div>`;
  }

  function playersList(opts) {
    opts = opts || {};
    return '<ul class="players">' + state.players.map((p) => `
      <li class="${p.connected ? '' : 'away'}">${UI.avatar(p)}
        <span class="pn">${esc(p.name)}${p.id === me ? ' <small>(ty)</small>' : ''}${p.id === state.hostId ? ' <small>👑</small>' : ''}${p.connected ? '' : ' <small>rozłączony</small>'}${opts.roles && p.imp ? '<span class="pill">IMPOSTOR</span>' : ''}</span>
        ${opts.ready && p.ready ? '<span style="color:var(--ok)">✔ gotowy</span>' : ''}
        ${opts.voted && p.voted ? '<span style="color:var(--ok)">✔ zagłosował</span>' : ''}
        ${p.fails ? '<span class="fl">💀 ' + p.fails + '</span>' : ''}${p.score ? '<span class="sc">' + p.score + ' pkt</span>' : ''}
        ${opts.kick && p.id !== me ? `<button class="back" data-kick="${esc(p.id)}">✕</button>` : ''}
      </li>`).join('') + '</ul>';
  }

  function sizeNote(g) {
    const n = state.players.filter((p) => p.connected).length;
    const [lo, hi] = META[g];
    return `<p>${metaLine(g)}</p>${n < lo ? `<p class="warnp">Jest was ${n}, ta gra działa najlepiej od ${lo} osób.</p>` : n > hi ? `<p class="warnp">Jest was ${n}, a ta gra jest dla najwyżej ${hi} osób.</p>` : ''}`;
  }
  // gra na odległość: co wtedy działa inaczej
  const REMOTE = {
    nuta: 'Każdy puszcza piosenkę u siebie, więc wyciszcie mikrofony.',
    czolko: 'Hasło widzą tylko inni, na swoich telefonach.',
    agenci: 'Kapitan wpisuje podpowiedź i liczbę, a apka pilnuje, ile słów można odkryć.',
    stol: 'Na skład misji głosujecie w apce, a nie kciukami.',
    ranking: 'Grupa układa wspólny typ w apce i od razu widać, ile trafiła.',
    kalambury: 'Potrzebne są kamerki, żeby widzieć pokazującego.',
    kent: 'Tajny znak musi przejść przez rozmowę, np. umówione słowo. Ustalcie go z partnerem na osobności.',
    kontakt: '',
  };
  function lobby() {
    const s = state.settings;
    const link = location.origin + '/?kod=' + state.code;
    const host = isHost();
    const impLabel = s.impostors === 'auto' ? 'auto (' + state.impostorsNow + ')' : s.impostors;
    return `
      ${header()}
      <div class="card invite">${UI.qr(link)}
        <div><div class="lbl">Kod pokoju</div><div class="code-big">${esc(state.code)}</div>
        ${navigator.share ? '<button class="btn ghost" id="share">Wyślij link</button>' : '<button class="btn ghost" id="copy">Skopiuj link</button>'}</div>
      </div>
      <div class="card"><b>Gracze (${state.players.filter((p) => p.connected).length})</b>${playersList({ kick: host })}</div>
      ${host ? `
      <div class="card">
        <div class="lbl">Jak gracie?</div>
        <div class="seg"><button data-remote="0" class="${s.remote ? '' : 'sel'}">Obok siebie</button><button data-remote="1" class="${s.remote ? 'sel' : ''}">Zdalnie</button></div>
        <p>${s.remote ? `Zadzwońcie do siebie (rozmowa grupowa), a każdy gra u siebie. ${REMOTE[s.game] || 'Ta gra działa tak samo, rozmawiacie przez telefon.'}` : 'Siedzicie razem i mówicie na głos.'}</p>
        ${[['Gry imprezowe', PARTY.filter((g) => GAMES[g])], ['Karciane', CARDS]].map(([label, list]) => `<div class="lbl">${label}</div>
        <div class="pickg ${list === CARDS ? 'c-card' : 'c-party'}">
          ${list.map((g) => `<button data-game="${g}" style="${tint(g)}" class="${s.game === g ? 'sel' : ''}">${UI.icon(g)}${esc(GAMES[g].short)}</button>`).join('')}
        </div>`).join('')}
        ${SHOW.includes(s.game) ? `<p>${esc(GAMES[s.game].desc)}</p>${s.game === 'stol' ? `<div class="lbl">Parsifal i Morgana</div><div class="seg"><button data-perc="1" class="${s.percival ? 'sel' : ''}">Tak</button><button data-perc="0" class="${!s.percival ? 'sel' : ''}">Nie</button></div>` : ''}${s.game === 'milion' ? `<div class="lbl">Karty</div><div class="seg">${[['mix', 'Mieszane'], ['milion', 'Milion'], ['dycha', '10/10']].map(([v, n]) => `<button data-mode="${v}" class="${s.milionMode === v ? 'sel' : ''}">${n}</button>`).join('')}</div>` : ''}${s.game === 'czolko' && !s.remote ? `<div class="lbl">Gdzie widać hasło?</div><div class="seg">${[['czolo', 'Na telefonie przy czole'], ['reszta', 'Tylko u reszty']].map(([v, n]) => `<button data-cmode="${v}" class="${s.czolkoMode === v ? 'sel' : ''}">${n}</button>`).join('')}</div>` : ''}${s.game === 'nuta' ? `<div class="lbl">Pytania</div><div class="seg">${[['mix', 'Mieszane'], ['lata', 'O rok'], ['kto', 'Kto i co'], ['bingo', 'Bingo']].map(([v, n]) => `<button data-nmode="${v}" class="${s.nutaMode === v ? 'sel' : ''}">${n}</button>`).join('')}</div>${s.nutaMode === 'bingo' ? '<p>Bingo jak w Hitsterze: koło losuje kolor pytania, a za dobrą odpowiedź zakreślasz pole na swojej planszy 5×5. Wygrywa pierwsza linia.</p>' : ''}<div class="lbl">Piosenki</div><div class="seg">${[['mix', 'Wszystkie'], ['swiat', 'Zagraniczne'], ['pl', 'Polskie']].map(([v, n]) => `<button data-npool="${v}" class="${s.nutaPool === v ? 'sel' : ''}">${n}</button>`).join('')}</div><div class="lbl">Lata</div><div class="seg">${[['mix', 'Wszystkie'], ['stare', 'Do 1989'], ['srednie', '1990–2009'], ['nowe', 'Od 2010']].map(([v, n]) => `<button data-nera="${v}" class="${s.nutaEra === v ? 'sel' : ''}">${n}</button>`).join('')}</div><div class="lbl">Styl</div><div class="seg">${[['mix', 'Każdy'], ['rock', 'Rock'], ['taniec', 'Do tańca'], ['pop', 'Pop']].map(([v, n]) => `<button data-nstyle="${v}" class="${s.nutaStyle === v ? 'sel' : ''}">${n}</button>`).join('')}</div><p${state.songs < 10 ? ' class="warnp"' : ''}>${state.songs < 10 ? `W tym zestawie jest za mało piosenek: ${state.songs}. Zmień lata albo styl.` : `Piosenek w tym zestawie: ${state.songs}`}</p>` : ''}${s.game === 'zdanie' ? `<div class="lbl">Talia</div><div class="seg">${[['nasze', 'Nasze karty'], ['cah', 'Cards Against Humanity (EN)']].map(([v, n]) => `<button data-zdeck="${v}" class="${s.zdanieDeck === v ? 'sel' : ''}">${n}</button>`).join('')}</div>${s.zdanieDeck === 'cah' ? '<p class="links"><a href="https://creativecommons.org/licenses/by-nc-sa/4.0/" target="_blank" rel="noopener">Cards Against Humanity, CC BY-NC-SA 4.0</a></p>' : ''}<p class="links"><a href="https://cam.lolotoster.com" target="_blank" rel="noopener">Albo zagrajcie w Cards Against Morality (inna strona)</a></p>` : ''}${s.game === 'panstwa' ? `<div class="lbl">Kategorie</div><div class="seg">${[['klasyk', 'Klasyczne'], ['impreza', 'Imprezowe']].map(([v, n]) => `<button data-pmode="${v}" class="${s.panstwaMode === v ? 'sel' : ''}">${n}</button>`).join('')}</div>` : ''}` : `        <div class="lbl">Liczba ${s.game === 'wilkolak' ? 'wilkołaków' : 'impostorów'}: ${esc(impLabel)}</div>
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
        ${sizeNote(s.game)}${rulesBtn(s.game)}
      </div>
      <div class="dock"><div class="err">${esc(err)}</div>
        <button class="btn red" id="start" ${state.players.filter((p) => p.connected).length < state.minPlayers ? 'disabled' : ''}>Start: ${esc(GAMES[s.game].name)}</button>
        ${state.players.filter((p) => p.connected).length < state.minPlayers ? `<p>Potrzeba min. ${state.minPlayers} graczy.</p>` : ''}
      </div>` : `<p style="text-align:center">Czekamy, aż ${esc(nameOf(state.hostId))} zacznie grę…</p>${s.remote ? '<p style="text-align:center">Gracie zdalnie: połączcie się rozmową grupową.</p>' : ''}`}${evening()}`;
  }

  let flipAt = 0; // obrót karty tylko tuż po dotknięciu, nie przy każdym odświeżeniu
  const flipCls = () => (Date.now() - flipAt < 60 ? 'flip' : '');
  function secretCard() {
    const c = state.card;
    if (!revealed) {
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
    const readyN = state.players.filter((p) => p.ready).length;
    const mine = state.players.find((p) => p.id === me);
    const isQ = state.settings.game === 'pytania';
    const sr = state.speakRound || 1;
    if (!state.inRound) return header() + '';
    return `
      ${header()}
      ${secretCard()}
      <div class="card">
        <b>${isQ ? 'Kolejność odpowiedzi' : 'Kolejność skojarzeń'} · runda mówienia ${sr}</b>
        <p>${isQ ? 'Każdy odpowiada na głos na swoje pytanie.' : 'Każdy mówi na głos jedno słowo-skojarzenie.'} Impostorów w grze: <b>${state.nImp}</b>.</p>
        <ol class="order">${state.order.map((id) => `<li class="${id === me ? 'me' : ''}">${ava(id)}${esc(nameOf(id))}${id === me ? ' (ty)' : ''}</li>`).join('')}</ol>
      </div>
      <button class="btn red" id="ready">${mine && mine.ready ? '✔ Gotowy do głosowania (cofnij)' : 'Gotowy do głosowania'}</button>
      <p style="text-align:center">Gotowych: ${readyN}/${state.order.filter((id) => (state.players.find((p) => p.id === id) || {}).connected).length}. Głosowanie rusza, gdy więcej niż połowa jest gotowa.</p>
      ${host ? `<div class="row"><button class="btn ghost" id="nextspeak">Kolejna runda mówienia</button><button class="btn ghost" id="forcevote">Głosujemy teraz</button></div>` : ''}`;
  }

  function votePhase() {
    const mine = state.myVote;
    return `
      ${header()}
      <h2>Kto jest impostorem?</h2>
      <p>Impostorów w grze: <b>${state.nImp}</b>. Wyleci osoba z największą liczbą głosów. Remis = nikt.</p>
      ${state.inRound ? state.players.filter((p) => p.id !== me && p.connected && state.order.includes(p.id)).map((p) => `
        <button class="vote ${mine === p.id ? 'sel' : ''}" data-vote="${esc(p.id)}">${UI.avatar(p)}${esc(p.name)}${p.voted ? '<span class="v">✔ zagłosował</span>' : ''}</button>`).join('') : ''}
      <p style="text-align:center">Zagłosowało: ${state.players.filter((p) => p.voted).length}/${state.order ? state.players.filter((p) => p.connected && state.order.includes(p.id)).length : state.players.filter((p) => p.connected).length}. Głos można zmienić do końca głosowania.</p>
      ${isHost() ? '<button class="back" id="endvote">⏭ Nie czekaj na resztę (gdy ktoś się zawiesił)</button>' : ''}`;
  }

  function resultPhase() {
    const r = state.result;
    if (!r) return '';
    const host = isHost();
    if (r.pending) {
      const mine = r.ejected === me;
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


  // ---------- Wilkołak ----------
  const wn = (id) => nameOf(id);
  function roleLine(id) { const r = state.w.roles && state.w.roles[id]; return r ? ' ' + ROLES[r][0] + ' ' + ROLES[r][1] : ''; }
  function wSecret() {
    const w = state.w; const R = ROLES[w.role];
    if (!revealed) return `<div class="secret shut ${flipCls()}" id="secret"><div class="lab">Twoja rola</div><div class="hid">Dotknij, żeby zobaczyć<br><small>Upewnij się, że nikt nie patrzy</small></div></div>`;
    let extra = '';
    if (w.mates && w.mates.length > 1) extra += `<div class="hint">Twoja wataha: ${w.mates.filter((i) => i !== me).map((i) => esc(wn(i))).join(', ')}</div>`;
    if (w.matePicks && Object.keys(w.matePicks).length) extra += `<div class="hint">Wybory wilków: ${Object.entries(w.matePicks).map(([i, t]) => esc(wn(i)) + ' → ' + esc(wn(t))).join(', ')}</div>`;
    if (w.seer) extra += `<div class="hint">🔮 Sprawdziłeś ${esc(wn(w.seer.target))}: ${w.seer.wolf ? '<b>TO WILKOŁAK</b>' : 'nie jest wilkołakiem'}</div>`;
    return `<div class="secret ${flipCls()}" id="secret"><div class="lab">Twoja rola</div><div class="big">${R[0]} ${R[1]}</div><div style="color:var(--mut);font-size:14px">${R[2]}</div>${extra}<div class="lab" style="margin-top:6px">Dotknij, żeby ukryć</div></div>`;
  }
  function wSpectator() {
    const w = state.w;
    if (w.out) return `<div class="card"><b>Gracze</b><ul class="players">${state.players.filter((p) => !p.out).map((p) => `<li>${UI.avatar(p)}<span class="pn" style="${p.alive ? '' : 'text-decoration:line-through;opacity:.6'}">${esc(p.name)}</span></li>`).join('')}</ul></div>`;
    return `<div class="card"><b>👻 Nie żyjesz. Obserwujesz.</b><p>Widzisz wszystkie role, ale nie możesz nic zdradzić.</p>
      <ul class="players">${state.players.filter((p) => !p.out).map((p) => `<li><span class="dot ${p.alive ? '' : 'off'}"></span><span class="pn" style="${p.alive ? '' : 'text-decoration:line-through;opacity:.6'}">${esc(p.name)}</span><span>${roleLine(p.id)}</span></li>`).join('')}</ul></div>`;
  }
  const skipBtn = '<button class="back" id="wskip">⏭ Nie czekaj na resztę (gdy ktoś się zawiesił)</button>';
  function wNight() {
    const w = state.w; const doneN = state.players.filter((p) => p.done).length; const aliveN = state.players.filter((p) => p.alive && p.connected).length;
    if (w.dead) return `${header()}<h2>🌙 Noc ${w.night}</h2>${wSpectator()}${isHost() ? skipBtn : ''}`;
    let targets = state.players.filter((p) => p.alive && !(w.role === 'wilk' && w.mates.includes(p.id)));
    if (!targets.length) targets = state.players.filter((p) => p.alive);
    const left = Math.ceil((thinkEnd - Date.now()) / 1000);
    const think = left > 0;
    return `${header()}<h2>🌙 Noc ${w.night}</h2>
      ${w.night === 1 ? '<div class="note">Pierwszej nocy <b>nikt nie ginie</b>. Wilki się poznają, Widząca sprawdza, a reszta (także Lekarz) klika na niby.</div>' : ''}
      <div class="card thinkbox"><b id="think">${think ? left : 'Teraz!'}</b><p>${think ? 'Sprawdź rolę i zastanów się. Potem <b>wszyscy naraz</b> klikają.' : '<b>Każdy</b> musi teraz kogoś dotknąć, także wieśniacy.'}</p></div>${wSecret()}
      ${w.acted ? `<div class="card" style="text-align:center">✔ Wybrałeś: <b>${esc(wn(w.myTarget))}</b>. Czekamy na resztę (${doneN}/${aliveN}).<br><small style="color:var(--mut)">Możesz zmienić wybór, dopóki wszyscy nie skończą.</small></div>` : `<div class="lbl">Wybierz osobę${think ? ' (za chwilę)' : ' (każdy musi coś wybrać)'}</div>`}
      ${targets.map((p) => `<button class="vote ${think ? 'wait' : ''} ${w.myTarget === p.id ? 'sel' : ''}" ${think || p.id === w.lastHeal ? 'disabled' : `data-wact="${esc(p.id)}"`}>${UI.avatar(p)}${esc(p.name)}${p.id === me ? ' (ty)' : ''}${p.id === w.lastHeal ? '<span class="v">wczoraj pod opieką</span>' : ''}</button>`).join('')}
      ${isHost() && !think ? skipBtn : ''}`;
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
      ${w.dead ? wSpectator() : `<button class="vote ${w.myVote === 'nikt' ? 'sel' : ''}" data-wvote="nikt">🕊️ Nikogo nie wieszamy</button>` + state.players.filter((p) => p.alive && p.id !== me).map((p) => `<button class="vote ${w.myVote === p.id ? 'sel' : ''}" data-wvote="${esc(p.id)}">${UI.avatar(p)}${esc(p.name)}${p.voted ? '<span class="v">✔</span>' : ''}</button>`).join('')}
      <p style="text-align:center">Zagłosowało: ${state.players.filter((p) => p.voted).length}/${state.players.filter((p) => p.alive && p.connected).length}</p>${isHost() ? skipBtn : ''}`;
  }
  function wLynch() {
    const w = state.w; const l = w.lynch; const host = isHost();
    const body = l.ejected ? `<div class="res"><div class="em">⚖️</div><h2>${esc(wn(l.ejected))} zostaje powieszony</h2><p>Był: ${ROLES[l.role][0]} ${ROLES[l.role][1]}</p></div>` : `<div class="res"><div class="em">🤷</div><h2>${l.nobody ? 'Wioska nikogo nie wiesza' : 'Remis, nikt nie ginie'}</h2></div>`;
    return `${header()}${body}${host ? '<button class="btn red" id="wnext">Dalej: nadchodzi noc</button>' : '<p style="text-align:center">Czekamy na gospodarza…</p>'}`;
  }
  function wEnd() {
    const w = state.w; const host = isHost();
    const won = w.winner === 'wilk';
    return `${header()}<div class="res"><div class="em">${won ? '🐺' : '🏡'}</div><h2>${won ? 'Wilkołaki wygrywają!' : 'Wioska wygrywa!'}</h2></div>
      ${w.lynch && w.lynch.ejected && w.deaths.length === 0 ? '' : ''}
      <div class="card"><b>Role</b><ul class="players">${state.players.filter((p) => !p.out).map((p) => `<li><span class="dot ${p.alive ? '' : 'off'}"></span><span class="pn">${esc(p.name)}${p.id === me ? ' <small>(ty)</small>' : ''}</span><span>${roleLine(p.id)}</span></li>`).join('')}</ul></div>
      ${evening()}${host ? '<button class="btn red" id="next">Następna gra</button><button class="btn ghost" id="tolobby">Wróć do lobby</button>' : '<p style="text-align:center">Czekamy na decyzję gospodarza…</p>'}`;
  }


  // ---------- Narrator w kieszeni ----------
  let timerBase = null; // Kalambury: kiedy ruszył zegar
  let endsAt = null;    // Czółko, Państwa-miasta: kiedy kończy się etap
  let holdEnd = 0; let wasHolding = false; // Oszust: czas na sprawdzenie, zanim ktoś dołoży karty
  let thinkEnd = 0;     // Wilkołak: koniec czasu na zastanowienie
  function showFooter(activeId) {
    // w grach z przebiegiem nowa gra dopiero po końcu, żeby nie skasować jej przypadkiem
    const long = state.s.kind === 'stol' || state.s.kind === 'agenci' || CARDS.includes(state.s.kind) || ROUNDS.includes(state.s.kind) || (state.s.kind === 'kalambury' && state.s.over);
    const can = (isHost() || me === activeId) && (!long || state.s.winner || state.s.over);
    const done = long && (state.s.winner || state.s.over);
    return `${done ? evening() : ''}${can ? `<button class="btn ${long ? 'red' : 'ghost'}" id="snext">${long ? 'Jeszcze raz' : 'Dalej: następna runda'}</button>` : ''}${isHost() ? '<button class="back" id="tolobby">Wróć do lobby</button>' : ''}`;
  }
  function secretBox(label, html) {
    if (!revealed) return `<div class="secret shut ${flipCls()}" id="secret"><div class="lab">${esc(label)}</div><div class="hid">Dotknij, żeby zobaczyć<br><small>Upewnij się, że nikt nie patrzy</small></div></div>`;
    return `<div class="secret ${flipCls()}" id="secret"><div class="lab">${esc(label)}</div>${html}<div class="lab" style="margin-top:6px">Dotknij, żeby ukryć</div></div>`;
  }
  function kalPoints(s) {
    const list = state.players.filter((p) => s.pts[p.id]).sort((x, y) => s.pts[y.id] - s.pts[x.id]);
    const top = list.length ? s.pts[list[0].id] : 0; const win = list.filter((p) => s.pts[p.id] === top);
    return `${s.over ? `<div class="res"><div class="em">🏆</div><h2>${win.length ? (win.length > 1 ? 'Wygrywają: ' : 'Wygrywa: ') + win.map((p) => esc(p.name)).join(', ') : 'Koniec gry!'}</h2></div>` : ''}
      ${list.length ? `<div class="card"><b>Punkty w tej grze</b><ol class="board">${list.map((p) => `<li>${UI.avatar(p)}<span class="pn">${esc(p.name)}</span><span class="sc">${s.pts[p.id]}</span></li>`).join('')}</ol></div>` : ''}`;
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
          : `<div class="card" style="text-align:center">Rozwiązanie zna: <b>${esc(nameOf(s.holderId))}</b>.<br>Zadawajcie mu pytania na „tak/nie”.</div><button class="btn ghost" id="sknow">Znam tę zagadkę, dajcie inną</button>`}
        ${mine && !s.revealed ? '<button class="btn red" id="sreveal">Pokaż rozwiązanie wszystkim</button>' : ''}
        ${showFooter(s.holderId)}`;
    }
    if (s.kind === 'kalambury') {
      const mine = s.performerId === me;
      return `${header()}
        <div class="card" style="text-align:center"><div class="lbl">Teraz pokazuje · runda ${Math.min(s.no, s.total)} z ${s.total}</div><div class="big" style="font-size:26px;font-weight:800">${esc(nameOf(s.performerId))}${mine ? ' (ty)' : ''}</div><p>Kategoria: <b>${esc(s.cat)}</b></p>${s.revealed ? '' : `<div id="timer" style="font-size:34px;font-weight:800;margin-top:6px">60</div>${timerBase === null ? '<small style="color:var(--mut)">Czas ruszy, gdy pokazujący odkryje hasło.</small>' : ''}`}</div>
        ${s.revealed ? `<div class="card" style="text-align:center"><div class="lbl">Hasło</div><div class="big" style="font-size:26px;font-weight:800">${esc(s.word)}</div><p>${s.guessed ? `Punkt dla: <b>${esc(nameOf(s.guessed))}</b> i <b>${esc(nameOf(s.performerId))}</b>` : 'Tym razem bez punktów.'}</p></div>${kalPoints(s)}`
          : mine ? secretBox('Twoje hasło', `<div class="big">${esc(s.word)}</div><div class="warn">Pokazuj bez mówienia.</div>`) : ''}
        ${mine && !s.revealed && timerBase !== null ? `<div class="lbl">Kto zgadł?</div><div class="whos">${state.players.filter((p) => p.id !== me && p.connected).map((p) => `<button data-kguess="${esc(p.id)}">${UI.avatar(p)}<span>${esc(p.name)}</span></button>`).join('')}</div><button class="btn ghost" id="sreveal">Nikt nie zgadł, pokaż hasło</button>` : ''}
        ${showFooter(s.performerId)}`;
    }
    if (s.kind === 'ranking') return rankingView(s);
    if (s.kind === 'stol') return tableView(s);
    if (s.kind === 'agenci') return agentsView(s);
    if (CARDS.includes(s.kind)) return header() + window.CardsUI.html(cardsCtx()) + showFooter(null);
    if (ROUNDS.includes(s.kind)) return header() + window.PartyUI.html(cardsCtx()) + showFooter(null);
    return '';
  }
  const cardsCtx = () => ({ tr: state.tr, langOf: (id) => (state.players.find((p) => p.id === id) || {}).lang, holding: () => Math.max(0, Math.ceil((holdEnd - Date.now()) / 1000)), s: state.s, me, round: state.code + state.round, isHost: isHost(), esc, nameOf, send, rerender: render, goFullscreen, leaveFullscreen, emoji: (id) => UI.AV[(state.players.find((p) => p.id === id) || {}).av || 0], ava: (id) => UI.avatar(state.players.find((p) => p.id === id)), live: state.players.filter((p) => p.connected).map((p) => p.id), left: () => (endsAt === null ? null : endsAt - Date.now()) });
  function rankingView(s) {
    const mine = s.rankerId === me;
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
        <ol class="order">${s.guess.map((k, i) => `<li><span style="flex:1">${esc(s.items[k])}</span>${state.watching ? '' : `<span><button class="arr" aria-label="Wyżej" data-rgmove="${k}:-1">▲</button><button class="arr" aria-label="Niżej" data-rgmove="${k}:1">▼</button></span>`}</li>`).join('')}</ol></div>`;
    } else {
      body = `<div class="card"><div class="lbl">Elementy do ułożenia (w losowej kolejności)</div><ul class="players">${s.items.map((x) => `<li><span class="pn">${esc(x)}</span></li>`).join('')}</ul></div>
        <div class="card" style="text-align:center">${s.confirmed ? '✔ ' + esc(nameOf(s.rankerId)) + ' ułożył(a) ranking.' : esc(nameOf(s.rankerId)) + ' układa swój ranking…'}<br><small style="color:var(--mut)">Ustalcie razem na głos, jak według was go ułożył(a).</small></div>`;
    }
    return `${header()}
      <div class="card"><div class="lbl">Czyj ranking</div><div style="font-size:22px;font-weight:800">${esc(nameOf(s.rankerId))}${mine ? ' (ty)' : ''}</div><p>${esc(s.title)}</p></div>
      ${body}${showFooter(s.rankerId)}`;
  }
  // ---------- Okrągły Stół ----------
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
    const lead = s.leaderId === me || isHost();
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
      const inGame = s.seats.includes(me);
      body = `<div class="card" style="text-align:center"><b>Kto idzie: ${s.team.map((i) => esc(nameOf(i))).join(', ')}</b><p>Zgadzasz się na ten skład? Głosy odsłonią się razem. Odrzucone z rzędu: ${s.rejects}/5.</p>
        ${inGame ? `<div class="row"><button class="btn ${s.myTeamVote === false ? 'red' : 'ghost'}" data-avote="0">👎 Nie</button><button class="btn ${s.myTeamVote === true ? 'okb' : 'ghost'}" data-avote="1">👍 Tak</button></div>` : ''}
        <p>Zagłosowało: ${s.voted.length}/${s.seats.length}</p>${lead ? '<button class="back" id="aback">Cofnij do wyboru składu</button>' : ''}</div>`;
    } else if (s.stage === 'quest') {
      const mine = s.team.includes(me);
      const evil = ['zabojca', 'morgana', 'slugus'].includes(s.role);
      body = `<div class="card" style="text-align:center"><b>Misja: ${s.team.map((i) => esc(nameOf(i))).join(', ')}</b><p>Zagrane karty: ${s.played.length}/${s.team.length}</p>
        ${mine ? (s.myCard ? '<p>✔ Karta zagrana.</p>' : `<p>Wybierz po cichu.</p><div class="row"><button class="btn" data-acard="1">Pomagam</button><button class="btn ${evil ? 'red' : 'ghost'}" data-acard="0" ${evil ? '' : 'disabled'}>Sabotuję</button></div>`) : ''}
        ${lead ? '<button class="back" id="aback">Cofnij do wyboru składu</button>' : ''}</div>`;
    } else if (s.stage === 'assassin') {
      body = s.role === 'zabojca'
        ? `<div class="card"><b>Kto jest Merlinem?</b>${s.seats.filter((id) => id !== me && !s.sees.includes(id)).map((id) => `<button class="vote" data-akill="${esc(id)}">${ava(id)}${esc(nameOf(id))}</button>`).join('')}</div>`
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
      ${card}${body}${roles}${showFooter(null)}`;
  }

  // ---------- Tajni agenci ----------
  let gsel = -1; let clueWord = ''; let clueN = 2;
  let full = false; // plansza na cały ekran
  function agentsView(s) {
    const TEAM = { r: 'Czerwoni', b: 'Niebiescy' };
    const myTeam = s.teams[me];
    const can = s.can;
    if (!can || s.open[gsel]) gsel = -1;
    if (!s.giveClue) clueWord = '';
    const clueTxt = s.clue ? `${L.user(s.clue.word, s.clue.lang)}, ${s.clue.n}` : '';
    const roster = (t) => Object.keys(s.teams).filter((id) => s.teams[id] === t).map((id) => esc(nameOf(id)) + (s.caps[t] === id ? ' ⭐' : '')).join(', ') || 'nikt';
    const board = s.words.map((w, i) => {
      const cls = s.colors[i] ? 'open c-' + s.colors[i] : (s.key ? 'key k-' + s.key[i] : '');
      return `<button class="ag ${cls} ${gsel === i ? 'pick' : ''}" ${can && !s.open[i] ? `data-gsel="${i}"` : ''}>${esc(w)}</button>`;
    }).join('');
    if (full) {
      const status = s.winner ? `<b class="t-${s.winner}">${TEAM[s.winner]} wygrywają!</b>` : `<b class="t-${s.turn}">Tura: ${TEAM[s.turn]}${clueTxt ? ` · ${clueTxt}` : ''}</b>`;
      return `<div class="fs"><div class="fs-in">
        <div class="fs-bar">${status}<span><b class="t-r">${s.left.r}</b> : <b class="t-b">${s.left.b}</b></span>
          <span class="fs-act">${can && gsel >= 0 ? `<button class="fs-btn go" id="gopen">Odkryj: ${esc(s.words[gsel])}</button>` : ''}${can ? '<button class="fs-btn" id="gend">Koniec tury</button>' : ''}<button class="fs-btn" id="fsoff" aria-label="Zamknij pełny ekran">✕</button></span></div>
        <div class="agrid">${board}</div>
      </div></div>`;
    }
    return `${header()}
      <button class="btn ghost" id="fson">⛶ Plansza na cały ekran</button>
      ${s.winner ? `<div class="res"><h2>${TEAM[s.winner]} wygrywają!</h2><p>${esc(s.reason)}</p></div>` : `<h2 class="t-${s.turn}">Tura: ${TEAM[s.turn]}</h2>`}
      <div class="card"><div class="t-r"><b>Czerwoni (${s.left.r}):</b> ${roster('r')}</div><div class="t-b"><b>Niebiescy (${s.left.b}):</b> ${roster('b')}</div>
        ${!s.started && !s.winner && myTeam ? `<div class="row"><button class="btn ghost" id="gteam">Zmień drużynę</button>${s.caps[myTeam] === me ? '' : '<button class="btn ghost" id="gcap">Zostań kapitanem</button>'}</div>` : ''}${s.canCap ? '<p>Wasz kapitan jest rozłączony. Kto go zastąpi, zobaczy klucz i nie będzie już zgadywać.</p><button class="btn ghost" id="gcap">Zastąp kapitana</button>' : ''}${s.exCap && !s.winner ? '<p>Znasz klucz, bo byłeś kapitanem, więc w tej partii już nie zgadujesz.</p>' : ''}</div>
      ${s.remote && !s.winner ? (s.giveClue ? `<div class="card"><div class="lbl">Twoja podpowiedź: jedno słowo</div><input id="clueword" maxlength="30" value="${esc(clueWord)}" autocomplete="off" spellcheck="false" enterkeyhint="send" placeholder="np. zwierzęta">
        <div class="lbl">Ile słów do niej pasuje?</div><div class="seg wrap ranks">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button data-cn="${n}" class="${clueN === n ? 'sel' : ''}">${n}</button>`).join('')}</div><button class="btn red" id="gclue">Wyślij podpowiedź</button></div>`
        : s.clue ? `<div class="card" style="text-align:center"><div class="lbl">Podpowiedź</div><div class="big" style="font-size:28px;font-weight:800">${clueTxt}</div><p>Możecie odkryć jeszcze: <b>${s.clue.left}</b></p></div>`
          : `<div class="note">Czekamy na podpowiedź kapitana: <b>${esc(nameOf(s.caps[s.turn]))}</b></div>`) : ''}
      <div class="agrid">${board}</div>
      ${s.clues.length ? `<div class="card"><b>Podpowiedzi</b>${s.clues.slice().reverse().map((c) => `<div class="t-${c.t}">${L.user(c.word, c.lang)}, ${c.n}</div>`).join('')}</div>` : ''}
      ${s.cap && !s.winner ? '<p style="text-align:center">Jesteś kapitanem ⭐. Ramki pokazują kolory, ⬛ to zamachowiec. Nie pokazuj ekranu.</p>' : ''}
      ${can ? `<button class="btn red" id="gopen" ${gsel >= 0 ? '' : 'disabled'}>${gsel >= 0 ? 'Odkryj: ' + esc(s.words[gsel]) : 'Wybierz słowo'}</button><button class="btn ghost" id="gend">Kończymy zgadywanie</button>` : ''}
      ${showFooter(null)}`;
  }

  function goFullscreen(landscape) {
    // iPhone nie ma pełnego ekranu w przeglądarce; wtedy wystarcza sama nakładka
    try {
      const p = document.documentElement.requestFullscreen && document.documentElement.requestFullscreen({ navigationUI: 'hide' });
      if (p) p.then(() => (landscape && screen_().lock ? screen_().lock('landscape') : null)).catch(() => {});
    } catch (e) { /* ignore */ }
  }
  const screen_ = () => window.screen.orientation || {};
  function leaveFullscreen() {
    try { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); } catch (e) { /* ignore */ }
  }

  // ---------- render ----------
  let wasMine = false; let wasRunning = false; let wasView = ''; let guessed = 0; let lastStage = '';
  function needsMe() {
    const x = state.phase === 'show' && state.s;
    if (!x) return false;
    if (ROUNDS.includes(x.kind)) return x.todo;
    if (CARDS.includes(x.kind)) return !x.over && x.turnId === me;
    if (x.kind === 'kalambury') return x.performerId === me && !x.revealed;
    if (x.kind === 'ranking') return x.rankerId === me && !x.confirmed && !x.revealed;
    if (x.kind === 'agenci') return x.giveClue || (x.can && !x.cap);
    if (x.kind === 'stol') return (x.stage === 'pick' && x.leaderId === me) || (x.stage === 'vote' && x.seats.includes(me) && x.myTeamVote === null) || (x.stage === 'quest' && x.team.includes(me) && !x.myCard);
    return false;
  }
  function effects() { // po każdym nowym stanie z serwera
    const now = needsMe(); const run = running();
    const x = state.s;
    if (wasRunning && !run && state.phase !== 'lobby' && (!x || x.over || x.winner)) { UI.confetti(); UI.finale(); }
    else if (now && !wasMine) UI.myTurn();
    const n = x && x.kind === 'czolko' && x.stage === 'go' ? x.words.length : 0;
    if (n > guessed) UI.ding(x.words[n - 1].ok);
    guessed = n;
    const stage = x ? x.kind + x.stage : '';
    if ((lastStage === 'czolkogo' && stage === 'czolkoreveal') || (lastStage === 'panstwaanswer' && stage === 'panstwacheck')) UI.buzzer();
    lastStage = stage;
    wasMine = now; wasRunning = run;
    UI.wake(state.phase !== 'lobby');
  }
  function render() {
    if (!rulesFor && document.activeElement && document.activeElement.id === 'clueword' && state && state.s && state.s.giveClue) return; // kapitan pisze
    if (!rulesFor && window.PartyUI.busy(state)) return; // trwa przeciąganie wskazówki albo pisanie
    if (full && !(state && state.phase === 'show' && state.s && state.s.kind === 'agenci')) { full = false; leaveFullscreen(); }
    let html;
    if (rulesFor) {
      html = rules();
    } else if (state) {
      html = { lobby, play, vote: votePhase, result: resultPhase, night: wNight, day: wDay, wvote: wVote, wlynch: wLynch, wend: wEnd, show: showPhase }[state.phase]();
    } else {
      html = { hub, join }[screen]();
    }
    const shown = rulesFor || (state ? state.settings.game : screen === 'join' && !joinOnly ? pickedGame : '');
    document.body.style.setProperty('--c', shown ? TINT[shown] || '#5fd6a0' : '#a78bff');
    const czolko = state && state.phase === 'show' && state.s && state.s.kind === 'czolko' && state.s.stage !== 'reveal';
    if (!full && !czolko) leaveFullscreen();
    if (state && !rulesFor && !full && !czolko) html += L.bar();
    $app.innerHTML = L.html(html);
    if (rulesFor) document.getElementById('rulesbody').innerHTML = L.rules(rulesFor);
    const viewKey = rulesFor || (state ? state.phase + state.round : screen);
    if (viewKey !== wasView) { // łagodne przejście tylko przy zmianie ekranu
      wasView = viewKey;
      $app.classList.remove('enter'); void $app.offsetWidth; $app.classList.add('enter');
    }
    bind();
    if (!rulesFor && state && state.phase === 'show' && state.s && CARDS.includes(state.s.kind)) window.CardsUI.bind($app, cardsCtx());
    if (!rulesFor && state && state.phase === 'show' && state.s && ROUNDS.includes(state.s.kind)) window.PartyUI.bind($app, cardsCtx());
  }

  function bind() {
    $app.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => {
      screen = b.dataset.go; if (b.dataset.game) { pickedGame = b.dataset.game; joinOnly = false; } err = ''; render(); window.scrollTo(0, 0);
    }));
    const on = (id, fn) => { const el = document.getElementById(id); if (el) el.addEventListener('click', fn); };
    $app.querySelectorAll('[data-rules]').forEach((b) => b.addEventListener('click', () => {
      const input = document.getElementById('name');
      if (input && input.value.trim()) LS.set('pa_name', input.value.trim());
      if (document.activeElement) document.activeElement.blur();
      rulesScroll = window.scrollY; rulesFor = b.dataset.rules; render(); window.scrollTo(0, 0);
    }));
    for (const id of ['rulesback', 'rulesback2']) on(id, () => { rulesFor = null; render(); window.scrollTo(0, rulesScroll); });
    const lg = document.getElementById('lang');
    if (lg) lg.addEventListener('change', () => L.set(lg.value));
    on('havecode', () => { joinOnly = true; screen = 'join'; err = ''; render(); window.scrollTo(0, 0); });
    $app.querySelectorAll('[data-many]').forEach((b) => b.addEventListener('click', () => {
      const x = b.parentNode.scrollLeft; howMany = Number(b.dataset.many); render();
      const c = $app.querySelector('.chips'); if (c) c.scrollLeft = x;
    }));
    // postać: zmieniamy od razu na stronie, bez odświeżania, żeby nie zgubić wpisanego imienia
    on('avbtn', () => document.getElementById('avpick').classList.toggle('hidden'));
    for (const k of ['av', 'col']) $app.querySelectorAll(`[data-${k}]`).forEach((b) => b.addEventListener('click', () => {
      UI.setMine(k, Number(b.dataset[k]));
      $app.querySelectorAll(`[data-${k}]`).forEach((o) => o.classList.toggle('sel', o === b));
      document.getElementById('avbtn').innerHTML = UI.avatar(UI.mine, 'xl');
    }));
    on('sound', () => { UI.toggleSound(); render(); });
    on('share', () => { navigator.share({ title: L.text('Gierki imprezowe'), text: L.text('Dołącz do pokoju') + ' ' + state.code, url: location.origin + '/?kod=' + state.code }).catch(() => {}); });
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
    const each = (attr, fn) => $app.querySelectorAll('[data-' + attr + ']').forEach((b) => b.addEventListener('click', () => fn(b.dataset[attr])));
    each('knock', (v) => { const [id, ok] = v.split(':'); send({ t: 'letin', id, ok: ok === '1' }); });
    each('remote', (v) => send({ t: 'settings', remote: v === '1' }));
    each('perc', (v) => send({ t: 'settings', percival: v === '1' }));
    each('cmode', (v) => send({ t: 'settings', czolkoMode: v }));
    each('pmode', (v) => send({ t: 'settings', panstwaMode: v }));
    each('zdeck', (v) => send({ t: 'settings', zdanieDeck: v }));
    each('nmode', (v) => send({ t: 'settings', nutaMode: v }));
    each('nera', (v) => send({ t: 'settings', nutaEra: v }));
    each('nstyle', (v) => send({ t: 'settings', nutaStyle: v }));
    each('npool', (v) => send({ t: 'settings', nutaPool: v }));
    each('mode', (v) => send({ t: 'settings', milionMode: v }));
    each('apick', (id) => send({ t: 'apick', id }));
    each('akill', (id) => { if (confirm('Na pewno? To rozstrzyga grę.')) send({ t: 'akill', id }); });
    each('acard', (v) => send({ t: 'acard', ok: v === '1' }));
    each('gsel', (i) => { gsel = Number(i); render(); });
    on('gopen', () => { if (gsel >= 0) send({ t: 'gopen', i: gsel }); gsel = -1; });
    on('fson', () => {
      full = true; render(); goFullscreen(false);
    });
    on('fsoff', () => { full = false; leaveFullscreen(); render(); });
    for (const t of ['asend', 'areject', 'aback', 'gend', 'gteam', 'gcap']) on(t, () => { if (t === 'gcap' && state.s.canCap && !confirm('Zastąpić kapitana? Zobaczysz klucz.')) return; send({ t }); });
    const toLobby = () => { if (!running() || confirm('Przerwać grę dla wszystkich i wrócić do lobby?')) send({ t: 'lobby' }); };
    on('hlobby', toLobby);
    on('leave', () => { if (running() && !confirm('Wyjść z trwającej gry?')) return; LS.del('pa_token'); LS.del('pa_code'); send({ t: 'leave' }); });
    on('copy', () => {
      const link = location.origin + '/?kod=' + state.code;
      if (navigator.clipboard) navigator.clipboard.writeText(link).catch(() => {});
      const b = document.getElementById('copy'); if (b) b.textContent = L.text('Skopiowano ✔');
    });
    on('start', () => send({ t: 'start' }));
    on('next', () => send({ t: 'next' }));
    on('tolobby', toLobby);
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
    each('iguess', (v) => send({ t: 'iguess', ok: v === '1' }));
    on('sknow', () => { if (confirm('Wylosować inną zagadkę?')) send({ t: 'sknow' }); });
    each('rgmove', (v) => { const [x, d] = v.split(':').map(Number); send({ t: 'rgmove', x, d }); });
    each('avote', (v) => send({ t: 'avote', ok: v === '1' }));
    each('cn', (v) => { clueN = Number(v); if (document.activeElement) document.activeElement.blur(); render(); });
    const cw = document.getElementById('clueword');
    if (cw) {
      const go = () => { clueWord = cw.value; cw.blur(); if (!clueWord.trim()) return toast('Wpisz jedno słowo.'); send({ t: 'gclue', word: clueWord, n: clueN }); };
      cw.addEventListener('input', () => { clueWord = cw.value; });
      cw.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
      on('gclue', go);
    }
    each('kguess', (id) => send({ t: 'kguess', id }));
    on('wskip', () => { if (confirm('Przejść dalej bez czekania na resztę?')) send({ t: 'wskip' }); });
    on('endvote', () => { if (confirm('Zakończyć głosowanie bez reszty głosów?')) send({ t: 'endvote' }); });
    on('secret', () => {
      const x = state.phase === 'show' && state.s;
      if (x && x.kind === 'kalambury' && x.performerId === me && timerBase === null && !x.revealed) send({ t: 'kstart' });
      revealed = !revealed; flipAt = Date.now(); render(); });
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
  if (new URL(location.href).searchParams.get('kod')) { screen = 'join'; joinOnly = true; }
  // zegary: co chwilę odświeżamy same cyfry, a cały ekran tylko przy zmianie etapu
  let kalOver = true; let wasThinking = false; let wasCounting = false;
  setInterval(() => {
    if (!state) return;
    const el = document.getElementById('timer');
    if (el && timerBase !== null) {
      const left = Math.max(0, 60 - Math.floor((Date.now() - timerBase) / 1000));
      el.textContent = left > 0 ? String(left) : L.text('⏰ Czas!');
      if (!left && !kalOver) UI.buzzer();
      kalOver = !left;
    } else kalOver = true;

    const thinking = state.phase === 'night' && thinkEnd > Date.now();
    const th = document.getElementById('think');
    if (thinking && th) th.textContent = String(Math.ceil((thinkEnd - Date.now()) / 1000));
    if (wasThinking && !thinking && state.phase === 'night') { if (state.w && !state.w.dead) UI.myTurn(); render(); }
    wasThinking = thinking;

    const holding = holdEnd > Date.now(); const hd = document.getElementById('hold');
    if (holding && hd) hd.textContent = String(Math.ceil((holdEnd - Date.now()) / 1000));
    if (wasHolding && !holding && state.s && state.s.kind === 'oszust') render();
    wasHolding = holding;

    const ms = endsAt === null ? null : endsAt - Date.now();
    window.PartyUI.tick(state, ms, send);
    const counting = ms !== null && ms > 60000;
    if (wasCounting && !counting && ms !== null) render();
    wasCounting = counting;
  }, 200);
  render();
  connect();
})();

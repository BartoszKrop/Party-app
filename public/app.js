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
  const FX = window.FX;
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // strona może stać na darmowym hostingu, a serwer gry gdzie indziej (config.js)
  const SERVER = String(window.PARTY_SERVER || location.origin).replace(/\/$/, '');
  const TV = /\/tv\/?$/.test(location.pathname);
  const joinLink = (code) => location.origin + location.pathname.replace(/tv\/?$/, '') + '?kod=' + code;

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
    list: { name: 'List miłosny', desc: 'Jedna karta w ręce, dobierasz drugą i jedną zagrywasz. Zostań ostatni albo z najsilniejszą kartą. 2–4 osoby.', short: 'List miłosny' },
    kent: { name: 'Kent', desc: 'W parach zbieracie cztery takie same karty i dajecie partnerowi tajny znak. Wszyscy grają naraz.', short: 'Kent' },
    duren: { name: 'Dureń', desc: 'Atakujesz i bronisz się wyższą kartą albo atutem. Kto zostanie z kartami, jest durniem.', short: 'Dureń' },
  });
  GAMES.tysiac = { name: 'Tysiąc', desc: 'Licytacja, musik i meldunki, a telefony same tasują i liczą. Na telefonach gra się w dokładnie 3 osoby.', short: 'Tysiąc' };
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
    stol: [5, 10, 30], agenci: [4, 16, 20], kontakt: [3, 10, 15], tysiac: [3, 3, 40],
    makao: [2, 8, 10], pan: [2, 4, 10], kent: [4, 10, 15], oszust: [3, 8, 15], duren: [2, 6, 15], piotrus: [2, 8, 5], list: [2, 4, 20],
  };
  const UI = window.UI;
  const people = (g) => META[g][0] + (META[g][1] === META[g][0] ? '' : META[g][1] >= 16 ? '+' : '–' + META[g][1]);
  const metaLine = (g) => `<span class="meta">${UI.icon('people')}${people(g)}${UI.icon('clock')}${META[g][2]} min</span>`;
  const CARDS = ['makao', 'pan', 'kent', 'oszust', 'duren', 'piotrus', 'list', 'tysiac'];
  GAMES.pytania.short = 'Pytania'; GAMES.slowa.short = 'Słowa'; GAMES.wilkolak.short = 'Wilkołak';
  const SHOW = ['czarne', 'kalambury', 'ranking', 'stol', 'agenci', ...CARDS, ...ROUNDS];
  const ROLES = {
    wilk: ['🐺', 'Wilkołak', 'Co noc wspólnie z innymi wilkołakami wybieracie ofiarę. W dzień udajesz niewinnego.'],
    wies: ['🧑‍🌾', 'Wieśniak', 'Nie masz mocy. Obserwuj i głosuj mądrze. Nocą dotknij kogokolwiek, żeby nikt nie wiedział, że nic nie robisz.'],
    widzaca: ['🔮', 'Widząca', 'Co noc sprawdzasz jedną osobę: dowiesz się rano, czy jest wilkołakiem.'],
    lekarz: ['🩺', 'Lekarz', 'Od drugiej nocy chronisz jedną osobę (także siebie) przed zjedzeniem. Nie możesz dwa razy z rzędu tej samej.'],
  };

  const PARTY = ['nuta', 'fala', 'zdanie', 'milion', 'czolko', 'panstwa', 'pytania', 'slowa', 'wilkolak', 'czarne', 'kalambury', 'ranking', 'stol', 'agenci', 'kontakt'];
  // każda gra ma swój kolor: kafelek, nagłówek, zakryta karta
  const TINT = { nuta: '#c3e65a', fala: '#3ed6c4', zdanie: '#ff7a70', milion: '#ffd166', czolko: '#ffa24d', panstwa: '#7cb3ff', pytania: '#a78bff', slowa: '#f79be0', wilkolak: '#a9b4e8',
    czarne: '#ff7a70', kalambury: '#6fdc8c', ranking: '#ffd166', stol: '#ffa24d', agenci: '#7cb3ff', kontakt: '#3ed6c4', tysiac: '#ffd166', list: '#ff8fb1' };
  const tint = (g) => `--c:${TINT[g] || '#5fd6a0'}`;
  let howMany = 0; // filtr „ile was jest”, 0 = bez filtra

  let ws = null;
  let state = null;     // ostatni stan pokoju z serwera, w moim języku
  let raw = null;       // ten sam stan prosto z serwera
  let me = null;        // moje id
  let screen = 'hub';   // hub | join | deck | licznik | tysiac (poza pokojem)
  // gracie obok siebie ('near') czy zdalnie ('far'); pytamy raz po każdym otwarciu apki
  let mode = null;
  try { mode = sessionStorage.getItem('pa_mode'); } catch (e) { /* tryb prywatny */ }
  let pickedGame = 'pytania';
  let joinOnly = false; // wejście z kodem: bez wyboru gry
  let err = ''; let errAt = '';
  let revealed = false;
  let lastRoundKey = '';
  let pendingGameOnCreate = null;
  let rulesScroll = 0;
  let rulesFor = null;  // otwarta strona zasad (poza i w trakcie gry)
  let nameDraft = LS.get('pa_name') || '';
  let codeDraft = ((new URL(location.href)).searchParams.get('kod') || LS.get('pa_lastcode') || '').toUpperCase().slice(0, 4);
  let tvCode = codeDraft;
  const waited = new Set(); // rozłączeni, na których gospodarz postanowił czekać

  // ---------- połączenie ----------
  // treści gier w moim języku; imiona i treści oznaczone, żeby słownik ich nie ruszał
  function localize(room) {
    const r = JSON.parse(JSON.stringify(room)); const c = (t) => (typeof t === 'string' ? L.mark(L.content(t, r.tr)) : t);
    for (const p of [...r.players, ...(r.knocks || []), ...(r.hold || []), ...(r.local || [])]) p.name = L.mark(p.name);
    for (const o of [r.card, r.result, r.s]) {
      if (!o) continue;
      if (o.raw) { if (o.text) o.text = L.mark(o.text); continue; }
      for (const k of ['label', 'text', 'hint', 'crewText', 'impText', 'riddle', 'solution', 'cat', 'word', 'title']) if (o[k]) o[k] = c(o[k]);
      for (const k of ['items', 'scale', 'cats']) if (o[k]) o[k] = o[k].map(c);
      if (o.words) o.words = o.words.map((w) => (typeof w === 'string' ? c(w) : { ...w, word: c(w.word) }));
      if (o.options) o.options = o.options.map((w) => ({ ...w, word: c(w.word), cat: c(w.cat) }));
    }
    return r;
  }
  L.onready = () => { if (raw && state) state = localize(raw); render(); };
  L.onlang = (l) => { send({ t: 'lang', lang: l }); L.onready(); };

  let joined = false; let queue = []; let retry = 0; let retryTimer = null; let pingTimer = null; let wakeTimer = null; let lostTries = 0;
  const rawSend = (o) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); };
  // ruch kliknięty bez połączenia czeka i dolatuje po powrocie
  function send(o) {
    if (ws && ws.readyState === 1 && (joined || !state)) return ws.send(JSON.stringify(o));
    if (state && o.t !== 'draw') { queue.push([Date.now(), o]); if (queue.length > 20) queue.shift(); }
    else if (!state) FX.toast('Łączenie z serwerem…');
  }
  function flush() {
    joined = true;
    const q = queue; queue = [];
    for (const [at, o] of q) if (Date.now() - at < 60000) rawSend(o);
  }
  // pasek budzenia: darmowy serwer usypia i wstaje około minuty
  function offline(on) {
    if (!on) { clearTimeout(wakeTimer); wakeTimer = null; $conn.className = 'conn hidden'; return; }
    if ($conn.className.includes('hidden')) $conn.className = 'conn';
    if (!wakeTimer) wakeTimer = setTimeout(() => { $conn.className = 'conn waking'; $conn.querySelector('span').textContent = L.text('Budzę serwer… to może potrwać do minuty.'); }, 2500);
  }
  function connect() {
    clearTimeout(retryTimer);
    joined = false;
    const sock = new WebSocket(SERVER.replace(/^http/, 'ws'));
    ws = sock;
    sock.onopen = () => {
      retry = 0; offline(false);
      $conn.querySelector('span').textContent = L.text('Łączenie z serwerem…');
      if (TV) { joined = true; if (tvCode.length === 4) rawSend({ t: 'tv', code: tvCode }); return; }
      const tok = LS.get('pa_token'), code = LS.get('pa_code');
      if (tok && code) rawSend({ t: 'rejoin', token: tok, code, lang: L.lang() }); else flush();
    };
    sock.onmessage = (e) => {
      let m; try { m = JSON.parse(e.data); } catch (x) { return; }
      if (m.t === 'pong') { clearTimeout(pingTimer); pingTimer = null; return; }
      if (m.t === 'joined') {
        LS.set('pa_token', m.token); LS.set('pa_code', m.code);
        err = ''; errAt = ''; lostTries = 0;
        flush();
        if (pendingGameOnCreate) { send({ t: 'settings', game: pendingGameOnCreate, ...(mode ? { remote: mode === 'far', kalDraw: mode === 'far' } : {}) }); pendingGameOnCreate = null; }
      } else if (m.t === 'state') onState(m);
      else if (m.t === 'draw') onDraw(m);
      else if (m.t === 'error') fault(m.msg);
      else if (m.t === 'gone') onGone(m);
    };
    sock.onclose = () => {
      if (ws !== sock) return;
      offline(true);
      retry = Math.min(retry + 1, 6);
      retryTimer = setTimeout(connect, 600 * retry);
    };
  }
  function reconnect() {
    clearTimeout(pingTimer); pingTimer = null;
    const old = ws; ws = null;
    if (old) { old.onclose = null; try { old.close(); } catch (e) { /* ignore */ } }
    offline(true); connect();
  }
  // po wybudzeniu telefonu: czy łącze naprawdę żyje?
  function check() {
    if (document.visibilityState !== 'visible') return;
    if (!ws || ws.readyState > 1) return reconnect();
    if (ws.readyState === 1 && !pingTimer) { rawSend({ t: 'ping' }); pingTimer = setTimeout(reconnect, 2000); }
  }
  document.addEventListener('visibilitychange', check);
  window.addEventListener('online', check);
  window.addEventListener('offline', () => offline(true));

  function onGone(m) {
    queue = [];
    // po restarcie serwera pokój odtwarza telefon gospodarza, reszta chwilę na to czeka
    if (m.noroom && LS.get('pa_token')) {
      let b = null; try { b = JSON.parse(LS.get('pa_backup')); } catch (e) { /* brak kopii */ }
      if (b && b.data && b.data.code === LS.get('pa_code') && b.token === LS.get('pa_token') && Date.now() - b.t < 30 * 60000 && !lostTries) {
        lostTries = 1; return rawSend({ t: 'restore', data: b.data, token: b.token });
      }
      if (state && lostTries < 20) {
        lostTries += 1;
        if (lostTries === 1) FX.toast('Serwer się zrestartował. Czekamy na telefon gospodarza…');
        setTimeout(() => rawSend({ t: 'rejoin', token: LS.get('pa_token'), code: LS.get('pa_code'), lang: L.lang() }), 3000);
        return;
      }
    }
    LS.del('pa_token'); LS.del('pa_code'); LS.del('pa_backup'); lostTries = 0;
    joined = true;
    if (!state) return; // stary pokój już nie istnieje: nie ruszaj ekranu, na którym ktoś właśnie pisze
    state = null; me = null; screen = 'hub'; joinOnly = false; wasMine = wasRunning = false; UI.wake(false); UI.night(false); render();
  }
  function onState(m) {
    const prev = state; const prevMe = me;
    if (m.me !== prevMe) { revealed = false; lastRoundKey = ''; }
    me = m.me; raw = m.room; state = localize(raw);
    if (!joined) flush();
    endsAt = state.s && typeof state.s.leftMs === 'number' ? Date.now() + state.s.leftMs : null;
    holdEnd = Date.now() + ((state.s && state.s.holdMs) || 0);
    thinkEnd = Date.now() + ((state.w && state.w.thinkMs) || 0);
    const key = state.code + ':' + state.round + (state.settings.game === 'wilkolak' ? ':' + state.phase : '') + (state.s && state.s.kind === 'kalambury' ? ':' + state.s.no : '');
    if (key !== lastRoundKey) { revealed = false; lastRoundKey = key; }
    for (const id of [...waited]) if (!(state.hold || []).some((h) => h.id === id)) waited.delete(id);
    if (raw.backup) LS.set('pa_backup', JSON.stringify({ t: Date.now(), token: LS.get('pa_token'), data: raw.backup }));
    if (raw.backup && raw.backup.bad.length) LS.set('pa_bad', JSON.stringify(raw.backup.bad));
    err = ''; errAt = '';
    before(prev); render(); effects(prev);
  }
  // błąd trafia tam, gdzie patrzy gracz: pod pole, na przycisk albo do dymka
  function fault(msg) {
    msg = L.text(msg);
    if (state || TV) return FX.onButton(msg);
    err = msg; errAt = /imi|name/i.test(msg) ? 'name' : 'code';
    render();
    const f = $app.querySelector('[data-field="' + errAt + '"]');
    FX.shake(f); if (f) f.scrollIntoView({ block: 'nearest' });
  }


  // ---------- widoki poza pokojem ----------
  const fits = (g) => !howMany || (howMany >= META[g][0] && (howMany <= META[g][1]));
  const shortName = (g) => (g === 'kontakt' ? 'Kontakt' : GAMES[g].short || GAMES[g].name);
  const tile = (g) => `<button class="gt ${CARDS.includes(g) || g === 'tysiac' ? 'c-card' : 'c-party'}" style="${tint(g)}" ${g === 'kontakt' ? 'data-rules="kontakt"' : `data-go="${mode === 'near' && CARDS.includes(g) ? 'deck' : 'join'}" data-game="${g}"`}><span class="ic">${UI.icon(g)}</span><b>${esc(shortName(g))}</b>${metaLine(g)}</button>`;
  const logo = '<h1 class="logo">Gierki<br>imprezowe</h1>';
  function askMode() {
    return `${logo}<p class="sub">Na początek: jak gracie?</p>
      <div class="card ask"><button class="btn red" data-mode="near">Obok siebie<small>Jesteśmy razem i możemy rozmawiać</small></button>
      <button class="btn" data-mode="far">Zdalnie<small>Każdy jest gdzie indziej</small></button></div>
      <button class="btn ghost" id="havecode">Mam kod, dołączam</button>${L.bar()}`;
  }
  // przy prawdziwej talii telefony tylko liczą wyniki
  function deck() {
    const g = pickedGame;
    return `<button class="back" data-go="hub">← Wróć</button>
      <div class="lid c-card">${UI.icon(g)}<h1>${esc(GAMES[g].name)}</h1>${metaLine(g)}</div>
      <div class="card ask"><div class="lbl">${g === 'list' ? 'Macie pudełko z grą?' : 'Macie talię kart?'}</div>
      <button class="btn red" data-go="${g === 'tysiac' ? 'tysiac' : 'licznik'}">Tak, mamy karty<small>Gracie prawdziwymi, telefon liczy wyniki</small></button>
      <button class="btn" data-go="join">Nie mamy<small>Telefony tasują i rozdają, każdy widzi swoje</small></button></div>
      ${rulesBtn(g)}${L.bar()}`;
  }
  function hub() {
    if (!mode) return askMode();
    const sec = (label, list) => { const l = list.filter(fits); return l.length ? `<h2 class="group">${label}</h2><div class="grid3">${l.map(tile).join('')}</div>` : ''; };
    return `
      ${logo}
      <p class="sub">Każdy gra na swoim telefonie.</p>
      <div class="modebar"><button class="btn ghost small" id="modeswap">${mode === 'far' ? 'Gracie zdalnie' : 'Gracie obok siebie'} · zmień</button></div>
      <button class="btn" id="havecode">Mam kod, dołączam</button>
      <div class="lbl">Ile was jest?</div>
      <div class="chips">${[0, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((n) => `<button data-many="${n}" class="${howMany === n ? 'sel' : ''}">${n === 0 ? 'Wszystkie' : n === 11 ? '11+' : n}</button>`).join('')}</div>
      ${sec('Imprezowe', PARTY)}${sec('Karciane', CARDS)}${L.bar()}`;
  }

  const fieldErr = (at) => (err && errAt === at ? `<div class="err" role="alert">${esc(err)}</div>` : '');
  const codeBox = () => `<label class="codebox ${err && errAt === 'code' ? 'bad' : ''}" data-field="code">${[0, 1, 2, 3].map((i) => `<i class="${i === Math.min(3, codeDraft.length) ? 'cur' : ''}">${L.mark(esc(codeDraft[i] || ''))}</i>`).join('')}<input id="code" maxlength="4" value="${esc(codeDraft)}" aria-label="Kod pokoju" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" enterkeyhint="go"></label>${fieldErr('code')}`;
  function who() {
    return `<div class="lbl">Twoje imię i postać</div>
      <div class="namerow"><button id="avbtn" aria-label="Zmień postać (przytrzymaj, żeby zobaczyć wszystkie)">${UI.avatar(UI.mine, 'xl')}</button><input id="name" data-field="name" class="${err && errAt === 'name' ? 'bad' : ''}" maxlength="18" placeholder="np. Bartek" value="${esc(nameDraft)}" autocomplete="off"><button class="sq" id="dice" aria-label="Losowa postać">${UI.icon('dice')}</button></div>${fieldErr('name')}
      <div class="strip faces">${UI.AV.map((e, i) => `<button data-av="${i}" class="${UI.mine.av === i ? 'sel' : ''}" aria-label="Postać ${i + 1}">${UI.face(i)}</button>`).join('')}</div>
      <div class="strip cols">${UI.COL.map((c, i) => `<button data-col="${i}" class="${UI.mine.col === i ? 'sel' : ''}" style="--dot:${c}" aria-label="Kolor ${i + 1}"></button>`).join('')}</div>`;
  }
  function join() {
    const g = GAMES[pickedGame];
    if (joinOnly) {
      return `<button class="back" data-go="hub">← Wróć</button><h1>Dołącz do gry</h1>
        <div class="card"><div class="lbl">Kod z telefonu gospodarza</div>${codeBox()}</div>
        <div class="card">${who()}</div>
        <button class="btn" id="join">Dołącz</button>${L.bar()}`;
    }
    return `
      <button class="back" data-go="hub">← Wróć</button>
      <div class="lid ${CARDS.includes(pickedGame) ? 'c-card' : ''}">${UI.icon(pickedGame)}<h1>${esc(g.name)}</h1>
      <p>${esc(g.desc)}</p>${metaLine(pickedGame)}</div>
      ${mode === 'far' ? `<div class="note">${REMOTE[pickedGame] || 'Zadzwońcie do siebie (rozmowa grupowa), a każdy gra u siebie.'}</div>` : ''}
      <div class="card">${who()}</div>
      <button class="btn" id="create">Stwórz pokój</button>
      ${rulesBtn(pickedGame)}
      <div class="card"><div class="lbl">Albo dołącz kodem</div>${codeBox()}<button class="btn ghost" id="join">Dołącz</button></div>${L.bar()}`;
  }

  function rules() {
    const key = rulesFor || 'kontakt';
    const name = key === 'kontakt' ? 'Kontakt' : GAMES[key].name;
    return `
      <button class="back" id="rulesback">← Wróć</button>
      <h1>${esc(name)}</h1>
      <p class="sub">Zasady krok po kroku</p>
      <div id="rulesbody" class="rules" data-keep></div>
      <button class="btn ghost" id="rulesback2">Rozumiem, wracam</button>`;
  }
  const rulesBtn = (g) => `<button class="btn ghost" data-rules="${g}">Jak grać? Pełne zasady</button>`;

  // ---------- widoki w pokoju ----------
  const isHost = () => state && state.hostId === me;
  const player = (id) => state.players.find((x) => x.id === id);
  const ava = (id) => UI.avatar(player(id));
  const nameOf = (id) => { const p = player(id); return p ? p.name : '?'; };
  const here = () => state.players.filter((p) => p.connected);
  // gdy brakuje już tylko jednej czy dwóch osób, mówimy po imieniu, na kogo czekamy
  const waitFor = (ids) => (ids.length && ids.length <= 2 ? `<p class="waitfor">Czekamy na: <b>${ids.map((id) => (id === me ? 'ciebie' : esc(nameOf(id)))).join(', ')}</b></p>` : '');

  // trwa partia, której szkoda byłoby przypadkiem skasować
  function running() {
    if (state && state.phase === 'result' && state.result && state.result.pending) return true;
    if (!state || ['lobby', 'result', 'wend'].includes(state.phase)) return false;
    const x = state.s;
    return !(x && state.phase === 'show' && (x.over || x.winner || x.revealed));
  }
  function header() {
    const g = state.settings.game;
    const locals = state.local ? `<div class="locals"><small>Teraz gra:</small>${state.local.map((p) => `<button data-as="${esc(p.id)}" class="${p.id === me ? 'sel' : ''}">${UI.avatar(p)}<span>${esc(p.name)}</span></button>`).join('')}</div>` : '';
    const hold = (state.hold || []).filter((h) => !waited.has(h.id)).map((h) => `<div class="card hold"><b>${esc(h.name)}: brak połączenia</b><p>Czekamy, czy gramy dalej?</p><div class="row"><button class="btn ghost" data-wait="${esc(h.id)}">Czekamy</button><button class="btn" data-goon="${esc(h.id)}">Gramy dalej</button></div></div>`).join('');
    const still = (state.hold || []).filter((h) => waited.has(h.id)).map((h) => `<button class="note small" data-goon="${esc(h.id)}">Czekamy na: <b>${esc(h.name)}</b> · dotknij, żeby grać dalej</button>`).join('');
    return `<div class="hd"><div class="ht"><b>${esc(GAMES[g].name)}</b><small>${esc(state.code)}${state.round ? ' · runda ' + state.round : ''}</small></div><button class="hb" id="menu" aria-label="Menu">${UI.icon('menu')}</button></div>${locals}${hold}${still}${state.watching ? '<div class="note">Oglądasz tę partię. Zagrasz od następnej.</div>' : ''}${(state.knocks || []).map((k) => `<div class="card"><b>${esc(k.name)} chce wrócić do gry</b><p>Z innego telefonu albo przeglądarki. Zobaczy karty tego gracza, więc sprawdź, czy to na pewno ta osoba.</p><div class="row"><button class="btn ghost" data-knock="${esc(k.id)}:0">Nie</button><button class="btn" data-knock="${esc(k.id)}:1">Wpuść</button></div></div>`).join('')}`;
  }
  const roomy = () => LS.get('pa_size') === 'roomy';
  const applySize = () => { document.documentElement.dataset.size = roomy() ? 'roomy' : 'compact'; };
  function menu() {
    const item = (id, ic, label, cls) => `<button class="mi ${cls || ''}" data-mi="${id}">${UI.icon(ic)}<span>${label}</span></button>`;
    const sh = FX.sheet(`${item('rules', 'book', 'Zasady')}${item('sound', UI.soundOn() ? 'bell' : 'mute', UI.soundOn() ? 'Dźwięk: włączony' : 'Dźwięk: wyłączony')}${item('size', 'full', roomy() ? 'Wygląd: wygodny' : 'Wygląd: zwarty')}${isHost() && state.phase !== 'lobby' ? item('lobby', 'home', 'Wróć do lobby') : ''}${item('leave', 'exit', 'Wyjdź', 'danger')}`);
    sh.el.onclick = (e) => {
      const b = e.target.closest('[data-mi]'); if (!b) return;
      const a = b.dataset.mi; sh.close();
      if (a === 'rules') openRules(state.settings.game);
      else if (a === 'sound') { UI.toggleSound(); render(); }
      else if (a === 'size') { LS.set('pa_size', roomy() ? 'compact' : 'roomy'); applySize(); render(); }
      else if (a === 'lobby') toLobby();
      else if (a === 'leave') leave();
    };
  }
  async function toLobby() { if (!running() || await FX.ask('Przerwać grę dla wszystkich i wrócić do lobby?', { danger: true })) send({ t: 'lobby' }); }
  async function leave() {
    if (running() && !await FX.ask('Wyjść z trwającej gry?', { danger: true, ok: 'Wyjdź' })) return;
    const guest = state.local && state.local.findIndex((p) => p.id === me) > 0;
    if (!guest) { LS.del('pa_token'); LS.del('pa_code'); LS.del('pa_backup'); }
    send({ t: 'leave' });
  }
  function openRules(g) {
    if (document.activeElement) document.activeElement.blur();
    rulesScroll = window.scrollY; rulesFor = g; render(); window.scrollTo(0, 0);
  }
  function closeRules() { rulesFor = null; render(); window.scrollTo(0, rulesScroll); }

  // Gest „wstecz” (przeciągnięcie od krawędzi) nie zamyka apki, tylko cofa o jeden ekran w środku.
  // W historii trzymamy jeden dodatkowy wpis, dopóki jest skąd się cofać.
  let guarded = false;
  function guard() {
    if (guarded || TV || !(state || rulesFor || screen !== 'hub')) return;
    history.pushState({ pa: 1 }, ''); guarded = true;
  }
  async function goBack() {
    guarded = false;
    const sheet = document.querySelector('.sheetbg:not(.out)');
    if (sheet) { sheet.click(); guard(); return; }
    if (rulesFor) { closeRules(); guard(); return; }
    if (!state) {
      if (screen === 'hub') { history.back(); return; } // nie ma już dokąd wracać: zwykłe wyjście ze strony
      screen = 'hub'; joinOnly = false; err = ''; render(); guard(); return;
    }
    guard();
    if (running() || await FX.ask('Wyjść z pokoju?', { danger: true, ok: 'Wyjdź' })) leave(); // w trakcie gry pyta samo leave()
  }
  window.addEventListener('popstate', goBack);
  document.addEventListener('click', () => setTimeout(guard), true); // po dotknięciu przeglądarka na pewno zapamięta wpis

  // trzy najlepsze osoby wjeżdżają od trzeciego miejsca do pierwszego
  function podium(rows) { // [{ id, score, extra }]
    const top = rows.slice(0, 3);
    const order = [1, 0, 2].filter((i) => top[i]);
    const rest = rows.slice(3);
    return `<div class="podium">${order.map((i) => `<div class="pod p${i + 1}" data-key="${esc(top[i].id)}">${ava(top[i].id)}<span>${esc(nameOf(top[i].id))}</span><div><b>${top[i].score}</b><small>${i + 1}.</small></div></div>`).join('')}</div>${rest.length ? `<ol class="board rest">${rest.map((r) => `<li data-key="${esc(r.id)}">${ava(r.id)}<span class="pn">${esc(nameOf(r.id))}</span>${r.extra || ''}<span class="sc">${r.score}</span></li>`).join('')}</ol>` : ''}`;
  }
  // wyniki z całego wieczoru
  function evening() {
    if (!state.players.some((p) => p.score || p.fails)) return '';
    const all = state.players.slice().sort((x, y) => y.score - x.score || x.fails - y.fails);
    const fails = all.filter((p) => p.fails);
    return `<div class="card"><b>Wyniki wieczoru</b>${podium(all.map((p) => ({ id: p.id, score: p.score })))}${fails.length ? `<p>Wpadki: ${fails.map((p) => `${esc(p.name)} ${p.fails}`).join(', ')}</p>` : ''}</div>`;
  }

  function playersList(opts) {
    opts = opts || {};
    const tick = (p) => (opts.ready && p.ready) || (opts.voted && p.voted);
    return '<ul class="avgridp">' + state.players.map((p) => `
      <li class="seat ${p.connected ? '' : 'away'} ${p.id === me ? 'me' : ''} ${tick(p) ? 'ok' : ''}" data-key="${esc(p.id)}">${UI.avatar(p)}<span>${esc(p.name)}</span>${opts.roles && p.imp ? '<small class="pill">IMPOSTOR</small>' : ''}${p.score ? `<small class="sc">${p.score} pkt</small>` : ''}${p.alive === false ? '<small>nie żyje</small>' : ''}</li>`).join('') + '</ul>';
  }

  function sizeNote(g) {
    const n = here().length;
    const [lo, hi] = META[g];
    return n < lo ? `<p class="warnp">Jest was ${n}, ta gra działa najlepiej od ${lo} osób.</p>` : n > hi ? `<p class="warnp">Jest was ${n}, a ta gra jest dla najwyżej ${hi} osób.</p>` : '';
  }
  // gra na odległość: co wtedy działa inaczej
  const REMOTE = {
    nuta: 'Każdy puszcza piosenkę u siebie, więc wyciszcie mikrofony.',
    czolko: 'Hasło widzą tylko inni, na swoich telefonach.',
    agenci: 'Kapitan wpisuje podpowiedź i liczbę, a apka pilnuje, ile słów można odkryć.',
    stol: 'Na skład misji głosujecie w apce, a nie kciukami.',
    ranking: 'Grupa układa wspólny typ w apce i od razu widać, ile trafiła.',
    kalambury: 'Potrzebne są kamerki albo rysowanie na telefonie.',
    kent: 'Tajny znak musi przejść przez rozmowę, np. umówione słowo. Ustalcie go z partnerem na osobności.',
  };
  function lobby() {
    const s = state.settings; const g = s.game;
    const host = isHost();
    const link = joinLink(state.code);
    const center = `<div class="chosen ${CARDS.includes(g) ? 'c-card' : ''}" style="${tint(g)}">${UI.icon(g)}<b>${esc(GAMES[g].short)}</b>${host ? '<button id="change">Zmień</button>' : ''}</div>`;
    const x = { players: state.players, me, host, hostId: state.hostId, esc, center, ava: (p) => UI.avatar(p, 'lg') };
    const few = here().length < state.minPlayers;
    return `
      ${header()}
      <div class="card invite">${UI.qr(link)}
        <div><div class="lbl">Kod pokoju</div><div class="code-big">${esc(state.code)}</div>
        <button class="btn ghost" id="${navigator.share ? 'share' : 'copy'}">${navigator.share ? 'Wyślij link' : 'Skopiuj link'}</button><small>Duży ekran: ${L.mark(esc(location.host))}/tv</small></div>
      </div>
      ${window.Lobby.table(x)}
      <button class="btn ghost small" id="guest">+ Ktoś bez telefonu</button>
      ${host ? `<button class="btn ghost small" id="addbot">+ ${Math.max(META[g][0], state.minPlayers) - here().length > 1 ? 'Boty' : 'Bot'} do testów</button>` : ''}
      ${host ? `
      <div class="card">
        ${window.Lobby.settings(s, { esc, mark: L.mark, count: here().length, wordCats: (state.wordCats || []).map((c) => c) })}
        <p>${s.remote ? `Zadzwońcie do siebie (rozmowa grupowa), a każdy gra u siebie. ${REMOTE[g] || 'Ta gra działa tak samo, rozmawiacie przez telefon.'}` : esc(GAMES[g].desc)}</p>
        ${g === 'nuta' ? `<p${state.songs < 10 ? ' class="warnp"' : ''}>${state.songs < 10 ? `W tym zestawie jest za mało piosenek: ${state.songs}. Zmień lata albo styl.` : `Piosenek w tym zestawie: ${state.songs}`}</p>` : ''}
        ${g === 'zdanie' ? '<p class="links"><a href="https://creativecommons.org/licenses/by-nc-sa/4.0/" target="_blank" rel="noopener">Cards Against Humanity, CC BY-NC-SA 4.0</a></p><p class="links"><a href="https://cam.lolotoster.com" target="_blank" rel="noopener">Albo zagrajcie w Cards Against Morality (inna strona)</a></p>' : ''}
        ${sizeNote(g)}${rulesBtn(g)}
      </div>
      <div class="dock"><button class="btn red" id="start" ${few ? 'disabled' : ''}>Start: ${esc(GAMES[g].name)}</button>
        ${few ? `<p>Potrzeba min. ${state.minPlayers} graczy.</p>` : ''}
      </div>` : `<p class="mid">Czekamy, aż ${esc(nameOf(state.hostId))} zacznie grę…</p>${s.remote ? '<p class="mid">Gracie zdalnie: połączcie się rozmową grupową.</p>' : ''}${rulesBtn(g)}`}${evening()}${L.bar()}`;
  }
  function picker() {
    const cur = state.settings.game;
    const group = (label, list) => `<div class="lbl">${label}</div><div class="pickg">${list.map((g) => `<button data-pickg="${g}" style="${tint(g)}" class="${cur === g ? 'sel' : ''}">${UI.icon(g)}<b>${esc(GAMES[g].short)}</b><small>${people(g)}</small></button>`).join('')}</div>`;
    const sh = FX.sheet(group('Gry imprezowe', PARTY.filter((g) => GAMES[g])) + group('Karciane', CARDS));
    sh.el.onclick = (e) => { const b = e.target.closest('[data-pickg]'); if (b) { send({ t: 'settings', game: b.dataset.pickg }); sh.close(); } };
  }
  function addGuest() {
    const sh = FX.sheet(`<p class="q1">Ktoś bez telefonu</p><p>Zagra na twoim. Gry z tajnymi kartami go pomijają.</p><input id="gname" maxlength="18" placeholder="Imię" autocomplete="off"><button class="btn" id="gadd">Dodaj</button>`);
    const f = sh.el.querySelector('#gname');
    const add = () => { if (!f.value.trim()) return FX.shake(f); send({ t: 'addguest', name: f.value.trim() }); sh.close(); };
    sh.el.querySelector('#gadd').onclick = add;
    f.onkeydown = (e) => { if (e.key === 'Enter') add(); };
    f.focus();
  }

  // tajna karta obraca się naprawdę: rewers, a pod nim awers (treść tylko po odsłonięciu)
  function flipCard(label, html) {
    return `<div class="secret ${revealed ? 'open' : ''}" id="secret" role="button" tabindex="0"><div class="flipper">
      <div class="face shut"><div class="lab">${esc(label)}</div><div class="hid">Dotknij, żeby zobaczyć<small>Upewnij się, że nikt nie patrzy</small></div></div>
      <div class="face front">${revealed ? `<div class="lab">${esc(label)}</div>${html}<div class="lab">Dotknij, żeby ukryć</div>` : ''}</div></div></div>`;
  }
  function secretCard() {
    const c = state.card;
    if (!c) return '';
    return flipCard('Twoja karta', revealed ? `<div class="lab">${esc(c.label)}</div><div class="big">${esc(c.text)}</div>
      ${c.knows ? '<div class="warn">Jesteś IMPOSTOREM. Ta wersja różni się od reszty, udawaj, że pasuje.</div>' : ''}
      ${c.hint ? `<div class="hint">Jesteś impostorem. Na 1. rundę powiedz skojarzenie: <b>${esc(c.hint)}</b></div>` : ''}` : '');
  }

  function play() {
    const host = isHost();
    const readyN = state.players.filter((p) => p.ready).length;
    const mine = player(me);
    const isQ = state.settings.game === 'pytania';
    const sr = state.speakRound || 1;
    if (!state.inRound) return header();
    const inOrder = state.order.filter((id) => (player(id) || {}).connected);
    return `
      ${header()}
      ${secretCard()}
      <div class="card">
        <b>${isQ ? 'Kolejność odpowiedzi' : 'Kolejność skojarzeń'} · runda mówienia ${sr}</b>
        <p>${isQ ? 'Każdy odpowiada na głos na swoje pytanie.' : 'Każdy mówi na głos jedno słowo-skojarzenie.'} Impostorów w grze: <b>${state.nImp}</b>.</p>
        <ol class="order">${state.order.map((id) => `<li class="${id === me ? 'me' : ''}">${ava(id)}${esc(nameOf(id))}${id === me ? ' (ty)' : ''}</li>`).join('')}</ol>
      </div>
      <button class="btn red" id="ready">${mine && mine.ready ? '✔ Gotowy do głosowania (cofnij)' : 'Gotowy do głosowania'}</button>
      <p class="mid">Gotowych: ${readyN}/${inOrder.length}. Głosowanie rusza, gdy więcej niż połowa jest gotowa.</p>
      ${waitFor(inOrder.filter((id) => !player(id).ready))}
      ${host ? '<div class="row"><button class="btn ghost" id="nextspeak">Kolejna runda mówienia</button><button class="btn ghost" id="forcevote">Głosujemy teraz</button></div>' : ''}`;
  }

  const skipVote = (id) => `<button class="back" id="${id}">${UI.icon('skip')} Nie czekaj na resztę (gdy ktoś się zawiesił)</button>`;
  function votePhase() {
    const mine = state.myVote;
    const voters = here().filter((p) => !state.order || state.order.includes(p.id));
    return `
      ${header()}
      <h2>Kto jest impostorem?</h2>
      <p>Impostorów w grze: <b>${state.nImp}</b>. Wyleci osoba z największą liczbą głosów. Remis = nikt.</p>
      <div class="card">${state.inRound ? voters.filter((p) => p.id !== me).map((p) => `
        <button class="vote ${mine === p.id ? 'sel' : ''}" data-vote="${esc(p.id)}">${UI.avatar(p)}${esc(p.name)}${p.voted ? '<span class="v">✔ zagłosował</span>' : ''}</button>`).join('') : ''}</div>
      <p class="mid">Zagłosowało: ${state.players.filter((p) => p.voted).length}/${voters.length}. Głos można zmienić do końca głosowania.</p>
      ${waitFor(voters.filter((p) => !p.voted).map((p) => p.id))}
      ${isHost() ? skipVote('endvote') : ''}`;
  }

  // głosy wpadają po kolei, potem chwila napięcia i dopiero werdykt
  function tally(votes) {
    const by = {};
    for (const [voter, target] of Object.entries(votes || {})) (by[target] = by[target] || []).push(voter);
    let i = 0;
    const rows = Object.entries(by).sort((a, b) => a[1].length - b[1].length).map(([target, list]) => `<div class="trow" data-key="${esc(target)}"><b>${target === 'nikt' ? 'Nikogo' : esc(nameOf(target))}</b><span>${list.map((v) => `<i style="--d:${(0.3 * i++).toFixed(1)}s">${ava(v)}</i>`).join('')}</span></div>`).join('');
    return { html: rows ? `<div class="card tally">${rows}</div>` : '', delay: (0.3 * i + (i ? 2 : 0)).toFixed(1) };
  }

  function resultPhase() {
    const r = state.result;
    if (!r) return '';
    const host = isHost();
    const t = tally(r.votes);
    if (r.pending) {
      const mine = r.ejected === me;
      return `${header()}${t.html}
        <div class="late" style="--d:${t.delay}s"><div class="res"><h2>${esc(nameOf(r.ejected))} to impostor!</h2><p>Ale ma jeszcze ostatnią szansę.</p></div>
        <div class="card mid"><b>${mine ? 'Powiedz na głos, jakie słowo miała załoga.' : `${esc(nameOf(r.ejected))} zgaduje na głos słowo załogi.`}</b><p>Jedna próba. Kategoria: <b>${esc(r.label)}</b>. Jeśli trafi, rundę wygrywają impostorzy.</p>
        ${r.judge ? '<p>Znasz słowo, więc oceń:</p><div class="row"><button class="btn ghost" data-iguess="0">Pudło</button><button class="btn okb" data-iguess="1">Trafił</button></div>' : ''}</div></div>
        ${host ? '<button class="back" id="tolobby">Wróć do lobby</button>' : ''}`;
    }
    const title = r.ejected
      ? (r.caught ? esc(nameOf(r.ejected)) + ' to impostor!' : esc(nameOf(r.ejected)) + ' był niewinny!')
      : 'Remis: nikt nie wyleciał';
    const sub = r.stolen ? 'Ale odgadł słowo, więc rundę wygrywają impostorzy.' : r.caught ? 'Załoga wygrywa rundę.' : 'Impostorzy wygrywają rundę.';
    const rate = state.myRate;
    return `
      ${header()}
      ${t.html}
      <div class="late" style="--d:${t.delay}s">
      <div class="res"><h2>${title}</h2><p>${sub}</p></div>
      <div class="card">
        <b>Impostorzy:</b> ${r.impIds.map((id) => esc(nameOf(id))).join(', ')}
        <div class="qq"><small>${r.game === 'pytania' ? 'Pytanie załogi' : 'Słowo załogi'} · ${esc(r.label)}</small>${esc(r.crewText)}</div>
        <div class="qq"><small>${r.game === 'pytania' ? 'Pytanie impostorów' : 'Słowo impostorów'}</small>${esc(r.impText)}</div>
        ${state.inRound ? `<div class="rate"><span>Dobra para?</span><button data-rate="1" class="${rate === 1 ? 'sel' : ''}" aria-label="Dobra">${UI.icon('up')}</button><button data-rate="0" class="${rate === -1 ? 'sel' : ''}" aria-label="Słaba">${UI.icon('down')}</button></div>` : ''}
      </div>
      <div class="card"><b>Punkty</b>${playersList({ roles: true })}</div>
      </div>
      ${host ? '<div class="row"><button class="btn ghost" id="tolobby">Wróć do lobby</button><button class="btn red" id="next">Następna runda</button></div>' : '<p class="mid">Czekamy na decyzję gospodarza…</p>'}`;
  }

  // ---------- Wilkołak ----------
  const wn = (id) => nameOf(id);
  function roleLine(id) { const r = state.w.roles && state.w.roles[id]; return r ? ' ' + ROLES[r][0] + ' ' + ROLES[r][1] : ''; }
  function wSecret() {
    const w = state.w; const R = ROLES[w.role];
    let extra = '';
    if (w.mates && w.mates.length > 1) extra += `<div class="hint">Twoja wataha: ${w.mates.filter((i) => i !== me).map((i) => esc(wn(i))).join(', ')}</div>`;
    if (w.matePicks && Object.keys(w.matePicks).length) extra += `<div class="hint">Wybory wilków: ${Object.entries(w.matePicks).map(([i, t]) => esc(wn(i)) + ' → ' + esc(wn(t))).join(', ')}</div>`;
    if (w.seer) extra += `<div class="hint">Sprawdziłeś ${esc(wn(w.seer.target))}: ${w.seer.wolf ? '<b>TO WILKOŁAK</b>' : 'nie jest wilkołakiem'}</div>`;
    return flipCard('Twoja rola', revealed && R ? `<div class="big">${R[0]} ${R[1]}</div><div class="roledesc">${R[2]}</div>${extra}` : '');
  }
  const roster = (withRoles) => `<ul class="players">${state.players.filter((p) => !p.out).map((p) => `<li data-key="${esc(p.id)}">${UI.avatar(p)}<span class="pn ${p.alive ? '' : 'dead'}">${esc(p.name)}${p.id === me ? ' <small>(ty)</small>' : ''}</span>${withRoles ? `<span>${roleLine(p.id)}</span>` : ''}</li>`).join('')}</ul>`;
  function wSpectator() {
    if (state.w.out) return `<div class="card"><b>Gracze</b>${roster(false)}</div>`;
    return `<div class="card"><b>Nie żyjesz. Obserwujesz.</b><p>Widzisz wszystkie role, ale nie możesz nic zdradzić.</p>${roster(true)}</div>`;
  }
  function wNight() {
    const w = state.w; const doneN = state.players.filter((p) => p.done).length; const alive = state.players.filter((p) => p.alive && p.connected);
    if (w.dead) return `${header()}<h2>Noc ${w.night}</h2>${wSpectator()}${isHost() ? skipVote('wskip') : ''}`;
    let targets = state.players.filter((p) => p.alive && !(w.role === 'wilk' && w.mates.includes(p.id)));
    if (!targets.length) targets = state.players.filter((p) => p.alive);
    const left = Math.ceil((thinkEnd - Date.now()) / 1000);
    const think = left > 0;
    return `${header()}<h2>Noc ${w.night}</h2>
      ${w.night === 1 ? '<div class="note">Pierwszej nocy <b>nikt nie ginie</b>. Wilki się poznają, Widząca sprawdza, a reszta (także Lekarz) klika na niby.</div>' : ''}
      <div class="card thinkbox"><b id="think">${think ? left : 'Teraz!'}</b><p>${think ? 'Sprawdź rolę i zastanów się. Potem <b>wszyscy naraz</b> klikają.' : '<b>Każdy</b> musi teraz kogoś dotknąć, także wieśniacy.'}</p></div>${wSecret()}
      ${w.acted ? `<div class="card mid">✔ Wybrałeś: <b>${esc(wn(w.myTarget))}</b>. Czekamy na resztę (${doneN}/${alive.length}).<br><small>Możesz zmienić wybór, dopóki wszyscy nie skończą.</small></div>` : `<div class="lbl">Wybierz osobę${think ? ' (za chwilę)' : ' (każdy musi coś wybrać)'}</div>`}
      <div class="card">${targets.map((p) => `<button class="vote ${think ? 'wait' : ''} ${w.myTarget === p.id ? 'sel' : ''}" ${think || p.id === w.lastHeal ? 'disabled' : `data-wact="${esc(p.id)}"`}>${UI.avatar(p)}${esc(p.name)}${p.id === me ? ' (ty)' : ''}${p.id === w.lastHeal ? '<span class="v">wczoraj pod opieką</span>' : ''}</button>`).join('')}</div>
      ${isHost() && !think ? skipVote('wskip') : ''}`;
  }
  function wDay() {
    const w = state.w; const host = isHost();
    const readyN = state.players.filter((p) => p.ready).length; const alive = state.players.filter((p) => p.alive && p.connected);
    const mine = player(me);
    const dead = w.deaths.length ? w.deaths.map((d) => `<b>${esc(wn(d.id))}</b> (${ROLES[d.role][0]} ${ROLES[d.role][1]}) nie żyje`).join('<br>') : 'Nikt nie zginął tej nocy.';
    return `${header()}<h2>Dzień ${w.night}</h2>
      <div class="card mid">${dead}</div>
      ${w.dead ? wSpectator() : wSecret()}
      <div class="card"><b>Żywi</b>${playersList({ ready: true })}</div>
      ${w.dead ? '' : `<button class="btn red" id="wready">${mine && mine.ready ? '✔ Gotowy do głosowania (cofnij)' : 'Gotowy do głosowania'}</button>`}
      <p class="mid">Gotowych: ${readyN}/${alive.length}. Dyskutujcie na głos. Głosowanie rusza po zgodzie większości.</p>
      ${waitFor(alive.filter((p) => !p.ready).map((p) => p.id))}
      ${host ? '<button class="btn ghost" id="wforce">Głosujemy teraz</button>' : ''}`;
  }
  function wVote() {
    const w = state.w;
    const alive = state.players.filter((p) => p.alive && p.connected);
    return `${header()}<h2>Kogo wieszamy?</h2><p>Wilkołaków w grze: <b>${w.nWolves}</b>. Remis = nikt nie ginie.</p>
      ${w.dead ? wSpectator() : `<div class="card"><button class="vote ${w.myVote === 'nikt' ? 'sel' : ''}" data-wvote="nikt">Nikogo nie wieszamy</button>` + state.players.filter((p) => p.alive && p.id !== me).map((p) => `<button class="vote ${w.myVote === p.id ? 'sel' : ''}" data-wvote="${esc(p.id)}">${UI.avatar(p)}${esc(p.name)}${p.voted ? '<span class="v">✔</span>' : ''}</button>`).join('') + '</div>'}
      <p class="mid">Zagłosowało: ${state.players.filter((p) => p.voted).length}/${alive.length}</p>${waitFor(alive.filter((p) => !p.voted).map((p) => p.id))}${isHost() ? skipVote('wskip') : ''}`;
  }
  function wLynch() {
    const l = state.w.lynch; const host = isHost();
    const t = tally(l.votes);
    const body = l.ejected ? `<div class="res"><h2>${esc(wn(l.ejected))} zostaje powieszony</h2><p>Był: ${ROLES[l.role][0]} ${ROLES[l.role][1]}</p></div>` : `<div class="res"><h2>${l.nobody ? 'Wioska nikogo nie wiesza' : 'Remis, nikt nie ginie'}</h2></div>`;
    return `${header()}${t.html}<div class="late" style="--d:${t.delay}s">${body}</div>${host ? '<button class="btn red" id="wnext">Dalej: nadchodzi noc</button>' : '<p class="mid">Czekamy na gospodarza…</p>'}`;
  }
  // kronika: noc po nocy, kto co zrobił
  function chronicle(log) {
    if (!log || !log.length) return '';
    const n = (id) => (id ? esc(wn(id)) : 'nikt');
    return `<div class="card"><b>Kronika</b>${log.map((e) => `<div class="chron" data-key="n${e.night}"><h3>Noc ${e.night}</h3>
      <p>Wilki wybrały: <b>${n(e.victim)}</b>${e.saved ? ' (uratowany przez lekarza)' : ''}</p>
      ${e.seer ? `<p>Widząca sprawdziła: <b>${n(e.seer.target)}</b> (${e.seer.wolf ? 'wilkołak' : 'niewinny'})</p>` : ''}
      ${e.lynch ? `<p>Głosy w dzień: ${Object.entries(e.lynch.votes).map(([v, t]) => `${n(v)} → ${t === 'nikt' ? 'nikogo' : n(t)}`).join(', ') || 'brak'}</p>` : ''}</div>`).join('')}</div>`;
  }
  function wEnd() {
    const w = state.w; const host = isHost();
    const won = w.winner === 'wilk';
    return `${header()}<div class="res"><h2>${won ? 'Wilkołaki wygrywają!' : 'Wioska wygrywa!'}</h2></div>
      <div class="card"><b>Role</b>${roster(true)}</div>${chronicle(w.log)}
      ${evening()}${host ? '<div class="row"><button class="btn ghost" id="tolobby">Wróć do lobby</button><button class="btn red" id="next">Następna gra</button></div>' : '<p class="mid">Czekamy na decyzję gospodarza…</p>'}`;
  }

  // ---------- Narrator w kieszeni ----------
  let endsAt = null;    // Kalambury, Czółko, Państwa-miasta: kiedy kończy się etap
  let holdEnd = 0; let wasHolding = false; // Oszust: czas na sprawdzenie, zanim ktoś dołoży karty
  let thinkEnd = 0;     // Wilkołak: koniec czasu na zastanowienie
  function showFooter(activeId) {
    // w grach z przebiegiem nowa gra dopiero po końcu, żeby nie skasować jej przypadkiem
    const long = state.s.kind === 'stol' || state.s.kind === 'agenci' || CARDS.includes(state.s.kind) || ROUNDS.includes(state.s.kind) || (state.s.kind === 'kalambury' && state.s.over);
    const can = (isHost() || me === activeId) && (!long || state.s.winner || state.s.over);
    const done = long && (state.s.winner || state.s.over);
    return `${done ? evening() : ''}${can ? `<button class="btn ${long ? 'red' : 'ghost'}" id="snext">${long ? 'Jeszcze raz' : 'Dalej: następna runda'}</button>` : ''}${isHost() ? '<button class="back" id="tolobby">Wróć do lobby</button>' : ''}`;
  }
  function kalPoints(s) {
    const rows = state.players.filter((p) => s.pts[p.id]).sort((x, y) => s.pts[y.id] - s.pts[x.id]).map((p) => ({ id: p.id, score: s.pts[p.id] }));
    const win = rows.filter((r) => r.score === rows[0].score);
    if (s.over) return `<div class="res"><h2>${win.length ? (win.length > 1 ? 'Wygrywają: ' : 'Wygrywa: ') + win.map((r) => esc(nameOf(r.id))).join(', ') : 'Koniec gry!'}</h2></div>${rows.length ? `<div class="card">${podium(rows)}</div>` : ''}`;
    return rows.length ? `<div class="card"><b>Punkty w tej grze</b><ol class="board">${rows.map((r) => `<li data-key="${esc(r.id)}">${ava(r.id)}<span class="pn">${esc(nameOf(r.id))}</span><span class="sc">${r.score}</span></li>`).join('')}</ol></div>` : '';
  }
  // rysunek: punkty w skali 0..1000, linia łamana na każde pociągnięcie
  const path = (l) => { let d = ''; for (let i = 0; i + 1 < l.length; i += 2) d += (i ? ' L' : 'M') + l[i] + ' ' + l[i + 1]; return l.length === 2 ? d + ' l1 0' : d; };
  const drawing = (s, mine) => `<div class="drawbox"><svg id="draw" class="${mine ? 'live' : ''}" viewBox="0 0 1000 1000">${(s.strokes || []).map((l) => `<path d="${path(l)}"/>`).join('')}</svg>${mine ? `<button id="drawclear" aria-label="Wyczyść">${UI.icon('trash')}</button>` : ''}</div>`;
  function onDraw(m) {
    for (const st of [raw, state]) {
      if (!st || !st.s || !st.s.strokes) continue;
      if (m.clear) st.s.strokes = [];
      else { if (m.start || !st.s.strokes.length) st.s.strokes.push([]); st.s.strokes[st.s.strokes.length - 1].push(...m.pts); }
    }
    showStrokes();
  }
  function showStrokes() {
    const svg = document.getElementById('draw'); if (!svg || !state || !state.s) return;
    const lines = state.s.strokes || [];
    while (svg.childNodes.length > lines.length) svg.lastChild.remove();
    lines.forEach((l, i) => {
      let p = svg.childNodes[i];
      if (!p) { p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); svg.appendChild(p); }
      p.setAttribute('d', path(l));
    });
  }
  let drawingNow = false;
  function bindDraw() {
    const svg = document.getElementById('draw'); if (!svg || !svg.classList.contains('live')) return;
    let buf = []; let start = false; let last = 0;
    const at = (e) => { const r = svg.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top].map((v, i) => Math.max(0, Math.min(1000, Math.round(1000 * v / (i ? r.height : r.width))))); };
    const push = () => { if (!buf.length) return; send({ t: 'draw', pts: buf, start }); buf = []; start = false; last = Date.now(); };
    const add = (e) => {
      const pt = at(e);
      for (const st of [raw, state]) { if (!st.s.strokes.length) st.s.strokes.push([]); st.s.strokes[st.s.strokes.length - 1].push(...pt); }
      buf.push(...pt); showStrokes();
      if (Date.now() - last > 60 || buf.length > 40) push();
    };
    svg.onpointerdown = (e) => { drawingNow = true; svg.setPointerCapture(e.pointerId); start = true; for (const st of [raw, state]) st.s.strokes.push([]); add(e); };
    svg.onpointermove = (e) => { if (drawingNow) add(e); };
    svg.onpointerup = svg.onpointercancel = () => { if (!drawingNow) return; drawingNow = false; push(); render(); };
    const c = document.getElementById('drawclear');
    if (c) c.onclick = () => { for (const st of [raw, state]) st.s.strokes = []; send({ t: 'draw', clear: true }); showStrokes(); };
  }

  const secsLeft = () => (endsAt === null ? null : Math.max(0, Math.ceil((endsAt - Date.now()) / 1000)));
  function showPhase() {
    const s = state.s;
    if (!s) return header() + '<p>Czekamy…</p>';
    if (s.kind === 'czarne') {
      const mine = s.holderId === me;
      // ściąga dla prowadzącego: rozwiązanie rozbite na krótkie fakty
      const facts = () => String(s.solution).replace(/[\uE000\uE001]/g, '').split(/(?<=[.!?])\s+/).filter(Boolean).map((f) => `<li>${L.mark(esc(f))}</li>`).join('');
      return `${header()}
        <div class="card"><div class="lbl">Zagadka</div><div class="riddle">${esc(s.riddle)}</div></div>
        ${s.revealed ? `<div class="card"><div class="lbl">Rozwiązanie</div><div>${esc(s.solution)}</div></div>`
          : mine ? flipCard('Ty znasz rozwiązanie', revealed ? `<ul class="facts">${facts()}</ul><div class="warn">Odpowiadaj tylko: tak, nie albo nieistotne.</div>` : '')
          : `<div class="card mid">Rozwiązanie zna: <b>${esc(nameOf(s.holderId))}</b>.<br>Zadawajcie mu pytania na „tak/nie”.</div><button class="btn ghost" id="sknow">Znam tę zagadkę, dajcie inną</button>`}
        ${mine && !s.revealed ? '<button class="btn red" id="sreveal">Pokaż rozwiązanie wszystkim</button>' : ''}
        ${showFooter(s.holderId)}`;
    }
    if (s.kind === 'kalambury') {
      const mine = s.performerId === me;
      const time = secsLeft();
      return `${header()}
        <div class="card mid"><div class="lbl">${s.draw ? 'Teraz rysuje' : 'Teraz pokazuje'} · runda ${Math.min(s.no, s.total)} z ${s.total}</div><div class="who">${esc(nameOf(s.performerId))}${mine ? ' (ty)' : ''}</div>${s.cat ? `<p>Kategoria: <b>${esc(s.cat)}</b></p>` : ''}${s.revealed ? '' : `<div id="timer" class="bigtime">${time === null ? 60 : time}</div>${time === null ? '<small>Czas ruszy, gdy pokazujący wybierze hasło.</small>' : ''}`}</div>
        ${s.revealed ? `<div class="card mid"><div class="lbl">Hasło</div><div class="who">${esc(s.word)}</div><p>${s.guessed ? `Punkty dla: <b>${esc(nameOf(s.guessed))}</b> i <b>${esc(nameOf(s.performerId))}</b>` : 'Tym razem bez punktów.'}</p></div>${kalPoints(s)}`
          : mine && s.options ? `<div class="lbl">Wybierz hasło. Trudniejsze daje więcej punktów.</div>${s.options.map((o, i) => `<button class="kopt" data-kpick="${i}"><b>${esc(o.word)}</b><small>${esc(o.cat)}</small><i>${o.level} pkt</i></button>`).join('')}`
          : mine ? flipCard('Twoje hasło', revealed ? `<div class="big">${esc(s.word)}</div><div class="warn">${s.draw ? 'Rysuj bez liter i bez mówienia.' : 'Pokazuj bez mówienia.'}</div>` : '') : ''}
        ${s.draw && !s.revealed && s.cat ? drawing(s, mine) : ''}
        ${mine && !s.revealed && s.word ? `<div class="lbl">Kto zgadł?</div><div class="whos">${here().filter((p) => p.id !== me).map((p) => `<button data-kguess="${esc(p.id)}">${UI.avatar(p)}<span>${esc(p.name)}</span></button>`).join('')}</div><button class="btn ghost" id="sreveal">Nikt nie zgadł, pokaż hasło</button>` : ''}
        ${showFooter(s.performerId)}`;
    }
    if (s.kind === 'ranking') return rankingView(s);
    if (s.kind === 'stol') return tableView(s);
    if (s.kind === 'agenci') return agentsView(s);
    if (CARDS.includes(s.kind)) return header() + window.CardsUI.html(cardsCtx()) + showFooter(null);
    if (ROUNDS.includes(s.kind)) return header() + window.PartyUI.html(cardsCtx()) + showFooter(null);
    return '';
  }
  const cardsCtx = () => ({ tr: state.tr, podium, waitFor, langOf: (id) => (player(id) || {}).lang, holding: () => Math.max(0, Math.ceil((holdEnd - Date.now()) / 1000)), s: state.s, me, round: state.code + state.round, isHost: isHost(), esc, nameOf, send, rerender: render, goFullscreen, leaveFullscreen, emoji: (id) => UI.face((player(id) || {}).av || 0), ava: (id) => ava(id), live: here().map((p) => p.id), left: () => (endsAt === null ? null : endsAt - Date.now()) });

  // wiersz listy do przeciągania; strzałki zostają dla czytników ekranu
  const rankRow = (text, key, i, attr, note) => `<li class="drow" data-key="i${key}"><span class="grip" aria-hidden="true">${UI.icon('grip')}</span><span class="pn">${esc(text)}${note || ''}</span>${attr ? `<span class="sr"><button aria-label="Wyżej" data-${attr}="${i}:-1">▲</button><button aria-label="Niżej" data-${attr}="${i}:1">▼</button></span>` : ''}</li>`;
  function rankingView(s) {
    const mine = s.rankerId === me;
    const ordered = s.order ? s.order.map((i) => s.items[i]) : null;
    let body;
    if (s.revealed) {
      const hits = s.guess ? s.guess.filter((x, i) => x === s.order[i]).length : 0;
      body = `${s.guess ? `<div class="res"><p>Grupa trafiła miejsc:</p><h2 class="huge">${hits}/${s.items.length}</h2></div>` : ''}<div class="card"><div class="lbl">Ranking ${esc(nameOf(s.rankerId))}</div><ol class="order">${ordered.map((x, i) => `<li class="seq" style="--i:${i}"><span class="pn">${esc(x)}${s.guess && s.guess[i] !== s.order[i] ? `<small>wasz typ: ${esc(s.items[s.guess[i]])}</small>` : ''}</span>${s.guess ? `<span class="${s.guess[i] === s.order[i] ? 'gain' : 'fl'}">${s.guess[i] === s.order[i] ? '✔' : '✖'}</span>` : ''}</li>`).join('')}</ol></div>`;
    } else if (mine) {
      body = `<div class="card"><div class="lbl">Ułóż po swojemu (tylko ty to widzisz)</div>
        <ol class="order" ${s.confirmed ? '' : 'data-sort="rorder"'}>${ordered.map((x, i) => (s.confirmed ? `<li data-key="i${s.order[i]}"><span class="pn">${esc(x)}</span></li>` : rankRow(x, s.order[i], i, 'rmove'))).join('')}</ol></div>
        <button class="btn ${s.confirmed ? 'ghost' : 'red'}" id="rconfirm">${s.confirmed ? 'Jeszcze zmieniam' : 'Zatwierdź ranking'}</button>
        ${s.confirmed ? `${s.guess ? '<p class="mid">Pokaż dopiero, gdy grupa powie, że jej typ jest gotowy.</p>' : ''}<button class="btn red" id="sreveal">Pokaż ranking wszystkim</button>` : ''}`;
    } else if (s.guess) {
      body = `<div class="card mid">${s.confirmed ? '✔ ' + esc(nameOf(s.rankerId)) + ' ma już gotowy ranking.' : esc(nameOf(s.rankerId)) + ' układa swój ranking…'}</div>
        <div class="card"><div class="lbl">Wasz wspólny typ (układacie razem, każdy może zmieniać)</div>
        <ol class="order" ${state.watching ? '' : 'data-sort="rgorder"'}>${s.guess.map((k, i) => (state.watching ? `<li data-key="i${k}"><span class="pn">${esc(s.items[k])}</span></li>` : `<li class="drow" data-key="i${k}"><span class="grip" aria-hidden="true">${UI.icon('grip')}</span><span class="pn">${esc(s.items[k])}</span><span class="sr"><button aria-label="Wyżej" data-rgmove="${k}:-1">▲</button><button aria-label="Niżej" data-rgmove="${k}:1">▼</button></span></li>`)).join('')}</ol></div>`;
    } else {
      body = `<div class="card"><div class="lbl">Elementy do ułożenia (w losowej kolejności)</div><ul class="players">${s.items.map((x) => `<li><span class="pn">${esc(x)}</span></li>`).join('')}</ul></div>
        <div class="card mid">${s.confirmed ? '✔ ' + esc(nameOf(s.rankerId)) + ' ułożył(a) ranking.' : esc(nameOf(s.rankerId)) + ' układa swój ranking…'}<br><small>Ustalcie razem na głos, jak według was go ułożył(a).</small></div>`;
    }
    return `${header()}
      <div class="card"><div class="lbl">Czyj ranking</div><div class="who">${esc(nameOf(s.rankerId))}${mine ? ' (ty)' : ''}</div><p>${esc(s.title)}</p></div>
      ${body}${showFooter(s.rankerId)}`;
  }
  // ---------- Okrągły Stół ----------
  const KNIGHT = {
    merlin: ['🧙', 'Merlin', 'Znasz złych. Pomagaj tak, żeby zabójca cię nie rozpoznał.', 'Źli'],
    percival: ['🛡️', 'Parsifal', 'Jedna z tych osób to Merlin, druga to Morgana.', 'Merlin albo Morgana'],
    rycerz: ['⚔️', 'Rycerz', 'Jesteś dobry. Na misji możesz tylko pomóc.', ''],
    zabojca: ['🗡️', 'Zabójca (zły)', 'Po trzech udanych misjach wskazujesz Merlina.', 'Twoi'],
    morgana: ['🦹', 'Morgana (zła)', 'Parsifal widzi cię jak Merlina. Udawaj go.', 'Twoi'],
    mordred: ['👑', 'Mordred (zły)', 'Merlin cię nie widzi.', 'Twoi'],
    oberon: ['🌫️', 'Oberon (zły)', 'Nie znasz reszty złych, a oni nie znają ciebie.', ''],
    slugus: ['😈', 'Sługus (zły)', 'Sabotuj misje i nie daj się złapać.', 'Twoi'],
  };
  const EVIL = ['zabojca', 'morgana', 'mordred', 'oberon', 'slugus'];
  function tableView(s) {
    const R = KNIGHT[s.role];
    const lead = s.leaderId === me || isHost();
    const size = s.sizes[s.quest];
    const track = s.sizes.map((n, i) => { const r = s.results[i]; return `<span class="q ${r ? (r.success ? 'ok' : 'bad') : (i === s.quest ? 'now' : '')}">${r ? (r.success ? '✔' : '✖') : n}</span>`; }).join('');
    const card = R ? flipCard('Twoja rola', revealed ? `<div class="big">${R[0]} ${R[1]}</div><div class="roledesc">${R[2]}</div>${R[3] ? `<div class="hint">${R[3]}: <b>${s.sees.length ? s.sees.map((i) => esc(nameOf(i))).join(', ') : 'nikt'}</b></div>` : ''}` : '') : '';
    const last = s.results[s.results.length - 1];
    let body = '';
    if (s.stage === 'pick') {
      body = `<div class="card"><b>Lider: ${esc(nameOf(s.leaderId))}</b><p>Wybiera ${size} os. na misję. ${s.remote ? 'Potem wszyscy głosują na skład w apce.' : 'Potem wszyscy głosują na skład na głos (kciuk w górę albo w dół).'}</p>
        ${s.seats.map((id) => `<button class="vote ${s.team.includes(id) ? 'sel' : ''}" ${lead ? `data-apick="${esc(id)}"` : 'disabled'}>${ava(id)}${esc(nameOf(id))}${s.team.includes(id) ? '<span class="v">w składzie</span>' : ''}</button>`).join('')}
        ${lead ? `<button class="btn red" id="asend" ${s.team.length === size ? '' : 'disabled'}>${s.remote ? 'Głosujemy nad tym składem' : 'Skład przyjęty, ruszamy'}</button>${s.remote ? `<p>Odrzucone składy z rzędu: ${s.rejects}/5</p>` : `<button class="btn ghost" id="areject">Skład odrzucony (${s.rejects}/5)</button>`}` : `<p>Odrzucone składy z rzędu: ${s.rejects}/5</p>`}</div>`;
    } else if (s.stage === 'vote') {
      const inGame = s.seats.includes(me);
      body = `<div class="card mid"><b>Kto idzie: ${s.team.map((i) => esc(nameOf(i))).join(', ')}</b><p>Zgadzasz się na ten skład? Głosy odsłonią się razem. Odrzucone z rzędu: ${s.rejects}/5.</p>
        ${inGame ? `<div class="row"><button class="btn ${s.myTeamVote === false ? 'red' : 'ghost'}" data-avote="0">${UI.icon('down')} Nie</button><button class="btn ${s.myTeamVote === true ? 'okb' : 'ghost'}" data-avote="1">${UI.icon('up')} Tak</button></div>` : ''}
        <p>Zagłosowało: ${s.voted.length}/${s.seats.length}</p>${waitFor(s.seats.filter((id) => !s.voted.includes(id)))}${lead ? '<button class="back" id="aback">Cofnij do wyboru składu</button>' : ''}</div>`;
    } else if (s.stage === 'quest') {
      const mine = s.team.includes(me);
      const evil = EVIL.includes(s.role);
      body = `<div class="card mid"><b>Misja: ${s.team.map((i) => esc(nameOf(i))).join(', ')}</b><p>Zagrane karty: ${s.played.length}/${s.team.length}</p>
        ${mine ? (s.myCard ? '<p>✔ Karta zagrana.</p>' : `<p>Wybierz po cichu.</p><div class="row"><button class="btn" data-acard="1">Pomagam</button><button class="btn ${evil ? 'red' : 'ghost'}" data-acard="0" ${evil ? '' : 'disabled'}>Sabotuję</button></div>`) : ''}
        ${lead ? '<button class="back" id="aback">Cofnij do wyboru składu</button>' : ''}</div>`;
    } else if (s.stage === 'assassin') {
      body = s.killer
        ? `<div class="card"><b>Kto jest Merlinem?</b>${s.seats.filter((id) => id !== me && !s.sees.includes(id)).map((id) => `<button class="vote" data-akill="${esc(id)}">${ava(id)}${esc(nameOf(id))}</button>`).join('')}</div>`
        : '<div class="card mid"><b>Trzy misje udane!</b><p>Źli mają ostatnią szansę: jeden z nich wskazuje Merlina.</p></div>';
    } else {
      body = `<div class="res"><h2>${s.winner === 'zli' ? 'Źli wygrywają!' : 'Dobrzy wygrywają!'}</h2><p>${esc(s.reason)}</p></div>`;
    }
    const roles = s.roles ? `<div class="card"><b>Role</b><ul class="players">${s.seats.map((id) => `<li><span class="pn">${esc(nameOf(id))}</span><span>${KNIGHT[s.roles[id]][0]} ${KNIGHT[s.roles[id]][1]}</span></li>`).join('')}</ul></div>` : '';
    return `${header()}
      <div class="card mid"><div class="track">${track}</div>
        ${s.lastVote && s.stage !== 'end' ? `<p>Głosowanie: skład <b>${s.lastVote.ok ? 'przyjęty' : 'odrzucony'}</b><br>Za: ${s.seats.filter((i) => s.lastVote.votes[i] === true).map((i) => esc(nameOf(i))).join(', ') || 'nikt'}<br>Przeciw: ${s.seats.filter((i) => s.lastVote.votes[i] === false).map((i) => esc(nameOf(i))).join(', ') || 'nikt'}</p>` : ''}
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
    const names = (t) => Object.keys(s.teams).filter((id) => s.teams[id] === t).map((id) => esc(nameOf(id)) + (s.caps[t] === id ? ' ★' : '')).join(', ') || 'nikt';
    const board = `<div class="agrid ${s.emoji ? 'pics' : ''}">${s.words.map((w, i) => {
      const cls = s.colors[i] ? 'open c-' + s.colors[i] : (s.key ? 'key k-' + s.key[i] : '');
      return `<button class="ag ${cls} ${gsel === i ? 'pick' : ''}" data-key="w${i}" ${can && !s.open[i] ? `data-gsel="${i}"` : ''}><span>${esc(w)}</span></button>`;
    }).join('')}</div>`;
    if (full && !s.giveClue) {
      const status = s.winner ? `<b class="t-${s.winner}">${TEAM[s.winner]} wygrywają!</b>` : `<b class="t-${s.turn}">Tura: ${TEAM[s.turn]}${clueTxt ? ` · ${clueTxt}` : ''}</b>`;
      return `<div class="fs board"><div class="fs-in">
        <div class="fs-bar">${status}<span><b class="t-r">${s.left.r}</b> : <b class="t-b">${s.left.b}</b></span>
          <span class="fs-act">${can && gsel >= 0 ? `<button class="fs-btn go" id="gopen">Odkryj: ${esc(s.words[gsel])}</button>` : ''}${can ? '<button class="fs-btn" id="gend">Koniec tury</button>' : ''}<button class="fs-btn" id="fsoff">${s.winner ? 'Dalej' : 'Drużyny'}</button></span></div>
        ${board}
      </div></div>`;
    }
    return `${header()}
      <button class="btn ghost" id="fson">${UI.icon('full')} Plansza na cały ekran</button>
      ${s.winner ? `<div class="res"><h2>${TEAM[s.winner]} wygrywają!</h2><p>${esc(s.reason)}</p></div>` : `<h2 class="t-${s.turn}">Tura: ${TEAM[s.turn]}</h2>`}
      <div class="card"><div class="t-r"><b>Czerwoni (${s.left.r}):</b> ${names('r')}</div><div class="t-b"><b>Niebiescy (${s.left.b}):</b> ${names('b')}</div>
        ${!s.started && !s.winner && myTeam ? `<div class="row"><button class="btn ghost" id="gteam">Zmień drużynę</button>${s.caps[myTeam] === me ? '' : '<button class="btn ghost" id="gcap">Zostań kapitanem</button>'}</div>` : ''}${s.canCap ? '<p>Wasz kapitan jest rozłączony. Kto go zastąpi, zobaczy klucz i nie będzie już zgadywać.</p><button class="btn ghost" id="gcap">Zastąp kapitana</button>' : ''}${s.exCap && !s.winner ? '<p>Znasz klucz, bo byłeś kapitanem, więc w tej partii już nie zgadujesz.</p>' : ''}</div>
      ${s.remote && !s.winner ? (s.giveClue ? `<div class="card"><div class="lbl">Twoja podpowiedź: jedno słowo</div><input id="clueword" maxlength="30" value="${esc(clueWord)}" autocomplete="off" spellcheck="false" enterkeyhint="send" placeholder="np. zwierzęta">
        <div class="lbl">Ile słów do niej pasuje?</div><div class="seg wrap ranks">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button data-cn="${n}" class="${clueN === n ? 'sel' : ''}">${n}</button>`).join('')}</div><button class="btn red" id="gclue">Wyślij podpowiedź</button></div>`
        : s.clue ? `<div class="card mid"><div class="lbl">Podpowiedź</div><div class="who">${clueTxt}</div><p>Możecie odkryć jeszcze: <b>${s.clue.left}</b></p></div>`
          : `<div class="note">Czekamy na podpowiedź kapitana: <b>${esc(nameOf(s.caps[s.turn]))}</b></div>`) : ''}
      ${board}
      ${s.clues.length ? `<div class="card"><b>Podpowiedzi</b>${s.clues.slice().reverse().map((c) => `<div class="t-${c.t}">${L.user(c.word, c.lang)}, ${c.n}</div>`).join('')}</div>` : ''}
      ${s.cap && !s.winner ? '<p class="mid">Jesteś kapitanem ★. Ramki pokazują kolory, czarna to zamachowiec. Nie pokazuj ekranu.</p>' : ''}
      ${can ? `<button class="btn red" id="gopen" ${gsel >= 0 ? '' : 'disabled'}>${gsel >= 0 ? 'Odkryj: ' + esc(s.words[gsel]) : 'Wybierz słowo'}</button><button class="btn ghost" id="gend">Kończymy zgadywanie</button>` : ''}
      ${showFooter(null)}`;
  }
  // długie słowa zmniejszają się same, krótkie zostają duże
  function fitWords() {
    for (const b of $app.querySelectorAll('.ag')) {
      const t = b.firstElementChild; if (!t) continue;
      t.style.fontSize = '';
      let px = parseFloat(getComputedStyle(t).fontSize);
      while (px > 8 && (t.scrollWidth > b.clientWidth - 4 || t.offsetHeight > b.clientHeight - 2)) t.style.fontSize = (px -= 1) + 'px';
    }
  }
  window.addEventListener('resize', fitWords);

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

  // ---------- duży ekran (/tv): plansza, zegar i wyniki; telefony są padami ----------
  function tvView() {
    if (!state) {
      return `<div class="tvjoin"><h1 class="logo">Gierki<br>imprezowe</h1><p class="sub">Duży ekran: wpisz kod pokoju.</p>${codeBox()}<button class="btn" id="tvgo">Pokaż</button></div>`;
    }
    const s = state.s; const g = state.settings.game;
    const scores = (pts) => { const rows = state.players.filter((p) => pts ? pts[p.id] !== undefined : true).map((p) => ({ p, n: pts ? pts[p.id] : p.score })).sort((a, b) => b.n - a.n); const max = Math.max(1, ...rows.map((r) => r.n)); return `<div class="card bars">${rows.map((r) => `<div class="bar" data-key="${esc(r.p.id)}">${UI.avatar(r.p)}<b>${esc(r.p.name)}</b><i><i style="width:${Math.round(100 * r.n / max)}%"></i></i><span>${r.n}</span></div>`).join('')}</div>`; };
    const head = `<div class="tvhead" style="${tint(g)}"><b>${esc(GAMES[g].name)}</b><span>${esc(state.code)}</span></div>`;
    if (state.phase === 'lobby') return `${head}<div class="tvcols"><div class="card mid">${UI.qr(joinLink(state.code))}<div class="code-big">${esc(state.code)}</div></div><div>${playersList({})}</div></div>`;
    let body = '';
    const time = secsLeft();
    if (s && s.kind === 'agenci') body = agentsBoard(s);
    else if (s && s.kind === 'kalambury') body = `<div class="card mid"><div class="who">${esc(nameOf(s.performerId))}</div>${s.cat ? `<p>${esc(s.cat)}</p>` : ''}${s.revealed ? `<div class="bigtime">${esc(s.word)}</div>` : `<div id="timer" class="bigtime">${time === null ? 60 : time}</div>`}</div>${s.draw && s.cat ? drawing(s, false) : ''}${scores(s.pts)}`;
    else if (s && s.kind === 'czarne') body = `<div class="card"><div class="riddle">${esc(s.riddle)}</div>${s.revealed ? `<p>${esc(s.solution)}</p>` : ''}</div>`;
    else if (s && s.kind === 'ranking') body = `<div class="card"><div class="who">${esc(nameOf(s.rankerId))}</div><p>${esc(s.title)}</p><ol class="order">${(s.revealed ? s.order : s.guess || s.items.map((x, i) => i)).map((i) => `<li data-key="i${i}"><span class="pn">${esc(s.items[i])}</span></li>`).join('')}</ol></div>`;
    else if (s && ROUNDS.includes(s.kind)) body = window.PartyUI.tv(cardsCtx()) + scores(s.pts);
    else body = `<div class="card mid"><div class="who">${state.phase === 'night' ? 'Noc' : state.phase === 'day' ? 'Dzień' : 'Gracie'}</div><p>Patrzcie w swoje telefony.</p></div>${scores(null)}`;
    return head + body;
  }
  const agentsBoard = (s) => `<div class="card mid"><b class="t-r">${s.left.r}</b> : <b class="t-b">${s.left.b}</b></div><div class="agrid ${s.emoji ? 'pics' : ''}">${s.words.map((w, i) => `<span class="ag ${s.colors[i] ? 'open c-' + s.colors[i] : ''}" data-key="w${i}"><span>${esc(w)}</span></span>`).join('')}</div>`;

  // ---------- render ----------
  let wasMine = false; let wasRunning = false; let wasView = ''; let wasScreen = ''; let guessed = 0; let lastStage = '';
  let prevSpots = null;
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
  // nowa partia: kurtyna w kolorze gry i 3, 2, 1
  const started = (prev) => prev && state.phase !== 'lobby' && state.round > prev.round;
  function before(prev) {
    if (TV) return;
    const s = state.s;
    // Tajni agenci: plansza od razu na cały ekran
    if (s && s.kind === 'agenci' && (!prev || !prev.s || prev.s.kind !== 'agenci' || prev.round !== state.round)) full = !s.winner;
  }
  function effects(prev) { // po każdym nowym stanie z serwera
    if (TV) return;
    const now = needsMe(); const run = running();
    const x = state.s; const px = prev && prev.s;
    const g = state.settings.game;
    if (started(prev)) {
      FX.curtain(GAMES[g].name, TINT[g] || '#5fd6a0', UI.icon(g), { count: g !== 'panstwa' && g !== 'wilkolak', done: () => { if (CARDS.includes(g)) FX.deal([...$app.querySelectorAll('.opp .av, .team .av')]); } });
    }
    if (wasRunning && !run && state.phase !== 'lobby' && (!x || x.over || x.winner)) { UI.confetti(); UI.finale(); }
    else if (now && !wasMine) UI.myTurn();
    const n = x && x.kind === 'czolko' && x.stage === 'go' ? x.words.length : 0;
    if (n > guessed) UI.ding(x.words[n - 1].ok);
    guessed = n;
    const stage = x ? x.kind + x.stage : '';
    if ((lastStage === 'czolkogo' && stage === 'czolkoreveal') || (lastStage === 'panstwaanswer' && stage === 'panstwacheck')) UI.buzzer();
    lastStage = stage;
    wasMine = now; wasRunning = run;
    // Kalambury: koniec czasu słychać u wszystkich
    if (x && px && x.kind === 'kalambury' && x.revealed && !px.revealed) { if (x.guessed) UI.good(); else if (px.leftMs !== undefined && px.leftMs - (Date.now() - stateAt) < 1500) UI.buzzer(); }
    stateAt = Date.now();
    if (prev && prev.phase !== state.phase && ['result', 'wlynch'].includes(state.phase)) { UI.drum(); setTimeout(() => UI.verdict(), 2200); }
    // Tajni agenci: dźwięk odkrytej karty
    if (x && px && x.kind === 'agenci' && px.kind === 'agenci') {
      const i = x.colors.findIndex((c, k) => c && !px.colors[k]);
      if (i >= 0) { const c = x.colors[i]; if (c === 'x') UI.doom(); else if (c === px.turn) UI.good(); else UI.bad(); }
    }
    // Okrągły Stół: karty misji odsłaniają się pojedynczo
    if (x && px && x.kind === 'stol' && px.kind === 'stol' && x.results.length > px.results.length) {
      const r = x.results[x.results.length - 1];
      FX.mission(px.team.length, r.fails, r.success);
    }
    // Wilkołak: noc, dzień i narrator na telefonie gospodarza
    const wolf = g === 'wilkolak' && state.w;
    if (wolf && prev && prev.phase !== state.phase) {
      if (state.phase === 'night') { FX.sky(true); if (isHost()) { UI.howl(); FX.say('Zapada noc. Sprawdźcie swoje role i wybierajcie.'); } }
      if (state.phase === 'day') { FX.sky(false); if (isHost()) FX.say(state.w.deaths.length ? 'Wstaje dzień. Tej nocy ktoś zginął.' : 'Wstaje dzień. Nikt nie zginął tej nocy.'); }
      if (state.phase === 'wvote' && isHost()) FX.say('Czas na głosowanie.');
      if (state.phase === 'wend' && isHost()) FX.say(state.w.winner === 'wilk' ? 'Wilkołaki wygrywają!' : 'Wioska wygrywa!');
    }
    UI.night(!!wolf && state.phase === 'night' && isHost());
    UI.wake(state.phase !== 'lobby');
  }
  let stateAt = Date.now();

  function busyNow() {
    if (rulesFor) return false;
    if (document.activeElement && document.activeElement.id === 'clueword' && state && state.s && state.s.giveClue) return true; // kapitan pisze
    if (FX.dragging() || drawingNow) return true; // palec coś przeciąga
    return window.PartyUI.busy(state); // trwa przeciąganie wskazówki albo pisanie
  }
  function render() {
    if (busyNow()) return;
    const view = rulesFor || (state ? state.phase + state.round : screen + joinOnly);
    const change = view !== wasView;
    wasView = view;
    if (change && $app.firstChild && document.startViewTransition && !FX.still()) {
      const vt = document.startViewTransition(paint);
      for (const step of [vt.ready, vt.finished]) step.catch(() => {}); // przerwane przejście to nie błąd
    }
    else {
      paint();
      if (change) { $app.classList.remove('enter'); void $app.offsetWidth; $app.classList.add('enter'); }
    }
  }
  function paint() {
    if (full && !(state && state.phase === 'show' && state.s && state.s.kind === 'agenci')) { full = false; leaveFullscreen(); }
    let html;
    if (rulesFor) html = rules();
    else if (TV) html = tvView();
    else if (state) html = { lobby, play, vote: votePhase, result: resultPhase, night: wNight, day: wDay, wvote: wVote, wlynch: wLynch, wend: wEnd, show: showPhase }[state.phase]();
    else html = { hub, join, deck, licznik: () => window.Licznik.view(pickedGame, { esc, mark: L.mark, icon: UI.icon, title: GAMES[pickedGame].name }), tysiac: () => window.Tysiac.view({ esc, mark: L.mark, icon: UI.icon }) }[screen]();
    const shown = rulesFor || (state ? state.settings.game : screen === 'tysiac' ? 'tysiac' : (screen === 'join' && !joinOnly) || screen === 'deck' || screen === 'licznik' ? pickedGame : '');
    document.body.style.setProperty('--c', shown ? TINT[shown] || '#5fd6a0' : '#bba6ff');
    document.body.classList.toggle('tv', TV);
    const czolko = state && state.phase === 'show' && state.s && state.s.kind === 'czolko' && state.s.stage !== 'reveal';
    if (!full && !czolko) leaveFullscreen();
    const cards = !rulesFor && !TV && state && state.phase === 'show' && state.s && CARDS.includes(state.s.kind);
    document.body.classList.toggle('myturn', !!(cards && !state.s.over && (state.s.kind === 'duren' ? state.s.legal.length > 0 : state.s.turnId === me)));
    // nowy etap zawsze zaczyna się od góry
    const scr = rulesFor || (state ? [state.phase, state.round, state.s && state.s.no, me].join() : screen + joinOnly);
    prevSpots = cards ? FX.spots($app) : null;
    FX.morph($app, L.html(html));
    if (scr !== wasScreen) { wasScreen = scr; window.scrollTo(0, 0); }
    if (rulesFor) document.getElementById('rulesbody').innerHTML = L.rules(rulesFor);
    bind();
    if (!rulesFor && !TV && !state && screen === 'tysiac') window.Tysiac.bind($app, { render, ask: FX.ask, back: () => { screen = 'hub'; render(); window.scrollTo(0, 0); } });
    if (!rulesFor && !TV && !state && screen === 'licznik') window.Licznik.bind($app, pickedGame, { render, ask: FX.ask, back: () => { screen = 'hub'; render(); window.scrollTo(0, 0); } });
    if (cards) { window.CardsUI.bind($app, cardsCtx()); FX.fly($app, prevSpots); }
    if (!rulesFor && !TV && state && state.phase === 'show' && state.s && ROUNDS.includes(state.s.kind)) window.PartyUI.bind($app, cardsCtx());
    guard();
    FX.countUp($app);
    fitWords();
  }

  // od razu po dotknięciu widać wybór, zanim odpowie serwer
  $app.addEventListener('click', (e) => {
    const b = e.target.closest('[data-vote],[data-wvote],[data-wact],[data-avote],[data-set],[data-v],[data-n]');
    if (!b || b.disabled) return;
    if (b.getAttribute('role') === 'switch') { const sw = b.querySelector('.sw'); if (sw) sw.classList.toggle('on'); return; }
    const cls = b.dataset.v !== undefined || (b.dataset.n !== undefined && b.parentNode.classList.contains('row')) ? 'pickd' : 'sel';
    for (const o of b.parentNode.children) o.classList.toggle(cls, o === b);
    if (b.parentNode.classList.contains('slide')) b.parentNode.style.setProperty('--i', [...b.parentNode.querySelectorAll('button')].indexOf(b));
  }, true);

  function bind() {
    const all = (q, fn) => $app.querySelectorAll(q).forEach((b) => fn(b));
    const on = (id, fn) => { const el = document.getElementById(id); if (el) el.onclick = fn; };
    const each = (attr, fn) => all('[data-' + attr + ']', (b) => { b.onclick = () => fn(b.dataset[attr], b); });
    all('[data-go]', (b) => { b.onclick = () => { screen = b.dataset.go; if (b.dataset.game) { pickedGame = b.dataset.game; joinOnly = false; } err = ''; render(); }; });
    each('rules', (g) => openRules(g));
    const setMode = (m) => { mode = m; try { if (m) sessionStorage.setItem('pa_mode', m); else sessionStorage.removeItem('pa_mode'); } catch (e) { /* tryb prywatny */ } render(); };
    each('mode', setMode);
    on('modeswap', () => setMode(mode === 'far' ? 'near' : 'far'));
    for (const id of ['rulesback', 'rulesback2']) on(id, closeRules);
    const lg = document.getElementById('lang');
    if (lg) lg.onchange = () => L.set(lg.value);
    on('havecode', () => { joinOnly = true; screen = 'join'; err = ''; render(); });
    each('many', (v, b) => { howMany = Number(v); render(); });
    bindJoin(on, each);
    on('menu', menu);
    on('share', () => { navigator.share({ title: L.text('Gierki imprezowe'), text: L.text('Dołącz do pokoju') + ' ' + state.code, url: joinLink(state.code) }).catch(() => {}); });
    on('copy', () => {
      if (navigator.clipboard) navigator.clipboard.writeText(joinLink(state.code)).catch(() => {});
      const b = document.getElementById('copy'); if (b) b.textContent = L.text('Skopiowano ✔');
    });
    on('change', picker);
    on('guest', addGuest);
    // jednym dotknięciem tylu botów, ile brakuje do tej gry, potem po jednym
    on('addbot', () => send({ t: 'addbot', n: Math.max(1, META[state.settings.game][0] - here().length, state.minPlayers - here().length) }));
    all('[data-swipe]', (n) => FX.swipeAway(n, async () => { if (await FX.ask('Usunąć z pokoju: ' + nameOf(n.dataset.swipe) + '?', { danger: true, ok: 'Usuń' })) send({ t: 'kick', id: n.dataset.swipe }); }));
    each('kick', (id) => send({ t: 'kick', id }));
    each('as', (id) => send({ t: 'as', id }));
    each('goon', (id) => send({ t: 'goon', id }));
    each('wait', (id) => { waited.add(id); render(); });
    // ustawienia lobby
    each('set', (k, b) => send({ t: 'settings', [k]: JSON.parse(b.dataset.val) }));
    each('open', (k) => { window.Lobby.toggle(k); render(); });
    each('delcat', (i) => send({ t: 'settings', panstwaCats: state.settings.panstwaCats.filter((_, k) => k !== Number(i)) }));
    const nc = document.getElementById('newcat');
    if (nc) {
      const add = () => { const v = nc.value.trim(); if (!v) return FX.shake(nc); nc.value = ''; nc.blur(); send({ t: 'settings', panstwaCats: [...state.settings.panstwaCats, v] }); };
      on('addcat', add); nc.onkeydown = (e) => { if (e.key === 'Enter') add(); };
    }
    on('start', async () => {
      const g = state.settings.game; const n = here().length;
      if (n < META[g][0] && !await FX.ask(`Jest was ${n}, ta gra działa od ${META[g][0]}. Zacząć mimo to?`, { ok: 'Zacznij' })) return;
      send({ t: 'start' });
    });
    on('next', () => send({ t: 'next' }));
    on('tolobby', toLobby);
    for (const t of ['ready', 'wready', 'sreveal', 'rconfirm', 'wforce', 'wnext', 'nextspeak', 'forcevote']) on(t, () => send({ t }));
    on('snext', async () => {
      const s = state.s;
      const who = s.performerId || s.rankerId || s.holderId;
      if (!s.revealed && ['kalambury', 'ranking', 'czarne'].includes(s.kind) && !await FX.ask('Pominąć turę: ' + nameOf(who) + '?', { ok: 'Pomiń' })) return;
      send({ t: 'snext' });
    });
    each('rate', (v) => send({ t: 'rate', ok: v === '1' }));
    each('iguess', (v) => send({ t: 'iguess', ok: v === '1' }));
    on('sknow', async () => { if (await FX.ask('Wylosować inną zagadkę?')) send({ t: 'sknow' }); });
    const move = (list, i, j) => { const o = list.slice(); o.splice(j, 0, o.splice(i, 1)[0]); return o; };
    each('rmove', (v) => {
      const [i, d] = v.split(':').map(Number); const o = state.s.order;
      if (i + d >= 0 && i + d < o.length) send({ t: 'rorder', order: move(o, i, i + d) });
    });
    each('rgmove', (v) => { const [x, d] = v.split(':').map(Number); send({ t: 'rgmove', x, d }); });
    all('[data-sort]', (ol) => FX.sortable(ol, (from, to) => {
      const t = ol.dataset.sort; const cur = t === 'rorder' ? state.s.order : state.s.guess;
      if (from !== to) { const o = move(cur, from, to); if (t === 'rorder') state.s.order = o; else state.s.guess = o; send({ t, order: o }); }
      render();
    }));
    each('apick', (id) => send({ t: 'apick', id }));
    each('akill', async (id) => { if (await FX.ask('Na pewno? To rozstrzyga grę.', { danger: true })) send({ t: 'akill', id }); });
    each('acard', (v) => send({ t: 'acard', ok: v === '1' }));
    each('avote', (v) => send({ t: 'avote', ok: v === '1' }));
    each('gsel', (i) => { gsel = Number(i); render(); });
    on('gopen', () => { if (gsel >= 0) send({ t: 'gopen', i: gsel }); gsel = -1; });
    on('fson', () => { full = true; render(); goFullscreen(false); });
    on('fsoff', () => { full = false; leaveFullscreen(); render(); });
    for (const t of ['asend', 'areject', 'aback', 'gend', 'gteam', 'gcap']) on(t, async () => { if (t === 'gcap' && state.s.canCap && !await FX.ask('Zastąpić kapitana? Zobaczysz klucz.')) return; send({ t }); });
    each('cn', (v) => { clueN = Number(v); if (document.activeElement) document.activeElement.blur(); render(); });
    const cw = document.getElementById('clueword');
    if (cw) {
      const go = () => { clueWord = cw.value; cw.blur(); if (!clueWord.trim()) return FX.toast('Wpisz jedno słowo.'); send({ t: 'gclue', word: clueWord, n: clueN }); };
      cw.oninput = () => { clueWord = cw.value; };
      cw.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } };
      on('gclue', go);
    }
    each('kguess', (id) => send({ t: 'kguess', id }));
    each('kpick', (i) => { revealed = true; send({ t: 'kpick', i: Number(i) }); });
    bindDraw();
    on('wskip', async () => { if (await FX.ask('Przejść dalej bez czekania na resztę?')) send({ t: 'wskip' }); });
    on('endvote', async () => { if (await FX.ask('Zakończyć głosowanie bez reszty głosów?')) send({ t: 'endvote' }); });
    on('secret', () => { revealed = !revealed; render(); });
    each('imp', (v) => send({ t: 'settings', impostors: v === 'auto' ? 'auto' : Number(v) }));
    each('wact', (target) => send({ t: 'wact', target }));
    each('wvote', (target) => send({ t: 'wvote', target }));
    each('vote', (target) => send({ t: 'vote', target }));
  }

  function bindJoin(on, each) {
    const name = document.getElementById('name');
    const code = document.getElementById('code');
    const saveName = () => { nameDraft = nameDraft.trim(); if (nameDraft) LS.set('pa_name', nameDraft); return nameDraft; };
    const me_ = () => ({ av: UI.mine.av, col: UI.mine.col, lang: L.lang() });
    const doJoin = () => {
      if (!saveName()) { joinOnly = true; screen = 'join'; return fault('Wpisz imię.'); }
      if (codeDraft.length !== 4) return fault('Kod ma 4 litery.');
      LS.set('pa_lastcode', codeDraft); send({ t: 'join', name: nameDraft, code: codeDraft, ...me_() });
    };
    const doCreate = () => {
      if (!saveName()) return fault('Wpisz imię.');
      pendingGameOnCreate = pickedGame;
      let bad = []; try { bad = JSON.parse(LS.get('pa_bad')) || []; } catch (e) { /* brak */ }
      send({ t: 'create', name: nameDraft, ...me_(), bad });
    };
    const tvGo = () => { tvCode = codeDraft; if (tvCode.length === 4) send({ t: 'tv', code: tvCode }); };
    on('join', doJoin); on('create', doCreate); on('tvgo', tvGo);
    if (name) {
      name.oninput = () => { nameDraft = name.value; };
      name.onkeydown = (e) => { if (e.key !== 'Enter') return; e.preventDefault(); if (!joinOnly) doCreate(); else if (codeDraft.length === 4) doJoin(); else if (code) code.focus(); };
    }
    if (code) {
      code.oninput = () => {
        const full_ = codeDraft.length === 4;
        codeDraft = code.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
        code.value = codeDraft;
        code.parentNode.querySelectorAll('i').forEach((i, k) => { i.textContent = codeDraft[k] || ''; i.classList.toggle('cur', k === Math.min(3, codeDraft.length)); });
        // po czwartej literze dołącza samo, jeśli jest imię
        if (!full_ && codeDraft.length === 4) { code.blur(); if (TV) tvGo(); else if (nameDraft.trim()) doJoin(); }
      };
      code.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); if (TV) tvGo(); else doJoin(); } };
    }
    const set = (k, v) => { UI.setMine(k, v); render(); };
    each('av', (v) => set('av', Number(v)));
    each('col', (v) => set('col', Number(v)));
    on('dice', () => { UI.setMine('col', Math.floor(Math.random() * UI.COL.length)); set('av', Math.floor(Math.random() * UI.AV.length)); });
    const av = document.getElementById('avbtn');
    if (av) FX.longPress(av, () => {
      const sh = FX.sheet(`<div class="avgrid">${UI.AV.map((e, i) => `<button data-pickav="${i}" class="${UI.mine.av === i ? 'sel' : ''}">${UI.face(i)}</button>`).join('')}</div>`);
      sh.el.onclick = (e) => { const b = e.target.closest('[data-pickav]'); if (b) { set('av', Number(b.dataset.pickav)); sh.close(); } };
    }, () => FX.toast('Przytrzymaj, żeby zobaczyć wszystkie postacie.'));
  }

  // wejscie z linku ?kod=XXXX od razu na ekran dolaczania
  if (new URL(location.href).searchParams.get('kod')) { screen = 'join'; joinOnly = true; }
  // zegary: co chwilę odświeżamy same cyfry, a cały ekran tylko przy zmianie etapu
  let kalOver = true; let wasThinking = false; let wasCounting = false;
  setInterval(() => {
    if (!state) return;
    const el = document.getElementById('timer');
    const left = secsLeft();
    if (el && left !== null) {
      el.textContent = left > 0 ? String(left) : L.text('Czas!');
      el.classList.toggle('hot', left <= 10);
      if (left > 0 && left <= 5 && el.dataset.last !== String(left)) { el.dataset.last = String(left); UI.blip(false); }
      kalOver = !left;
    } else kalOver = true;
    if (TV) return;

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
    const s = state.s;
    const counting = !!s && ms !== null && ((s.kind === 'czolko' && ms > s.time) || (s.kind === 'panstwa' && ms > 120000));
    if (wasCounting && !counting && ms !== null) render();
    wasCounting = counting;
  }, 200);
  applySize();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  L.ready.catch(() => {}).then(() => { render(); offline(true); connect(); });
})();

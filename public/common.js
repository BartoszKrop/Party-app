'use strict';
// Wspólny stan strony i klocki, z których składają się widoki: window.App (w widokach skrót A).
// app.js ustawia pola i woła widoki; widoki z public/views/ czytają A.state i rysują.
// Widok gry: window.VIEWS.<group> = { html(x), bind($app, x), todo?(s, me), busy?() }, gdzie x = A.ctx().
(function () {
  const L = window.I18N; const UI = window.UI;
  const { GAMES } = window.Games;
  const $app = document.getElementById('app');
  window.VIEWS = {};
  const A = window.App = {
    state: null,      // ostatni stan pokoju z serwera, w moim języku
    me: null,         // moje id
    revealed: false,  // czy moja tajna karta jest odkryta
    flipAt: 0,        // kiedy dotknięto karty: obrót tylko wtedy, nie przy każdym odświeżeniu
    err: '',          // błąd do pokazania w formularzu
    timerBase: null,  // Kalambury: kiedy ruszył zegar
    endsAt: null,     // Czółko, Państwa-miasta: kiedy kończy się etap
    holdEnd: 0,       // Oszust: koniec czasu na sprawdzenie, zanim ktoś dołoży karty
    thinkEnd: 0,      // Wilkołak: koniec czasu na zastanowienie
    send() {}, render() {}, // podstawia app.js
  };

  // ---------- drobiazgi ----------
  const LS = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } },
  };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const icon = UI.icon;
  const isCard = (g) => GAMES[g].group === 'cards';
  const people = (g) => GAMES[g].min + (GAMES[g].max >= 16 ? '+' : '–' + GAMES[g].max);
  const metaLine = (g) => `<span class="meta">${icon('people')}${people(g)}${icon('clock')}${GAMES[g].time} min</span>`;
  // każda gra ma swój kolor: kafelek, nagłówek, zakryta karta
  const tint = (g) => GAMES[g].tint || '#5fd6a0';
  const rulesBtn = (g) => `<button class="btn ghost" data-rules="${g}">Jak grać? Pełne zasady</button>`;
  // podpinanie przycisków po narysowaniu ekranu: po id albo po atrybucie data-…
  const on = (id, fn) => { const el = document.getElementById(id); if (el) el.addEventListener('click', fn); };
  const each = (attr, fn) => $app.querySelectorAll('[data-' + attr + ']').forEach((b) => b.addEventListener('click', () => fn(b.dataset[attr], b)));
  function toast(msg) {
    const old = document.querySelector('.toast'); if (old) old.remove();
    const el = document.createElement('div');
    el.className = 'toast'; el.textContent = L.text(msg); el.setAttribute('role', 'alert');
    document.body.appendChild(el); setTimeout(() => el.remove(), 3500);
  }

  // ---------- gracze i nagłówek ----------
  const isHost = () => A.state && A.state.hostId === A.me;
  const ava = (id) => UI.avatar(A.state.players.find((x) => x.id === id));
  const nameOf = (id) => { const p = A.state.players.find((x) => x.id === id); return p ? p.name : '?'; };

  // trwa partia, której szkoda byłoby przypadkiem skasować
  function running() {
    if (A.state && A.state.phase === 'result' && A.state.result && A.state.result.pending) return true;
    if (!A.state || ['lobby', 'result', 'wend'].includes(A.state.phase)) return false;
    const x = A.state.s;
    return !(x && A.state.phase === 'show' && (x.over || x.winner || x.revealed));
  }
  function header() {
    const g = A.state.settings.game;
    const b = (id, ic, label, extra) => `<button class="hb" ${id ? `id="${id}"` : ''} ${extra || ''} aria-label="${label}" title="${label}">${icon(ic)}</button>`;
    return `<div class="hd"><div class="ht"><b>${esc(GAMES[g].name)}</b><small>${esc(A.state.code)}${A.state.round ? ' · runda ' + A.state.round : ''}</small></div>${isHost() && A.state.phase !== 'lobby' ? b('hlobby', 'home', 'Lobby') : ''}${b('', 'book', 'Zasady', `data-rules="${g}"`)}${b('sound', UI.soundOn() ? 'bell' : 'mute', UI.soundOn() ? 'Wyłącz dźwięk' : 'Włącz dźwięk')}${b('leave', 'exit', 'Wyjdź')}</div>${A.state.watching ? '<div class="note">👀 Oglądasz tę partię. Zagrasz od następnej.</div>' : ''}${(A.state.knocks || []).map((k) => `<div class="card"><b>${esc(k.name)} chce wrócić do gry</b><p>Z innego telefonu albo przeglądarki. Zobaczy karty tego gracza, więc sprawdź, czy to na pewno ta osoba.</p><div class="row"><button class="btn ghost" data-knock="${esc(k.id)}:0">Nie</button><button class="btn" data-knock="${esc(k.id)}:1">Wpuść</button></div></div>`).join('')}`;
  }

  // wyniki z całego wieczoru
  function evening() {
    const list = A.state.players.filter((p) => p.score || p.fails);
    if (!list.length) return '';
    const all = A.state.players.slice().sort((x, y) => y.score - x.score || x.fails - y.fails);
    return `<div class="card"><b>Wyniki wieczoru</b><ol class="board">${all.map((p) => `<li>${UI.avatar(p)}<span class="pn">${esc(p.name)}</span>${p.fails ? `<span class="fl">💀 ${p.fails}</span>` : ''}<span class="sc">${p.score} pkt</span></li>`).join('')}</ol></div>`;
  }

  function playersList(opts) {
    opts = opts || {};
    return '<ul class="players">' + A.state.players.map((p) => `
      <li class="${p.connected ? '' : 'away'}">${UI.avatar(p)}
        <span class="pn">${esc(p.name)}${p.id === A.me ? ' <small>(ty)</small>' : ''}${p.id === A.state.hostId ? ' <small>👑</small>' : ''}${p.connected ? '' : ' <small>rozłączony</small>'}${opts.roles && p.imp ? '<span class="pill">IMPOSTOR</span>' : ''}</span>
        ${opts.ready && p.ready ? '<span style="color:var(--ok)">✔ gotowy</span>' : ''}
        ${opts.voted && p.voted ? '<span style="color:var(--ok)">✔ zagłosował</span>' : ''}
        ${p.fails ? '<span class="fl">💀 ' + p.fails + '</span>' : ''}${p.score ? '<span class="sc">' + p.score + ' pkt</span>' : ''}
        ${opts.kick && p.id !== A.me ? `<button class="back" data-kick="${esc(p.id)}">✕</button>` : ''}
      </li>`).join('') + '</ul>';
  }

  // ---------- zakryta karta ----------
  const flipCls = () => (Date.now() - A.flipAt < 60 ? 'flip' : '');
  function secretBox(label, html) {
    if (!A.revealed) return `<div class="secret shut ${flipCls()}" id="secret"><div class="lab">${esc(label)}</div><div class="hid">Dotknij, żeby zobaczyć<br><small>Upewnij się, że nikt nie patrzy</small></div></div>`;
    return `<div class="secret ${flipCls()}" id="secret"><div class="lab">${esc(label)}</div>${html}<div class="lab" style="margin-top:6px">Dotknij, żeby ukryć</div></div>`;
  }

  // przyciski pod grą z room.s; activeId = kto prowadzi rundę
  function footer(activeId) {
    // w grach z przebiegiem nowa gra dopiero po końcu, żeby nie skasować jej przypadkiem
    const { s } = A.state;
    const long = GAMES[s.kind].group !== 'narrator' || (s.kind === 'kalambury' && s.over);
    const can = (isHost() || A.me === activeId) && (!long || s.winner || s.over);
    const done = long && (s.winner || s.over);
    return `${done ? evening() : ''}${can ? `<button class="btn ${long ? 'red' : 'ghost'}" id="snext">${long ? 'Jeszcze raz' : 'Dalej: następna runda'}</button>` : ''}${isHost() ? '<button class="back" id="tolobby">Wróć do lobby</button>' : ''}`;
  }

  // ---------- pełny ekran ----------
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

  // ---------- to, co dostaje widok ----------
  // s i me to stan z chwili rysowania; w obsłudze kliknięć lepiej brać świeże A.state
  function ctx() {
    const { state, me } = A; const player = (id) => state.players.find((p) => p.id === id);
    return {
      s: state.s, me, round: state.code + state.round, isHost: isHost(), tr: state.tr,
      esc, nameOf, ava, emoji: (id) => UI.AV[(player(id) || {}).av || 0], langOf: (id) => (player(id) || {}).lang,
      live: state.players.filter((p) => p.connected).map((p) => p.id), // kto jest połączony
      left: () => (A.endsAt === null ? null : A.endsAt - Date.now()), // ile ms do końca etapu
      holding: () => Math.max(0, Math.ceil((A.holdEnd - Date.now()) / 1000)), // Oszust: ile s na sprawdzenie
      send: A.send, rerender: () => A.render(), goFullscreen, leaveFullscreen,
    };
  }

  Object.assign(A, { LS, esc, confirm: L.ask, isCard, people, metaLine, tint, rulesBtn, on, each, toast, isHost, ava, nameOf, running, header, evening, playersList,
    flipCls, secretBox, footer, goFullscreen, leaveFullscreen, ctx });
})();

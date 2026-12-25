'use strict';
// Widok Tajnych agentów, także plansza na cały ekran i podpowiedź zdalna. Serwer: games/agents.js.
(function () {
  const A = window.App;
  const { esc, nameOf, header, footer, on, each, goFullscreen, leaveFullscreen } = A;
  const L = window.I18N;

  let gsel = -1; let clueWord = ''; let clueN = 2;
  let full = false; // plansza na cały ekran
  function agentsView(s) {
    const TEAM = { r: 'Czerwoni', b: 'Niebiescy' };
    const myTeam = s.teams[A.me];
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
        ${!s.started && !s.winner && myTeam ? `<div class="row"><button class="btn ghost" id="gteam">Zmień drużynę</button>${s.caps[myTeam] === A.me ? '' : '<button class="btn ghost" id="gcap">Zostań kapitanem</button>'}</div>` : ''}${s.canCap ? '<p>Wasz kapitan jest rozłączony. Kto go zastąpi, zobaczy klucz i nie będzie już zgadywać.</p><button class="btn ghost" id="gcap">Zastąp kapitana</button>' : ''}${s.exCap && !s.winner ? '<p>Znasz klucz, bo byłeś kapitanem, więc w tej partii już nie zgadujesz.</p>' : ''}</div>
      ${s.remote && !s.winner ? (s.giveClue ? `<div class="card"><div class="lbl">Twoja podpowiedź: jedno słowo</div><input id="clueword" maxlength="30" value="${esc(clueWord)}" autocomplete="off" spellcheck="false" enterkeyhint="send" placeholder="np. zwierzęta">
        <div class="lbl">Ile słów do niej pasuje?</div><div class="seg wrap ranks">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button data-cn="${n}" class="${clueN === n ? 'sel' : ''}">${n}</button>`).join('')}</div><button class="btn red" id="gclue">Wyślij podpowiedź</button></div>`
        : s.clue ? `<div class="card" style="text-align:center"><div class="lbl">Podpowiedź</div><div class="big" style="font-size:28px;font-weight:800">${clueTxt}</div><p>Możecie odkryć jeszcze: <b>${s.clue.left}</b></p></div>`
          : `<div class="note">Czekamy na podpowiedź kapitana: <b>${esc(nameOf(s.caps[s.turn]))}</b></div>`) : ''}
      <div class="agrid">${board}</div>
      ${s.clues.length ? `<div class="card"><b>Podpowiedzi</b>${s.clues.slice().reverse().map((c) => `<div class="t-${c.t}">${L.user(c.word, c.lang)}, ${c.n}</div>`).join('')}</div>` : ''}
      ${s.cap && !s.winner ? '<p style="text-align:center">Jesteś kapitanem ⭐. Ramki pokazują kolory, ⬛ to zamachowiec. Nie pokazuj ekranu.</p>' : ''}
      ${can ? `<button class="btn red" id="gopen" ${gsel >= 0 ? '' : 'disabled'}>${gsel >= 0 ? 'Odkryj: ' + esc(s.words[gsel]) : 'Wybierz słowo'}</button><button class="btn ghost" id="gend">Kończymy zgadywanie</button>` : ''}
      ${footer(null)}`;
  }

  const html = ({ s }) => agentsView(s);
  function bind() {
    each('gsel', (i) => { gsel = Number(i); A.render(); });
    on('gopen', () => { if (gsel >= 0) A.send({ t: 'gopen', i: gsel }); gsel = -1; });
    for (const t of ['gend', 'gteam']) on(t, () => A.send({ t }));
    on('gcap', () => { if (A.state.s.canCap && !A.confirm('Zastąpić kapitana? Zobaczysz klucz.')) return; A.send({ t: 'gcap' }); });
    on('fson', () => { full = true; A.render(); goFullscreen(false); });
    on('fsoff', () => { full = false; leaveFullscreen(); A.render(); });
    each('cn', (v) => { clueN = Number(v); if (document.activeElement) document.activeElement.blur(); A.render(); });
    const cw = document.getElementById('clueword');
    if (!cw) return;
    const go = () => { clueWord = cw.value; cw.blur(); if (!clueWord.trim()) return A.toast('Wpisz jedno słowo.'); A.send({ t: 'gclue', word: clueWord, n: clueN }); };
    cw.addEventListener('input', () => { clueWord = cw.value; });
    cw.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
    on('gclue', go);
  }
  const todo = (s) => s.giveClue || (s.can && !s.cap);
  // kapitan pisze podpowiedź: nie odświeżaj ekranu
  const busy = () => !!(document.activeElement && document.activeElement.id === 'clueword' && A.state && A.state.s && A.state.s.giveClue);
  // plansza na cały ekran: czy włączona i wyłączenie po wyjściu z gry
  const isFull = () => full;
  const closeFull = () => { full = false; };

  window.VIEWS.agents = { html, bind, todo, busy, isFull, closeFull };
})();

'use strict';
// Lobby pokoju: zaproszenie, gracze, wybór gry i jej ustawienia, Start.
(function () {
  const A = window.App; const UI = window.UI;
  const { esc, nameOf, isHost, header, playersList, evening, isCard, metaLine, tint, rulesBtn, on, each } = A;
  const { GAMES, PLAYABLE, SHOW } = window.Games; const L = window.I18N;

  // przełącznik: tytuł, atrybut data-…, [[wartość, napis]], wybrana wartość
  const seg = (label, attr, list, now) => `<div class="lbl">${label}</div><div class="seg">${list.map(([v, n]) => `<button data-${attr}="${v}" class="${now === v ? 'sel' : ''}">${n}</button>`).join('')}</div>`;
  const yesNo = (label, attr, now) => seg(label, attr, [['1', 'Tak'], ['0', 'Nie']], now ? '1' : '0');
  // ustawienia wybranej gry; każde trzeba też dopuścić w SETTINGS w server.js
  function options(s) {
    const g = s.game;
    if (SHOW.includes(g)) {
      return `<p>${esc(GAMES[g].desc)}</p>${g === 'stol' ? yesNo('Parsifal i Morgana', 'perc', s.percival)
        : g === 'milion' ? seg('Karty', 'mode', [['mix', 'Mieszane'], ['milion', 'Milion'], ['dycha', '10/10']], s.milionMode)
          : g === 'czolko' && !s.remote ? seg('Gdzie widać hasło?', 'cmode', [['czolo', 'Na telefonie przy czole'], ['reszta', 'Tylko u reszty']], s.czolkoMode)
            : g === 'panstwa' ? seg('Kategorie', 'pmode', [['klasyk', 'Klasyczne'], ['impreza', 'Imprezowe']], s.panstwaMode) : ''}`;
    }
    const wolf = g === 'wilkolak';
    const now = s.impostors === 'auto' ? 'auto (' + A.state.impostorsNow + ')' : s.impostors;
    return seg(`Liczba ${wolf ? 'wilkołaków' : 'impostorów'}: ${esc(now)}`, 'imp', [['auto', 'Auto'], [1, 1], [2, 2], [3, 3]], s.impostors)
      + (wolf ? yesNo('Widząca', 'seer', s.seer) + yesNo('Lekarz (od 6 graczy)', 'doc', s.doctor) : '')
      + (g === 'pytania' ? yesNo('Czy impostor wie, że jest impostorem?', 'knows', s.impostorKnows) : '');
  }
  function sizeNote(g) {
    const n = A.state.players.filter((p) => p.connected).length;
    const [lo, hi] = [GAMES[g].min, GAMES[g].max];
    return `<p>${metaLine(g)}</p>${n < lo ? `<p class="warnp">Jest was ${n}, ta gra działa najlepiej od ${lo} osób.</p>` : n > hi ? `<p class="warnp">Jest was ${n}, a ta gra jest dla najwyżej ${hi} osób.</p>` : ''}`;
  }
  function lobby() {
    const s = A.state.settings;
    const link = location.origin + '/?kod=' + A.state.code;
    const host = isHost();
    return `
      ${header()}
      <div class="card invite">${UI.qr(link)}
        <div><div class="lbl">Kod pokoju</div><div class="code-big">${esc(A.state.code)}</div>
        ${navigator.share ? '<button class="btn ghost" id="share">Wyślij link</button>' : '<button class="btn ghost" id="copy">Skopiuj link</button>'}</div>
      </div>
      <div class="card"><b>Gracze (${A.state.players.filter((p) => p.connected).length})</b>${playersList({ kick: host })}</div>
      ${host ? `
      <div class="card">
        <div class="lbl">Jak gracie?</div>
        <div class="seg"><button data-remote="0" class="${s.remote ? '' : 'sel'}">Obok siebie</button><button data-remote="1" class="${s.remote ? 'sel' : ''}">Zdalnie</button></div>
        <p>${s.remote ? `Zadzwońcie do siebie (rozmowa grupowa), a każdy gra u siebie. ${GAMES[s.game].remote || 'Ta gra działa tak samo, rozmawiacie przez telefon.'}` : 'Siedzicie razem i mówicie na głos.'}</p>
        ${[['Gry imprezowe', PLAYABLE.filter((g) => !isCard(g))], ['Karciane', PLAYABLE.filter(isCard)]].map(([label, list]) => `<div class="lbl">${label}</div>
        <div class="pickg ${label === 'Karciane' ? 'c-card' : 'c-party'}">
          ${list.map((g) => `<button data-game="${g}" style="--c:${tint(g)}" class="${s.game === g ? 'sel' : ''}">${UI.icon(g)}${esc(GAMES[g].short)}</button>`).join('')}
        </div>`).join('')}
        ${options(s)}
        ${sizeNote(s.game)}${rulesBtn(s.game)}
      </div>
      <div class="dock"><div class="err">${esc(A.err)}</div>
        <button class="btn red" id="start" ${A.state.players.filter((p) => p.connected).length < A.state.minPlayers ? 'disabled' : ''}>Start: ${esc(GAMES[s.game].name)}</button>
        ${A.state.players.filter((p) => p.connected).length < A.state.minPlayers ? `<p>Potrzeba min. ${A.state.minPlayers} graczy.</p>` : ''}
      </div>` : `<p style="text-align:center">Czekamy, aż ${esc(nameOf(A.state.hostId))} zacznie grę…</p>${s.remote ? '<p style="text-align:center">Gracie zdalnie: połączcie się rozmową grupową.</p>' : ''}`}${evening()}`;
  }

  function bind() {
    const set = (o) => A.send({ t: 'settings', ...o });
    each('game', (game) => set({ game }));
    each('remote', (v) => set({ remote: v === '1' }));
    each('imp', (v) => set({ impostors: v === 'auto' ? 'auto' : Number(v) }));
    each('knows', (v) => set({ impostorKnows: v === '1' }));
    each('seer', (v) => set({ seer: v === '1' }));
    each('doc', (v) => set({ doctor: v === '1' }));
    each('perc', (v) => set({ percival: v === '1' }));
    each('mode', (v) => set({ milionMode: v }));
    each('cmode', (v) => set({ czolkoMode: v }));
    each('pmode', (v) => set({ panstwaMode: v }));
    each('kick', (id) => A.send({ t: 'kick', id }));
    on('start', () => A.send({ t: 'start' }));
    on('share', () => { navigator.share({ title: L.text('Gierki imprezowe'), text: L.text('Dołącz do pokoju') + ' ' + A.state.code, url: location.origin + '/?kod=' + A.state.code }).catch(() => {}); });
    on('copy', () => {
      const link = location.origin + '/?kod=' + A.state.code;
      if (navigator.clipboard) navigator.clipboard.writeText(link).catch(() => {});
      const b = document.getElementById('copy'); if (b) b.textContent = L.text('Skopiowano ✔');
    });
  }

  window.VIEWS.lobby = { html: lobby, bind };
})();

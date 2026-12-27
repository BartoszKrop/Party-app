'use strict';
// Lobby: ustawienia opisane tabelą (z niej robią się wiersze), lista graczy w kółku i wybór gry z dołu.
(function () {
  const yesNo = (k, label, show, note) => ({ k, label, show, note, type: 'switch' });
  const pick = (k, label, opts, show, note) => ({ k, label, opts, show, note, type: 'seg' });
  const is = (...games) => (s) => games.includes(s.game);
  // Jedno miejsce na wszystkie opcje gier: nowa opcja to jeden wpis.
  const SETTINGS = [
    { k: 'remote', label: 'Jak gracie?', type: 'seg', opts: [[false, 'Obok siebie'], [true, 'Zdalnie']] },
    pick('impostors', 'Liczba impostorów', [['auto', 'Auto'], [1, '1'], [2, '2'], [3, '3']], is('pytania', 'slowa')),
    pick('impostors', 'Liczba wilkołaków', [['auto', 'Auto'], [1, '1'], [2, '2'], [3, '3']], is('wilkolak')),
    yesNo('impostorKnows', 'Impostor wie, że jest impostorem', is('pytania')),
    yesNo('seer', 'Widząca', is('wilkolak')),
    yesNo('doctor', 'Lekarz (od 6 graczy)', is('wilkolak')),
    yesNo('percival', 'Parsifal i Morgana', is('stol')),
    yesNo('mordred', 'Mordred (Merlin go nie widzi)', is('stol')),
    yesNo('oberon', 'Oberon (nie zna swoich)', is('stol')),
    pick('agentsMode', 'Plansza', [['words', 'Słowa'], ['emoji', 'Obrazki']], is('agenci')),
    yesNo('kalDraw', 'Rysowanie na telefonie', (s) => s.game === 'kalambury' && s.remote),
    pick('falaMode', 'Tryb', [['solo', 'Każdy sobie'], ['teams', 'Drużyny']], is('fala'), (s, n) => (s.falaMode === 'teams' && n < 4 ? 'Drużyny grają od 4 osób.' : '')),
    pick('milionMode', 'Karty', [['mix', 'Mieszane'], ['milion', 'Milion'], ['dycha', '10/10']], is('milion')),
    pick('czolkoCat', 'Kategoria', null, is('czolko')),
    pick('czolkoTime', 'Czas rundy', [[30, '30 s'], [60, '60 s'], [90, '90 s']], is('czolko')),
    pick('level', 'Trudność haseł', [[0, 'Każda'], [1, 'Łatwe'], [2, 'Średnie'], [3, 'Trudne']], is('czolko')),
    pick('czolkoMode', 'Gdzie widać hasło?', [['czolo', 'Przy czole'], ['reszta', 'U reszty']], (s) => s.game === 'czolko' && !s.remote),
    pick('panstwaMode', 'Kategorie', [['klasyk', 'Klasyczne'], ['impreza', 'Imprezowe']], is('panstwa')),
    pick('panstwaRounds', 'Liczba rund', [[3, '3'], [5, '5'], [8, '8']], is('panstwa')),
    { k: 'panstwaCats', label: 'Własne kategorie', type: 'list', show: is('panstwa') },
    pick('nutaMode', 'Pytania', [['mix', 'Mieszane'], ['lata', 'O rok'], ['kto', 'Kto i co'], ['bingo', 'Bingo']], is('nuta'), (s) => (s.nutaMode === 'bingo' ? 'Bingo jak w Hitsterze: koło losuje kolor pytania, a za dobrą odpowiedź zakreślasz pole na swojej planszy 5×5. Wygrywa pierwsza linia.' : '')),
    pick('nutaPool', 'Piosenki', [['mix', 'Wszystkie'], ['swiat', 'Zagraniczne'], ['pl', 'Polskie'], ['bajki', 'Bajki'], ['seriale', 'Seriale'], ['tiktok', 'TikTok']], is('nuta')),
    pick('nutaEra', 'Lata', [['mix', 'Każde'], ['stare', 'do ’89'], ['srednie', '90–09'], ['nowe', 'od 2010']], is('nuta')),
    pick('nutaStyle', 'Styl', [['mix', 'Każdy'], ['rock', 'Rock'], ['taniec', 'Do tańca'], ['pop', 'Pop']], is('nuta')),
    pick('zdanieDeck', 'Talia', [['pl', 'Polska'], ['en', 'Angielska']], is('zdanie')),
    yesNo('makaoQueen', 'Dama na wszystko', is('makao')),
    yesNo('makaoJack', 'Walet żąda figury', is('makao')),
    yesNo('makaoKings', 'Króle walczą', is('makao')),
    pick('tysiacBarrel', 'Beczka od', [[800, '800'], [880, '880'], [0, 'Bez']], is('tysiac')),
    yesNo('panTakeAll', 'Biorąc, bierzesz cały stos', is('pan')),
  ];

  let open = ''; // rozwinięty wiersz
  const toggle = (k) => { open = open === k ? '' : k; };
  const val = (v) => JSON.stringify(v).replace(/"/g, '&quot;');

  function seg(o, cur) {
    const i = Math.max(0, o.opts.findIndex(([v]) => v === cur));
    const many = o.opts.length > 4;
    return `<div class="seg ${many ? 'wrap' : 'slide'}" style="--n:${o.opts.length};--i:${i}">${many ? '' : '<i class="thumb"></i>'}${o.opts.map(([v, n]) => `<button data-set="${o.k}" data-val="${val(v)}" class="${cur === v ? 'sel' : ''}">${n}</button>`).join('')}</div>`;
  }
  function row(o, s, x) {
    const cur = s[o.k];
    const note = o.note ? o.note(s, x.count) : '';
    const sub = note ? `<p class="setnote">${note}</p>` : '';
    if (o.type === 'switch') return `<div class="set" data-key="${o.k}"><button class="setrow" role="switch" aria-checked="${!!cur}" data-set="${o.k}" data-val="${val(!cur)}"><span>${o.label}</span><i class="sw ${cur ? 'on' : ''}"></i></button>${sub}</div>`;
    if (o.type === 'list') {
      const list = cur || [];
      return `<div class="set" data-key="${o.k}"><button class="setrow" data-open="${o.k}" aria-expanded="${open === o.k}"><span>${o.label}</span><b>${list.length || 'brak'}</b></button>${open === o.k ? `<div class="setbody">${list.map((c, i) => `<button class="chip" data-delcat="${i}">${x.esc(c)} <span aria-hidden="true">✕</span></button>`).join('')}${list.length < 6 ? '<div class="addrow"><input id="newcat" maxlength="30" placeholder="np. Zawód" autocomplete="off" enterkeyhint="done"><button class="btn small" id="addcat">Dodaj</button></div>' : ''}</div>` : ''}</div>`;
    }
    const opts = o.opts || [['', 'Mieszanka'], ...(x.wordCats || []).map((c) => [c, x.mark(c)])];
    const full = { ...o, opts };
    const now = opts.find(([v]) => v === cur) || opts[0];
    return `<div class="set ${open === o.k ? 'open' : ''}" data-key="${o.k}"><button class="setrow" data-open="${o.k}" aria-expanded="${open === o.k}"><span>${o.label}</span><b>${now[1]}</b></button>${open === o.k ? `<div class="setbody">${seg(full, cur)}</div>` : ''}${sub}</div>`;
  }
  const settings = (s, x) => SETTINGS.filter((o) => !o.show || o.show(s)).map((o) => row(o, s, x)).join('');

  // gracze siedzą wokół stołu; przy dużej grupie robi się z tego siatka
  function table(x) {
    const list = x.players;
    const round = list.length <= 9;
    const seat = (p, i) => {
      const a = (i / Math.max(1, list.length)) * 2 * Math.PI - Math.PI / 2;
      const pos = round ? `style="left:${(50 + 39 * Math.cos(a)).toFixed(1)}%;top:${(50 + 39 * Math.sin(a)).toFixed(1)}%"` : '';
      const tags = `${p.id === x.hostId ? '<i class="crown">★</i>' : ''}${p.guest ? '<i class="crown g">+</i>' : ''}`;
      return `<div class="seat ${p.connected ? '' : 'away'} ${p.id === x.me ? 'me' : ''}" data-key="${x.esc(p.id)}" ${pos} ${x.host && p.id !== x.me ? `data-swipe="${x.esc(p.id)}"` : ''}>${x.ava(p)}<span>${x.esc(p.name)}</span>${tags}${x.host && p.id !== x.me ? `<button class="sr" data-kick="${x.esc(p.id)}">Usuń</button>` : ''}</div>`;
    };
    return `<div class="${round ? 'ptable' : 'avgridp'}">${round ? `<div class="center">${x.center}</div>` : ''}${list.map(seat).join('')}</div>${round ? '' : `<div class="center">${x.center}</div>`}`;
  }

  window.Lobby = { settings, table, toggle, SETTINGS };
})();

'use strict';
// Widok gier karcianych. Serwer przysyła tylko własne karty.
(function () {
  const SYM = { S: '♠', H: '♥', D: '♦', C: '♣' };
  const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
  const rank = (c) => c.slice(0, -1);
  const suit = (c) => c.slice(-1);
  const red = (s) => (s === 'H' || s === 'D' ? ' red' : '');
  const pretty = (t) => t.replace(/\b(10|[2-9JQKA])([SHDC])\b/g, (m, r, s) => r + SYM[s]);

  let sel = [];
  let selRound = -1;
  let take = null; // Kent: karta wybrana ze stołu
  let pickL = null; // List miłosny: wybrana karta i osoba
  // List miłosny: [nazwa, działanie]
  const LIST = [null,
    ['Strażniczka', 'Zgadnij kartę innej osoby. Trafisz, to odpada.'],
    ['Kapłan', 'Podejrzyj kartę innej osoby.'],
    ['Baron', 'Porównajcie karty. Słabsza odpada.'],
    ['Służąca', 'Do twojej następnej tury nikt cię nie ruszy.'],
    ['Książę', 'Wybrana osoba (albo ty) wyrzuca kartę i dobiera nową.'],
    ['Król', 'Zamieniasz się kartami z inną osobą.'],
    ['Hrabina', 'Musisz ją zagrać, gdy masz też Króla albo Księcia.'],
    ['Księżniczka', 'Jeśli ją wyrzucisz, odpadasz.']];
  const power = (c) => Number(c.slice(1));
  const LCOUNT = [0, 5, 2, 2, 2, 2, 1, 1, 1];
  let lhelp = false; const lshut = new Set(); // ściąga otwarta; zamknięte plansze „przegrywasz”

  // Animacje: każda karta ma czas pojawienia się, więc odświeżenie ekranu nie zaczyna ruchu od nowa.
  let born = {}; let touched = {}; let fresh = 0;
  function anim(key, cls, life) {
    const now = Date.now();
    touched[key] = born[key] || now + 55 * fresh++;
    const age = now - touched[key];
    return age < (life || 600) ? { cls, st: `style="animation-delay:${-age}ms"` } : { cls: '', st: '' };
  }

  function face(c, cls, attr) {
    const tag = attr ? 'button' : 'span';
    if (c === 'JK') return `<${tag} class="pc jk ${cls || ''}" data-c="${c}" ${attr || ''}><b>🃏</b><i>Piotruś</i></${tag}>`;
    return `<${tag} class="pc${red(suit(c))} ${cls || ''}" data-c="${c}" ${attr || ''}><b>${rank(c)}</b><i>${SYM[suit(c)]}</i></${tag}>`;
  }
  // karta na stole: spada z animacją, gdy jest nowa
  function drop(c, cls) {
    const a = anim('t' + c, 'drop');
    return `<span class="cw ${a.cls}" ${a.st}>${face(c, cls)}</span>`;
  }
  const dock = (h) => (h ? `<div class="dock">${h}</div>` : '');
  const backs = (n) => `<span class="stack"><span class="pc bk"></span><em>${n}</em></span>`;

  function html(x) {
    const { s } = x;
    if (selRound !== x.round) { sel = []; take = null; pickL = null; selRound = x.round; born = {}; }
    touched = {}; fresh = 0;
    const out = page(x);
    born = touched;
    return out;
  }
  function page(x) {
    const { s, me, esc, nameOf } = x;
    if (s.kind === 'kent') return kent(x);
    if (s.kind === 'list') return list(x);
    if (s.kind === 'tysiac') return tysiac(x);
    const mine = !s.over && (s.kind === 'duren' ? s.legal.length > 0 : s.turnId === me);
    sel = mine ? sel.filter((c) => s.hand.includes(c)) : [];

    const opp = `<div class="opps">${s.seats.map((id) => `<span class="opp ${!s.over && s.turnId === id ? 'now' : ''} ${x.live.includes(id) ? '' : 'away'}">${x.ava(id)}<b>${esc(nameOf(id))}${id === me ? ' (ty)' : ''}</b><span>🂠 ${s.counts[id]}</span></span>`).join('')}</div>`;

    if (s.over) {
      const text = s.winner ? `${esc(nameOf(s.winner))} wygrywa!`
        : s.loser ? (s.kind === 'pan' ? `${esc(nameOf(s.loser))} zostaje Panem! 👑` : s.kind === 'duren' ? `${esc(nameOf(s.loser))} zostaje durniem!` : `${esc(nameOf(s.loser))} zostaje z Piotrusiem!`)
          : s.kind === 'duren' ? 'Remis, nikt nie jest durniem!' : 'Koniec gry!';
      return `${opp}<div class="res"><div class="em">${s.winner ? '🏆' : '🃏'}</div><h2>${text}</h2></div>${oszustReveal(x)}`;
    }

    const turn = `<div class="turn ${mine ? 'me' : ''}">${s.kind === 'duren' ? durenTurn(x) : mine ? 'Twoja tura!' : 'Tura: ' + esc(nameOf(s.turnId))}</div>`;
    const body = { makao, pan, oszust, duren, piotrus }[s.kind](x, mine);
    const logs = s.log.length ? `<div class="klog">${s.log.map((l) => `<div>${l.id ? '<b>' + esc(nameOf(l.id)) + '</b> ' : ''}${esc(pretty(l.txt))}</div>`).join('')}</div>` : '';
    const skip = x.isHost && s.turnId !== me ? '<button class="back" data-k="skip">⏭ Pomiń turę (gdy ktoś się zawiesił)</button>' : '';
    return `${opp}${turn}${body}${logs}${skip}`;
  }

  function hand(x, mine) {
    const { s } = x;
    if (!s.seats.includes(x.me)) return ''; // tylko ogląda
    const legal = s.legal || null;
    const n = s.hand.length;
    const cards = s.hand.map((c, i) => {
      const t = n > 1 ? (i / (n - 1)) * 2 - 1 : 0; // od -1 do 1
      const fan = n <= 10 ? `--rot:${(t * Math.min(12, n * 1.6)).toFixed(1)}deg;--lift:${Math.round(t * t * Math.min(16, n * 2))}px` : '';
      const picked = sel.includes(c);
      const same = sel.length && rank(c) === rank(sel[0]);
      const dim = mine && legal && !picked && !same && !legal.includes(c);
      const a = anim('h' + c, 'deal');
      return face(c, `${picked ? 'sel ' : ''}${dim ? 'dim ' : ''}${a.cls}`, `data-card="${c}" style="${fan};${a.st.replace(/^style="|"$/g, '')}"`);
    }).join('');
    return `<div class="lbl">Twoje karty (${s.hand.length})</div><div class="hand ${n > 1 && n <= 10 ? 'fanh' : ''}" style="--over:${n > 5 ? Math.ceil((n * 56 - 340) / (n - 1)) : -6}px">${cards || '<p>Nie masz już kart.</p>'}</div>${mine && n ? '<p class="mid hint2">Dotknij kartę albo przeciągnij ją w górę, żeby zagrać.</p>' : ''}`;
  }

  function makao(x, mine) {
    const { s, me, esc, nameOf } = x;
    const notes = [];
    if (s.pendDraw) notes.push(`⚔️ Do wzięcia: <b>${s.pendDraw}</b> (albo przebij: 2, 3 lub król ♥/♠ w tym samym kolorze, albo taka sama wartość)`);
    if (s.pendSkip) notes.push(`⏸ Czekanie: <b>${s.pendSkip}</b> (albo przebij czwórką)`);
    if (s.suit) notes.push(`As żąda koloru: <b class="suit${red(s.suit)}">${SYM[s.suit]}</b>`);
    if (s.ask) notes.push(`Walet żąda: <b>${s.ask}</b>`);
    const table = `<div class="felt">${backs(s.deckN)}${drop(s.top, 'big')}</div>${notes.map((n) => `<div class="note">${n}</div>`).join('')}`;
    const call = !s.catchable || !s.seats.includes(me) ? '' : s.catchable === me
      ? '<button class="btn red shout" data-k="makao">📣 MAKAO!</button>'
      : `<button class="btn ghost" data-k="catch">👀 ${esc(nameOf(s.catchable))} nie powiedział(a) „Makao”!</button>`;
    let act = '';
    if (mine) {
      if (sel.length && rank(sel[0]) === 'A') {
        act += `<div class="lbl">Zagraj i wybierz kolor</div><div class="seg">${Object.keys(SYM).map((k) => `<button class="suit${red(k)}" data-suit="${k}">${SYM[k]}</button>`).join('')}</div>`;
      } else if (sel.length && rank(sel[0]) === 'J') {
        act += `<div class="lbl">Zagraj i zażądaj</div><div class="seg wrap">${['5', '6', '7', '8', '9', '10'].map((r) => `<button data-ask="${r}">${r}</button>`).join('')}<button data-ask="">nic</button></div>`;
      } else {
        act += `<button class="btn red" data-k="play" ${sel.length ? '' : 'disabled'}>${sel.length ? 'Zagraj' : 'Wybierz kartę'}</button>`;
      }
      if (s.drew) act += '<p>Dobrana karta pasuje: możesz ją zagrać.</p><button class="btn ghost" data-k="pass">Zostawiam, koniec tury</button>';
      else if (s.pendDraw) act += `<button class="btn ghost" data-k="take">Biorę ${s.pendDraw}</button>`;
      else if (s.pendSkip) act += '<button class="btn ghost" data-k="wait">Czekam</button>';
      else act += '<button class="btn ghost" data-k="draw">Dobieram kartę</button>';
    }
    return `${table}${call}${hand(x, mine)}${dock(act)}`;
  }

  function pan(x, mine) {
    const { s } = x;
    const table = `<div class="felt">${s.pileN ? `<span class="fan">${s.pile.map((c) => drop(c)).join('')}</span><em>stos: ${s.pileN}</em>` : '<p>Stos pusty. Zaczyna 9♥.</p>'}</div>`;
    const act = mine ? `<button class="btn red" data-k="play" ${sel.length === 1 || sel.length >= 3 ? '' : 'disabled'}>${sel.length === 2 ? 'Dobierz trzecią albo zostaw jedną' : sel.length ? 'Zagraj' : 'Wybierz kartę'}</button>
      ${s.pileN > 1 ? `<button class="btn ghost" data-k="take">Biorę ${Math.min(3, s.pileN - 1)} ze stosu</button>` : ''}` : '';
    return `${table}${hand(x, mine)}${dock(act)}`;
  }

  function oszustReveal(x) {
    const { s, esc, nameOf } = x;
    const r = s.reveal;
    if (!r) return '';
    return `<div class="card" style="text-align:center"><b>${esc(nameOf(r.by))} sprawdza: ${esc(nameOf(r.who))} zgłosił(a) „${r.claim}”</b>
      <div class="hand center">${r.cards.map((c) => face(c)).join('')}</div>
      <p><b>${r.lied ? 'Oszustwo!' : 'Prawda!'}</b> ${esc(nameOf(r.taker))} bierze stos (${r.count}).</p></div>`;
  }

  function oszust(x, mine) {
    const { s, me, esc, nameOf } = x;
    const table = `<div class="felt">${s.pileN ? backs(s.pileN) : ''}<div class="claim">${s.claim ? `Ostatnio zgłoszone<strong>${s.claim}</strong>` : 'Nowa kolejka:<br>zaczynający wybiera wartość'}</div></div>`;
    const lastTxt = s.last ? `<div class="note">${esc(nameOf(s.last.id))} położył(a): <b>${s.last.n} × „${s.claim}”</b></div>` : '';
    const check = s.last && s.last.id !== me && s.seats.includes(me) ? `<button class="btn shout" data-k="check">🚨 Oszust! Sprawdzam</button>` : '';
    const pending = s.pendingWin ? `<div class="note">🏁 ${esc(nameOf(s.pendingWin))} nie ma już kart. Ostatnia szansa, żeby sprawdzić!</div>` : '';
    let act = '';
    if (mine) {
      const hold = x.holding();
      if (hold) act = `<button class="btn red" disabled>Chwila na sprawdzenie… <span id="hold">${hold}</span></button>`;
      else if (s.pendingWin) act = '<button class="btn ghost" data-k="let">Puszczam (wygrywa)</button>';
      else if (s.claim) act = `<div class="lbl">${sel.length ? `Kładę ${sel.length} jako:` : 'Wybierz 1–4 karty, potem wartość'}</div><div class="seg">${s.near.map((r) => `<button data-claim="${r}" ${sel.length ? '' : 'disabled'}>${r}</button>`).join('')}</div>`;
      else act = `<div class="lbl">${sel.length ? 'Jako co je kładziesz?' : 'Najpierw wybierz 1–4 karty'}</div><div class="seg wrap ranks">${RANKS.map((r) => `<button data-claim="${r}" ${sel.length ? '' : 'disabled'}>${r}</button>`).join('')}</div>`;
    }
    return `${oszustReveal(x)}${table}${lastTxt}${pending}${check}${hand(x, mine)}${dock(act)}`;
  }

  function durenTurn(x) {
    const { s, me, esc, nameOf } = x;
    const open = s.table.some((p) => !p.d);
    if (s.defending) return 'Bronisz się!';
    if (!s.table.length) return s.attackerId === me ? 'Atakujesz!' : 'Atakuje: ' + esc(nameOf(s.attackerId));
    if (open) return 'Broni się: ' + esc(nameOf(s.defenderId));
    return s.defenderId === me ? 'Obronione! Czekaj, mogą dołożyć' : 'Dokładacie jeszcze?';
  }
  function duren(x, mine) {
    const { s, esc, nameOf } = x;
    const table = `<div class="felt duren"><div class="trump">${face(s.trumpCard, s.deckN ? '' : 'dim')}<em>atut ${SYM[suit(s.trumpCard)]}<br>talia: ${s.deckN}</em></div>
      <div class="pairs">${s.table.map((p) => `<span class="pair">${drop(p.a)}${p.d ? drop(p.d) : ''}</span>`).join('') || `<p>${esc(nameOf(s.attackerId))} atakuje osobę: <b>${esc(nameOf(s.defenderId))}</b></p>`}</div></div>`;
    let act = '';
    if (s.defending) {
      const can = sel.length ? s.beats[sel[0]] || [] : [];
      act = can.length ? can.map((a) => `<button class="btn red" data-on="${a}">Biję ${pretty(a)} kartą ${pretty(sel[0])}</button>`).join('')
        : `<button class="btn red" disabled>${s.legal.length ? 'Wybierz kartę do obrony' : 'Nie masz czym bić'}</button>`;
      act += '<button class="btn ghost" data-k="take">Biorę wszystko</button>';
    } else {
      if (s.legal.length) act = `<button class="btn red" data-k="play" ${sel.length ? '' : 'disabled'}>${sel.length ? (s.table.length ? 'Dokładam' : 'Atakuję') : (s.table.length ? 'Możesz dołożyć kartę' : 'Wybierz kartę')}</button>`;
      if (s.canPass) act += '<button class="btn ghost" data-k="pass">Nie dokładam</button>';
    }
    return `${table}${hand(x, mine)}${dock(act)}`;
  }

  // ---------- Kent (wszyscy grają naraz) ----------
  function kent(x) {
    const { s, me, esc, nameOf, ava } = x;
    const names = (t) => t.map((id) => esc(nameOf(id))).join(' i ');
    const my = s.teams.findIndex((t) => t.includes(me));
    const board = `<div class="card teams">${s.teams.map((t, i) => `<div class="team ${i === my ? 'me' : ''}"><span class="avs">${t.map(ava).join('')}</span><b>${names(t)}</b><span class="kl">${[...'KENT'].map((l, k) => `<i class="${k < s.letters[i] ? 'on' : ''}">${l}</i>`).join('')}</span></div>`).join('')}</div>`;
    if (s.stage === 'setup') {
      return `<h2>Pary</h2>${board}
        <div class="note">🤫 Umówcie się w parze <b>po cichu na tajny znak</b>, np. drapanie po uchu. Dasz go, gdy zbierzesz cztery takie same karty.</div>
        ${x.isHost ? '<button class="btn red" data-k="deal">Znaki ustalone, rozdaj</button><button class="btn ghost" data-k="mix">Losuj inne pary</button>' : '<p style="text-align:center">Gospodarz rozda, gdy wszyscy będą gotowi.</p>'}`;
    }
    if (s.stage === 'point') {
      const r = s.reveal; const by = esc(nameOf(r.by));
      const text = r.type === 'kent' ? (r.ok ? `${by} woła KENT i ma rację!` : `${by} woła KENT, ale partner nic nie ma!`)
        : (r.ok ? `${by} woła KONTRA i przyłapuje: ${esc(nameOf(r.who))}!` : `${by} woła KONTRA, ale to pudło!`);
      return `<div class="res"><div class="em">${r.ok ? '🎯' : '🙈'}</div><h2>${text}</h2><p>Literę dostaje: <b>${r.hit.map((i) => names(s.teams[i])).join(', ') || 'nikt'}</b></p></div>
        ${r.cards ? `<div class="hand center">${r.cards.map((c) => drop(c)).join('')}</div>` : ''}${board}
        ${s.over ? `<div class="res"><h2>K-E-N-T! Przegrywają: ${names(s.losers)}</h2></div>`
          : x.isHost ? '<button class="btn red" data-k="deal">Następne rozdanie</button>' : '<p style="text-align:center">Czekamy na gospodarza…</p>'}`;
    }
    if (my < 0) return board + '<p>Rozdanie trwa.</p>';
    if (!s.hand.includes(sel[0])) sel = [];
    if (!s.table.includes(take)) take = null;
    const passed = s.passed.includes(me);
    const cards = (list, pre, cls, attr, picked) => list.map((c) => { const a = anim(pre + c, cls); return face(c, `big ${picked === c ? 'sel ' : ''}${a.cls}`, `${attr}="${c}" ${a.st}`); }).join('');
    return `<div class="lbl">Stół: ${take || sel.length ? 'teraz wybierz drugą kartę' : 'dotknij karty ze stołu i swojej, żeby wymienić'}</div>
      <div class="felt four">${cards(s.table, 't', 'drop', 'data-ktake', take)}</div>
      <div class="lbl">Twoje karty</div>
      <div class="hand four">${cards(s.hand, 'h', 'deal', 'data-kgive', sel[0])}</div>
      ${s.four ? '<div class="note">Masz cztery takie same! Daj partnerowi znak i nie zdradź się miną.</div>' : ''}
      <button class="btn ghost" data-k="pass">${passed ? '✔ Czekasz na nowe karty' : 'Nic tu dla mnie, nowe karty'} (${s.passed.length}/${s.seats.length})</button>
      <button class="btn red" data-k="kent">KENT! Mój partner ma cztery</button>
      ${s.teams.map((t, i) => (i === my ? '' : `<button class="btn shout" data-kontra="${i}">KONTRA! Mają: ${names(t)}</button>`)).join('')}
      ${board}
      ${x.isHost ? '<button class="back" data-k="skip">⏭ Wymień karty na stole (gdy ktoś się zawiesił)</button>' : ''}`;
  }

  function piotrus(x, mine) {
    const { s, esc, nameOf } = x;
    const got = s.got ? `<div class="card" style="text-align:center"><div class="lbl">Wyciągnięta karta</div>${face(s.got.card, 'big')}<p>${s.got.paired ? 'Para! Odłożona.' : s.got.card === 'JK' ? 'Ups… masz Piotrusia. Zachowaj kamienną twarz!' : 'Zostaje w ręce.'}</p></div>` : '';
    const pick = mine ? `<div class="lbl">Wyciągnij kartę od: <b>${esc(nameOf(s.targetId))}</b></div>
      <div class="hand center">${Array.from({ length: s.targetN }, (_, i) => `<button class="pc bk" data-pick="${i}" aria-label="Karta ${i + 1}"></button>`).join('')}</div>`
      : `<div class="note">${esc(nameOf(s.turnId))} ciągnie od: <b>${esc(nameOf(s.targetId))}</b></div>`;
    return `${got}${pick}${hand(x, false)}`;
  }

  // ---------- List miłosny ----------
  // Godła kart, rysowane na polu 64×64: latarnia, okno z okiem, szpady, parasol, kapelusz, korona, maska, wieża.
  const HEART = 'M0 5C-9-1-6-8-2.500-7-1-6.600 0-5 0-5S1-6.600 2.500-7C6-8 9-1 0 5z';
  const heart = (x, y, k, fill) => `<path transform="translate(${x} ${y}) scale(${k})" d="${HEART}" fill="${fill}" vector-effect="non-scaling-stroke"/>`;
  const blade = (deg) => `<g transform="rotate(${deg} 32 33)"><path d="M29 45V11l3-7 3 7v34z" fill="#fff"/><path d="M32 13v28" stroke-width="1.500"/><rect x="29.500" y="48" width="5" height="8" fill="#c4263f"/><path d="M22 45h20v4H22z" fill="#ffd166"/><circle cx="32" cy="58" r="3" fill="#ffd166"/></g>`;
  const EMBLEM = [null,
    '<path d="M10 27l-5-3M9 38H3M54 27l5-3M55 38h6"/><path d="M25 15a7 8 0 0 1 14 0"/><rect x="21" y="23" width="22" height="26" fill="#fff6cf"/><path d="M32 28c5 6 6 8 6 11a6 6 0 0 1-12 0c0-3 1-5 6-11z" fill="#ff9f43"/><path d="M17 23l7-8h16l7 8zM18 49h28v7H18z" fill="#c4263f"/>',
    '<path d="M12 57V29C12 17 22 9 32 4c10 5 20 13 20 25v28z" fill="#fff"/><path d="M32 4v20M32 46v11M12 35h5M47 35h5M18 17l8 9M46 17l-8 9M18 57V46M46 57V46" stroke-width="1.800"/><path d="M15 35c9-13 25-13 34 0-9 13-25 13-34 0z" fill="#ffd166"/><circle cx="32" cy="35" r="6.500" fill="#7a5bd6"/><circle cx="32" cy="35" r="2" fill="#1d1a2b"/><path d="M7 58h50"/>',
    blade(-42) + blade(42),
    '<path d="M32 33v20a5.500 5.500 0 0 0 11 0"/><path d="M32 9V4"/><path d="M5 35C7 18 19 9 32 9s25 9 27 26c-4-4-9-4-13.500 0-4-4-9-4-13.500 0-4-4-9-4-13.500 0-4-4-9-4-13.500 0z" fill="#fff"/><path d="M32 9c-8 6-13 15-13.500 26 4.500-4 9.500-4 13.500 0 4-4 9.500-4 13.500 0C45 24 40 15 32 9z" fill="#ff8fb1"/>' + heart(14, 49, 0.8, '#c4263f') + heart(54, 51, 0.6, '#c4263f'),
    '<path d="M39 33C35 17 45 5 59 4c2 12-5 24-18 30z" fill="#fff"/><path d="M41 32c2-10 7-17 13-23" stroke-width="1.800"/><path d="M4 45c10 14 46 14 56 0-4-3-9-4-13-4-1-12-6-18-15-18s-14 6-15 18c-4 0-9 1-13 4z" fill="#5a3fc0"/><path d="M17 40c8 5 22 5 30 0v5c-8 5-22 5-30 0z" fill="#ffd166"/>',
    '<path d="M10 47L5 20l14 11L32 11l13 20 14-11-5 27z" fill="#fff3b0"/><path d="M9 47h46v9H9z" fill="#c4263f"/><circle cx="5" cy="18" r="3" fill="#fff"/><circle cx="59" cy="18" r="3" fill="#fff"/><circle cx="32" cy="9" r="3.500" fill="#fff"/>' + heart(32, 38, 0.95, '#c4263f') + '<path d="M18 51.500h2M31 51.500h2M44 51.500h2"/>',
    '<path d="M55 34l5 26" stroke-width="4"/><path d="M32 25C22 16 24 8 29 3c1 5 2 6 3 9 1-3 2-4 3-9 5 5 7 13-3 22z" fill="#ffd166"/><path d="M4 24c10-6 20-4 28 3 8-7 18-9 28-3 1 14-5 25-15 25-6 0-10-4-13-9-3 5-7 9-13 9C9 49 3 38 4 24z" fill="#4b2a63"/><path d="M11 32c5-5 12-3 15 3-5 4-12 3-15-3zM53 32c-5-5-12-3-15 3 5 4 12 3 15-3z" fill="#fff"/>',
    '<path d="M32 13V3"/><path d="M32 3l11 3.500L32 10z" fill="#ffd166"/><path d="M20 30h24v28H20z" fill="#fff"/><path d="M13 31l19-18 19 18z" fill="#c4263f"/><path d="M27 58V47a5 5 0 0 1 10 0v11z" fill="#5a3fc0"/><path d="M8 58h48"/>' + heart(32, 38, 0.7, '#ff6b81') + heart(9, 40, 0.8, '#fff') + heart(55, 44, 0.65, '#fff')];
  const emblem = (v) => `<svg class="lem" viewBox="0 0 64 64" aria-hidden="true">${EMBLEM[v]}</svg>`;
  // koperta: zdobyta jest zaklejona sercem, brakująca to sam zarys
  const letter = (won, cls) => `<svg class="ltr ${won ? 'won' : ''} ${cls || ''}" viewBox="0 0 26 20" aria-hidden="true"><rect x="1.500" y="1.500" width="23" height="17" rx="2.500"/>${won ? '<path d="M2 3l11 8.500L24 3"/>' + heart(13, 11.5, 0.75, '#c4263f') : ''}</svg>`;

  function loveCard(c, cls, attr, st) {
    const v = power(c);
    const tag = attr ? 'button' : 'span';
    return `<${tag} class="lc l${v} ${cls || ''}" ${attr || ''} ${st || ''}><span class="lnum">${v}</span><span class="lart">${emblem(v)}</span><b>${LIST[v][0]}</b><small>${LIST[v][1]}</small></${tag}>`;
  }
  // mała karta: na stole i przy graczach
  const loveMini = (c, cls, st) => `<span class="lmini l${power(c)} ${cls || ''}" ${st || ''} role="img" aria-label="${LIST[power(c)][0]}"><em>${power(c)}</em>${emblem(power(c))}</span>`;
  // średnia: podejrzana albo odsłonięta na koniec rundy
  const loveMid = (c, cls, st) => `<span class="lmid l${power(c)} ${cls || ''}" ${st || ''}><em>${power(c)}</em>${emblem(power(c))}<b>${LIST[power(c)][0]}</b></span>`;

  function lovePlayers(x) {
    const { s, me, esc, nameOf, ava } = x;
    return `<div class="lplayers n${s.seats.length}">${s.seats.map((id) => {
      const gone = s.out.includes(id); const safe = s.safe.includes(id);
      const used = s.discards[id].map((c, i) => { const a = anim(`u${s.round}${id}${i}`, 'drop'); return loveMini(c, a.cls, a.st); }).join('');
      const pts = Array.from({ length: s.need }, (_, i) => letter(i < s.points[id])).join('');
      return `<div class="lp ${s.turnId === id ? 'now' : ''} ${safe ? 'safe' : ''} ${gone ? 'gone' : ''} ${x.live.includes(id) ? '' : 'away'}" data-key="${esc(id)}">
        <div class="lwho">${ava(id)}<b>${esc(nameOf(id))}</b>${id === me ? '<span>(ty)</span>' : ''}</div>
        <div class="lpts" role="img" aria-label="${s.points[id]}/${s.need}">${pts}</div>
        <div class="used">${used}</div>${gone ? '<span class="ltag">odpada</span>' : safe ? '<span class="ltag">pod ochroną</span>' : ''}</div>`;
    }).join('')}</div>`;
  }
  // wynik podglądu albo pojedynku, widzi go tylko ta osoba
  function loveSeen(x) {
    const n = x.s.seen;
    if (!n) return '';
    const name = `<b>${x.esc(x.nameOf(n.who))}</b>`;
    const a = anim(`s${x.s.round}${n.type}${n.who}${n.theirs}${n.mine || ''}`, 'lflip');
    const [p, q] = [n.mine ? power(n.mine) : 0, power(n.theirs)];
    const body = n.type === 'look' ? `<div class="lside"><span>Podejrzana karta, ma ją:</span>${name}</div>${loveMid(n.theirs, a.cls, a.st)}`
      : `<div class="lside"><b>Ty</b></div>${loveMid(n.mine, p < q ? 'lost' : '')}<i class="lvs">${p > q ? '&gt;' : p < q ? '&lt;' : '='}</i>${loveMid(n.theirs, `${a.cls} ${q < p ? 'lost' : ''}`, a.st)}<div class="lside">${name}</div>`;
    return `<div class="lseen ${n.type}"><small>Widzisz to tylko ty</small>${body}</div>`;
  }
  // koniec rundy: z koperty wysuwa się karta zwycięzcy
  function loveEnd(x) {
    const { s, esc, nameOf, ava } = x;
    const r = s.reveal;
    const up = anim('e' + s.round, 'go', 1400);
    const cards = r.winners.filter((id) => r.hands[id]).map((id) => loveMid(r.hands[id])).join('');
    const env = `<div class="lenv ${up.cls}" ${up.st.replace('animation-delay', '--at')}><svg viewBox="0 0 200 120" aria-hidden="true"><path d="M4 50L100 4l96 46v66H4z" fill="#d95f86"/></svg><div class="lout">${cards}</div><svg viewBox="0 0 200 120" aria-hidden="true"><path d="M4 50l96 46 96-46v66H4z" fill="#ffb3c9"/><path d="M4 116l70-46M196 116l-70-46"/><g class="lseal"><circle cx="100" cy="88" r="17" fill="#c4263f"/>${heart(100, 90, 1.5, '#ffd9e4')}</g></svg></div>`;
    const who = r.winners.map((id) => `<span class="lwin">${ava(id)}<b>${esc(nameOf(id))}</b></span>`).join('');
    const head = s.over ? `<h2>${esc(nameOf(s.winner))} wygrywa!</h2>` : `<h2>Koniec rundy</h2>${who ? `<p><span>List dostaje:</span> ${who}</p>` : ''}`;
    const rest = Object.entries(r.hands).filter(([id]) => !r.winners.includes(id));
    const others = rest.length ? `<div class="lrest">${rest.map(([id, c]) => { const a = anim(`r${s.round}${id}`, 'lflip'); return `<div>${loveMid(c, a.cls, a.st)}<span>${esc(nameOf(id))}</span></div>`; }).join('')}</div>` : '';
    return `<div class="res lres">${env}${head}</div>${others}`;
  }

  // ile kopii karty nie leży jeszcze odkrytych
  const loveLeft = (s, v, more) => LCOUNT[v] - [...Object.values(s.discards).flat(), ...s.open, ...(more || [])].filter((c) => power(c) === v).length;
  function loveHelp(s) {
    return `<div class="lsheet" data-lclose><div class="lhelp" role="dialog" aria-label="Ściąga kart">${[1, 2, 3, 4, 5, 6, 7, 8].map((v) => `<div class="${loveLeft(s, v) ? '' : 'none'}">${loveMini('L' + v)}<p><b>${LIST[v][0]}</b><small>${LIST[v][1]}</small></p><em>${loveLeft(s, v)}/${LCOUNT[v]}</em></div>`).join('')}<small class="lhint">Ile kopii nie leży jeszcze na stole</small><button class="btn ghost" data-lhelp>Zamknij</button></div></div>`;
  }
  // ostatni ruch dużymi literami: kto, czym, na kogo i co z tego wyszło
  function loveMove(x) {
    const { s, me, esc, nameOf } = x;
    const l = s.last;
    if (!l) return '';
    const v = power(l.card);
    const who = (id) => `<b>${esc(nameOf(id))}</b>`;
    const fell = l.out.map((id) => `<span class="lbad">${who(id)} <span>odpada!</span></span>`).join('');
    let what = fell;
    if (!l.target && [1, 2, 3, 5, 6].includes(v)) what = '<span>Nie ma kogo wskazać, nic się nie dzieje</span>';
    else if (v === 1) what = `<span class="lguessed"><span>Zgaduje:</span> ${loveMini('L' + l.guess)} <b>${LIST[l.guess][0]}</b></span>${fell || '<span>Pudło!</span>'}`;
    else if (v === 2) what = '<span>Podgląda kartę</span>';
    else if (v === 3) what = fell || '<span>Remis, nikt nie odpada</span>';
    else if (v === 4) what = '<span>Ochrona do następnej tury</span>';
    else if (v === 5) what = `<span class="lguessed"><span>Wyrzucona:</span> ${l.dropped ? loveMini(l.dropped) : ''} <b>${l.dropped ? LIST[power(l.dropped)][0] : ''}</b></span>${fell}`;
    else if (v === 6) what = '<span>Zamiana kart</span>';
    else if (v === 7) what = '<span>Odkłada Hrabinę</span>';
    const a = anim(`m${s.round}-${l.n}`, 'lpop');
    const hit = l.out.includes(me) || (l.target === me && l.by !== me);
    return `<div class="lmove ${hit ? 'atme' : ''} ${a.cls}" ${a.st}>${loveMid(l.card)}<div><p>${who(l.by)}${l.target && l.target !== l.by ? ` → ${who(l.target)}` : ''}</p>${what}</div></div>`;
  }
  // czemu odpadłeś: zdanie i karty
  function loveWhy(x, w) {
    const { me, esc, nameOf } = x;
    const who = `<b>${esc(nameOf(w.by))}</b>`;
    const one = (c, cls) => loveMid(c, cls);
    if (w.t === 'guard') return `<p>${who} <span>zgaduje twoją kartę</span></p><div class="lpair">${one(w.card)}</div>`;
    if (w.t === 'duel') return `<p><span>Przegrany pojedynek:</span> ${who}</p><div class="lpair">${one(w.mine, 'lost')}<i class="lvs">&lt;</i>${one(w.theirs)}</div>`;
    if (w.t === 'prince') return `${w.by === me ? '<p>Twój Książę wyrzuca twoją Księżniczkę</p>' : `<p>${who} <span>każe ci wyrzucić Księżniczkę</span></p>`}<div class="lpair">${one('L8')}</div>`;
    return `<p>Wyrzucasz Księżniczkę, a to od razu koniec</p><div class="lpair">${one('L8')}</div>`;
  }
  // plansza na cały ekran: odpadasz, przegrana runda albo gra, wygrana
  function loveOver(x) {
    const { s, me, esc, nameOf } = x;
    if (!s.seats.includes(me)) return '';
    const end = s.stage === 'point';
    if (!end && !s.out.includes(me)) return '';
    const key = `${x.round}:${s.round}:${end ? 'end' : 'out'}`;
    if (lshut.has(key)) return '';
    let title; let body = ''; let win = false;
    if (!end) {
      title = 'Odpadasz!';
      body = s.why ? loveWhy(x, s.why) : '';
    } else {
      const r = s.reveal;
      win = s.over ? s.winner === me : r.winners.includes(me);
      title = s.over ? (win ? 'Wygrywasz grę!' : 'Przegrywasz grę') : win ? 'Wygrywasz rundę!' : 'Przegrywasz rundę';
      if (win) body = `<p>${s.over ? 'Masz komplet listów' : 'Twój list dociera do Księżniczki'}</p>`;
      else if (s.why) body = loveWhy(x, s.why);
      else if (r.winners.includes(me)) body = `<p><b>${esc(nameOf(s.winner))}</b> <span>ma komplet listów</span></p>`;
      else if (r.winners.length && r.hands[me] && r.hands[r.winners[0]]) {
        const top = r.winners[0]; const mine = r.hands[me]; const theirs = r.hands[top];
        const sum = (id) => s.discards[id].reduce((n, c) => n + power(c), 0);
        const tie = power(mine) === power(theirs);
        body = `<p>${tie ? `<span>Remis kart, ale większą sumę odrzuconych ma</span> <b>${esc(nameOf(top))}</b> (${sum(top)} : ${sum(me)})` : `<span>Talia się skończyła, a mocniejszą kartę ma</span> <b>${esc(nameOf(top))}</b>`}</p>
          <div class="lpair">${loveMid(mine, 'lost')}<i class="lvs">${tie ? '=' : '&lt;'}</i>${loveMid(theirs)}</div>`;
      }
    }
    const a = anim('o' + key, 'go', 900);
    return `<div class="lover ${win ? 'win' : 'lose'} ${a.cls}" ${a.st} role="alertdialog"><div><div class="em">${win ? '💌' : '💔'}</div><h2>${title}</h2>${body}<button class="btn" data-lok="${esc(key)}">${end ? 'Dalej' : 'Oglądam dalej'}</button></div></div>`;
  }

  function list(x) {
    const { s, me, esc, nameOf, ava } = x;
    const playing = s.seats.includes(me);
    const mine = !s.over && s.turnId === me;
    const players = lovePlayers(x);
    const helpBtn = '<button class="lq" data-lhelp aria-label="Ściąga kart">?</button>';
    const help = lhelp ? loveHelp(s) : '';
    const logs = s.log.length ? `<div class="klog llog">${s.log.map((l) => `<div>${l.id ? '<b>' + esc(nameOf(l.id)) + '</b> ' : ''}<span>${esc(l.txt)}</span>${l.who ? ' → <b>' + esc(nameOf(l.who)) + '</b>' : ''}</div>`).join('')}</div>` : '';

    if (s.stage === 'point') {
      const next = s.over ? '' : x.isHost ? '<button class="btn red" data-k="deal">Następna runda</button>' : '<p class="mid">Czekamy na gospodarza…</p>';
      return `${loveEnd(x)}${loveMove(x)}${loveSeen(x)}${players}${logs}<div class="lqrow">${helpBtn}</div>${dock(next)}${help}${loveOver(x)}`;
    }

    if (pickL && (!mine || !s.legal.includes(s.hand[pickL.i]))) pickL = null;
    const nth = {};
    const cards = s.hand.map((c, i) => {
      nth[c] = (nth[c] || 0) + 1;
      const a = anim(`l${s.round}${c}${nth[c]}`, 'deal');
      const state = pickL ? (pickL.i === i ? 'sel' : 'rest') : '';
      return loveCard(c, `${state} ${mine && !s.legal.includes(c) ? 'dim' : ''} ${a.cls}`, mine ? `data-love="${i}" aria-pressed="${state === 'sel'}"` : '', a.st);
    }).join('');
    const myCards = playing && s.hand.length ? `<div class="lbl mid">${mine ? 'Twoje karty, wybierz jedną' : 'Twoja karta'}</div><div class="lhand ${pickL && (s.targets[s.hand[pickL.i]] || []).length ? 'compact' : ''}">${cards}</div>` : '';

    let act = '';
    if (mine) {
      if (!pickL) act = '<button class="btn red" disabled>Wybierz kartę</button>';
      else {
        const c = s.hand[pickL.i]; const v = power(c); const targets = s.targets[c] || [];
        if (pickL.target && !targets.includes(pickL.target)) pickL.target = null;
        const chosen = pickL.target;
        if (targets.length) act = `<div class="lbl">Na kogo?</div><div class="lwhom">${targets.map((id) => `<button data-target="${esc(id)}" class="${chosen === id ? 'sel' : ''}" aria-pressed="${chosen === id}">${ava(id)}<b>${esc(nameOf(id))}${id === me ? ' (ty)' : ''}</b></button>`).join('')}</div>`;
        if (v === 1 && targets.length) {
          if (chosen) act += `<div class="lbl">Co ma w ręce?</div><div class="lguess">${[2, 3, 4, 5, 6, 7, 8].map((g) => `<button data-guess="${g}" class="l${g} ${loveLeft(s, g, s.hand) > 0 ? '' : 'none'}"><em>${g}</em>${emblem(g)}<span>${LIST[g][0]}</span><i>×${Math.max(0, loveLeft(s, g, s.hand))}</i></button>`).join('')}</div>`;
        } else act += `<button class="btn red" data-love-play ${targets.length && !chosen ? 'disabled' : ''}>Zagraj</button>`;
      }
    }
    const table = `<div class="ltable"><div class="ldeck"><span class="lback ${s.deckN > 1 ? 'more' : ''}">${s.deckN}</span><small>w talii</small></div>
      <div class="turn ${mine ? 'me' : ''}">${mine ? 'Twoja tura!' : 'Tura: ' + esc(nameOf(s.turnId))}</div>
      <div class="lright">${s.open.length ? `<div class="lopen"><span>${s.open.map((c) => loveMini(c)).join('')}</span><small>odłożone</small></div>` : ''}${helpBtn}</div></div>`;
    const skip = x.isHost && !mine ? '<button class="back" data-k="skip">⏭ Pomiń turę (gdy ktoś się zawiesił)</button>' : '';
    // w trakcie celowania chowamy resztę, żeby karty i przyciski zmieściły się na jednym ekranie
    const busy = pickL && (s.targets[s.hand[pickL.i]] || []).length;
    return `${players}${table}${busy ? '' : loveMove(x)}${loveSeen(x)}${myCards}${dock(act)}${logs}${skip}${help}${loveOver(x)}`;
  }

  // ---------- Tysiąc ----------
  let tsel = null;
  function tysiac(x) {
    const { s, me, esc, nameOf, ava } = x;
    const playing = s.seats.includes(me);
    const mine = !s.over && s.stage !== 'point' && s.turnId === me;
    if (!mine || !s.hand.includes(tsel)) tsel = null;
    const board = `<div class="opps">${s.seats.map((id) => `<span class="opp ${s.stage !== 'point' && s.turnId === id ? 'now' : ''} ${x.live.includes(id) ? '' : 'away'}">${ava(id)}<b>${esc(nameOf(id))}${id === me ? ' (ty)' : ''}</b><span>${s.points[id]} pkt</span><span>🂠 ${s.counts[id]}</span></span>`).join('')}</div>`;
    const logs = s.log.length ? `<div class="klog">${s.log.map((l) => `<div>${l.id ? '<b>' + esc(nameOf(l.id)) + '</b> ' : ''}${esc(l.txt)}</div>`).join('')}</div>` : '';
    if (s.stage === 'point') {
      const r = s.summary;
      const next = s.over ? '' : x.isHost ? '<button class="btn red" data-k="deal">Następne rozdanie</button>' : '<p class="mid">Czekamy na gospodarza…</p>';
      return `<div class="res"><h2>${s.over ? esc(nameOf(s.winner)) + ' wygrywa!' : esc(nameOf(r.decl)) + (r.made ? ' ugrał(a)!' : ' nie ugrał(a)!')}</h2></div>
        <div class="card"><table class="ttab"><thead><tr><th>Gracz</th><th>Z kart</th><th>Zmiana</th><th>Razem</th></tr></thead><tbody>${s.seats.map((id) => `<tr><td>${esc(nameOf(id))}</td><td>${r.rows[id].got}</td><td>${r.rows[id].diff > 0 ? '+' : ''}${r.rows[id].diff}</td><td><b>${s.points[id]}</b></td></tr>`).join('')}</tbody></table></div>${next}`;
    }
    const info = `<div class="note">Gra za <b>${s.bid}</b>: ${esc(nameOf(s.declarer))}${s.trump ? ` · atut <b class="suit${red(s.trump)}">${SYM[s.trump]}</b>` : ''}${s.stage === 'play' && playing ? ` · twoje: <b>${s.taken[me] + s.melded[me]}</b>` : ''}</div>`;
    const musik = s.musik && s.stage !== 'play' ? `<div class="lbl">Musik</div><div class="hand center">${s.musik.map((c) => face(c)).join('')}</div>` : '';
    const shown = s.trick.length ? s.trick : s.lastTrick ? s.lastTrick.cards : [];
    const felt = s.stage === 'play' ? `<div class="felt">${shown.map((p) => `<span class="tcard">${drop(p.c)}<small>${esc(nameOf(p.id))}</small></span>`).join('') || '<p>Stół pusty.</p>'}${!s.trick.length && s.lastTrick ? `<em>Lewę bierze: ${esc(nameOf(s.lastTrick.winner))}</em>` : ''}</div>` : '';
    const turn = `<div class="turn ${mine ? 'me' : ''}">${mine ? 'Twoja tura!' : 'Tura: ' + esc(nameOf(s.turnId))}</div>`;
    let act = '';
    if (mine && s.stage === 'bid') act = `<button class="btn red" data-k="bid" ${s.canBid ? '' : 'disabled'}>Licytuję ${s.bid + 10}</button><button class="btn ghost" data-k="fold">Pas</button>`;
    else if (mine && s.stage === 'give') act = tsel ? s.giveTo.map((id) => `<button class="btn red" data-tgive="${esc(id)}">Oddaję ${pretty(tsel)}: ${esc(nameOf(id))}</button>`).join('') : '<button class="btn red" disabled>Wybierz kartę do oddania</button>';
    else if (mine && s.stage === 'declare') {
      const vals = []; for (let v = s.bid; v <= s.maxDeclare; v += 10) vals.push(v);
      act = `<div class="lbl">Za ile grasz?</div><div class="seg wrap">${vals.map((v) => `<button data-tdecl="${v}">${v}</button>`).join('')}</div>`;
    } else if (mine) {
      act = `<button class="btn red" data-tplay="0" ${tsel ? '' : 'disabled'}>${tsel ? 'Zagraj' : 'Wybierz kartę'}</button>${tsel && s.meldable.includes(tsel) ? `<button class="btn" data-tplay="1">Melduję ${SYM[suit(tsel)]} i zagrywam</button>` : ''}`;
    }
    const cards = s.hand.map((c) => face(c, `${tsel === c ? 'sel ' : ''}${mine && ['give', 'play'].includes(s.stage) && !s.legal.includes(c) ? 'dim' : ''}`, `data-tys="${c}"`)).join('');
    const myCards = playing ? `<div class="lbl">Twoje karty (${s.hand.length})</div><div class="hand center">${cards}</div>` : '';
    const skip = x.isHost && !mine ? '<button class="back" data-k="skip">⏭ Pomiń turę (gdy ktoś się zawiesił)</button>' : '';
    return `${board}${turn}${info}${musik}${felt}${myCards}${dock(act)}${logs}${skip}`;
  }

  function bind(root, x) {
    const { s, me, send, rerender } = x;
    const mine = !s.over && (s.kind === 'duren' ? s.legal.length > 0 : s.turnId === me);
    const all = (q, fn) => root.querySelectorAll(q).forEach((b) => { b.onclick = () => fn(b); });
    const play = (extra) => { const cards = sel.slice(); sel = []; send(Object.assign({ t: 'k', a: 'play', cards }, extra)); };
    const choose = (c) => {
      if (sel.includes(c)) sel = sel.filter((v) => v !== c);
      else if (s.kind === 'duren' && s.table.length) { if (s.legal.includes(c)) sel = [c]; }
      else if (s.kind === 'oszust') { if (sel.length < 4) sel.push(c); }
      else if (sel.length && rank(c) === rank(sel[0]) && !s.drew) sel.push(c);
      else if (s.legal.includes(c)) sel = [c];
      rerender();
    };
    root.querySelectorAll('[data-card]').forEach((b) => {
      if (!mine || s.kind === 'piotrus') return;
      const c = b.dataset.card;
      let y0 = null; let up = false; let dragged = false;
      b.onclick = () => { if (!dragged) choose(c); dragged = false; };
      // przeciągnięcie w górę zagrywa, jeśli to jednoznaczny ruch
      b.onpointerdown = (e) => { y0 = e.clientY; up = false; dragged = false; };
      b.onpointermove = (e) => {
        if (y0 === null) return;
        const dy = e.clientY - y0;
        if (dy < -12) { if (!dragged) { dragged = true; try { b.setPointerCapture(e.pointerId); } catch (x2) { /* ignore */ } } b.style.translate = `0 ${dy}px`; up = dy < -60; }
      };
      b.onpointerup = () => {
        y0 = null; b.style.translate = '';
        if (!up) { if (dragged) { dragged = false; choose(c); } return; }
        if (!sel.includes(c)) choose(c);
        // Oszust, As i Walet wymagają jeszcze wyboru pod spodem
        const simple = s.kind !== 'oszust' && !(s.kind === 'makao' && ['A', 'J'].includes(rank(c)));
        const btn = document.querySelector('[data-k="play"]:not([disabled])');
        if (simple && sel.includes(c) && btn) btn.click();
      };
      b.onpointercancel = () => { y0 = null; dragged = false; b.style.translate = ''; };
    });
    // w Kencie liczy się refleks, więc reagujemy od razu na dotknięcie
    const quick = (q, fn) => root.querySelectorAll(q).forEach((b) => { b.onpointerdown = (e) => { e.preventDefault(); fn(b); }; });
    const swap = () => {
      if (sel.length && take) { send({ t: 'k', a: 'swap', give: sel[0], take }); sel = []; take = null; }
      rerender();
    };
    quick('[data-kgive]', (b) => { sel = sel[0] === b.dataset.kgive ? [] : [b.dataset.kgive]; swap(); });
    quick('[data-ktake]', (b) => { take = take === b.dataset.ktake ? null : b.dataset.ktake; swap(); });
    all('[data-kontra]', (b) => send({ t: 'k', a: 'kontra', team: Number(b.dataset.kontra) }));
    all('[data-on]', (b) => play({ on: b.dataset.on }));
    const love = (guess) => { if (!pickL) return; send({ t: 'k', a: 'play', card: s.hand[pickL.i], target: pickL.target, guess }); pickL = null; };
    all('[data-love]', (b) => {
      const i = Number(b.dataset.love);
      if (!s.legal.includes(s.hand[i])) return;
      const targets = s.targets[s.hand[i]] || [];
      pickL = pickL && pickL.i === i ? null : { i, target: targets.length === 1 ? targets[0] : null };
      rerender();
    });
    all('[data-target]', (b) => { pickL.target = b.dataset.target; rerender(); });
    all('[data-guess]', (b) => love(Number(b.dataset.guess)));
    all('[data-love-play]', () => love());
    all('[data-lok]', (b) => { lshut.add(b.dataset.lok); rerender(); });
    all('[data-lhelp]', () => { lhelp = !lhelp; rerender(); });
    all('[data-lclose]', (b) => { b.onclick = (e) => { if (e.target === b) { lhelp = false; rerender(); } }; });
    all('[data-tys]', (b) => { const c = b.dataset.tys; if (!s.legal.includes(c)) return; tsel = tsel === c ? null : c; rerender(); });
    all('[data-tgive]', (b) => { const card = tsel; tsel = null; send({ t: 'k', a: 'give', card, to: b.dataset.tgive }); });
    all('[data-tdecl]', (b) => send({ t: 'k', a: 'declare', v: Number(b.dataset.tdecl) }));
    all('[data-tplay]', (b) => { const card = tsel; tsel = null; send({ t: 'k', a: 'play', cards: [card], meld: b.dataset.tplay === '1' }); });
    all('[data-suit]', (b) => play({ suit: b.dataset.suit }));
    all('[data-ask]', (b) => play({ rank: b.dataset.ask || null }));
    all('[data-claim]', (b) => play({ rank: b.dataset.claim }));
    all('[data-pick]', (b) => send({ t: 'k', a: 'pick', i: Number(b.dataset.pick) }));
    all('[data-k]', async (b) => {
      const a = b.dataset.k;
      if (a === 'play') return play();
      if (a === 'check') return send({ t: 'k', a, n: s.moves });
      if (a === 'skip' && !await window.FX.ask(s.kind === 'kent' ? 'Wymienić karty na stole?' : 'Pominąć turę tego gracza?')) return;
      send({ t: 'k', a });
    });
  }

  window.CardsUI = { html, bind };
})();

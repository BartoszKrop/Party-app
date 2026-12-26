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

  // Animacje: każda karta ma czas pojawienia się, więc odświeżenie ekranu nie zaczyna ruchu od nowa.
  let born = {}; let touched = {}; let fresh = 0;
  function anim(key, cls) {
    const now = Date.now();
    touched[key] = born[key] || now + 55 * fresh++;
    const age = now - touched[key];
    return age < 600 ? { cls, st: `style="animation-delay:${-age}ms"` } : { cls: '', st: '' };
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
    if (selRound !== x.round) { sel = []; take = null; selRound = x.round; born = {}; }
    touched = {}; fresh = 0;
    const out = page(x);
    born = touched;
    return out;
  }
  function page(x) {
    const { s, me, esc, nameOf } = x;
    if (s.kind === 'kent') return kent(x);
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

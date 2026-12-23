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

  function face(c, cls, attr) {
    const tag = attr ? 'button' : 'span';
    if (c === 'JK') return `<${tag} class="pc jk ${cls || ''}" ${attr || ''}><b>🃏</b><i>Piotruś</i></${tag}>`;
    return `<${tag} class="pc${red(suit(c))} ${cls || ''}" ${attr || ''}><b>${rank(c)}</b><i>${SYM[suit(c)]}</i></${tag}>`;
  }
  const backs = (n) => `<span class="stack"><span class="pc bk"></span><em>${n}</em></span>`;

  function html(x) {
    const { s, me, esc, nameOf } = x;
    if (selRound !== x.round) { sel = []; selRound = x.round; }
    const mine = !s.over && s.turnId === me;
    sel = mine ? sel.filter((c) => s.hand.includes(c)) : [];

    const opp = `<div class="opps">${s.seats.map((id) => `<span class="opp ${!s.over && s.turnId === id ? 'now' : ''}"><b>${esc(nameOf(id))}${id === me ? ' (ty)' : ''}</b><span>🂠 ${s.counts[id]}</span></span>`).join('')}</div>`;

    if (s.over) {
      const text = s.winner ? `${esc(nameOf(s.winner))} wygrywa!`
        : s.loser ? (s.kind === 'pan' ? `${esc(nameOf(s.loser))} zostaje Panem! 👑` : `${esc(nameOf(s.loser))} zostaje z Piotrusiem!`)
          : 'Koniec gry!';
      return `${opp}<div class="res"><div class="em">${s.winner ? '🏆' : '🃏'}</div><h2>${text}</h2></div>${oszustReveal(x)}`;
    }

    const turn = `<div class="turn ${mine ? 'me' : ''}">${mine ? 'Twoja tura!' : 'Tura: ' + esc(nameOf(s.turnId))}</div>`;
    const body = { makao, pan, oszust, piotrus }[s.kind](x, mine);
    const logs = s.log.length ? `<div class="klog">${s.log.map((l) => `<div>${l.id ? '<b>' + esc(nameOf(l.id)) + '</b> ' : ''}${esc(pretty(l.txt))}</div>`).join('')}</div>` : '';
    const skip = x.isHost && !mine ? '<button class="back" data-k="skip">⏭ Pomiń turę (gdy ktoś się zawiesił)</button>' : '';
    return `${opp}${turn}${body}${logs}${skip}`;
  }

  function hand(x, mine) {
    const { s } = x;
    const legal = s.legal || null;
    const cards = s.hand.map((c) => {
      const picked = sel.includes(c);
      const same = sel.length && rank(c) === rank(sel[0]);
      const dim = mine && legal && !picked && !same && !legal.includes(c);
      return face(c, (picked ? 'sel ' : '') + (dim ? 'dim' : ''), `data-card="${c}"`);
    }).join('');
    return `<div class="lbl">Twoje karty (${s.hand.length})</div><div class="hand">${cards || '<p>Nie masz już kart 🎉</p>'}</div>`;
  }

  function makao(x, mine) {
    const { s, me, esc, nameOf } = x;
    const notes = [];
    if (s.pendDraw) notes.push(`⚔️ Do wzięcia: <b>${s.pendDraw}</b> (albo przebij 2, 3 lub królem ♥/♠)`);
    if (s.pendSkip) notes.push(`⏸ Czekanie: <b>${s.pendSkip}</b> (albo przebij czwórką)`);
    if (s.suit) notes.push(`As żąda koloru: <b class="suit${red(s.suit)}">${SYM[s.suit]}</b>`);
    if (s.ask) notes.push(`Walet żąda: <b>${s.ask}</b>`);
    const table = `<div class="felt">${backs(s.deckN)}${face(s.top, 'big')}</div>${notes.map((n) => `<div class="note">${n}</div>`).join('')}`;
    const call = !s.catchable ? '' : s.catchable === me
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
    return `${table}${call}${hand(x, mine)}${act}`;
  }

  function pan(x, mine) {
    const { s } = x;
    const table = `<div class="felt">${s.pileN ? `<span class="fan">${s.pile.map((c) => face(c)).join('')}</span><em>stos: ${s.pileN}</em>` : '<p>Stos pusty. Zaczyna 9♥.</p>'}</div>`;
    const act = mine ? `<button class="btn red" data-k="play" ${sel.length === 1 || sel.length >= 3 ? '' : 'disabled'}>${sel.length === 2 ? 'Dobierz trzecią albo zostaw jedną' : sel.length ? 'Zagraj' : 'Wybierz kartę'}</button>
      ${s.pileN > 1 ? `<button class="btn ghost" data-k="take">Biorę ${Math.min(3, s.pileN - 1)} ze stosu</button>` : ''}` : '';
    return `${table}${hand(x, mine)}${act}`;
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
    const table = `<div class="felt">${s.pileN ? backs(s.pileN) : ''}<div class="claim">${s.claim ? `Teraz zgłaszamy<strong>${s.claim}</strong>` : 'Nowa kolejka:<br>zaczynający wybiera wartość'}</div></div>`;
    const lastTxt = s.last ? `<div class="note">${esc(nameOf(s.last.id))} położył(a): <b>${s.last.n} × „${s.claim}”</b></div>` : '';
    const check = s.last && s.last.id !== me ? `<button class="btn shout" data-k="check">🚨 Oszust! Sprawdzam</button>` : '';
    const pending = s.pendingWin ? `<div class="note">🏁 ${esc(nameOf(s.pendingWin))} nie ma już kart. Ostatnia szansa, żeby sprawdzić!</div>` : '';
    let act = '';
    if (mine) {
      if (s.pendingWin) act = '<button class="btn ghost" data-k="let">Puszczam (wygrywa)</button>';
      else if (s.claim) act = `<button class="btn red" data-k="play" ${sel.length ? '' : 'disabled'}>${sel.length ? `Kładę ${sel.length} × „${s.claim}”` : 'Wybierz 1–4 karty'}</button>`;
      else act = `<div class="lbl">${sel.length ? 'Jako co je kładziesz?' : 'Najpierw wybierz 1–4 karty'}</div><div class="seg wrap ranks">${RANKS.map((r) => `<button data-claim="${r}" ${sel.length ? '' : 'disabled'}>${r}</button>`).join('')}</div>`;
    }
    return `${oszustReveal(x)}${table}${lastTxt}${pending}${check}${hand(x, mine)}${act}`;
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
    const mine = !s.over && s.turnId === me;
    const all = (q, fn) => root.querySelectorAll(q).forEach((b) => b.addEventListener('click', () => fn(b)));
    const play = (extra) => { const cards = sel.slice(); sel = []; send(Object.assign({ t: 'k', a: 'play', cards }, extra)); };
    all('[data-card]', (b) => {
      if (!mine || s.kind === 'piotrus') return;
      const c = b.dataset.card;
      if (sel.includes(c)) sel = sel.filter((v) => v !== c);
      else if (s.kind === 'oszust') { if (sel.length < 4) sel.push(c); }
      else if (sel.length && rank(c) === rank(sel[0]) && !s.drew) sel.push(c);
      else if (s.legal.includes(c)) sel = [c];
      rerender();
    });
    all('[data-suit]', (b) => play({ suit: b.dataset.suit }));
    all('[data-ask]', (b) => play({ rank: b.dataset.ask || null }));
    all('[data-claim]', (b) => play({ rank: b.dataset.claim }));
    all('[data-pick]', (b) => send({ t: 'k', a: 'pick', i: Number(b.dataset.pick) }));
    all('[data-k]', (b) => {
      const a = b.dataset.k;
      if (a === 'play') return play();
      if (a === 'check') return send({ t: 'k', a, n: s.moves });
      if (a === 'skip' && !window.confirm('Pominąć turę tego gracza?')) return;
      send({ t: 'k', a });
    });
  }

  window.CardsUI = { html, bind };
})();

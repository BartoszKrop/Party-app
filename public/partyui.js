'use strict';
// Widok gier rundowych: Na jednej fali, Milion ale…, Dokończ zdanie.
(function () {
  let key = ''; let since = 0;
  let dial = 50; let dragging = false; let sel = []; let pick = -1;

  // ruch tylko na początku etapu; odświeżenie ekranu nie zaczyna go od nowa
  const move = (cls, i) => {
    const age = Date.now() - since - i * 60;
    return age < 600 ? { cls, st: `style="animation-delay:${-age}ms"` } : { cls: '', st: '' };
  };

  function html(x) {
    const { s, me, esc, nameOf, ava } = x;
    const k = x.round + ':' + s.no + ':' + s.stage + ':' + (s.text || s.scale.join());
    if (k !== key) { key = k; since = Date.now(); sel = []; pick = -1; if (s.stage === 'answer') dial = 50; }
    const hero = s.heroId === me;
    const role = { fala: 'Podpowiada', milion: 'Wybiera', zdanie: 'Sędzia' }[s.kind];
    const top = `<div class="rnd"><span>${ava(s.heroId)}</span><div><small>${role} · ${s.total ? `runda ${s.no} z ${s.total}` : `gramy do ${s.goal} pkt`}</small><b>${esc(nameOf(s.heroId))}${hero ? ' (ty)' : ''}</b></div></div>`;
    const body = { fala, milion, zdanie }[s.kind](x, hero);
    const need = s.kind === 'milion' || s.seats.length === 1 ? s.seats : s.seats.filter((id) => id !== s.heroId);
    const wait = s.stage === 'answer' ? `<div class="waits">${need.map((id) => `<span class="${s.done.includes(id) ? 'ok' : ''} ${x.live.includes(id) ? '' : 'away'}">${ava(id)}</span>`).join('')}<small>gotowe: ${s.done.length}/${need.length}</small></div>` : '';
    const next = s.stage === 'reveal' && !s.over ? (x.isHost || hero ? '<div class="dock"><button class="btn red" data-p="next">Następna runda</button></div>' : '<p style="text-align:center">Zaraz następna runda…</p>') : '';
    const end = s.over ? `<div class="res"><div class="em">🏆</div><h2>${s.win.length ? (s.win.length > 1 ? 'Wygrywają: ' : 'Wygrywa: ') + s.win.map((id) => esc(nameOf(id))).join(', ') : 'Koniec gry!'}</h2></div>` : '';
    const table = s.stage === 'reveal' || s.stage === 'answer' ? `<div class="card"><b>Punkty w tej grze</b><ol class="board">${s.seats.slice().sort((a, b) => s.pts[b] - s.pts[a]).map((id) => `<li>${ava(id)}<span class="pn">${esc(nameOf(id))}</span>${s.gain[id] ? `<span class="gain">+${s.gain[id]}</span>` : ''}<span class="sc">${s.pts[id]}</span></li>`).join('')}</ol></div>` : '';
    const skip = x.isHost && !s.over && s.stage !== 'reveal' ? '<button class="back" data-p="skip">⏭ Nie czekaj na resztę (gdy ktoś się zawiesił)</button>' : '';
    return `${end}${top}${body}${wait}${next}${table}${skip}`;
  }

  // ---------- Na jednej fali ----------
  const pt = (v, r) => { const a = Math.PI * (1 - v / 100); return [100 + r * Math.cos(a), 100 - r * Math.sin(a)]; };
  function wedge(a, b, cls) {
    a = Math.max(0, a); b = Math.min(100, b);
    const [x1, y1] = pt(a, 92); const [x2, y2] = pt(b, 92);
    return `<path class="${cls}" d="M100 100L${x1.toFixed(2)} ${y1.toFixed(2)}A92 92 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)}Z"/>`;
  }
  function dialSvg(x, needle) {
    const { s } = x; const t = s.target;
    const zones = t === undefined ? '' : wedge(t - 18, t + 18, 'z2') + wedge(t - 11, t + 11, 'z3') + wedge(t - 4, t + 4, 'z4');
    const marks = s.all ? Object.entries(s.all).map(([id, v], i) => { const [a, b] = pt(v, 90); const [c, d] = pt(v, 76 - (i % 4) * 15); return `<line class="mk" x1="100" y1="100" x2="${a}" y2="${b}"/><text x="${c}" y="${d}" class="mt">${x.emoji(id)}</text>`; }).join('') : '';
    const [nx, ny] = pt(dial, 86);
    return `<svg class="dial ${needle ? 'live' : ''}" id="dial" viewBox="0 0 200 110"><path class="z0" d="M8 100A92 92 0 0 1 192 100Z"/>${zones}${marks}${needle ? `<line id="needle" x1="100" y1="100" x2="${nx}" y2="${ny}"/>` : ''}<circle class="hub" cx="100" cy="100" r="9"/></svg>`;
  }
  function fala(x, hero) {
    const { s, esc, nameOf } = x;
    const needle = s.answers;
    const ends = `<div class="ends"><b>◀ ${esc(s.scale[0])}</b><b>${esc(s.scale[1])} ▶</b></div>`;
    if (needle && s.mine !== null) dial = s.mine;
    const board = `<div class="card dialbox">${dialSvg(x, needle)}${ends}</div>`;
    if (s.stage === 'reveal') return `${board}<p style="text-align:center">Środek to 4 pkt, dalej 3 i 2. Podpowiadający dostaje średnią.</p>`;
    let act = '';
    if (hero) act = `<div class="note">Tylko ty widzisz kolorowe pole. Powiedz na głos <b>jedno skojarzenie</b>, które leży dokładnie w tym miejscu skali. Potem już nic nie dodawaj.</div>${s.canReroll ? '<button class="btn ghost" data-p="reroll">Inna skala</button>' : ''}`;
    if (needle) {
      act += s.mine === null
        ? `${hero ? '' : `<div class="note">Posłuchaj skojarzenia od: <b>${esc(nameOf(s.heroId))}</b>. Przeciągnij wskazówkę tam, gdzie według ciebie leży.</div>`}<div class="dock"><button class="btn red" data-p="dial">Tu celuję</button></div>`
        : '<button class="btn ghost" data-p="undo">✔ Zapisane. Jeszcze zmieniam</button>';
    }
    return board + act;
  }

  // ---------- Milion, ale… ----------
  function milion(x, hero) {
    const { s, esc, nameOf, ava } = x;
    const mil = s.type === 'milion';
    const m = move('drop', 0);
    const card = `<div class="deal-card ${mil ? 'mil' : 'ten'} ${m.cls}" ${m.st}><small>${mil ? 'Dostajesz 1 000 000 zł, ale…' : 'Ta osoba jest 10/10, ale…'}</small><b>${esc(s.text)}</b></div>`;
    const word = (v) => (mil ? (v ? 'Biorę!' : 'Nie biorę') : v + '/10');
    if (s.stage === 'reveal') {
      const real = s.all[s.heroId];
      return `${card}<div class="res"><p>${esc(nameOf(s.heroId))}:</p><h2 class="huge">${word(real)}</h2></div>
        <div class="card"><b>Wasze typy</b><ul class="players">${s.seats.filter((id) => id !== s.heroId && s.all[id] !== undefined).map((id) => `<li>${ava(id)}<span class="pn">${esc(nameOf(id))}</span><span class="${s.gain[id] ? 'gain' : ''}">${word(s.all[id])}</span></li>`).join('')}</ul></div>`;
    }
    if (!s.answers) return card;
    const ask = hero ? (mil ? 'Bierzesz? Odpowiedz szczerze.' : 'Ile dajesz teraz tej osobie?') : (mil ? `Czy ${esc(nameOf(s.heroId))} to weźmie?` : `Ile punktów da ${esc(nameOf(s.heroId))}?`);
    const opts = mil ? `<div class="row"><button class="btn ${s.mine === 1 ? 'pickd' : 'ghost'}" data-v="1">${hero ? 'Biorę' : 'Weźmie'}</button><button class="btn ${s.mine === 0 ? 'pickd' : 'ghost'}" data-v="0">${hero ? 'Nie biorę' : 'Nie weźmie'}</button></div>`
      : `<div class="tens">${Array.from({ length: 11 }, (_, i) => `<button data-v="${i}" class="${s.mine === i ? 'pickd' : ''}">${i}</button>`).join('')}</div>`;
    return `${card}<h2 style="text-align:center">${ask}</h2>${opts}${s.mine === null ? '' : '<p style="text-align:center">✔ Zapisane. Możesz zmienić, dopóki inni wybierają.</p>'}${s.canReroll ? '<button class="btn ghost" data-p="reroll">Inna karta</button>' : ''}`;
  }

  // ---------- Dokończ zdanie ----------
  function fill(x, cards) { // zdanie z wpisanymi odpowiedziami
    const { esc } = x;
    return x.s.text.split('____').map((t, i, a) => esc(t) + (i < a.length - 1 ? (cards && cards[i] ? `<u>${esc(cards[i])}</u>` : '<span class="gap"></span>') : '')).join('');
  }
  function zdanie(x, hero) {
    const { s, esc, nameOf } = x;
    const m = move('drop', 0);
    const red = (cards) => `<div class="redc ${m.cls}" ${m.st}>${fill(x, cards)}</div>`;
    if (s.stage === 'answer') {
      sel = sel.filter((c) => s.hand.includes(c));
      if (!s.answers) return `${red()}<div class="note">Jesteś sędzią. Przeczytaj zdanie na głos i poczekaj na białe karty.</div>${s.canReroll ? '<button class="btn ghost" data-p="reroll">Inne zdanie</button>' : ''}`;
      if (s.mine) return `${red(s.mine)}<p style="text-align:center">✔ Karta oddana. Czekamy na resztę.</p>`;
      return `${red(sel)}<div class="lbl">Twoje białe karty: wybierz ${s.need === 1 ? 'jedną' : s.need + ' (kolejność ma znaczenie)'}</div>
        <div class="whites">${s.hand.map((c, i) => { const a = move('deal', i); const n = sel.indexOf(c); return `<button class="wc ${n >= 0 ? 'sel' : ''} ${a.cls}" ${a.st} data-white="${i}">${esc(c)}${n >= 0 && s.need > 1 ? `<i>${n + 1}</i>` : ''}</button>`; }).join('')}</div>
        <div class="dock"><button class="btn red" data-p="cards" ${sel.length === s.need ? '' : 'disabled'}>Oddaję</button></div>
        ${s.canSwap ? '<button class="back" data-p="swap">Wymień wszystkie karty (raz na grę)</button>' : ''}`;
    }
    const chosen = s.stage === 'reveal' ? s.pick : pick;
    const list = `<div class="whites">${s.entries.map((e, i) => { const a = move('deal', i); return `<button class="wc ${chosen === i ? 'sel' : ''} ${a.cls}" ${a.st} ${hero && s.stage === 'judge' ? `data-entry="${i}"` : 'disabled'}>${e.cards.map(esc).join('<hr>')}${e.id ? `<small>${esc(nameOf(e.id))}</small>` : ''}</button>`; }).join('')}</div>`;
    if (s.stage === 'reveal') return `${red(s.entries[s.pick].cards)}<div class="res"><h2>Punkt dla: ${esc(nameOf(s.entries[s.pick].id))}!</h2></div>${list}`;
    return `${red(chosen >= 0 ? s.entries[chosen].cards : null)}<div class="note">${hero ? 'Czytaj odpowiedzi na głos. Dotknij karty, żeby zobaczyć ją w zdaniu, i wybierz najśmieszniejszą.' : `Wybiera: <b>${esc(nameOf(s.heroId))}</b>. Nie zdradzaj, która karta jest twoja.`}</div>${list}${hero ? `<div class="dock"><button class="btn red" data-p="pick" ${pick >= 0 ? '' : 'disabled'}>Ta wygrywa</button></div>` : ''}`;
  }

  function bind(root, x) {
    const { s, send, rerender } = x;
    const all = (q, fn) => root.querySelectorAll(q).forEach((b) => b.addEventListener('click', () => fn(b)));
    const go = (o) => send(Object.assign({ t: 'p' }, o));
    all('[data-v]', (b) => go({ a: 'ans', v: Number(b.dataset.v) }));
    all('[data-white]', (b) => {
      const c = s.hand[Number(b.dataset.white)];
      if (sel.includes(c)) sel = sel.filter((v) => v !== c);
      else if (s.need === 1) sel = [c];
      else if (sel.length < s.need) sel.push(c);
      rerender();
    });
    all('[data-entry]', (b) => { pick = Number(b.dataset.entry); rerender(); });
    all('[data-p]', (b) => {
      const a = b.dataset.p;
      if (a === 'dial') return go({ a: 'ans', v: Math.round(dial) });
      if (a === 'cards') return go({ a: 'ans', cards: sel });
      if (a === 'pick') return go({ a: 'pick', i: pick });
      if (a === 'skip' && !window.confirm('Przejść dalej bez czekania na resztę?')) return;
      if (a === 'swap' && !window.confirm('Wymienić wszystkie białe karty? Można to zrobić raz na grę.')) return;
      go({ a });
    });
    const svg = document.getElementById('dial');
    if (!svg || !s.answers || s.mine !== null) return;
    const aim = (e) => {
      const r = svg.getBoundingClientRect(); const k = r.width / 200;
      const dx = e.clientX - (r.left + 100 * k); const dy = Math.max(0, r.top + 100 * k - e.clientY);
      dial = Math.min(100, Math.max(0, 100 * (1 - Math.atan2(dy, dx) / Math.PI)));
      const [a, b] = pt(dial, 86); const n = document.getElementById('needle');
      n.setAttribute('x2', a); n.setAttribute('y2', b);
    };
    svg.addEventListener('pointerdown', (e) => { dragging = true; svg.setPointerCapture(e.pointerId); aim(e); });
    svg.addEventListener('pointermove', (e) => { if (dragging) aim(e); });
    // w czasie przeciągania ekran się nie odświeża, więc nadrabiamy to po puszczeniu
    for (const t of ['pointerup', 'pointercancel']) svg.addEventListener(t, () => { if (dragging) { dragging = false; rerender(); } });
  }

  window.PartyUI = { html, bind, busy: () => dragging && !!document.getElementById('dial') };
})();

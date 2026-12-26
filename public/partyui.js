'use strict';
// Widok gier rundowych: Na jednej fali, Milion ale…, Dokończ zdanie, Czółko, Państwa-miasta.
(function () {
  const L = window.I18N;
  let key = ''; let since = 0;
  let dial = 50; let dragging = false; let sel = []; let pick = -1;
  let draft = []; let sent = {}; // Państwa-miasta: co wpisuję i co już dotarło na serwer

  // ruch tylko na początku etapu; odświeżenie ekranu nie zaczyna go od nowa
  const move = (cls, i) => {
    const age = Date.now() - since - i * 60;
    return age < 600 ? { cls, st: `style="animation-delay:${-age}ms"` } : { cls: '', st: '' };
  };

  function html(x) {
    ctx = x;
    const { s, me, esc, nameOf, ava } = x;
    const k = x.round + ':' + s.no + ':' + s.stage + ':' + (s.text || (s.scale ? s.scale.join() : s.letter || ''));
    if (k !== key) { key = k; since = Date.now(); sel = []; pick = -1; if (s.stage === 'answer') { dial = 50; if (s.kind === 'panstwa') { draft = s.cats.map((_, i) => s.mine[i] || ''); sent = {}; } } }
    if (s.kind === 'nuta') return ending(x) + window.NutaUI.html(x) + points(x);
    if (s.kind === 'panstwa') return panstwa(x) + ending(x) + points(x);
    const hero = s.heroId === me;
    const role = { fala: 'Podpowiada', milion: 'Wybiera', zdanie: 'Sędzia', czolko: 'Zgaduje' }[s.kind];
    const top = `<div class="rnd"><span>${ava(s.heroId)}</span><div><small>${role} · ${s.total ? `runda ${s.no} z ${s.total}` : `gramy do ${s.goal} pkt`}</small><b>${esc(nameOf(s.heroId))}${hero ? ' (ty)' : ''}</b></div></div>`;
    const body = { fala, milion, zdanie, czolko }[s.kind](x, hero);
    const need = s.kind === 'milion' || s.seats.length === 1 ? s.seats : s.seats.filter((id) => id !== s.heroId);
    const wait = s.stage === 'answer' && !s.teams ? waits(x, need) : '';
    const next = s.stage === 'reveal' && !s.over ? (x.isHost || hero ? '<div class="dock"><button class="btn red" data-p="next">' + (s.kind === 'czolko' && s.no >= s.total ? 'Pokaż wyniki' : 'Następna runda') + '</button></div>' : '<p style="text-align:center">Zaraz następna runda…</p>') : '';
    const skip = x.isHost && !s.over && s.stage !== 'reveal' ? '<button class="back" data-p="skip">⏭ Nie czekaj na resztę (gdy ktoś się zawiesił)</button>' : '';
    return `${ending(x)}${top}${body}${wait}${next}${points(x)}${skip}`;
  }
  // rząd twarzy, a gdy brakuje jednej czy dwóch osób, także po imieniu
  function waits(x, need) {
    const { s, ava } = x;
    const left = need.filter((id) => !s.done.includes(id) && x.live.includes(id));
    return `<div class="waits">${need.map((id) => `<span data-key="${x.esc(id)}" class="${s.done.includes(id) ? 'ok' : ''} ${x.live.includes(id) ? '' : 'away'}">${ava(id)}</span>`).join('')}<small>gotowe: ${s.done.length}/${need.length}</small></div>${x.waitFor(left)}`;
  }
  function ending(x) {
    const { s, esc, nameOf } = x;
    if (!s.over) return '';
    const rows = s.seats.slice().sort((a, b) => s.pts[b] - s.pts[a]).map((id) => ({ id, score: s.pts[id] }));
    return `<div class="res"><h2>${s.win.length ? (s.win.length > 1 ? 'Wygrywają: ' : 'Wygrywa: ') + s.win.map((id) => esc(nameOf(id))).join(', ') : 'Koniec gry!'}</h2></div>${s.teams ? '' : `<div class="card">${x.podium(rows)}</div>`}`;
  }
  function points({ s, esc, nameOf, ava }) {
    if (!['reveal', 'answer', 'ready', 'side'].includes(s.stage)) return '';
    const max = Math.max(1, ...Object.values(s.pts));
    const bar = (key, face, name, n, gain) => `<div class="bar" data-key="${esc(key)}">${face}<b>${name}</b><i><i style="width:${Math.round(100 * n / max)}%"></i></i>${gain ? `<em class="plus">+${gain}</em>` : ''}<span data-to="${n}" data-from="${n - (gain || 0)}">${n}</span></div>`;
    if (s.teams) {
      return `<div class="card bars"><b>Drużyny</b>${['a', 'b'].map((t) => { const ids = s.seats.filter((id) => s.teams[id] === t); return bar('team' + t, `<span class="avs">${ids.map(ava).join('')}</span>`, ids.map((id) => esc(nameOf(id))).join(', '), s.teamPts[t]); }).join('')}</div>`;
    }
    return `<div class="card bars"><b>Punkty w tej grze</b>${s.seats.slice().sort((a, b) => s.pts[b] - s.pts[a]).map((id) => bar(id, ava(id), esc(nameOf(id)), s.pts[id], s.gain[id])).join('')}</div>`;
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
    const marks = s.all ? Object.entries(s.all).map(([id, v], i) => { const [a, b] = pt(v, 90); const [c, d] = pt(v, 76 - (i % 4) * 15); return `<g class="seq" style="--i:${i + 2}"><line class="mk" x1="100" y1="100" x2="${a}" y2="${b}"/><g class="mt" transform="translate(${(c - 8).toFixed(1)} ${(d - 8).toFixed(1)}) scale(.4)">${x.emoji(id).replace(/^<svg[^>]*>|<\/svg>$/g, '')}</g></g>`; }).join('') : '';
    const [nx, ny] = pt(dial, 86);
    // przy odsłonięciu zasłona zjeżdża z pola
    const cover = s.stage === 'reveal' ? '<path class="cover" d="M8 100A92 92 0 0 1 192 100Z"/>' : '';
    const team = s.aim === null || s.aim === undefined ? '' : (() => { const [a, b] = pt(s.aim, 86); return `<line class="aim" x1="100" y1="100" x2="${a}" y2="${b}"/>`; })();
    return `<svg class="dial ${needle ? 'live' : ''}" id="dial" viewBox="0 0 200 110"><path class="z0" d="M8 100A92 92 0 0 1 192 100Z"/>${zones}${cover}${marks}${team}${needle ? `<line id="needle" x1="100" y1="100" x2="${nx}" y2="${ny}"/>` : ''}<circle class="hub" cx="100" cy="100" r="9"/></svg>`;
  }
  function fala(x, hero) {
    const { s, esc, nameOf } = x;
    const needle = s.answers && s.stage === 'answer';
    const ends = `<div class="ends"><b>◀ ${esc(s.scale[0])}</b><b>${esc(s.scale[1])} ▶</b></div>`;
    if (needle && s.mine !== null) dial = s.mine;
    const board = `<div class="card dialbox">${dialSvg(x, needle)}${ends}</div>`;
    if (s.stage === 'reveal') return `${board}<p class="mid">${s.teams ? `Środek to 4 pkt, dalej 3 i 2.${s.side ? ' Przeciwnicy obstawili: ' + (s.side < 0 ? 'w lewo.' : 'w prawo.') : ''}` : 'Środek to 4 pkt, dalej 3 i 2. Podpowiadający dostaje średnią.'}</p>`;
    if (s.stage === 'side') {
      return `${board}<div class="note">Strzał drużyny jest zaznaczony. ${s.answers ? 'Gdzie naprawdę jest środek: bardziej w lewo czy w prawo?' : 'Przeciwnicy obstawiają stronę…'}</div>${s.answers ? '<div class="row"><button class="btn" data-side="-1">◀ W lewo</button><button class="btn" data-side="1">W prawo ▶</button></div>' : ''}`;
    }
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
        <div class="card"><b>Wasze typy</b><ul class="players">${s.seats.filter((id) => id !== s.heroId && s.all[id] !== undefined).map((id, i) => `<li class="seq" style="--i:${i + 1}">${ava(id)}<span class="pn">${esc(nameOf(id))}</span><span class="${s.gain[id] ? 'gain' : ''}">${word(s.all[id])}</span></li>`).join('')}</ul></div>`;
    }
    if (!s.answers) return card;
    const ask = hero ? (mil ? 'Bierzesz? Odpowiedz szczerze.' : 'Ile dajesz teraz tej osobie?') : (mil ? `Czy ${esc(nameOf(s.heroId))} to weźmie?` : `Ile punktów da ${esc(nameOf(s.heroId))}?`);
    const opts = mil ? `<div class="row"><button class="btn ${s.mine === 1 ? 'pickd' : 'ghost'}" data-v="1">${hero ? 'Biorę' : 'Weźmie'}</button><button class="btn ${s.mine === 0 ? 'pickd' : 'ghost'}" data-v="0">${hero ? 'Nie biorę' : 'Nie weźmie'}</button></div>`
      : `<div class="tens">${Array.from({ length: 11 }, (_, i) => `<button data-v="${i}" class="${s.mine === i ? 'pickd' : ''}">${i}</button>`).join('')}</div>`;
    return `${card}<h2 style="text-align:center">${ask}</h2>${opts}${s.mine === null ? '' : '<p style="text-align:center">✔ Zapisane. Możesz zmienić, dopóki inni wybierają.</p>'}${s.canReroll ? '<button class="btn ghost" data-p="reroll">Inna karta</button>' : ''}`;
  }

  // ---------- Dokończ zdanie ----------
  const white = (x, c) => L.mark(x.esc(c)); // biała karta w moim języku
  function fill(x, cards) { // zdanie z wpisanymi odpowiedziami
    const { esc } = x;
    return x.s.text.replace(/[\uE000\uE001]/g, '').split('____').map((t, i, a) => L.mark(esc(t)) + (i < a.length - 1 ? (cards && cards[i] ? `<u>${white(x, cards[i])}</u>` : '<span class="gap"></span>') : '')).join('');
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
        <div class="whites">${s.hand.map((c, i) => { const a = move('deal', i); const n = sel.indexOf(c); return `<button class="wc ${n >= 0 ? 'sel' : ''} ${a.cls}" ${a.st} data-white="${i}">${white(x, c)}${n >= 0 && s.need > 1 ? `<i>${n + 1}</i>` : ''}</button>`; }).join('')}</div>
        <div class="dock"><button class="btn red" data-p="cards" ${sel.length === s.need ? '' : 'disabled'}>Oddaję</button></div>
        ${s.canSwap ? '<button class="back" data-p="swap">Wymień wszystkie karty (raz na grę)</button>' : ''}`;
    }
    const chosen = s.stage === 'reveal' ? s.pick : pick;
    const list = `<div class="whites">${s.entries.map((e, i) => { return `<button class="wc seq ${chosen === i ? 'sel' : ''}" style="--i:${i}" ${hero && s.stage === 'judge' ? `data-entry="${i}"` : 'disabled'}>${e.cards.map((c) => white(x, c)).join('<hr>')}${e.id ? `<small>${esc(nameOf(e.id))}</small>` : s.stage === 'reveal' ? '<small>losowa karta</small>' : ''}</button>`; }).join('')}</div>`;
    if (s.stage === 'reveal') return `${red(s.entries[s.pick].cards)}<div class="res"><h2>${s.entries[s.pick].id ? `Punkt dla: ${esc(nameOf(s.entries[s.pick].id))}!` : 'Wygrała losowa karta, nikt nie dostaje punktu!'}</h2></div>${list}`;
    return `${red(chosen >= 0 ? s.entries[chosen].cards : null)}<div class="note">${hero ? 'Czytaj odpowiedzi na głos. Dotknij karty, żeby zobaczyć ją w zdaniu, i wybierz najśmieszniejszą.' : `Wybiera: <b>${esc(nameOf(s.heroId))}</b>. Nie zdradzaj, która karta jest twoja.`}${s.seats.length <= 4 ? ' Jedna odpowiedź jest losowa, od nikogo.' : ''}</div>${list}${hero ? `<div class="dock"><button class="btn red" data-p="pick" ${pick >= 0 ? '' : 'disabled'}>Ta wygrywa</button></div>` : ''}`;
  }

  // ---------- Czółko: czujnik ruchu ----------
  // Telefon przy czole stoi pionowo. Ekran w dół = zgadnięte, ekran w górę = pas.
  let ctx = null; let seen = false; let up = { x: 0, y: 0, z: 1 }; // up: gdzie jest góra, w układzie telefonu
  let setup = ''; let stillAt = 0; let armed = false; let flip = false;
  const DOE = window.DeviceOrientationEvent;
  function onMotion(e) {
    if (e.beta === null || e.beta === undefined || e.gamma === null) return;
    const b = e.beta * Math.PI / 180; const g = e.gamma * Math.PI / 180;
    up = { x: -Math.cos(b) * Math.sin(g), y: Math.sin(b), z: Math.cos(b) * Math.cos(g) };
    seen = true;
    sense();
  }
  const listen = () => { window.removeEventListener('deviceorientation', onMotion); window.addEventListener('deviceorientation', onMotion); };
  listen();
  function sense() {
    const el = document.querySelector('.fs.head.mine');
    if (!el || !ctx || !seen) { stillAt = 0; return; }
    // przy zablokowanym obrocie ekranu napis sam ustawia się górą do góry
    if (Math.abs(up.x) > 0.6 && flip !== up.x < 0) { flip = up.x < 0; el.classList.toggle('czflip', flip); }
    const s = ctx.s;
    if (s.stage === 'ready') {
      const still = Math.abs(up.z) < 0.4 && Math.abs(up.y) < 0.5;
      if (!still) stillAt = 0;
      else if (!stillAt) stillAt = Date.now();
      else if (Date.now() - stillAt > 700) begin();
      return;
    }
    if (s.stage !== 'go' || ctx.left() > s.time) { armed = false; return; }
    if (Math.abs(up.z) < 0.35) armed = true; // trzeba wrócić do pionu przed następnym kiwnięciem
    else if (armed && Math.abs(up.z) > 0.64) { armed = false; ctx.send({ t: 'p', a: 'word', ok: up.z < 0, n: s.words.length }); }
  }
  function begin() { setup = ''; stillAt = 0; armed = false; ctx.send({ t: 'p', a: 'go', tilt: seen }); }
  // dotknięcie „Start”: pełny ekran i zgoda na czujnik (iPhone) muszą ruszyć od razu
  function prepare(x) {
    const k = key;
    const ask = DOE && typeof DOE.requestPermission === 'function' ? DOE.requestPermission().catch(() => 'denied') : null;
    x.goFullscreen(true);
    const wait = () => { setup = k; stillAt = 0; x.rerender(); };
    if (!ask) { if (seen) wait(); else begin(); return; }
    ask.then((r) => {
      if (key !== k || ctx.s.stage !== 'ready') return;
      if (r !== 'granted') { begin(); return; }
      listen(); wait();
      setTimeout(() => { if (!seen && setup === k && key === k) begin(); }, 1500);
    });
  }

  // ---------- Czółko ----------
  const secs = (ms) => Math.max(0, Math.ceil(ms / 1000));
  let wide = false; let endTap = 0; // pełny ekran u tłumaczących; „Koniec” działa po dwóch dotknięciach
  // hasło tak duże, jak tylko się zmieści (w poziomie też, po złamaniu na wiersze)
  function fit() {
    const box = document.querySelector('.fitbox'); const el = box && box.firstElementChild;
    if (!el) return;
    let lo = 16; let hi = 600;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1; el.style.fontSize = m + 'px';
      if (el.offsetWidth <= box.clientWidth && el.offsetHeight <= box.clientHeight && el.scrollWidth <= el.offsetWidth + 1) lo = m; else hi = m;
    }
    el.style.fontSize = lo + 'px';
  }
  window.addEventListener('resize', fit);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
  let lastN = 0; let hitAt = 0;
  function hit(s) { // krótki błysk koloru po zaliczeniu albo pasie
    if (s.words.length > lastN) hitAt = Date.now();
    lastN = s.words.length;
    const age = Date.now() - hitAt;
    return s.words.length && age < 700 ? [s.words[s.words.length - 1].ok ? 'hit-ok' : 'hit-no', `style="animation-delay:${-age}ms"`] : ['', ''];
  }
  function czolko(x, hero) {
    const { s, esc, nameOf } = x;
    const who = esc(nameOf(s.heroId));
    const front = s.mode !== 'reszta';
    if (s.stage === 'ready') {
      const cats = hero || x.isHost ? `<div class="lbl">Kategoria</div><div class="chips">${['', ...(s.allCats || [])].map((c) => `<button data-cat="${esc(c)}" class="${(s.pickCat || '') === c ? 'sel' : ''}">${c ? L.mark(esc(L.content(c, x.tr))) : 'Mieszanka'}</button>`).join('')}</div>` : '';
      if (hero && front && setup === key) {
        return `<div class="fs head mine ${flip ? 'czflip' : ''}"><div class="fs-in"><div class="fitbox"><span class="put">Telefon<br>do czoła</span></div><small class="corner tl">Poziomo, ekranem do reszty. Odliczanie ruszy samo.</small><button class="corner bl2" id="czstop">Anuluj</button><button class="corner br" id="cznow">Zacznij teraz</button></div></div>`;
      }
      return cats + (hero
        ? `<div class="note">${front ? '<b>Trzymaj telefon poziomo przy czole, ekranem do reszty.</b> Odliczanie ruszy, gdy go przyłożysz. Oni tłumaczą, ty zgadujesz.' : 'Hasła zobaczą tylko inni, na swoich telefonach. Nie zaglądaj im w ekran! Oni tłumaczą, ty zgadujesz.'}</div>${front ? '<div class="nods"><div class="y"><b>Ekran w dół</b>Zgadnięte</div><div><b>Ekran w górę</b>Pas</div></div><p style="text-align:center">Po każdym kiwnięciu wróć telefonem do pionu. Jeśli iPhone zapyta o dostęp do ruchu, pozwól.</p>' : ''}<div class="dock"><button class="btn red" ${front ? 'id="czgo"' : 'data-p="go"'}>Start, ${s.time / 1000} sekund</button></div>`
        : `<div class="note">Zaraz zgaduje <b>${who}</b>. Hasło zobaczysz tu, u siebie. Tłumacz bez użycia słów z hasła. Gdy zgadnie, dotknij „Zgadnięte”.</div>`);
    }
    if (s.stage === 'reveal') {
      const ok = s.words.filter((w) => w.ok).length;
      return `<div class="res"><p>${who} zgaduje:</p><h2 class="huge">${ok}</h2></div>${s.words.length ? `<div class="card"><ul class="players">${s.words.map((w, i) => { const mark = w.ok ? '✔' : w.late ? 'czas' : 'pas'; return `<li><span class="pn">${esc(w.word)}</span>${s.over || !s.inGame ? `<span class="${w.ok ? 'gain' : 'fl'}">${mark}</span>` : `<button class="fixw ${w.ok ? 'on' : ''}" data-fix="${i}" aria-label="Zmień wynik: ${esc(w.word)}">${mark}</button>`}</li>`; }).join('')}</ul></div>${s.over || !s.inGame ? '' : '<p style="text-align:center">Coś się źle policzyło? Dotknij wyniku przy haśle.</p>'}` : ''}`;
    }
    const ms = x.left(); const count = ms > s.time;
    const score = s.words.filter((w) => w.ok).length;
    const clock = `<b class="ptimer" data-clock="${count ? 'count' : 'left'}">${secs(count ? ms - s.time : ms)}</b>`;
    const alone = s.seats.length === 1;
    const judge = `<div class="dock"><div class="row"><button class="btn ghost" data-word="0">Pas</button><button class="btn okb" data-word="1">Zgadnięte ✔</button></div></div>`;
    if (hero && front && (!alone || seen)) {
      const [cls, st] = hit(s);
      return `<div class="fs head mine ${flip ? 'czflip' : ''} ${cls}" ${st}><div class="fs-in">${count
        ? `<div class="fitbox count"><b class="ptimer" data-clock="count">${secs(ms - s.time)}</b></div><small class="corner bl">Telefon do czoła, ekranem do reszty</small>`
        : `<div class="fitbox"><span>${esc(s.word)}</span></div><span class="corner tl">${clock}</span><b class="corner tr">✔ ${score}</b><small class="corner bl">${esc(s.cat)}</small><button class="corner br" data-p="end">Koniec</button>${cls ? `<div class="verdict ${cls === 'hit-ok' ? 'y' : ''}" ${st}>${cls === 'hit-ok' ? 'Dobrze!' : 'Pas'}</div>` : ''}`}</div></div>`;
    }
    if (wide && !count && !hero && s.inGame) {
      const [cls, st] = hit(s);
      return `<div class="fs head up ${cls}" ${st}><div class="upbar">${clock}<span>${esc(s.cat)}</span><button id="czsmall" aria-label="Zamknij pełny ekran">✕</button></div><div class="fitbox"><span>${esc(s.word)}</span></div><div class="uprow"><button data-word="0">Pas</button><button data-word="1">Zgadnięte</button></div></div>`;
    }
    if (count) return `<div class="card heads">${clock}<p>${hero ? 'Przygotuj się!' : 'Zaraz pojawi się hasło.'}</p></div>`;
    if (hero && !alone) return `<div class="card heads">${clock}<p>Kategoria: <b>${esc(s.cat)}</b></p><p>Zgadnięte: <b>${score}</b></p></div><button class="btn ghost" data-word="0">Pas, następne</button><button class="back" data-p="end">Zakończ wcześniej</button>`;
    return `<div class="card heads">${clock}<p>${esc(s.cat)}</p><span class="hw">${esc(s.word)}</span><p>Zgadnięte: <b>${score}</b></p></div>${s.tilt && !hero ? `<p style="text-align:center">${who} zalicza hasła, kiwając telefonem. Przyciski są na zapas.</p>` : ''}${s.inGame ? judge : ''}${s.inGame && !hero ? '<button class="btn ghost" id="czwide">Na cały ekran</button>' : ''}`;
  }

  // ---------- Państwa-miasta ----------
  function panstwa(x) {
    const { s, me, esc, nameOf, ava } = x;
    const spin = s.stage === 'answer' && x.left() > 120000;
    if (spin) {
      const reel = [...'MKPSBTWDLRGZ', s.letter];
      return `<div class="drum" data-key="d${s.no}${esc(s.letter)}"><div>${reel.map((l) => `<b>${esc(l)}</b>`).join('')}</div></div><p class="mid">Losujemy literę…</p>`;
    }
    const top = `<div class="letter"><b>${esc(s.letter)}</b><div><small>runda ${s.no} z ${s.total}</small>${s.stage === 'answer' ? '<span class="ptimer" data-clock="stop"></span>' : s.stage === 'check' ? '<b>Sprawdzamy</b>' : '<b>Punkty</b>'}</div></div>`;
    if (s.stage === 'answer') {
      const wait = waits(x, s.seats);
      const host = x.isHost ? `${s.canReroll ? '<button class="btn ghost" data-p="reroll">Inna litera</button>' : ''}<button class="back" data-p="skip">⏭ Kończymy pisanie teraz</button>` : '';
      if (!s.inGame) return top + wait + host;
      const fin = s.done.includes(me);
      return `${top}<div class="card pm">${s.cats.map((c, i) => `<label><span>${esc(c)}</span><input data-pm="${i}" data-no="${s.no}${esc(s.letter)}" maxlength="40" value="${esc(draft[i] || '')}" placeholder="${esc(s.letter)}…" autocomplete="off" autocapitalize="sentences" spellcheck="false" enterkeyhint="next"></label>`).join('')}</div>
        ${fin ? '<p style="text-align:center">✔ Gotowe. Możesz jeszcze poprawiać, dopóki leci czas.</p>' : `<button class="btn red" id="pmstop">${s.done.length ? 'Gotowe' : 'STOP!'}</button>`}${wait}${host}`;
    }
    const shown = s.stage === 'check';
    if (shown) twins(x);
    const table = s.cats.map((c, i) => (shown && i !== s.ci ? '' : `<div class="card pmc" data-key="c${i}"><div class="lbl">${esc(c)}${shown ? ` <small>${s.ci + 1}/${s.cats.length}</small>` : ''}</div>${s.table[i].map((g) => {
      const own = g.ids.includes(me); const voted = g.votes.includes(me);
      return `<div class="pmr seq ${g.ok ? '' : 'no'}" style="--i:${s.table[i].indexOf(g)}" data-key="${esc(g.key)}"><div><b>${g.texts.map((t) => L.user(t.text, t.lang)).join(' / ')}</b><small>${g.ids.map((id) => esc(nameOf(id))).join(', ')}${g.letter ? '' : ' · zła litera'}</small></div><span class="${g.pts ? 'gain' : 'fl'}">${g.pts}</span>${shown && s.inGame && !own && g.letter ? `<button class="${voted ? 'on' : ''}" data-bad="${i}" data-key="${esc(g.key)}" aria-label="Nie uznaję: ${L.mark(esc(g.text))}">👎${g.votes.length ? ' ' + g.votes.length : ''}</button>` : g.votes.length ? `<span class="fl">👎 ${g.votes.length}</span>` : ''}</div>`;
    }).join('') || '<p>Nikt nic nie wpisał.</p>'}</div>`)).join('');
    const go = s.over ? '' : x.isHost ? `<div class="dock"><button class="btn red" data-p="next">${shown ? (s.ci < s.cats.length - 1 ? 'Następna kategoria' : 'Zatwierdź punkty') : 'Następna litera'}</button></div>` : `<p style="text-align:center">${shown ? 'Gospodarz zatwierdzi punkty.' : 'Zaraz następna litera…'}</p>`;
    return shown ? `${top}<div class="note">Coś nie pasuje? Dotknij 👎. Odpowiedź odpada, gdy nie uzna jej ponad połowa pozostałych.</div>${table}${go}` : `${top}${go}`;
  }
  // To samo słowo w dwóch językach („Polska” i „Polen”): zgłaszamy serwerowi, żeby policzył je jako powtórkę.
  const told = new Set();
  const plain = (t) => L.low(t).replace(/^(der|die|das|the|an?) /, '').replace(/[.!]$/, '');
  function twins(x) {
    const { s } = x; const mine = L.lang();
    if (!s.inGame) return;
    s.table.forEach((list, i) => {
      const seen = new Map();
      for (const g of list) for (const t of g.letter ? g.texts : []) {
        const local = t.lang === mine ? t.text : L.machine(t.text, t.lang);
        const k = local && plain(local); const old = k && seen.get(k);
        if (!old) { if (k) seen.set(k, g); continue; }
        const id = `${x.round}:${s.no}:${i}:${g.key}:${old.key}`;
        if (old === g || told.has(id)) continue;
        told.add(id); setTimeout(() => x.send({ t: 'p', a: 'same', i, k1: old.key, k2: g.key }));
      }
    });
  }
  // dosyła wpisane słowa; co chwilę i zawsze tuż przed końcem czasu
  function flush(s, send) {
    if (s.stage !== 'answer' || !s.inGame) return;
    draft.forEach((v, i) => {
      const k = s.no + s.letter + i;
      if ((sent[k] === undefined ? s.mine[i] || '' : sent[k]) === v) return;
      sent[k] = v; send({ t: 'p', a: 'draft', i, v, no: s.no, l: s.letter });
    });
  }
  let lastSec = -1;
  function tick(state, ms, send) {
    const s = state.phase === 'show' && state.s;
    window.NutaUI.tick(s, send);
    if (!s) return;
    if (s.kind === 'czolko') {
      sense();
      const n = s.stage === 'go' && ms !== null ? secs(ms) : -1;
      const full = s.time / 1000;
      if (n !== lastSec && (n > full || (n > 0 && n <= 5))) window.UI.blip(false);
      else if (n === full && lastSec > full) window.UI.blip(true);
      lastSec = n;
    }
    if (s.kind === 'panstwa' && draft.length) flush(s, send);
    const el = document.querySelector('.ptimer');
    if (!el) return;
    if (el.dataset.clock === 'stop') { const n = secs(ms || 0); el.textContent = L.text(s.done.length ? `STOP! Zostało ${n} s` : `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')} · wypełnij wszystko i wciśnij STOP`); }
    else if (ms !== null) el.textContent = String(secs(s.kind === 'czolko' && ms > s.time ? ms - s.time : ms));
    el.classList.toggle('hot', ms !== null && ms <= 10000);
  }

  function bind(root, x) {
    const { s, send, rerender } = x;
    if (s.kind === 'nuta') window.NutaUI.bind(root, x);
    const all = (q, fn) => root.querySelectorAll(q).forEach((b) => { b.onclick = () => fn(b); });
    const go = (o) => send(Object.assign({ t: 'p' }, o));
    all('[data-side]', (b) => go({ a: 'side', v: Number(b.dataset.side) }));
    all('[data-cat]', (b) => go({ a: 'cat', v: s.allCats.find((c) => c === b.dataset.cat) || '' }));
    all('[data-v]', (b) => go({ a: 'ans', v: Number(b.dataset.v) }));
    all('[data-white]', (b) => {
      const c = s.hand[Number(b.dataset.white)];
      if (sel.includes(c)) sel = sel.filter((v) => v !== c);
      else if (s.need === 1) sel = [c];
      else if (sel.length < s.need) sel.push(c);
      rerender();
    });
    all('[data-entry]', (b) => { pick = Number(b.dataset.entry); rerender(); });
    all('[data-p]', async (b) => {
      const a = b.dataset.p;
      if (a === 'dial') return go({ a: 'ans', v: Math.round(dial) });
      if (a === 'cards') return go({ a: 'ans', cards: sel });
      if (a === 'pick') return go({ a: 'pick', i: pick });
      if (a === 'end' && b.classList.contains('corner') && Date.now() - endTap > 2500) { // palce na telefonie przy czole
        endTap = Date.now(); b.textContent = L.text('Dotknij jeszcze raz');
        setTimeout(() => { if (b.isConnected) b.textContent = L.text('Koniec'); }, 2500);
        return;
      }
      if (a === 'skip' && !await window.FX.ask('Przejść dalej bez czekania na resztę?')) return;
      if (a === 'swap' && !await window.FX.ask('Wymienić wszystkie białe karty? Można to zrobić raz na grę.')) return;
      go({ a });
    });
    all('[data-word]', (b) => go({ a: 'word', ok: b.dataset.word === '1', n: s.words.length }));
    all('[data-bad]', (b) => go({ a: 'bad', i: Number(b.dataset.bad), key: b.dataset.key }));
    all('[data-fix]', (b) => go({ a: 'fix', i: Number(b.dataset.fix) }));
    all('#czgo', () => prepare(x));
    all('#cznow', begin);
    all('#czstop', () => { setup = ''; x.leaveFullscreen(); rerender(); });
    // gest „wstecz” wyłącza pełny ekran; dotknięcie go przywraca
    root.querySelectorAll('.fs.head').forEach((el) => { el.onclick = (e) => { if (!e.target.closest('button') && !document.fullscreenElement) x.goFullscreen(el.classList.contains('mine')); }; });
    all('#czwide', () => { wide = true; x.goFullscreen(false); rerender(); });
    all('#czsmall', () => { wide = false; x.leaveFullscreen(); rerender(); });
    fit();
    const fields = [...root.querySelectorAll('[data-pm]')];
    fields.forEach((f, i) => {
      f.oninput = () => { draft[i] = f.value; };
      f.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); if (fields[i + 1]) fields[i + 1].focus(); else f.blur(); } };
    });
    all('#pmstop', () => {
      if (document.activeElement) document.activeElement.blur(); // chowa klawiaturę i pozwala odświeżyć ekran
      flush(s, send); go({ a: 'stop' });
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
    svg.onpointerdown = (e) => { dragging = true; svg.setPointerCapture(e.pointerId); aim(e); };
    svg.onpointermove = (e) => { if (dragging) aim(e); };
    // w czasie przeciągania ekran się nie odświeża, więc nadrabiamy to po puszczeniu
    svg.onpointerup = svg.onpointercancel = () => { if (dragging) { dragging = false; rerender(); } };
  }

  // Podczas pisania nie przebudowujemy ekranu, bo telefon schowałby klawiaturę.
  function busy(state) {
    if (dragging && document.getElementById('dial')) return true;
    if (window.NutaUI.busy(state)) return true;
    const a = document.activeElement; const s = state && state.phase === 'show' && state.s;
    return !!(a && a.dataset && a.dataset.pm !== undefined && s && s.kind === 'panstwa' && s.stage === 'answer' && a.dataset.no === s.no + s.letter);
  }
  // duży ekran: to, co wszyscy mogą widzieć
  function tv(x) {
    const { s, esc, nameOf } = x;
    const who = s.heroId ? `<div class="who">${esc(nameOf(s.heroId))}</div>` : '';
    if (s.kind === 'fala') return `<div class="card dialbox">${who}${dialSvg(x, false)}<div class="ends"><b>◀ ${esc(s.scale[0])}</b><b>${esc(s.scale[1])} ▶</b></div></div>`;
    if (s.kind === 'milion') return `<div class="deal-card ${s.type === 'milion' ? 'mil' : 'ten'}">${who}<b>${esc(s.text)}</b></div>`;
    if (s.kind === 'zdanie') return `<div class="redc">${who}${fill(x, s.stage === 'reveal' ? s.entries[s.pick].cards : null)}</div>`;
    if (s.kind === 'czolko') return `<div class="card mid">${who}${s.stage === 'go' ? `<b class="ptimer bigtime">${secs(x.left())}</b><p>Zgadnięte: ${s.words.filter((w) => w.ok).length}</p>` : ''}</div>`;
    if (s.kind === 'panstwa') return `<div class="letter"><b>${esc(s.letter)}</b><div><small>runda ${s.no} z ${s.total}</small></div></div>`;
    return `<div class="card mid"><div class="who">Posłuchajcie i odpowiadajcie na telefonach.</div></div>`;
  }
  window.PartyUI = { html, bind, busy, tick, tv };
})();

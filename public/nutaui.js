'use strict';
// Widok gry „Co to leci?”: odtwarzacz 10-sekundowego fragmentu i tabliczka na odpowiedź.
(function () {
  const L = window.I18N;
  let key = ''; let draft = ''; let clip = null; let playing = false; let broken = false;
  let audio = null; let timer = null;

  // ---------- dźwięk ----------
  // Jeden odtwarzacz na cały wieczór: iPhone pozwala grać temu, który ruszył od dotknięcia.
  function player() {
    if (audio) return audio;
    audio = new Audio(); audio.preload = 'auto';
    audio.addEventListener('timeupdate', progress);
    audio.addEventListener('playing', () => { broken = false; progress(); });
    for (const t of ['ended', 'pause']) audio.addEventListener(t, stop); // Safari samo pauzuje na końcu fragmentu
    audio.addEventListener('error', () => { if (clip) { broken = true; stop(); } });
    return audio;
  }
  let redraw = () => {};
  function progress() {
    if (!playing || !clip) return;
    // telefon, który nie zna zapisu #t=, zaczyna od zera
    if (audio.currentTime < clip.from - 0.5) { if (audio.readyState) audio.currentTime = clip.from; return; }
    const bar = document.getElementById('nbar');
    if (bar) bar.style.width = Math.min(100, 100 * (audio.currentTime - clip.from) / (clip.to - clip.from)) + '%';
    if (audio.currentTime >= clip.to) stop();
  }
  function stop() {
    clearInterval(timer); if (audio) audio.pause();
    if (playing) { playing = false; button(); if (broken) redraw(); }
  }
  function load(a) {
    if (clip && a && clip.url === a.url && clip.from === a.from) return;
    stop(); clip = a || null; broken = false;
    if (clip) { player().src = `${clip.url}#t=${clip.from},${clip.to}`; audio.load(); }
  }
  function play(x) {
    if (playing) return stop();
    if (!clip) return;
    const mine = clip;
    if (broken) { broken = false; audio.load(); }
    try { if (audio.readyState) audio.currentTime = clip.from; } catch (e) { /* ustawi się w progress() */ }
    playing = true; button();
    clearInterval(timer); timer = setInterval(progress, 50);
    const go = audio.play();
    const started = () => { if (x.s.stage === 'answer' && clip === mine) x.send({ t: 'p', a: 'played' }); };
    if (go) go.then(started).catch((e) => { if (clip !== mine || e.name === 'AbortError') return; broken = true; stop(); redraw(); });
    else started();
  }
  const label = () => L.text(playing ? 'Zatrzymaj' : 'Puść 10 sekund');
  function button() { // sama zmiana napisu, żeby nie zgubić wpisywanej odpowiedzi
    const b = document.getElementById('nplay'); if (b) { b.classList.toggle('on', playing); b.querySelector('b').textContent = label(); }
    const bar = document.getElementById('nbar'); if (bar && !playing) bar.style.width = '0';
  }

  // ---------- szukanie w Deezerze ----------
  // Robi to telefon gospodarza: Deezer nie odpowiada serwerom Rendera, a stronom pozwala pytać przez JSONP.
  function ask(q) {
    return new Promise((done, fail) => {
      const cb = 'dz' + Math.random().toString(36).slice(2); const el = document.createElement('script');
      const end = (fn, v) => { clearTimeout(stopAt); el.remove(); window[cb] = () => {}; fn(v); };
      const stopAt = setTimeout(() => end(fail), 8000);
      window[cb] = (j) => (j && Array.isArray(j.data) ? end(done, j.data) : end(fail));
      el.onerror = () => end(fail);
      el.src = `https://api.deezer.com/search?limit=25&output=jsonp&callback=${cb}&q=${encodeURIComponent(q)}`;
      document.head.appendChild(el);
    });
  }
  async function search({ artist, title }) {
    const t = title.replace(/\([^)]*\)/g, ' ').replace(/"/g, ' ').trim(); const good = (l) => l.filter((x) => x && x.preview);
    let list = good(await ask(`artist:"${artist}" track:"${t}"`));
    if (!list.length) list = good(await ask(`${artist} ${t}`));
    return list.slice(0, 15).map((x) => ({ title: x.title, title_short: x.title_short, link: x.link, preview: x.preview, artist: { name: x.artist && x.artist.name }, album: { title: x.album && x.album.title, cover_medium: x.album && x.album.cover_medium } }));
  }
  let searching = false; let askedAt = 0; let askedN = 0;
  function seek(s, send) {
    // to samo pytanie ponawiamy dopiero, gdy odpowiedź najwyraźniej nie dotarła
    if (!s || !s.find || searching || (s.find.n === askedN && Date.now() - askedAt < 3000)) return;
    const { n } = s.find; searching = true;
    search(s.find).catch(() => null).then((list) => { searching = false; askedN = n; askedAt = Date.now(); send({ t: 'p', a: 'found', n, list }); });
  }

  // ---------- ekran ----------
  const name = (x, o) => `<b>${L.mark(x.esc(o.artist))}</b> · ${L.mark(x.esc(o.title))}`;
  const isText = (t) => t === 'wykonawca' || t === 'tytul';
  function question(x) {
    const { q } = x.s;
    return {
      rok: ['W którym roku wyszła ta piosenka?', 'Dokładny rok to 4 pkt, pomyłka o rok to 2.'],
      zakres: ['W którym roku wyszła ta piosenka?', `Zaliczamy pomyłkę do ${q.range} lat: 2 pkt. Dokładny rok: 3 pkt.`],
      dekada: ['Z której dekady jest ta piosenka?', 'Za trafienie 2 pkt.'],
      przed: [`Wyszła przed rokiem ${q.year}?`, 'Za trafienie 1 pkt.'],
      starsza: ['Jest starsza czy nowsza od tej?', 'Za trafienie 1 pkt.'],
      wykonawca: ['Kto to śpiewa?', 'Za trafienie 2 pkt. Drobne literówki nie szkodzą.'],
      przod: ['Od którego roku liczymy?', ''],
      tytul: ['Jaki to tytuł?', 'Za trafienie 2 pkt. Drobne literówki nie szkodzą.'],
    }[q.type];
  }
  function word(x, v) { // odpowiedź jako tekst
    const { q } = x.s;
    if (isText(q.type)) return L.mark(x.esc(v));
    if (q.type === 'przed') return v ? `W ${q.year} lub później` : `Przed ${q.year}`;
    if (q.type === 'starsza') return v ? 'Nowsza' : 'Starsza';
    if (q.type === 'przod') return `${v}–${v + 4}`;
    return q.type === 'dekada' ? decade(v) : String(v);
  }
  const decade = (y) => `${y}–${String(y + 9).slice(2)}`;
  const deck = (x) => (x.s.audio ? `<button class="nplay ${playing ? 'on' : ''}" id="nplay"><span class="disc"></span><b>${label()}</b><i><i id="nbar"></i></i></button>${broken ? '<p class="warnp" style="text-align:center">Nie udało się odtworzyć. Dotknij jeszcze raz albo wylosuj inną piosenkę.</p>' : ''}` : '');
  function board(x) { // tabliczka
    const { s, esc } = x; const { type } = s.q;
    const pickBtn = (v) => `<button class="btn ${s.mine === v ? 'pickd' : 'ghost'}" data-n="${v}">${word(x, v)}</button>`;
    if (type === 'przed' || type === 'starsza') return `<div class="row">${pickBtn(0)}${pickBtn(1)}</div>${s.mine === null ? '' : '<p style="text-align:center">✔ Zapisane. Możesz zmienić, dopóki inni odpowiadają.</p>'}`;
    if (type === 'dekada') return `<div class="tens ndec">${Array.from({ length: Math.floor(new Date().getFullYear() / 10) - 194 }, (_, i) => 1950 + i * 10).map((y) => `<button data-n="${y}" class="${s.mine === y ? 'pickd' : ''}">${decade(y)}</button>`).join('')}</div>${s.mine === null ? '' : '<p style="text-align:center">✔ Zapisane. Możesz zmienić, dopóki inni odpowiadają.</p>'}`;
    if (s.mine !== null) return `<div class="slate"><b>${word(x, s.mine)}</b></div><button class="btn ghost" data-p="undo">✔ Zapisane. Jeszcze zmieniam</button>`;
    const text = isText(type);
    return `<div class="slate"><input id="nans" data-no="${key}" ${text ? 'maxlength="60" autocapitalize="words"' : 'maxlength="4" inputmode="numeric" pattern="[0-9]*"'} value="${esc(draft)}" placeholder="${type === 'wykonawca' ? 'Wykonawca' : text ? 'Tytuł' : type === 'przod' ? 'Od roku' : 'Rok'}" aria-label="Twoja odpowiedź" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="done"></div><button class="btn red" id="nsend">Oddaję</button>`;
  }
  // ---------- bingo: koło i plansza ----------
  const HUES = ['#4ea8ff', '#3ed68a', '#ffc857', '#ff6fae', '#9d7bff'];
  const TAGS = () => ['50/50', 'Rok +4', 'Rok ±2', 'Wykonawca', 'Tytuł'];
  const MEANS = () => ['przed czy po, starsza czy nowsza', 'Twój rok albo do 4 lat później', 'pomyłka najwyżej o 2 lata', 'kto to śpiewa', 'nazwa piosenki'];
  // opis kolorów obok koła; po zatrzymaniu wylosowany jest wyróżniony
  const keyList = (now) => `<ul class="nkey">${TAGS().map((t, i) => `<li class="${i === now ? 'now' : ''}" style="--c:${HUES[i]}"><i></i><span><b>${t}</b><small>${MEANS()[i]}</small></span></li>`).join('')}</ul>`;
  const SPIN = 3200; let spunKey = ''; let spunAt = 0; let spinTimer = null;
  const legend = () => `<div class="blegend">${TAGS().map((t, i) => `<span><i style="background:${HUES[i]}"></i>${t}</span>`).join('')}</div>`;
  function wheel(x) { // zwraca koło i to, czy jeszcze się kręci
    const { s } = x; const k = x.round + ':' + s.no;
    if (k !== spunKey) { spunKey = k; spunAt = Date.now(); clearTimeout(spinTimer); spinTimer = setTimeout(() => redraw(), SPIN + 60); }
    const t = Date.now() - spunAt; const spinning = t < SPIN;
    const to = 4 * 360 - (s.bingo.color * 72 + 36); // strzałka u góry, na środku wylosowanego koloru
    const bg = HUES.map((h, i) => `${h} ${i * 72}deg ${(i + 1) * 72}deg`).join(',');
    return { spinning, html: `<div class="nrow"><div class="nwheel ${spinning ? '' : 'done'}"><i class="pin"></i><div style="background:conic-gradient(${bg});--to:${to}deg;animation-delay:-${Math.min(t, SPIN)}ms"></div></div>${keyList(spinning ? -1 : s.bingo.color)}</div><p class="bpick" style="color:${HUES[s.bingo.color]}"><b>${spinning ? 'Kręcimy…' : TAGS()[s.bingo.color]}</b></p>` };
  }
  function grid(x, noKey) { // noKey: opis kolorów już jest przy kole
    const b = x.s.bingo; if (!b.board) return '';
    const can = x.s.stage === 'reveal' && x.s.gain[x.me];
    return `<div class="bboard">${b.board.map((c, i) => { const on = b.marks[i]; const free = can && c === b.color && (!on || b.placed === i); return `<button style="--c:${HUES[c]}" class="${on ? 'on' : ''} ${free ? 'free' : ''} ${b.placed === i ? 'new' : ''}" ${free ? `data-cell="${i}"` : 'disabled'} aria-label="${TAGS()[c]}">${on ? '✔' : ''}</button>`; }).join('')}</div>${noKey ? '' : legend()}${can && b.placed !== null ? '<p style="text-align:center">Możesz przenieść nowy znaczek na inne pole w tym kolorze.</p>' : ''}`;
  }
  function html(x) {
    const { s, esc, nameOf, ava, isHost } = x;
    const k = x.round + ':' + s.no + ':' + s.q.type + ':' + s.stage;
    if (k !== key) { key = k; draft = ''; }
    redraw = x.rerender;
    load(s.audio);
    const [ask, hint] = question(x);
    const top = s.bingo ? `<p class="nno">runda ${s.no}</p>` : `<p class="nno">runda ${s.no} z ${s.total}</p>`;
    const w = s.bingo && (s.stage === 'load' || s.stage === 'answer') && !s.over ? wheel(x) : null;
    if (s.over) return '';
    if (s.stage === 'load') return `${top}${w ? w.html : ''}<div class="note">Losuję piosenkę…</div>`;
    if (s.stage === 'fail') return `${top}<div class="note">${s.offline ? 'Telefon gospodarza nie połączył się z Deezerem. Wyłączcie na nim blokadę reklam albo VPN.' : 'Nie udało się pobrać piosenki z Deezera.'}</div>${isHost ? '<button class="btn red" data-p="retry">Spróbuj jeszcze raz</button><button class="back" data-p="skip">Zakończ grę i pokaż wyniki</button>' : '<p style="text-align:center">Gospodarz może spróbować jeszcze raz.</p>'}`;
    if (w && w.spinning) return `${top}${w.html}${grid(x, true)}`;
    const than = s.q.type === 'starsza' ? `<div class="card than">${name(x, s.q.than)}${s.thanYear ? ` <b class="gain">${s.thanYear}</b>` : ''}</div>` : '';
    const title = `<h2 class="nask">${ask}</h2>${than}`;
    if (s.stage === 'reveal') {
      const g = s.song; const fix = isHost && isText(s.q.type);
      const bingo = s.bingo ? `${s.bingo.lines.length ? `<div class="res"><h2>Bingo! ${esc(s.bingo.lines.map(nameOf).join(', '))}</h2></div>` : ''}${grid(x)}` : '';
      return `${top}<div class="nsong">${g.cover ? `<img class="cover" src="${esc(g.cover)}" alt="" width="96" height="96">` : ''}<div><b class="ny">${g.year}</b><b>${L.mark(esc(g.title))}</b><span>${L.mark(esc(g.artist))}</span>${g.link ? `<a href="${esc(g.link)}" target="_blank" rel="noopener">Cała piosenka w Deezerze</a>` : ''}</div></div>${deck(x)}${title}${bingo}
        <div class="card"><ul class="players">${s.seats.map((id) => { const v = s.all[id]; const n = s.gain[id] || 0; return `<li>${ava(id)}<span class="pn">${esc(nameOf(id))}<small class="nsaid">${v === undefined ? 'brak odpowiedzi' : word(x, v)}</small></span>${fix && v !== undefined ? `<button class="fixw ${n ? 'on' : ''}" data-nfix="${esc(id)}" aria-label="Zmień wynik: ${esc(nameOf(id))}">${n ? '✔' : '✕'}</button>` : `<span class="${n ? 'gain' : 'fl'}">${n ? (s.bingo ? '✔' : '+' + n) : '✕'}</span>`}</li>`; }).join('')}</ul></div>
        ${fix ? '<p style="text-align:center">Coś się źle policzyło? Dotknij wyniku przy osobie.</p>' : ''}
        ${isHost ? `<div class="dock"><button class="btn red" data-p="next">${(s.bingo ? s.bingo.lines.length : s.no >= s.total) ? 'Pokaż wyniki' : s.bingo ? 'Zakręć kołem' : 'Następna piosenka'}</button></div>` : '<p style="text-align:center">Zaraz następna piosenka…</p>'}`;
    }
    const waits = `<div class="waits">${s.seats.map((id) => `<span class="${s.done.includes(id) ? 'ok' : ''} ${x.live.includes(id) ? '' : 'away'}">${ava(id)}</span>`).join('')}<small>gotowe: ${s.done.length}/${s.seats.length}</small></div>`;
    const mine = !s.inGame ? '' : s.played ? board(x) : `<div class="note">${s.audio ? 'Najpierw puść piosenkę, wtedy każdy zapisze odpowiedź.' : 'Posłuchaj: piosenka zaraz poleci z telefonu gospodarza.'}</div>`;
    return `${top}${w ? w.html : ''}${deck(x)}${title}<p style="text-align:center">${s.q.type === 'przod' ? 'Wpisz rok. Zaliczone, jeśli piosenka wyszła w tym roku albo do 4 lat później.' : s.bingo ? 'Dobra odpowiedź to pole w tym kolorze na twojej planszy.' : hint}</p>${mine}${waits}${s.bingo ? grid(x, !!w) : ''}${isHost ? `${s.canReroll ? '<button class="btn ghost" data-p="reroll">Inna piosenka</button>' : ''}${s.played ? '<button class="back" data-p="skip">⏭ Nie czekaj na resztę (gdy ktoś się zawiesił)</button>' : ''}` : ''}`;
  }
  function bind(root, x) {
    const on = (q, fn) => root.querySelectorAll(q).forEach((b) => { b.onclick = () => fn(b); });
    on('#nplay', () => play(x));
    on('[data-cell]', (b) => x.send({ t: 'p', a: 'mark', i: Number(b.dataset.cell) }));
    on('[data-n]', (b) => x.send({ t: 'p', a: 'ans', v: Number(b.dataset.n) }));
    on('[data-nfix]', (b) => x.send({ t: 'p', a: 'fix', id: b.dataset.nfix }));
    const f = document.getElementById('nans');
    if (!f) return;
    const give = () => {
      draft = f.value; f.blur(); // chowa klawiaturę i pozwala odświeżyć ekran
      const v = draft.trim();
      x.send({ t: 'p', a: 'ans', v: isText(x.s.q.type) ? v : /^\d+$/.test(v) ? Number(v) : null });
    };
    f.oninput = () => { draft = f.value; };
    f.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); give(); } };
    f.onblur = () => setTimeout(() => { const send = document.getElementById('nsend'); if (document.activeElement !== f && f.isConnected && !(send && send.matches(':active'))) x.rerender(); }, 250); // nadrabia zmiany z czasu pisania
    on('#nsend', give);
  }
  // podczas pisania ekran się nie przebudowuje, bo telefon schowałby klawiaturę
  function busy(state) {
    const a = document.activeElement; const s = state && state.phase === 'show' && state.s;
    return !!(a && a.id === 'nans' && s && s.kind === 'nuta' && s.mine === null && a.dataset.no === `${state.code}${state.round}:${s.no}:${s.q.type}:${s.stage}`);
  }
  function tick(s, send) { seek(s && s.kind === 'nuta' ? s : null, send); if (clip && (!s || s.kind !== 'nuta' || s.over)) load(null); }
  window.NutaUI = { html, bind, busy, tick };
})();

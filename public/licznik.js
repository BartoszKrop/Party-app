'use strict';
// Liczniki do gry prawdziwymi kartami: jeden telefon, bez serwera i pokoju. Tysiąc ma własną tabelkę (tysiac.js).
(() => {
  // win: kto wygrał, lose: kto przegrał, letters: litery KENT dla par, love: listy jak w pudełku
  const KIND = {
    makao: { type: 'win', max: 8, points: true },
    oszust: { type: 'win', max: 8 },
    pan: { type: 'lose', max: 4, ask: 'Kto został Panem?' },
    duren: { type: 'lose', max: 6, ask: 'Kto został durniem?' },
    piotrus: { type: 'lose', max: 8, ask: 'Kto został z Piotrusiem?' },
    kent: { type: 'letters', max: 5, ask: 'Która para dostaje literę?' },
    list: { type: 'love', max: 4, ask: 'Kto dostaje list?' },
  };
  const NEED = { 2: 7, 3: 5, 4: 4 }; // tyle listów daje zwycięstwo
  const key = (g) => 'pa_licznik_' + g;
  const load = (g) => { try { return JSON.parse(localStorage.getItem(key(g))) || null; } catch (e) { return null; } };
  const save = (g, v) => { try { localStorage.setItem(key(g), JSON.stringify(v)); } catch (e) { /* tryb prywatny */ } };
  const games = {}; const setups = {}; let pts = [];
  const game = (g) => (g in games ? games[g] : (games[g] = load(g))); // { names, points, rounds: [i | [pkt…]] }
  const setup = (g) => setups[g] || (setups[g] = { names: Array(KIND[g].type === 'letters' ? 2 : g === 'pan' || g === 'list' ? 2 : 3).fill(''), points: false });
  const placeholder = (g, i) => (KIND[g].type === 'letters' ? 'Para ' : 'Gracz ') + (i + 1);

  // wynik zawsze od zera z listy rozdań, więc „Cofnij” po prostu usuwa ostatnie
  function totals(x) {
    const t = x.names.map(() => 0);
    for (const r of x.rounds) {
      if (Array.isArray(r)) r.forEach((v, i) => { t[i] += v; });
      else t[r] += 1;
    }
    return t;
  }
  function ending(g, x, t) {
    const k = KIND[g];
    if (k.type === 'letters') { const i = t.findIndex((n) => n >= 4); return i < 0 ? null : { who: i, text: 'K-E-N-T! Przegrywa:' }; }
    if (k.type === 'love') { const i = t.findIndex((n) => n >= NEED[x.names.length]); return i < 0 ? null : { who: i, text: 'Wygrywa:' }; }
    return null;
  }

  function view(g, { esc, mark, icon, title }) {
    const k = KIND[g]; const x = game(g);
    const head = `<div class="hd"><div class="ht"><b>${esc(title)}</b><small>Licznik wyników</small></div><button class="hb" id="lback" aria-label="Wróć">${icon('home')}</button></div>`;
    if (!x) {
      const s = setup(g); const min = 2;
      return `${head}<div class="card"><div class="lbl">${k.type === 'letters' ? 'Jakie pary grają?' : 'Kto gra?'}</div>${s.names.map((n, i) => `<label class="tname" data-key="n${i}"><input data-lname="${i}" maxlength="${k.type === 'letters' ? 24 : 14}" autocomplete="off" placeholder="${placeholder(g, i)}" value="${esc(n)}"></label>`).join('')}
        <div class="row">${s.names.length > min ? '<button class="btn ghost" id="lless">− Mniej</button>' : ''}${s.names.length < k.max ? '<button class="btn ghost" id="lmore">+ Więcej</button>' : ''}</div>
        ${k.points ? `<div class="lbl">Co liczycie?</div><div class="seg"><button data-lpoints="0" class="${s.points ? '' : 'sel'}">Wygrane</button><button data-lpoints="1" class="${s.points ? 'sel' : ''}">Punkty karne</button></div>` : ''}</div>
        <button class="btn red" id="lstart">Zacznij liczyć</button>`;
    }
    const t = totals(x); const who = (i) => mark(esc(x.names[i]));
    const order = x.names.map((n, i) => i).sort((a, b) => (x.points ? t[a] - t[b] : t[b] - t[a]));
    const score = (i) => (k.type === 'letters' ? `<span class="kl">${[...'KENT'].map((l, n) => `<i class="${n < t[i] ? 'on' : ''}">${l}</i>`).join('')}</span>`
      : k.type === 'love' ? `<span class="sc">${t[i]}/${NEED[x.names.length]} 💌</span>` : `<span class="sc">${t[i]}</span>`);
    const what = x.points ? 'Punkty karne (im mniej, tym lepiej)' : k.type === 'win' ? 'Wygrane' : k.type === 'lose' ? 'Przegrane' : 'Wynik';
    const board = `<div class="card teams"><div class="lbl">${what} · rozdań: ${x.rounds.length}</div><ol class="board">${order.map((i) => `<li data-key="l${i}"><span class="pn">${who(i)}</span>${score(i)}</li>`).join('')}</ol></div>`;
    const end = ending(g, x, t);
    const form = end ? `<div class="note"><b>${end.text} ${who(end.who)}</b></div>`
      : x.points ? `<div class="card"><div class="lbl">Punkty z tego rozdania</div>${x.names.map((n, i) => `<label class="tpts" data-key="p${i}"><span>${who(i)}</span><input data-lpts="${i}" type="text" inputmode="numeric" maxlength="3" autocomplete="off" placeholder="0"></label>`).join('')}<button class="btn" id="ladd">Zapisz rozdanie</button></div>`
        : `<div class="card"><div class="lbl">${k.ask || 'Kto wygrał?'}</div><div class="seg wrap">${x.names.map((n, i) => `<button data-lhit="${i}">${who(i)}</button>`).join('')}</div></div>`;
    return `${head}${board}${form}${x.rounds.length ? '<button class="btn ghost" id="lundo">Cofnij ostatnie rozdanie</button>' : ''}<button class="btn ghost" id="lnew">Nowa gra</button>`;
  }

  function bind(root, g, { render, back, ask }) {
    const all = (q, fn) => root.querySelectorAll(q).forEach(fn);
    const click = (q, fn) => all(q, (b) => { b.onclick = () => { fn(b); render(); }; });
    const s = setup(g); const x = game(g);
    const home = root.querySelector('#lback'); if (home) home.onclick = back;
    all('[data-lname]', (i) => { const n = Number(i.dataset.lname); i.value = s.names[n]; i.oninput = () => { s.names[n] = i.value; }; });
    all('[data-lpts]', (i) => { const n = Number(i.dataset.lpts); i.value = pts[n] || ''; i.oninput = () => { i.value = i.value.replace(/\D/g, ''); pts[n] = i.value; }; });
    click('#lmore', () => s.names.push(''));
    click('#lless', () => s.names.pop());
    click('[data-lpoints]', (b) => { s.points = b.dataset.lpoints === '1'; });
    click('#lstart', () => { games[g] = { names: s.names.map((n, i) => n.trim() || placeholder(g, i)), points: !!(KIND[g].points && s.points), rounds: [] }; pts = []; save(g, games[g]); });
    click('[data-lhit]', (b) => { x.rounds.push(Number(b.dataset.lhit)); save(g, x); });
    click('#ladd', () => { x.rounds.push(x.names.map((n, i) => Number(pts[i]) || 0)); pts = []; save(g, x); });
    click('#lundo', () => { x.rounds.pop(); save(g, x); });
    const fresh = root.querySelector('#lnew');
    if (fresh) fresh.onclick = async () => {
      if (x.rounds.length && !ending(g, x, totals(x)) && !await ask('Zacząć od nowa? Obecna tabelka zniknie.', { danger: true })) return;
      s.names = x.names.slice(); s.points = x.points; games[g] = null; pts = []; save(g, null); render();
    };
  }

  window.Licznik = { view, bind, KIND };
})();

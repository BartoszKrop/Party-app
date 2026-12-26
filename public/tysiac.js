'use strict';
// Tysiąc: tabelka wyników na jednym telefonie. Bez serwera i pokoju, zapis zostaje w telefonie.
(() => {
  const KEY = 'pa_tysiac';
  const BARRELS = [0, 800, 880];
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch (e) { return null; } };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(game)); } catch (e) { /* tryb prywatny */ } };
  let game = load(); // { names, barrel, rounds: [{ d, bid, made, pts }] }
  const setup = { names: ['', '', ''], barrel: 800 };
  let draft = fresh();
  function fresh() { return { d: null, bid: 100, made: null, pts: [] }; }
  const round10 = (v) => Math.round((Number(v) || 0) / 10) * 10;

  // wyniki liczymy od zera z listy rozdań, więc „Cofnij” po prostu usuwa ostatnie
  function replay() {
    const total = game.names.map(() => 0);
    const rows = game.rounds.map((r) => total.map((score, i) => {
      if (i === r.d) total[i] += r.made ? r.bid : -r.bid;
      else if (!game.barrel || score < game.barrel) { // na beczce punkty zdobywa się tylko grając
        total[i] += round10(r.pts[i]);
        if (game.barrel) total[i] = Math.min(total[i], game.barrel);
      }
      return { total: total[i], diff: total[i] - score };
    }));
    let winner = -1;
    total.forEach((s, i) => { if (s >= 1000 && (winner < 0 || s > total[winner])) winner = i; });
    return { total, rows, winner };
  }

  function view({ esc, mark, icon }) {
    const head = `<div class="hd"><div class="ht"><b>Tysiąc</b><small>Tabelka wyników</small></div><button class="hb" id="tback" aria-label="Wróć">${icon('home')}</button></div>`;
    const barrels = (now) => `<div class="lbl">Beczka od</div><div class="seg">${BARRELS.map((b) => `<button data-tbarrel="${b}" class="${now === b ? 'sel' : ''}">${b || 'Bez beczki'}</button>`).join('')}</div>`;
    if (!game) {
      return `${head}<div class="card"><div class="lbl">Kto gra?</div>${setup.names.map((n, i) => `<label class="tname" data-key="n${i}"><input data-tname="${i}" maxlength="14" autocomplete="off" placeholder="Gracz ${i + 1}" value="${esc(n)}"></label>`).join('')}
        <div class="row">${setup.names.length > 2 ? '<button class="btn ghost" id="tless">− Gracz</button>' : ''}${setup.names.length < 4 ? '<button class="btn ghost" id="tmore">+ Gracz</button>' : ''}</div>${barrels(setup.barrel)}</div>
        <button class="btn red" id="tstart">Zacznij liczyć</button>`;
    }
    const { total, rows, winner } = replay();
    const who = (i) => mark(esc(game.names[i]));
    const table = `<div class="card"><table class="ttab"><thead><tr><th>#</th>${game.names.map((n, i) => `<th>${who(i)}</th>`).join('')}</tr></thead><tbody>${rows.map((row, k) => {
      const r = game.rounds[k];
      return `<tr data-key="r${k}"><td>${k + 1}</td>${row.map((c, i) => `<td class="${i === r.d ? (r.made ? 'won' : 'lost') : ''}"><b>${c.total}</b><small>${i === r.d ? (r.made ? '✔ ' : '✘ ') : ''}${c.diff > 0 ? '+' : ''}${c.diff}</small></td>`).join('')}</tr>`;
    }).join('')}</tbody><tfoot><tr><td>Σ</td>${total.map((s, i) => `<td class="${game.barrel && s >= game.barrel ? 'barrel' : ''}"><b>${s}</b>${game.barrel && s >= game.barrel && s < 1000 ? '<small>beczka</small>' : ''}</td>`).join('')}</tr></tfoot></table></div>`;
    const undo = game.rounds.length ? '<button class="btn ghost" id="tundo">Cofnij ostatnie rozdanie</button>' : '';
    if (winner >= 0) return `${head}<div class="note"><b>Wygrywa: ${who(winner)}!</b></div>${table}<button class="btn" id="tnew">Nowa gra</button>${undo}`;
    const form = `<div class="card"><div class="lbl">Kto grał?</div><div class="seg wrap">${game.names.map((n, i) => `<button data-td="${i}" class="${draft.d === i ? 'sel' : ''}">${who(i)}</button>`).join('')}</div>
      <div class="lbl">Ile zadeklarował?</div><div class="tbid"><button data-tbid="-10" aria-label="Mniej">−</button><b>${draft.bid}</b><button data-tbid="10" aria-label="Więcej">+</button></div>
      <div class="seg"><button data-tmade="1" class="${draft.made === true ? 'sel' : ''}">Ugrał</button><button data-tmade="0" class="${draft.made === false ? 'sel' : ''}">Nie ugrał</button></div>
      ${draft.d === null ? '' : `<div class="lbl">Punkty pozostałych (zaokrągli się do 10)</div>${game.names.map((n, i) => (i === draft.d ? '' : `<label class="tpts" data-key="p${i}"><span>${who(i)}</span>${game.barrel && total[i] >= game.barrel ? '<small>na beczce</small>' : `<input data-tpts="${i}" type="text" inputmode="numeric" maxlength="3" autocomplete="off" placeholder="0">`}</label>`)).join('')}`}
      <button class="btn" id="tadd" ${draft.d === null || draft.made === null ? 'disabled' : ''}>Zapisz rozdanie</button></div>`;
    return `${head}${table}${form}${undo}<button class="btn ghost" id="tnew">Nowa gra</button>`;
  }

  function bind(root, { render, back, ask }) {
    const all = (q, fn) => root.querySelectorAll(q).forEach(fn);
    const click = (q, fn) => all(q, (b) => { b.onclick = () => { fn(b); render(); }; });
    const on = (id, fn) => { const el = root.querySelector('#' + id); if (el) el.onclick = fn; };
    on('tback', back);
    all('[data-tname]', (i) => { const k = Number(i.dataset.tname); i.value = setup.names[k]; i.oninput = () => { setup.names[k] = i.value; }; });
    all('[data-tpts]', (i) => { const k = Number(i.dataset.tpts); i.value = draft.pts[k] || ''; i.oninput = () => { i.value = i.value.replace(/\D/g, ''); draft.pts[k] = i.value; }; });
    click('[data-tbarrel]', (b) => { setup.barrel = Number(b.dataset.tbarrel); });
    click('#tmore', () => setup.names.push(''));
    click('#tless', () => setup.names.pop());
    click('#tstart', () => { game = { names: setup.names.map((n, i) => n.trim() || 'Gracz ' + (i + 1)), barrel: setup.barrel, rounds: [] }; draft = fresh(); save(); });
    click('[data-td]', (b) => { draft.d = Number(b.dataset.td); });
    click('[data-tbid]', (b) => { draft.bid = Math.min(360, Math.max(100, draft.bid + Number(b.dataset.tbid))); });
    click('[data-tmade]', (b) => { draft.made = b.dataset.tmade === '1'; });
    click('#tadd', () => { game.rounds.push({ d: draft.d, bid: draft.bid, made: draft.made, pts: game.names.map((n, i) => Number(draft.pts[i]) || 0) }); draft = fresh(); save(); });
    click('#tundo', () => { game.rounds.pop(); save(); });
    on('tnew', async () => {
      if (replay().winner < 0 && game.rounds.length && !await ask('Zacząć od nowa? Obecna tabelka zniknie.', { danger: true })) return;
      setup.names = game.names.slice(); setup.barrel = game.barrel; game = null; draft = fresh(); save(); render();
    });
  }

  window.Tysiac = { view, bind };
})();

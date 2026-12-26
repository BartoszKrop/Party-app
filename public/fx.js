'use strict';
// Ruch i okienka: podmiana tylko zmienionych elementów, arkusze z dołu, komunikaty,
// kurtyna z odliczaniem, przeciąganie, lot kart, noc i dzień w Wilkołaku.
(function () {
  const L = window.I18N;
  const still = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const el = (cls, html, tag) => { const e = document.createElement(tag || 'div'); e.className = cls; if (html) e.innerHTML = html; return e; };

  // ---------- morph ----------
  // Zamiast budować stronę od nowa, ruszamy tylko to, co się różni. Dzięki temu palec nie traci przycisku,
  // strona nie skacze, a animacje nie zaczynają się od początku.
  const ON = ['onclick', 'oninput', 'onkeydown', 'onchange', 'onblur', 'onpointerdown', 'onpointermove', 'onpointerup', 'onpointercancel'];
  const VOLATILE = { 'data-from': 1, 'data-to': 1, 'data-clock': 1 };
  function sig(n) {
    if (n.nodeType !== 1) return '#' + n.nodeType;
    let s = n.nodeName + '#' + n.id + '.' + (n.classList[0] || '');
    for (const a of n.attributes) if (a.name.startsWith('data-') && !VOLATILE[a.name]) s += '|' + a.name + '=' + a.value;
    return s;
  }
  function patch(a, b) {
    if (a.nodeType !== 1) { if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue; return; }
    for (const k of ON) if (a[k]) a[k] = null;
    for (const x of [...a.attributes]) if (!b.hasAttribute(x.name)) a.removeAttribute(x.name);
    for (const x of b.attributes) if (a.getAttribute(x.name) !== x.value) a.setAttribute(x.name, x.value);
    if (a.hasAttribute('data-keep')) return;
    if (a.nodeName === 'INPUT') {
      const v = b.getAttribute('value') || '';
      if (document.activeElement !== a && a.value !== v) a.value = v;
      return;
    }
    children(a, b);
    if (a.nodeName === 'SELECT') { const o = a.querySelector('option[selected]'); if (o && document.activeElement !== a) a.value = o.value; }
  }
  function children(a, b) {
    const next = [...b.childNodes];
    next.forEach((n, i) => {
      const key = sig(n);
      let o = a.childNodes[i];
      if (o && sig(o) === key) return patch(o, n);
      if (n.nodeType === 1) {
        for (let j = i + 1; j < a.childNodes.length; j++) {
          if (sig(a.childNodes[j]) === key) { o = a.childNodes[j]; a.insertBefore(o, a.childNodes[i]); return patch(o, n); }
        }
      }
      a.insertBefore(n, a.childNodes[i] || null);
    });
    while (a.childNodes.length > next.length) a.lastChild.remove();
  }
  function morph(root, html) {
    const t = document.createElement('template');
    t.innerHTML = html;
    children(root, t.content);
  }

  // ---------- arkusz z dołu (zamiast systemowych okienek) ----------
  function sheet(html, opts) {
    const o = opts || {};
    const back = el('sheetbg', `<div class="sheet" role="dialog" aria-modal="true"><i class="grab"></i>${L.html(html)}</div>`);
    document.body.appendChild(back);
    let done = false;
    const close = (v) => {
      if (done) return; done = true;
      back.classList.add('out'); setTimeout(() => back.remove(), still() ? 0 : 200);
      if (o.onclose) o.onclose(v);
    };
    back.onclick = (e) => { if (e.target === back) close(false); else { const b = e.target.closest('[data-close]'); if (b) close(b.dataset.close === '1'); } };
    return { el: back.firstElementChild, close };
  }
  function ask(msg, opts) {
    const o = opts || {};
    return new Promise((done) => {
      sheet(`<p class="q1">${L.text(msg)}</p><button class="btn ${o.danger ? 'red' : ''}" data-close="1">${o.ok || 'Tak'}</button><button class="btn ghost" data-close="0">${o.no || 'Anuluj'}</button>`, { onclose: done });
    });
  }

  // ---------- komunikaty ----------
  let lastBtn = null; let lastAt = 0;
  document.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { lastBtn = b; lastAt = Date.now(); } }, true);
  function toast(msg) {
    const old = document.querySelector('.toast'); if (old) old.remove();
    const t = el('toast'); t.textContent = L.text(msg); t.setAttribute('role', 'alert');
    document.body.appendChild(t);
    const off = () => { t.classList.add('out'); setTimeout(() => t.remove(), 200); };
    const timer = setTimeout(off, 3500);
    // dymek znika też po przesunięciu palcem
    let y = null; let x = null;
    t.onpointerdown = (e) => { x = e.clientX; y = e.clientY; t.setPointerCapture(e.pointerId); };
    t.onpointermove = (e) => { if (x !== null && (Math.abs(e.clientX - x) > 30 || y - e.clientY > 20)) { x = null; clearTimeout(timer); off(); } };
  }
  // komunikat na przycisku, który właśnie ktoś wcisnął; gdy go nie ma, dymek u góry
  function onButton(msg) {
    const b = lastBtn;
    if (!b || !b.isConnected || Date.now() - lastAt > 2500 || b.offsetWidth < 180 || b.dataset.busy) return toast(msg);
    const keep = b.innerHTML; b.dataset.busy = '1';
    b.textContent = L.text(msg); b.classList.add('oops');
    setTimeout(() => { if (b.isConnected && b.classList.contains('oops')) { b.innerHTML = keep; b.classList.remove('oops'); } delete b.dataset.busy; }, 2200);
  }
  function shake(node) {
    if (!node) return;
    node.classList.remove('shake'); void node.offsetWidth; node.classList.add('shake');
  }

  // ---------- kurtyna, 3-2-1 i rozdawanie ----------
  function curtain(name, color, icon, opts) {
    const o = opts || {};
    document.querySelectorAll('.curtain').forEach((c) => c.remove());
    if (still()) return;
    const c = el('curtain', `<div class="cin">${icon}<b></b></div><div class="count"></div>`);
    c.style.setProperty('--c', color);
    c.querySelector('b').textContent = L.text(name);
    document.body.appendChild(c);
    const n = c.querySelector('.count');
    const step = (i) => {
      if (!c.isConnected) return;
      if (i > 0) {
        c.classList.add('counting'); n.textContent = String(i);
        n.classList.remove('pop'); void n.offsetWidth; n.classList.add('pop');
        window.UI.blip(false);
        setTimeout(() => step(i - 1), 750);
        return;
      }
      if (o.count) window.UI.blip(true);
      c.classList.add('out'); setTimeout(() => { c.remove(); if (o.done) o.done(); }, 350);
    };
    setTimeout(() => step(o.count ? 3 : 0), 650);
  }
  // karty wylatują ze stosu do graczy
  function deal(targets) {
    if (still() || !targets.length) return;
    const box = el('dealbox'); document.body.appendChild(box);
    const cx = window.innerWidth / 2; const cy = window.innerHeight / 2;
    const n = Math.max(12, targets.length * 3);
    for (let i = 0; i < n; i++) {
      const r = targets[i % targets.length].getBoundingClientRect();
      const card = el('dcard', '', 'i'); box.appendChild(card);
      card.animate([{ transform: `translate(${cx - 18}px,${cy - 26}px)` }, { transform: `translate(${r.left + r.width / 2 - 18}px,${r.top + r.height / 2 - 26}px) scale(.35) rotate(${180 + i * 20}deg)`, opacity: 0.7, offset: 0.85 }, { transform: `translate(${r.left + r.width / 2 - 18}px,${r.top + r.height / 2 - 26}px) scale(.2) rotate(${190 + i * 20}deg)`, opacity: 0 }],
        { duration: 420, delay: i * 60, easing: 'cubic-bezier(.3,.7,.3,1)', fill: 'both' });
    }
    setTimeout(() => box.remove(), n * 60 + 450);
  }

  // ---------- lot kart: z ręki na stół i z talii do ręki ----------
  function spots(root) {
    const m = new Map();
    root.querySelectorAll('[data-c]').forEach((c) => m.set(c.dataset.c, { rect: c.getBoundingClientRect(), hand: !!c.closest('.hand') }));
    const deck = root.querySelector('.felt .stack, .felt .trump');
    return { m, deck: deck && deck.getBoundingClientRect() };
  }
  function fly(root, before) {
    if (still() || !before || !before.m.size) return;
    let k = 0;
    root.querySelectorAll('[data-c]').forEach((c) => {
      const old = before.m.get(c.dataset.c); const inHand = !!c.closest('.hand');
      const from = old && old.hand !== inHand ? old.rect : !old && inHand ? before.deck : null;
      if (!from) return;
      const to = c.getBoundingClientRect();
      const wrap = c.closest('.cw'); if (wrap) wrap.classList.remove('drop');
      c.classList.remove('deal');
      c.animate([{ transform: `translate(${from.left - to.left}px,${from.top - to.top}px)`, zIndex: 9 }, { transform: 'none', zIndex: 9 }],
        { duration: 380, delay: 60 * k++, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'backwards' });
    });
  }

  // ---------- licznik punktów ----------
  function countUp(root) {
    root.querySelectorAll('[data-to]').forEach((n) => {
      const to = Number(n.dataset.to); const from = n.shown === undefined ? Number(n.dataset.from) : n.shown;
      if (n.shown === to && !n.running) { n.textContent = String(to); return; }
      if (n.running === to) return;
      n.shown = to; n.running = to;
      if (still() || from === to) { n.textContent = String(to); n.running = null; return; }
      const t0 = performance.now();
      const step = (t) => {
        const p = Math.min(1, (t - t0) / 700);
        n.textContent = String(Math.round(from + (to - from) * p));
        if (p < 1 && n.isConnected) requestAnimationFrame(step); else n.running = null;
      };
      n.textContent = String(from);
      requestAnimationFrame(step);
    });
  }

  // ---------- układanie przeciąganiem ----------
  let dragging = false;
  function sortable(list, onOrder) {
    list.querySelectorAll('.grip').forEach((grip) => {
      grip.onpointerdown = (e) => {
        e.preventDefault();
        const li = grip.closest('li'); const items = [...list.children];
        const from = items.indexOf(li); const h = li.offsetHeight + parseFloat(getComputedStyle(li).marginBottom || 0);
        const y0 = e.clientY; let to = from;
        dragging = true; li.classList.add('drag'); grip.setPointerCapture(e.pointerId);
        grip.onpointermove = (ev) => {
          const dy = ev.clientY - y0;
          to = Math.max(0, Math.min(items.length - 1, from + Math.round(dy / h)));
          li.style.transform = `translateY(${dy}px)`;
          items.forEach((o, i) => { if (o !== li) o.style.transform = i > from && i <= to ? `translateY(${-h}px)` : i < from && i >= to ? `translateY(${h}px)` : ''; });
        };
        const end = () => {
          grip.onpointermove = grip.onpointerup = grip.onpointercancel = null;
          dragging = false;
          items.forEach((o) => { o.style.transform = ''; o.classList.remove('drag'); });
          onOrder(from, to);
        };
        grip.onpointerup = end; grip.onpointercancel = end;
      };
    });
  }
  // przesunięcie w bok usuwa
  function swipeAway(node, onDone) {
    let x0 = null; let dx = 0;
    node.onpointerdown = (e) => { x0 = e.clientX; dx = 0; };
    node.onpointermove = (e) => {
      if (x0 === null) return;
      dx = e.clientX - x0;
      if (Math.abs(dx) > 8) { try { node.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ } node.style.transform = `translateX(${dx}px)`; node.style.opacity = String(Math.max(0.25, 1 - Math.abs(dx) / 140)); }
    };
    const end = () => {
      if (x0 === null) return;
      x0 = null; node.style.transform = ''; node.style.opacity = '';
      if (Math.abs(dx) > 70) onDone();
    };
    node.onpointerup = end; node.onpointercancel = () => { x0 = null; node.style.transform = ''; node.style.opacity = ''; };
  }
  function longPress(node, onHold, onTap) {
    let t = null; let held = false;
    const off = () => { clearTimeout(t); t = null; };
    node.onpointerdown = () => { held = false; off(); t = setTimeout(() => { held = true; onHold(); }, 450); };
    node.onpointerup = off; node.onpointercancel = off;
    node.onclick = (e) => { e.preventDefault(); if (!held && onTap) onTap(); held = false; };
    node.oncontextmenu = (e) => e.preventDefault();
  }

  // ---------- noc i dzień ----------
  function sky(night) {
    if (still()) return;
    document.querySelectorAll('.sky').forEach((s) => s.remove());
    const stars = night ? Array.from({ length: 26 }, (_, i) => `<i style="left:${(i * 37) % 100}%;top:${(i * 53) % 70}%;animation-delay:${(i % 7) * 0.12}s"></i>`).join('') : '';
    const s = el('sky ' + (night ? 'night' : 'day'), `${stars}<span></span>`);
    document.body.appendChild(s); setTimeout(() => s.remove(), 1900);
  }
  // narrator na telefonie gospodarza i odgłosy nocy
  function say(text) {
    try {
      if (!window.speechSynthesis || !window.UI.soundOn()) return;
      const u = new SpeechSynthesisUtterance(L.text(text).replace(/[\uE000\uE001]/g, ''));
      u.lang = { pl: 'pl-PL', en: 'en-GB', de: 'de-DE' }[L.lang()] || 'pl-PL'; u.rate = 0.95;
      speechSynthesis.cancel(); speechSynthesis.speak(u);
    } catch (e) { /* bez głosu */ }
  }

  // ---------- misja przy Okrągłym Stole: karty tasują się i odsłaniają po jednej ----------
  function mission(size, fails, ok) {
    const cards = Array.from({ length: size }, (_, i) => i < fails);
    for (let i = cards.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [cards[i], cards[j]] = [cards[j], cards[i]]; }
    const o = el('mission', `<div class="mrow">${cards.map((bad, i) => `<span class="mc" style="--i:${i}"><i></i><b class="${bad ? 'bad' : 'ok'}">${window.UI.icon(bad ? 'cross' : 'check')}</b></span>`).join('')}</div><h2></h2>`);
    o.querySelector('h2').textContent = L.text(ok ? 'Misja udana!' : 'Misja nieudana!');
    o.style.setProperty('--n', size);
    document.body.appendChild(o);
    cards.forEach((bad, i) => setTimeout(() => window.UI.ding(!bad), 1200 + i * 600));
    const gone = () => o.remove();
    o.onclick = gone;
    setTimeout(gone, 2800 + size * 600);
  }

  window.FX = { morph, sheet, ask, toast, onButton, shake, curtain, deal, spots, fly, countUp, sortable, swipeAway, longPress, sky, say, mission, dragging: () => dragging, still };
})();

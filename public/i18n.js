'use strict';
// Języki: polski jest w kodzie, angielski i niemiecki w lang.js. Gotowy HTML tłumaczymy kawałek po kawałku
// (tekst między znacznikami). Imiona, treści gier i wpisane słowa są oznaczone (mark), więc słownik ich nie rusza.
// To, co ludzie wpisują sami, tłumaczy MyMemory (ten sam darmowy tłumacz co w bergdeutsch), tylko gdy grają w różnych językach.
(function () {
  const LANGS = { pl: 'Polski', en: 'English', de: 'Deutsch' };
  const A = '\uE000'; const B = '\uE001';
  const get = (k) => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } };
  const phone = () => {
    for (const l of navigator.languages || [navigator.language || '']) { const c = String(l).slice(0, 2).toLowerCase(); if (LANGS[c]) return c; }
    return 'en';
  };
  let choice = LANGS[get('pa_lang')] ? get('pa_lang') : '';
  let lang = choice || phone();
  const strip = (s) => String(s).replace(/[\uE000\uE001]/g, '');
  const mark = (s) => A + strip(s) + B;

  // ---------- słownik ----------
  // zmienne części: oznaczone teksty, karty (9♥ 10♠), wartości („Q”) i liczby
  const VAR = /\uE000[^\uE001]*\uE001|(?:10|[2-9JQKA])[♠♥♦♣](?: (?:10|[2-9JQKA])[♠♥♦♣])*|„(?:10|[2-9JQKA])”|\d+/g;
  const dict = new Map();
  const fill = () => { for (const [pl, en, de] of window.DICT || []) dict.set(pl.replace(VAR, '{}'), { en, de }); };
  // słownik i zasady ściągamy dopiero, gdy są potrzebne
  const version = ((document.currentScript && document.currentScript.src) || '').split('?v=')[1] || '';
  const script = (name) => new Promise((done, fail) => {
    const el = document.createElement('script'); el.src = name + (version ? '?v=' + version : '');
    el.onload = done; el.onerror = () => { el.remove(); fail(); };
    document.head.appendChild(el);
  });
  let loading = null;
  function load() {
    if (lang === 'pl' || dict.size) return Promise.resolve();
    if (!loading) loading = script('lang.js').then(fill, () => { loading = null; });
    return loading;
  }
  const miss = new Set();
  const letters = /[a-ząćęłńóśźż]/i;
  function exact(t) {
    const vars = [];
    const hit = dict.get(t.replace(VAR, (v) => { vars.push(v); return '{}'; }));
    if (!hit) return null;
    let i = 0;
    return hit[lang].replace(/\{(\d?)\}/g, (_, n) => { const v = vars[n ? n - 1 : i++]; return v === undefined ? '' : v; });
  }
  function piece(t) {
    if (!letters.test(t.replace(VAR, ''))) return t;
    const whole = exact(t);
    if (whole !== null) return whole;
    // ikona na początku
    const icon = /^([^\p{L}\d\uE000(„]+ )(.+)$/u.exec(t);
    if (icon) return icon[1] + piece(icon[2]);
    // kilka zdań: bierzemy najdłuższy znany początek
    const ends = [...t.matchAll(/[.!?…”]( +)/g)].map((m) => m.index + 1);
    for (const at of ends.reverse()) {
      const head = exact(t.slice(0, at));
      if (head !== null) return head + ' ' + piece(t.slice(at + 1));
    }
    // części złożonego tekstu, a na końcu znaki na brzegach
    for (const cut of [/[.!?…”]( +)/, /( · )/, /:( +)/, /( × |, )/, /( )\(ty\)/]) {
      const m = cut.exec(t);
      if (!m) continue;
      const at = m.index + m[0].indexOf(m[1]); const end = at + m[1].length;
      if (at > 0 && end < t.length) return piece(t.slice(0, at)) + m[1] + piece(t.slice(end));
    }
    const edge = /^([^\p{L}\d\uE000]*)(.*?)([^\p{L}\d\uE001.!?…]*)$/u.exec(t);
    if (edge && (edge[1] || edge[3]) && edge[2]) return edge[1] + piece(edge[2]) + edge[3];
    if (/\p{L}{2}/u.test(t.replace(VAR, ''))) miss.add(t);
    return t;
  }
  function text(s) {
    s = String(s);
    if (lang === 'pl') return strip(s);
    const [, a, mid, b] = /^(\s*)([\s\S]*?)(\s*)$/.exec(s);
    return strip(a + (mid && piece(mid.replace(/\s+/g, ' '))) + b);
  }
  function html(h) {
    if (lang === 'pl') return strip(h);
    return h.split(/(<[^>]*>)/).map((p, i) => (i % 2
      ? strip(p.replace(/ (aria-label|title|placeholder)="([^"]+)"/g, (_, k, v) => ` ${k}="${text(v)}"`))
      : text(p))).join('');
  }

  // ---------- tłumacz maszynowy ----------
  const cache = new Map(); const queue = []; let busy = 0; let limit = false; let timer = null;
  const api = { onready: () => {}, onlang: () => {} };
  const low = (t) => String(t).toLowerCase().replace(/\s+/g, ' ').trim();
  async function ask(t, from, to) {
    const ctl = new AbortController(); const stop = setTimeout(() => ctl.abort(), 6000);
    try {
      const r = await fetch(`https://api.mymemory.translated.net/get?langpair=${from}|${to}&q=${encodeURIComponent(t)}`, { signal: ctl.signal });
      const j = await r.json(); const main = String((j.responseData || {}).translatedText || '');
      if (/ALL AVAILABLE FREE TRANSLATIONS/i.test(main)) { limit = true; return ''; }
      const best = (j.matches || []).filter((m) => low(m.segment || '') === low(t) && m.translation).sort((x, y) => (+y.quality || 0) - (+x.quality || 0))[0];
      const out = String(best ? best.translation : main).trim();
      return /MYMEMORY WARNING|QUERY LENGTH|INVALID/i.test(out) || out.length > 40 + t.length * 3 ? '' : out;
    } catch (e) { return ''; } finally { clearTimeout(stop); }
  }
  function pump() {
    while (busy < 3 && queue.length) {
      const [k, t, from, to] = queue.shift(); busy += 1;
      ask(t, from, to).then((out) => {
        cache.set(k, out); busy -= 1; pump();
        clearTimeout(timer); timer = setTimeout(() => api.onready(), 150);
      });
    }
  }
  // tłumaczenie od razu, jeśli już jest; jeśli nie, '' i prośba w tle
  function machine(t, from) {
    t = strip(t).trim();
    if (!t || !LANGS[from] || from === lang) return '';
    const k = from + lang + low(t);
    if (!cache.has(k)) { cache.set(k, ''); if (!limit) { queue.push([k, t, from, lang]); pump(); } }
    return cache.get(k);
  }
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // słowo wpisane przez gracza: tłumaczenie, a obok oryginał
  function user(t, from) {
    const m = machine(t, from);
    return m && low(m) !== low(t) ? `${mark(esc(m))} <span class="orig">${mark(esc(t))}</span>` : mark(esc(t));
  }
  // treść gry: tłumaczenie z serwera, a gdy go brak (np. świeżo dodane pytanie), z tłumacza
  const content = (t, tr) => (lang === 'pl' ? t : (tr && tr[t]) || machine(t, 'pl') || t);

  // ---------- zasady ----------
  const asked = {};
  function rules(key) {
    const all = lang === 'pl' ? window.RULES : (window.RULES_TR || {})[lang];
    if (!all && !asked[lang]) {
      asked[lang] = true; const want = lang;
      script(want === 'pl' ? 'rules.js' : `rules.${want}.js`).then(() => api.onready(), () => { asked[want] = false; });
    }
    const any = all || window.RULES;
    return any ? any[key] : '<p>…</p>';
  }

  function page() {
    document.documentElement.lang = lang;
    document.title = text('Gierki imprezowe');
    const conn = document.querySelector('#conn span'); if (conn) conn.textContent = text('Łączenie z serwerem…');
  }
  function set(l) {
    choice = LANGS[l] ? l : '';
    try { localStorage.setItem('pa_lang', choice); } catch (e) { /* ignore */ }
    lang = choice || phone();
    load().then(() => { page(); api.onlang(lang); });
  }
  const bar = () => `<label class="langbar"><span>🌐 Język</span><select id="lang"><option value="" ${choice ? '' : 'selected'}>Jak w telefonie (${mark(LANGS[phone()])})</option>${Object.keys(LANGS).map((l) => `<option value="${l}" ${choice === l ? 'selected' : ''}>${mark(LANGS[l])}</option>`).join('')}</select></label>`;
  fill(); page();
  const ready = load().then(page);
  window.I18N = Object.assign(api, { ready, script, html, text, mark, user, content, machine, rules, set, bar, low, miss, lang: () => lang });
})();

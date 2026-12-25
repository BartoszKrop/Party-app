'use strict';
// Tłumaczenia treści gier po stronie serwera: data/i18n/*.json = { polski tekst: [en, de] },
// osobno dla każdej gry, bo „zamek” znaczy różne rzeczy. Teksty aplikacji są w public/lang.js.
const { GAMES } = require('../public/games');

const LANGS = ['pl', 'en', 'de'];
const TR = {};
for (const [g, { content }] of Object.entries(GAMES)) if (content) TR[g] = require(`../data/i18n/${content}.json`);

// dokłada do widoku tłumaczenia tekstów, które ta osoba i tak widzi
function withLang(v, lang) {
  const set = TR[v.settings.game]; const n = LANGS.indexOf(lang) - 1;
  if (n < 0 || !set) return v;
  const tr = {};
  (function walk(x) {
    if (typeof x === 'string') { if (Object.prototype.hasOwnProperty.call(set, x)) tr[x] = set[x][n]; } else if (x && typeof x === 'object') Object.values(x).forEach(walk);
  })([v.s, v.card, v.result]);
  v.tr = tr;
  return v;
}

module.exports = { LANGS, TR, withLang };

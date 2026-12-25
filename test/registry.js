'use strict';
// Pilnuje, żeby gra była wpisana wszędzie, gdzie trzeba, a CLAUDE.md nadążało za kodem.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { GAMES, PLAYABLE } = require('../public/games');
const { MESSAGES } = require('../lib/room');

const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
// pliki strony wpisują się do window
function load(...files) {
  const window = {};
  for (const f of files) new Function('window', read(f))(window);
  return window;
}

module.exports = {
  async 'gry: pliki, zasady, tlumaczenia nazw i opisow'() {
    const w = load('public/rules.js', 'public/rules.en.js', 'public/rules.de.js', 'public/lang.js');
    const dict = new Map(w.DICT.map(([pl, en, de]) => [pl.replace(/\d+/g, '{}'), en && de]));
    const html = read('public/index.html');
    for (const [id, g] of Object.entries(GAMES)) {
      for (const [lang, rules] of [['pl', w.RULES], ['en', w.RULES_TR.en], ['de', w.RULES_TR.de]]) assert(rules[id], `brak zasad (${lang}): ${id}`);
      for (const k of ['name', 'short', 'tag', 'desc', 'remote']) if (g[k]) assert(dict.get(g[k].replace(/\d+/g, '{}')), `brak w lang.js: ${id}.${k}: ${g[k]}`);
      assert(g.icon && g.min && g.max && g.time, 'niepelny wpis: ' + id);
      if (g.content) assert(fs.existsSync(path.join(root, `data/i18n/${g.content}.json`)), 'brak tresci: ' + g.content);
      if (!PLAYABLE.includes(id)) continue;
      assert(fs.existsSync(path.join(root, `games/${g.group}.js`)), 'brak games/' + g.group);
      assert(html.includes(`views/${g.group}.js`), 'brak widoku w index.html: ' + g.group);
    }
  },
  async 'CLAUDE.md: wszystkie wiadomosci i pliki'() {
    const doc = read('CLAUDE.md');
    const own = [...read('server.js').matchAll(/^ {2}(\w+)\(\{ room|m\.t === '(\w+)'/gm)].map((m) => m[1] || m[2]);
    for (const t of [...Object.keys(MESSAGES), ...own]) assert(doc.includes('`' + t + '`'), 'wiadomosc bez opisu w CLAUDE.md: ' + t);
    for (const dir of ['lib', 'games', 'public', 'public/views']) for (const f of fs.readdirSync(path.join(root, dir))) {
      if (f.endsWith('.js')) assert(doc.includes(f), `plik bez opisu w CLAUDE.md: ${dir}/${f}`);
    }
  },
};

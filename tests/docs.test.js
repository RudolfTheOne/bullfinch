// What the documentation says about the interface still holds: the names it puts in [[ ]] are on screen, and its
// numbers (styles, genres, patterns, scales, ways into a key, undo steps) are the program's own.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { LANGUAGES } from '../web/i18n/strings.js';
import { GENRE_FAMILIES } from '../web/engine/genres.js';
import { PATTERNS } from '../web/engine/patterns.js';
import { MODES } from '../web/engine/keys.js';

const ROOT = new URL('..', import.meta.url).pathname;
const read = p => readFileSync(join(ROOT, p), 'utf8');
const pages = lang => readdirSync(join(ROOT, 'site/content', lang)).filter(f => /\.(md|html)$/.test(f)).map(f => [`site/content/${lang}/${f}`, read(`site/content/${lang}/${f}`)]);

test('every [[name]] in the website is a name on screen', () => {
  for (const lang of readdirSync(join(ROOT, 'site/content'))) {
    const words = Object.values({ ...LANGUAGES.en.strings, ...LANGUAGES[lang]?.strings }).map(s => s.toLowerCase());
    for (const [file, text] of pages(lang)) {
      const missing = [...text.matchAll(/\[\[([\s\S]+?)\]\]/g)].map(m => m[1].replace(/\s+/g, ' '))
        .filter(name => !words.some(w => w.includes(name.toLowerCase())));
      assert.deepEqual(missing, [], `${file}: not in web/i18n (renamed? removed?)`);
    }
  }
});

test('the numbers in the README and the website are the program\'s', () => {
  const WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };
  const num = s => WORDS[s.toLowerCase()] ?? Number(s);
  const actual = {
    styles: GENRE_FAMILIES.reduce((n, f) => n + f.subgenres.length, 0),
    genres: GENRE_FAMILIES.length,
    patterns: PATTERNS.length,
    scales: MODES.length,
    'more scales': MODES.length - 2,   // "major and minor, and four more scales"
    ways: Object.keys(LANGUAGES.en.strings).filter(k => k.startsWith('mod.path.')).length,
    steps: +read('web/ui/edits.js').match(/undo\.length > (\d+)/)[1],
  };
  const NUMBER = `(\\d+|${Object.keys(WORDS).join('|')})`;
  let checked = 0;
  for (const [file, text] of [['README.md', read('README.md')], ...pages('en')]) {
    for (const [what, value] of Object.entries(actual)) {
      for (const m of text.matchAll(new RegExp(`\\b${NUMBER} ${what}\\b`, 'gi'))) {
        assert.equal(num(m[1]), value, `${file}: "${m[0]}", but there are ${value}`);
        checked++;
      }
    }
  }
  assert.ok(checked >= 10, `only ${checked} numbers found: has the wording changed?`);
});

// The interface's words: every key the code asks for exists in English, and every translation fits English.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import en from '../web/i18n/en.js';
import { LANGUAGES, format, setLanguage, t, tName } from '../web/i18n/strings.js';

const WEB = new URL('../web/', import.meta.url).pathname;
const sources = dir => readdirSync(dir, { withFileTypes: true }).flatMap(e =>
  e.isDirectory() ? sources(join(dir, e.name)) : e.name.endsWith('.js') ? [join(dir, e.name)] : []);
// Names from the data are translated under these and keep their own name otherwise; English has none of them.
const DATA_NAMES = /^(family|style|pattern|patternGroup|theme)\./;
const params = s => [...s.matchAll(/\{(\w+)[|}]/g)].map(m => m[1]).sort();

test('every key the interface asks for by name exists in English', () => {
  const asked = new Set();
  for (const file of sources(WEB).filter(f => !f.includes('/i18n/') && !f.includes('/test/'))) {
    for (const m of readFileSync(file, 'utf8').matchAll(/\bt\('([\w.]+)'\s*[,)]/g)) asked.add(m[1]);
  }
  for (const m of readFileSync(join(WEB, 'index.html'), 'utf8').matchAll(/data-i18n(?:-title)?="([\w.]+)"/g)) asked.add(m[1]);
  assert.ok(asked.size > 200, `found ${asked.size} keys`);
  assert.deepEqual([...asked].filter(k => !(k in en)), []);
});

test('a translation has only keys English has, with the same {params}', () => {
  for (const [code, { strings }] of Object.entries(LANGUAGES)) {
    for (const [key, text] of Object.entries(strings)) {
      if (DATA_NAMES.test(key)) continue;
      assert.ok(key in en, `${code}: ${key} is not in English`);
      assert.deepEqual(params(text), params(en[key]), `${code}: ${key} keeps the params of English`);
    }
  }
});

test('numbers take the right word, in English and in a language with more forms', () => {
  assert.equal(t('sec.bars', { n: 1 }), '1 bar');
  assert.equal(t('sec.bars', { n: 4 }), '4 bars');
  LANGUAGES.xx = { name: 'Test', strings: { 'sec.bars': '{n|one:takt|few:takty|many:taktów|other:taktu}', 'style.pop.modern': 'Nowoczesny pop' } };
  try {
    setLanguage('xx');   // no plural rules of its own: falls back to "other" where the code is unknown
    setLanguage('pl');   // not registered: English
    assert.equal(t('sec.bars', { n: 2 }), '2 bars');
    LANGUAGES.pl = LANGUAGES.xx;
    setLanguage('pl');
    assert.deepEqual([1, 2, 5, 22, 1.5].map(n => t('sec.bars', { n })), ['1 takt', '2 takty', '5 taktów', '22 takty', '1.5 taktu']);
    assert.equal(t('stage.tension'), en['stage.tension'], 'a key not translated yet is English');
    assert.equal(tName('style.pop.modern', 'Modern pop (radio)'), 'Nowoczesny pop');
    assert.equal(tName('style.pop.ballad', 'Pop / piano ballad'), 'Pop / piano ballad');
  } finally {
    delete LANGUAGES.pl; delete LANGUAGES.xx;
    setLanguage('en');
  }
  assert.equal(format('{n|one:a|other:b}', { n: 3 }), '3 b');
});

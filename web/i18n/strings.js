// The interface's words, in the language chosen. Each language is a file of its own, a table of key → text:
// en.js is the reference and the fallback, so a key a language does not have yet is shown in English.
//
// Adding a language: copy en.js to xx.js (xx = its code, e.g. pl), translate the texts, and add it to LANGUAGES
// below. The language menu in More appears by itself once there are two. tests/i18n.test.js checks that every
// key exists in English and that a translation keeps each text's {params}.
//
// Numbers: {n|one|other} is English ("{n|bar|bars}"). A language with more forms names them, as
// Intl.PluralRules does: "{n|one:takt|few:takty|many:taktów|other:taktu}" → "1 takt", "3 takty", "5 taktów".
// Names that come from the data, such as a style ("genre.pop.modern") or a pattern ("pattern.night-drive"),
// are translated under those keys and otherwise keep the name they have.

import en from './en.js';

/** code → { name: in its own language, strings }. */
export const LANGUAGES = {
  en: { name: 'English', strings: en },
};

let code = 'en', table = en, rules = new Intl.PluralRules('en');

/** Switch the interface to a language of LANGUAGES (anything else means English). */
export function setLanguage(want) {
  code = LANGUAGES[want] ? want : 'en';
  table = LANGUAGES[code].strings;
  rules = new Intl.PluralRules(code);
  if (typeof document !== 'undefined') document.documentElement.lang = code;
  return code;
}

export const language = () => code;

/** The best language for a list of wishes, such as navigator.languages: the same code, then the same language. */
export function pickLanguage(wishes = []) {
  for (const w of wishes) {
    const c = String(w).toLowerCase();
    if (LANGUAGES[c]) return c;
    if (LANGUAGES[c.split('-')[0]]) return c.split('-')[0];
  }
  return 'en';
}

const CATEGORY = /^(zero|one|two|few|many|other):/;

/** The word for a number: forms named by category, or English's two, one and other. */
function numberWord(n, forms) {
  if (!forms.some(f => CATEGORY.test(f))) return Number(n) === 1 ? forms[0] : forms[forms.length - 1];
  const named = Object.fromEntries(forms.map(f => { const m = f.match(CATEGORY); return m ? [m[1], f.slice(m[0].length)] : ['other', f]; }));
  return named[rules.select(Number(n))] ?? named.other ?? '';
}

export function format(text, params = {}) {
  return text
    .replace(/\{(\w+)\|([^{}]*)\}/g, (_, k, forms) => `${params[k]} ${numberWord(params[k], forms.split('|'))}`)
    .replace(/\{(\w+)\}/g, (_, k) => params[k] ?? '');
}

export function t(key, params = {}) {
  return format(table[key] ?? en[key] ?? key, params);
}

/** A name from the data (a style, a pattern, a theme): its translation under key, or the name itself. */
export function tName(key, name) {
  return table[key] ?? name;
}

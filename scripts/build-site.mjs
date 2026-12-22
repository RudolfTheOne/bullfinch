// Builds the website into _site/: node scripts/build-site.mjs [out]
//
// site/layout.html       the frame of every page: {{title}}, {{content}}, {{t.key}} for the words of the frame
// site/content/<lang>/   one folder per language: site.json (the frame's words, the pages' titles), and a page per
//                        file, written in Markdown (.md) or as HTML (.html). English is the root of the site,
//                        another language its own folder (/pl/…). A page a language does not have is English.
// site/site.css, site/img/, site/site.js   copied as they are
// web/                   copied to app/: Bullfinch itself, running in the browser with its WebAudio piano, as the
//                        demo edition (one section, no MIDI keyboard)
// CHANGELOG.md           becomes changelog.html
//
// No dependencies: the Markdown here is a small subset (headings, paragraphs, lists, **bold**, *italic*, `code`,
// fenced code, [links](…), ![images](…), > notes). [[Label]] marks a name as it is on screen (a button, a menu):
// it is shown in bold, and tests/docs.test.js checks that the interface still has it.

import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SITE = join(ROOT, 'site'), OUT = process.argv[2] ? resolve(process.argv[2]) : join(ROOT, '_site');
const LANGS = readdirSync(join(SITE, 'content')).sort((a, b) => (a === 'en' ? -1 : b === 'en' ? 1 : a.localeCompare(b)));

const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function inline(s) {
  const code = [];
  s = s.replace(/`([^`]+)`/g, (_, c) => `\u0000${code.push(esc(c)) - 1}\u0000`);
  s = esc(s)
    .replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, '<img src="$2" alt="$1" loading="lazy">')
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '<a href="$2">$1</a>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*\w])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>');
  return s.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${code[i]}</code>`);
}

const slug = s => s.toLowerCase().replace(/<[^>]+>/g, '').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '');

/** Markdown → HTML, and the page's second-level headings for its contents. */
export function markdown(md) {
  const lines = md.replace(/\r/g, '').split('\n'), out = [], toc = [];
  for (let i = 0; i < lines.length;) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    if (line.startsWith('```')) {
      const body = [];
      for (i++; i < lines.length && !lines[i].startsWith('```'); i++) body.push(lines[i]);
      out.push(`<pre><code>${esc(body.join('\n'))}</code></pre>`); i++; continue;
    }
    const h = line.match(/^(#{1,4})\s+(.*)$/);
    if (h) {
      const level = h[1].length, text = inline(h[2]), id = slug(h[2]);
      if (level === 2) toc.push({ id, text });
      out.push(`<h${level} id="${id}">${text}</h${level}>`); i++; continue;
    }
    if (/^>\s?/.test(line)) {
      const body = [];
      for (; i < lines.length && /^>\s?/.test(lines[i]); i++) body.push(lines[i].replace(/^>\s?/, ''));
      out.push(`<aside class="note">${markdown(body.join('\n')).html}</aside>`); continue;
    }
    const list = line.match(/^(\s*)([-*]|\d+\.)\s+/);
    if (list) {
      const ordered = /\d/.test(list[2]), first = ordered ? parseInt(list[2], 10) : 1, items = [];
      for (; i < lines.length; i++) {
        const m = lines[i].match(/^\s*([-*]|\d+\.)\s+(.*)$/);
        if (m) items.push(m[2]);
        else if (lines[i].trim() && /^\s{2,}/.test(lines[i]) && items.length) items[items.length - 1] += ' ' + lines[i].trim();
        else break;
      }
      const tag = ordered ? 'ol' : 'ul';
      out.push(`<${tag}${first > 1 ? ` start="${first}"` : ''}>${items.map(x => `<li>${inline(x)}</li>`).join('')}</${tag}>`); continue;
    }
    if (/^<\w/.test(line)) {   // a block of HTML passes through
      const body = [];
      for (; i < lines.length && lines[i].trim(); i++) body.push(lines[i]);
      out.push(body.join('\n')); continue;
    }
    const para = [];
    for (; i < lines.length && lines[i].trim() && !/^(#{1,4}\s|```|>|\s*([-*]|\d+\.)\s|<\w)/.test(lines[i]); i++) para.push(lines[i].trim());
    out.push(`<p>${inline(para.join(' '))}</p>`);
  }
  return { html: out.join('\n'), toc };
}

function fill(template, values) {
  return template.replace(/\{\{([\w.]+)\}\}/g, (_, k) => {
    const v = k.split('.').reduce((o, p) => o?.[p], values);
    if (v == null) throw new Error(`build-site: nothing for {{${k}}}`);
    return v;
  });
}

const layout = readFileSync(join(SITE, 'layout.html'), 'utf8');
const words = Object.fromEntries(LANGS.map(l => [l, JSON.parse(readFileSync(join(SITE, 'content', l, 'site.json'), 'utf8'))]));
const pagesOf = l => readdirSync(join(SITE, 'content', l)).filter(f => /\.(md|html)$/.test(f));
const PAGES = pagesOf('en');

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
for (const f of ['site.css', 'site.js']) cpSync(join(SITE, f), join(OUT, f));
cpSync(join(SITE, 'img'), join(OUT, 'img'), { recursive: true, filter: src => !src.endsWith('made-from.txt') });
cpSync(join(ROOT, 'assets', 'icon-128.png'), join(OUT, 'img', 'icon.png'));
cpSync(join(ROOT, 'web'), join(OUT, 'app'), { recursive: true, filter: src => !src.startsWith(join(ROOT, 'web', 'test')) });
writeFileSync(join(OUT, '.nojekyll'), '');
// The app on the website is the demo edition: one section, no MIDI keyboard (web/ui/state.js, EDITION).
const appPage = join(OUT, 'app', 'index.html');
writeFileSync(appPage, readFileSync(appPage, 'utf8').replace('<head>', '<head>\n  <meta name="bullfinch-edition" content="demo">'));

function render(lang, file, body, toc) {
  const t = { ...words.en, ...words[lang] }, base = lang === 'en' ? '' : '../';
  const page = file.replace(/\.(md|html)$/, '');
  const nav = t.nav.map(([href, label]) => `<a href="${href}"${href.replace(/#.*/, '') === page + '.html' ? ' aria-current="page"' : ''}>${esc(label)}</a>`).join('');
  const others = LANGS.filter(l => l !== lang);
  const switcher = others.length ? others.map(l => `<a href="${l === 'en' ? base : (lang === 'en' ? '' : base) + l + '/'}${page}.html" hreflang="${l}" lang="${l}">${esc(words[l].languageName)}</a>`).join('') : '';
  const alternates = LANGS.map(l => `<link rel="alternate" hreflang="${l}" href="${t.siteUrl}${l === 'en' ? '' : l + '/'}${page}.html">`).join('\n  ');
  const contents = toc.length > 2 ? `<nav class="toc" aria-label="${esc(t.contents)}"><b>${esc(t.contents)}</b>${toc.map(x => `<a href="#${x.id}">${x.text}</a>`).join('')}</nav>` : '';
  return fill(layout, {
    lang, base, t, nav, switcher, alternates,
    title: esc(t.titles[page] ?? t.titles.index), description: esc(t.description),
    pageClass: 'page-' + page,
    content: contents ? `<div class="with-toc">${contents}<article class="prose">${body}</article></div>` : body,
  });
}

for (const lang of LANGS) {
  const dir = lang === 'en' ? OUT : join(OUT, lang);
  mkdirSync(dir, { recursive: true });
  for (const file of PAGES) {
    const own = join(SITE, 'content', lang, file), src = existsSync(own) ? own : join(SITE, 'content', 'en', file);
    const text = readFileSync(src, 'utf8');
    const t = { ...words.en, ...words[lang] }, base = lang === 'en' ? '' : '../';
    const { html, toc } = file.endsWith('.md') ? markdown(text) : { html: text, toc: [] };
    // {{base}}app/ and the like, in Markdown too; [[Label]] = a name on screen, which tests/docs.test.js finds in web/i18n.
    const body = fill(html, { t, base, lang }).replace(/\[\[([\s\S]+?)\]\]/g, (_, x) => `<b class="ui">${x.replace(/\s+/g, ' ')}</b>`);
    writeFileSync(join(dir, file.replace(/\.md$/, '.html')), render(lang, file, file.endsWith('.md') ? `<div class="doc">${body}</div>` : body, toc));
  }
  // The changelog is written in English only.
  const log = markdown(readFileSync(join(ROOT, 'CHANGELOG.md'), 'utf8').replace(/^# .*\n/, '').replace(/^## Unreleased\n[\s\S]*?(?=^## )/m, ''));
  writeFileSync(join(dir, 'changelog.html'), render(lang, 'changelog.html', `<div class="doc"><h1>${esc(words[lang].titles.changelog ?? words.en.titles.changelog)}</h1>${log.html}</div>`, []));
}
// Every link between the pages must lead somewhere: a page that exists, and a heading or element with that id.
const broken = [];
const pagesIn = dir => readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? (e.name === 'app' ? [] : pagesIn(join(dir, e.name))) : e.name.endsWith('.html') ? [join(dir, e.name)] : []);
for (const file of pagesIn(OUT)) {
  for (const [, href] of readFileSync(file, 'utf8').matchAll(/href="([^"]+)"/g)) {
    if (/^(https?:|mailto:)/.test(href)) continue;
    const [path, anchor] = href.split('#');
    const target = path ? join(dirname(file), path.endsWith('/') ? path + 'index.html' : path) : file;
    if (!existsSync(target)) { broken.push(`${file.slice(OUT.length + 1)}: ${href} (no such page)`); continue; }
    if (anchor && target.endsWith('.html') && !readFileSync(target, 'utf8').includes(`id="${anchor}"`)) broken.push(`${file.slice(OUT.length + 1)}: ${href} (no such place on the page)`);
  }
}
if (broken.length) { console.error('build-site: broken links\n  ' + broken.join('\n  ')); process.exit(1); }
console.log(`site → ${OUT} (${LANGS.join(', ')})`);

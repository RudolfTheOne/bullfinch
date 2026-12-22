// Playing patterns: the second view of a section. Kinds on the left, patterns in columns from sparse to
// dense. Each card draws the pattern on the section's own first chord.

import { PATTERNS, PATTERN_GROUPS, PATTERN_KINDS, BUSY_LEVELS, SWING, getPattern, playChord, busyLevel, patternsFor, filterPatterns, patternHits, isTriplet, swingOf } from '../engine/patterns.js';
import { genreName, groupName, patternName } from './names.js';
import { getGenre } from '../engine/genres.js';
import { t } from '../i18n/strings.js';
import { atmosphere } from './colors.js';
import { esc, secName, renderClip } from './panels.js';

const FALLBACK = { voicing: { bass: 48, upper: [60, 64, 67] }, context: null };   // an empty section still shows what a pattern does
const ICONS = { held: 'held-halves', pulse: 'pulse-quarters', arp: 'arp-updown', hands: 'hands-oompah' };

const WIDTH = 160, LOUDNESS = [0.35, 0.55, 0.78, 1];   // opacity steps, from ghost notes to accents

/**
 * A small piano roll. Long patterns show their first two bars, which keeps the notes legible and cards
 * comparable; half-bar ones are drawn twice, so that every card shows at least a bar. Notes are collected
 * into one path per loudness, because hundreds of cards with a hundred elements each are slow.
 */
function drawPattern(pattern, { voicing, context }, height) {
  const beats = Math.max(4, Math.min(8, pattern.bars * 4));
  const notes = playChord(pattern, voicing, { start: 0, beats }, 0, 0, context);
  const upper = notes.filter(n => !n.bass).map(n => n.note), low = notes.filter(n => n.bass).map(n => n.note);
  const scaleTo = (list, top, bottom) => { const lo = Math.min(...list), span = Math.max(1, Math.max(...list) - lo); return n => bottom - (n - lo) / span * (bottom - top); };
  const upperY = scaleTo(upper, 2, height - 17), bassY = low.length > 1 && new Set(low).size > 1 ? scaleTo(low, height - 11, height - 4) : () => height - 6;
  const paths = {};
  for (const n of notes) {
    const loud = LOUDNESS[n.velocity < 0.5 ? 0 : n.velocity < 0.65 ? 1 : n.velocity < 0.8 ? 2 : 3], x = n.start / beats * WIDTH;
    const y = (n.bass ? bassY : upperY)(n.note), width = Math.max(1.4, n.beats / beats * WIDTH - 1.4), key = `${n.bass ? 'bass' : ''}|${loud}`;
    paths[key] = (paths[key] ?? '') + `M${x.toFixed(1)} ${y.toFixed(1)}h${width.toFixed(1)}`;
  }
  let grid = '';
  for (let beat = 1; beat < beats; beat++) grid += `<line${beat % 4 ? '' : ' class="bar"'} x1="${beat / beats * WIDTH}" x2="${beat / beats * WIDTH}" y1="0" y2="${height}"/>`;
  return `<svg viewBox="0 0 ${WIDTH} ${height}" preserveAspectRatio="none" aria-hidden="true">${grid}${Object.entries(paths).map(([key, d]) => {
    const [kind, loud] = key.split('|');
    return `<path class="${kind}" opacity="${loud}" d="${d}"/>`;
  }).join('')}</svg>`;
}

const drawings = new Map(), MOST_DRAWINGS = 1200;
/** Drawings are kept: the view is built again on every click, the notes change only with the first chord. */
function drawing(pattern, preview, height) {
  const { voicing, context } = preview, key = [pattern.id, height, voicing.bass, voicing.upper, context && JSON.stringify([context.chord.root, context.chord.q, context.key])].join('|');
  let svg = drawings.get(key);
  if (!svg) {
    if (drawings.size >= MOST_DRAWINGS) drawings.clear();
    drawings.set(key, svg = drawPattern(pattern, preview, height));
  }
  return svg;
}

const badges = new WeakMap();
function badgesOf(pattern) {
  if (!badges.has(pattern)) {
    const list = [];
    if (pattern.bars === 0.5) list.push(t('pat.halfBar'));
    if (pattern.bars >= 4) list.push(t('pat.bars', { n: pattern.bars }));
    if (patternHits(pattern)?.some(h => h.role === 's')) list.push(t('pat.scale'));
    if (pattern.own) list.push(t('pat.own'));
    if (isTriplet(pattern)) list.push(t('pat.triplets')); else if (pattern.defaultSwing) list.push(t('pat.swings'));
    badges.set(pattern, list.map(b => `<i class="badge">${esc(b)}</i>`).join(''));
  }
  return badges.get(pattern);
}

function card(pattern, { preview, current, favourites, showKind }) {
  const on = pattern.id === current?.id, liked = favourites.has(pattern.id);
  return `<div class="pattern${on ? ' on' : ''}${pattern.bars > 2 ? ' goes-on' : ''}" role="button" tabindex="0" data-pattern="${pattern.id}" aria-pressed="${on}">
    <span class="pattern-name"><b>${esc(patternName(pattern))}</b>${badgesOf(pattern)}<em${on ? ` data-tip="${esc(t('pat.inUse'))}"` : ''}>${on ? '✓' : showKind ? esc(t('pat.kind.' + pattern.kind)) : ''}</em>
      <button class="like${liked ? ' on' : ''}" data-like="${pattern.id}" aria-pressed="${liked}" data-tip="${esc(t(liked ? 'pat.unlike' : 'pat.like'))}">${liked ? '★' : '☆'}</button></span>
    ${drawing(pattern, preview, 44)}</div>`;
}

/** The start of a progression as a small river: every chord keeps its colour and its height. */
function progressionIcon(nodes) {
  const shown = nodes.length ? nodes.slice(0, 4) : [{ z: 0.35, tension: 0 }, { z: 0.62, tension: 0.5 }, { z: 0.5, tension: 0.25 }, { z: 0.7, tension: 0.7 }];
  const low = Math.min(...shown.map(n => n.tension)), range = Math.max(0.1, Math.max(...shown.map(n => n.tension)) - low);
  const step = shown.length > 1 ? 44 / (shown.length - 1) : 0;
  const at = shown.map((n, i) => ({ x: shown.length > 1 ? 8 + i * step : 30, y: 21 - (n.tension - low) / range * 14, colour: atmosphere(n.z) }));
  const path = at.map((p, i) => { const q = at[i - 1]; return i ? `C ${q.x + step / 2} ${q.y}, ${p.x - step / 2} ${p.y}, ${p.x} ${p.y}` : `M ${p.x} ${p.y}`; }).join(' ');
  return `<svg viewBox="0 0 60 28" aria-hidden="true"><path d="${path}"/>${at.map(p => `<polygon points="${p.x},${p.y - 6} ${p.x + 5},${p.y} ${p.x},${p.y + 6} ${p.x - 5},${p.y}" fill="${p.colour}"/>`).join('')}</svg>`;
}

const ARPEGGIO_ICON = `<svg viewBox="0 0 60 28" aria-hidden="true">${[22, 16, 10, 4, 10, 16, 22].map((y, i) => `<rect x="${3 + i * 8}" y="${y}" width="6" height="4" rx="2"/>`).join('')}</svg>`;

/** A chord's pattern when it is not the section's, else null. */
export const ownPattern = (chord, section) => chord.pattern && getPattern(chord.pattern) !== getPattern(section.pattern) ? getPattern(chord.pattern) : null;

/** The bar above both views: the section, its two views, and its clip. clip = { range, notes } or null. */
export function renderViewBar({ song, section, view, nodes, clip }) {
  const pattern = getPattern(section.pattern), names = nodes.map(n => n.name), differ = section.chords.filter(c => ownPattern(c, section)).length;
  const progression = names.length ? names.slice(0, 3).join(' → ') + (names.length > 3 ? ' → …' : '') : t('mainview.chordsEmpty');
  const tab = (id, icon, what) => `<button role="tab" aria-selected="${id === view}" class="view-choice${id === view ? ' on' : ''}" data-mainview="${id}">
      ${icon}<span><b>${esc(t('mainview.' + id))}</b><small>${esc(what)}</small></span></button>`;
  return `<h2>${esc(secName(section))}</h2>
    <div class="view-choices" role="tablist">${tab('chords', progressionIcon(nodes), progression)}${tab('patterns', ARPEGGIO_ICON, differ ? t('mainview.patternsOwn', { name: patternName(pattern), n: differ }) : t('mainview.patternsWhat', { name: patternName(pattern) }))}</div>
    ${clip ? renderClip(song.sections.indexOf(section), t('midi.drag'), clip.range, clip.notes) : ''}`;
}

/** kind: one of PATTERN_KINDS, 'fit' for those that suit the genre, 'liked' for favourites, 'mine' for the user's own. */
function patternsOf(kind, genreId, favourites) {
  return kind === 'fit' ? patternsFor(genreId) : kind === 'mine' ? PATTERNS.filter(p => p.own) : kind === 'liked' ? PATTERNS.filter(p => favourites.has(p.id)) : PATTERNS.filter(p => p.kind === kind);
}

/** The columns only: the search redraws them while the field keeps the focus. */
export function renderPatternColumns({ song, section, target, preview, kind, filter, favourites }) {
  if (kind === 'mine' && !filter.search && !PATTERNS.some(p => p.own)) return `<div class="busy-none"><p>${esc(t('pat.mineEmpty'))}</p><button data-patternfolder="1">${esc(t('pat.openFolder'))}</button></div>`;
  // A search looks through the whole library, whatever kind is open.
  const from = filter.search ? PATTERNS : patternsOf(kind, song.genre, favourites);
  const alsoNamed = p => [patternName(p), groupName(PATTERN_GROUPS.find(g => g.id === p.group) ?? { id: p.group, name: '' })];
  const shown = filterPatterns(from, filter.search ? { search: filter.search, length: filter.length, alsoNamed } : { ...filter, alsoNamed });
  if (!shown.length) return `<p class="busy-none">${esc(t(kind === 'liked' && !filter.search && !favourites.size ? 'pat.noFavourites' : 'pat.nothing'))}</p>`;
  const options = { preview: preview ?? FALLBACK, current: getPattern(section.chords[target]?.pattern ?? section.pattern), favourites, showKind: ['fit', 'liked', 'mine'].includes(kind) || !!filter.search };
  return BUSY_LEVELS.map((_, level) => {
    const cards = shown.filter(p => busyLevel(p) === level);
    return `<section class="busy-col"><header><b>${esc(t('pat.busy.' + level))}</b><span>${esc(t('pat.hits.' + level))}</span><i class="beats-mark">${'<s></s>'.repeat([1, 4, 8, 16][level])}</i></header>
      ${cards.map(p => card(p, options)).join('') || `<p class="busy-none">${esc(t('pat.none'))}</p>`}</section>`;
  }).join('');
}

/** Filters that would leave nothing to choose between are not shown. */
function renderFilters({ song, kind, filter, favourites }) {
  const own = patternsOf(kind, song.genre, favourites);
  const groups = PATTERN_KINDS.includes(kind) ? PATTERN_GROUPS.filter(g => own.some(p => p.group === g.id)).map(g => [g.id, groupName(g)])
    : PATTERN_KINDS.filter(k => own.some(p => p.kind === k)).map(k => [k, t('pat.kind.' + k)]);
  const chips = (name, value, list) => list.length < 2 ? '' : `<span class="chips" role="group">${[[null, t('pat.all')], ...list].map(([id, label]) =>
    `<button class="chip${value === id ? ' on' : ''}" data-chip="${name}" data-value="${id ?? ''}" aria-pressed="${value === id}">${esc(label)}</button>`).join('')}</span>`;
  const long = PATTERNS.some(p => p.bars >= 4) ? [['short', t('pat.short')], ['long', t('pat.long')]] : [];
  return `<div class="pat-filters"><input id="patternSearch" type="search" placeholder="${esc(t('pat.search'))}" value="${esc(filter.search)}" autocomplete="off" spellcheck="false">
    ${chips('group', filter.group, groups)}${chips('length', filter.length, long)}</div>`;
}

/**
 * What the next choice is for: the whole section or one of its chords. The chosen one says what it plays now
 * and, as a chord may come twice, in which bar it stands; the others only when they have a pattern of their own.
 */
function renderTargets(section, target, chordNames) {
  const button = (id, on, name, details, tip) => `<button class="${on ? 'on' : ''}" data-patternfor="${id}" aria-pressed="${on}" data-tip="${esc(tip)}">${esc(name)}${details ? `<small>${esc(details)}</small>` : ''}</button>`;
  let beat = 0;
  const chords = section.chords.map((c, i) => {
    const own = ownPattern(c, section), name = patternName(getPattern(c.pattern ?? section.pattern)), on = i === target;
    const at = { bar: Math.floor(beat / 4) + 1, beat: beat % 4 + 1, name };
    beat += c.beats;
    return button(i, on, chordNames[i], on ? t('pat.inBar', at) : patternName(own), t('pat.forChord', at));
  }).join('');
  return `<div class="pat-for"><span>${esc(t('pat.for'))}</span>${button('section', target == null, t('pat.forSection', { section: secName(section) }), patternName(getPattern(section.pattern)), t('pat.forSectionTip'))}${chords}
    ${section.chords[target]?.pattern ? `<button class="pat-reset" data-patternreset="1">${esc(t('pat.reset'))}</button>` : ''}</div>`;
}

/**
 * A short list for the selected chord, shown over the stage: what suits the genre, after the user's favourites.
 * Its state is that of the whole view, with the chord as the target.
 */
export function renderPatternMenu({ song, section, target, preview, favourites, chordNames }) {
  const own = ownPattern(section.chords[target], section), fits = patternsFor(song.genre);
  const shown = [...new Set([...(own ? [own] : []), ...PATTERNS.filter(p => favourites.has(p.id)), ...fits])];
  const options = { preview: preview ?? FALLBACK, current: own, favourites, showKind: true };
  return `<header><b>${esc(t('pat.nowChord', { chord: chordNames[target] }))}</b><span>${esc(t('pat.how'))}</span><button data-allpatterns="1">${esc(t('pat.showAll'))}</button></header>
    <button class="same${own ? '' : ' on'}" data-samepattern="1" aria-pressed="${!own}">${esc(t('pat.reset'))} <small>${esc(patternName(getPattern(section.pattern)))}</small></button>
    <div class="pattern-grid">${shown.map(p => card(p, options)).join('')}</div>`;
}

/**
 * The whole view. preview = { voicing, context } of the section's first chord, or null;
 * filter = { group, length, search }; favourites = Set of pattern ids; target = index of the chord that the
 * choice is for, or null for the section; chordNames = the chords as shown on the stage.
 */
export function renderPatterns(state) {
  const { song, section, kind, favourites, canAdd, target, chordNames } = state;
  const chord = section.chords[target], genre = getGenre(song.genre);
  const entry = (k, icon, name, what) => `<button class="kind${k === kind ? ' on' : ''}" data-kind="${k}" aria-pressed="${k === kind}">
      <span class="kind-icon">${icon}</span><span class="kind-text"><b>${esc(name)}</b><span>${esc(what)}</span></span><span class="kind-count">${patternsOf(k, song.genre, favourites).length}</span></button>`;
  const kinds = entry('fit', '♪', t('pat.fits', { genre: genreName(genre) }), t('pat.kindWhat.fit')) + entry('liked', '★', t('pat.favourites'), t('pat.kindWhat.liked'))
    + (canAdd ? entry('mine', '✎', t('pat.mine'), t('pat.kindWhat.mine')) : '')
    + PATTERN_KINDS.map(k => entry(k, drawing(getPattern(ICONS[k]), FALLBACK, 30), t('pat.kind.' + k), t('pat.kindWhat.' + k))).join('');
  const choice = (value, label) => `<button class="${section.swing === value ? 'on' : ''}" data-swing="${value ?? 'auto'}">${esc(label)}</button>`;
  return `<div class="pat-head">
      ${renderTargets(section, target, chordNames)}
      <span class="seg" data-tip="${esc(t('pat.swingTip'))}"><span class="seg-label">${esc(t('pat.swing'))}</span>${choice(null, t('pat.swingAuto', { swing: t('pat.swing.' + SWING.indexOf(swingOf({ ...section, swing: null }))) }))}${SWING.map((v, i) => choice(v, t('pat.swing.' + i))).join('')}</span>
      ${chord ? '' : `<button data-patternall="1">${esc(t('pat.useAll'))}</button>`}</div>
    <div class="pat-body"><nav class="pat-kinds"><h3><i>1</i>${esc(t('pat.askKind'))}</h3>${kinds}</nav>
      <div class="pat-busy"><h3><i>2</i>${esc(t('pat.askBusy'))}<span>${esc(chord ? t('pat.howChord', { chord: chordNames[target] }) : t('pat.how'))}</span></h3>${renderFilters(state)}${kind === 'mine' && PATTERNS.some(p => p.own) ? `<p class="pat-folder"><button data-patternfolder="1">${esc(t('pat.openFolder'))}</button> ${esc(t('pat.folderNote'))}</p>` : ''}<div class="busy-cols">${renderPatternColumns(state)}</div></div></div>`;
}

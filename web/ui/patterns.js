// Playing patterns: the second view of a section. Kinds on the left, patterns in columns from sparse to
// dense. Each card draws the pattern on the section's own first chord.

import { PATTERNS, PATTERN_KINDS, BUSY_LEVELS, SWING, getPattern, playChord, busyLevel, fitsGenre } from '../engine/patterns.js';
import { getGenre } from '../engine/genres.js';
import { t } from '../i18n/strings.js';
import { esc, secName, renderClip } from './panels.js';

const FALLBACK = { bass: 48, upper: [60, 64, 67] };   // an empty section still shows what a pattern does
const ICONS = { held: ['held-halves'], pulse: ['pulse-quarters'], arp: ['arp-updown'], hands: ['hands-oompah'] };

function drawPattern(pattern, voicing, height) {
  const beats = pattern.bars * 4, W = 160, notes = playChord(pattern, voicing, { start: 0, beats });
  const all = notes.map(n => n.note), upper = all.filter(n => n > voicing.bass + 12 || n >= voicing.upper[0]);
  const lo = Math.min(...upper), span = Math.max(1, Math.max(...upper) - lo);
  const isBass = n => n < lo;
  const y = n => isBass(n) ? height - 5 - Math.min(5, (n - voicing.bass) / 2.4) : 2 + (1 - (n - lo) / span) * (height - 20);
  const grid = Array.from({ length: beats - 1 }, (_, i) => `<line x1="${(i + 1) / beats * W}" x2="${(i + 1) / beats * W}" y1="0" y2="${height}"/>`).join('');
  return `<svg viewBox="0 0 ${W} ${height}" preserveAspectRatio="none" aria-hidden="true">${grid}${notes.map(n =>
    `<rect class="${isBass(n.note) ? 'bass' : ''}" x="${(n.start / beats * W + 0.5).toFixed(1)}" y="${y(n.note).toFixed(1)}" width="${Math.max(1.5, n.beats / beats * W - 1.5).toFixed(1)}" height="3" rx="1"/>`).join('')}</svg>`;
}

function card(pattern, { voicing, current, showKind }) {
  const on = pattern.id === current.id;
  return `<button class="pattern${on ? ' on' : ''}" data-pattern="${pattern.id}" aria-pressed="${on}">
    <span class="pattern-name">${esc(pattern.name)}${on ? `<em>✓ ${esc(t('pat.inUse'))}</em>` : showKind ? `<em>${esc(t('pat.kind.' + pattern.kind))}</em>` : ''}</span>
    ${drawPattern(pattern, voicing, 44)}</button>`;
}

/** The bar above both views: the section, what to do with it, and its clip. clip = { range, notes } or null. */
export function renderViewBar({ song, section, view, mapOpen, clip, voicing }) {
  const pattern = getPattern(section.pattern), tab = (id, icon, what) => `<button role="tab" aria-selected="${id === view}" class="view-choice${id === view ? ' on' : ''}" data-mainview="${id}">
      <span class="view-icon">${icon}</span><span><b>${esc(t('mainview.' + id))}</b><small>${esc(what)}</small></span></button>`;
  const i = song.sections.indexOf(section);
  return `<button id="mapBtn" aria-expanded="${mapOpen}" data-tip="${esc(t('map.tip'))}">${esc(t(mapOpen ? 'map.hide' : 'map.show', { n: song.sections.length }))}</button>
    <h2>${esc(secName(section))}</h2>
    <div class="view-choices" role="tablist">${tab('chords', '<i class="gem-icon"></i>', t('mainview.chordsWhat'))}${tab('patterns', drawPattern(pattern, voicing ?? FALLBACK, 30), t('mainview.patternsWhat', { name: pattern.name }))}</div>
    ${clip ? renderClip(i, t('midi.drag'), clip.range, clip.notes) : ''}`;
}

/** kind: a kind from PATTERN_KINDS, or 'fit' for those that suit the genre. */
export function renderPatterns({ song, section, voicing, kind }) {
  const genre = getGenre(song.genre), current = getPattern(section.pattern);
  const inKind = k => PATTERNS.filter(p => k === 'fit' ? fitsGenre(p, song.genre) : p.kind === k);
  const shown = inKind(kind);
  const kinds = ['fit', ...PATTERN_KINDS].map(k => `<button class="kind${k === kind ? ' on' : ''}" data-kind="${k}" aria-pressed="${k === kind}">
      <span class="kind-icon">${k === 'fit' ? '★' : drawPattern(getPattern(ICONS[k][0]), FALLBACK, 30)}</span>
      <span class="kind-text"><b>${esc(k === 'fit' ? t('pat.fits', { genre: genre.name }) : t('pat.kind.' + k))}</b><span>${esc(t('pat.kindWhat.' + k))}</span></span>
      <span class="kind-count">${inKind(k).length}</span></button>`).join('');
  const columns = BUSY_LEVELS.map((_, level) => {
    const cards = shown.filter(p => busyLevel(p) === level);
    return `<section class="busy-col"><header><b>${esc(t('pat.busy.' + level))}</b><span>${esc(t('pat.hits.' + level))}</span><i class="beats-mark">${'<s></s>'.repeat([1, 4, 8, 16][level])}</i></header>
      ${cards.map(p => card(p, { voicing: voicing ?? FALLBACK, current, showKind: kind === 'fit' })).join('') || `<p class="busy-none">${esc(t('pat.none'))}</p>`}</section>`;
  }).join('');
  return `<div class="pat-head">
      <span class="pat-now">${esc(t('pat.now', { section: secName(section) }))} <b>${esc(current.name)}</b></span>
      <span class="seg" data-tip="${esc(t('pat.swingTip'))}"><span class="seg-label">${esc(t('pat.swing'))}</span>${SWING.map(v => `<button class="${section.swing === v ? 'on' : ''}" data-swing="${v}">${esc(t('pat.swing.' + SWING.indexOf(v)))}</button>`).join('')}</span>
      <button data-patternall="1">${esc(t('pat.useAll'))}</button></div>
    <div class="pat-body"><nav class="pat-kinds"><h3><i>1</i>${esc(t('pat.askKind'))}</h3>${kinds}</nav>
      <div class="pat-busy"><h3><i>2</i>${esc(t('pat.askBusy'))}<span>${esc(t('pat.how'))}</span></h3><div class="busy-cols">${columns}</div></div></div>`;
}

// Playing patterns: the second view of a section. Kinds on the left, patterns in columns from sparse to
// dense. Each card draws the pattern on the section's own first chord.

import { PATTERNS, PATTERN_KINDS, BUSY_LEVELS, SWING, getPattern, playChord, busyLevel, fitsGenre } from '../engine/patterns.js';
import { getGenre } from '../engine/genres.js';
import { t } from '../i18n/strings.js';
import { atmosphere } from './colors.js';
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

/** The bar above both views: the section, its two views, and its clip. clip = { range, notes } or null. */
export function renderViewBar({ song, section, view, nodes, clip }) {
  const pattern = getPattern(section.pattern), names = nodes.map(n => n.name);
  const progression = names.length ? names.slice(0, 3).join(' → ') + (names.length > 3 ? ' → …' : '') : t('mainview.chordsEmpty');
  const tab = (id, icon, what) => `<button role="tab" aria-selected="${id === view}" class="view-choice${id === view ? ' on' : ''}" data-mainview="${id}">
      ${icon}<span><b>${esc(t('mainview.' + id))}</b><small>${esc(what)}</small></span></button>`;
  return `<h2>${esc(secName(section))}</h2>
    <div class="view-choices" role="tablist">${tab('chords', progressionIcon(nodes), progression)}${tab('patterns', ARPEGGIO_ICON, t('mainview.patternsWhat', { name: pattern.name }))}</div>
    ${clip ? renderClip(song.sections.indexOf(section), t('midi.drag'), clip.range, clip.notes) : ''}`;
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

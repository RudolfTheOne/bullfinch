// Palette: a grid by function and a circle of fifths, in the same visual language as the stage (cell
// colour = brightness, small bar = tension, crimson outline = dramatic, dashed = outside the key,
// open corner = sus). Outer ring = major triad, inner = minor triad.

import { makeChord, chordSymbol, QUALITIES } from '../engine/chords.js';
import { scale, diatonicChord, analyze, effectiveChord, keyNotes, signature, familyOf, isModal, inKey, parallelKeys, passingTarget, goalOn } from '../engine/keys.js';
import { transpose, pc, mod, note } from '../engine/pitch.js';
import { tension, isDramatic } from '../engine/tension.js';
import { brightness, brightnessToZ } from '../engine/brightness.js';
import { atmosphere, rgba, colors } from './colors.js';
import { t } from '../i18n/strings.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** Rows of written chords for the grid. */
export function gridRows(key) {
  const sc = scale(key);
  const T = key.tonic;
  const at = (s, m) => transpose(T, s, m);
  const rows = [];
  rows.push({ id: 'diatonic', chords: [0, 1, 2, 3, 4, 5, 6].map(d => diatonicChord(key, d)) });
  rows.push({ id: 'seventh', chords: [0, 1, 2, 3, 4, 5, 6].map(d => diatonicChord(key, d, { seventh: true })) });
  const sixth = diatonicChord(key, 5).q === 'dim' ? 3 : 5;   // no ninth on a diminished chord
  rows.push({ id: 'colour', chords: [makeChord(T, 'sus2'), makeChord(T, 'sus4'), makeChord(sc[3], 'sus2'), makeChord(sc[4], 'sus4'), makeChord(sc[4], '7sus4'),
    makeChord(T, familyOf(key) === 'major' ? 'add9' : 'madd9'), makeChord(sc[sixth], diatonicChord(key, sixth).q === 'min' ? 'madd9' : 'add9')] });
  if (isModal(key)) {
    rows.push({ id: 'borrowed', chords: borrowedChords(key) });
    rows.push(...towardRows(key, sc, [1, 2, 3, 4, 5, 6].filter(d => diatonicChord(key, d).q !== 'dim')));
  } else if (key.mode === 'major') {
    rows.push({ id: 'borrowed', chords: [makeChord(T, 'min'), makeChord(at(3, 5), 'min'), makeChord(at(4, 7), 'min'), makeChord(at(2, 3), 'maj'), makeChord(at(5, 8), 'maj'), makeChord(at(6, 10), 'maj'), makeChord(at(1, 1), 'maj')] });
    rows.push(...towardRows(key, sc, [1, 2, 3, 4, 5]));
  } else {
    rows.push({ id: 'borrowed', chords: [makeChord(T, 'maj'), makeChord(at(3, 5), 'maj'), makeChord(at(4, 7), 'maj'), makeChord(at(4, 7), '7'), makeChord(at(1, 1), 'maj'), makeChord(at(6, 11), 'dim7')] });
    rows.push(...towardRows(key, sc, [2, 3, 5, 6]));
  }
  return rows;
}
/** What a mode borrows from plain major and minor on the same tonic; the closer of the two goes first. */
function borrowedChords(key) {
  const all = parallelKeys(key).flatMap(k => [0, 1, 2, 3, 4, 5, 6].map(d => diatonicChord(k, d))).filter(ch => ch.q !== 'dim' && !inKey(ch, key));
  return all.filter((ch, i) => all.findIndex(x => chordSymbol(x) === chordSymbol(ch)) === i).slice(0, 7);
}
/**
 * The two kinds of chord that lead to each degree: its V7, and the diminished chord a semitone below it. Both
 * are labelled by what they lead to (V7/iv), not as chords of the key (G7 in A minor is not "VII7" here).
 */
function towardRows(key, sc, degrees) {
  const goal = d => analyze(goalOn(key, d), key).key.replace('b', '♭');
  const below = d => makeChord(transpose(sc[d], 6, 11), 'dim');
  const led = degrees.filter(d => passingTarget(below(d), key));
  return [{ id: 'secondary', chords: degrees.map(d => makeChord(transpose(sc[d], 4, 7), '7')), labels: degrees.map(d => 'V7/' + goal(d)) },
    { id: 'leading', chords: led.map(below), labels: led.map(d => 'vii°/' + goal(d)) }];
}

function cellInfo(ch, key, tex) {
  const e = effectiveChord(ch, key, tex);
  const tn = tension(e, key), z = brightnessToZ(brightness(e, key), key);
  const an = analyze(ch, key);
  return { e, tn, z, an, dramatic: isDramatic(e, key, e.q, tn), sus: QUALITIES[ch.q].family === 'sus' };
}

const romanSize = n => n.length <= 4 ? 9.5 : n.length <= 6 ? 8.5 : 7.5;
const nameSize = n => n.length <= 4 ? 11.5 : n.length <= 5 ? 10.5 : n.length <= 6 ? 9.5 : 8.5;

export function renderGrid(key, tex, mode) {
  const rows = gridRows(key);
  let h = `<div class="pal-grid">`;
  rows.forEach((r, ri) => {
    h += `<div class="pal-row"><div class="pal-row-label">${esc(t('pal.row.' + r.id))}</div><div class="pal-cells">`;
    r.chords.forEach((ch, ci) => {
      const i = cellInfo(ch, key, 0);
      if (r.labels) i.an = { ...i.an, label: r.labels[ci] };
      const col = atmosphere(i.z);
      const cls = ['pal-cell', i.dramatic ? 'dramatic' : '', i.an.diatonic ? '' : 'out', i.sus ? 'sus' : ''].join(' ');
      h += `<button class="${cls}" data-pal="${ri}:${ci}" draggable="true" style="--cell:${col};--cellbg:${rgba(col, 0.2)}" title="${esc(i.an.label)}">`
        + `<span class="pal-name" style="font-size:${nameSize(chordSymbol(ch))}px">${esc(chordSymbol(ch))}</span><span class="pal-roman" style="font-size:${romanSize(i.an.label)}px">${esc(i.an.label)}</span>`
        // Tension as a thin bar along the bottom edge: the full width stays free for the name and numeral.
        + `<span class="pal-tension"><i style="width:${Math.round(12 + i.tn * 88)}%"></i></span></button>`;
    });
    h += `</div></div>`;
  });
  h += `</div>`;   // what a click does is said once, above the grid, with the real chord
  // What the marks mean, in single words (details in the tooltips).
  h += `<div class="glyph-key"><span data-tip="${esc(t('pk.outTip'))}"><i class="gk-cell out"></i>${esc(t('pk.out'))}</span>`
    + `<span data-tip="${esc(t('gk.dramaTip'))}"><i class="gk-cell drama"></i>${esc(t('gk.drama'))}</span>`
    + `<span data-tip="${esc(t('pk.barTip'))}"><i class="gk-cell bar"></i>${esc(t('pk.bar'))}</span></div>`;
  return h;
}
export function gridChord(key, ref) {
  const [ri, ci] = ref.split(':').map(Number);
  return gridRows(key)[ri].chords[ci];
}

// ---------------------------------------------------------------- circle of fifths
const CIRCLE = ['C', 'G', 'D', 'A', 'E', 'B', 'F#', 'Db', 'Ab', 'Eb', 'Bb', 'F'];
const MINOR = ['A', 'E', 'B', 'F#', 'C#', 'G#', 'D#', 'Bb', 'F', 'C', 'G', 'D'];
const parse = s => note('CDEFGAB'.indexOf(s[0]), s[1] === '#' ? 1 : s[1] === 'b' ? -1 : 0);

/** Spell a pitch class the way the key does: its own note if it has one, else by the key's side of the circle. */
function spellIn(key, p) {
  const own = keyNotes(key).find(n => pc(n) === p);
  if (own) return own;
  // Chromatic degrees as borrowed-chord names spell them: ♭II, ♭III, III (major III in minor), ♯IV/♭V, ♭VI, VI, ♭VII.
  const off = mod(p - pc(key.tonic), 12);
  const pref = [0, 1, 1, 2, 2, 3, signature(key) < 0 ? 4 : 3, 4, 5, 5, 6, 6][off];
  // Fewest accidentals wins (no G♭♭ in D♭); on a tie the degree name above decides.
  let best = transpose(key.tonic, pref, off);
  for (let k = 0; k < 7; k++) {
    const n = transpose(key.tonic, k, off);
    if (Math.abs(n.a) < Math.abs(best.a)) best = n;
  }
  return best;
}
/** The same click always gives the same chord in a key; only its spelling follows the key. */
export function circleChord(ring, i, key) {
  const p = pc(parse(ring === 'outer' ? CIRCLE[i] : MINOR[i]));
  const root = key ? spellIn(key, p) : parse(ring === 'outer' ? CIRCLE[i] : MINOR[i]);
  return makeChord(root, ring === 'outer' ? 'maj' : 'min');
}

export function renderCircle(key, size = 300) {
  const cx = size / 2, cy = size / 2, R1 = size * 0.47, R2 = size * 0.33, R3 = size * 0.2;
  const c = colors();
  let s = `<svg class="pal-circle" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">`;
  const arc = (r0, r1, a0, a1) => {
    const p = (r, a) => [cx + r * Math.sin(a), cy - r * Math.cos(a)];
    const [x0, y0] = p(r1, a0), [x1, y1] = p(r1, a1), [x2, y2] = p(r0, a1), [x3, y3] = p(r0, a0);
    return `M${x0},${y0} A${r1},${r1} 0 0 1 ${x1},${y1} L${x2},${y2} A${r0},${r0} 0 0 0 ${x3},${y3} Z`;
  };
  const step = Math.PI * 2 / 12;
  for (let i = 0; i < 12; i++) {
    const a0 = (i - 0.5) * step, a1 = (i + 0.5) * step;
    for (const ring of ['outer', 'inner']) {
      const ch = circleChord(ring, i, key);
      const inf = cellInfo(ch, key, 0);
      const col = atmosphere(inf.z);
      const diatonic = inf.an.diatonic;
      const r0 = ring === 'outer' ? R2 : R3, r1 = ring === 'outer' ? R1 : R2;
      const isTonic = pc(ch.root) === pc(key.tonic) && ((ring === 'outer') === (familyOf(key) === 'major'));
      s += `<path class="circle-cell${diatonic ? ' in' : ''}" data-circle="${ring}:${i}" d="${arc(r0 + 1, r1 - 1, a0 + 0.01, a1 - 0.01)}" fill="${rgba(col, diatonic ? 0.42 : 0.12)}" stroke="${isTonic ? c.resolved : diatonic ? col : 'rgba(255,255,255,0.12)'}" stroke-width="${isTonic ? 2.4 : diatonic ? 1.3 : 0.8}"><title>${esc(chordSymbol(ch))} · ${esc(inf.an.label)}</title></path>`;
      const rm = (r0 + r1) / 2, am = i * step;
      s += `<text x="${cx + rm * Math.sin(am)}" y="${cy - rm * Math.cos(am) + 4}" text-anchor="middle" class="circle-label${diatonic ? ' in' : ''}" pointer-events="none">${esc(chordSymbol(ch))}</text>`;
      // Tension tick on the inner edge.
      if (diatonic) {
        const rt = r0 + 4, len = 2 + inf.tn * 10;
        s += `<line x1="${cx + rt * Math.sin(am)}" y1="${cy - rt * Math.cos(am)}" x2="${cx + (rt + len) * Math.sin(am)}" y2="${cy - (rt + len) * Math.cos(am)}" stroke="${inf.dramatic ? c.crimson : '#fff'}" stroke-opacity="0.6" stroke-width="2" pointer-events="none"/>`;
      }
    }
  }
  s += `<circle cx="${cx}" cy="${cy}" r="${R3 - 2}" fill="#0b1020" stroke="rgba(255,255,255,0.1)"/>`;
  s += `<text x="${cx}" y="${cy + 5}" text-anchor="middle" class="circle-key">${esc(chordSymbol(makeChord(key.tonic, familyOf(key) === 'minor' ? 'min' : 'maj')))}</text>`;
  s += `</svg><p class="hint">${esc(t('pal.circleTip'))}</p>`;
  return s;
}

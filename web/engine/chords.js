// Chord qualities and chord objects.
// A chord is { id, root: note, q: qualityId, bass: note|null, beats, tex: 0|1|2|null }.
// Tones are spelled from the root by (letter steps, semitones), so B♭7 contains A♭, not G♯.

import { transpose, pc, noteName, parseNote, sameNote, mod } from './pitch.js';

// deg = label used by the brightness formula, steps/semis = spelled interval.
const T = (deg, steps, semis) => ({ deg, steps, semis });
const R = T('1', 0, 0), M3 = T('3', 2, 4), m3 = T('b3', 2, 3), P5 = T('5', 4, 7), d5 = T('b5', 4, 6), A5 = T('#5', 4, 8);
const M7 = T('7', 6, 11), m7 = T('b7', 6, 10), d7 = T('bb7', 6, 9), M6 = T('6', 5, 9);
const M9 = T('9', 1, 14), b9 = T('b9', 1, 13), s9 = T('#9', 1, 15), P11 = T('11', 3, 17), s11 = T('#11', 3, 18), M13 = T('13', 5, 21);
const M2 = T('2', 1, 2), P4 = T('4', 3, 5);

// family: used by genre quality weights. sym: chord-symbol suffix.
export const QUALITIES = {
  maj:      { sym: '',          family: 'triad',   tones: [R, M3, P5] },
  min:      { sym: 'm',         family: 'triad',   tones: [R, m3, P5] },
  dim:      { sym: '°',         family: 'dim',     tones: [R, m3, d5] },
  aug:      { sym: '+',         family: 'aug',     tones: [R, M3, A5] },
  sus2:     { sym: 'sus2',      family: 'sus',     tones: [R, M2, P5] },
  sus4:     { sym: 'sus4',      family: 'sus',     tones: [R, P4, P5] },
  '7':      { sym: '7',         family: 'seventh', tones: [R, M3, P5, m7] },
  maj7:     { sym: 'maj7',      family: 'seventh', tones: [R, M3, P5, M7] },
  m7:       { sym: 'm7',        family: 'seventh', tones: [R, m3, P5, m7] },
  m7b5:     { sym: 'ø7',        family: 'dim',     tones: [R, m3, d5, m7] },
  dim7:     { sym: '°7',        family: 'dim',     tones: [R, m3, d5, d7] },
  mMaj7:    { sym: 'm(maj7)',   family: 'seventh', tones: [R, m3, P5, M7] },
  '6':      { sym: '6',         family: 'sixth',   tones: [R, M3, P5, M6] },
  m6:       { sym: 'm6',        family: 'sixth',   tones: [R, m3, P5, M6] },
  '69':     { sym: '6/9',       family: 'sixth',   tones: [R, M3, P5, M6, M9] },
  add9:     { sym: 'add9',      family: 'add9',    tones: [R, M3, P5, M9] },
  madd9:    { sym: 'madd9',      family: 'add9',    tones: [R, m3, P5, M9] },
  '9':      { sym: '9',         family: 'ninth',   tones: [R, M3, P5, m7, M9] },
  maj9:     { sym: 'maj9',      family: 'ninth',   tones: [R, M3, P5, M7, M9] },
  m9:       { sym: 'm9',        family: 'ninth',   tones: [R, m3, P5, m7, M9] },
  m11:      { sym: 'm11',       family: 'ninth',   tones: [R, m3, P5, m7, M9, P11] },
  '13':     { sym: '13',        family: 'ninth',   tones: [R, M3, P5, m7, M9, M13] },
  maj7s11:  { sym: 'maj7♯11',   family: 'ninth',   tones: [R, M3, P5, M7, s11] },
  '7s11':   { sym: '7♯11',      family: 'ninth',   tones: [R, M3, P5, m7, s11] },
  '7b9':    { sym: '7♭9',       family: 'seventh', tones: [R, M3, P5, m7, b9] },
  '7s9':    { sym: '7♯9',       family: 'seventh', tones: [R, M3, P5, m7, s9] },
  '7sus4':  { sym: '7sus4',     family: 'sus',     tones: [R, P4, P5, m7] },
  '9sus4':  { sym: '9sus4',     family: 'sus',     tones: [R, P4, P5, m7, M9] },
};

export const QUALITY_IDS = Object.keys(QUALITIES);

let nextId = 1;
export function newChordId() { return 'c' + (nextId++).toString(36) + Math.floor(Math.random() * 1e6).toString(36); }

export function makeChord(root, q = 'maj', { bass = null, beats = 4, tex = null } = {}) {
  if (!QUALITIES[q]) throw new Error('unknown quality ' + q);
  return { id: newChordId(), root: { ...root }, q, bass: bass && !sameNote(bass, root) ? { ...bass } : null, beats, tex };
}

/** Spelled chord tones (root first, stacked order). */
export function chordTones(ch, q = ch.q) {
  return QUALITIES[q].tones.map(t => ({ ...transpose(ch.root, t.steps, t.semis), deg: t.deg }));
}

export function chordPcs(ch, q = ch.q) {
  const s = new Set(chordTones(ch, q).map(pc));
  if (ch.bass) s.add(pc(ch.bass));
  return [...s];
}

export function bassNote(ch) { return ch.bass || ch.root; }

export function isSus(q) { return QUALITIES[q].family === 'sus'; }
export function hasThird(q, kind) { return QUALITIES[q].tones.some(t => t.deg === kind); }

export function chordSymbol(ch, q = ch.q, opts = {}) {
  let s = noteName(ch.root, opts) + QUALITIES[q].sym;
  if (ch.bass) s += '/' + noteName(ch.bass, opts);
  return s;
}

/** Parse symbols like "Am7", "F#m7b5", "Bbmaj7/D", "Gsus4", "C". */
export function parseChord(str, opts = {}) {
  const m = /^\s*([A-G](?:bb|##|b|#|♭|♯)?)(.*?)(?:\/([A-G](?:bb|##|b|#|♭|♯)?))?\s*$/.exec(str);
  if (!m) return null;
  const root = parseNote(m[1]);
  const suf = m[2].replace(/♭/g, 'b').replace(/♯/g, '#');
  const map = {
    '': 'maj', M: 'maj', m: 'min', min: 'min', dim: 'dim', '°': 'dim', aug: 'aug', '+': 'aug',
    sus2: 'sus2', sus4: 'sus4', sus: 'sus4', 7: '7', maj7: 'maj7', M7: 'maj7', 'Δ': 'maj7', m7: 'm7', min7: 'm7',
    m7b5: 'm7b5', 'ø': 'm7b5', 'ø7': 'm7b5', dim7: 'dim7', '°7': 'dim7', 'm(maj7)': 'mMaj7', mMaj7: 'mMaj7',
    6: '6', m6: 'm6', '6/9': '69', 69: '69', add9: 'add9', 'm(add9)': 'madd9', madd9: 'madd9',
    9: '9', maj9: 'maj9', m9: 'm9', m11: 'm11', 13: '13', 'maj7#11': 'maj7s11', '7#11': '7s11', '7b9': '7b9', '7#9': '7s9',
    '7sus4': '7sus4', '9sus4': '9sus4',
  };
  const q = map[suf];
  if (!root || !q) return null;
  const bass = m[3] ? parseNote(m[3]) : null;
  return makeChord(root, q, { bass, ...opts });
}

/** Interval content relative to the root, as semitone set (for roughness etc.). */
export function qualityIntervals(q) { return QUALITIES[q].tones.map(t => mod(t.semis, 12)); }

export function cloneChord(ch, patch = {}) {
  return { ...ch, root: { ...ch.root }, bass: ch.bass ? { ...ch.bass } : null, id: newChordId(), ...patch };
}

export function chordsEqual(a, b) {
  return !!a && !!b && sameNote(a.root, b.root) && a.q === b.q &&
    ((!a.bass && !b.bass) || sameNote(a.bass, b.bass));
}

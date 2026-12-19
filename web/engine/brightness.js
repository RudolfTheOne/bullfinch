// Brightness: one value drives both the colour of a chord and its depth on the floor.
//   brightness = w · colour(chord) + (1 − w) · position(chord, key)
//
// colour   ∈ [−1, 1]: the chord's own quality relative to its root: sum of tone weights / 2
//          (major 3rd +1, minor 3rd −1, sus 0, ♭5 −1, maj7 +0.5, ♯11 +0.5, ...), minus a
//          dissonance penalty. C = +0.5, Am = −0.5, Csus4 = 0, B° = −1 before the penalty.
// position ∈ [−1, 1]: mean line-of-fifths position of the chord's notes relative to the tonic
//          note, divided by 4. Sharpward = brighter, flatward = darker.
//
// W_CONSTRAINTS lists rankings any musician would agree with; they bound w from both sides.
// BRIGHTNESS_W is chosen inside that interval and checked against listener ratings
// (Lahdelma & Eerola 2016) in tests/engine.test.js.

import { chordTones, QUALITIES, makeChord } from './chords.js';
import { fifthsPos, sameNote, noteName, note } from './pitch.js';
import { tonicChord, familyOf } from './keys.js';
import { chordRoughness } from './tension.js';

export const TONE_COLOUR = {
  '1': 0, '3': 1, 'b3': -1, '2': 0, '4': 0, '5': 0, 'b5': -1, '#5': 0.5,
  '7': 0.5, 'b7': -0.25, 'bb7': -0.5, '6': 0.25,
  '9': 0.1, 'b9': -0.5, '#9': -0.25, '11': 0, '#11': 0.5, '13': 0.1, 'b13': -0.5,
};
export const POSITION_SCALE = 4;

export function colourScore(q) {
  const sum = QUALITIES[q].tones.reduce((s, t) => s + (TONE_COLOUR[t.deg] ?? 0), 0);
  return Math.max(-1, Math.min(1, sum / 2));
}

/**
 * Dissonance penalty ≥ 0 subtracted from the colour: roughness above the major triad's.
 * There is deliberately no tritone term: in Lahdelma & Eerola's data the dominant ninth is rated
 * well above the minor triad, so a tritone alone does not darken a chord. It shows as tension.
 */
export const ROUGHNESS_WEIGHT = 0.5;
const dissCache = new Map();
export function dissonancePenalty(q) {
  if (!dissCache.has(q)) {
    const ch = makeChord(note(0), q), ref = chordRoughness(makeChord(note(0), 'maj'));
    dissCache.set(q, ROUGHNESS_WEIGHT * Math.max(0, chordRoughness(ch) - ref) / ref);
  }
  return dissCache.get(q);
}
/** Colour term of the formula: quality colour minus dissonance. */
export function colourTerm(q) { return colourScore(q) - dissonancePenalty(q); }

export function positionScore(ch, key, q = ch.q) {
  const notes = chordTones(ch, q);
  if (ch.bass && !notes.some(n => sameNote(n, ch.bass))) notes.push(ch.bass);
  const t = fifthsPos(key.tonic);
  const mean = notes.reduce((s, n) => s + (fifthsPos(n) - t), 0) / notes.length;
  return Math.max(-1, Math.min(1, mean / POSITION_SCALE));
}

/** Known rankings, each a linear inequality in w (all in C major). */
export const W_CONSTRAINTS = [
  { id: 'Am<C', darker: 'Am', brighter: 'C', margin: 0 },
  { id: 'Fm<<Dm', darker: 'Fm', brighter: 'Dm', margin: 0.15 }, // clearly darker
  { id: 'Abmaj7<C', darker: 'Abmaj7', brighter: 'C', margin: 0 },
  { id: 'Fm<Abmaj7', darker: 'Fm', brighter: 'Abmaj7', margin: 0 },
];

/**
 * Feasible interval of w for inequalities brighter − darker > margin,
 * where each side is w·c + (1−w)·p. Returns { lo, hi, rows }.
 */
export function wInterval(rows) {
  let lo = 0, hi = 1;
  const out = [];
  for (const r of rows) {
    // f(w) = w·(cB − cD) + (1 − w)·(pB − pD) − margin = w·(dc − dp) + dp − margin > 0
    const dc = r.brighter.c - r.darker.c, dp = r.brighter.p - r.darker.p;
    const a = dc - dp, b = dp - r.margin;
    let bound = null;
    if (Math.abs(a) < 1e-12) { if (b <= 0) { lo = 1; hi = 0; } }
    else if (a > 0) { bound = -b / a; lo = Math.max(lo, bound); }
    else { bound = -b / a; hi = Math.min(hi, bound); }
    out.push({ id: r.id, side: a > 0 ? 'w >' : 'w <', bound });
  }
  return { lo, hi, rows: out };
}

// Must stay inside wInterval(); see the tests.
export const BRIGHTNESS_W = 0.65;

export function brightness(ch, key, { w = BRIGHTNESS_W, q = ch.q } = {}) {
  return w * colourTerm(q) + (1 - w) * positionScore(ch, key, q);
}

/**
 * Maps brightness to the floor depth / colour scale z ∈ [0, 1] (0 = front, dark; 1 = back, light).
 * Monotonic, so it never changes the ranking.
 *
 * With a key the scale is anchored on the tonic triad (major 0.62, minor 0.38) and every other chord
 * sits at a fixed distance from it (Z_SLOPE · Δb), the same in every key. Chords far outside the key
 * may reach the ends.
 */
export const Z_TONIC = { major: 0.62, minor: 0.38 };
export const Z_SLOPE = 0.5;
const anchorCache = new Map();
export function keyAnchor(key) {
  const id = noteName(key.tonic) + key.mode;
  if (!anchorCache.has(id)) anchorCache.set(id, brightness(tonicChord(key), key));
  return anchorCache.get(id);
}
export function brightnessToZ(b, key = null) {
  if (!key) return Math.max(0, Math.min(1, 0.5 + 0.62 * b));
  return Math.max(0, Math.min(1, Z_TONIC[familyOf(key)] + Z_SLOPE * (b - keyAnchor(key))));
}

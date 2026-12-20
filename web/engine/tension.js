// Tension and attraction from published models.
//
// 1. Lerdahl, Tonal Pitch Space (2001): chord distance δ(x→y) = i + j + k
//    i = region (key) distance on the circle of fifths,
//    j = root distance on the (diatonic, else chromatic) circle of fifths,
//    k = pitch classes of y's basic space not in x's, summed over levels a–d.
//    Lerdahl & Krumhansl (2007, Music Perception 24/4, Figs. 13–14): melodic attraction
//    α = (s₂ / s₁) · (1 / n²), s = anchoring strength in the basic space without the fifths
//    level (root 4, triad 3, diatonic 2, chromatic 1), n = semitones; harmonic attraction
//    α_rh = 10 · α_rvl / δ, α_rvl = sum of the voice-leading attractions.
// 2. Sethares (1993) dissonance curve for sensory roughness of the voiced chord.
// 3. Krumhansl & Kessler (1982) probe-tone profiles for tonal stability of chord tones.
//
// tension(chord, key) ∈ [0, 1]; the tonic in root position is exactly 0 in every texture.

import { pc, mod, transpose, sameNote } from './pitch.js';
import { chordTones, chordPcs, QUALITIES } from './chords.js';
import { scalePcs, relativeMajor, tonicChord, texturedQuality, inKey } from './keys.js';

// ------------------------------------------------------------------ Krumhansl–Kessler
export const KK = {
  major: [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88],
  minor: [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17],
};
// Not measured for the other modes: each takes the profile of major or minor, with the values of the note it
// changes and of the note it puts in its place exchanged.
const exchanged = (profile, a, b) => profile.map((v, i) => profile[i === a ? b : i === b ? a : i]);
Object.assign(KK, { lydian: exchanged(KK.major, 5, 6), mixolydian: exchanged(KK.major, 11, 10),
  dorian: exchanged(KK.minor, 8, 9), phrygian: exchanged(KK.minor, 2, 1) });
export function kkInstability(pcs, key) {
  const prof = KK[key.mode], t = pc(key.tonic), max = Math.max(...prof), min = Math.min(...prof);
  const vals = pcs.map(p => (max - prof[mod(p - t, 12)]) / (max - min));
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}

// ------------------------------------------------------------------ Sethares roughness
export const SETHARES = { dstar: 0.24, s1: 0.0207, s2: 18.96, b1: 3.51, b2: 5.75 };
const N_PARTIALS = 6, ROLL = 0.88;
function pairDiss(f1, a1, f2, a2) {
  const fmin = Math.min(f1, f2), fd = Math.abs(f2 - f1);
  const s = SETHARES.dstar / (SETHARES.s1 * fmin + SETHARES.s2);
  return Math.min(a1, a2) * (Math.exp(-SETHARES.b1 * s * fd) - Math.exp(-SETHARES.b2 * s * fd));
}
/** Total roughness of a set of MIDI notes with harmonic partials. */
export function roughness(midis) {
  const parts = [];
  for (const m of midis) {
    const f0 = 440 * Math.pow(2, (m - 69) / 12);
    for (let h = 1; h <= N_PARTIALS; h++) parts.push([f0 * h, Math.pow(ROLL, h - 1)]);
  }
  let d = 0;
  for (let i = 0; i < parts.length; i++)
    for (let j = i + 1; j < parts.length; j++) d += pairDiss(parts[i][0], parts[i][1], parts[j][0], parts[j][1]);
  return d;
}
/** Register-independent roughness of the chord: close position from the root at C4..B4, per note. */
export function chordRoughness(ch, q = ch.q) {
  const tones = QUALITIES[q].tones.map(t => 60 + t.semis); // fixed root: interval content only
  return roughness(tones) / tones.length;
}

// ------------------------------------------------------------------ Tonal Pitch Space
const MAJOR_STEPS = [0, 2, 4, 5, 7, 9, 11];
function collection(fifths) { // diatonic collection (major-scale pcs) whose tonic is fifths·7
  const t = mod(fifths * 7, 12);
  return MAJOR_STEPS.map(s => mod(t + s, 12));
}
function homeCollectionIndex(key) {
  return mod(pc(relativeMajor(key).tonic) * 7, 12); // fifths index 0..11 (C=0, G=1, ...)
}
function regionsFor(pcs) {
  let maxIn = 0; const out = [];
  for (let r = 0; r < 12; r++) {
    const coll = collection(r);
    const n = pcs.filter(p => coll.includes(p)).length;
    if (n > maxIn) { maxIn = n; out.length = 0; }
    if (n === maxIn) out.push(r);
  }
  return out;
}
function fifthsDist(a, b) { const d = mod(a - b, 12); return Math.min(d, 12 - d); }

function chordLevels(ch, q = ch.q, diatonic) {
  const tones = chordTones(ch, q).map(pc);
  const root = pc(ch.root);
  const fifth = QUALITIES[q].tones.find(t => t.deg === '5' || t.deg === 'b5' || t.deg === '#5');
  const b = new Set([root]);
  if (fifth) b.add(mod(root + fifth.semis, 12));
  const c = new Set(tones);
  const d = new Set([...diatonic, ...tones]);
  return [new Set([root]), b, c, d];
}

function diatonicRootDist(r1, r2, coll) {
  // Order the collection along fifths (F C G D A E B for C major) and measure cyclically.
  const sorted = [...coll].sort((x, y) => mod(x * 7, 12) - mod(y * 7, 12));
  // Rotate so the sequence is contiguous on the line of fifths.
  const fifthsIdx = sorted.map(p => mod(p * 7, 12));
  let start = 0;
  for (let i = 0; i < 7; i++) if (!fifthsIdx.includes(mod(fifthsIdx[i] - 1, 12))) start = i;
  const order = [...sorted.slice(start), ...sorted.slice(0, start)];
  const i1 = order.indexOf(r1), i2 = order.indexOf(r2);
  if (i1 < 0 || i2 < 0) return null;
  const d = Math.abs(i1 - i2);
  return Math.min(d, 7 - d);
}

/**
 * δ(x → y): both chords with their keys' regions. x is interpreted in its home region,
 * y in the region (diatonic collection) that contains it and minimises δ.
 */
export function tpsDistance(x, y, key, { qx = x.q, qy = y.q } = {}) {
  // x is read in the region nearest to the key that contains it (the tonic in its own key).
  const home = homeCollectionIndex(key);
  const xRegions = regionsFor(chordTones(x, qx).map(pc));
  xRegions.sort((r1, r2) => fifthsDist(r1, home) - fifthsDist(r2, home));
  const homeX = xRegions[0];
  const collX = collection(homeX);
  const lx = chordLevels(x, qx, collX);
  const ypcs = chordTones(y, qy).map(pc);
  let best = Infinity, bestParts = null;
  // Candidate regions: all that contain the most of y's tones.
  let maxIn = 0;
  const regions = [];
  for (let r = 0; r < 12; r++) {
    const coll = collection(r);
    const n = ypcs.filter(p => coll.includes(p)).length;
    if (n > maxIn) { maxIn = n; regions.length = 0; }
    if (n === maxIn) regions.push(r);
  }
  for (const r of regions) {
    const coll = collection(r);
    const i = fifthsDist(r, homeX);
    const rx = pc(x.root), ry = pc(y.root);
    let j = coll.includes(rx) && coll.includes(ry) ? diatonicRootDist(rx, ry, coll) : null;
    if (j == null) j = fifthsDist(mod(rx * 7, 12), mod(ry * 7, 12));
    const ly = chordLevels(y, qy, coll);
    let k = 0;
    for (let lv = 0; lv < 4; lv++) for (const p of ly[lv]) if (!lx[lv].has(p)) k++;
    const dlt = i + j + k;
    if (dlt < best) { best = dlt; bestParts = { i, j, k, region: r }; }
  }
  return { delta: best, ...bestParts };
}

/** Anchoring strength of a pitch class in the basic space of chord y in key. */
function anchoring(p, y, qy, key) {
  const lv = chordLevels(y, qy, scalePcsOfKey(key));
  if (lv[0].has(p)) return 4;
  if (lv[2].has(p)) return 3;
  if (lv[3].has(p)) return 2;
  return 1;
}
function scalePcsOfKey(key) { return scalePcs(key); }

/**
 * Harmonic attraction x → y (Lerdahl 2001): sum of melodic attractions α = (s₂/s₁)/n² of the
 * voices that move by step (n = 1 or 2 semitones). s₁ is the anchoring strength of the
 * starting pitch in the basic space of x (its own chord in its key), s₂ that of the goal
 * pitch in the basic space of y. With voicings, voices are matched by the given pairs;
 * otherwise every pitch class of x goes to its nearest pitch class of y.
 */
export function attraction(x, y, key, { qx = x.q, qy = y.q, pairs = null, keyY = key } = {}) {
  let sum = 0;
  const yPcs = chordPcs({ ...y, q: qy });
  const moves = pairs || chordPcs({ ...x, q: qx }).map(p1 => {
    let bestN = 99, bestP = p1;
    for (const p2 of yPcs) {
      const d = Math.min(mod(p2 - p1, 12), mod(p1 - p2, 12));
      if (d < bestN) { bestN = d; bestP = p2; }
    }
    return [p1, bestP, bestN];
  });
  for (const [p1, p2, nRaw] of moves) {
    const n = Math.abs(nRaw);
    if (n === 0 || n > 2) continue; // only steps attract
    const s1 = anchoring(mod(p1, 12), x, qx, key), s2 = anchoring(mod(p2, 12), y, qy, keyY);
    sum += (s2 / s1) / (n * n);
  }
  return sum;
}

/** Harmonic attraction α_rh = 10 · α_rvl / δ(x → y) (Lerdahl & Krumhansl 2007, Fig. 14). */
export function harmonicAttraction(x, y, key, opts = {}) {
  const rvl = attraction(x, y, key, opts);
  const d = tpsDistance(x, y, key, { qx: opts.qx ?? x.q, qy: opts.qy ?? y.q }).delta;
  return d > 0 ? (10 * rvl) / d : 0;
}

// ------------------------------------------------------------------ combined tension
export const TENSION_WEIGHTS = { tps: 0.3, rough: 0.15, kk: 0.15, pull: 0.4, inversion: 0.08, gain: 1.1 };
const TPS_NORM = 14, PULL_FLOOR = 0.8, PULL_RANGE = 2.4;

/**
 * Zero point: the tonic in the same texture as the chord being measured. Texture is colour, not
 * function, so the 7th it adds to every chord must not count as tension. Extensions written into the
 * chord (Am9 at "simple") still count.
 */
const tonicCache = new Map();
export function tonicBaseline(key, tex = 0) {
  const id = pc(key.tonic) + key.mode + tex;
  if (!tonicCache.has(id)) {
    const t0 = tonicChord(key);
    const t = { ...t0, q: texturedQuality(t0, key, tex) };
    // Pull is measured from the chord as written toward the tonic's core (the triad: where a resolution
    // lands). Texture tones (the 7th of Cmaj7, the 9th of Am9) step into the triad too, but they are
    // colour, and Asus2 must still lean toward Am inside an Am9 texture.
    tonicCache.set(id, { t, core: t0, rough: chordRoughness(t), kk: kkInstability(chordPcs(t), key) });
  }
  return tonicCache.get(id);
}

/** Components and total tension of a chord in a key (ch.texLevel, set by effectiveChord, picks the zero point). */
export function tensionParts(ch, key, q = ch.q) {
  const base = tonicBaseline(key, ch.texLevel ?? 0);
  const tps = tpsDistance(base.t, ch, key, { qy: q }).delta;
  const roughRel = Math.max(0, chordRoughness(ch, q) - base.rough) / (base.rough * 1.5);
  const kk = Math.max(0, kkInstability(chordPcs({ ...ch, q }), key) - base.kk) / 0.5;
  const pull = harmonicAttraction(ch, base.core, key, { qx: q === ch.q && ch.baseQ ? ch.baseQ : q });
  const inv = ch.bass && !sameNote(ch.bass, ch.root) ? 1 : 0;
  const w = TENSION_WEIGHTS;
  const parts = {
    tps: Math.min(1, tps / TPS_NORM),
    rough: Math.min(1, roughRel),
    kk: Math.min(1, kk),
    pull: Math.max(0, Math.min(1, (pull - PULL_FLOOR) / PULL_RANGE)),
    inversion: inv,
  };
  const total = w.gain * (w.tps * parts.tps + w.rough * parts.rough + w.kk * parts.kk + w.pull * parts.pull + w.inversion * parts.inversion);
  return { ...parts, raw: { tps, pull }, total: Math.max(0, Math.min(1, total)) };
}

/**
 * A suspended fourth only delays the chord on its root, so it keeps most of that chord's tension even when its
 * own notes lie close to the tonic (Gsus4 in C). A sus2 rests by itself.
 */
const SUSPENSION = 0.6;
export function tension(ch, key, q = ch.q) {
  const own = tensionParts(ch, key, q).total;
  if (!/sus4$/.test(q)) return own;
  const delayed = { ...ch, q: 'maj', baseQ: 'maj' };
  if (!inKey({ ...delayed, bass: null }, key)) delayed.q = delayed.baseQ = 'min';
  return Math.max(own, SUSPENSION * tensionParts(delayed, key).total);
}

/**
 * Dramatic tension (V7, V7♭9, diminished chords): drawn with a crimson outline. The tritone must be the
 * key's own one, between the leading tone and the fourth degree, or the chord must be diminished; G7 in
 * A minor has a tritone but leans softly toward C.
 */
export const DRAMATIC_THRESHOLD = 0.62;
export function isDramatic(ch, key, q = ch.q, t = tension(ch, key, q)) {
  if (t < DRAMATIC_THRESHOLD) return false;
  if (QUALITIES[q].family === 'dim') return true;
  const ps = chordPcs({ ...ch, q });
  const lead = pc(transpose(key.tonic, 6, 11)), fourth = pc(transpose(key.tonic, 3, 5));
  return ps.includes(lead) && ps.includes(fourth);
}


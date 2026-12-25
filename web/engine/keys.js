// Keys: { tonic: note, mode }, mode = one of MODES.
// Minor = natural minor collection; the harmonic leading tone is allowed on V and vii°
// (E7 in A minor is the normal cadence, not a borrowed chord). The other modes are taken as they are: their
// colour is the one note that differs from major or minor, and a leading tone would cover it.

import { note, pc, transpose, noteName, fifthsPos, mod, sameNote, interval, parseNote } from './pitch.js';
import { makeChord, chordTones, chordPcs, QUALITIES, chordSymbol, isSus } from './chords.js';

/** From the brightest to the darkest; each has one note lower than the one before it. */
export const MODES = ['lydian', 'major', 'mixolydian', 'dorian', 'minor', 'phrygian'];
const MAJOR_STEPS = [0, 2, 4, 5, 7, 9, 11];
/** The degree of the major scale with the same notes on which each mode starts. */
const START = { major: 0, dorian: 1, phrygian: 2, lydian: 3, mixolydian: 4, minor: 5 };
const rotate = (list, mode) => MAJOR_STEPS.map((_, i) => list[(i + START[mode]) % 7]);
const perMode = list => Object.fromEntries(MODES.map(m => [m, rotate(list, m)]));
export const MODE_STEPS = Object.fromEntries(MODES.map(m => [m, rotate(MAJOR_STEPS, m).map(s => mod(s - MAJOR_STEPS[START[m]], 12))]));

/** 'major' or 'minor', by the third of the tonic chord. */
export const familyOf = key => MODE_STEPS[key.mode][2] === 4 ? 'major' : 'minor';
/** As written in a key's name: "A Dorian", but "A minor". */
export const modeName = mode => mode === 'major' || mode === 'minor' ? mode : mode[0].toUpperCase() + mode.slice(1);
/** A mode other than plain major and minor. */
export const isModal = key => key.mode !== 'major' && key.mode !== 'minor';
/** The major key with the same notes. */
export function relativeMajor(key) {
  const d = mod(7 - START[key.mode], 7);
  return makeKey(transpose(key.tonic, d, MODE_STEPS[key.mode][d]), 'major');
}

export function makeKey(tonic, mode = 'major') { return { tonic: { ...tonic }, mode }; }
export function parseKey(s) {
  const m = /^\s*([A-G](?:b|#|♭|♯)?)\s*(m|min|minor|major|maj)?\s*$/.exec(s);
  if (!m) return null;
  return makeKey(parseNote(m[1]), m[2] && m[2].startsWith('m') && m[2] !== 'maj' && m[2] !== 'major' ? 'minor' : 'major');
}
export function keysEqual(a, b) { return sameNote(a.tonic, b.tonic) && a.mode === b.mode; }

/** Spelled scale (7 notes, one per letter). */
export function scale(key) {
  return MODE_STEPS[key.mode].map((semis, i) => transpose(key.tonic, i, semis));
}
export function scalePcs(key) { return scale(key).map(pc); }

/** Allowed pitch classes for "in key" checks (minor adds the raised 7th). */
export function keyPcSet(key) {
  const s = new Set(scalePcs(key));
  if (key.mode === 'minor') s.add(mod(pc(key.tonic) + 11, 12));
  return s;
}

export function keyName(key, opts = {}) {
  return noteName(key.tonic, opts) + (isModal(key) ? ' ' + modeName(key.mode) : key.mode === 'minor' ? 'm' : '');
}

/** Number of accidentals in the key signature (+ sharps, - flats). */
export function signature(key) {
  return fifthsPos(relativeMajor(key).tonic);
}

/** Diatonic seventh-chord / triad quality on each degree. */
const TRIADS = perMode(['maj', 'min', 'min', 'maj', 'maj', 'min', 'dim']);
const SEVENTHS = perMode(['maj7', 'm7', 'm7', 'maj7', '7', 'm7', 'm7b5']);
export function diatonicChord(key, degree, { seventh = false, beats = 4 } = {}) {
  const root = scale(key)[mod(degree, 7)];
  return makeChord(root, (seventh ? SEVENTHS : TRIADS)[key.mode][mod(degree, 7)], { beats });
}
export function tonicChord(key, opts = {}) { return diatonicChord(key, 0, opts); }
/** The chord that tells a mode from plain major or minor: D in C Lydian, B♭ in C Mixolydian. Null in major and minor. */
export function colourChord(key) {
  const degree = { lydian: 1, mixolydian: 6, dorian: 3, phrygian: 1 }[key.mode];
  return degree == null ? null : diatonicChord(key, degree);
}
/** Dominant chord of a key (major V even in minor). */
export function dominantChord(key, { seventh = true, beats = 4 } = {}) {
  return makeChord(transpose(key.tonic, 4, 7), seventh ? '7' : 'maj', { beats });
}

/**
 * A tonic: on the key's tonic, with the key's own third, a perfect (or no) fifth and no minor seventh
 * where the key has a major one. C7 in C is V7/IV and C+ leads to F, so neither is a tonic; Am7 in
 * A minor and C7 in C Mixolydian are.
 */
function tonicQuality(q, key) {
  const degs = QUALITIES[q].tones.map(t => t.deg);
  if (degs[1] !== (familyOf(key) === 'major' ? '3' : 'b3')) return false;
  if (degs.includes('b5') || degs.includes('#5')) return false;
  return !(MODE_STEPS[key.mode][6] === 11 && degs.includes('b7'));
}
export function isTonic(ch, key) {
  return sameNote(ch.root, key.tonic) && !ch.bass && tonicQuality(ch.q, key);
}

/** Spelled notes of the key (minor adds the raised 7th of harmonic minor). */
export function keyNotes(key) {
  const sc = scale(key);
  return key.mode === 'minor' ? [...sc, transpose(key.tonic, 6, 11)] : sc;
}
/** A chord is in the key when every tone is a key note by spelling: A♭ is not G♯ (Fm is not in A minor). */
export function inKey(ch, key) {
  const notes = keyNotes(key);
  const tones = chordTones(ch);
  if (ch.bass) tones.push(ch.bass);
  return tones.every(t => notes.some(n => sameNote(n, t)));
}

/** Major and minor on the same tonic, the closer one first, without the key itself. */
export function parallelKeys(key) {
  const near = familyOf(key), far = near === 'major' ? 'minor' : 'major';
  return [near, far].filter(m => m !== key.mode).map(m => makeKey(key.tonic, m));
}
/** The parallel major or minor that a chord from outside the key belongs to, or null. */
export function borrowedFrom(ch, key) {
  return inKey(ch, key) ? null : parallelKeys(key).find(k => inKey(ch, k)) ?? null;
}

// ---------------------------------------------------------------- scale of a chord
/**
 * Seven steps of the scale that fits a chord in a key, in semitones above its root: [0, …, < 12].
 * It is the key's own scale with the chord's own notes put in place of the steps they are spelled on: D7
 * in C brings its F♯, E7 in A minor its G♯, D in A minor its F♯ (Dorian), so a passing note never clashes
 * with the chord. Chords borrowed from minor, and a major tonic in minor, take the whole parallel scale;
 * in a mode so does every chord of the parallel major or minor.
 */
export function chordScale(chord, key) {
  const parallel = borrowedFrom(chord, key);
  const borrowed = parallel && (key.mode !== 'minor' || sameNote(chord.root, key.tonic));
  const base = scale(borrowed ? parallel : key);
  const root = pc(chord.root), steps = Array(7).fill(null);
  for (const tone of QUALITIES[chord.q].tones) steps[mod(tone.steps, 7)] ??= mod(tone.semis, 12);
  for (let step = 1; step < 7; step++) {
    if (steps[step] != null) continue;
    let next = step + 1;
    while (next < 7 && steps[next] == null) next++;
    // Room must be left for the steps up to the next chord note.
    const low = steps[step - 1] + 1, high = (next < 7 ? steps[next] : 12) - (next - step);
    const own = mod(pc(base.find(n => n.l === mod(chord.root.l + step, 7))) - root, 12);
    steps[step] = Math.max(low, Math.min(high, own));
  }
  return steps;
}

// ---------------------------------------------------------------- roman numerals
// Degrees are counted on the plain major or minor scale of the key's family, the way musicians name them:
// ♭VII in Mixolydian, ♯iv° in Lydian, ♭II in Phrygian, IV in Dorian.
const NUM = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];

function thirdKind(q) {
  const degs = QUALITIES[q].tones.map(t => t.deg);
  if (degs.includes('b5') && degs.includes('b3')) return 'dim';
  if (degs.includes('#5')) return 'aug';
  if (degs.includes('3')) return 'maj';
  if (degs.includes('b3')) return 'min';
  return 'sus';
}

function baseRoman(root, key) {
  const deg = mod(root.l - key.tonic.l, 7);
  const ref = MODE_STEPS[familyOf(key)][deg];
  let diff = mod(pc(root) - pc(key.tonic) - ref + 6, 12) - 6;
  if (familyOf(key) === 'minor' && deg === 6 && diff === 1) diff = 0; // leading tone in minor: vii°, not ♯vii°
  return { deg, prefix: diff < 0 ? 'b'.repeat(-diff) : '#'.repeat(diff) };
}

function romanFor(root, q, key) {
  const { deg, prefix } = baseRoman(root, key);
  const k = thirdKind(q);
  let n = NUM[deg];
  if (k === 'min' || k === 'dim') n = n.toLowerCase();
  if (k === 'dim') n += '°';
  if (k === 'aug') n += '+';
  return prefix + n;
}

/**
 * Roman numeral analysis. Returns { key: vocabulary key for genre weights,
 * label: display label, kind: 'diatonic'|'borrowed'|'secondary'|'chromatic' }.
 */
export function analyze(ch, key) {
  const k = thirdKind(ch.q);
  const base = romanFor(ch.root, ch.q, key);
  const diatonic = inKey(ch, key);
  let vocab = base.replace('+', '');
  let kind = diatonic ? 'diatonic' : 'chromatic';
  if (k === 'sus') {
    // A sus chord stands in for the triad of its degree: Asus4 in A minor weighs as i, not as I
    // (which genre tables use for the major tonic). The minor-key Vsus4 resolves to the major V.
    const { deg, prefix } = baseRoman(ch.root, key);
    const fn = prefix || (familyOf(key) === 'minor' && deg === 4) ? NUM[deg] : romanFor(ch.root, TRIADS[key.mode][deg], key).replace('°', '');
    vocab = prefix + fn;
    kind = diatonic ? 'diatonic' : 'chromatic';
  }
  // Secondary dominants: major / dominant-7 chord a fifth above a diatonic non-tonic degree.
  // In minor a plain A is a brighter tonic, but A7 is the V7 of iv. An added sixth or ninth is only colour.
  const major = familyOf(key) === 'major';
  const dominant = ['7', '9', '7b9', '13', '7s9'].includes(ch.q);
  const minorColour = !major && (['V', 'IV', 'bII'].includes(vocab) || (vocab === 'I' && !dominant));
  if (!diatonic && !minorColour && (dominant || ['maj', 'add9', '6', '69'].includes(ch.q))) {
    const target = transpose(ch.root, 3, 5); // a fifth below = a fourth up
    const sc = scale(key);
    const tIdx = sc.findIndex(n => sameNote(n, target));
    if (tIdx > 0) {
      const goal = goalOn(key, tIdx);
      if (goal.q !== 'dim') {
        const tRoman = romanFor(target, goal.q, key);
        vocab = 'V/' + tRoman; kind = 'secondary';
      }
    }
  }
  // Borrowed / colour chords present in the genre vocabulary.
  const borrowedMajor = ['i', 'iv', 'v', 'bIII', 'bVI', 'bVII', 'bII', 'ii°', 'II'];
  const borrowedMinor = ['V', 'IV', 'bII', 'I'];
  if (kind === 'chromatic' && (major ? borrowedMajor : borrowedMinor).includes(vocab)) kind = 'borrowed';
  if (key.mode === 'minor' && (vocab === 'V' || vocab === 'vii°') && diatonic) kind = 'diatonic';
  // Anything that fits the parallel minor (in a mode, the parallel major too) counts as modal mixture.
  if (kind === 'chromatic' && key.mode !== 'minor'
      && parallelKeys(key).some(par => chordPcs(ch).every(p => scalePcs(par).includes(p)))) kind = 'borrowed';
  // Secondary dominants read "V7/vi": the quality goes on the V, before the slash.
  // So does a diminished chord on a step of the scale: E° in C is vii°/IV.
  const leads = /^[b#]/.test(base) ? null : passingTarget(ch, key);
  const signs = s => s.replace(/b/g, '♭').replace(/#/g, '♯');
  const figure = kind === 'secondary' ? secondaryFigure(ch) : null;
  const label = leads ? 'vii°' + (ch.q === 'dim7' ? '7/' : '/') + signs(analyze(leads, key).key)
    : figure != null
    ? 'V' + figure + signs(vocab.slice(1))
    : signs(base).replace(/°$/, ch.q === 'm7b5' ? '' : '°') + withInversion(romanQualitySuffix(ch.q), ch);   // half-diminished: "iiø7", not "ii°ø7"
  return { key: vocab, label, kind, diatonic };
}

/** The chord a dominant or a leading diminished chord finds on a step: the key's own, but in minor the major V. */
export function goalOn(key, degree) {
  return key.mode === 'minor' && degree === 4 ? dominantChord(key, { seventh: false }) : diatonicChord(key, degree);
}

/**
 * Diminished chord that leads up a semitone into a chord of the key other than the tonic (C♯°7 → Dm, and
 * E° → F in C: the top of C7): that chord, or null. The key's own diminished chords are not passing.
 */
export function passingTarget(ch, key) {
  if (!['dim', 'dim7'].includes(ch.q) || ch.bass || (ch.q === 'dim' && inKey(ch, key))) return null;
  const up = mod(pc(ch.root) + 1, 12);
  if (up === pc(key.tonic)) return null;       // vii°7 → i is the dominant, not a passing chord
  const d = scale(key).findIndex(n => pc(n) === up);
  return d > 0 ? goalOn(key, d) : null;
}

function romanQualitySuffix(q) {
  return ({ '7': '7', maj7: 'maj7', m7: '7', m7b5: 'ø7', dim7: '7', mMaj7: '(maj7)', '6': '6', m6: '6', '69': '6/9',
    add9: 'add9', madd9: 'add9', '9': '9', maj9: 'maj9', m9: '9', m11: '11', '13': '13', maj7s11: 'maj7♯11', '7s11': '7♯11',
    '7b9': '7♭9', '7s9': '7♯9', sus2: 'sus2', sus4: 'sus4', '7sus4': '7sus4', '9sus4': '9sus4' })[q] || '';
}
/**
 * What stands between V and the slash of a secondary dominant. An inverted one shows its inversion, not its added
 * sixth or ninth: V⁶/V. Null when the bass is no note of the chord: then it is named by its own step.
 */
function secondaryFigure(ch) {
  if (!ch.bass) return romanQualitySuffix(ch.q);
  const plain = ['add9', '6', '69'].includes(ch.q) ? { ...ch, q: 'maj' } : ch;
  const seventh = { ...ch, q: '7' };
  const shown = chordTones(plain).some(t => sameNote(t, ch.bass)) ? plain
    : plain.q === 'maj' && chordTones(seventh).some(t => sameNote(t, ch.bass)) ? seventh : null;   // C/B♭ is C7 on its seventh
  return shown && withInversion(romanQualitySuffix(shown.q), shown);
}
/** Figured-bass inversion: triads ⁶ / ⁶₄, seventh chords ⁶₅ / ⁴₃ / ⁴₂ (replacing the 7). Others: /bass. */
function withInversion(suffix, ch) {
  if (!ch.bass) return suffix;
  const tones = chordTones(ch);
  const i = tones.findIndex(t => sameNote(t, ch.bass));
  const isTriad = tones.length === 3 && !['sus2', 'sus4'].includes(ch.q);
  const isSeventh = tones.length === 4 && /7$/.test(suffix);
  if (isTriad && i === 1) return suffix + '⁶';
  if (isTriad && i === 2) return suffix + '⁶₄';
  if (isSeventh && i >= 1) return suffix.replace(/7$/, '') + ['', '⁶₅', '⁴₃', '⁴₂'][i];
  return suffix + '/' + noteName(ch.bass);
}

// ---------------------------------------------------------------- texture
/**
 * Texture is harmonic: 0 = as written, 1 = warm (diatonic 7th or add9), 2 = ethereal (9ths, open
 * spread). Extensions are taken only when they fit the key. Returns the effective quality id.
 */
export function texturedQuality(ch, key, tex) {
  let q = ch.q;
  if (!tex) return q;
  const set = keyPcSet(key);
  const nat = new Set(scalePcs(key));
  const r = pc(ch.root);
  const has = (semis, s = set) => s.has(mod(r + semis, 12));
  const isDom = QUALITIES[q].tones.some(t => t.deg === 'b7') && thirdKind(q) === 'maj';
  // Step 1: warm.
  // A minor 7th on a major triad makes it a dominant (tritone, strong pull). Texture is colour, not function,
  // so only the key's own V gets it; elsewhere (VII in minor, Dorian IV, V/x written as triads) the 9th is added.
  const isV = r === mod(pc(key.tonic) + 7, 12);
  if (q === 'maj') q = has(11, nat) ? 'maj7' : has(10) && isV ? '7' : has(2) ? 'add9' : 'maj';
  else if (q === 'min') q = has(10, nat) ? 'm7' : has(2) ? 'madd9' : 'min';
  else if (q === 'dim') q = has(10, nat) && !passingTarget(ch, key) ? 'm7b5' : 'dim7';
  else if (q === 'sus4') q = has(10) ? '7sus4' : 'sus4';
  if (tex < 2) return q;
  // Step 2: ethereal.
  const nine = has(2);
  if (q === 'maj7') q = nine ? 'maj9' : has(6) ? 'maj7s11' : 'maj7';
  else if (q === '7') q = nine ? '9' : familyOf(key) === 'minor' || isDom ? (has(1) ? '7b9' : '7') : '7';
  else if (q === 'm7') q = nine ? 'm9' : 'm7';
  else if (q === 'add9') q = has(9) ? '69' : 'add9';
  else if (q === '7sus4') q = nine ? '9sus4' : '7sus4';
  else if (q === 'sus2') q = 'sus2';
  return q;
}

/** Effective chord: written chord with the texture applied (same id). */
export function effectiveChord(ch, key, sectionTex = 1) {
  const tex = ch.tex ?? sectionTex ?? 0;
  return { ...ch, q: texturedQuality(ch, key, tex), texLevel: tex, baseQ: ch.baseQ ?? ch.q };
}

// ---------------------------------------------------------------- transposition
/** Transpose a chord from key a to key b, keeping its scale-degree spelling. */
export function transposeChord(ch, from, to) {
  const iv = interval(from.tonic, to.tonic);
  const mv = n => transpose(n, iv.steps, iv.semis);
  let out = { ...ch, root: mv(ch.root), bass: ch.bass ? mv(ch.bass) : null };
  if (from.mode !== to.mode) out = remapMode(out, { tonic: to.tonic, mode: from.mode }, to);
  return out;
}

/**
 * Same tonic, other mode: chords of the old mode move to the new mode's chord on the same degree. Those that
 * belong to both stay as they are, the dominant of harmonic minor included. Where a mode has a diminished
 * chord in place of a major or minor one, the major chord a third below takes over: F in A minor becomes D in
 * A Dorian, not F♯°.
 */
export function remapMode(ch, from, to) {
  if (!inKey(ch, from) || inKey(ch, to)) return ch;
  if (from.mode === 'minor' && familyOf(to) === 'minor' && chordTones(ch).some(n => !scale(from).some(s => sameNote(s, n)))) return ch;
  const deg = mod(ch.root.l - from.tonic.l, 7);
  if (isModal(to) && TRIADS[to.mode][deg] === 'dim' && TRIADS[from.mode][deg] !== 'dim') {
    const below = mod(deg - 2, 7), seventh = QUALITIES[ch.q].tones.length > 3;
    return { ...ch, root: scale(to)[below], q: (seventh ? SEVENTHS : TRIADS)[to.mode][below], bass: null };
  }
  const newRoot = scale(to)[deg];
  const oldTri = TRIADS[from.mode][deg], newTri = TRIADS[to.mode][deg];
  let q = ch.q;
  if (oldTri !== newTri) {
    const conv = {
      'maj>min': { maj: 'min', '7': 'm7', maj7: 'm7', add9: 'madd9', '9': 'm9', maj9: 'm9', '6': 'm6' },
      'min>maj': { min: 'maj', m7: deg === 4 ? '7' : 'maj7', madd9: 'add9', m9: deg === 4 ? '9' : 'maj9', m6: '6', m11: 'maj9' },
      'dim>maj': { dim: 'maj', m7b5: 'maj7', dim7: 'maj7' },
      'maj>dim': { maj: 'dim', maj7: 'm7b5', '7': 'm7b5' },
      'min>dim': { min: 'dim', m7: 'm7b5' },
      'dim>min': { dim: 'min', m7b5: 'm7' },
    }[`${oldTri}>${newTri}`];
    q = conv?.[q] ?? (newTri === 'maj' ? 'maj' : newTri === 'min' ? 'min' : 'dim');
  }
  // A bass that is a note of the chord stays one: the B of G/B, not the B♭ of C minor.
  const as = (quality, root = newRoot) => {
    const out = { ...ch, root, q: quality, bass: null };
    if (ch.bass) out.bass = chordTones(out).find(n => n.l === mod(ch.bass.l + root.l - ch.root.l, 7)) ?? scale(to)[mod(ch.bass.l - from.tonic.l, 7)];
    return out;
  };
  const degs = QUALITIES[ch.q].tones.map(n => n.deg), seventh = degs.length > 3;
  const fits = list => list.map(x => as(x)).find(x => inKey(x, to));
  // Into minor, V and vii° keep the leading tone of harmonic minor.
  if (to.mode === 'minor' && from.mode === 'major') {
    if (deg === 4 && degs.includes('3')) { const v = fits([...(degs.includes('b7') ? degs.length > 4 ? ['7b9', '7'] : ['7'] : []), 'maj']); if (v) return v; }
    if (deg === 6 && ch.q === 'm7b5') { const vii = as('dim7', ch.root); if (inKey(vii, to)) return vii; }
  }
  // A suspension stays one where the new key has it.
  if (isSus(ch.q)) { const sus = fits([ch.q, ...(degs.includes('b7') ? ['7sus4'] : []), ...(ch.q === 'sus2' ? ['sus2', 'sus4'] : ['sus4', 'sus2'])]); if (sus) return sus; }
  // A sixth, seventh or ninth that the new key does not have gives way to its own seventh, or to the plain triad.
  return fits([q, ...(seventh ? [SEVENTHS[to.mode][deg]] : []), newTri]) ?? as(q);
}

/** Both spellings of the twelve tonics; the first of a pair is taken when neither is simpler. */
const TONICS = [['C'], ['Db', 'C#'], ['D'], ['Eb', 'D#'], ['E'], ['F'], ['F#', 'Gb'], ['G'], ['Ab', 'G#'], ['A'], ['Bb', 'A#'], ['B']]
  .map(names => names.map(parseNote));
/** The key on a pitch class, spelled with the fewest accidentals. */
export function keyOn(pitchClass, mode) {
  const [first, ...rest] = TONICS[mod(pitchClass, 12)].map(tonic => makeKey(tonic, mode));
  return rest.find(k => Math.abs(signature(k)) < Math.abs(signature(first))) ?? first;
}
export const keysOfMode = mode => TONICS.map((_, i) => keyOn(i, mode));
/** The 12 major and 12 minor keys. */
export function allKeys() { return [...keysOfMode('major'), ...keysOfMode('minor')]; }
/** The other modes with the same notes: every chord stays, only the tonic moves. */
export function relatedModes(key) {
  const major = relativeMajor(key);
  return MODES.filter(m => m !== key.mode).map(m => makeKey(transpose(major.tonic, START[m], MAJOR_STEPS[START[m]]), m));
}

/** A key as text and back, for the page: "Bb:dorian". */
export const keyId = key => noteName(key.tonic, { ascii: true }) + ':' + key.mode;
export function keyFromId(id) {
  const [tonic, mode] = String(id).split(':'), n = parseNote(tonic);
  return n && MODES.includes(mode) ? makeKey(n, mode) : null;
}

export { chordSymbol };

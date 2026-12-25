// Genre idioms and harmonic functions.
//
// Idiom bank: each genre lists its typical progressions in roman numerals (I–V–vi–IV, ii–V–I, ...). A
//   candidate that continues one of them, in its own order, gets a bonus. The bonus is capped
//   (IDIOM_CAP) so that a genre's classic move ranks high without hiding less expected choices.
// Functions: tonic (T), predominant (PD), dominant (D) and colour (C). The genre weights each step
//   (D → T strong in jazz, PD → T in rock). This gives direction to chords that no idiom covers.

import { pc, mod, transpose, noteName } from './pitch.js';
import { makeChord, QUALITIES } from './chords.js';
import { analyze, makeKey, familyOf, isModal, inKey, MODE_STEPS } from './keys.js';

const NUMS = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii'];
const RE = /^([b#♭♯]?)(VII|VI|IV|V|III|II|I|vii|vi|iv|v|iii|ii|i)(°|ø|\+)?(maj9|maj7|add9|sus2|sus4|11|13|7|9|6)?(?:\/(.+))?$/;

/** Root note of numeral `num` (with accidental) in key; degrees are counted as in analyze(). */
function rootOf(acc, num, key) {
  const d = NUMS.indexOf(num.toLowerCase());
  const a = acc === 'b' || acc === '♭' ? -1 : acc === '#' || acc === '♯' ? 1 : 0;
  return transpose(key.tonic, d, MODE_STEPS[familyOf(key)][d] + a);
}

function qualityOf(num, mark, suf) {
  const upper = num === num.toUpperCase();
  if (mark === '°') return suf === '7' ? 'dim7' : 'dim';
  if (mark === 'ø') return 'm7b5';
  if (mark === '+') return 'aug';
  if (upper) return ({ '': 'maj', '7': '7', 'maj7': 'maj7', '9': '9', 'maj9': 'maj9', '6': '6', 'add9': 'add9', sus2: 'sus2', sus4: 'sus4', '13': '13', '11': '9' })[suf || ''];
  return ({ '': 'min', '7': 'm7', '9': 'm9', '11': 'm11', '6': 'm6', 'add9': 'madd9', 'maj7': 'mMaj7', sus2: 'sus2', sus4: 'sus4' })[suf || ''];
}

/**
 * Chord from a roman numeral in a key: "IV", "vi7", "bVII7", "#iv°7", "iiø7", "V7/ii" (secondary),
 * "I/3" (third in the bass), "V/5". Returns null when it cannot be read.
 */
export function parseRoman(str, key) {
  const m = String(str).trim().match(RE);
  if (!m) return null;
  const [, acc, num, mark = '', suf = '', slash] = m;
  const q = qualityOf(num, mark, suf);
  if (!q) return null;
  let root = rootOf(acc, num, key);
  let bass = null;
  if (slash) {
    if (/^[b#]?[357]$/.test(slash)) {
      const i = { '3': 1, '5': 2, '7': 3 }[slash.replace(/[b#]/, '')];
      const t = QUALITIES[q].tones[i];
      if (t) bass = transpose(root, t.steps, t.semis);
    } else {
      // Secondary dominant: V/x stands a fifth above x.
      const target = parseRoman(slash, key);
      if (!target) return null;
      root = transpose(target.root, 4, 7);
    }
  }
  return makeChord(root, q, { bass });
}

/** Third kind of a quality: 'maj' | 'min' | 'dim' | 'aug' | 'sus'. */
function kindOf(q) {
  const degs = QUALITIES[q].tones.map(t => t.deg);
  if (degs.includes('b5') && degs.includes('b3')) return 'dim';
  if (degs.includes('#5')) return 'aug';
  if (degs.includes('3')) return 'maj';
  if (degs.includes('b3')) return 'min';
  return 'sus';
}
const isDom = q => { const d = QUALITIES[q].tones.map(t => t.deg); return d.includes('3') && d.includes('b7'); };
const hasMaj7 = q => QUALITIES[q].tones.some(t => t.deg === '7');

/**
 * How well a chord plays an idiom step (0–1): same root and third kind; a sus stands in at 0.6;
 * a dominant step wants no major 7th and a major-7th step no dominant; a slash in the idiom wants that
 * bass, a slash in the chord over a root-position step counts 0.7.
 */
export function stepMatch(ch, step) {
  if (!ch || !step || pc(ch.root) !== pc(step.root)) return 0;
  const a = kindOf(ch.q), b = kindOf(step.q);
  let k = a === b ? 1 : (a === 'sus' || b === 'sus') && b !== 'dim' && a !== 'dim' ? 0.6 : 0;
  if (!k) return 0;
  if (isDom(step.q) && hasMaj7(ch.q)) return 0;
  if (hasMaj7(step.q) && isDom(ch.q)) return 0;
  if (step.bass) k *= ch.bass && pc(ch.bass) === pc(step.bass) ? 1 : 0.55;
  else if (ch.bass) k *= 0.7;
  return k;
}

/** The relative key of the other mode (A minor ↔ C major): idioms written for one mode read in the other. */
function relativeOf(key) {
  return familyOf(key) === 'minor' ? makeKey(transpose(key.tonic, 2, 3), 'major') : makeKey(transpose(key.tonic, 5, 9), 'minor');
}

const parsed = new Map();
/** Idiom steps as chords in this key (cached). An idiom for the other mode is read in the relative key. */
function stepsIn(idiom, key) {
  const id = idiom.id + '|' + noteName(key.tonic) + key.mode;
  if (!parsed.has(id)) {
    const k = !idiom.mode || idiom.mode === familyOf(key) ? key : relativeOf(key);
    parsed.set(id, idiom.seq.map(s => parseRoman(s, k)));
  }
  return parsed.get(id);
}

/** An idiom's chords in this key (for the reason text: "Am–G–F–E", not numerals of another mode). */
export function idiomChords(idiom, key, start = 0) {
  const T = stepsIn(idiom, key);
  return idiom.loop ? [...T.slice(start), ...T.slice(0, start)] : T;
}

/** Ceiling of the idiom bonus: × (1 + IDIOM_CAP · match), match ≤ 1. */
export const IDIOM_CAP = 0.3;
const BY_DEPTH = [0, 0.45, 0.8, 1];
/**
 * True for a real idiom continuation rather than one shared chord pair; only these are named in the
 * reason and lifted in scoring. A pattern of 4 or more chords needs at least 2 matching chords before
 * the candidate. Shorter ones (ii–V–I) also count from their start, or with one chord and the next.
 */
export const isRealIdiom = m => !!m && (m.depth >= 2
  || (m.idiom.seq.length < 4 && ((m.depth >= 1 && m.nextOk) || m.fromStart)));

/**
 * Best idiom continuation for candidate `cand` after `history` (written chords, oldest first, the last
 * one is the chord right before) and before `next` (or null). Returns { value 0–1, idiom, depth } or null.
 * depth = how many chords before the candidate follow the idiom (1–3); nextOk = it also leads into `next`.
 */
export function idiomMatch(cand, history, next, key, idioms = []) {
  let best = null;
  for (const idiom of idioms) {
    if (idiom.mode && idiom.mode !== familyOf(key) && idiom.strictMode) continue;
    const T = stepsIn(idiom, key);
    if (T.some(s => !s)) continue;
    // In a mode only progressions that keep to its scale: the others would pull back to plain major or minor.
    if (isModal(key) && T.some(s => !inKey(s, key))) continue;
    const n = T.length;
    for (let j = 0; j < n; j++) {
      if (!idiom.loop && j === 0) continue;
      const mx = stepMatch(cand, T[j]);
      if (!mx) continue;
      let depth = 0, credit = 1;
      for (let i = 1; i <= Math.min(3, history.length); i++) {
        let idx = j - i;
        if (idx < 0) { if (!idiom.loop) break; idx = mod(idx, n); }
        const mm = stepMatch(history[history.length - i], T[idx]);
        if (!mm) break;
        depth++; credit *= mm;
      }
      const nj = j + 1 < n ? j + 1 : idiom.loop ? 0 : -1;
      const nextOk = !!next && nj >= 0 && stepMatch(next, T[nj]) > 0;
      if (!depth && !nextOk) continue;
      // A two-chord vamp matches itself forever: depth counts at most its length.
      const d = Math.min(depth, n);
      const fs = !idiom.loop && depth >= 1 && j - depth === 0 && !/^[Ii](maj7|7)?$/.test(idiom.seq[0]);
      const value = Math.min(1, (idiom.w ?? 1) * mx * credit * (BY_DEPTH[Math.min(fs ? Math.max(d, 2) : d, 3)] + (nextOk ? 0.45 : 0)));
      // From the idiom's own start (ii → V of ii–V–I): one chord is enough, unless the idiom starts on
      // the tonic (any tonic would otherwise call up i → VII of the Andalusian cadence).
      const fromStart = fs;
      if (!best || value > best.value) best = { value, idiom, depth: d, nextOk, fromStart, start: mod(j - Math.min(depth, n - 1), n) };
    }
  }
  return best;
}

// ------------------------------------------------------------------ modes
const vamp = (id, name, mode, seq, w = 1) => ({ id, name, mode, seq, w, loop: true, strictMode: true });
/** The moves a mode is known by, in every genre. */
export const MODE_IDIOMS = {
  lydian: [vamp('lydianVamp', 'the Lydian vamp', 'major', ['I', 'II']), vamp('lydianLift', 'the Lydian lift', 'major', ['I', 'II', 'vi', 'V'], 0.8)],
  mixolydian: [vamp('mixoVamp', 'the Mixolydian vamp', 'major', ['I', 'bVII']), vamp('mixoLoopM', 'the Mixolydian loop', 'major', ['I', 'bVII', 'IV', 'I'])],
  dorian: [vamp('dorianVamp', 'the Dorian vamp', 'minor', ['i', 'IV']), vamp('dorianLoop', 'the Dorian loop', 'minor', ['i', 'III', 'IV', 'i'], 0.8)],
  phrygian: [vamp('phrygianVamp', 'the Phrygian vamp', 'minor', ['i', 'bII']), vamp('phrygianLoop', 'the Phrygian loop', 'minor', ['i', 'bII', 'III', 'bII'], 0.8)],
};

// ------------------------------------------------------------------ functions
const FN = {
  major: { I: 'T', iii: 'T', vi: 'T', ii: 'PD', IV: 'PD', iv: 'PD', 'ii°': 'PD', bVI: 'PD', bII: 'PD', V: 'D', 'vii°': 'D', bVII: 'C', bIII: 'C', v: 'C', i: 'T' },
  minor: { i: 'T', III: 'T', I: 'T', iv: 'PD', 'ii°': 'PD', ii: 'PD', IV: 'PD', VI: 'PD', bII: 'PD', V: 'D', 'vii°': 'D', VII: 'D', v: 'C' },
};
/** Harmonic function of a chord in a key: 'T' | 'PD' | 'D' | 'C' (colour, or unknown). Secondary dominants are 'D'. */
export function fnOf(ch, key, an = analyze(ch, key)) {
  if (an.kind === 'secondary') return 'D';
  // ♭II7 is the tritone substitute of V7: a dominant, not the Neapolitan predominant.
  if (/^b?II7?$/.test(an.key) && QUALITIES[ch.q].tones.some(t => t.deg === 'b7') && QUALITIES[ch.q].tones.some(t => t.deg === '3') && mod(pc(ch.root) - pc(key.tonic), 12) === 1) return 'D';
  const k = an.key.replace(/sus.*$/, '');
  return FN[familyOf(key)][k] ?? FN[familyOf(key)][an.key] ?? 'C';
}

/** Genre weight of the step a → b between functions (1 when the genre says nothing). */
export function fnStep(a, b, profile) {
  return profile.fn?.[a + '>' + b] ?? 1;
}

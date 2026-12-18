// Pitch spelling. A spelled note is { l, a }: letter index 0..6 (C D E F G A B) and accidental
// (-2..+2). Pitch class and names are derived, never stored, so A♭ and G♯ stay different notes.

export const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
export const NATURAL_PC = [0, 2, 4, 5, 7, 9, 11];
// Position of each natural letter on the line of fifths (C = 0, G = 1, F = -1 ...).
const LOF_NATURAL = [0, 2, 4, -1, 1, 3, 5];

export const mod = (n, m) => ((n % m) + m) % m;

export function note(l, a = 0) { return { l: mod(l, 7), a }; }

export function pc(n) { return mod(NATURAL_PC[n.l] + n.a, 12); }

export function sameNote(x, y) { return !!x && !!y && x.l === y.l && x.a === y.a; }

const ACC_UNICODE = { '-2': '𝄫', '-1': '♭', '0': '', '1': '♯', '2': '𝄪' };
const ACC_ASCII = { '-2': 'bb', '-1': 'b', '0': '', '1': '#', '2': '##' };

export function noteName(n, { ascii = false } = {}) {
  const acc = (ascii ? ACC_ASCII : ACC_UNICODE)[String(n.a)];
  return LETTERS[n.l] + (acc ?? '');
}

// Line-of-fifths position: C=0, G=1, D=2 ... F=-1, B♭=-2 ... (sharp = +7, flat = -7).
export function fifthsPos(n) { return LOF_NATURAL[n.l] + 7 * n.a; }

/** Parse "C", "Bb", "F#", "E♭", "Gbb". Returns null on failure. */
export function parseNote(s) {
  const m = /^([A-Ga-g])((?:bb|##|b|#|♭|♯|𝄫|𝄪)?)$/.exec(String(s).trim());
  if (!m) return null;
  const l = LETTERS.indexOf(m[1].toUpperCase());
  const acc = { '': 0, b: -1, '♭': -1, bb: -2, '𝄫': -2, '#': 1, '♯': 1, '##': 2, '𝄪': 2 }[m[2]];
  return note(l, acc);
}

/**
 * Transpose a spelled note by a spelled interval: `steps` letters up and
 * `semis` semitones up (negative = down). E.g. up a major third = (2, 4).
 */
export function transpose(n, steps, semis) {
  const l = mod(n.l + steps, 7);
  const target = mod(pc(n) + semis, 12);
  let a = target - NATURAL_PC[l];
  if (a > 6) a -= 12;
  if (a < -6) a += 12;
  return { l, a };
}

/** Spell a pitch class as a note given a preferred letter. */
export function spellWithLetter(pitchClass, l) {
  let a = mod(pitchClass, 12) - NATURAL_PC[l];
  if (a > 6) a -= 12;
  if (a < -6) a += 12;
  return { l, a };
}

/** Interval between two spelled notes as { steps, semis } going up. */
export function interval(from, to) {
  return { steps: mod(to.l - from.l, 7), semis: mod(pc(to) - pc(from), 12) };
}

/** Default spelling of a bare pitch class (flats for black keys except F♯). */
export function defaultSpelling(p, preferSharps = false) {
  const sharp = [[0, 0], [0, 1], [1, 0], [1, 1], [2, 0], [3, 0], [3, 1], [4, 0], [4, 1], [5, 0], [5, 1], [6, 0]];
  const flat = [[0, 0], [1, -1], [1, 0], [2, -1], [2, 0], [3, 0], [4, -1], [4, 0], [5, -1], [5, 0], [6, -1], [6, 0]];
  const [l, a] = (preferSharps ? sharp : flat)[mod(p, 12)];
  return { l, a };
}

export function midiToFreq(m) { return 440 * Math.pow(2, (m - 69) / 12); }

/** MIDI note name with octave, spelled by a pitch-class → note map when given. */
export function midiName(m, spellMap = null, opts = {}) {
  const p = mod(m, 12);
  const n = spellMap?.get(p) ?? defaultSpelling(p);
  // Octave follows the letter, so B♯3 is MIDI 60 and C♭4 is MIDI 59.
  const naturalMidi = m - n.a;
  const octave = Math.floor(naturalMidi / 12) - 1;
  return noteName(n, opts) + octave;
}

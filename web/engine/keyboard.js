// A MIDI keyboard as a chord assistant. The left hand chooses WHAT is played (the root of a chord), the right
// hand HOW (its character); the left hand alone is always enough.
//
// Left zone, below the split point: every key plays the chord on its own note, so the letter of the key is the
// letter of the chord. The kind of chord comes from the section's key and texture, not from the stage. With
// "stay in key" on, the seven keys of the scale play the seven chords of the key and the other five play the
// one a semitone below; with it off, those five play borrowed or passing chords.
//
// Right zone, the seven white keys from the split point up: Base plus one change each. Modifiers never add up.
//
// Note numbers, not names: Ableton calls 60 "C3", most other hosts "C4".

import { QUALITIES, chordSymbol, chordTones, isSus, makeChord } from './chords.js';
import { diatonicChord, dominantChord, effectiveChord, familyOf, inKey, keyPcSet, scale, scalePcs } from './keys.js';
import { mod, pc, sameNote, transpose } from './pitch.js';
import { candidates } from './voicing.js';

export const SPLIT = 60;
export const MODIFIERS = ['base', 'simple', 'rich', 'sus', 'flip', 'tension', 'bass'];
/** Pitch classes of the white keys, one per modifier. */
export const WHITE = [0, 2, 4, 5, 7, 9, 11];

export const isWhite = note => WHITE.includes(mod(note, 12));
/** 'left', 'right' (a modifier key) or 'mute' (a black key of the right zone). */
export function zoneOf(note, split = SPLIT) {
  return note < split ? 'left' : isWhite(note) ? 'right' : 'mute';
}
/** Which modifier a white key of the right zone gives, counted in white keys from the split point; repeats after seven. */
export function modifierOf(note, split = SPLIT) {
  if (note < split || !isWhite(note)) return -1;
  let whites = 0;
  for (let n = split; n < note; n++) if (isWhite(n)) whites++;
  return whites % 7;
}

// ---------------------------------------------------------------- left hand
const third = q => QUALITIES[q].tones.find(t => t.steps === 2)?.deg ?? null;
const fifth = q => QUALITIES[q].tones.find(t => t.steps === 4)?.deg ?? null;

/** The triad a chord is built on: maj, min, dim, aug, sus2 or sus4. */
export function triadOf(q) {
  const t = third(q), f = fifth(q);
  if (t === '3') return f === '#5' ? 'aug' : 'maj';
  if (t === 'b3') return f === 'b5' ? 'dim' : 'min';
  return QUALITIES[q].tones.some(x => x.deg === '2') ? 'sus2' : 'sus4';
}
const isMinorTriad = q => ['min', 'dim'].includes(triadOf(q));

/** The triad of a degree of the key. In minor the fifth degree is major, as in the cadence E7 → Am. */
function degreeChord(key, degree) {
  return key.mode === 'minor' && degree === 4 ? dominantChord(key, { seventh: false }) : diatonicChord(key, degree);
}

/**
 * The chord on a key that is not in the scale, as written (before the texture): the Neapolitan a semitone above
 * the tonic, a major chord borrowed from the parallel minor (E♭, A♭, B♭ in C), the half-diminished chord on the
 * raised sixth in minor (F♯ø7 in A minor), and otherwise the diminished seventh that leads a semitone up into the
 * next chord of the key (C♯°7 → Dm, G♯°7 → Am).
 */
function chromaticChord(key, p) {
  const tonic = pc(key.tonic);
  if (p === mod(tonic + 1, 12)) return makeChord(transpose(key.tonic, 1, 1), 'maj');
  if (key.mode !== 'minor') {
    const minor = { tonic: key.tonic, mode: 'minor' };
    const d = scalePcs(minor).indexOf(p);
    if (d >= 0 && diatonicChord(minor, d).q !== 'dim') return diatonicChord(minor, d);
  }
  if (familyOf(key) === 'minor' && p === mod(tonic + 9, 12)) return makeChord(transpose(key.tonic, 5, 9), 'm7b5');
  const above = scale(key).find(n => pc(n) === mod(p + 1, 12));
  if (above) return makeChord(transpose(above, -1, -1), 'dim7');
  return makeChord(transpose(scale(key).find(n => pc(n) === mod(p - 1, 12)), 0, 1), 'maj');
}

/**
 * What a key of the left zone plays in a key: { chord (written, before the texture), from (the pitch class the
 * chord stands on), snapped (the key gave way to the scale note below it) }.
 */
export function leftChord(key, pitchClass, { inKeyOnly = true } = {}) {
  const p = mod(pitchClass, 12), pcs = scalePcs(key);
  let degree = pcs.indexOf(p);
  if (degree >= 0) return { chord: degreeChord(key, degree), from: p, snapped: false };
  if (!inKeyOnly) return { chord: chromaticChord(key, p), from: p, snapped: false };
  // Between two notes of a scale there is never more than one key, so the one below is always in it.
  degree = pcs.indexOf(mod(p - 1, 12));
  return { chord: degreeChord(key, degree), from: mod(p - 1, 12), snapped: true };
}

/** Where a key of an ordinary keyboard lands with "stay in key" on: the scale note below, or itself. */
export function snapNote(key, note) {
  return keyPcSet(key).has(mod(note, 12)) ? note : note - 1;
}

// ---------------------------------------------------------------- right hand
const withQ = (ch, q) => ({ ...ch, q, bass: ch.bass && chordTonesHave(ch, q, ch.bass) ? ch.bass : null });
const chordTonesHave = (ch, q, n) => chordTones(ch, q).some(t => sameNote(t, n));
const fits = (ch, key) => chordTones(ch).every(t => keyPcSet(key).has(pc(t)) || pc(t) === pc(ch.root));
const isDominant = q => third(q) === '3' && QUALITIES[q].tones.some(t => t.deg === 'b7');

/** Richer forms of each quality, the most usual first. */
const RICHER = {
  maj: ['add9', '69', 'maj9'], maj7: ['maj9', '69', 'maj7s11'], add9: ['69', 'maj9'], '6': ['69'], '69': ['maj9'], maj9: ['69', 'maj7s11'],
  min: ['madd9', 'm9', 'm11'], m7: ['m9', 'm11'], madd9: ['m9', 'm11'], m6: ['m9'], m9: ['m11'], mMaj7: ['m9'],
  '7': ['9', '13', '7b9'], '9': ['13'], '13': ['9'], '7b9': ['9'], '7s9': ['9'], '7s11': ['9'],
  sus2: ['9sus4'], sus4: ['7sus4', '9sus4'], '7sus4': ['9sus4'], '9sus4': ['7sus4'],
  dim: ['m7b5', 'dim7'], aug: ['7'],
};

/**
 * One modifier applied to a chord of a section: the effective chord to play, or null where the modifier does
 * not apply (Darker/Brighter on an augmented chord, and on a suspended one whose degree is diminished).
 * written = the chord before the texture; tex = its own texture or the section's.
 */
export function applyModifier(written, modifier, key, tex = 1) {
  const as = (ch, level) => effectiveChord({ ...ch, tex: level }, key, level);
  const base = as(written, tex);
  switch (modifier) {
    case 'base': return base;
    case 'simple': return as(withQ(written, triadOf(written.q)), 0);
    case 'rich': {
      const rich = as(written, 2);
      if (rich.q !== base.q) return rich;
      const q = RICHER[base.q]?.find(x => fits(withQ(base, x), key)) ?? RICHER[base.q]?.[0];
      return q ? { ...withQ(base, q), tex: 2, texLevel: 2, baseQ: q } : base;
    }
    case 'sus': {
      const r = pc(written.root), has = s => keyPcSet(key).has(mod(r + s, 12));
      return as(withQ(written, has(5) || !has(2) ? 'sus4' : 'sus2'), tex);
    }
    case 'flip': {
      const triad = triadOf(written.q);
      if (triad === 'aug') return null;
      // Major ↔ minor; a diminished chord becomes minor, a suspended one the opposite of its degree's own triad.
      let to;
      if (triad === 'sus2' || triad === 'sus4') {
        const degree = scalePcs(key).indexOf(pc(written.root));
        const natural = degree >= 0 ? degreeChord(key, degree).q : 'maj';   // a root outside the key counts as major
        if (natural === 'dim') return null;
        to = natural === 'maj' ? 'min' : 'maj';
      } else to = triad === 'min' ? 'maj' : 'min';
      return as(withQ(written, to), tex);
    }
    case 'tension': return as(withQ(written, isDominant(base.q) ? '7b9' : '7'), tex);
    case 'bass': {
      if (base.bass) return { ...base, bass: null };
      const tones = chordTones(base);
      return { ...base, bass: { ...(isSus(base.q) ? tones[2] : tones[1]) } };
    }
  }
  throw new Error('unknown modifier ' + modifier);
}

/** What Darker/Brighter makes of a chord, by its result: 'darker' (minor), 'brighter' (major), or 'flip' (none). */
export const flipName = result => !result ? 'flip' : isMinorTriad(result.q) ? 'darker' : 'brighter';

// ---------------------------------------------------------------- what the plugin plays
/** Notes of a chord, bass first, in the genre's register. */
export function chordNotes(ch, register = {}) {
  const best = candidates(ch, { tex: ch.texLevel ?? 1, center: register.center, bassCenter: register.bassCenter })[0];
  return best ? [best.bass, ...best.up] : [];
}

/** The seven modifiers of one chord: [{ modifier, chord (effective) | null, notes }]. */
export function variantsOf(written, key, tex, register) {
  return MODIFIERS.map(modifier => {
    const chord = applyModifier(written, modifier, key, tex);
    return { modifier, chord, notes: chord ? chordNotes(chord, register) : [] };
  });
}

const cache = new Map();
/**
 * Everything the twelve keys of the left zone play in a section: [{ pc, written, from, snapped, variants }],
 * indexed by pitch class.
 */
export function sectionKeys(section, register = {}, { inKeyOnly = true } = {}) {
  const id = JSON.stringify([section.key, section.texture, register.center, register.bassCenter, inKeyOnly]);
  if (cache.has(id)) return cache.get(id);
  const out = Array.from({ length: 12 }, (_, p) => {
    const { chord, from, snapped } = leftChord(section.key, p, { inKeyOnly });
    return { pc: p, written: chord, from, snapped, variants: variantsOf(chord, section.key, section.texture ?? 1, register) };
  });
  cache.set(id, out);
  if (cache.size > 200) cache.delete(cache.keys().next().value);
  return out;
}

/**
 * What the plugin needs to play the keyboard without its window: the settings, and per section the notes of every
 * left key under every modifier (sections[i].left[pc][modifier]), where each key of an ordinary keyboard lands
 * (snap[pc] = 0 or -1) and the tonic. spans: the chords of the song's timeline under every modifier, for the right
 * hand alone while the song plays; velocity = how loud the loop plays it. target: the modifiers of the selected
 * chord, or null.
 *   events  = timeline(song).events, notes = compileSequence(song).notes, selected = a chord of the song or null
 */
export function compileKeyboard(song, register, { mode = 'assist', inKeyOnly = true, split = SPLIT } = {},
  { events = [], notes = [], selected = null } = {}) {
  const variantsAt = (chord, section) => variantsOf(chord, section.key, chord.tex ?? section.texture ?? 1, register).map(v => v.notes);
  const round = x => Math.round(x * 1e6) / 1e6;
  return {
    mode, split, inKeyOnly,
    sections: song.sections.map(s => ({
      left: sectionKeys(s, register, { inKeyOnly }).map(k => k.variants.map(v => v.notes)),
      snap: Array.from({ length: 12 }, (_, p) => inKeyOnly ? snapNote(s.key, p) - p : 0),
      tonic: pc(s.key.tonic),
    })),
    spans: events.map(e => {
      const own = notes.filter(([start]) => start >= e.startBeat - 1e-6 && start < e.startBeat + e.beats - 1e-6);
      const velocity = own.length ? Math.max(...own.map(n => n[3])) : 0.7;
      return { start: round(e.startBeat), beats: round(e.beats), velocity: round(velocity), variants: variantsAt(e.chord, song.sections[e.si]) };
    }),
    target: selected ? variantsAt(selected.chord, selected.section) : null,
  };
}

export const outOfKey = (chord, key) => !!chord && !inKey(chord, key);

/**
 * A chord played on the keyboard as the song keeps it: written so that the section's texture makes it sound the
 * same, with a texture of its own only where the modifier chose another one (Simple, Rich).
 */
export function writtenChord(played, section, beats = 4) {
  const level = played.texLevel ?? played.tex ?? 1, own = level === (section.texture ?? 1) ? null : level;
  return makeChord(played.root, own === null ? played.baseQ ?? played.q : played.q, { bass: played.bass, beats, tex: own });
}
export { chordSymbol };

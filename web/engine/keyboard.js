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
import { genreProfile, voiceSong, voicingItem } from './song.js';
import { candidates, voiceBetween, voicingInSlot } from './voicing.js';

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
/**
 * Notes of a chord, bass first. around = where the chord would go: { slot } (see voicingInSlot) voices it exactly as
 * the song will once it is there; { prev, next } leads it from the chord before into the one after; without it, the
 * chord stands alone in the genre's register.
 */
export function chordNotes(ch, register = {}, around = null) {
  const opts = { center: register.center, bassCenter: register.bassCenter };
  if (around?.slot) return around.slot(ch, ch.texLevel ?? 1)?.notes ?? [];
  if (around?.prev || around?.next) return voiceBetween(ch, ch.texLevel ?? 1, around.prev ?? null, around.next ?? null, opts)?.notes ?? [];
  const best = candidates(ch, { tex: ch.texLevel ?? 1, ...opts })[0];
  return best ? [best.bass, ...best.up] : [];
}

const notesOf = v => v?.notes ?? null;
const variantCache = new Map();
/**
 * The seven modifiers of one chord: [{ modifier, chord (effective) | null, notes }]. base = the voicing the song
 * already gives the chord, kept for Base so that it sounds exactly as in the song.
 */
export function variantsOf(written, key, tex, register = {}, around = null, base = null) {
  const id = JSON.stringify([written.root, written.q, written.bass, key, tex, register.center, register.bassCenter, around?.id ?? null, notesOf(around?.prev), notesOf(around?.next), notesOf(base)]);
  if (variantCache.has(id)) return variantCache.get(id);
  const out = MODIFIERS.map(modifier => {
    const chord = applyModifier(written, modifier, key, tex);
    return { modifier, chord, notes: !chord ? [] : modifier === 'base' && base ? [...base.notes] : chordNotes(chord, register, around) };
  });
  variantCache.set(id, out);
  if (variantCache.size > 2000) variantCache.delete(variantCache.keys().next().value);
  return out;
}

/**
 * Everything the twelve keys of the left zone play in a section: [{ pc, written, from, snapped, variants }],
 * indexed by pitch class. around: the voicings the played chord would stand between (see chordNotes).
 */
export function sectionKeys(section, register = {}, { inKeyOnly = true } = {}, around = null) {
  return Array.from({ length: 12 }, (_, p) => {
    const { chord, from, snapped } = leftChord(section.key, p, { inKeyOnly });
    return { pc: p, written: chord, from, snapped, variants: variantsOf(chord, section.key, section.texture ?? 1, register, around) };
  });
}

/**
 * Where a chord would go in section si: at = its position, replace = in place of the chord there. The slot voices
 * every candidate exactly as the song will voice it once it is there: the chords before it keep their notes, and it
 * is voiced together with those after it, around the ones arranged by hand (see keepVoicings).
 */
export function slotIn(song, si, at, replace, register = {}) {
  const section = song.sections[si], voiced = voiceSong(song);
  const after = section.chords.slice(replace ? at + 1 : at).map(c => { const it = voicingItem(c, section, genreProfile(song).register); return { ...it, pin: it.pin?.locked ? it.pin : null }; });
  const prev = (at > 0 ? voiced[si].body[at - 1] : voiced[si - 1]?.last) ?? null;
  const id = JSON.stringify([after.map(it => [it.chord.root, it.chord.q, it.chord.bass, it.tex, it.pin && [it.pin.bass, it.pin.up]]), prev?.notes ?? null, register.center, register.bassCenter]);
  const cached = slotCache.get(id);
  if (cached) return cached;
  const slot = { id, slot: voicingInSlot(after, { prev, center: register.center, bassCenter: register.bassCenter }) };
  slotCache.set(id, slot);
  if (slotCache.size > 100) slotCache.delete(slotCache.keys().next().value);
  return slot;
}
const slotCache = new Map();

/**
 * What the plugin needs to play the keyboard without its window: the settings, and per section the notes of every
 * left key under every modifier (sections[i].left[pc][modifier]), where each key of an ordinary keyboard lands
 * (snap[pc] = 0 or -1) and the tonic. spans: the chords of the song's timeline under every modifier, for the right
 * hand alone while the song plays; velocity = how loud the loop plays it. target: the modifiers of the selected
 * chord, or null.
 * A chord played on the keyboard sounds as it will in the song once it is put where the suggestion would go: a left
 * key after the end of its section, or where around = { si, at, replace } says (after the selection, or in its
 * place); the selected chord in its own place. A span keeps the song's own voicing for Base, the others are led
 * between its neighbours.
 *   events   = timeline(song).events, notes = compileSequence(song).notes
 *   selected = { si, idx, root? } of the selected chord, or null; root: the left key of a played chord waiting in
 *              its place, whose modifiers the right hand plays alone instead of the selected chord's
 */
export function compileKeyboard(song, register, { mode = 'assist', inKeyOnly = true, split = SPLIT } = {},
  { events = [], notes = [], selected = null, around = null } = {}) {
  const voiced = voiceSong(song);
  const variantsAt = (chord, section, near, base) => variantsOf(chord, section.key, chord.tex ?? section.texture ?? 1, register, near, base).map(v => v.notes);
  const round = x => Math.round(x * 1e6) / 1e6;
  const target = selected && song.sections[selected.si]?.chords[selected.idx];
  const sections = song.sections.map((s, i) => ({
    left: sectionKeys(s, register, { inKeyOnly }, around?.si === i ? slotIn(song, i, around.at, around.replace, register) : slotIn(song, i, s.chords.length, false, register))
      .map(k => k.variants.map(v => v.notes)),
    snap: Array.from({ length: 12 }, (_, p) => inKeyOnly ? snapNote(s.key, p) - p : 0),
    tonic: pc(s.key.tonic),
  }));
  // A chord chosen by the left hand that waits in place of the selected one (selected.root): the right hand alone
  // changes it, as voiced in that place, which is where around points then.
  const waiting = target && selected.root >= 0 ? sections[selected.si].left[selected.root] : null;
  return {
    mode, split, inKeyOnly, sections,
    spans: events.map((e, k) => {
      const own = notes.filter(([start]) => start >= e.startBeat - 1e-6 && start < e.startBeat + e.beats - 1e-6);
      const velocity = own.length ? Math.max(...own.map(n => n[3])) : 0.7;
      const near = { prev: events[k - 1]?.voicing ?? null, next: events[k + 1]?.voicing ?? null };
      return { start: round(e.startBeat), beats: round(e.beats), velocity: round(velocity), variants: variantsAt(e.chord, song.sections[e.si], near, e.voicing) };
    }),
    target: waiting ?? (target ? variantsAt(target, song.sections[selected.si], slotIn(song, selected.si, selected.idx, true, register), voiced[selected.si].body[selected.idx]) : null),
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

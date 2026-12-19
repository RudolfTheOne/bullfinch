// Example song in the chosen genre, put together from the genre's typical progressions
// (progressions.js): a verse that repeats its phrase, a lift, a chorus with its own loop and a close on
// the tonic, and a contrasting bridge, chosen so that each leads into the next. Each call gives a different song (pass `rand` for a fixed one).

import { makeSection, FORMAT, FORMAT_VERSION } from './song.js';
import { makeKey, analyze, inKey, diatonicChord } from './keys.js';
import { parseNote, pc, mod } from './pitch.js';
import { cloneChord, QUALITIES } from './chords.js';
import { getGenre } from './genres.js';
import { parseRoman, fnOf } from './idioms.js';
import { styleOf } from './progressions.js';

const TONICS = { major: ['C', 'G', 'D', 'F', 'Bb', 'Eb', 'A'], minor: ['A', 'E', 'D', 'C', 'G', 'F#', 'B'] };

/** Seeded generator (mulberry32) for repeatable examples in tests. */
export function seeded(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const beatsOf = chords => chords.reduce((sum, c) => sum + c.beats, 0);
const copy = chords => chords.map(c => cloneChord(c));

/** "I7:8 IV7" → chords in the key; without a length a chord lasts `beats`. */
export function parsePhrase(text, key, beats) {
  return text.trim().split(/\s+/).filter(Boolean).map(token => {
    const [roman, length] = token.split(':');
    return cloneChord(parseRoman(roman, key), { beats: Number(length) || beats, tex: null });
  });
}

// How well the first chord of a section follows the last one of the section before, by the step of the root
// in semitones up: a fifth down leads best, then a step up; a step down or a third up hardly leads anywhere.
const STEP = [0.4, 0.9, 0.9, 0.6, 0.6, 1, 0.5, 0.7, 0.8, 0.8, 0.55, 0.6];
const DOMINANT = ['V', 'vii°'];
/** 0–1: does the seam a → b sound like one song? A dominant asks for the tonic and is let down by most others. */
export function seamFit(a, b, key) {
  const step = STEP[mod(pc(b.root) - pc(a.root), 12)], toTonic = pc(b.root) === pc(key.tonic);
  if (DOMINANT.includes(analyze(a, key).key)) return toTonic ? 1 : ['vi', 'VI', 'bVI'].includes(analyze(b, key).key) ? 0.65 : 0.5;
  return toTonic ? Math.max(step, fnOf(a, key) === 'C' ? 0.8 : 0.85) : step;
}
/** Chords from outside the key that only this phrase has: one may be a surprise, more sound like another song. */
function strangers(phrase, others, key) {
  const known = new Set(others.flat().map(c => pc(c.root) + c.q));
  return new Set(phrase.filter(c => !inKey(c, key) && !known.has(pc(c.root) + c.q)).map(c => pc(c.root) + c.q)).size;
}
/** Choices this close to the best one are as good, so that the examples still differ. */
const CLOSE_ENOUGH = 0.8;

/** The same phrase with another last chord of the key, if one leads into the next section better (by `gain`). */
function leadInto(phrase, next, key, gain = 0) {
  const end = phrase.length - 1, prev = phrase[end - 1], seventh = phrase.some(c => QUALITIES[c.q].tones.length > 3);
  const taken = [prev, phrase[end], next, { root: key.tonic }].map(c => pc(c.root)), now = seamFit(phrase[end], next, key);
  const ways = [1, 2, 3, 4, 5, 6].filter(d => diatonicChord(key, d).q !== 'dim').map(d => diatonicChord(key, d, { seventh }))
    .filter(c => !taken.includes(pc(c.root)) && seamFit(c, next, key) >= now + gain)
    .map(c => ({ c, fit: seamFit(c, next, key) * Math.sqrt(seamFit(prev, c, key)) })).sort((x, y) => y.fit - x.fit);
  return ways.length ? [...copy(phrase.slice(0, end)), cloneChord(ways[0].c, { beats: phrase[end].beats, tex: null })] : copy(phrase);
}

/** genreDemo(genreId, rand?) → song: intro → verse → verse 2 → pre-chorus → chorus → bridge. */
export function genreDemo(genreId, rand = Math.random) {
  const genre = getGenre(genreId), profile = genre.profile, style = styleOf(genre.id);
  const mode = profile.mode === 'minor' ? 'minor' : 'major';
  const choose = list => list[Math.floor(rand() * list.length)];
  const key = makeKey(parseNote(choose(TONICS[mode])), mode);
  const phrase = text => parsePhrase(text, key, profile.beatsPerChord || 4);
  /** Phrases shorter than 8 bars are played twice. */
  const twice = chords => beatsOf(chords) < 32 || chords.length === 2 ? [...chords, ...copy(chords)] : chords;

  const hook = choose(style.verse);
  const verse = twice(phrase(hook));
  const intro = beatsOf(phrase(hook)) < 16 ? twice(phrase(hook)) : phrase(hook);
  // Lift, chorus and bridge are chosen together, for the seams between them: the lift leads into the chorus,
  // and so does the bridge, after which a song usually comes back to it.
  const last = chords => chords[chords.length - 1], seam = (a, b) => seamFit(last(a), b[0], key);
  // A dominant before a chorus that does not start on the tonic would promise something else.
  const prepare = (chords, next) => seamFit(last(chords), next, key) < 0.75 ? leadInto(chords, next, key, 0.2) : chords;
  const choices = style.chorus.flatMap(text => style.lift.flatMap(liftText => {
    const chorus = text.split('|').flatMap(phrase), lift = prepare(phrase(liftText), chorus[0]), again = text.split('|')[0].trim() === hook ? 0.6 : 1;
    return style.bridge.map(b => prepare(phrase(b), chorus[0])).map(bridge => ({ lift, chorus, bridge,
      fit: seam(lift, chorus) * Math.sqrt(seam(verse, lift) * seam(chorus, bridge) * seam(bridge, chorus)) * again
        * 0.8 ** Math.max(0, strangers(lift, [verse, chorus], key) - (profile.adventure > 0.5 ? 1 : 0)) }));
  }));
  const best = Math.max(...choices.map(c => c.fit));
  const { lift, chorus, bridge } = choose(choices.filter(c => c.fit >= best * CLOSE_ENOUGH));

  const section = (kind, chords) => makeSection(kind, key, chords, { texture: profile.texture ?? 1 });
  return {
    format: FORMAT, version: FORMAT_VERSION, title: 'Demo', tempo: profile.tempo, genre: genre.id,
    sections: [
      section('intro', intro.length > 8 ? copy(intro.slice(0, 4)) : copy(intro)),
      section('verse', verse),
      section('verse', leadInto(verse, lift[0], key)),
      section('prechorus', lift),
      section('chorus', chorus),
      section('bridge', bridge),
    ],
  };
}

// Example song in the chosen genre, put together from the genre's typical progressions
// (progressions.js): a verse that repeats its phrase, a lift, a chorus with its own loop and a close on
// the tonic, and a contrasting bridge. Each call gives a different song (pass `rand` for a fixed one).

import { makeSection, FORMAT, FORMAT_VERSION } from './song.js';
import { suggest } from './suggest.js';
import { makeKey, analyze } from './keys.js';
import { parseNote, pc } from './pitch.js';
import { cloneChord } from './chords.js';
import { getGenre } from './genres.js';
import { parseRoman } from './idioms.js';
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

/** Another last chord for the second verse, so that it leads into the next section. */
function leadInto(verse, next, key, profile) {
  const last = verse.length - 1, prev = verse[last - 1];
  const taken = [prev, verse[last], next, { root: key.tonic }].map(c => pc(c.root));
  const found = suggest({ key, profile, sectionTex: profile.texture ?? 1, prev, prev2: verse[last - 2] ?? null, next, history: verse.slice(-5, -1) }, { count: 8 })
    .find(r => !taken.includes(pc(r.chord.root)) && analyze(r.chord, key).diatonic);
  return found ? [...copy(verse.slice(0, last)), cloneChord(found.chord, { beats: verse[last].beats, tex: null })] : copy(verse);
}

/** genreDemo(genreId, rand?) → song: intro → verse → verse 2 → pre-chorus → chorus → bridge. */
export function genreDemo(genreId, rand = Math.random) {
  const genre = getGenre(genreId), profile = genre.profile, style = styleOf(genre.id);
  const mode = profile.mode === 'minor' ? 'minor' : 'major';
  const choose = list => list[Math.floor(rand() * list.length)];
  const key = makeKey(parseNote(choose(TONICS[mode])), mode);
  const phrase = text => parsePhrase(text, key, profile.beatsPerChord || 4);
  const sameRoot = (a, b) => pc(a.root) === pc(b.root);
  /** A phrase that does not start on the chord it follows, preferably not `avoid`. */
  const choosePhrase = (list, after, avoid = null) => {
    const fresh = list.filter(p => !sameRoot(phrase(p.replace('|', ' '))[0], after));
    const other = fresh.filter(p => p.split('|')[0].trim() !== avoid);
    return choose(other.length ? other : fresh.length ? fresh : list);
  };
  /** Phrases shorter than 8 bars are played twice. */
  const twice = chords => beatsOf(chords) < 32 || chords.length === 2 ? [...chords, ...copy(chords)] : chords;

  const hook = choose(style.verse);
  const verse = twice(phrase(hook));
  const intro = beatsOf(phrase(hook)) < 16 ? twice(phrase(hook)) : phrase(hook);
  const lift = phrase(choosePhrase(style.lift, verse[verse.length - 1]));
  const chorus = choosePhrase(style.chorus, lift[lift.length - 1], hook).split('|').flatMap(phrase);
  const bridge = phrase(choosePhrase(style.bridge, chorus[chorus.length - 1]));

  const section = (kind, chords) => makeSection(kind, key, chords, { texture: profile.texture ?? 1 });
  return {
    format: FORMAT, version: FORMAT_VERSION, title: 'Demo', tempo: profile.tempo, genre: genre.id,
    sections: [
      section('intro', intro.length > 8 ? copy(intro.slice(0, 4)) : copy(intro)),
      section('verse', verse),
      section('verse', leadInto(verse, lift[0], key, profile)),
      section('prechorus', lift),
      section('chorus', chorus),
      section('bridge', bridge),
    ],
  };
}

// Song model, timeline and serialisation. Everything is plain JSON.
//
// Song    { format, version, title, tempo, genre, sections: [Section] }  — sections in play order
// Section { id, kind, name, key, repeats, texture, pattern, swing, chords: [Chord], arrival }
//           repeats = the same chords played N times; arrival = the modulation that leads in;
//           pattern = id from patterns.js (null = held chords), swing = 0..1
//           (null = what the pattern asks for).
// Chord   { id, root, q, bass, beats, tex, pattern }  — beats in quarter notes; tex and pattern are the
//           chord's own, null or missing = as the section.

import { makeChord, chordSymbol } from './chords.js';
import { makeKey, keyOn, effectiveChord, transposeChord, keysEqual, tonicChord, diatonicChord, scale } from './keys.js';
import { parseNote, sameNote, interval, transpose, pc } from './pitch.js';
import { voiceSequence } from './voicing.js';
import { phraseState } from './phrase.js';
import { tension, isDramatic } from './tension.js';
import { brightness, brightnessToZ } from './brightness.js';
import { getGenre, DEFAULT_GENRE_ID } from './genres.js';
import { getPattern, playChord, swingOf } from './patterns.js';
import { readSong } from './song-file.js';

export const FORMAT = 'bullfinch-song';
export const FORMAT_VERSION = 2;
export const SECTION_KINDS = ['intro', 'verse', 'prechorus', 'chorus', 'bridge', 'breakdown', 'outro'];
export const MAX_SECTION_BEATS = 64; // 16 bars of 4/4
export const MAX_BEATS_PER_CHORD = 16;

let secCounter = 1;
const newSectionId = () => 's' + Date.now().toString(36) + (secCounter++).toString(36);

export function makeSection(kind, key, chords = [], opts = {}) {
  return { id: newSectionId(), kind, name: opts.name ?? null, key: { tonic: { ...key.tonic }, mode: key.mode },
    repeats: opts.repeats ?? 1, texture: opts.texture ?? 1, pattern: null, swing: null, chords, arrival: null };
}

/** One empty verse, in the given key or else in the genre's usual one. */
export function emptySong(genreId = DEFAULT_GENRE_ID, key = null) {
  const g = getGenre(genreId);
  key ??= makeKey(parseNote(g.profile.mode === 'minor' ? 'A' : 'C'), g.profile.mode);
  return { format: FORMAT, version: FORMAT_VERSION, title: 'Untitled', tempo: g.profile.tempo, genre: g.id,
    sections: [makeSection('verse', key, [], { texture: g.profile.texture })] };
}

const C = (s, beats = 4, tex = null) => {
  const m = /^([A-G][b#]?)(.*?)(?:\/([A-G][b#]?))?$/.exec(s);
  const map = { '': 'maj', m: 'min', '7': '7', maj7: 'maj7', m7: 'm7', sus4: 'sus4', sus2: 'sus2', dim: 'dim', add9: 'add9', m9: 'm9', '9': '9' };
  return makeChord(parseNote(m[1]), map[m[2]], { bass: m[3] ? parseNote(m[3]) : null, beats, tex });
};

/** The demo song: A minor pop, intro → verse → verse (ends on E7 into the pre-chorus) → pre-chorus → chorus → bridge. */
export function demoSong() {
  const am = makeKey(parseNote('A'), 'minor');
  const song = { format: FORMAT, version: FORMAT_VERSION, title: 'Demo', tempo: 96, genre: 'pop.modern', sections: [] };
  song.sections.push(makeSection('intro', am, [C('Am'), C('F'), C('C'), C('G')]));
  song.sections.push(makeSection('verse', am, [C('Am'), C('C/G'), C('F'), C('C'), C('Dm'), C('Am'), C('F'), C('G')]));
  song.sections.push(makeSection('verse', am, [C('Am'), C('C/G'), C('F'), C('C'), C('Dm'), C('Am'), C('F'), C('E7')]));
  song.sections.push(makeSection('prechorus', am, [C('Dm'), C('F'), C('Am'), C('Gsus4', 2), C('G', 2)]));
  song.sections.push(makeSection('chorus', am, [C('F'), C('G'), C('Am'), C('C'), C('F'), C('G'), C('E7'), C('Am')]));
  song.sections.push(makeSection('bridge', am, [C('Dm'), C('Am'), C('Bb'), C('E7')]));
  return song;
}

// ------------------------------------------------------------------ access
/** The chord list of a section. `part` is always 'body'. */
export function partList(section) { return section.chords; }

/** Length of one pass. */
export function sectionBeats(section) {
  return section.chords.reduce((s, c) => s + c.beats, 0);
}

/** Chords of a pass with their part/index refs (every pass plays the same chords). */
export function passRefs(section) {
  return section.chords.map((c, i) => ({ chord: c, part: 'body', idx: i }));
}

export function genreProfile(song) { return getGenre(song.genre).profile; }

export function eff(chord, section) { return effectiveChord(chord, section.key, section.texture); }

// ------------------------------------------------------------------ voicing the whole song
const voiceCache = new Map();
function cacheKey(section, prev, prof) {
  return JSON.stringify([section.key, section.texture, section.chords.map(c => [c.root, c.q, c.bass, c.tex]),
    prev && [prev.bass, prev.upper], prof.register]);
}

/** Voicings per section: { body: [v], last: v }. Continuous across sections. */
export function voiceSong(song) {
  const prof = genreProfile(song);
  const out = [];
  let prev = null;
  for (const s of song.sections) {
    const k = cacheKey(s, prev, prof);
    let res = voiceCache.get(k);
    if (!res) {
      const items = list => list.map(c => { const e = eff(c, s); return { chord: e, tex: e.texLevel }; });
      const opts = { center: prof.register.center, bassCenter: prof.register.bassCenter };
      const body = voiceSequence(items(s.chords), { ...opts, prev });
      res = { body, last: body[body.length - 1] || prev };
      voiceCache.set(k, res);
      if (voiceCache.size > 300) voiceCache.delete(voiceCache.keys().next().value);
    }
    out.push(res);
    prev = res.last;
  }
  return out;
}

export function voicingAt(voiced, si, part, idx) {
  return voiced[si]?.body[idx] ?? null;
}

// ------------------------------------------------------------------ analysis per chord
export function chordInfo(chord, section) {
  const e = eff(chord, section);
  const t = tension(e, section.key);
  const b = brightness(e, section.key);
  return { eff: e, tension: t, brightness: b, z: brightnessToZ(b, section.key), dramatic: isDramatic(e, section.key, e.q, t) };
}

// ------------------------------------------------------------------ phrase states
/**
 * Exits of a section: one per distinct way the section ends.
 * The end of each pass leads to the repeat (if any) and the last pass to the next section.
 */
export function sectionExits(song, si) {
  const s = song.sections[si];
  const next = song.sections[si + 1] || null;
  const firstOf = sec => sec && sec.chords.length ? eff(sec.chords[0], sec) : null;
  const selfFirst = firstOf(s);
  const out = [];
  const passes = s.repeats;
  const targetNext = next ? { chord: firstOf(next), key: next.key, kind: 'next', sectionIdx: si + 1 } : { chord: selfFirst, key: s.key, kind: 'end', sectionIdx: si };
  const targetRepeat = { chord: selfFirst, key: s.key, kind: 'repeat', sectionIdx: si };
  const phrase = s.chords.map(c => eff(c, s));
  if (passes > 1) out.push({ repeat: true, target: targetRepeat, ...phraseState(phrase, s.key, targetRepeat) });
  out.push({ target: targetNext, ...phraseState(phrase, s.key, targetNext.chord ? targetNext : null) });
  return out;
}

/** The state shown on the section card / status bar: the exit toward what comes after the section. */
export function sectionState(song, si) {
  const ex = sectionExits(song, si);
  return ex[ex.length - 1];
}

// ------------------------------------------------------------------ timeline
/**
 * Events for playback. mode 'section': one section, all passes, looped by the player.
 * mode 'song': all sections from (sectionIdx, pass, chord position) to the end.
 * Each event: { si, pass, part, idx, chord, eff, voicing, startBeat, beats }.
 */
export function timeline(song, { mode = 'song', sectionIdx = 0, startPart = 'body', startIdx = 0 } = {}) {
  const voiced = voiceSong(song);
  const events = [];
  let beat = 0;
  const from = mode === 'section' ? sectionIdx : sectionIdx;
  const to = mode === 'section' ? sectionIdx : song.sections.length - 1;
  for (let si = from; si <= to; si++) {
    const s = song.sections[si];
    for (let pass = 1; pass <= s.repeats; pass++) {
      for (const r of passRefs(s)) {
        // Skip until the chosen start position.
        if (si === sectionIdx && pass === 1 && mode === 'song' && r.idx < startIdx) continue;
        events.push({ si, pass, part: r.part, idx: r.idx, chord: r.chord, eff: eff(r.chord, s),
          voicing: voicingAt(voiced, si, r.part, r.idx), startBeat: beat, beats: r.chord.beats });
        beat += r.chord.beats;
      }
    }
  }
  return { events, totalBeats: beat };
}

/**
 * Notes of a section's events, each chord in its own playing pattern or else in the section's. All patterns
 * count from the start of the section, so a change of pattern keeps the beat. Every pass starts again.
 */
function sectionNotes(section, events) {
  const swing = swingOf(section);
  const offsets = section.chords.map((_, i) => section.chords.slice(0, i).reduce((sum, c) => sum + c.beats, 0));
  return events.flatMap(e => e.voicing
    ? playChord(getPattern(e.chord.pattern ?? section.pattern), e.voicing, { start: e.startBeat, beats: e.beats }, offsets[e.idx], swing, { chord: e.eff, key: section.key }) : []);
}

/** Notes of timeline events, for playback: [{ start, beats, note, velocity }]. */
export function notesOf(song, events) {
  return song.sections.flatMap((s, si) => sectionNotes(s, events.filter(e => e.si === si))).sort((a, b) => a.start - b.start);
}

/**
 * The whole song as plain notes, for a player that knows no music theory.
 * notes: [[start, beats, note, velocity]], sorted; sections: the beat range of all their passes.
 */
export function compileSequence(song) {
  const { events } = timeline(song);
  const sections = song.sections.map((_, si) => {
    const own = events.filter(e => e.si === si);
    return { start: own.length ? own[0].startBeat : 0, beats: own.reduce((sum, e) => sum + e.beats, 0) };
  });
  const round = x => Math.round(x * 1e6) / 1e6;
  return { notes: notesOf(song, events).map(n => [round(n.start), round(n.beats), n.note, n.velocity]), sections };
}

/** Beat of a timeline event within one pass of its section. */
export function beatInPass(song, event) {
  return song.sections[event.si].chords.slice(0, event.idx).reduce((sum, c) => sum + c.beats, 0);
}

/** Moves every section by the interval between two keys. When the mode changes too, sections in the old mode follow. */
export function transposeSections(song, from, to) {
  const { steps, semis } = interval(from.tonic, to.tonic);
  for (const s of song.sections) {
    const mode = s.key.mode === from.mode ? to.mode : s.key.mode, tonic = transpose(s.key.tonic, steps, semis);
    setSectionKey(s, keyOn(pc(tonic), mode));
  }
}

// ------------------------------------------------------------------ edits (mutate in place)
export function insertChord(section, part, idx, chord) {
  partList(section, part).splice(idx, 0, chord);
}
export function removeChord(section, part, idx) {
  partList(section, part).splice(idx, 1);
}
/** Move a chord to another position in the same section (drag on the stage). `to` counts after removal. */
export function moveChord(section, from, to) {
  const list = section.chords;
  if (from < 0 || from >= list.length) return;
  const [c] = list.splice(from, 1);
  list.splice(Math.max(0, Math.min(list.length, to)), 0, c);
}
/** The new chord keeps the place, length and playing pattern of the old one; its texture is its own, so it sounds as it was shown. */
export function replaceChord(section, part, idx, chord) {
  const list = partList(section, part);
  const old = list[idx];
  list[idx] = { ...chord, id: old.id, beats: old.beats, tex: chord.tex ?? null, pattern: old.pattern };
}
export function setBeats(section, part, idx, beats) {
  const list = partList(section, part);
  list[idx].beats = Math.max(1, Math.min(MAX_BEATS_PER_CHORD, Math.round(beats)));
}


export function moveSection(song, from, to) {
  if (to < 0 || to >= song.sections.length) return;
  const [s] = song.sections.splice(from, 1);
  song.sections.splice(to, 0, s);
}

/** Change the key of a section; chords keep their scale degrees. */
export function setSectionKey(section, key, { transposeChords = true } = {}) {
  const from = section.key;
  // Relative keys (C ↔ Am) share every note: the chords stay, only the tonic moves.
  const same = (a, b) => { const A = scale(a).map(n => (n.l * 100 + n.a)); return scale(b).every(n => A.includes(n.l * 100 + n.a)); };
  if (transposeChords && !same(from, key)) {
    const mv = c => ({ ...transposeChord(c, from, key), id: c.id, beats: c.beats, tex: c.tex, pattern: c.pattern });
    section.chords = section.chords.map(mv);
  }
  section.key = { tonic: { ...key.tonic }, mode: key.mode };
}

// ------------------------------------------------------------------ serialisation
export function toJSON(song) {
  return JSON.stringify({ ...song, format: FORMAT, version: FORMAT_VERSION }, null, 2);
}
export function fromJSON(text) {
  const o = typeof text === 'string' ? JSON.parse(text) : text;
  if (o?.format !== FORMAT) throw new Error('Not a ' + FORMAT + ' file');
  if (o.version > FORMAT_VERSION) throw new Error('File is from a newer version (' + o.version + ')');
  const song = { format: FORMAT, version: FORMAT_VERSION, ...readSong(o) };
  // Before version 2 every section had a swing, and 0 only meant that nobody had chosen one.
  if (!(o.version >= 2)) for (const s of song.sections) s.swing ||= null;
  return song;
}

export function cloneSong(song) { return JSON.parse(JSON.stringify(song)); }

export { chordSymbol, keysEqual, tonicChord, diatonicChord, scale, sameNote };

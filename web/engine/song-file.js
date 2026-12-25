// Reading a saved song. Song files are exchanged between people and arrive inside projects, so nothing in
// them is trusted: only known fields pass, numbers are kept within limits, and text that could end up in
// the page is checked. What cannot be understood as a song is refused.

import { QUALITIES, newChordId } from './chords.js';
import { getGenre } from './genres.js';
import { MODES } from './keys.js';

const MOST_SECTIONS = 200, MOST_CHORDS = 256;
const KINDS = ['intro', 'verse', 'prechorus', 'chorus', 'bridge', 'breakdown', 'outro'];

const bad = what => { throw new Error(what); };
const isObject = x => !!x && typeof x === 'object' && !Array.isArray(x);
const within = (x, low, high, otherwise) => Number.isFinite(x) ? Math.max(low, Math.min(high, x)) : otherwise;
const word = x => typeof x === 'string' && /^[\w.-]{1,80}$/.test(x) ? x : null;
const text = x => typeof x === 'string' ? x.slice(0, 200) : null;

function readNote(n) {
  if (!isObject(n) || !Number.isInteger(n.l) || n.l < 0 || n.l > 6 || !Number.isInteger(n.a) || Math.abs(n.a) > 6) bad('a note is not valid');
  return { l: n.l, a: n.a };
}
function readKey(k) {
  if (!isObject(k) || !MODES.includes(k.mode)) bad('a key is not valid');
  return { tonic: readNote(k.tonic), mode: k.mode };
}
/** The notes a chord was given: a bass and up to eight rising notes above it. Without them the chord is voiced anew. */
function readVoicing(v) {
  if (!isObject(v) || !Array.isArray(v.up) || !v.up.length || v.up.length > 8 || typeof v.sig !== 'string') return null;
  const notes = [v.bass, ...v.up];
  return notes.every((n, i) => Number.isInteger(n) && n >= 0 && n <= 127 && (!i || n > notes[i - 1])) ? { bass: v.bass, up: [...v.up], sig: text(v.sig), ...(v.locked === true && { locked: true }) } : null;
}
function readChord(c) {
  if (!isObject(c) || !Object.hasOwn(QUALITIES, c.q)) bad('a chord is not valid');
  const voicing = readVoicing(c.voicing);
  return { id: word(c.id) ?? newChordId(), root: readNote(c.root), q: c.q, bass: c.bass ? readNote(c.bass) : null,
    beats: Math.round(within(c.beats, 1, 16, 4)), tex: [0, 1, 2].includes(c.tex) ? c.tex : null,
    ...(word(c.pattern) && { pattern: c.pattern }), ...(c.role === 'bridge' && { role: 'bridge', path: word(c.path) }), ...(voicing && { voicing }) };
}
function readChords(list) {
  if (!Array.isArray(list) || list.length > MOST_CHORDS) bad('the chords of a section are not valid');
  return list.map(readChord);
}
/** Times a section can play in a row. */
export const MAX_REPEATS = 4;
function readSection(s, index) {
  if (!isObject(s)) bad('a section is not valid');
  return { id: word(s.id) ?? 's' + index, kind: KINDS.includes(s.kind) ? s.kind : 'verse', name: text(s.name), key: readKey(s.key),
    repeats: Math.round(within(s.repeats, 1, MAX_REPEATS, 1)), texture: [0, 1, 2].includes(s.texture) ? s.texture : 1,
    pattern: word(s.pattern), swing: Number.isFinite(s.swing) ? within(s.swing, 0, 1) : null, chords: readChords(s.chords),
    arrival: isObject(s.arrival) && word(s.arrival.path) ? { path: s.arrival.path, from: readKey(s.arrival.from),
      ...(isObject(s.arrival.original) && { original: { key: readKey(s.arrival.original.key), chords: readChords(s.arrival.original.chords) } }) } : null,
    ...(word(s.splitFrom) && { splitFrom: s.splitFrom }), ...(Array.isArray(s.bridgeReplaced) && { bridgeReplaced: readChords(s.bridgeReplaced) }) };
}

const HEX = /^#[0-9a-f]{6}$/i;
/** Colours per theme, as chosen in the palette sampler. */
function readColours(all) {
  const out = {};
  for (const [theme, colours] of Object.entries(isObject(all) ? all : {}))
    if (word(theme) && isObject(colours)) out[theme] = Object.fromEntries(Object.entries(colours).filter(([role, hex]) => word(role) && HEX.test(hex)));
  return out;
}

export function readSong(o) {
  if (!Array.isArray(o.sections) || !o.sections.length || o.sections.length > MOST_SECTIONS) bad('the sections are not valid');
  const genre = getGenre(o.genre);
  return { title: text(o.title) ?? 'Untitled', tempo: within(o.tempo, 20, 400, genre.profile.tempo), genre: genre.id,
    sections: o.sections.map(readSection), ui: { themeColors: readColours(o.ui?.themeColors) } };
}

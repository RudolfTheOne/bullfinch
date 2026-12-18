// Example song in the chosen genre, written by the suggestion engine itself.
// The genre profile sets tempo, mode, texture and harmonic rhythm; every chord is a
// weighted pick from suggest(), so the genre's chord-quality, degree and motion weights
// shape the result. Each call gives a different song (pass `rand` for a fixed one).

import { makeSection, FORMAT, FORMAT_VERSION, MAX_SECTION_BEATS } from './song.js';
import { suggest } from './suggest.js';
import { makeKey, tonicChord, isTonic } from './keys.js';
import { parseNote } from './pitch.js';
import { cloneChord } from './chords.js';
import { getGenre } from './genres.js';

const TONICS = { major: ['C', 'G', 'D', 'F', 'Bb', 'Eb', 'A'], minor: ['A', 'E', 'D', 'C', 'G', 'F#', 'B'] };

/** Seeded generator (mulberry32) for repeatable examples in tests. */
export function seeded(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function pick(list, rand) {
  const w = list.map(r => Math.max(0.001, r.score) ** 2);
  let x = rand() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < list.length; i++) { x -= w[i]; if (x <= 0) return list[i]; }
  return list[list.length - 1];
}

/**
 * genreDemo(genreId, rand?) → song: intro → verse → verse 2 → pre-chorus → chorus → bridge.
 * The chorus ends on the tonic; the first verse's last chord leads back to the verse start, the second
 * verse (same chords, a different last one) leads into the pre-chorus.
 */
export function genreDemo(genreId, rand = Math.random) {
  const g = getGenre(genreId);
  const p = g.profile;
  const mode = p.mode === 'minor' ? 'minor' : 'major';
  const names = TONICS[mode];
  const key = makeKey(parseNote(names[Math.floor(rand() * names.length)]), mode);
  const beats = Math.min(8, p.beatsPerChord || 4);
  const tex = p.texture ?? 1;
  const count = bars => Math.max(2, Math.min(8, Math.round((bars * 4) / beats)));
  const tonic = cloneChord(tonicChord(key), { beats });

  let prev = null, prevV = null, prev2 = null, hist = [];
  const ctx = (extra = {}) => ({ key, profile: p, sectionTex: tex, prev, prevVoicing: prevV, prev2, history: hist.slice(-4), ...extra });
  const take = r => { const c = cloneChord(r.chord, { beats, tex: null }); prev2 = prev; prev = c; prevV = r.voicing; hist.push(c); return c; };
  // No ping-pong (A B A): the chord two steps back is avoided too.
  const choose = (extra, avoid = []) => {
    // Nor the same chord over another bass right after itself (C → C/E reads as a repeat in a demo).
    const same = (a, c) => a && c.root.l === a.root.l && c.root.a === a.root.a && c.q === a.q;
    const list = suggest(ctx(extra), { count: 5 }).filter(r => !same(prev, r.chord) && ![...avoid, prev2].some(a => same(a, r.chord)));
    return take(pick(list.length ? list : suggest(ctx(extra), { count: 5 }), rand));
  };
  /** n chords; the first is the tonic when `fromTonic`; the last is aimed at `next`. */
  const phrase = (n, { fromTonic = false, next = null } = {}) => {
    const out = [];
    for (let i = 0; i < n; i++) {
      if (i === 0 && fromTonic) { out.push(cloneChord(tonic)); prev2 = prev; prev = out[0]; hist.push(out[0]); prevV = suggest(ctx(), { count: 12 }).find(r => isTonic(r.eff, key))?.voicing ?? prevV; continue; }
      const position = { start: i * beats, beats, total: n * beats };
      out.push(choose(i === n - 1 && next ? { next, position } : { position }, i === n - 1 && next ? [next] : []));
    }
    return out;
  };

  const intro = phrase(count(4), { fromTonic: true, next: tonic });
  const verseBody = phrase(count(8) - 1, { fromTonic: true });
  const afterBody = { prev, prevV };
  const verseEnd1 = [choose({ next: verseBody[0] }, [verseBody[0]])];
  ({ prev, prevV } = afterBody);
  const pre = phrase(count(4));
  const end = { prev, prevV };
  ({ prev, prevV } = afterBody);
  const verseEnd2 = [choose({ next: pre[0] }, [verseEnd1[0], pre[0]])];
  ({ prev, prevV } = end);
  const chorusN = count(8);
  const chorus = [...phrase(chorusN - 1, { next: tonic }), cloneChord(tonic)];
  prev = chorus[chorus.length - 1];
  const bridge = phrase(count(4), { next: tonic });

  const song = { format: FORMAT, version: FORMAT_VERSION, title: 'Demo', tempo: p.tempo, genre: g.id, sections: [] };
  const add = (kind, chords, opts = {}) => song.sections.push(makeSection(kind, key, chords, { texture: tex, ...opts }));
  add('intro', intro);
  add('verse', [...verseBody, ...verseEnd1]);
  add('verse', [...verseBody.map(c => cloneChord(c)), ...verseEnd2]);
  add('prechorus', pre);
  add('chorus', chorus);
  add('bridge', bridge);
  for (const s of song.sections) {
    const total = () => s.chords.reduce((a, c) => a + c.beats, 0);
    while (total() > MAX_SECTION_BEATS && s.chords.length > 2) s.chords.splice(s.chords.length - 1, 1);
  }
  return song;
}

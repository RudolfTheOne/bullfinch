// Playing patterns: how the notes of a chord are played in time. The patterns themselves, and how they are
// written, are in data/patterns-library.js. They name voices and scale steps, not pitches, so a pattern
// follows any chord and keeps the voice leading.

import { PATTERNS, PATTERN_GROUPS } from './data/patterns-library.js';
import { chordScale } from './keys.js';
import { pc, mod } from './pitch.js';

export { PATTERNS, PATTERN_GROUPS };
export const PATTERN_KINDS = ['held', 'pulse', 'arp', 'hands'];
export const BUSY_LEVELS = [2, 4, 8, Infinity];   // most hits per bar in each column
export const SWING = [0, 0.5, 1];                 // straight, light, full (triplet) swing

const BY_ID = new Map(PATTERNS.map(p => [p.id, p]));
const GROUP_NAMES = new Map(PATTERN_GROUPS.map(g => [g.id, g.name]));
export const DEFAULT_PATTERN = 'held';
export const getPattern = id => BY_ID.get(id) ?? BY_ID.get(DEFAULT_PATTERN);

/** Swing of a section: its own setting, or with null what the pattern asks for. */
export const swingOf = section => section.swing ?? getPattern(section.pattern).defaultSwing ?? 0;

// ------------------------------------------------------------------ patterns of the user
const MARKS = {
  b: m => ['x', '5', '8', '-5', '-8'].includes(m), c: m => m === 'x',
  a: m => Number.isInteger(m) && m >= 1, s: m => Number.isInteger(m),
};
/** What a line of text may hold. */
const LINE_MARKS = { a: /^[1-9a-z.\s-]+$/i, b: /^[xo58.\s-]+$/i, c: /^[xo.\s-]+$/i };
const isText = (x, most) => typeof x === 'string' && x.length > 0 && x.length <= most;

/** What is wrong with a pattern, or null. The format is described in data/patterns-library.js. */
export function patternProblem(p) {
  if (!p || typeof p !== 'object' || !/^[\w-]{1,80}$/.test(p.id ?? '')) return 'id must be letters, digits, - or _';
  if (!isText(p.name, 80)) return 'name is missing';
  if (!PATTERN_KINDS.includes(p.kind)) return 'kind must be one of ' + PATTERN_KINDS.join(', ');
  if (!/^[\w-]{1,40}$/.test(p.group ?? '')) return 'group is missing';
  if (![0.5, 1, 2, 4, 8].includes(p.bars)) return 'bars must be 0.5, 1, 2, 4 or 8';
  if (![undefined, 0, 0.5, 1].includes(p.defaultSwing)) return 'defaultSwing must be 0, 0.5 or 1';
  if (![p.fits, p.tags ?? []].every(list => Array.isArray(list) && list.every(x => typeof x === 'string'))) return 'fits and tags must be lists of words';
  if (p.events) {
    if (!Array.isArray(p.events) || !p.events.length) return 'events are empty';
    const bad = p.events.find(e => !Array.isArray(e) || !MARKS[e[0]]?.(e[1]) || !(e[2] >= 0 && e[2] < p.bars * 4) || !(e[3] > 0 && e[3] <= 64) || !(e[4] > 0 && e[4] <= 1));
    return bad ? 'not a valid event: ' + JSON.stringify(bad) : null;
  }
  if (p.lines) {
    for (const [role, lines] of Object.entries(p.lines)) for (const l of [lines].flat()) {
      if (!Object.hasOwn(LINE_MARKS, role) || typeof l !== 'string' || ![12, 16].includes(l.replace(/\s/g, '').length / p.bars)) return 'a line must have 16 or 12 characters a bar';
      if (!LINE_MARKS[role].test(l)) return `line ${role} has a character that means nothing`;
    }
    return null;
  }
  return p.id === DEFAULT_PATTERN ? null : 'lines or events are missing';
}

/**
 * Adds the user's patterns to the library, in memory only. files = texts of JSON files, each a list of
 * patterns or { groups, patterns }. Returns { added, problems: [text] }; a bad entry never stops the rest.
 */
export function addUserPatterns(files) {
  const problems = [];
  let added = 0;
  for (const { name, text } of files) {
    let content;
    try { content = JSON.parse(text); } catch { problems.push(`${name}: not valid JSON`); continue; }
    for (const g of content?.groups ?? []) if (/^[\w-]{1,40}$/.test(g?.id ?? '') && isText(g.name, 60) && PATTERN_KINDS.includes(g.kind) && !GROUP_NAMES.has(g.id)) {
      PATTERN_GROUPS.push({ id: g.id, kind: g.kind, name: g.name });
      GROUP_NAMES.set(g.id, g.name);
    }
    for (const raw of Array.isArray(content) ? content : content?.patterns ?? []) {
      const p = raw && typeof raw === 'object' ? { fits: [], bars: 1, group: 'mine', ...raw, own: true } : raw;
      const problem = patternProblem(p) ?? (BY_ID.has(p.id) ? 'this id is already used' : null);
      if (problem) { problems.push(`${name}, ${p?.id ?? '?'}: ${problem}`); continue; }
      PATTERNS.push(p);
      BY_ID.set(p.id, p);
      added++;
    }
  }
  return { added, problems };
}

// ------------------------------------------------------------------ choosing
const FIT_MOST = 15, FIT_OWN = 10;   // the whole list; patterns made for the subgenre itself

/**
 * A short list to start from: patterns tagged with the subgenre itself, then those of its family, taking
 * turns between the kinds so that no kind crowds out the others. The user's own patterns have a list of the
 * same size after the built-in ones; in one queue they would hardly ever get their turn.
 */
export function patternsFor(genreId, patterns = PATTERNS) {
  return [false, true].flatMap(own => shortList(genreId, patterns.filter(p => !!p.own === own)));
}
function shortList(genreId, patterns) {
  const family = genreId.split('.')[0], out = [];
  for (const [tag, most] of [[genreId, FIT_OWN], [family, FIT_MOST]]) {
    const queues = PATTERN_KINDS.map(kind => patterns.filter(p => p.kind === kind && p.fits.includes(tag) && !out.includes(p)));
    while (out.length < most && queues.some(q => q.length)) for (const q of queues) if (q.length && out.length < most) out.push(q.shift());
  }
  return out;
}

/** filter = { group, length: 'short' | 'long' | null, search }; every word of the search must match. */
/** alsoNamed(p): more words a search finds p by, such as its name in the interface's language. */
export function filterPatterns(patterns, { group = null, length = null, search = '', alsoNamed = null } = {}) {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  return patterns.filter(p => {
    if (group && p.group !== group && p.kind !== group) return false;
    if (length && (p.bars >= 4) !== (length === 'long')) return false;
    const text = [p.name, GROUP_NAMES.get(p.group), p.kind, ...(p.tags ?? []), ...p.fits, ...(alsoNamed?.(p) ?? [])].join(' ').toLowerCase();
    return words.every(w => text.includes(w));
  });
}

// ------------------------------------------------------------------ reading a pattern
const VELOCITY = { accent: 0.8, note: 0.66, arp: 0.68, ghost: 0.42 };

function parseLine(role, text, bars) {
  const cells = text.replace(/\s/g, ''), step = bars * 4 / cells.length, out = [];
  for (let i = 0; i < cells.length; i++) {
    const mark = cells[i];
    if (mark === '.' || mark === '-') continue;
    let end = i + 1;
    while (cells[end] === '-') end++;
    const velocity = mark === 'X' ? VELOCITY.accent : mark === 'o' ? VELOCITY.ghost : role === 'a' ? VELOCITY.arp : VELOCITY.note;
    out.push({ role, mark: role === 'a' ? parseInt(mark, 36) : mark.toLowerCase(), start: i * step, end: end * step, velocity });
  }
  return out;
}

const parsed = new WeakMap();
/** Hits of a pattern, in beats from its start: [{ role, mark, start, end, velocity }]; null = plain held chord. */
export function patternHits(pattern) {
  if (!pattern.lines && !pattern.events) return null;
  if (!parsed.has(pattern)) {
    const hits = pattern.events
      ? pattern.events.map(([role, mark, start, beats, velocity]) => ({ role, mark, start, end: start + beats, velocity }))
      : Object.entries(pattern.lines).flatMap(([role, lines]) => [lines].flat().flatMap(l => parseLine(role, l, pattern.bars)));
    parsed.set(pattern, hits.sort((a, b) => a.start - b.start));
  }
  return parsed.get(pattern);
}

const ONE_HIT = 0.12;   // beats; notes this close together are one rolled chord, not several hits

/** Moments per bar at which something is struck. */
export function hitsPerBar(pattern) {
  const hits = patternHits(pattern);
  if (!hits) return 1;
  let count = 0, first = -Infinity;
  for (const h of hits) if (h.start - first >= ONE_HIT) { count++; first = h.start; }
  return count / pattern.bars;
}
export const busyLevel = pattern => BUSY_LEVELS.findIndex(most => hitsPerBar(pattern) <= most);

const NEAR_THIRD = 1 / 24;   // beats; half the way from a third of the beat to the nearest sixteenth

/**
 * Triplets, and shuffles written out at 2/3 of the beat, already divide it in three; swinging them would only
 * bend them out of shape. Hits at 1/3 without any at 2/3 are swung sixteenths, not triplets, and a pattern
 * that asks for swing is taken at its word.
 */
export function isTriplet(pattern) {
  if (pattern.defaultSwing) return false;
  const hits = patternHits(pattern) ?? [], at = third => hits.filter(h => Math.abs(h.start % 1 - third) < NEAR_THIRD).length;
  return at(2 / 3) > 0 && at(1 / 3) + at(2 / 3) > hits.length / 4;
}

// ------------------------------------------------------------------ pitches
const HIGHEST = 96, LOWEST = 28;
const intoRange = note => { while (note > HIGHEST) note -= 12; while (note < LOWEST) note += 12; return note; };

function bassPitch(mark, { bass, upper }) {
  const fifth = upper.some(n => (n - bass - 7) % 12 === 0);
  switch (String(mark)) {
    case '8': return bass + 12;
    case '-8': return bass - 12;
    case '5': return fifth ? bass + 7 : bass;
    case '-5': return fifth ? bass - 5 : bass;
    default: return bass;
  }
}

/** Without a chord and a key, the scale is guessed from the voicing. */
function scaleFrom({ bass, upper }, context) {
  if (context?.chord && context?.key) return { root: pc(context.chord.root), steps: chordScale(context.chord, context.key) };
  const minor = upper.some(n => mod(n - bass, 12) === 3) && !upper.some(n => mod(n - bass, 12) === 4);
  return { root: mod(bass, 12), steps: minor ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11] };
}

function pitchesOf(hit, voicing, scale) {
  const { upper } = voicing;
  if (hit.role === 'c') return upper;
  if (hit.role === 'a') {
    const i = hit.mark - 1;
    return [intoRange(upper[i % upper.length] + 12 * Math.floor(i / upper.length))];
  }
  if (hit.role === 's') {
    const { root, steps } = scale(), near = upper[0] + mod(root - upper[0] + 6, 12) - 6;   // the root closest to the lowest upper voice
    return [intoRange(near + steps[mod(hit.mark, 7)] + 12 * Math.floor(hit.mark / 7))];
  }
  return [intoRange(bassPitch(hit.mark, voicing))];
}

// ------------------------------------------------------------------ playing
const SHORTEST = 0.04;      // beats; shorter notes are dropped
const SHORTEST_AGAIN = 0.2; // a held note is struck again on a new chord only if this much of it is left
const EARLY = 0.08;         // a note this close before a chord change may already belong to the next chord

/** An early note goes to the chord in which most of it sounds, so exactly one of the two chords plays it. */
const announces = (from, ends, change) => from < change && change - from <= EARLY && ends - change >= change - from;

/** Moves the off-beat eighths later: at full swing a pair of eighths becomes 2 : 1. */
function swung(beat, amount) {
  const whole = Math.floor(beat), part = beat - whole, middle = 0.5 + amount / 6;
  return whole + (part < 0.5 ? part / 0.5 * middle : middle + (part - 0.5) / 0.5 * (1 - middle));
}

/** One string can only sound once: notes struck together on the same pitch merge, later ones cut earlier ones. */
function untangle(notes) {
  const last = new Map(), out = [];
  for (const n of notes) {
    const before = last.get(n.note);
    if (before && n.start - before.start < SHORTEST) {
      before.beats = Math.max(before.beats, n.start + n.beats - before.start);
      before.velocity = Math.max(before.velocity, n.velocity);
      continue;
    }
    if (before) before.beats = Math.min(before.beats, n.start - before.start);
    last.set(n.note, n);
    out.push(n);
  }
  return out;
}

/**
 * Notes of one chord: [{ start, beats, note, velocity, bass }], in song time.
 * voicing = { bass, upper }; at = { start, beats } of the chord in the song; barOffset = its beat within
 * the section; context = { chord, key } for patterns that use the chord's scale. The rhythm follows the
 * bars of the section, so it stays even when a chord starts mid-bar; bass and chord notes held over the
 * start of a chord are struck again there.
 */
export function playChord(pattern, voicing, at, barOffset = 0, swing = 0, context = null) {
  const hits = patternHits(pattern), end = barOffset + at.beats;
  if (!hits) return [voicing.bass, ...voicing.upper].map((note, i) => ({ start: at.start, beats: at.beats, note, velocity: 0.7, bass: i === 0 }));
  const length = pattern.bars * 4, out = [], amount = isTriplet(pattern) ? 0 : swing;
  let known = null;
  const scale = () => known ??= scaleFrom(voicing, context);
  // One cycle earlier too: its last notes may ring into this chord or announce it. Nothing rings into the
  // start of the section, but the pattern's early downbeat belongs there as in every later cycle.
  for (let cycle = (Math.floor(barOffset / length) - 1) * length; cycle < end; cycle += length) {
    for (const hit of hits) {
      if (hit.end - hit.start < SHORTEST - 1e-9) continue;
      let from = cycle + hit.start;
      const ends = cycle + hit.end, to = Math.min(ends, end);
      if (announces(from, ends, end)) continue;
      if (from < barOffset) {
        const heldOver = cycle >= 0 && (hit.role === 'b' || hit.role === 'c') && to - barOffset >= SHORTEST_AGAIN - 1e-9;
        if (!announces(from, ends, barOffset) && !heldOver) continue;
        from = barOffset;
      }
      const start = swung(from, amount), stop = to === end ? end : swung(to, amount);
      for (const note of pitchesOf(hit, voicing, scale)) out.push({ start: at.start + start - barOffset, beats: stop - start, note, velocity: hit.velocity, bass: hit.role === 'b' });
    }
  }
  return untangle(out.sort((a, b) => a.start - b.start || a.note - b.note)).filter(n => n.beats >= SHORTEST / 4);
}

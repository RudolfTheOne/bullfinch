// Playing patterns: how the notes of a chord are played in time.
//
// A pattern is written as one or more lines per voice on a grid of one bar (or several):
//   b  bass        X accent, x note, 5 the fifth above the bass, 8 an octave up
//   c  chord       X accent, x all upper voices together
//   a  arpeggio    1 2 3 … upper voices from the bottom; numbers past the top go on an octave higher
// "-" holds the note before it, "." is silence, spaces are ignored. The length of a line sets the grid:
// 16 per bar = sixteenths, 12 per bar = eighth-note triplets. Voices, not pitches, are written down, so a
// pattern follows any chord and keeps the voice leading.

export const PATTERN_KINDS = ['held', 'pulse', 'arp', 'hands'];
export const BUSY_LEVELS = [2, 4, 8, Infinity];   // most hits per bar in each column
export const SWING = [0, 0.5, 1];                 // straight, light, full (triplet) swing

const ELECTRONIC = ['house', 'techno', 'edm', 'retro'];
const SOULFUL = ['rnb', 'chill', 'hiphop', 'jazz'];
const SONGS = ['pop', 'rock'];
const HOLD = 'X--- ---- ---- ----';

const P = (kind, id, name, lines, fits, { bars = 1 } = {}) => ({ kind, id, name, lines, fits, bars });

export const PATTERNS = [
  P('held', 'held', 'Whole chord', null, [...SONGS, ...SOULFUL, 'film', 'classical', 'techno', 'retro', 'breaks', 'edm', 'house', 'afrolatin']),
  P('held', 'held-halves', 'Two halves', { b: 'X--- ---- x--- ----', c: 'X--- ---- x--- ----' }, ['pop', 'rock', 'film']),
  P('held', 'held-bass', 'Bass moves', { b: 'X--- ---- 5--- ----', c: HOLD }, ['pop.ballad', 'film', 'classical', 'chill']),
  P('held', 'held-push', 'Push', { b: 'X--- ---- ---- x---', c: 'X--- ---- ---- x---' }, ['pop', 'rock', 'rnb']),
  P('held', 'held-swell', 'Swell', { b: HOLD, a: ['1--- ---- ---- ----', '.... 2--- ---- ----', '.... .... 3--- ----', '.... .... .... 4---'] }, ['film', 'chill', 'classical', 'techno']),
  P('held', 'held-late', 'After the bass', { b: HOLD, c: '.... X--- ---- ----' }, ['rnb', 'chill', 'hiphop', 'film']),

  P('pulse', 'pulse-two', 'Long and short', { b: HOLD, c: 'X--- --x- .... ....' }, ['jazz', 'house', 'afrolatin', 'hiphop']),
  P('pulse', 'pulse-backbeat', 'Backbeat', { b: 'X--- ---- x--- ----', c: '.... X-.. .... X-..' }, ['rnb', 'hiphop', 'rock']),
  P('pulse', 'pulse-three', 'Three hits', { b: 'X--- --x- ---- x---', c: 'X--. ..x- -... x--.' }, ['pop', 'edm', 'house', 'afrolatin']),
  P('pulse', 'pulse-quarters', 'Quarters', { b: HOLD, c: 'X--. x--. x--. x--.' }, ['pop', 'rock', 'film', 'rnb.motown']),
  P('pulse', 'pulse-off', 'Off-beats', { b: 'X--- ---- x--- ----', c: '..X. ..x. ..X. ..x.' }, ['house', 'retro', 'afrolatin.reggae', 'techno']),
  P('pulse', 'pulse-stab', 'House stab', { b: 'X--. x--. x--. x--.', c: 'X..x ..x. ..x. .x..' }, ['house', 'breaks', 'edm']),
  P('pulse', 'pulse-tresillo', 'Tresillo', { b: 'X--- ---- x--- ----', c: 'X-.x -.x- X-.x -.x-' }, ['afrolatin', 'edm', 'pop']),
  P('pulse', 'pulse-eighths', 'Eighths', { b: HOLD, c: 'X.x. x.x. X.x. x.x.' }, ['rock', 'pop', 'retro', 'film']),
  P('pulse', 'pulse-doowop', 'Triplets', { b: 'X-- --- X-- ---', c: 'Xxx xxx Xxx xxx' }, ['rnb.motown', 'pop.ballad', 'jazz.blues', 'rnb.gospel']),
  P('pulse', 'pulse-gate', 'Trance gate', { b: HOLD, c: 'X.xx .xx. X.xx .xx.' }, ['techno', 'edm', 'retro']),
  P('pulse', 'pulse-sixteenths', 'Sixteenths', { b: HOLD, c: 'Xxxx Xxxx Xxxx Xxxx' }, ['film.trailer', 'film.suspense', 'techno', 'classical']),

  P('arp', 'arp-two', 'Two steps', { b: HOLD, a: '.... 1--- .... 3---' }, ['chill', 'film', 'techno.afterlife', 'classical.neoclassical']),
  P('arp', 'arp-slow', 'Slow climb', { b: HOLD, a: '1--- 2--- 3--- 4---' }, ['film', 'chill', 'pop.ballad', 'classical']),
  P('arp', 'arp-harp', 'Long climb', { b: HOLD + HOLD, a: '1--- 2--- 3--- 4--- 5--- 4--- 3--- 2---' }, ['film', 'classical', 'chill'], { bars: 2 }),
  P('arp', 'arp-up', 'Up', { b: HOLD, a: '1-2- 3-4- 1-2- 3-4-' }, ['pop', 'retro', 'film', 'rock']),
  P('arp', 'arp-updown', 'Up and down', { b: HOLD, a: '1-2- 3-4- 5-4- 3-2-' }, ['pop', 'film', 'classical', 'techno']),
  P('arp', 'arp-down', 'Down', { b: HOLD, a: '4-3- 2-1- 4-3- 2-1-' }, ['retro', 'film', 'breaks', 'house']),
  P('arp', 'arp-alberti', 'Alberti', { b: HOLD, a: '1-3- 2-3- 1-3- 2-3-' }, ['classical', 'film.games', 'pop.ballad']),
  P('arp', 'arp-pluck', 'Syncopated pluck', { b: HOLD, a: '1..2 ..3. 4..3 ..2.' }, ['house', 'edm', 'pop', 'afrolatin']),
  P('arp', 'arp-guitar', 'Fingerpicking', { b: 'X--- ---- 5--- ----', a: '..2- 3-4- ..2- 4-3-' }, ['rock.folk', 'rock.country', 'pop', 'rock.indie']),
  P('arp', 'arp-triplet', 'Triplet roll', { b: 'X-- --- --- ---', a: '123 432 123 432' }, ['rnb.gospel', 'film.fantasy', 'classical.romantic', 'hiphop.trap']),
  P('arp', 'arp-sixteen', 'Fast up', { b: HOLD, a: '1234 1234 1234 1234' }, ELECTRONIC),
  P('arp', 'arp-sixteen-wave', 'Fast wave', { b: HOLD, a: '1234 5678 7654 3212' }, [...ELECTRONIC, 'film.games', 'classical.baroque']),
  P('arp', 'arp-three-four', 'Three against four', { b: HOLD, a: '1.21 .21. 21.2 1.21' }, ['techno', 'house.melodic', 'breaks']),
  P('arp', 'arp-chiptune', 'Chiptune', { b: 'X.x. X.x. X.x. X.x.', a: '1231 2312 3123 1231' }, ['film.games', 'retro']),

  P('hands', 'hands-breath', 'Bass, then chord', { b: 'X--- ---- .... ....', c: '.... .... x--- ----' }, ['film', 'chill', 'rnb', 'classical']),
  P('hands', 'hands-oompah', 'Oom-pah', { b: 'X--. .... 5--. ....', c: '.... x-.. .... x-..' }, ['rock.country', 'rock.folk', 'pop.musical', 'classical']),
  P('hands', 'hands-lofi', 'Lo-fi', { b: 'X--- ---- ..x- ----', c: '.... x--- ---- ..x-' }, ['chill', 'hiphop', 'rnb']),
  P('hands', 'hands-comp', 'Jazz comping', { b: 'X--- 5--- 8--- 5---', c: '.... ..x- .... ..x-' }, ['jazz', 'pop.musical']),
  P('hands', 'hands-ballad', 'Ballad', { b: 'X--- ---- x--- ----', a: '..2- 3-4- ..2- 3-4-' }, ['pop.ballad', 'pop', 'rnb.gospel', 'film.emotional']),
  P('hands', 'hands-bossa', 'Bossa', { b: 'X--- --5- 5--- --x-', c: 'x-.x -.x- ..x- .x-.' }, ['afrolatin.bossa', 'jazz', 'chill.lounge']),
  P('hands', 'hands-dembow', 'Dembow', { b: 'X--. x--. x--. x--.', c: '...x ..x. ...x ..x.' }, ['afrolatin', 'pop.modern']),
  P('hands', 'hands-motown', 'Motown', { b: 'X-.x x-.5 ..x- 5-..', c: '.... X-.. .... X-..' }, ['rnb', 'pop.kpop']),
  P('hands', 'hands-rock', 'Driving bass', { b: 'X.x. x.x. x.x. x.x.', c: 'X--- ---- x--- ----' }, ['rock', 'retro', 'pop.indie']),
  P('hands', 'hands-disco', 'Disco octaves', { b: 'X.8. x.8. x.8. x.8.', c: '..x. ..x. ..x. ..x.' }, ['rnb.disco', 'house', 'retro', 'pop.kpop']),
  P('hands', 'hands-funk', 'Funk', { b: 'X..x ..x. ..x. 8.5.', c: '.... x..x .x.. x...' }, ['rnb.funk', 'rnb', 'hiphop.boombap']),
  P('hands', 'hands-montuno', 'Montuno', { b: '...X --x- ...x --x-', a: '1.23 .12. 3.12 .31.' }, ['afrolatin.salsa', 'jazz']),
  P('hands', 'hands-synth', 'Rolling bass', { b: 'X.xx .xxx X.xx .xxx', c: HOLD }, ['retro', 'techno', 'breaks', 'edm']),
];

const BY_ID = new Map(PATTERNS.map(p => [p.id, p]));
export const DEFAULT_PATTERN = 'held';
export const getPattern = id => BY_ID.get(id) ?? BY_ID.get(DEFAULT_PATTERN);

/** A pattern lists families ("pop") or single subgenres ("pop.ballad"). */
export const fitsGenre = (pattern, genreId) => pattern.fits.includes(genreId) || pattern.fits.includes(genreId.split('.')[0]);

// ------------------------------------------------------------------ reading the grid
const VELOCITY = { accent: 0.8, note: 0.66, arp: 0.68 };

function parseLine(role, text, bars) {
  const cells = text.replace(/\s/g, ''), step = bars * 4 / cells.length, out = [];
  for (let i = 0; i < cells.length; i++) {
    const mark = cells[i];
    if (mark === '.' || mark === '-') continue;
    let end = i + 1;
    while (cells[end] === '-') end++;
    const velocity = mark === 'X' ? VELOCITY.accent : role === 'a' ? VELOCITY.arp : VELOCITY.note;
    out.push({ role, mark, start: i * step, end: end * step, velocity });
  }
  return out;
}

const parsed = new Map();
/** Hits of a pattern, in beats from the start of the bar; null for the plain held chord. */
export function patternHits(pattern) {
  if (!pattern.lines) return null;
  if (!parsed.has(pattern.id)) {
    const hits = Object.entries(pattern.lines).flatMap(([role, lines]) => [lines].flat().flatMap(l => parseLine(role, l, pattern.bars)));
    parsed.set(pattern.id, hits.sort((a, b) => a.start - b.start));
  }
  return parsed.get(pattern.id);
}

/** Different moments per bar at which something is struck. */
export function hitsPerBar(pattern) {
  const hits = patternHits(pattern);
  return hits ? new Set(hits.map(h => h.start)).size / pattern.bars : 1;
}
export const busyLevel = pattern => BUSY_LEVELS.findIndex(most => hitsPerBar(pattern) <= most);

// ------------------------------------------------------------------ playing
function pitchesOf(hit, { bass, upper }) {
  if (hit.role === 'c') return upper;
  if (hit.role === 'a') {
    const i = Number(hit.mark) - 1;
    return [upper[i % upper.length] + 12 * Math.floor(i / upper.length)];
  }
  if (hit.mark === '8') return [bass + 12];
  if (hit.mark === '5') return [upper.some(n => (n - bass - 7) % 12 === 0) ? bass + 7 : bass];
  return [bass];
}

/** Moves the off-beat eighths later: at full swing a pair of eighths becomes 2 : 1. */
function swung(beat, amount) {
  const whole = Math.floor(beat), part = beat - whole, middle = 0.5 + amount / 6;
  return whole + (part < 0.5 ? part / 0.5 * middle : middle + (part - 0.5) / 0.5 * (1 - middle));
}

/**
 * Notes of one chord: [{ start, beats, note, velocity }], in song time.
 * voicing = { bass, upper }; at = { start, beats } of the chord in the song; barOffset = its beat within
 * the section. The rhythm follows the bars of the section, so it stays even when a chord starts
 * mid-bar; notes held over the start of a chord are struck again there.
 */
export function playChord(pattern, voicing, at, barOffset = 0, swing = 0) {
  const hits = patternHits(pattern), end = barOffset + at.beats;
  if (!hits) return [voicing.bass, ...voicing.upper].map(note => ({ start: at.start, beats: at.beats, note, velocity: 0.7 }));
  const length = pattern.bars * 4, out = [];
  for (let cycle = Math.floor(barOffset / length) * length; cycle < end; cycle += length) {
    for (const hit of hits) {
      let from = cycle + hit.start;
      const to = Math.min(cycle + hit.end, end);
      if (from < barOffset && hit.role !== 'a') from = barOffset;
      if (from < barOffset || to - from < 0.2) continue;
      const start = swung(from, swing), stop = to === end ? end : swung(to, swing);
      for (const note of pitchesOf(hit, voicing)) out.push({ start: at.start + start - barOffset, beats: stop - start, note, velocity: hit.velocity });
    }
  }
  return out.sort((a, b) => a.start - b.start || a.note - b.note);
}

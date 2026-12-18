// The pattern library. engine/patterns.js reads it and plays it. Longer patterns have files of their own,
// by origin: patterns-own.js, patterns-songs.js and patterns-improvisor.js.
//
// { id, name, group, fits, bars, lines | events, defaultSwing?, tags? }
//
// fits    families ("pop") or single subgenres ("pop.ballad") from genres.js; exact subgenres come first in
//         the "Fits" list. bars = length, also 0.5, 4 or 8. defaultSwing = 0.5 or 1 for patterns written
//         straight but meant to swing. tags = words for the search.
//
// lines   a grid of text per voice, 16 characters a bar (sixteenths) or 12 (eighth-note triplets):
//   b  bass        x note, X accent, o ghost note, 5 the fifth above the bass, 8 an octave up
//   c  chord       x, X, o: all upper voices together
//   a  arpeggio    1 2 3 … 9 a b c …: upper voices from the bottom (a = 10th); numbers past the top go on
//                  an octave higher
//   "-" holds the note before it, "." is silence, spaces are ignored.
//
// events  free timing and loudness, [role, mark, startBeat, beats, velocity]:
//   ['b', 'x' | '5' | '8' | '-5' | '-8', …]   bass, and intervals above or below it
//   ['c', 'x', …]                             all upper voices
//   ['a', 1 …, …]                             an upper voice, as above
//   ['s', step, …]                            a step of the chord's scale: 0 root, 1 second, 7 root an
//                                             octave up, -1 the seventh below
//   Velocity: ghost notes 0.35–0.48, background 0.6–0.72, accents 0.85–0.98. A chord rolled by hand starts
//   its voices up to 0.1 beat apart; such a roll still counts as one hit.

// Patterns of one's own live outside this project, as JSON files in the folder that "My patterns" opens:
//   [{ "id", "name", "kind": "held" | "pulse" | "arp" | "hands", "bars", "events" | "lines", … }]
//   or { "groups": [{ "id", "kind", "name" }], "patterns": [ … ] }

import { OWN_PATTERNS } from './patterns-own.js';
import { SONG_PATTERNS } from './patterns-songs.js';
import { IMPROVISOR_PATTERNS } from './patterns-improvisor.js';

export const PATTERN_GROUPS = [
  { id: 'sustained', kind: 'held', name: 'Sustained' }, { id: 'swells', kind: 'held', name: 'Swells' },
  { id: 'steady', kind: 'pulse', name: 'Steady' }, { id: 'syncopated', kind: 'pulse', name: 'Syncopated' },
  { id: 'slow', kind: 'arp', name: 'Slow' }, { id: 'broken', kind: 'arp', name: 'Broken chords' }, { id: 'fast', kind: 'arp', name: 'Fast' }, { id: 'motifs', kind: 'arp', name: 'Motifs' },
  { id: 'ballad', kind: 'hands', name: 'Ballad' }, { id: 'classic', kind: 'hands', name: 'Classic' }, { id: 'jazz', kind: 'hands', name: 'Jazz' },
  { id: 'latin', kind: 'hands', name: 'Latin' }, { id: 'groove', kind: 'hands', name: 'Groove' },
];

const ELECTRONIC = ['house', 'techno', 'edm', 'retro'];
const SOULFUL = ['rnb', 'chill', 'hiphop', 'jazz'];
const SONGS = ['pop', 'rock'];
const HOLD = 'X--- ---- ---- ----';

const KIND_OF = new Map(PATTERN_GROUPS.map(g => [g.id, g.kind]));
const P = (group, id, name, lines, fits, { bars = 1, ...more } = {}) => ({ id, name, kind: KIND_OF.get(group), group, fits, bars, ...(Array.isArray(lines) ? { events: lines } : { lines }), ...more });

export const PATTERNS = [
  P('sustained', 'held', 'Whole chord', null, [...SONGS, ...SOULFUL, 'film', 'classical', 'techno', 'retro', 'breaks', 'edm', 'house', 'afrolatin']),
  P('sustained', 'held-halves', 'Two halves', { b: 'X--- ---- x--- ----', c: 'X--- ---- x--- ----' }, ['pop', 'rock', 'film']),
  P('sustained', 'held-bass', 'Bass moves', { b: 'X--- ---- 5--- ----', c: HOLD }, ['pop.ballad', 'film', 'classical', 'chill', 'jazz', 'rock']),
  P('sustained', 'held-push', 'Push', { b: 'X--- ---- ---- x---', c: 'X--- ---- ---- x---' }, ['pop', 'rock', 'rnb', 'edm', 'afrolatin']),
  P('swells', 'held-swell', 'Swell', { b: HOLD, a: ['1--- ---- ---- ----', '.... 2--- ---- ----', '.... .... 3--- ----', '.... .... .... 4---'] }, ['film', 'chill', 'classical', 'techno', 'hiphop', 'breaks']),
  P('swells', 'held-late', 'After the bass', { b: HOLD, c: '.... X--- ---- ----' }, ['rnb', 'chill', 'hiphop', 'film', 'jazz', 'breaks', 'afrolatin']),
  P('swells', 'held-rolled', 'Rolled by hand', [
    ['b', 'x', 0, 4, 0.7], ['a', 1, 0.03, 3.97, 0.6], ['a', 2, 0.06, 3.94, 0.62], ['a', 3, 0.09, 3.91, 0.66], ['a', 4, 0.115, 3.88, 0.78],
  ], ['pop.ballad', 'film.emotional', 'rnb.neosoul', 'classical.romantic', 'classical.neoclassical', 'jazz.ballad'], { tags: ['soft', 'human'] }),

  P('syncopated', 'pulse-two', 'Long and short', { b: HOLD, c: 'X--- --x- .... ....' }, ['jazz', 'house', 'afrolatin', 'hiphop', 'rnb', 'breaks', 'chill']),
  P('steady', 'pulse-backbeat', 'Backbeat', { b: 'X--- ---- x--- ----', c: '.... X-.. .... X-..' }, ['rnb', 'hiphop', 'rock', 'jazz']),
  P('syncopated', 'pulse-three', 'Three hits', { b: 'X--- --x- ---- x---', c: 'X--. ..x- -... x--.' }, ['pop', 'edm', 'house', 'afrolatin']),
  P('steady', 'pulse-quarters', 'Quarters', { b: HOLD, c: 'X--. x--. x--. x--.' }, ['pop', 'rock', 'film', 'rnb.motown']),
  P('syncopated', 'pulse-off', 'Off-beats', { b: 'X--- ---- x--- ----', c: '..X. ..x. ..X. ..x.' }, ['house', 'retro', 'afrolatin.reggae', 'techno', 'afrolatin']),
  P('syncopated', 'pulse-stab', 'House stab', { b: 'X--. x--. x--. x--.', c: 'X..x ..x. ..x. .x..' }, ['house', 'breaks', 'edm']),
  P('syncopated', 'pulse-tresillo', 'Tresillo', { b: 'X--- ---- x--- ----', c: 'X-.x -.x- X-.x -.x-' }, ['afrolatin', 'edm', 'pop']),
  P('steady', 'pulse-eighths', 'Eighths', { b: HOLD, c: 'X.x. x.x. X.x. x.x.' }, ['rock', 'pop', 'retro', 'film']),
  P('steady', 'pulse-doowop', 'Triplets', { b: 'X-- --- X-- ---', c: 'Xxx xxx Xxx xxx' }, ['rnb.motown', 'pop.ballad', 'jazz.blues', 'rnb.gospel']),
  P('syncopated', 'pulse-gate', 'Trance gate', { b: HOLD, c: 'X.xx .xx. X.xx .xx.' }, ['techno', 'edm', 'retro']),
  P('steady', 'pulse-sixteenths', 'Sixteenths', { b: HOLD, c: 'Xxxx Xxxx Xxxx Xxxx' }, ['film.trailer', 'film.suspense', 'techno', 'classical']),
  P('steady', 'pulse-heartbeat', 'Heartbeat', { b: 'X--. ....', c: 'x--. o-..' }, ['film.suspense', 'hiphop', 'techno.hypnotic', 'chill.downtempo'], { bars: 0.5, tags: ['minimal'] }),
  P('syncopated', 'pulse-ghosts', 'Ghost notes', { b: 'X--- ---- x--- ----', c: 'X-.o ..x. o.X- .o..' }, ['rnb', 'hiphop.boombap', 'jazz.smooth', 'house.soulful', 'breaks.ukg'], { tags: ['ghost', 'human'] }),

  P('slow', 'arp-two', 'Two steps', { b: HOLD, a: '.... 1--- .... 3---' }, ['chill', 'film', 'techno.afterlife', 'classical.neoclassical']),
  P('slow', 'arp-slow', 'Slow climb', { b: HOLD, a: '1--- 2--- 3--- 4---' }, ['film', 'chill', 'pop.ballad', 'classical', 'hiphop', 'rnb', 'jazz', 'breaks']),
  P('slow', 'arp-harp', 'Long climb', { b: HOLD + HOLD, a: '1--- 2--- 3--- 4--- 5--- 4--- 3--- 2---' }, ['film', 'classical', 'chill'], { bars: 2 }),
  P('broken', 'arp-up', 'Up', { b: HOLD, a: '1-2- 3-4- 1-2- 3-4-' }, ['pop', 'retro', 'film', 'rock', 'edm', 'breaks', 'afrolatin']),
  P('broken', 'arp-updown', 'Up and down', { b: HOLD, a: '1-2- 3-4- 5-4- 3-2-' }, ['pop', 'film', 'classical', 'techno', 'chill']),
  P('broken', 'arp-down', 'Down', { b: HOLD, a: '4-3- 2-1- 4-3- 2-1-' }, ['retro', 'film', 'breaks', 'house', 'hiphop', 'rock']),
  P('broken', 'arp-alberti', 'Alberti', { b: HOLD, a: '1-3- 2-3- 1-3- 2-3-' }, ['classical', 'film.games', 'pop.ballad']),
  P('broken', 'arp-pluck', 'Syncopated pluck', { b: HOLD, a: '1..2 ..3. 4..3 ..2.' }, ['house', 'edm', 'pop', 'afrolatin']),
  P('broken', 'arp-guitar', 'Fingerpicking', { b: 'X--- ---- 5--- ----', a: '..2- 3-4- ..2- 4-3-' }, ['rock.folk', 'rock.country', 'pop', 'rock.indie', 'rnb']),
  P('fast', 'arp-triplet', 'Triplet roll', { b: 'X-- --- --- ---', a: '123 432 123 432' }, ['rnb.gospel', 'film.fantasy', 'classical.romantic', 'hiphop.trap', 'hiphop']),
  P('fast', 'arp-sixteen', 'Fast up', { b: HOLD, a: '1234 1234 1234 1234' }, ELECTRONIC),
  P('fast', 'arp-sixteen-wave', 'Fast wave', { b: HOLD, a: '1234 5678 7654 3212' }, [...ELECTRONIC, 'film.games', 'classical.baroque']),
  P('fast', 'arp-three-four', 'Three against four', { b: HOLD, a: '1.21 .21. 21.2 1.21' }, ['techno', 'house.melodic', 'breaks']),
  P('fast', 'arp-chiptune', 'Chiptune', { b: 'X.x. X.x. X.x. X.x.', a: '1231 2312 3123 1231' }, ['film.games', 'retro']),
  P('fast', 'arp-droplets', 'Droplets', [
    ['b', 'x', 0, 4, 0.6],
    ['a', 5, 0, 0.12, 0.88], ['a', 3, 0.5, 0.1, 0.5], ['a', 6, 0.75, 0.1, 0.66], ['a', 4, 1.25, 0.1, 0.46], ['a', 7, 1.5, 0.12, 0.8],
    ['a', 5, 2.01, 0.1, 0.62], ['a', 3, 2.25, 0.08, 0.42], ['a', 6, 2.75, 0.12, 0.86], ['a', 4, 3.26, 0.1, 0.48], ['a', 5, 3.5, 0.1, 0.64],
  ], ['techno.afterlife', 'house.melodic', 'chill.ambient', 'edm.futurebass', 'breaks.futuregarage', 'retro.chillwave'], { tags: ['pluck', 'staccato'] }),
  P('broken', 'arp-passing', 'Passing notes', [
    ['b', 'x', 0, 4, 0.66],
    ['s', 0, 0, 0.5, 0.8], ['s', 1, 0.5, 0.5, 0.56], ['s', 2, 1, 0.5, 0.7], ['s', 4, 1.5, 0.5, 0.62],
    ['s', 3, 2, 0.5, 0.58], ['s', 2, 2.5, 0.5, 0.72], ['s', 1, 3, 0.5, 0.54], ['s', -1, 3.5, 0.5, 0.6],
  ], ['film.games', 'film.fantasy', 'pop.jpop', 'rock.folk', 'classical.baroque'], { tags: ['melodic'] }),
  P('broken', 'arp-story', 'Four-bar story', [
    ['b', 'x', 0, 4, 0.64], ['s', 0, 0, 1, 0.72], ['s', 2, 1, 0.5, 0.6], ['s', 4, 1.5, 1.5, 0.8], ['s', 3, 3, 1, 0.58],
    ['b', 'x', 4, 4, 0.6], ['s', 2, 4, 1.5, 0.76], ['s', 1, 5.5, 0.5, 0.52], ['s', 0, 6, 2, 0.66],
    ['b', 'x', 8, 4, 0.66], ['s', 2, 8, 0.5, 0.64], ['s', 3, 8.5, 0.5, 0.62], ['s', 4, 9, 1, 0.84], ['s', 6, 10, 0.5, 0.7], ['s', 7, 10.5, 1.5, 0.92],
    ['b', '5', 12, 2, 0.6], ['s', 4, 12, 1.5, 0.76], ['s', 2, 13.5, 0.5, 0.56], ['b', 'x', 14, 2, 0.58], ['s', 0, 14, 2, 0.6],
  ], ['film.emotional', 'film.fantasy', 'classical.neoclassical', 'pop.ballad', 'chill.ambient'], { bars: 4, tags: ['melodic', 'legato'] }),

  P('ballad', 'hands-breath', 'Bass, then chord', { b: 'X--- ---- .... ....', c: '.... .... x--- ----' }, ['film', 'chill', 'rnb', 'classical', 'hiphop', 'jazz', 'breaks']),
  P('classic', 'hands-oompah', 'Oom-pah', { b: 'X--. .... 5--. ....', c: '.... x-.. .... x-..' }, ['rock.country', 'rock.folk', 'pop.musical', 'classical']),
  P('ballad', 'hands-lofi', 'Lo-fi', { b: 'X--- ---- ..x- ----', c: '.... x--- ---- ..x-' }, ['chill', 'hiphop', 'rnb'], { defaultSwing: 0.5 }),
  P('jazz', 'hands-comp', 'Jazz comping', { b: 'X--- 5--- 8--- 5---', c: '.... ..x- .... ..x-' }, ['jazz', 'pop.musical'], { defaultSwing: 1 }),
  P('ballad', 'hands-ballad', 'Ballad', { b: 'X--- ---- x--- ----', a: '..2- 3-4- ..2- 3-4-' }, ['pop.ballad', 'pop', 'rnb.gospel', 'film.emotional', 'rnb', 'jazz', 'rock']),
  P('ballad', 'hands-breathing', 'Breathing ballad', [
    ['b', 'x', 0, 4, 0.66], ['a', 1, 0.5, 1.5, 0.5], ['a', 2, 1, 1, 0.54], ['a', 4, 1.5, 2.5, 0.72], ['a', 3, 2.5, 1.5, 0.48], ['a', 2, 3, 1, 0.44],
    ['b', 'x', 4, 2, 0.6], ['a', 1, 4.5, 1.5, 0.48], ['a', 3, 5, 1, 0.56], ['a', 5, 5.5, 2.5, 0.8], ['b', '5', 6, 2, 0.5], ['a', 4, 6.5, 0.5, 0.54], ['a', 3, 7, 1, 0.46],
    ['b', 'x', 8, 4, 0.7], ['a', 2, 8.5, 1.5, 0.54], ['a', 3, 9, 1, 0.6], ['a', 6, 9.5, 1.5, 0.88], ['a', 5, 11, 1, 0.64],
    ['b', 'x', 12, 2, 0.58], ['c', 'x', 12.04, 1.9, 0.56], ['b', '-5', 14, 2, 0.5], ['a', 3, 14.5, 0.5, 0.46], ['a', 2, 15, 1, 0.42],
  ], ['pop.ballad', 'film.emotional', 'rnb.gospel', 'classical.romantic', 'jazz.ballad', 'pop.musical'], { bars: 4, tags: ['soft', 'legato', 'human'] }),
  P('latin', 'hands-bossa', 'Bossa', { b: 'X--- --5- 5--- --x-', c: 'x-.x -.x- ..x- .x-.' }, ['afrolatin.bossa', 'jazz', 'chill.lounge']),
  P('latin', 'hands-dembow', 'Dembow', { b: 'X--. x--. x--. x--.', c: '...x ..x. ...x ..x.' }, ['afrolatin', 'pop.modern']),
  P('groove', 'hands-motown', 'Motown', { b: 'X-.x x-.5 ..x- 5-..', c: '.... X-.. .... X-..' }, ['rnb', 'pop.kpop']),
  P('classic', 'hands-rock', 'Driving bass', { b: 'X.x. x.x. x.x. x.x.', c: 'X--- ---- x--- ----' }, ['rock', 'retro', 'pop.indie']),
  P('groove', 'hands-disco', 'Disco octaves', { b: 'X.8. x.8. x.8. x.8.', c: '..x. ..x. ..x. ..x.' }, ['rnb.disco', 'house', 'retro', 'pop.kpop']),
  P('groove', 'hands-funk', 'Funk', { b: 'X..x ..x. ..x. 8.5.', c: '.... x..x .x.. x...' }, ['rnb.funk', 'rnb', 'hiphop.boombap']),
  P('latin', 'hands-montuno', 'Montuno', { b: '...X --x- ...x --x-', a: '1.23 .12. 3.12 .31.' }, ['afrolatin.salsa', 'jazz']),
  P('groove', 'hands-synth', 'Rolling bass', { b: 'X.xx .xxx X.xx .xxx', c: HOLD }, ['retro', 'techno', 'breaks', 'edm']),

  ...OWN_PATTERNS, ...SONG_PATTERNS, ...IMPROVISOR_PATTERNS,
];

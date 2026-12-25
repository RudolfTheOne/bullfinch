// Engine tests on concrete musical cases. Run: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';

import { parseNote, noteName, pc, midiName } from '../web/engine/pitch.js';
import { parseChord, chordSymbol, chordTones, makeChord, QUALITIES } from '../web/engine/chords.js';
import { parseKey, scale, analyze, diatonicChord, keyName, effectiveChord, transposeChord, inKey, chordScale, allKeys, MODES, MODE_STEPS, makeKey, keyOn, keysOfMode, keyId, keyFromId, relatedModes, relativeMajor, remapMode, colourChord, signature, isTonic, borrowedFrom, passingTarget } from '../web/engine/keys.js';
import { brightness, brightnessToZ, colourScore, colourTerm, positionScore, wInterval, W_CONSTRAINTS, BRIGHTNESS_W } from '../web/engine/brightness.js';
import { tension, tpsDistance, attraction, isDramatic, KK } from '../web/engine/tension.js';
import { voiceSequence, muddyPairs, alignVoices, hasParallelOuter, MUD_LIMIT } from '../web/engine/voicing.js';
import { phraseState } from '../web/engine/phrase.js';
import { suggest, suggestReplace, scoreCandidates, turnsOnRoot, chromaticLine } from '../web/engine/suggest.js';
import { modulationPaths, keyLift, applyModulation, targetKeys, seamPreview, clearBridge, plainKey, removeModulation, smoothPath, pathsInto, bridgeInto, keyMoods, nextEntry, entryOf } from '../web/engine/modulation.js';
import { keysEqual } from '../web/engine/keys.js';
import { demoSong, makeSection, sectionExits, timeline, toJSON, fromJSON, voiceSong, emptySong, cloneSong, keepVoicings, pinVoicings, arrangeChord, notePlaces, releaseChord, smoothVoicings, roughVoicings, moveChord, copyChord, compileSequence, notesOf, replaceChord, setSectionKey, transposeSections, beatInPass } from '../web/engine/song.js';
import { getGenre, GENRE_FAMILIES } from '../web/engine/genres.js';
import { genreDemo, parsePhrase, seeded, seamFit } from '../web/engine/demo.js';
import { PATTERNS, PATTERN_GROUPS, PATTERN_KINDS, getPattern, playChord, hitsPerBar, busyLevel, patternsFor, filterPatterns, swingOf, isTriplet, patternProblem, addUserPatterns } from '../web/engine/patterns.js';
import { styleOf } from '../web/engine/progressions.js';
import { parseRoman, idiomChords } from '../web/engine/idioms.js';
import { readFileSync } from 'node:fs';
import { SOUNDS, loudShare, readPack } from '../web/audio/instrument.js';

const C = s => parseChord(s);
const K = s => parseKey(s);
const names = list => list.map(c => chordSymbol(c, c.q, { ascii: true }));

// ---------------------------------------------------------------- spelling
test('scales are spelled by letter, flats in flat keys', () => {
  assert.deepEqual(scale(K('Eb')).map(n => noteName(n, { ascii: true })), ['Eb', 'F', 'G', 'Ab', 'Bb', 'C', 'D']);
  assert.deepEqual(scale(K('Db')).map(n => noteName(n, { ascii: true })), ['Db', 'Eb', 'F', 'Gb', 'Ab', 'Bb', 'C']);
  assert.deepEqual(scale(K('Fm')).map(n => noteName(n, { ascii: true })), ['F', 'G', 'Ab', 'Bb', 'C', 'Db', 'Eb']);
  assert.deepEqual(scale(K('F#')).map(n => noteName(n, { ascii: true })), ['F#', 'G#', 'A#', 'B', 'C#', 'D#', 'E#']);
});

test('chord tones spelled from the root: Bb7 has Ab, Gb has Cb, Ebm7b5 has Bbb', () => {
  assert.deepEqual(chordTones(C('Bb7')).map(n => noteName(n, { ascii: true })), ['Bb', 'D', 'F', 'Ab']);
  assert.deepEqual(chordTones(C('Cb')).map(n => noteName(n, { ascii: true })), ['Cb', 'Eb', 'Gb']);
  assert.deepEqual(chordTones(C('Ebm7b5')).map(n => noteName(n, { ascii: true })), ['Eb', 'Gb', 'Bbb', 'Db']);
});

test('diatonic chords in flat keys: bVI in C is Ab, not G#; ii in Ab is Bbm', () => {
  assert.equal(chordSymbol(diatonicChord(K('Cm'), 5), undefined, { ascii: true }), 'Ab');
  assert.equal(chordSymbol(diatonicChord(K('Ab'), 1), undefined, { ascii: true }), 'Bbm');
  assert.equal(chordSymbol(diatonicChord(K('Bb'), 4, { seventh: true }), undefined, { ascii: true }), 'F7');
  assert.equal(midiName(56, new Map([[8, parseNote('Ab')]])), 'A♭3');
});

test('transposition keeps degree spelling (C → Eb: Am → Cm, G7 → Bb7)', () => {
  assert.equal(chordSymbol(transposeChord(C('Am'), K('C'), K('Eb')), undefined, { ascii: true }), 'Cm');
  assert.equal(chordSymbol(transposeChord(C('G7'), K('C'), K('Eb')), undefined, { ascii: true }), 'Bb7');
});

// ---------------------------------------------------------------- ii–V–I
test('ii–V–I in several keys: analysis and voice leading with anchors', () => {
  for (const [k, ii, v, i] of [['C', 'Dm7', 'G7', 'Cmaj7'], ['Bb', 'Cm7', 'F7', 'Bbmaj7'], ['Eb', 'Fm7', 'Bb7', 'Ebmaj7'], ['E', 'F#m7', 'B7', 'Emaj7']]) {
    const key = K(k);
    const chords = [C(ii), C(v), C(i)];
    assert.deepEqual(chords.map(c => analyze(c, key).label), ['ii7', 'V7', 'Imaj7'], k);
    const vs = voiceSequence(chords.map(c => ({ chord: c, tex: 1 })));
    // ii7 → V7 keeps the 7th of ii as... at least one common tone each step, small motion.
    assert.ok(vs[1].held.length >= 1, `${k}: ii→V keeps a tone`);
    assert.ok(vs[2].held.length >= 1, `${k}: V→I keeps a tone`);
    for (let s = 1; s < 3; s++) {
      const moved = vs[s].pairs.reduce((a, [f, t]) => a + Math.abs(t - f), 0);
      assert.ok(moved <= 8, `${k}: step ${s} moves ${moved} semitones`);
    }
    // The tritone of V7 resolves: the leading tone and the 7th move by step.
    const I = diatonicChord(key, 0);
    assert.ok(attraction(C(v), I, key) > attraction(C(ii), C(v), key), `${k}: V7→I attracts more than ii→V`);
  }
});

// ---------------------------------------------------------------- brightness
test('brightness ranking in C: Am < C, Fm clearly < Dm, Fm < Abmaj7 < C', () => {
  const k = K('C'), b = s => brightness(C(s), k);
  assert.ok(b('Am') < b('C'));
  assert.ok(b('Dm') - b('Fm') >= 0.15);
  assert.ok(b('Fm') < b('Abmaj7') && b('Abmaj7') < b('C'));
  // Fm deep in the dark in C major, D bright in A minor.
  assert.ok(b('Fm') < -0.3);
  assert.ok(brightness(C('D'), K('Am')) > brightness(C('Am'), K('Am')) + 0.4);
});

test('scales of both components', () => {
  assert.equal(colourScore('maj'), 0.5);
  assert.equal(colourScore('min'), -0.5);
  assert.equal(colourScore('sus4'), 0);
  assert.equal(colourScore('dim'), -1);
  assert.equal(colourScore('maj7'), 0.75);
  assert.ok(Math.abs(positionScore(C('C'), K('C')) - 5 / 12) < 1e-9);
  assert.ok(Math.abs(positionScore(C('Fm'), K('C')) + 5 / 12) < 1e-9);
});

test('the interval of w follows from the ranking constraints and BRIGHTNESS_W lies inside it', () => {
  const k = K('C');
  // The colour term includes the dissonance penalty, so the bounds are computed with it.
  const val = s => ({ c: colourTerm(C(s).q), p: positionScore(C(s), k) });
  const rows = W_CONSTRAINTS.map(r => ({ ...r, darker: val(r.darker), brighter: val(r.brighter) }));
  const { lo, hi } = wInterval(rows);
  // Am < C       ⇔ w > (pAm − pC) / ((cC − cAm) + (pAm − pC)) = (1/6) / (1 + 1/6) = 1/7 without the penalty;
  //               the minor triad is a little rougher than the major one, so the bound moves to ≈ 0.142.
  assert.ok(Math.abs(lo - 1 / 7) < 0.005, 'lower bound ≈ 1/7, got ' + lo);
  // Fm ≪ Dm (margin 0.15) ⇔ w < 0.8.
  assert.ok(Math.abs(hi - 0.8) < 1e-9, 'upper bound 0.8, got ' + hi);
  assert.ok(BRIGHTNESS_W > lo && BRIGHTNESS_W < hi);
  // And the facts break just outside the interval.
  assert.ok(brightness(C('Am'), k, { w: lo - 0.02 }) > brightness(C('C'), k, { w: lo - 0.02 }));
  assert.ok(brightness(C('Dm'), k, { w: hi + 0.02 }) - brightness(C('Fm'), k, { w: hi + 0.02 }) < 0.15);
});

// ---------------------------------------------------------------- tension
test('tension: tonic on the floor, G7 and B° high, IV and vi low', () => {
  const k = K('C'), t = s => tension(C(s), k);
  assert.equal(t('C'), 0);
  assert.equal(tension(C('Am'), K('Am')), 0);
  for (const hi of ['G7', 'Bdim']) for (const lo of ['F', 'Am', 'Em', 'Dm', 'G']) assert.ok(t(hi) > t(lo), `${hi} > ${lo}`);
  assert.ok(t('G7') >= 0.6 && t('Bdim') >= 0.6);
  assert.ok(t('C/E') > 0 && t('C/E') < 0.2, 'inversion lifts the tonic slightly');
  assert.ok(tension(C('E7'), K('Am')) > 0.7, 'E7 in A minor is high');
  assert.ok(isDramatic(C('G7'), k) && isDramatic(C('Bdim'), k) && !isDramatic(C('F'), k));
});

test('Lerdahl TPS distances in C major match the published values', () => {
  const k = K('C'), d = s => tpsDistance(C('C'), C(s), k).delta;
  assert.deepEqual(['G', 'F', 'Am', 'Em', 'Dm', 'Bdim'].map(d), [5, 5, 7, 7, 8, 8]);
});

// ---------------------------------------------------------------- voice leading
test('C → Am9: different voice counts, common tones held, every voice accounted for', () => {
  const vs = voiceSequence([{ chord: C('C'), tex: 1 }, { chord: C('Am9'), tex: 2 }]);
  const [a, b] = vs;
  assert.ok(b.held.length >= 2, 'keeps at least 2 of C, E, G');
  const fromSet = new Set(b.pairs.map(p => p[0])), toSet = new Set(b.pairs.map(p => p[1]));
  assert.deepEqual([...fromSet].sort(), [...a.upper].sort());
  assert.deepEqual([...toSet].sort(), [...b.upper].sort());
  const pcs = new Set([b.bass, ...b.upper].map(m => m % 12));
  for (const p of [9, 0, 4, 11]) assert.ok(pcs.has(p), 'Am9 has A C E B (G optional)');
});

test('alignment covers both sides with minimal motion', () => {
  const r = alignVoices([60, 64, 67], [60, 64, 67, 71]);
  assert.equal(r.cost, 4);
});

test('no close intervals below E3, no parallel outer fifths/octaves in a long progression', () => {
  const prog = ['Am', 'F', 'C', 'G', 'Dm', 'Am', 'Bb', 'E7', 'Am', 'Dm7', 'G7', 'Cmaj7', 'Fmaj7', 'Bm7b5', 'E7', 'Am'];
  for (const tex of [0, 1, 2]) {
    const vs = voiceSequence(prog.map(s => ({ chord: C(s), tex })));
    vs.forEach((v, i) => assert.deepEqual(muddyPairs(v), [], `tex ${tex}, ${prog[i]}: ${v.notes}`));
    for (let i = 1; i < vs.length; i++) {
      const A = { bass: vs[i - 1].bass, up: vs[i - 1].upper }, B = { bass: vs[i].bass, up: vs[i].upper };
      assert.ok(!hasParallelOuter(A, B), `tex ${tex}: parallel outer voices ${prog[i - 1]} → ${prog[i]}`);
    }
    assert.ok(vs.every(v => v.upper[0] >= 48 && v.bass >= 28), 'ranges');
  }
});

test('soprano stays singable: mostly steps', () => {
  const vs = voiceSequence(['C', 'Am', 'F', 'G', 'C'].map(s => ({ chord: C(s), tex: 1 })));
  const leaps = vs.slice(1).map((v, i) => Math.abs(v.upper.at(-1) - vs[i].upper.at(-1)));
  assert.ok(leaps.every(l => l <= 4), 'top voice moves by ≤ a major third: ' + leaps);
});

// ---------------------------------------------------------------- phrase states
test('phrase states: resolved, loop, question (half cadence), drift', () => {
  const k = K('C');
  const ph = list => list.map(C);
  assert.equal(phraseState(ph(['C', 'F', 'G', 'C']), k, { chord: C('Am'), kind: 'next' }).state, 'resolved');
  assert.equal(phraseState(ph(['C', 'Am', 'F', 'G']), k, { chord: C('C'), kind: 'repeat' }).state, 'loop');
  assert.equal(phraseState(ph(['C', 'Am', 'F', 'G7']), k, { chord: C('C'), kind: 'next' }).state, 'question');
  assert.equal(phraseState(ph(['C', 'F', 'C', 'G']), k, { chord: C('Am'), kind: 'next' }).state, 'question', 'half cadence');
  assert.equal(phraseState(ph(['C', 'Am', 'Em', 'Am']), k, { chord: C('F'), kind: 'next' }).state, 'drift');
  assert.equal(phraseState(ph(['Am', 'F', 'C', 'G']), K('Am'), { chord: C('Am'), kind: 'repeat' }).state, 'loop', 'bVII → i loops');
});

test('two verses instead of second endings: the first loops back, the second leads on', () => {
  const s = demoSong();
  assert.deepEqual(s.sections.map(x => x.kind), ['intro', 'verse', 'verse', 'prechorus', 'chorus', 'bridge']);
  // Verse 1 ends on G and is followed by verse 2 (back to Am); verse 2 ends on E7 into the pre-chorus.
  assert.equal(sectionExits(s, 2).at(-1).state, 'question');
  const tl = timeline(s, { mode: 'section', sectionIdx: 1 }).events;
  assert.ok(tl.every(e => e.part === 'body') && tl.length === s.sections[1].chords.length);
});

test('moving a chord within a section', () => {
  const s = makeSection('verse', K('C'), ['C', 'Am', 'F', 'G'].map(C));
  moveChord(s, 0, 2);
  assert.deepEqual(names(s.chords), ['Am', 'F', 'C', 'G']);
  moveChord(s, 3, 0);
  assert.deepEqual(names(s.chords), ['G', 'Am', 'F', 'C']);
});

test('state depends on what comes next: the same ending is a loop alone and a question before another section', () => {
  const k = K('C');
  const s = { ...emptySong(), sections: [makeSection('verse', k, ['C', 'Am', 'F', 'G7'].map(C), { repeats: 2 }), makeSection('chorus', k, ['F', 'G', 'C'].map(C))] };
  const ex = sectionExits(s, 0);
  assert.deepEqual(ex.map(e => e.state), ['loop', 'question']);
});

// ---------------------------------------------------------------- suggestions
test('suggestions: after G7 in C the tonic comes first; 3–5 distinct options with reasons', () => {
  const key = K('C');
  const prof = getGenre('pop.modern').profile;
  const prev = C('G7');
  const pv = voiceSequence([{ chord: prev, tex: 1 }])[0];
  const r = suggest({ key, profile: prof, sectionTex: 1, prev, prevVoicing: pv });
  assert.ok(r.length >= 3 && r.length <= 5);
  assert.equal(r[0].eff.root.l, 0);
  assert.ok(r.every(x => x.reason.key.startsWith('reason.')));
  assert.equal(new Set(r.map(x => chordSymbol(x.eff))).size, r.length);
});

test('replacement is rated against both neighbours', () => {
  const key = K('C'), prof = getGenre('pop.modern').profile;
  const vs = voiceSequence(['C', 'Am', 'G'].map(s => ({ chord: C(s), tex: 1 })));
  const r = suggestReplace({ key, profile: prof, sectionTex: 1, prev: C('C'), prevVoicing: vs[0], next: C('G'), nextVoicing: vs[2] });
  const top = r.slice(0, 5).map(x => analyze(x.eff, key).key);
  assert.ok(top.some(x => ['ii', 'IV', 'vi'].includes(x)), 'a predominant fits between I and V: ' + top);
});

// ---------------------------------------------------------------- modulations
test('platform lift = changed scale notes', () => {
  assert.equal(keyLift(K('C'), K('G')), 1);
  assert.equal(keyLift(K('C'), K('Cm')), 3);
  assert.equal(keyLift(K('C'), K('E')), 4);
  assert.equal(keyLift(K('C'), K('Am')), 0);
  assert.equal(targetKeys(K('C'))[0].key.tonic.l, 5, 'closest target is A minor (relative)');
});

test('modulation paths C → G, Ab, E, Am, Cm', () => {
  const lv = voiceSequence([{ chord: C('C'), tex: 1 }])[0];
  const get = (to, id) => modulationPaths({ from: K('C'), to: K(to), lastVoicing: lv }).find(p => p.id === id);
  // C → G: pivot Am (vi = ii), ii–V = Am7 D7.
  assert.deepEqual(names(get('G', 'pivot').bridge), ['Am', 'D7']);
  assert.deepEqual(names(get('G', 'iiV').bridge), ['Am7', 'D7']);
  assert.equal(get('G', 'mediant').available, false);
  // C → Ab (Larsen): ii–V = Bbm7 Eb7, mixture through Fm, chromatic mediant through Eb.
  assert.deepEqual(names(get('Ab', 'iiV').bridge), ['Bbm7', 'Eb7']);
  assert.deepEqual(names(get('Ab', 'mixture').bridge), ['Fm', 'Eb7']);
  assert.deepEqual(names(get('Ab', 'mediant').bridge), ['Eb']);
  assert.equal(get('Ab', 'pivot').available, false);
  // C → E: mediant C → A → E; dominant B7.
  assert.deepEqual(names(get('E', 'mediant').bridge), ['A']);
  assert.deepEqual(names(get('E', 'dominant').bridge), ['B7']);
  // C → Am: relative, pivot through Dm, dominant E7.
  assert.deepEqual(names(get('Am', 'dominant').bridge), ['E7']);
  assert.equal(get('Am', 'pivot').available, true);
  // C → Cm: parallel, mixture through Fm then G7; ii–V Dø7 G7.
  assert.deepEqual(names(get('Cm', 'mixture').bridge), ['Fm', 'G7']);
  assert.deepEqual(names(get('Cm', 'iiV').bridge), ['Dø7', 'G7']);
  // Common tone holds the top note C over Fm into A♭.
  assert.equal(get('Ab', 'commonTone').reason.params.note, 'C');
});

test('applying a modulation: new key, bridge at the end of the section before, seam audition', () => {
  const s = demoSong(); // intro, verse, verse 2, pre-chorus, chorus, bridge
  const lv = voiceSong(s)[3].last;
  const path = modulationPaths({ from: s.sections[3].key, to: K('Cm'), lastVoicing: lv }).find(p => p.id === 'iiV');
  const seam = seamPreview(s, 4, K('Cm'), path);
  assert.ok(seam.some(e => e.isBridge) && seam.some(e => e.isNew));
  assert.equal(applyModulation(s, 4, K('Cm'), path), 4);
  assert.equal(keyName(s.sections[4].key), 'Cm');
  assert.equal(chordSymbol(s.sections[4].chords[0], undefined, { ascii: true }), 'Ab', 'chorus F → Ab (degree kept)');
  const pre = s.sections[3].chords;
  assert.deepEqual(names(pre.slice(-2)), ['Dø7', 'G7']);
  const beats = pre.reduce((a, c) => a + c.beats, 0);
  assert.equal(beats, 16, 'pre-chorus keeps its length (4+4+4+2+2)');
  assert.equal(sectionExits(s, 3).at(-1).state, 'question');
  // From a repeated section: its last pass is split off and only that copy gets the bridge; removing it merges back.
  const r = { ...emptySong(), sections: [makeSection('verse', K('C'), ['C', 'Am', 'F', 'G'].map(C), { repeats: 2 }), makeSection('chorus', K('C'), ['F', 'G', 'C'].map(C))] };
  const p2 = modulationPaths({ from: K('C'), to: K('D'), lastVoicing: voiceSong(r)[0].last }).find(p => p.available && p.bridge.length);
  const ni = applyModulation(r, 1, K('D'), p2);
  assert.equal(ni, 2);
  assert.deepEqual(r.sections.map(x => x.repeats), [1, 1, 1]);
  assert.ok(!r.sections[0].chords.some(c => c.role === 'bridge') && r.sections[1].chords.some(c => c.role === 'bridge'));
  assert.equal(clearBridge(r, 2), 1);
  assert.deepEqual(r.sections.map(x => x.repeats), [2, 1]);
  // C → Am (relative) moves home, keeps chords.
  const s2 = demoSong();
  applyModulation(s2, 1, K('C'), { id: 'direct', bridge: [] });
  assert.equal(chordSymbol(s2.sections[1].chords[0], undefined, { ascii: true }), 'Am');
});

// ---------------------------------------------------------------- state
test('state round-trips through JSON', () => {
  const s = demoSong();
  const back = fromJSON(toJSON(s));
  assert.deepEqual(back.sections.map(x => x.chords.length), s.sections.map(x => x.chords.length));
  assert.throws(() => fromJSON('{"format":"x"}'));
});

// ---------------------------------------------------------------- comparison with listener data
import { LAHDELMA_EEROLA_2016 } from '../web/engine/data/lahdelma-eerola-2016.js';

function spearman(a, b) {
  const rank = v => { const s = [...v].map((x, i) => [x, i]).sort((p, q) => p[0] - q[0]); const r = []; s.forEach(([, i], k) => { r[i] = k + 1; }); return r; };
  const ra = rank(a), rb = rank(b), n = a.length;
  const d2 = ra.reduce((s, r, i) => s + (r - rb[i]) ** 2, 0);
  return 1 - (6 * d2) / (n * (n * n - 1));
}

test('brightness ranking vs. Lahdelma & Eerola (2016) valence of single chords', () => {
  // Single chords without context: the key is taken as the chord's own root (C major), as in the study.
  const key = K('C');
  const rows = LAHDELMA_EEROLA_2016.map(r => ({ ...r, b: brightness(makeChord(parseNote('C'), r.q), key) }));
  const rho = spearman(rows.map(r => r.valence), rows.map(r => r.b));
  // Every chord with a major third is brighter than every chord with a minor third, as in the data.
  const maj = rows.filter(r => ['maj', 'maj9', '6', '9', '7s11'].includes(r.q)), min = rows.filter(r => ['m7', 'm9', 'min'].includes(r.q));
  const dataSplit = Math.min(...maj.filter(r => r.q !== '7s11').map(r => r.valence)) > Math.max(...min.map(r => r.valence));
  assert.ok(dataSplit);
  assert.ok(Math.min(...maj.map(r => r.b)) > Math.max(...min.map(r => r.b)));
  console.log('# spearman rho (brightness vs valence, 8 chord types) =', rho.toFixed(3),
    rows.map(r => `${r.type}:${r.b.toFixed(2)}/${r.valence}`).join(' '));
  assert.ok(rho > 0.5, 'rho = ' + rho);
});

test('in-key check follows spelling (Fm is not in A minor, E7 is)', async () => {
  const { inKey, makeKey } = await import('../web/engine/keys.js');
  const { parseChord } = await import('../web/engine/chords.js');
  const { parseNote } = await import('../web/engine/pitch.js');
  const am = makeKey(parseNote('A'), 'minor');
  assert.equal(inKey(parseChord('Fm'), am), false);
  assert.equal(inKey(parseChord('E7'), am), true);
  assert.equal(inKey(parseChord('G#dim'), am), true);
  assert.equal(inKey(parseChord('Abdim'), am), false);
});

test('example songs: every genre has its own progressions, whole bars and a chorus that closes on the tonic', () => {
  const root = c => pc(c.root);
  let seed = 0;
  for (const family of GENRE_FAMILIES) for (const { id } of family.subgenres) {
    const { mode, tempo } = getGenre(id).profile;
    assert.ok(styleOf(id), id + ' has progressions');
    for (let n = 0; n < 12; n++) {
      const song = genreDemo(id, seeded(seed++));
      assert.deepEqual([song.genre, song.tempo], [id, tempo]);
      assert.deepEqual(song.sections.map(x => x.kind), ['intro', 'verse', 'verse', 'prechorus', 'chorus', 'bridge']);
      for (const s of song.sections) {
        const beats = s.chords.reduce((sum, c) => sum + c.beats, 0);
        assert.equal(s.key.mode, mode);
        assert.ok(beats <= 64 && beats % 8 === 0, `${id} ${s.kind}: ${beats} beats`);
      }
      const [intro, verse1, verse2, lift, chorus] = song.sections.map(s => s.chords);
      assert.deepEqual(intro.slice(0, 2).map(root), verse1.slice(0, 2).map(root), id + ' intro announces the verse');
      assert.deepEqual(verse2.slice(0, -1).map(root), verse1.slice(0, -1).map(root), id + ' verses share their chords');
      assert.notEqual(root(verse2.at(-1)), root(lift[0]), id + ' moves into the pre-chorus');
      assert.equal(root(chorus.at(-1)), pc(song.sections[4].key.tonic), id + ' chorus closes on the tonic');
    }
  }
});

test('example songs: each section leads into the next', () => {
  const key = K('Am');
  assert.ok(seamFit(C('E'), C('Am'), key) > seamFit(C('E'), C('F'), key) && seamFit(C('E'), C('F'), key) > seamFit(C('E'), C('Dm'), key));
  for (const { subgenres } of GENRE_FAMILIES) for (const { id } of subgenres) {
    const seams = [], songs = new Set();
    for (let i = 0; i < 12; i++) {
      const { sections } = genreDemo(id, seeded(i * 7919));
      songs.add(sections.map(s => s.chords.map(c => chordSymbol(c)).join(' ')).join('|'));
      for (const [from, to] of [[3, 4], [5, 4]]) seams.push(seamFit(sections[from].chords.at(-1), sections[to].chords[0], sections[from].key));
    }
    assert.ok(seams.reduce((a, b) => a + b) / seams.length >= 0.8, `${id}: ${seams.map(s => s.toFixed(1))}`);
    assert.ok(songs.size >= 5, `${id}: only ${songs.size} different songs in 12`);
  }
});

test('example songs: the progressions are spelled in the key', () => {
  const spell = (id, key, text) => parsePhrase(text, K(key), getGenre(id).profile.beatsPerChord).map(c => chordSymbol(c, c.q, { ascii: true }) + ':' + c.beats).join(' ');
  assert.equal(spell('film.games', 'F', 'ii bVI bVII I'), 'Gm:4 Db:4 Eb:4 F:4');
  assert.equal(spell('film.suspense', 'Cm', 'iv #vii°7 i'), 'Fm:8 B°7:8 Cm:8');
  assert.equal(spell('jazz.blues', 'F', 'I7:16 V7'), 'F7:16 C7:4');
});

// ---------------------------------------------------------------- scoring in context
test('Pop in A minor: after E7 the tonic comes first and borrowed chords stay rare (every texture)', async () => {
  const { getGenre } = await import('../web/engine/genres.js');
  const { effectiveChord } = await import('../web/engine/keys.js');
  const key = K('Am'), prof = getGenre('pop.modern').profile;
  for (const tex of [0, 1, 2]) {
    const prev = C('E7');
    const pv = voiceSequence([{ chord: effectiveChord(prev, key, tex), tex }])[0];
    const r = suggest({ key, profile: prof, sectionTex: tex, prev, prevVoicing: pv });
    assert.equal(r[0].chord.root.l, 5, `tex ${tex}: first is ${r[0].chord.root.l}`);   // A
    assert.ok(r[0].reason.key === 'reason.resolves');
    assert.ok(r.filter(x => x.analysis.kind !== 'diatonic').length <= 1, `tex ${tex}: ` + r.map(x => x.analysis.kind).join());
  }
});

test('genre degree weights follow the relative key in the other mode (Pop: Am weighs as vi)', async () => {
  const { getGenre } = await import('../web/engine/genres.js');
  const { degreeWeight } = await import('../web/engine/suggest.js');
  const p = getGenre('pop.modern').profile, am = K('Am');
  assert.equal(degreeWeight(C('Am'), am, p), p.degree.vi);
  assert.equal(degreeWeight(C('F'), am, p), p.degree.IV);
  assert.equal(degreeWeight(C('E7'), am, p), p.degree.V);
  assert.equal(degreeWeight(C('A'), am, p), 1, 'borrowed A major gets no I weight');
  assert.equal(degreeWeight(C('D'), am, p), 1, 'borrowed D major gets no IV weight');
  assert.equal(degreeWeight(C('Asus4'), am, p), p.degree.vi, 'Asus4 stands in for the tonic Am');
});

test('pool: inversions with a walking bass (Am → C/G → F), V/V and vii°7 in minor', async () => {
  const { getGenre } = await import('../web/engine/genres.js');
  const { candidatePool } = await import('../web/engine/suggest.js');
  const am = K('Am');
  const names = candidatePool(am).map(c => chordSymbol(c));
  for (const n of ['C/G', 'G/B', 'E/G♯', 'Am/G', 'B7', 'G♯°7', 'Fm']) assert.ok(names.includes(n), n);
  for (const n of ['C/E', 'G/B', 'F/A', 'D/F♯', 'Am/G']) assert.ok(candidatePool(K('C')).map(c => chordSymbol(c)).includes(n), n);
  const vs = voiceSequence([C('Am'), C('F')].map(chord => ({ chord, tex: 0 })));
  const r = suggest({ key: am, profile: getGenre('pop.ballad').profile, sectionTex: 0, prev: C('Am'), prevVoicing: vs[0], next: C('F'), nextVoicing: vs[1] });
  assert.ok(r.slice(0, 3).some(x => chordSymbol(x.chord) === 'C/G'), r.map(x => chordSymbol(x.chord)).join());
  assert.ok(r.filter(x => x.chord.bass).length <= 1, 'at most one inversion among the suggestions');
});

test('tension zero point is the tonic in the same texture (Am7 at "warm" lies on the floor)', async () => {
  const { effectiveChord } = await import('../web/engine/keys.js');
  for (const [k, tonic] of [[K('Am'), 'Am'], [K('C'), 'C']]) for (const tex of [0, 1, 2]) {
    assert.equal(tension(effectiveChord(C(tonic), k, tex), k), 0, `${tonic} tex ${tex}`);
  }
  const am = K('Am'), t = (s, tex) => tension(effectiveChord(C(s), am, tex), am);
  // The texture's 7th does not make Cmaj7 / Dm7 much tenser than C / Dm.
  assert.ok(Math.abs(t('C', 1) - t('C', 0)) < 0.1 && Math.abs(t('Dm', 1) - t('Dm', 0)) < 0.1);
  // Suspensions still lean toward the tonic inside a rich texture.
  assert.ok(t('Asus2', 2) > 0.3);
  assert.ok(t('E', 1) > 0.6, 'the dominant stays high');
});

test('brightness: the dominant of A minor is not its brightest chord; tonics anchor the scale', () => {
  const am = K('Am'), c = K('C'), z = (s, k) => brightnessToZ(brightness(C(s), k), k);
  for (const s of ['G', 'E']) assert.ok(z('E7', am) < z(s, am), `E7 below ${s}`);
  assert.ok(z('E7', am) < 0.72, 'E7 not at the bright end');
  assert.ok(z('G7', c) < z('C', c) && z('G7', c) > z('Am', c), 'dominant 7th between major and minor (valence data)');
  // There is no tritone term, so a dominant seventh is not among the dark chords.
  assert.ok(z('G7', c) >= 0.47 && z('G7', c) > z('Csus2', c), 'G7 in C in the calm middle, above Csus2');
  assert.ok(Math.abs(z('C', c) - 0.62) < 1e-9 && Math.abs(z('Am', am) - 0.38) < 1e-9);
  assert.ok(Math.abs(z('Asus2', am) - 0.5) < 0.15, 'Asus2 in A minor in the middle, not at the bright end');
});

test('phrase position: no ping-pong, the tonic on bar 1, tension on bar 4', async () => {
  const { getGenre } = await import('../web/engine/genres.js');
  const { scoreCandidates } = await import('../web/engine/suggest.js');
  const key = K('C'), prof = getGenre('pop.modern').profile;
  const vs = voiceSequence([C('C'), C('F')].map(chord => ({ chord, tex: 0 })));
  const rank = (ctx, s) => scoreCandidates(ctx).findIndex(r => chordSymbol(r.chord) === s);
  const base = { key, profile: prof, sectionTex: 0, prev: C('F'), prevVoicing: vs[1] };
  assert.ok(rank({ ...base, prev2: C('C') }, 'C') > rank(base, 'C'), 'C → F → C is pushed down');
  const at = start => scoreCandidates({ ...base, position: { start, beats: 4, total: 32 } });
  const sc = (list, s) => list.find(r => chordSymbol(r.chord) === s).score;
  assert.ok(sc(at(12), 'G') > sc(at(4), 'G') * 0.98 && at(12).find(r => chordSymbol(r.chord) === 'G').phrase === 'halfCadence');
  assert.ok(at(0).find(r => chordSymbol(r.chord) === 'C').phrase === 'sectionStart');
});

// ---------------------------------------------------------------- variety
/** Context for a suggestion after `prevs` (and before `next`), voiced in the section's texture. */
function ctxOf(genre, keyS, prevs, next = null, tex = 1) {
  const key = K(keyS), profile = getGenre(genre).profile;
  const seq = [...prevs, ...(next ? [next] : [])].map(s => ({ chord: effectiveChord(C(s), key, tex), tex }));
  const vs = voiceSequence(seq);
  return { key, profile, sectionTex: tex, prev: C(prevs.at(-1)), prevVoicing: vs[prevs.length - 1],
    prev2: prevs.length > 1 ? C(prevs.at(-2)) : null, next: next ? C(next) : null, nextVoicing: next ? vs[prevs.length] : null,
    position: { start: prevs.length * 4, beats: 4, total: next ? 32 : undefined } };
}
const syms = list => list.map(r => chordSymbol(r.eff));

test('suggestions: one per root, none on the previous chord\'s root, no same-root slash before the next chord', () => {
  for (const [g, k, prevs, next] of [['pop.modern', 'Am', ['Am', 'F', 'E7'], null], ['pop.modern', 'Am', ['Am', 'F', 'E7'], 'Am'], ['pop.modern', 'C', ['F', 'C'], null]]) {
    const ctx = ctxOf(g, k, prevs, next);
    const list = next ? suggestReplace(ctx, { count: 5 }) : suggest(ctx);
    const roots = list.map(r => pc(r.eff.root));
    assert.equal(new Set(roots).size, roots.length, `distinct roots: ${syms(list)}`);
    assert.ok(!roots.includes(pc(ctx.prev.root)), `no variant of ${prevs.at(-1)}: ${syms(list)}`);
    if (next) assert.ok(!list.some(r => r.chord.bass && pc(r.eff.root) === pc(ctx.next.root)), `no Am7/G before Am7: ${syms(list)}`);
  }
});

test('suggestions point different ways and keep conservative genres in the key', () => {
  const list = suggest(ctxOf('pop.modern', 'C', ['F', 'C'], null, 0));
  assert.equal(list[0].slot, 'natural');
  assert.ok(new Set(list.map(r => r.slot)).size >= 3, `${list.map(r => r.slot)}`);
  assert.ok(suggest(ctxOf('pop.modern', 'Am', ['Am', 'F', 'E7'])).every(r => r.analysis.kind === 'diatonic' || r.score >= 0.5), 'Pop after E7: no weak borrowed fillers');
  // I → V → I is a cadence, not ping-pong.
  assert.equal(syms(suggest(ctxOf('pop.modern', 'C', ['C', 'G'], null, 0)))[0], 'C');
});

test('genre vocabulary: jazz ii → V and the tritone substitute, gospel passing diminished', () => {
  assert.equal(syms(suggest(ctxOf('jazz.standards', 'C', ['C', 'Dm'])))[0], 'G7');
  assert.ok(syms(suggestReplace(ctxOf('jazz.standards', 'C', ['C', 'Dm'], 'C'), { count: 5 })).includes('D♭7'));
  assert.ok(syms(suggestReplace(ctxOf('rnb.gospel', 'C', ['C', 'F'], 'C/G'), { count: 5 })).includes('F♯°7'));
  assert.ok(!syms(suggest(ctxOf('pop.modern', 'C', ['C', 'Dm'], null, 0))).some(n => n.includes('°7') || n === 'D♭7'), 'not in pop');
});

test('dramatic: the key\'s own tritone or a diminished chord, not any tritone', () => {
  assert.ok(isDramatic(C('E7'), K('Am')) && isDramatic(C('G7'), K('C')));
  assert.ok(!isDramatic(C('G7'), K('Am')), 'G7 in A minor leans to C, not against the key');
  assert.ok(isDramatic(C('Bdim'), K('C')) || tension(C('Bdim'), K('C')) < 0.62);
});

// ---------------------------------------------------------------- genre idioms and functions
const ctxH = (g, k, prevs, next = null, tex = 0) => ({ ...ctxOf(g, k, prevs, next, tex), history: prevs.map(C) });
const top = (g, k, prevs, next, tex) => suggest(ctxH(g, k, prevs, next, tex), { count: 5 });
const topSyms = (...a) => top(...a).map(r => chordSymbol(r.eff));

test('idioms: roman numerals read in the key (secondary, slash, flat degrees, relative mode)', () => {
  const s = (r, k) => chordSymbol(parseRoman(r, K(k)));
  assert.deepEqual(['ii7', 'V7/ii', 'bVII7', '#iv°7', 'iiø7', 'I/3', 'V/5'].map(r => s(r, 'C')), ['Dm7', 'A7', 'B♭7', 'F♯°7', 'Dø7', 'C/E', 'G/D']);
  assert.deepEqual(['i', 'VII', 'VI', 'V'].map(r => s(r, 'Am')), ['Am', 'G', 'F', 'E']);
});

test('genre poles: each genre\'s classic move reaches 1st–2nd place and is named', () => {
  const firstTwo = (g, k, prevs, tex) => top(g, k, prevs, null, tex).slice(0, 2);
  for (const [g, k, prevs, want, tex] of [
    ['pop.modern', 'C', ['C', 'G', 'Am'], 'F', 0],          // the four-chord loop
    ['film.trailer', 'Am', ['Am', 'G', 'F'], 'E', 0],       // the Andalusian cadence
    ['jazz.standards', 'C', ['Dm7'], 'G7', 1],              // ii–V
    ['rnb.neosoul', 'C', ['Fm7'], 'B♭7', 1],                // the backdoor
    ['rock.indie', 'C', ['C', 'B♭'], 'F', 0],               // ♭VII–IV–I
  ]) {
    const two = firstTwo(g, k, prevs, tex);
    const hit = two.find(r => chordSymbol(r.eff) === want);
    assert.ok(hit, `${g} ${prevs.join(' ')} → ${want} in top 2: ${two.map(r => chordSymbol(r.eff))}`);
    assert.equal(hit.reason.key, 'reason.idiom', `${g}: named as a genre move`);
  }
});

test('every genre has typical progressions, all readable in both modes', () => {
  for (const { id } of GENRE_FAMILIES.flatMap(f => f.subgenres)) {
    const { idioms, vocab } = getGenre(id).profile;
    assert.ok(idioms.length >= 4, `${id}: ${idioms.length}`);
    assert.ok(idioms.some(x => x.mode === getGenre(id).profile.mode || !x.strictMode), id + ': one at least for its own mode');
    for (const idiom of idioms) for (const numeral of idiom.seq) assert.ok(parseRoman(numeral, K(idiom.mode === 'minor' ? 'Am' : 'C')), `${idiom.id}: ${numeral}`);
    for (const [mode, key] of [['major', 'C'], ['minor', 'Am']]) for (const numeral of vocab[mode]) assert.ok(parseRoman(numeral, K(key)), `${id}: ${numeral}`);
  }
});

test('genre moves outside the poles: suggested among the first three and named', () => {
  for (const [g, k, prevs, want, name, tex] of [
    ['rnb.gospel', 'C', ['F', 'F#dim7'], 'C/G', 'the gospel walk-up', 0],
    ['rnb.gospel', 'C', ['C', 'C7', 'F'], 'Fm7', 'the gospel turn', 0],
    ['rnb.funk', 'Am', ['Am7', 'D7', 'Am7'], 'D7', 'the dorian vamp', 1],
    ['afrolatin.bossa', 'C', ['Cmaj7', 'D7', 'Dm7'], 'D♭7', 'the bossa opening', 1],
    ['afrolatin.salsa', 'Am', ['Am', 'Dm'], 'E7', 'the montuno loop', 1],
    ['afrolatin.afrobeats', 'C', ['C', 'F', 'C/G'], 'G7', 'the mbube loop', 0],
    ['hiphop.trap', 'Am', ['Am', 'F', 'Dm'], 'E', 'the dark minor loop', 0],
    ['edm.bigroom', 'Am', ['Am', 'F', 'C'], 'G', 'the four-chord loop', 0],
    ['classical.baroque', 'C', ['Dm', 'C/G'], 'G', 'the cadential six-four', 0],
    ['classical.baroque', 'Am', ['Am', 'Dm', 'G'], 'C', 'the circle of fifths', 0],
  ]) {
    const three = top(g, k, prevs, null, tex).slice(0, 3), hit = three.find(r => chordSymbol(r.eff) === want);
    assert.ok(hit, `${g} ${prevs.join(' ')} → ${want} in top 3: ${three.map(r => chordSymbol(r.eff))}`);
    assert.equal(hit.idiom?.idiom.name, name, g);
  }
});

test('genre poles: hypnotic genres drop the dominant, the same chords lead elsewhere in each genre', () => {
  const hyp = topSyms('techno.afterlife', 'Am', ['Am', 'G', 'F'], null, 0);
  assert.ok(!hyp.some(s => /^E(7)?$|°/.test(s)), 'techno: no V or diminished after Am G F: ' + hyp);
  assert.ok(topSyms('pop.modern', 'Am', ['Am', 'G', 'F'], null, 0).includes('E'), 'pop keeps the V');
  const firsts = new Set(['pop.modern', 'rnb.neosoul', 'jazz.standards', 'film.trailer', 'techno.afterlife', 'rock.indie']
    .map(g => topSyms(g, 'Am', ['Am', 'G', 'F'], null, 1).slice(0, 2).join()));
  assert.ok(firsts.size >= 5, 'the six poles give different first choices: ' + [...firsts].join(' / '));
});

test('suggestions: sound over count, out of key only with a high score, at least three', () => {
  for (const [g, k, prevs, tex] of [['jazz.standards', 'C', ['Dm7'], 1], ['pop.modern', 'C', ['C', 'G', 'Am'], 0], ['film.trailer', 'Am', ['Am'], 0]]) {
    const list = top(g, k, prevs, null, tex);
    const usual = list.filter(r => r.slot !== 'twist');
    assert.ok(usual.length >= 3 && usual.length <= 5, `${g}: ${list.length}`);
    for (const r of usual) if (r.analysis.kind !== 'diatonic') assert.ok(r.score >= (r.slot === 'bold' ? 0.45 : 0.6) || r.idiom, `${g}: weak out-of-key ${chordSymbol(r.chord)} ${r.score.toFixed(2)}`);
  }
});

test('the recordings cover the keyboard, and loops have a way in', () => {
  for (const [id, layers] of [['piano', 2], ['warm-keys', 1]]) {
    const file = readFileSync(new URL(`../web/sounds/${SOUNDS[id].file}`, import.meta.url));
    const { rate, keys } = readPack(file.buffer.slice(file.byteOffset, file.byteOffset + file.length));
    assert.equal(rate, 44100);
    assert.deepEqual(keys.map(k => k.note), Array.from({ length: 30 }, (_, i) => 21 + 3 * i));
    for (const k of keys) {
      const recordings = [k.loud, k.soft].filter(Boolean);
      assert.equal(recordings.length, layers);
      for (const r of recordings) {
        assert.equal(new TextDecoder().decode(r.ogg.slice(0, 4)), 'OggS', `${id} ${k.note}`);
        if (id === 'warm-keys') assert.ok(r.loop[0] > 256 && r.loop[1] - r.loop[0] >= 3 * rate && r.loop[1] === r.frames - 256, `${id} ${k.note}`);
      }
    }
  }
  assert.deepEqual([0.2, 0.35, 0.6, 1].map(loudShare), [0, 0, 1, 1]);
});

test('the numeral of a suggestion goes with its name, texture included', () => {
  const key = parseKey('Am');
  const label = (k, s, tex = 1) => scoreCandidates({ key: parseKey(k), sectionTex: tex }).find(r => chordSymbol(r.chord) === s).analysis.label;
  for (const [s, plain, warm] of [['E', 'V', 'V7'], ['B♭', '♭II', '♭IImaj7'], ['Dm', 'iv', 'iv7'], ['Am', 'i', 'i7'], ['G', 'VII', 'VIIadd9'], ['B7', 'V7/V', 'V7/V'], ['G♯°7', 'vii°7', 'vii°7']]) {
    assert.equal(label('Am', s, 0), plain, s);
    assert.equal(label('Am', s), warm, s);
  }
  // The same numeral as on the stage once the chord is there.
  for (const r of suggest({ key, sectionTex: 2, profile: getGenre('pop.modern').profile })) assert.equal(r.analysis.label, analyze(r.eff, key).label);
  // In every key and texture, all the way down the list.
  for (const m of MODES) for (const k of keysOfMode(m)) for (const sectionTex of [0, 1, 2])
    for (const r of scoreCandidates({ key: k, sectionTex })) assert.equal(r.analysis.label, analyze(r.eff, k).label, `${keyName(k)} ${chordSymbol(r.eff)}`);
  // Its ninth must not hide where a secondary dominant leads.
  assert.equal(label('A', 'B/D♯'), 'V⁶/V');
});

test('in minor, dominants know that they lead to iv and to the major V', () => {
  const key = K('Am');
  assert.deepEqual(['A7', 'A', 'B7', 'E7', 'D7'].map(c => analyze(C(c), key).label), ['V7/iv', 'I', 'V7/V', 'V7', 'IV7']);
  assert.equal(chordSymbol(passingTarget(C('D#dim7'), key)), 'E');
  assert.equal(analyze(C('B7'), makeKey(parseNote('A'), 'dorian')).label, 'V7/v');   // no leading tone in the modes
  assert.deepEqual([[C('Edim7'), makeKey(parseNote('G'), 'mixolydian')], [C('C/Bb'), K('C')], [C('Db7'), K('F#')]].map(([c, k]) => analyze(c, k).label), ['vii°7/♭VII', 'V⁴₂/IV', '♭♭VI7']);
  // Hypnotic styles, where dominants hardly pull, may prefer the softer Em.
  const ids = GENRE_FAMILIES.flatMap(f => f.subgenres.map(g => g.id)).filter(id => (getGenre(id).profile.dominantPull ?? 1) >= 1);
  assert.ok(ids.length > 30);
  for (const [prev, goal, wrong] of [['B7', 'E', 'Em'], ['D#dim7', 'E', 'Em']]) for (const id of ids) {
    const history = [C('Am'), C(prev)], all = scoreCandidates({ key, sectionTex: 0, profile: getGenre(id).profile, prev: history[1], history });
    const at = (...names) => all.findIndex(r => names.includes(chordSymbol(r.chord)));
    assert.ok(at(goal, goal + '7') < at(wrong), `${id}: ${goal} before ${wrong} after ${prev}`);
  }
});

test('changing between major and minor leaves the chords that fit, and nothing lands outside the key', () => {
  const refit = (list, a, b) => list.split(' ').map(c => chordSymbol(remapMode(C(c), K(a), K(b)), undefined, { ascii: true })).join(' ');
  assert.equal(refit('G G/B G7/B Csus4 Csus2 Gsus4 G7sus4 Fsus2 Bdim', 'C', 'Cm'), 'G G/B G7/B Csus4 Csus2 Gsus4 G7sus4 Fsus2 B°');
  assert.equal(refit('C Am F Em/G G9 G9/B C6 Bm7b5', 'C', 'Cm'), 'Cm Ab Fm Eb/G G7♭9 G7♭9/B Cm7 B°7');
  assert.equal(refit('G7 Csus4 G7sus4 Cm Eb6', 'Cm', 'C'), 'G7 Csus4 G7sus4 C Em7');
  for (const [a, b] of [['C', 'Cm'], ['Cm', 'C']]) for (const q of Object.keys(QUALITIES)) for (const root of scale(K(a))) for (const bass of [null, ...scale(K(a))]) {
    const ch = makeChord(root, q, { bass }), to = remapMode(ch, K(a), K(b));
    if (inKey(ch, K(a))) assert.ok(inKey(to, K(b)), `${chordSymbol(ch)} → ${chordSymbol(to)}`);
  }
});

test('taking a key change back loses no chord, whatever was done around its bridge', () => {
  const start = (list, repeats = 1) => {
    const song = demoSong(); song.sections = song.sections.slice(0, 2);
    for (const s of song.sections) Object.assign(s, { key: K('C'), repeats, arrival: null, chords: list.split(' ').map(x => { const [c, beats] = x.split(':'); return { ...C(c), beats: +(beats ?? 4) }; }) });
    return song;
  };
  const apply = song => applyModulation(song, 1, K('D'), pathsInto(song, 1, K('D')).find(p => p.id === 'iiV'));
  const show = s => s.chords.map(c => chordSymbol(c, undefined, { ascii: true }) + ':' + c.beats).join(' ');
  const was = 'C:4 Am:4 F:4 G:4';
  for (const [edit, want] of [
    [() => {}, was],
    [s => moveChord(s, 3, 0), was],
    [s => moveChord(s, 4, 0), was],
    [s => copyChord(s, 3, 1), 'C:4 Em7:2 Am:4 F:4 G:4'],
    [s => s.chords.splice(4, 0, C('F#7')), 'C:4 Am:4 F:4 F#7:4 G:4'],
    [s => s.chords.push(C('Dm')), was + ' Dm:4'],
    [s => replaceChord(s, 'body', 3, C('Bm')), was]]) {
    const song = start(was); apply(song);
    assert.equal(show(song.sections[0]), 'C:4 Am:4 F:4 Em7:2 A7:2');
    edit(song.sections[0]); removeModulation(song, 1);
    assert.equal(show(song.sections[0]), want);
  }
  // No section plays more often than a file can say.
  const often = start(was, 4), at = apply(often);
  often.sections[0].repeats = 4; removeModulation(often, at);
  assert.deepEqual(often.sections.map(s => s.repeats), [4, 1, 4]);
  assert.deepEqual(fromJSON(toJSON(often)).sections.map(s => s.repeats), [4, 1, 4]);
  // Fewer beats than chords: the last ones lead in.
  const short = start('F/E:4 F:1'); apply(short);
  assert.equal(show(short.sections[0]), 'F/E:4 A7:1');
});

test('keys written with sharps and flats are as close as they sound', () => {
  const offered = (a, b) => modulationPaths({ from: K(a), to: K(b) }).filter(p => p.available).map(p => p.id + p.bridge.length).join();
  assert.equal(offered('F#', 'Db'), offered('C', 'G'));
  assert.equal(offered('E', 'Ab'), offered('C', 'E'));
  // The reason names chords in the spelling of the key, whichever was asked for first.
  const loop = getGenre('pop.modern').profile.idioms.find(i => i.loop), spelled = k => idiomChords(loop, K(k)).map(c => chordSymbol(c, undefined, { ascii: true })).join(' ');
  assert.equal(spelled('Ebm'), 'Gb Db Ebm Cb');
  assert.equal(spelled('D#m'), 'F# C# D#m B');
  assert.deepEqual(['Db', 'G#m'].map(k => keyName(keyMoods(K(k))[2].key)), ['C♯m', 'A♭']);
});

test('one chord from outside the key ends the list, except where it would only disturb', () => {
  const outside = r => !r.turn && ['borrowed', 'secondary'].includes(r.analysis.kind);
  const last = (g, k, prevs) => top(g, k, prevs, null, 0).at(-1);
  for (const [k, prevs, want] of [['C', ['C', 'F'], 'B♭'], ['C', ['C', 'Am'], 'Fm'], ['C', ['C', 'G', 'Am'], 'A♭'], ['Am', ['Am', 'F'], 'D']]) {
    const r = last('pop.modern', k, prevs);
    assert.equal(chordSymbol(r.eff), want, prevs.join(' '));
    assert.equal(r.slot, 'twist');
    assert.equal(r.tag, 'tag.twist');
  }
  for (const f of GENRE_FAMILIES) for (const g of f.subgenres) for (const [k, prevs] of [['C', ['C', 'F']], ['C', ['C', 'Am']], ['Am', ['Am', 'F', 'C']]]) {
    const list = top(g.id, k, prevs, null, 1), odd = list.filter(r => r.slot === 'twist');
    assert.ok(odd.length <= 1 && (!odd.length || (odd[0] === list.at(-1) && list.filter(outside).length === 1)), `${g.id} ${prevs}: ${syms(list)}`);
  }
  for (const g of ['techno.hypnotic', 'techno.psytrance', 'house.deep']) assert.ok(top(g, 'Am', ['Am', 'F'], null, 0).every(r => r.slot !== 'twist'), g);
  // What counts is the chord as it sounds: G is G7 in a warm texture, but not in a simple one.
  assert.equal(top('pop.ballad', 'C', ['C', 'G'], null, 0).at(-1).slot, 'twist');
  assert.ok(top('pop.ballad', 'C', ['C', 'G'], null, 1).every(r => r.slot !== 'twist'));
  // C7 beside C, both as the four-chord loop, is no twist.
  for (const g of ['pop.ballad', 'pop.jpop', 'retro.synthpop']) for (const tex of [1, 2]) {
    const list = top(g, 'Am', ['Am', 'F'], null, tex), odd = list.find(r => r.slot === 'twist');
    if (odd) assert.ok(odd.tag === 'tag.twist' && !list.some(r => r !== odd && r.idiom && odd.idiom && pc(r.eff.root) === pc(odd.eff.root)), `${g}: ${syms(list)}`);
  }
  for (const prev of ['G7', 'Gsus4', 'E7', 'Bdim']) assert.ok(top('pop.modern', 'C', ['C', prev], null, 0).every(r => r.slot !== 'twist'), 'after ' + prev + ' the answer is awaited');
});

test('tonic: C7 in C is V7/IV, not a tonic (it must not "land on the tonic" or close a phrase); Am7 in A minor is', async () => {
  const { isTonic } = await import('../web/engine/keys.js');
  assert.equal(isTonic(C('C7'), K('C')), false);
  assert.equal(isTonic(C('Caug'), K('C')), false);
  assert.equal(isTonic(C('Cmaj7'), K('C')), true);
  assert.equal(isTonic(C('Am7'), K('Am')), true);
  const ctx = ctxH('rnb.gospel', 'C', ['Fmaj7', 'G7'], null, 1);
  const c7 = suggestReplace(ctx, { count: 40 }).find(r => chordSymbol(r.eff) === 'C7');
  if (c7) assert.notEqual(c7.reason.key, 'reason.resolves', 'C7 after G7 does not resolve it');
});

test('idioms: a pattern of 4+ chords is named only when 2 chords before follow it', () => {
  const list = top('film.trailer', 'Am', ['Am', 'G', 'F'], 'Am', 0);
  const g = list.find(r => chordSymbol(r.eff) === 'G');
  assert.ok(!g || !g.idiom, 'G after Am G F is not "the rising minor cadence (Am–F–G–Am)"');
  const e = list.find(r => chordSymbol(r.eff) === 'E');
  assert.ok(e?.idiom, 'E still continues the Andalusian cadence (Am G F matches)');
});

test('reasons: a chord is called borrowed only when the parallel key really has it', () => {
  const profile = getGenre('pop.modern').profile;
  const reasonOf = (key, name) => suggestReplace({ key: K(key), profile, sectionTex: 0, prev: null, next: null, history: [] }, { count: 200 })
    .find(r => chordSymbol(r.chord, r.chord.q, { ascii: true }) === name)?.reason.key;
  assert.equal(reasonOf('Am', 'Bb'), 'reason.chromatic');
  assert.equal(reasonOf('C', 'Ab'), 'reason.borrowedFromMinor');
});

// ---------------------------------------------------------------- playing patterns
const AM = { bass: 45, upper: [57, 60, 64] };   // A · A C E
const played = (id, at, offset, swing) => playChord(getPattern(id), AM, at, offset, swing);
const brief = notes => notes.map(n => `${n.note}@${+n.start.toFixed(3)}+${+n.beats.toFixed(3)}`).join(' ');

test('pattern library: every entry is complete and playable', () => {
  assert.equal(new Set(PATTERNS.map(p => p.id)).size, PATTERNS.length, 'ids are unique');
  for (const p of PATTERNS) {
    assert.ok(PATTERN_KINDS.includes(p.kind) && PATTERN_GROUPS.some(g => g.id === p.group && g.kind === p.kind), p.id);
    assert.equal(patternProblem(p), null, p.id);
    for (const tag of p.fits) assert.ok(GENRE_FAMILIES.some(f => f.id === tag || f.subgenres.some(s => s.id === tag)), `${p.id}: ${tag}`);
  }
  for (const kind of PATTERN_KINDS) assert.ok(new Set(PATTERNS.filter(p => p.kind === kind).map(busyLevel)).size >= 2, kind);
});

test('pattern lists: 10 to 15 for every genre, its own first, every kind present', () => {
  for (const f of GENRE_FAMILIES) for (const { id } of f.subgenres) {
    const list = patternsFor(id);
    assert.ok(list.length >= 10 && list.length <= 15, `${id}: ${list.length}`);
    assert.equal(new Set(list.map(p => p.kind)).size, 4, id);
    const exact = list.map(p => p.fits.includes(id));
    assert.ok(exact.lastIndexOf(true) < exact.filter(Boolean).length, id + ': exact matches come first');
  }
});

test('pattern lists: the user\'s own patterns have their own places after the built-in ones', () => {
  const own = Array.from({ length: 40 }, (_, i) => ({ ...getPattern('arp-up'), id: 'own-' + i, own: true, fits: i < 30 ? ['pop.modern'] : ['jazz'] }));
  const plain = patternsFor('pop.modern'), list = patternsFor('pop.modern', [...own, ...PATTERNS]);
  assert.deepEqual(list.slice(0, plain.length), plain);
  assert.equal(list.length, plain.length + 10);
});

test('pattern filters: group, length and every word of the search', () => {
  const ids = filter => filterPatterns(PATTERNS, filter).map(p => p.id);
  assert.ok(ids({ length: 'long' }).length && ids({ length: 'long' }).every(id => getPattern(id).bars >= 4));
  assert.deepEqual(ids({ search: 'ballad BREATHING' }), ['hands-breathing']);
  assert.ok(ids({ search: 'ghost' }).includes('pulse-ghosts'));
  assert.ok(ids({ group: 'jazz' }).every(id => getPattern(id).group === 'jazz'));
  assert.equal(ids({}).length, PATTERNS.length);
});

test('patterns: voices, not pitches', () => {
  assert.equal(brief(played('held', { start: 8, beats: 4 })), '45@8+4 57@8+4 60@8+4 64@8+4');
  assert.equal(brief(played('arp-up', { start: 0, beats: 2 })), '45@0+2 57@0+0.5 60@0.5+0.5 64@1+0.5 69@1.5+0.5');
  assert.equal(brief(played('held-bass', { start: 0, beats: 4 }).filter(n => n.note < 57)), '45@0+2 52@2+2');
  assert.equal(hitsPerBar(getPattern('arp-up')), 8);
});

test('patterns: the rhythm follows the bar when a chord starts in the middle of it', () => {
  assert.equal(brief(played('held-bass', { start: 2, beats: 2 }, 2).filter(n => n.note < 57)), '52@2+2');
  assert.equal(brief(played('pulse-quarters', { start: 2, beats: 2 }, 2).filter(n => n.note <= 45)), '45@2+2', 'the held bass is struck again');
  for (const p of PATTERNS) for (const beats of [1, 2, 3, 4, 8]) for (const offset of [0, 1, 2, 3]) {
    for (const n of playChord(p, AM, { start: 10, beats }, offset, 1)) assert.ok(n.start >= 10 - 1e-9 && n.start + n.beats <= 10 + beats + 1e-9 && n.beats >= 0.02, p.id);
  }
});

test('patterns: swing moves the off-beat eighths', () => {
  const starts = swing => played('arp-up', { start: 0, beats: 1 }, 0, swing).filter(n => n.note > 45).map(n => +n.start.toFixed(3));
  assert.deepEqual([starts(0), starts(1)], [[0, 0.5], [0, 0.667]]);
});

test('compiled song: sections keep their range whatever the pattern', () => {
  const song = demoSong();
  const plain = compileSequence(song);
  song.sections[1].pattern = 'arp-updown';
  song.sections[1].repeats = 2;
  const c = compileSequence(song);
  assert.equal(c.sections[1].beats, plain.sections[1].beats * 2);
  assert.ok(c.notes.length > plain.notes.length);
  assert.ok(c.notes.every((n, i) => !i || n[0] >= c.notes[i - 1][0]), 'sorted');
  assert.equal(fromJSON(toJSON(song)).sections[1].pattern, 'arp-updown');
});

const custom = (events, more = {}) => ({ id: 'test', name: 'Test', kind: 'arp', fits: [], bars: 1, events, ...more });
const notesFor = (events, { at = { start: 0, beats: 4 }, offset = 0, swing = 0, voicing = AM, context = null, ...more } = {}) => playChord(custom(events, more), voicing, at, offset, swing, context);

test('pattern events: free timing and a velocity of their own; very short notes survive', () => {
  const notes = notesFor([['a', 1, 0.02, 0.05, 0.35], ['a', 2, 0.07, 0.04, 0.98], ['a', 3, 1, 0.03, 0.7]]);
  assert.deepEqual(notes.map(n => [n.note, n.start, +n.beats.toFixed(3), n.velocity]), [[57, 0.02, 0.05, 0.35], [60, 0.07, 0.04, 0.98]], 'only the note under 0.04 beat is dropped');
});

test('pattern voices: numbers from 10 up, and nothing above 96 or below 28', () => {
  const high = notesFor([['a', 10, 0, 1, 0.7], ['a', 12, 1, 1, 0.7], ['a', 13, 2, 1, 0.7]], { voicing: { bass: 60, upper: [72, 76, 79] } });
  assert.deepEqual(high.map(n => n.note), [96, 91, 96], '108, 115 and 120 come down by octaves');
  const low = notesFor([['b', '-8', 0, 1, 0.7], ['b', '5', 1, 1, 0.7], ['b', '8', 2, 1, 0.7], ['b', '-5', 3, 1, 0.7]], { voicing: { bass: 36, upper: [60, 64, 67] } });
  assert.deepEqual(low.map(n => n.note), [36, 43, 48, 31]);
  const diminished = notesFor([['b', '5', 0, 1, 0.7], ['b', '-5', 1, 1, 0.7]], { voicing: { bass: 47, upper: [59, 62, 65] } });
  assert.deepEqual(diminished.map(n => n.note), [47, 47], 'without a perfect fifth the bass stays on its note');
});

test('chord scale: the key, corrected by the chord', () => {
  const NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
  const on = (chord, key) => chordScale(C(chord), K(key)).map(s => NAMES[(s + pc(C(chord).root)) % 12]).join(' ');
  assert.equal(on('Dm7', 'C'), 'D E F G A B C');
  assert.equal(on('D7', 'C'), 'D E Gb G A B C', 'secondary dominant');
  assert.equal(on('Fm', 'C'), 'F G Ab Bb C D Eb', 'borrowed from C minor');
  assert.equal(on('E7', 'Am'), 'E F Ab A B C D', 'harmonic minor on V');
  assert.equal(on('D', 'Am'), 'D E Gb G A B C', 'Dorian IV');
  for (const key of allKeys()) for (const q of Object.keys(QUALITIES)) for (const root of ['C', 'C#', 'Db', 'E', 'F#', 'Gb', 'G', 'Ab', 'Bb', 'B']) {
    const steps = chordScale(makeChord(parseNote(root), q), key);
    assert.ok(steps[0] === 0 && steps[6] < 12 && steps.every((s, i) => !i || s > steps[i - 1]), `${keyName(key)} ${root}${q}: ${steps}`);
    for (const tone of QUALITIES[q].tones) assert.ok(steps.includes(tone.semis % 12), `${root}${q} keeps its notes`);
  }
});

test('scale steps in a pattern: signed, across octaves, with a fallback', () => {
  const steps = [['s', 0, 0, 1, 0.7], ['s', 2, 1, 1, 0.7], ['s', 7, 2, 1, 0.7], ['s', -1, 3, 1, 0.7]];
  assert.deepEqual(notesFor(steps, { voicing: { bass: 50, upper: [62, 66, 69] }, context: { chord: C('D7'), key: K('C') } }).map(n => n.note), [62, 66, 74, 60]);
  assert.deepEqual(notesFor(steps).map(n => n.note), [57, 60, 69, 55], 'no context: A minor is read from the voicing');
});

test('chord changes: early notes go to the next chord, tails do not stutter', () => {
  const early = [['a', 1, 3.97, 1, 0.7]], two = { bars: 2 };
  assert.equal(notesFor(early, two).length, 0);
  assert.deepEqual(notesFor(early, { ...two, at: { start: 4, beats: 4 }, offset: 4 }).map(n => [n.start, n.note]), [[4, 57]]);
  assert.equal(notesFor([['c', 'x', 3, 1.1, 0.7]], { ...two, at: { start: 4, beats: 4 }, offset: 4 }).length, 0, 'a short overlap is not struck again');
  assert.equal(notesFor([['c', 'x', 0, 8, 0.7]], { ...two, at: { start: 4, beats: 4 }, offset: 4 }).length, 3, 'a held chord is');
});

test('chord changes: exactly one chord plays a note on the border, however short', () => {
  for (const swing of [0, 0.5, 1]) for (let start = 3.9; start < 4; start += 0.005) for (const beats of [0.04, 0.06, 0.08, 0.09, 0.12, 0.25]) {
    const events = [['a', 1, start, beats, 0.7]], two = { bars: 2, swing };
    const count = notesFor(events, two).length + notesFor(events, { ...two, at: { start: 4, beats: 4 }, offset: 4 }).length;
    assert.equal(count, 1, `${start.toFixed(3)} + ${beats}, swing ${swing}`);
  }
});

test('an early downbeat at the end of the pattern is also played at the start of the section', () => {
  const early = [['c', 'x', 3.96, 1, 0.7]];
  const starts = offset => [...new Set(notesFor(early, { at: { start: offset, beats: 4 }, offset }).map(n => n.start))];
  assert.deepEqual([starts(0), starts(4)], [[0], [4]]);
  assert.equal(notesFor([['b', 'x', 3, 3, 0.7]]).length, 1, 'other notes of the cycle before do not ring in');
});

test('the same pitch never sounds twice at once', () => {
  const notes = notesFor([['c', 'x', 0, 4, 0.5], ['a', 1, 0, 1, 0.9], ['a', 2, 2, 1, 0.8]]);
  assert.deepEqual(notes.map(n => [n.note, n.start, n.beats, n.velocity]), [[57, 0, 4, 0.9], [60, 0, 2, 0.5], [64, 0, 4, 0.5], [60, 2, 1, 0.8]]);
});

test('pattern length: half a bar repeats, 8 bars run on across chords', () => {
  const half = playChord(getPattern('pulse-heartbeat'), AM, { start: 0, beats: 4 }).filter(n => n.bass);
  assert.deepEqual(half.map(n => n.start), [0, 2]);
  assert.equal(hitsPerBar(getPattern('pulse-heartbeat')), 4);
  const bar = n => [['a', 1, n * 4, 1, 0.7]], long = { bars: 8, events: Array.from({ length: 8 }, (_, n) => bar(n)[0]).slice(6) };
  assert.equal(notesFor(long.events, { bars: 8, at: { start: 0, beats: 24 } }).length, 0);
  assert.deepEqual(notesFor(long.events, { bars: 8, at: { start: 24, beats: 4 }, offset: 24 }).map(n => n.start), [24]);
});

test('density counts a rolled chord as one hit', () => {
  const rolled = custom([['b', 'x', 0, 4, 0.7], ['a', 1, 0.04, 3, 0.6], ['a', 2, 0.08, 3, 0.6], ['a', 3, 0.11, 3, 0.6], ['a', 4, 2, 1, 0.6]]);
  assert.equal(hitsPerBar(rolled), 2);
  assert.equal(hitsPerBar(getPattern('held-rolled')), 1);
  assert.equal(hitsPerBar(getPattern('arp-sixteen')), 16);
});

test('swing: the section decides, else the pattern; triplets stay as they are', () => {
  assert.equal(swingOf({ pattern: 'hands-comp', swing: null }), 1);
  assert.equal(swingOf({ pattern: 'hands-comp', swing: 0 }), 0);
  assert.equal(swingOf({ pattern: 'arp-up', swing: null }), 0);
  assert.ok(isTriplet(getPattern('arp-triplet')) && !isTriplet(getPattern('arp-up')));
  const starts = swing => played('arp-triplet', { start: 0, beats: 4 }, 0, swing).map(n => n.start);
  assert.deepEqual(starts(1), starts(0));
  const at = (places, more) => isTriplet(custom(places.map(p => ['a', 1, p, 0.2, 0.7]), more));
  assert.ok(at([0, 0.67, 1, 1.66]), 'a shuffle written out is not swung again');
  assert.ok(!at([0, 0.29, 0.5, 0.71]), 'sixteenths played loosely');
  assert.ok(!at([0, 0.33, 0.5, 0.83]), 'swung sixteenths');
  assert.ok(!at([0, 0.33, 0.67], { defaultSwing: 0.5 }), 'the pattern asks for swing itself');
  const old = JSON.parse(toJSON(demoSong()));
  old.version = 1; old.sections.forEach(s => { s.swing = 0; });
  assert.equal(fromJSON(old).sections[0].swing, null, 'older songs had 0 without anyone choosing it');
});

test('playing from the middle of a section keeps the place in a long pattern', () => {
  const song = demoSong();
  song.sections[1].pattern = 'hands-breathing';
  const whole = notesOf(song, timeline(song, { sectionIdx: 1 }).events), later = notesOf(song, timeline(song, { sectionIdx: 1, startIdx: 2 }).events);
  assert.deepEqual(later.slice(0, 6).map(n => [n.start, n.note]), whole.filter(n => n.start >= 8).slice(0, 6).map(n => [n.start - 8, n.note]));
});

test('a chord can have a pattern of its own; the beat goes on from the section', () => {
  const song = demoSong(), s = song.sections[1];
  s.pattern = 'pulse-quarters';
  const before = compileSequence(song).notes;
  s.chords[1].pattern = 'arp-up';
  const after = compileSequence(song).notes, from = compileSequence(song).sections[1].start + 4;
  const inChord = n => n[0] >= from && n[0] < from + 4, rest = list => list.filter(n => !inChord(n));
  assert.deepEqual(rest(after), rest(before), 'the other chords stay');
  assert.equal(new Set(after.filter(inChord).map(n => n[0])).size, 8, 'eighths in this one');
  replaceChord(s, 'body', 1, C('Em'));
  assert.equal(s.chords[1].pattern, 'arp-up', 'kept when the chord is replaced');
  assert.equal(fromJSON(toJSON(song)).sections[1].chords[1].pattern, 'arp-up', 'and saved');
  setSectionKey(s, K('Bm'));
  assert.equal(s.chords[1].pattern, 'arp-up', 'and kept in another key');
});

test('transposing the song: every section by the same interval, a new mode for those in the old one', () => {
  const keys = (from, to) => {
    const song = demoSong();
    song.sections.forEach((s, i) => { s.key = K(from[i % from.length]); });
    transposeSections(song, K(from[0]), K(to));
    return song.sections.slice(0, from.length).map(s => keyName(s.key, { ascii: true }));
  };
  assert.deepEqual(keys(['C', 'G'], 'D'), ['D', 'A']);
  assert.deepEqual(keys(['C', 'F', 'Am'], 'Cm'), ['Cm', 'Fm', 'Am']);
  assert.deepEqual(keys(['C', 'G'], 'Am'), ['Am', 'Em']);
});

test('position within a pass, also when playback starts in the middle', () => {
  const song = demoSong(), { events } = timeline(song, { sectionIdx: 1, startIdx: 4 });
  assert.equal(events[0].startBeat, 0);
  assert.equal(beatInPass(song, events[0]), 16);
});

// ---------------------------------------------------------------- modes
const mode = (tonic, m) => makeKey(parseNote(tonic), m);

test('modes: from bright to dark each lowers one note, and all are spelled with few accidentals', () => {
  for (let i = 1; i < MODES.length; i++) {
    const change = MODE_STEPS[MODES[i]].map((s, d) => s - MODE_STEPS[MODES[i - 1]][d]).filter(Boolean);
    assert.deepEqual(change, [-1], MODES[i]);
  }
  assert.deepEqual(scale(mode('Bb', 'dorian')).map(n => noteName(n, { ascii: true })), ['Bb', 'C', 'Db', 'Eb', 'F', 'G', 'Ab']);
  for (const m of MODES) {
    assert.equal(new Set(keysOfMode(m).map(k => pc(k.tonic))).size, 12);
    for (const k of keysOfMode(m)) { assert.ok(Math.abs(signature(k)) <= 6, keyName(k)); assert.deepEqual(keyFromId(keyId(k)), k); }
  }
  assert.equal(keyFromId('C:<b>'), null);
  assert.equal(keyName(relativeMajor(mode('A', 'dorian'))), 'G');
});

test('modes: numerals as musicians write them', () => {
  const roman = (tonic, m) => [0, 1, 2, 3, 4, 5, 6].map(d => analyze(diatonicChord(mode(tonic, m), d), mode(tonic, m)).key).join(' ');
  assert.equal(roman('C', 'lydian'), 'I II iii #iv° V vi vii');
  assert.equal(roman('C', 'mixolydian'), 'I ii iii° IV v vi bVII');
  assert.equal(roman('A', 'dorian'), 'i ii III IV v #vi° VII');
  assert.equal(roman('A', 'phrygian'), 'i bII III iv v° VI vii');
  assert.equal(chordSymbol(parseRoman('bVII', mode('D', 'mixolydian'))), 'C');
});

test('modes: the tonic rests, with the seventh its scale gives it', () => {
  for (const m of MODES) for (const k of keysOfMode(m)) assert.equal(tension(diatonicChord(k, 0), k), 0, keyName(k));
  assert.ok(isTonic(C('C7'), mode('C', 'mixolydian')) && !isTonic(C('C7'), K('C')) && !isTonic(C('C7'), mode('C', 'lydian')));
});

test('modes: a new scale changes only the chords it has to', () => {
  const refit = (list, from, to) => list.split(' ').map(c => chordSymbol(remapMode(C(c), from, to), undefined, { ascii: true })).join(' ');
  assert.equal(refit('C Am7 F G7 Cmaj7 Fm', K('C'), mode('C', 'mixolydian')), 'C Am7 F Gm7 C7 Fm');
  assert.equal(refit('Am Dm7 F E7 G', K('Am'), mode('A', 'dorian')), 'Am D7 D E7 G');
  assert.equal(refit('Am D G', mode('A', 'dorian'), K('Am')), 'Am Dm G');
  const song = demoSong(), section = song.sections[0];
  const before = section.chords.map(c => chordSymbol(c));
  for (const k of relatedModes(section.key)) { setSectionKey(section, k); assert.deepEqual(section.chords.map(c => chordSymbol(c)), before, keyName(k)); }
});

test('modes: in every genre the chord that makes the mode is suggested after the tonic', () => {
  for (const { subgenres } of GENRE_FAMILIES) for (const { id } of subgenres) for (const [tonic, m] of [['C', 'lydian'], ['C', 'mixolydian'], ['A', 'dorian'], ['A', 'phrygian']]) {
    const key = mode(tonic, m), prev = diatonicChord(key, 0);
    const list = suggest({ key, profile: getGenre(id).profile, sectionTex: 1, prev, history: [prev], position: { start: 4, beats: 4 } });
    assert.ok(list.some(r => pc(r.chord.root) === pc(colourChord(key).root)), `${id} ${keyName(key)}: ${list.map(r => chordSymbol(r.eff))}`);
    assert.ok(list.filter(r => inKey(r.chord, key)).length >= list.length - 2, `${id} ${keyName(key)} stays in its scale: ${list.map(r => chordSymbol(r.eff))}`);
  }
});

test('modes: chords from plain major and minor are borrowed, and a passing scale follows them', () => {
  assert.equal(keyName(borrowedFrom(C('F'), mode('A', 'dorian'))), 'Am');
  assert.equal(analyze(C('E7'), mode('A', 'dorian')).kind, 'borrowed');
  assert.deepEqual(chordScale(C('F'), mode('A', 'dorian')), [0, 2, 4, 6, 7, 9, 11]);
  assert.deepEqual(chordScale(C('D'), mode('A', 'dorian')), [0, 2, 4, 5, 7, 9, 10]);
});

test('a modulation is taken back exactly, whatever was tried in between', () => {
  const plain = song => song.sections.map(s => [keyName(s.key), s.repeats, s.arrival, s.chords.map(c => [chordSymbol(c), c.beats, c.role])]);
  const into = (song, si, key) => applyModulation(song, si, key, smoothPath(song, si, key));
  for (const repeats of [1, 3]) {
    const song = demoSong(), was = plain(song);
    song.sections[3].repeats = repeats; const kept = plain(song);
    let si = 4;
    for (const mood of [...keyMoods(song.sections[3].key), ...keyMoods(song.sections[3].key)].filter(m => m.id !== 'same')) {
      si = into(song, si, mood.key);
      assert.ok(keysEqual(song.sections[si].key, mood.key) && bridgeInto(song, si).length, mood.id);
      assert.equal(song.sections[si].kind, 'chorus');
      assert.equal(si, repeats > 1 ? 5 : 4);
    }
    assert.equal(entryOf(song, si - 1), 3); assert.equal(nextEntry(song, 3), si);
    assert.equal(removeModulation(song, si), 4);
    assert.deepEqual(plain(song), kept);
    if (repeats === 1) assert.deepEqual(kept, was);
  }
  // A section that had a key of its own gets that one back, not the key of the section before.
  const own = demoSong(); plainKey(own, 4, K('C')); const before = plain(own);
  into(own, 4, K('Fm')); removeModulation(own, 4);
  assert.deepEqual(plain(own), before);
  // A chord changed since then stays, in the old key; a length changed since then stays too.
  const edited = demoSong(); into(edited, 4, K('Bm'));
  edited.sections[4].chords[1].beats = 2; removeModulation(edited, 4);
  assert.deepEqual(edited.sections[4].chords.map(c => chordSymbol(c)), demoSong().sections[4].chords.map(c => chordSymbol(c)));
  assert.equal(edited.sections[4].chords[1].beats, 2);
  assert.deepEqual(plain(fromJSON(toJSON(own))), plain(own));
});

test('the way out of a section follows its new key', () => {
  const iiV = song => pathsInto(song, 5, K('C')).find(p => p.id === 'iiV');
  const song = demoSong();
  applyModulation(song, 5, K('C'), iiV(song));   // chorus → bridge
  applyModulation(song, 4, K('Bm'), smoothPath(song, 4, K('Bm')));   // pre-chorus → chorus
  const out = bridgeInto(song, 5);
  assert.ok(out.length && keysEqual(song.sections[5].key, K('C')));
  const again = demoSong();
  applyModulation(again, 4, K('Bm'), smoothPath(again, 4, K('Bm')));
  applyModulation(again, 5, K('C'), iiV(again));
  assert.deepEqual(song.sections[4].chords.map(c => chordSymbol(c)), again.sections[4].chords.map(c => chordSymbol(c)));
  plainKey(song, 4, K('C'));
  assert.ok(!bridgeInto(song, 5).length && !song.sections[5].arrival, 'the same key needs no way there');
  // Nothing to put a bridge into.
  const empty = demoSong(); empty.sections[3].chords = [];
  assert.equal(smoothPath(empty, 4, K('Bm')), null);
  applyModulation(empty, 4, K('Bm'), { id: 'direct', bridge: [] });
  assert.equal(empty.sections[3].chords.length, 0);
  // Moving the whole song and taking the modulation back gives the moved song.
  const moved = demoSong(), plainMoved = demoSong();
  applyModulation(moved, 4, K('Bm'), smoothPath(moved, 4, K('Bm')));
  transposeSections(moved, K('Am'), K('Cm')); transposeSections(plainMoved, K('Am'), K('Cm'));
  removeModulation(moved, 4);
  assert.deepEqual(moved.sections.map(s => s.chords.map(c => chordSymbol(c))), plainMoved.sections.map(s => s.chords.map(c => chordSymbol(c))));
});

test('what the transition window offers', () => {
  const names = from => keyMoods(K(from)).map(m => m.id + ' ' + keyName(m.key));
  assert.deepEqual(names('Am'), ['same Am', 'lift Bm', 'brighter A', 'surprise Fm']);
  assert.deepEqual(names('C'), ['same C', 'lift D', 'darker Cm', 'surprise A♭']);
});

test('modes: saved, read, transposed and modulated like any other key', () => {
  const song = demoSong();
  song.sections.forEach(s => { s.key = mode('A', 'dorian'); });
  assert.equal(fromJSON(toJSON(song)).sections[0].key.mode, 'dorian');
  transposeSections(song, mode('A', 'dorian'), mode('C', 'dorian'));
  assert.ok(song.sections.every(s => keyName(s.key) === 'C Dorian'));
  for (const from of [...MODES.map(m => keyOn(0, m))]) for (const to of [...allKeys(), ...MODES.map(m => keyOn(5, m))])
    for (const path of modulationPaths({ from, to, lastVoicing: voiceSequence([{ chord: diatonicChord(from, 0), tex: 1 }])[0] }))
      assert.ok(Number.isFinite(path.score) && path.bridge.every(c => c.root), `${keyName(from)} → ${keyName(to)} ${path.id}`);
});

test('song files: nothing unexpected gets through', () => {
  const file = change => { const o = JSON.parse(toJSON(demoSong())); change(o); return o; };
  const script = '"><img src=x onerror=alert(1)>';
  const cleaned = fromJSON(file(o => {
    o.ui = { themeColors: { velvet: { crimson: script, amber: '#ffcc00' } } };
    o.tempo = -5; o.genre = script; o.sections[0].repeats = 1e9; o.sections[0].id = script; o.sections[0].kind = script; o.sections[0].pattern = script;
    o.sections[0].chords[0].beats = -3; o.sections[0].chords[0].id = script; o.sections[0].chords[1].beats = 1e9; o.sections[0].surprise = script;
  }));
  assert.ok(!JSON.stringify(cleaned).includes('onerror'));
  assert.deepEqual(cleaned.ui.themeColors, { velvet: { amber: '#ffcc00' } });
  assert.deepEqual([cleaned.tempo, cleaned.sections[0].repeats, cleaned.sections[0].chords[0].beats, cleaned.sections[0].chords[1].beats], [20, 4, 1, 16]);
  compileSequence(cleaned);
  for (const change of [o => { o.sections = []; }, o => { o.sections[0].chords[0].q = 'constructor'; }, o => { o.sections[0].chords[0].root.l = 9; }, o => { o.sections[0].key.mode = 'x'; },
    o => { o.sections[0].chords = null; }, o => { o.sections[0].chords[0].root.a = 1e9; }]) assert.throws(() => fromJSON(file(change)));
  assert.throws(() => fromJSON('null'));
  const song = demoSong();
  song.sections[1].name = 'My <b>verse</b>';
  applyModulation(song, 2, K('Cm'), { id: 'iiV', bridge: [C('Dm7b5'), C('G7')] });
  assert.deepEqual(fromJSON(toJSON(song)).sections.map(s => [s.name, s.arrival, s.bridgeReplaced?.length, s.chords.map(c => [c.root, c.q, c.role, c.beats])]),
    song.sections.map(s => [s.name, s.arrival, s.bridgeReplaced?.length, s.chords.map(c => [c.root, c.q, c.role, c.beats])]), 'a modulation survives');
});

// Last: it adds to the library that the tests above check.
test('user patterns: good ones join the library, bad ones are named and skipped', () => {
  const good = { id: 'my-riff', name: 'My riff', kind: 'arp', group: 'my-group', bars: 4, fits: ['jazz.modal'], events: [['a', 11, 0, 0.5, 0.4], ['s', -2, 15.5, 1, 0.9]] };
  const before = PATTERNS.length;
  const { added, problems } = addUserPatterns([
    { name: 'a.json', text: JSON.stringify({ groups: [{ id: 'my-group', kind: 'arp', name: 'Mine' }], patterns: [good, { ...good, id: 'held' }, { ...good, id: 'no"quotes' }, { ...good, id: 'x1', events: [['a', 0, 0, 1, 0.5]] }, { ...good, id: 'x2', bars: 3 }, null, { ...good, id: 'x3', bars: 1, events: undefined, lines: { a: '0... 1... 2... 3...' } }, { ...good, id: 'x4', bars: 1, events: undefined, lines: { c: 'X... ?... x... x...' } }] }) },
    { name: 'b.json', text: JSON.stringify([{ id: 'my-grid', name: 'Grid', kind: 'pulse', lines: { c: 'X... x... X... x...' } }]) },
    { name: 'c.json', text: '{ oops' },
  ]);
  assert.equal(added, 2);
  assert.equal(PATTERNS.length, before + 2);
  assert.equal(problems.length, 8, problems.join(' | '));
  assert.ok(getPattern('my-riff').own && patternsFor('jazz.modal').some(p => p.id === 'my-riff'));
  assert.deepEqual(filterPatterns(PATTERNS, { search: 'mine riff' }).map(p => p.id), ['my-riff']);
  assert.equal(playChord(getPattern('my-grid'), AM, { start: 0, beats: 4 }).length, 12);
});

// ---------------------------------------------------------------- moves on one root, leading diminished, lines
/** Suggestions after `prevs` with everything the plugin passes on, the voicings included. */
function after(genre, keyS, prevs, tex = 0) {
  const ctx = ctxH(genre, keyS, prevs, null, tex), key = K(keyS);
  return suggest({ ...ctx, voicings: voiceSequence(prevs.map(s => ({ chord: effectiveChord(C(s), key, tex), tex }))) });
}
const namesAfter = (...a) => after(...a).map(r => chordSymbol(r.chord, r.chord.q, { ascii: true }));

test('a chromatic inner line: every next chord is among the suggestions', () => {
  const song = ['F#', 'A#m', 'A#dim', 'B', 'Bm', 'C#sus4', 'C#7', 'F#'].map(s => chordSymbol(C(s), undefined, { ascii: true }));
  for (const genre of ['pop.modern', 'pop.ballad']) for (let i = 1; i < song.length; i++) {
    const names = namesAfter(genre, 'F#', song.slice(0, i));
    const want = song[i] === 'C#7' ? ['C#', 'C#7'] : [song[i]];   // one suggestion per root: the dominant with or without its 7th
    assert.ok(want.some(w => names.includes(w)), `${genre} ${song.slice(0, i).join(' ')} → ${song[i]}: ${names}`);
  }
  assert.equal(namesAfter('pop.modern', 'F#', ['F#', 'A#m', 'A#°'])[0], 'B', 'the leading diminished chord resolves first');
  const line = after('pop.modern', 'F#', ['F#', 'A#m']).find(r => r.chord.q === 'dim');
  assert.equal(line.reason.key, 'reason.line');
  assert.equal(line.reason.params.line, 'F♯–E♯–E');
  const goal = after('pop.modern', 'F#', ['F#', 'A#m', 'A#dim'])[0];
  assert.equal(goal.reason.key, 'reason.arrivesLine');
  assert.equal(goal.reason.params.line, 'F♯–E♯–E–D♯');
});

test('chromatic line: one moving finger comes before other lines, the notes are named without a history too', () => {
  const v = (...upper) => ({ bass: 40, upper, notes: [40, ...upper] });
  // Both 73–72–71 and 72–71–70 end here; only in the second does nothing else move.
  assert.deepEqual(chromaticLine(v(71, 70), [v(73, 72), v(72, 71)]), { notes: [72, 71, 70], held: true });
  assert.equal(chromaticLine(v(60, 64), [v(60, 65), v(60, 65)]), null);
  const { history, ...ctx } = ctxH('pop.modern', 'F#', ['F#', 'A#m'], null, 0);
  const voicings = voiceSequence(['F#', 'A#m'].map(s => ({ chord: C(s), tex: 0 })));
  assert.equal(suggest({ ...ctx, voicings }).find(r => r.chord.q === 'dim').reason.params.line, 'F♯–E♯–E');
});

test('the same root: a new goal is a move, a shade is not', () => {
  const key = K('C'), turns = (a, b, k = key) => turnsOnRoot(C(a), C(b), k);
  for (const [a, b] of [['Gsus4', 'G'], ['Gsus4', 'G7'], ['F', 'Fm'], ['Em', 'Edim'], ['C', 'C7'], ['Am', 'A7'], ['Em', 'E7']]) assert.ok(turns(a, b), `${a} → ${b}`);
  for (const [a, b] of [['C', 'Csus4'], ['C', 'C/E'], ['C', 'Cadd9'], ['G', 'G7'], ['E7', 'E7sus4'], ['Fm', 'F'], ['Csus2', 'C']]) assert.ok(!turns(a, b), `${a} → ${b}`);
  assert.ok(turns('Em', 'E', K('Am')), 'the minor v gains its leading tone');
  for (const { id } of GENRE_FAMILIES.flatMap(f => f.subgenres)) for (const prevs of [['F', 'C'], ['Am', 'F'], ['C', 'Gsus4']]) {
    const list = after(id, 'C', prevs), root = pc(C(prevs[1]).root);
    assert.ok(list.filter(r => pc(r.chord.root) === root).length <= 1, `${id} ${prevs}`);
    for (const r of list) if (pc(r.chord.root) === root && !r.genreMove) assert.ok(r.turn, `${id} ${prevs} → ${chordSymbol(r.chord)}`);
  }
});

test('C7 after F → C: not in radio pop, but where the genre likes secondary dominants', () => {
  for (const tex of [0, 1, 2]) assert.ok(!after('pop.modern', 'C', ['F', 'C'], tex).some(r => pc(r.chord.root) === 0), `tex ${tex}`);
  for (const id of ['rnb.gospel', 'jazz.standards', 'pop.ballad']) assert.ok(namesAfter(id, 'C', ['F', 'C'], 1).includes('C7'), `${id}: ${namesAfter(id, 'C', ['F', 'C'], 1)}`);
});

test('the same notes under another name are not a move: Gsus4 → C, not Csus2', () => {
  for (const { id } of GENRE_FAMILIES.flatMap(f => f.subgenres)) assert.ok(!namesAfter(id, 'C', ['C', 'F', 'Gsus4']).includes('Csus2'), id);
});

test('diminished: a leading chord becomes °7 in a richer texture, the key\'s own becomes ø7', () => {
  const q = (s, k, tex) => effectiveChord(C(s), K(k), tex).q;
  for (const tex of [1, 2]) {
    assert.equal(q('A#dim', 'F#', tex), 'dim7');
    assert.equal(q('C#dim', 'C', tex), 'dim7');
    assert.equal(q('Bdim', 'C', tex), 'm7b5');
    assert.equal(q('Bdim', 'Am', tex), 'm7b5');
  }
  assert.equal(q('A#dim', 'F#', 0), 'dim');
  assert.equal(chordSymbol(passingTarget(C('Edim'), K('C'))), 'F');
  assert.equal(passingTarget(C('Bdim'), K('C')), null);
  assert.equal(analyze(C('Edim'), K('C')).label, 'vii°/IV');
});

test('tension: a suspended dominant hangs between the tonic and the dominant', () => {
  const t = (s, k = 'C') => tension(C(s), K(k));
  assert.ok(t('Gsus4') > t('Am') && t('Gsus4') < t('G'), t('Gsus4'));
  assert.ok(t('Gsus4', 'Am') < t('G', 'Am'));
  assert.ok(t('Gsus2') < 0.3, 'a sus2 rests');
});

// ---------------------------------------------------------------- MIDI keyboard
import { slotIn, SPLIT, MODIFIERS, zoneOf, modifierOf, leftChord, snapNote, applyModifier, flipName, sectionKeys, compileKeyboard, triadOf, writtenChord } from '../web/engine/keyboard.js';

const keyboardRow = (key, p, opts) => {
  const section = makeSection('verse', K(key), [], { texture: 1 });
  return sectionKeys(section, {}, opts)[p].variants.map(v => v.chord ? chordSymbol(v.chord, v.chord.q, { ascii: true }) : null);
};

test('keyboard zones: left below middle C, seven white modifier keys from it, black ones mute', () => {
  assert.equal(SPLIT, 60);
  assert.equal(zoneOf(59), 'left');
  assert.equal(zoneOf(36), 'left');
  assert.deepEqual([60, 62, 64, 65, 67, 69, 71].map(n => modifierOf(n)), [0, 1, 2, 3, 4, 5, 6]);
  assert.deepEqual([61, 63, 66, 68, 70].map(n => zoneOf(n)), ['mute', 'mute', 'mute', 'mute', 'mute']);
  assert.equal(modifierOf(72), 0, 'the next octave repeats the modifiers');
  assert.equal(modifierOf(59), -1);
  assert.equal(modifierOf(53, 48), 3, 'a split point elsewhere moves the modifiers with it');
  assert.deepEqual([55, 57, 59, 60, 62, 64, 65, 67].map(n => modifierOf(n, 55)), [0, 1, 2, 3, 4, 5, 6, 0], 'counted in white keys, from any key');
  assert.equal(modifierOf(56, 55), -1);
});

test('left hand: the key is the root; the kind of chord comes from the key, the minor dominant is major', () => {
  const am = K('Am');
  assert.deepEqual([9, 5, 0, 7, 2, 4, 11].map(p => chordSymbol(leftChord(am, p).chord, undefined, { ascii: true })), ['Am', 'F', 'C', 'G', 'Dm', 'E', 'Bdim'.replace('dim', '°')]);
  assert.equal(chordSymbol(leftChord(K('C'), 7).chord), 'G');
});

test('stay in key: the five other keys give way to the scale note below, never to a chord outside the key', () => {
  const am = K('Am');
  for (const p of [1, 3, 6, 8, 10]) {
    const { chord, snapped, from } = leftChord(am, p);
    assert.ok(snapped && from === p - 1, 'key ' + p);
    assert.ok(inKey(chord, am) || chordSymbol(chord) === 'E', chordSymbol(chord));
  }
  assert.equal(snapNote(K('C'), 61), 60);
  assert.equal(snapNote(K('Am'), 68), 68, 'the leading tone of minor is in the key');
  assert.equal(snapNote(K('Am'), 70), 69);
});

test('all twelve keys: borrowed and passing chords on the five others', () => {
  const name = (k, p) => chordSymbol(leftChord(K(k), p, { inKeyOnly: false }).chord, undefined, { ascii: true });
  assert.deepEqual([10, 8, 1, 3, 6].map(p => name('Am', p)), ['Bb', 'G#°7', 'C#°7', 'D#°7', 'F#ø7']);
  assert.deepEqual([1, 3, 6, 8, 10].map(p => name('C', p)), ['Db', 'Eb', 'F#°7', 'Ab', 'Bb']);
});

test('right hand: Base plus one change, in A minor with a warm texture', () => {
  assert.deepEqual(keyboardRow('Am', 5), ['Fmaj7', 'F', 'Fmaj9', 'Fsus2', 'Fmadd9', 'F7', 'Fmaj7/A']);
  assert.deepEqual(keyboardRow('Am', 9), ['Am7', 'Am', 'Am9', 'A7sus4', 'Aadd9', 'A7', 'Am7/C']);
  assert.equal(keyboardRow('Am', 4)[4], 'Em7', 'E7 → Em7');
  assert.equal(keyboardRow('Am', 11)[4], 'Bm7', 'Bm7b5 → Bm7');
  assert.equal(keyboardRow('C', 7)[5], 'G7♭9', 'a dominant gets more tension still');
});

test('Darker/Brighter: named by what it gives, grey on augmented and on sus over a diminished degree', () => {
  const am = K('Am');
  assert.equal(flipName(applyModifier(C('F'), 'flip', am)), 'darker');
  assert.equal(flipName(applyModifier(C('Am'), 'flip', am)), 'brighter');
  assert.equal(applyModifier(C('Caug'), 'flip', am), null);
  assert.equal(applyModifier(C('Bsus4'), 'flip', am), null);
  assert.equal(chordSymbol(applyModifier(C('Dsus4'), 'flip', am, 0)), 'D', 'Dm is the degree, so its sus turns major');
  assert.equal(flipName(null), 'flip');
});

test('modifiers on a chord of the stage keep it recognisable', () => {
  const c = K('C');
  assert.equal(chordSymbol(applyModifier(C('C/G'), 'bass', c, 0)), 'C', 'an inverted chord goes back to its root');
  assert.equal(chordSymbol(applyModifier(C('Am7'), 'simple', c, 1)), 'Am');
  assert.equal(triadOf('m7b5'), 'dim');
  assert.equal(triadOf('9sus4'), 'sus4');
  for (const m of MODIFIERS) assert.ok(applyModifier(C('G'), m, c) || m === 'flip', m);
});

test('a chord from the keyboard goes into the song sounding as it was played', () => {
  const section = makeSection('verse', K('Am'), [], { texture: 1 });
  for (const p of [0, 4, 5, 9, 11]) {
    for (const v of sectionKeys(section, {})[p].variants) {
      if (!v.chord) continue;
      const kept = writtenChord(v.chord, section);
      assert.equal(chordSymbol(effectiveChord(kept, section.key, section.texture)), chordSymbol(v.chord), v.modifier + ' on ' + p);
    }
  }
  assert.equal(writtenChord(sectionKeys(section, {})[5].variants[0].chord, section).tex, null, 'Base follows the section');
  assert.equal(writtenChord(sectionKeys(section, {})[5].variants[1].chord, section).tex, 0, 'Simple keeps its own texture');
});

/** A change of the song as the interface makes it (commit in web/ui/edits.js). */
function edit(song, change) {
  pinVoicings(song);
  const before = cloneSong(song);
  change();
  keepVoicings(song, before);
}
const songNotes = song => voiceSong(song).map(s => s.body.map(v => v.notes));

test('adding or changing a chord leaves the notes of the chords before it alone', () => {
  for (const tex of [0, 1, 2]) for (const last of ['Eb', 'D', 'Gm', 'Cm', 'F', 'Bb']) {
    const song = emptySong('pop.modern', K('Gm')), s = song.sections[0];
    s.texture = tex;
    edit(song, () => s.chords.push(C('Gm')));
    edit(song, () => s.chords.push(C('Dsus4')));
    const before = songNotes(song)[0];
    edit(song, () => s.chords.push(C(last)));
    assert.deepEqual(songNotes(song)[0].slice(0, 2), before, last);
  }
  for (const k of [0, 3, 7]) {
    const song = demoSong(), was = songNotes(song);
    edit(song, () => replaceChord(song.sections[2], 'body', k, C('Bb')));
    const now = songNotes(song);
    assert.deepEqual(now[2].slice(0, k), was[2].slice(0, k), 'before chord ' + k);
    assert.deepEqual(now.filter((_, i) => i !== 2), was.filter((_, i) => i !== 2), 'other sections');
  }
});

test('smoothing the voices: a section put together chord by chord sounds as if voiced at once', () => {
  let rough = 0;
  for (const tex of [0, 1, 2]) {
    const whole = demoSong(), built = cloneSong(whole), s = built.sections[4], chords = s.chords;
    whole.sections[4].texture = s.texture = tex; s.chords = [];
    for (const c of chords) edit(built, () => s.chords.push(c));
    const others = songNotes(built).filter((_, i) => i !== 4);
    rough += roughVoicings(built, 4);
    smoothVoicings(built, 4);
    assert.deepEqual(songNotes(built)[4], songNotes(whole)[4]);
    assert.deepEqual(songNotes(built).filter((_, i) => i !== 4), others, 'the other sections keep their notes');
    assert.equal(roughVoicings(built, 4), 0, 'nothing left to smooth');
  }
  assert.ok(rough > 0);
});

/** Moves the highest note of a chord that can go up as high as it can. */
function raise(song, si, idx) {
  const v = voiceSong(song)[si].body[idx], highest = k => notePlaces(song, si, idx, k).at(-1);
  const k = v.upper.findLastIndex((m, i) => highest(i) > m);
  arrangeChord(song, si, idx, { bass: v.bass, upper: [...v.upper.filter((_, i) => i !== k), highest(k)].sort((a, b) => a - b) });
  return songNotes(song)[si][idx];
}

test('a note moved by hand goes only where the chord stays the same chord', () => {
  let moves = 0;
  for (const tex of [0, 1, 2]) {
    const song = demoSong();
    for (const s of song.sections) s.texture = tex;
    voiceSong(song).forEach((sv, si) => sv.body.forEach((v, idx) => {
      const s = song.sections[si], e = effectiveChord(s.chords[idx], s.key, s.texture), tones = chordTones(e);
      v.upper.forEach((m, k) => {
        const places = notePlaces(song, si, idx, k);
        assert.ok(places.includes(m), 'its own place');
        moves += places.length - 1;
        for (const to of places.filter(x => x !== m)) {
          const up = [...v.upper.filter((_, i) => i !== k), to].sort((a, b) => a - b), has = new Set([v.bass, ...up].map(n => n % 12));
          assert.ok(tones.some(n => pc(n) === to % 12), 'a tone of ' + chordSymbol(e));
          assert.equal(new Set(up).size, up.length);
          assert.ok(v.notes.every(n => has.has(n % 12) || tones.some(x => x.deg === '5' && pc(x) === n % 12)), 'no tone lost from ' + chordSymbol(e));
        }
      });
    }));
  }
  assert.ok(moves > 300, moves + ' moves');
});

test('a chord arranged by hand keeps its notes while the song changes around it', () => {
  const at = (song, i = 5) => songNotes(song)[4][i], make = () => { const song = demoSong(); return { song, s: song.sections[4], was: songNotes(song), mine: raise(song, 4, 5) }; };
  {
    const { song, was, mine } = make();
    assert.notDeepEqual(mine, was[4][5]);
    was[4][5] = mine;
    assert.deepEqual(songNotes(song), was, 'arranging it changes no other chord');
  }
  const changes = {
    'replace before': ({ s }) => replaceChord(s, 'body', 1, C('Dm')),
    'insert before': ({ s }) => s.chords.splice(2, 0, C('Dm')),
    'another style': ({ song }) => { song.genre = 'jazz.ballad'; },
    'lengths': ({ s }) => { s.chords[5].beats = 2; },
  };
  for (const [name, change] of Object.entries(changes)) {
    const m = make();
    edit(m.song, () => change(m));
    assert.deepEqual(at(m.song, name === 'insert before' ? 6 : 5), m.mine, name);
  }
  {
    const { song, mine } = make();
    smoothVoicings(song, 4);
    assert.deepEqual(at(song), mine, 'smoothing');
    assert.equal(roughVoicings(song, 4), 0);
    assert.deepEqual(at(fromJSON(toJSON(song))), mine, 'through a file');
    const again = fromJSON(toJSON(song));
    edit(again, () => replaceChord(again.sections[4], 'body', 0, C('Dm')));
    assert.deepEqual(at(again), mine, 'and it is still arranged there');
  }
  {
    const { song, mine } = make();
    edit(song, () => transposeSections(song, K('Am'), K('Bm')));
    assert.deepEqual(at(song), mine.map(n => n + 2), 'transposed along');
    for (const k of ['C#m', 'D#m', 'Fm', 'Gm', 'Am', 'Bm', 'C#m', 'D#m', 'Fm', 'Gm', 'Am']) edit(song, () => transposeSections(song, song.sections[4].key, K(k)));
    assert.ok(at(song).at(-1) <= 86 && at(song)[0] >= 28, 'it does not climb out of range');
  }
  {
    // Another chord, or other tones: its notes are chosen anew, and the change says so when the chord is still there.
    const { song, s, mine, was } = make(), before = cloneSong(song);
    s.texture = 0;
    assert.equal(keepVoicings(song, before), 1);
    assert.ok(!s.chords[5].voicing.locked);
    const other = make();
    edit(other.song, () => replaceChord(other.s, 'body', 5, C('Dm')));
    assert.ok(!other.s.chords[5].voicing.locked);
    const third = make();
    releaseChord(third.song, 4, 5);
    assert.deepEqual(songNotes(third.song), was, 'let go: as before');
    assert.notDeepEqual(mine, was[4][5]);
  }
});

test('every note can stay where it is, also one outside the range for moving by hand', () => {
  let beyond = 0;
  for (const tex of [0, 1, 2]) for (const to of ['Bm', 'C#m', 'D#m']) {
    const song = demoSong();
    song.genre = 'techno.brejcha';
    for (const s of song.sections) s.texture = tex;
    for (const i of song.sections[4].chords.keys()) if (voiceSong(song)[4].body[i].upper.some((m, k) => notePlaces(song, 4, i, k).at(-1) > m)) raise(song, 4, i);
    transposeSections(song, K('Am'), K(to));
    voiceSong(song)[4].body.forEach((v, i) => v.upper.forEach((m, k) => {
      if (m > 84 || m < 48) beyond++;
      assert.ok(notePlaces(song, 4, i, k).includes(m), `${m} in ${to}, texture ${tex}`);
    }));
  }
  assert.ok(beyond > 0, 'the case is covered');
});

test('an arrangement survives a modulation put in, changed and taken back', () => {
  const pathTo = (song, key, id) => pathsInto(song, 4, K(key)).find(p => p.available && p.id === id);
  const notes = song => songNotes(song)[4][0], locked = song => !!song.sections[4].chords[0].voicing.locked;
  for (const key of ['Cm', 'D#m', 'A']) {
    const song = demoSong(), mine = raise(song, 4, 0);
    edit(song, () => applyModulation(song, 4, K(key), pathTo(song, key, 'direct')));
    if (key !== 'A') assert.ok(locked(song), key + ': moved along');
    const there = notes(song), other = pathsInto(song, 4, K(key)).find(p => p.available && p.bridge.length);
    edit(song, () => applyModulation(song, 4, K(key), other));
    assert.deepEqual(notes(song), there, key + ': another way in');
    const kept = fromJSON(toJSON(song));
    for (const s of [song, kept]) { edit(s, () => removeModulation(s, 4)); assert.deepEqual(notes(s), mine, key + ': taken back'); assert.ok(locked(s)); }
  }
  // Arranged only after the modulation, it goes back with the chord; let go after it, it does not return.
  const later = demoSong();
  edit(later, () => applyModulation(later, 4, K('Cm'), pathTo(later, 'Cm', 'direct')));
  const up = raise(later, 4, 0);
  edit(later, () => removeModulation(later, 4));
  assert.deepEqual(notes(later).map(n => n % 12), up.map(n => (n + 9) % 12));
  assert.ok(locked(later));
  const free = demoSong();
  raise(free, 4, 0);
  edit(free, () => applyModulation(free, 4, K('Cm'), pathTo(free, 'Cm', 'direct')));
  releaseChord(free, 4, 0);
  edit(free, () => removeModulation(free, 4));
  assert.ok(!locked(free));
});

test('a last pass arranged by hand is not merged away with its bridge', () => {
  for (const arranged of [false, true]) {
    const song = demoSong();
    song.sections[3].repeats = 2;
    const at = applyModulation(song, 4, K('Cm'), pathsInto(song, 4, K('Cm')).find(p => p.available && p.bridge.length));
    pinVoicings(song);
    if (arranged) raise(song, at - 1, 0);
    removeModulation(song, at);
    assert.equal(song.sections.length, arranged ? 7 : 6);
    assert.equal(song.sections.some(s => s.chords.some(c => c.voicing?.locked)), arranged);
  }
});

test('a suggestion before a chord arranged by hand sounds as it will in the song', () => {
  const song = demoSong(), s = song.sections[4], { register } = getGenre(song.genre).profile;
  raise(song, 4, 5);
  for (const at of [3, 4]) for (const name of ['Dm', 'Bb', 'E7']) {
    const e = effectiveChord(C(name), s.key, s.texture), shown = slotIn(song, 4, at, true, register).slot(e, e.texLevel).notes, changed = cloneSong(song);
    edit(changed, () => replaceChord(changed.sections[4], 'body', at, C(name)));
    assert.deepEqual(songNotes(changed)[4][at], shown, name + ' at ' + at);
  }
});

test('voicings kept with the chords: when they count, and through a file', () => {
  const song = demoSong(), joint = songNotes(song);
  const bare = song.sections[1].chords.map(c => { const e = effectiveChord(c, song.sections[1].key, 1); return { chord: e, tex: e.texLevel }; });
  const reg = getGenre(song.genre).profile.register;
  assert.deepEqual(joint[1], voiceSequence(bare, { prev: voiceSong(song)[0].last, ...reg }).map(v => v.notes), 'without them the section is voiced together');
  pinVoicings(song);
  assert.deepEqual(songNotes(song), joint, 'pinning changes nothing');
  // Another length keeps the notes; another texture or key voices the whole section anew.
  edit(song, () => { song.sections[1].chords[0].beats = 2; });
  assert.deepEqual(songNotes(song), joint);
  for (const change of [s => { s.texture = 2; }, s => setSectionKey(s, K('Cm'))]) {
    const changed = cloneSong(song), fresh = cloneSong(song);
    edit(changed, () => change(changed.sections[1]));
    fresh.sections[1].chords.forEach(c => { delete c.voicing; });
    change(fresh.sections[1]);
    fresh.sections[1].chords.forEach(c => { delete c.voicing; });
    assert.deepEqual(songNotes(changed)[1], songNotes(fresh)[1]);
  }
  // A chord added by hand is led from what is there, so its notes differ from a fresh start: the file keeps them.
  edit(song, () => { song.sections[1].chords.push(C('Bb')); });
  assert.deepEqual(songNotes(fromJSON(toJSON(song))), songNotes(song));
  const old = JSON.parse(toJSON(demoSong()));
  assert.ok(old.sections.every(s => s.chords.every(c => !c.voicing)));
  assert.deepEqual(songNotes(fromJSON(old)), joint, 'a file from before');
  for (const voicing of [{ bass: 40, up: [60, 55], sig: 'x' }, { bass: 40, up: [], sig: 'x' }, { bass: -1, up: [60], sig: 'x' }, { bass: 40, up: [60.5], sig: 'x' }, { bass: 40, up: [60] }, 'x']) {
    old.sections[0].chords[0].voicing = voicing;
    assert.equal(fromJSON(old).sections[0].chords[0].voicing, undefined, JSON.stringify(voicing));
  }
});

test('a chord sounds on the keyboard exactly as the song plays it once it is put in', () => {
  const notesAt = (song, si, idx) => {
    const ev = timeline(song).events.find(e => e.si === si && e.idx === idx);
    return compileSequence(song).notes.filter(n => n[0] >= ev.startBeat && n[0] < ev.startBeat + ev.beats).map(n => n[2]).sort((a, b) => a - b);
  };
  for (const [key, tex, picks] of [['Cm', 0, [0, 8, 7]], ['C', 1, [0, 9, 5, 7, 2]], ['Am', 2, [9, 5, 0, 7, 4]]]) {
    const song = emptySong('pop.modern', K(key)), s = song.sections[0];
    s.texture = tex;
    const reg = getGenre(song.genre).profile.register;
    picks.forEach((p, i) => {
      const heard = compileKeyboard(song, reg).sections[0].left[p][0];
      edit(song, () => s.chords.push(writtenChord(sectionKeys(s, reg)[p].variants[0].chord, s)));
      assert.deepEqual(notesAt(song, 0, i), heard, `${key}: chord ${i + 1} at the end`);
    });
  }
  // In the middle of a section: after the selected chord, and in its place (a modifier from the right hand too).
  const song = demoSong(), reg = getGenre(song.genre).profile.register, s = song.sections[1];
  const after = compileKeyboard(song, reg, {}, { around: { si: 1, at: 3, replace: false } }).sections[1].left[2][2];
  edit(song, () => s.chords.splice(3, 0, writtenChord(sectionKeys(s, reg)[2].variants[2].chord, s)));
  assert.deepEqual(notesAt(song, 1, 3), after, 'inserted after the selection');
  const selected = compileKeyboard(song, reg, {}, { selected: { si: 1, idx: 5 } }).target;
  assert.deepEqual(selected[0], voiceSong(song)[1].body[5].notes, 'Base of the selected chord is the song itself');
  const replaced = selected[4];
  const played = applyModifier(s.chords[5], 'flip', s.key, s.chords[5].tex ?? s.texture);
  edit(song, () => { s.chords[5] = writtenChord(played, s); });
  assert.deepEqual(notesAt(song, 1, 5), replaced, 'Darker/Brighter in place of the selected chord');
});

test('the plugin gets the notes of every key under every modifier, per section', () => {
  const song = demoSong();
  const k = compileKeyboard(song, getGenre(song.genre).profile.register, { inKeyOnly: true });
  assert.equal(k.mode, 'assist');
  assert.equal(k.split, 60);
  assert.equal(k.sections.length, song.sections.length);
  assert.equal(k.sections[0].left.length, 12);
  assert.ok(k.sections[0].left.every(row => row.length === 7 && row.every(notes => notes.length >= 3)));
  assert.deepEqual(k.sections[0].snap, [0, -1, 0, -1, 0, 0, -1, 0, 0, 0, -1, 0]);
  assert.deepEqual(compileKeyboard(song, {}, { inKeyOnly: false }).sections[0].snap, Array(12).fill(0));
  assert.equal(k.target, null);
  assert.equal(k.sections[0].tonic, 9);
  assert.equal(k.spans.length, 0);

  const { events } = timeline(song), notes = compileSequence(song).notes;
  const full = compileKeyboard(song, {}, {}, { events, notes, selected: { si: 1, idx: 2 } });
  assert.equal(full.spans.length, events.length);
  assert.deepEqual([full.spans[1].start, full.spans[1].beats], [4, 4]);
  assert.ok(full.spans.every(s => s.velocity > 0 && s.velocity <= 1 && s.variants.length === 7));
  assert.equal(full.target.length, 7);
  assert.deepEqual([...new Set(full.target[1].map(n => n % 12))].sort((a, b) => a - b), [0, 5, 9], 'the selected F, Simple');
  // A chord chosen by the left hand waits in the selected chord's place: the right hand alone changes that one.
  const around = { si: 1, at: 2, replace: true };
  const waiting = compileKeyboard(song, {}, {}, { events, notes, around, selected: { si: 1, idx: 2, root: 2 } });
  assert.deepEqual(waiting.target, waiting.sections[1].left[2], 'the waiting D chord, voiced in that place');
  assert.deepEqual(compileKeyboard(song, {}, {}, { events, notes, around, selected: { si: 1, idx: 2 } }).target, full.target);
});
